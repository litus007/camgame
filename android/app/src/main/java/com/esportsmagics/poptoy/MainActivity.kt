package com.esportsmagics.poptoy

import android.Manifest
import android.app.Activity
import android.app.AlertDialog
import android.content.pm.PackageManager
import android.net.Uri
import android.net.http.SslError
import android.os.Bundle
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText
import java.io.ByteArrayInputStream

/**
 * PopToy per a Google TV / Android TV.
 * La web va dins de l'APK (assets/www) i es carrega a un WebView amb permis de camera.
 * Tecla MENU del comandament: escriure l'adreca del servidor de casa per jugar en mode "TV + mobil".
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private val prefs by lazy { getSharedPreferences("poptoy", MODE_PRIVATE) }
    private val assetHost = "appassets.androidplatform.net"
    private val localUrl = "https://$assetHost/assets/www/index.html"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        web = WebView(this)
        web.setBackgroundColor(0xFF04182C.toInt())
        setContentView(web)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
            userAgentString = userAgentString + " PopToyTV/1.0"
        }

        web.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) && hasCamera()) {
                        request.grant(arrayOf(PermissionRequest.RESOURCE_VIDEO_CAPTURE))
                    } else {
                        request.deny()
                    }
                }
            }
        }

        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url
                if (url.host == assetHost) return serveAsset(url.path ?: "")
                return null
            }

            override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
                // El servidor de casa fa servir un certificat propi. Nomes s'accepta al seu mateix amfitrio.
                val saved = prefs.getString("url", null)
                if (saved != null && error != null && Uri.parse(saved).host == Uri.parse(error.url).host) handler?.proceed()
                else handler?.cancel()
            }
        }

        if (!hasCamera()) requestPermissions(arrayOf(Manifest.permission.CAMERA), 1)

        web.loadUrl(prefs.getString("url", null) ?: localUrl)
    }

    private fun hasCamera(): Boolean = checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun serveAsset(path: String): WebResourceResponse? {
        val prefix = "/assets/www/"
        if (!path.startsWith(prefix)) return notFound()
        val rel = path.removePrefix(prefix).substringBefore('?')
        return try {
            val stream = assets.open("www/$rel")
            WebResourceResponse(mimeOf(rel), "utf-8", stream)
        } catch (e: Exception) {
            notFound()
        }
    }

    private fun notFound(): WebResourceResponse =
        WebResourceResponse("text/plain", "utf-8", 404, "No trobat", emptyMap(), ByteArrayInputStream(ByteArray(0)))

    private fun mimeOf(name: String): String = when (name.substringAfterLast('.', "").lowercase()) {
        "html" -> "text/html"
        "js" -> "text/javascript"
        "css" -> "text/css"
        "json", "webmanifest" -> "application/json"
        "svg" -> "image/svg+xml"
        "png" -> "image/png"
        "jpg", "jpeg" -> "image/jpeg"
        else -> "application/octet-stream"
    }

    private fun hideSystemUi() {
        @Suppress("DEPRECATION")
        window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY)
    }

    /** Tecla MENU (o la tecla d'opcions) del comandament: triar el servidor de casa. */
    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_MENU) {
            showServerDialog()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    private fun showServerDialog() {
        val input = EditText(this)
        input.inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        input.hint = "https://192.168.0.10:3000  (buit = joc dins l'app)"
        input.setText(prefs.getString("url", "") ?: "")
        AlertDialog.Builder(this)
            .setTitle("Servidor de casa (mode TV + mobil)")
            .setMessage("Escriu l'adreca del servidor PopToy que tens a l'ordinador. Deixa-ho buit per jugar nomes amb el joc de l'app.")
            .setView(input)
            .setPositiveButton("Carrega") { _, _ ->
                var value = input.text.toString().trim()
                if (value.isEmpty()) {
                    prefs.edit().remove("url").apply()
                    web.loadUrl(localUrl)
                } else {
                    if (!value.startsWith("http://") && !value.startsWith("https://")) value = "https://$value"
                    if (!value.endsWith("/")) value += "/"
                    prefs.edit().putString("url", value).apply()
                    web.loadUrl(value)
                }
            }
            .setNeutralButton("Joc de l'app") { _, _ ->
                prefs.edit().remove("url").apply()
                web.loadUrl(localUrl)
            }
            .setNegativeButton("Cancel·la", null)
            .show()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else finish()
    }

    override fun onResume() {
        super.onResume()
        web.onResume()
        hideSystemUi()
    }

    override fun onPause() {
        web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        web.destroy()
        super.onDestroy()
    }
}
