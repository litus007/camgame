package com.esportsmagics.poptoy

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.net.Uri
import android.net.http.SslError
import android.os.Build
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.webkit.PermissionRequest
import android.webkit.SslErrorHandler
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient

/**
 * PopToy per a Google TV / Android TV.
 *
 * L'app porta la web a dins (assets/www) i engega un petit servidor HTTPS local
 * (LocalServer) a la mateixa TV. La TV carrega el joc des d'aquest servidor i el
 * mobil obre l'adreca https://<IP-de-la-TV>:3000/camera.html?room=XXXX que surt
 * a la pantalla. El mobil envia la camera directament a la TV per la Wi-Fi:
 * no cal cap ordinador, nomes que tots dos siguin a la mateixa xarxa local.
 */
class MainActivity : Activity() {

    private lateinit var web: WebView
    private var server: LocalServer? = null
    private var port = 0

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        hideSystemUi()

        val srv = LocalServer(applicationContext)
        server = srv
        port = srv.start()

        web = WebView(this)
        web.setBackgroundColor(0xFF04182C.toInt())
        setContentView(web)

        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = false
            // Nomes HTTPS: el servidor local i Supabase ja son HTTPS.
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            setSupportMultipleWindows(false)
            javaScriptCanOpenWindowsAutomatically = false
            if (Build.VERSION.SDK_INT >= 26) setSafeBrowsingEnabled(true)
            // Nomes es marca com a TV si l'aparell es de veritat una TV.
            if (isTvDevice()) userAgentString = userAgentString + " PopToyTV/1.0"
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
            // La web de l'app nomes pot navegar dins del servidor local (127.0.0.1 / localhost).
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean {
                val host = request?.url?.host ?: return true
                return !(host == "127.0.0.1" || host == "localhost")
            }

            override fun onReceivedSslError(view: WebView?, handler: SslErrorHandler?, error: SslError?) {
                // El servidor local fa servir un certificat propi. Nomes s'accepta a 127.0.0.1 / localhost.
                val host = error?.url?.let { Uri.parse(it).host }
                if (host == "127.0.0.1" || host == "localhost") handler?.proceed() else handler?.cancel()
            }
        }

        if (!hasCamera()) requestPermissions(arrayOf(Manifest.permission.CAMERA), 1)

        // Si Android ha tancat l'app en segon pla, es repren on era (menu, joc o QR).
        val restored = savedInstanceState != null && web.restoreState(savedInstanceState) != null
        if (!restored) loadStart()
    }

    /** La web sap que corre dins l'app pel parametre ?app=1 (amaga el boto de descarrega). */
    private fun loadStart() {
        web.loadUrl("https://127.0.0.1:$port/?app=1")
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        if (this::web.isInitialized) web.saveState(outState)
    }

    private fun hasCamera(): Boolean =
        checkSelfPermission(Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED

    private fun isTvDevice(): Boolean {
        val ui = resources.configuration.uiMode and Configuration.UI_MODE_TYPE_MASK
        return ui == Configuration.UI_MODE_TYPE_TELEVISION
                || packageManager.hasSystemFeature(PackageManager.FEATURE_LEANBACK)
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

    /** El boto enrere del comandament: navega enrere dins la web o surt de l'app. */
    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (this::web.isInitialized && web.canGoBack()) web.goBack() else finish()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        // La tecla MENU recarrega la pantalla d'inici (util si el mobil es queda penjat).
        if (keyCode == KeyEvent.KEYCODE_MENU && this::web.isInitialized) {
            loadStart()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onResume() {
        super.onResume()
        if (this::web.isInitialized) web.onResume()
        hideSystemUi()
    }

    override fun onPause() {
        if (this::web.isInitialized) web.onPause()
        super.onPause()
    }

    override fun onDestroy() {
        if (this::web.isInitialized) web.destroy()
        server?.stop()
        super.onDestroy()
    }
}
