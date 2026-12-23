package com.esportsmagics.poptoy

import android.content.Context
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.InputStream
import java.net.Inet4Address
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.NetworkInterface
import java.net.Socket
import java.net.URLDecoder
import java.security.KeyStore
import java.util.Collections
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import javax.net.ssl.KeyManagerFactory
import javax.net.ssl.SSLContext
import javax.net.ssl.SSLServerSocket

/**
 * Servidor local dins de l'app (HTTPS): serveix la web de PopToy i els senyals
 * per connectar el mobil i la TV. Aixi no cal cap ordinador pel mig:
 * nomes cal que la TV i el mobil siguin a la mateixa Wi-Fi.
 */
class LocalServer(private val context: Context) {

    private val lock = Object()
    private val rooms = HashMap<String, Room>()
    private val pool: ExecutorService = Executors.newCachedThreadPool()
    @Volatile private var running = false
    private var server: SSLServerSocket? = null
    var port: Int = 0
        private set

    private class Peer(val id: String, var role: String, var lastSeen: Long) {
        val queue = ArrayList<String>()
        var waiting = false
    }

    private class Room {
        val peers = HashMap<String, Peer>()
        var version = 0
    }

    fun start(): Int {
        val ks = KeyStore.getInstance("PKCS12")
        context.resources.openRawResource(R.raw.poptoy).use { ks.load(it, "poptoy".toCharArray()) }
        val kmf = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm())
        kmf.init(ks, "poptoy".toCharArray())
        val ssl = SSLContext.getInstance("TLS")
        ssl.init(kmf.keyManagers, null, null)
        val factory = ssl.serverSocketFactory

        var lastError: Exception? = null
        for (p in 3000..3010) {
            try {
                val s = factory.createServerSocket() as SSLServerSocket
                s.reuseAddress = true
                s.bind(InetSocketAddress(p), 50)
                server = s
                port = p
                break
            } catch (e: Exception) {
                lastError = e
            }
        }
        val s = server ?: throw IllegalStateException("No s'ha pogut obrir cap port (3000-3010)", lastError)
        running = true
        Thread {
            while (running) {
                try {
                    val sock = s.accept()
                    pool.execute { handle(sock) }
                } catch (e: Exception) {
                    if (!running) break
                }
            }
        }.apply { isDaemon = true; name = "poptoy-accept"; start() }
        return port
    }

    fun stop() {
        running = false
        try { server?.close() } catch (e: Exception) { /* ignore */ }
        pool.shutdownNow()
    }

    /* ---------- HTTP ---------- */

    private fun handle(sock: Socket) {
        try {
            sock.soTimeout = 15000
            sock.tcpNoDelay = true
            val input = BufferedInputStream(sock.getInputStream())
            val out = BufferedOutputStream(sock.getOutputStream())
            val reqLine = readLine(input) ?: return
            val parts = reqLine.split(" ")
            if (parts.size < 2) return
            val method = parts[0].uppercase()
            val target = parts[1]
            var contentLength = 0
            while (true) {
                val h = readLine(input) ?: break
                if (h.isEmpty()) break
                if (h.startsWith("Content-Length:", ignoreCase = true)) {
                    contentLength = h.substringAfter(':').trim().toIntOrNull() ?: 0
                }
            }
            val body = if (contentLength > 0) readN(input, minOf(contentLength, 65536)) else ByteArray(0)
            val qIdx = target.indexOf('?')
            val path = if (qIdx >= 0) target.substring(0, qIdx) else target
            val query = if (qIdx >= 0) target.substring(qIdx + 1) else ""
            route(method, path, parseQuery(query), body, out)
            out.flush()
        } catch (e: Exception) {
            // connexio tallada o error puntual: tanquem i prou
        } finally {
            try { sock.close() } catch (e: Exception) { /* ignore */ }
        }
    }

    private fun route(method: String, path: String, q: Map<String, String>, body: ByteArray, out: BufferedOutputStream) {
        when {
            path == "/api/info" && method == "GET" -> {
                val ips = lanIPs()
                val json = "{\"ips\":[" + ips.joinToString(",") { "\"${esc(it)}\"" } + "],\"port\":$port,\"proto\":\"https\"}"
                respond(out, 200, JSON, json.toByteArray(Charsets.UTF_8))
            }
            path == "/api/signal" && method == "GET" -> poll(q, out)
            path == "/api/signal" && method == "POST" -> postSignal(q, body, out)
            path == "/api/leave" && method == "POST" -> leave(q, out)
            method == "GET" || method == "HEAD" -> serveAsset(path, out, method == "HEAD")
            else -> respond(out, 405, TEXT, "No permès".toByteArray(Charsets.UTF_8))
        }
    }

    private fun serveAsset(path: String, out: BufferedOutputStream, headOnly: Boolean) {
        val rel = if (path == "/") "index.html" else path.removePrefix("/")
        if (rel.contains("..") || rel.contains("\\")) {
            respond(out, 403, TEXT, "Prohibit".toByteArray(Charsets.UTF_8))
            return
        }
        try {
            val bytes = context.assets.open("www/$rel").use { it.readBytes() }
            val head = "HTTP/1.1 200 OK\r\nContent-Type: ${mimeOf(rel)}\r\nContent-Length: ${bytes.size}\r\nCache-Control: no-store\r\n${SEC_HEADERS}Connection: close\r\n\r\n"
            out.write(head.toByteArray(Charsets.US_ASCII))
            if (!headOnly) out.write(bytes)
        } catch (e: Exception) {
            respond(out, 404, TEXT, "No trobat".toByteArray(Charsets.UTF_8))
        }
    }

    private fun respond(out: BufferedOutputStream, code: Int, type: String, body: ByteArray) {
                    val reason = when (code) {
            200 -> "OK"; 400 -> "Bad Request"; 403 -> "Forbidden"; 404 -> "Not Found"; 405 -> "Method Not Allowed";
            429 -> "Too Many Requests"; 503 -> "Service Unavailable"; else -> "OK"
        }
        val head = "HTTP/1.1 $code $reason\r\nContent-Type: $type\r\nContent-Length: ${body.size}\r\nCache-Control: no-store\r\n${SEC_HEADERS}Connection: close\r\n\r\n"
        out.write(head.toByteArray(Charsets.US_ASCII))
        out.write(body)
        out.flush()
    }

    private fun mimeOf(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html; charset=utf-8"
        "js" -> "text/javascript; charset=utf-8"
        "css" -> "text/css; charset=utf-8"
        "json" -> "application/json; charset=utf-8"
        "webmanifest" -> "application/manifest+json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        "webp" -> "image/webp"
        else -> "application/octet-stream"
    }

    /* ---------- Senyals (mateix protocol que server.js) ---------- */

    private fun poll(q: Map<String, String>, out: BufferedOutputStream) {
        val roomId = normRoom(q["room"])
        val peerId = clean(q["peer"])
        if (roomId.isEmpty() || peerId.isEmpty()) {
            respond(out, 400, JSON, "{\"error\":\"room and peer required\"}".toByteArray(Charsets.UTF_8))
            return
        }
        val role = if (q["role"] == "tv") "tv" else "phone"
        val messages = ArrayList<String>()
        val peersJson: String
        synchronized(lock) {
            if (!rooms.containsKey(roomId) && rooms.size >= MAX_ROOMS) {
                respond(out, 503, JSON, "{\"error\":\"busy\"}".toByteArray(Charsets.UTF_8))
                return
            }
            val room = rooms.getOrPut(roomId) { Room() }
            val changed = prune(room)
            val existed = room.peers.containsKey(peerId)
            if (!existed && room.peers.size >= MAX_PEERS) {
                respond(out, 429, JSON, "{\"error\":\"room full\"}".toByteArray(Charsets.UTF_8))
                return
            }
            val peer = touch(room, peerId, role)
            if (!existed || changed) {
                room.version++
                lock.notifyAll()
            }
            val startVersion = room.version
            peer.waiting = true
            try {
                val deadline = System.currentTimeMillis() + POLL_HOLD
                while (true) {
                    if (peer.queue.isNotEmpty()) {
                        messages.addAll(peer.queue)
                        peer.queue.clear()
                        break
                    }
                    if (room.version != startVersion) break
                    val remaining = deadline - System.currentTimeMillis()
                    if (remaining <= 0) break
                    try { lock.wait(remaining) } catch (e: InterruptedException) { break }
                }
            } finally {
                peer.waiting = false
            }
            peersJson = peersJson(room)
        }
        val sb = StringBuilder("{\"messages\":[")
        for (i in messages.indices) {
            if (i > 0) sb.append(',')
            sb.append(messages[i])
        }
        sb.append("],\"peers\":").append(peersJson).append('}')
        respond(out, 200, JSON, sb.toString().toByteArray(Charsets.UTF_8))
    }

    private fun postSignal(q: Map<String, String>, body: ByteArray, out: BufferedOutputStream) {
        val roomId = normRoom(q["room"])
        val from = clean(q["from"])
        val to = clean(q["to"])
        if (roomId.isEmpty() || from.isEmpty() || to.isEmpty()) {
            respond(out, 400, JSON, "{\"error\":\"room, from and to required\"}".toByteArray(Charsets.UTF_8))
            return
        }
        val msg = String(body, Charsets.UTF_8).trim()
        if (!msg.startsWith("{") || !msg.endsWith("}")) {
            respond(out, 400, JSON, "{\"error\":\"bad json\"}".toByteArray(Charsets.UTF_8))
            return
        }
        synchronized(lock) {
            if (!rooms.containsKey(roomId) && rooms.size >= MAX_ROOMS) {
                respond(out, 503, JSON, "{\"error\":\"busy\"}".toByteArray(Charsets.UTF_8))
                return
            }
            val room = rooms.getOrPut(roomId) { Room() }
            prune(room)
            val existed = room.peers.containsKey(from)
            touch(room, from, if (from == "tv") "tv" else "phone")
            val target = touch(room, to, if (to == "tv") "tv" else "phone")
            if (!existed) {
                room.version++
                lock.notifyAll()
            }
            val inner = msg.substring(1)
            val wrapped = if (inner == "}") "{\"from\":\"${esc(from)}\"}" else "{\"from\":\"${esc(from)}\",$inner"
            if (to == "tv" && jsonType(wrapped) == "offer") {
                target.queue.removeAll { jsonType(it) == "offer" }
            }
            target.queue.add(wrapped)
            if (target.queue.size > MAX_QUEUE) target.queue.removeAt(0)
            lock.notifyAll()
        }
        respond(out, 200, JSON, "{\"ok\":true}".toByteArray(Charsets.UTF_8))
    }

    private fun leave(q: Map<String, String>, out: BufferedOutputStream) {
        val roomId = normRoom(q["room"])
        val peerId = clean(q["peer"])
        synchronized(lock) {
            val room = rooms[roomId]
            if (room != null && room.peers.remove(peerId) != null) {
                room.version++
                lock.notifyAll()
            }
        }
        respond(out, 200, JSON, "{\"ok\":true}".toByteArray(Charsets.UTF_8))
    }

    private fun prune(room: Room): Boolean {
        val now = System.currentTimeMillis()
        var changed = false
        val it = room.peers.entries.iterator()
        while (it.hasNext()) {
            val p = it.next().value
            if (!p.waiting && now - p.lastSeen > PEER_TTL) {
                it.remove()
                changed = true
            }
        }
        return changed
    }

    private fun touch(room: Room, id: String, role: String): Peer {
        val p = room.peers[id]
        if (p != null) {
            p.role = role
            p.lastSeen = System.currentTimeMillis()
            return p
        }
        val np = Peer(id, role, System.currentTimeMillis())
        room.peers[id] = np
        return np
    }

    private fun peersJson(room: Room): String {
        val tv = ArrayList<String>()
        val phone = ArrayList<String>()
        for (p in room.peers.values) {
            if (p.role == "tv") tv.add("\"${esc(p.id)}\"") else phone.add("\"${esc(p.id)}\"")
        }
        return "{\"tv\":[${tv.joinToString(",")}],\"phone\":[${phone.joinToString(",")}]}"
    }

    private fun jsonType(json: String): String {
        val m = Regex("\"type\"\\s*:\\s*\"([^\"]+)\"").find(json) ?: return ""
        return m.groupValues[1]
    }

    /* ---------- Utilitats ---------- */

    private fun normRoom(v: String?): String =
        (v ?: "").uppercase().filter { it in 'A'..'Z' || it in '0'..'9' }.take(8)

    private fun clean(v: String?): String =
        (v ?: "").filter { it in 'A'..'Z' || it in 'a'..'z' || it in '0'..'9' || it == '_' || it == '-' }.take(40)

    private fun esc(s: String): String =
        s.replace("\\", "\\\\").replace("\"", "\\\"")

    private fun parseQuery(query: String): Map<String, String> {
        val map = HashMap<String, String>()
        if (query.isEmpty()) return map
        for (pair in query.split('&')) {
            if (pair.isEmpty()) continue
            val i = pair.indexOf('=')
            val k = if (i >= 0) pair.substring(0, i) else pair
            val v = if (i >= 0) pair.substring(i + 1) else ""
            try {
                map[URLDecoder.decode(k, "UTF-8")] = URLDecoder.decode(v, "UTF-8")
            } catch (e: Exception) {
                map[k] = v
            }
        }
        return map
    }

    private fun readLine(input: InputStream): String? {
        val buf = ByteArrayOutputStream()
        while (true) {
            val c = input.read()
            if (c == -1) return if (buf.size() == 0) null else buf.toString("UTF-8")
            if (c == '\n'.code) return buf.toString("UTF-8").trimEnd('\r')
            if (buf.size() > 8192) return buf.toString("UTF-8")
            buf.write(c)
        }
    }

    private fun readN(input: InputStream, n: Int): ByteArray {
        val buf = ByteArrayOutputStream()
        val tmp = ByteArray(4096)
        var left = n
        while (left > 0) {
            val r = input.read(tmp, 0, minOf(tmp.size, left))
            if (r <= 0) break
            buf.write(tmp, 0, r)
            left -= r
        }
        return buf.toByteArray()
    }

    private fun lanIPs(): List<String> {
        val out = ArrayList<String>()
        try {
            val ifs = NetworkInterface.getNetworkInterfaces() ?: return out
            for (nif in Collections.list(ifs)) {
                if (!nif.isUp || nif.isLoopback) continue
                for (addr in Collections.list(nif.inetAddresses)) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress && addr.isSiteLocalAddress) {
                        val host = addr.hostAddress
                        if (host != null && !out.contains(host)) out.add(host)
                    }
                }
            }
        } catch (e: Exception) { /* ignore */ }
        return out.sortedBy {
            when {
                it.startsWith("192.168.") -> 0
                it.startsWith("10.") -> 1
                else -> 2
            }
        }
    }

    companion object {
        private const val POLL_HOLD = 12000L
        private const val PEER_TTL = 30000L
        private const val MAX_ROOMS = 200
        private const val MAX_PEERS = 12
        private const val MAX_QUEUE = 64
        private const val JSON = "application/json; charset=utf-8"
        private const val TEXT = "text/plain; charset=utf-8"
        // Capcaleres de seguretat (CSP estricta: res de scripts en linia).
        private const val SEC_HEADERS = "Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' blob: mediastream:; font-src 'self' data:; connect-src 'self' https://*.supabase.co; worker-src 'self'; manifest-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'\r\nX-Content-Type-Options: nosniff\r\nX-Frame-Options: DENY\r\nReferrer-Policy: strict-origin-when-cross-origin\r\nPermissions-Policy: camera=(self), microphone=(), geolocation=()\r\n"
    }
}
