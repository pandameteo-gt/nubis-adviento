# Integración en Nubis App

El calendario es una página web independiente. La forma menos invasiva de integrarlo es **cargar la URL publicada** dentro de la app. Así no se modifica el código de Nubis App ni su proceso de compilación más allá de agregar un botón o una pantalla.

URL de ejemplo: `https://pandameteo-gt.github.io/nubis-adviento/?app=1`

- `?app=1` activa un modo compacto: oculta las luces decorativas y el texto final del pie.
- `?app=1&dia=07` abre directamente un día. Si el día aún no llega, se muestra bloqueado.

> Recomendación: prueba primero la integración en un APK de prueba y, si funciona, llévala a la versión estable.

---

## Opción A: abrir en el navegador del sistema (sin riesgo)

Un botón «Calendario de Adviento» que abre la URL en el navegador o en una pestaña personalizada (Chrome Custom Tabs, `SFSafariViewController`). Todo funciona sin cambios: descarga, compartir, WhatsApp y el progreso guardado.

## Opción B: WebView dentro de la app

### Android (WebView nativo)

```kotlin
webView.settings.javaScriptEnabled = true
webView.settings.domStorageEnabled = true          // necesario para guardar el progreso (localStorage)
webView.settings.mediaPlaybackRequiresUserGesture = true   // nunca reproducir audio solo
webView.loadUrl("https://pandameteo-gt.github.io/nubis-adviento/?app=1")

// Abrir WhatsApp y enlaces externos fuera del WebView
webView.webViewClient = object : WebViewClient() {
    override fun shouldOverrideUrlLoading(view: WebView, req: WebResourceRequest): Boolean {
        val url = req.url
        return if (url.host?.endsWith("github.io") == true) false
        else { view.context.startActivity(Intent(Intent.ACTION_VIEW, url)); true }
    }
}
```

**Descarga y compartir.** El WebView de Android no implementa la Web Share API y no gestiona `<a download>` por sí solo. Hay dos alternativas:

1. **DownloadListener** con `DownloadManager` para el botón «Descargar PNG».
2. **Puente JavaScript (recomendado).** Si la página detecta `window.NubisApp`, lo usa automáticamente:

```kotlin
class PuenteNubis(private val ctx: Context) {
    @JavascriptInterface fun descargar(url: String, nombre: String) { /* DownloadManager o Glide → galería */ }
    @JavascriptInterface fun compartir(json: String) { /* JSONObject(json): titulo, texto, url, imagen → Intent.ACTION_SEND */ }
}
webView.addJavascriptInterface(PuenteNubis(this), "NubisApp")
```

Con el puente, en la app aparece el botón **Compartir**, que en un navegador sólo aparece cuando hay Web Share API.

### Capacitor / Cordova / Ionic

- Lo más simple es `@capacitor/browser` (`Browser.open({ url })`), que equivale a la opción A.
- Para mostrarlo dentro de la app, usa un `InAppBrowser` o un `<iframe>` en una pantalla dedicada. En un `<iframe>`, el progreso se guarda en el almacenamiento del dominio `github.io`.

### Flutter

`webview_flutter` con `JavaScriptMode.unrestricted`. Usa `addJavaScriptChannel('NubisApp', …)` si quieres el puente. En ese caso los mensajes llegan como texto, así que adapta `share.js` si eliges este camino.

### iOS (WKWebView)

Funciona sin cambios desde iOS 15.4 (usa `<dialog>`). La Web Share API está disponible en Safari y WKWebView. Para descargar, implementa `WKDownloadDelegate` (iOS 14.5+) o abre el PNG en Safari.

---

## Notificaciones diarias

Si Nubis App ya envía notificaciones programadas, puede agregarse una diaria a las 00:05 o 07:00 de Guatemala, del 1 al 24 de diciembre, con el enlace `…/nubis-adviento/?app=1&dia=NN`. La página siempre comprueba la fecha: una notificación adelantada nunca revela un día futuro.

## Compatibilidad comprobada

- Chrome, Edge y Firefox recientes, Safari 15.4+, Android WebView 100+.
- Sin dependencias externas, fuentes remotas, analítica ni cookies.
- Peso inicial de unos 300 KB (cabecera e iconos). Cada sticker en la cuadrícula pesa unos 40 KB en WebP y sólo se descarga cuando el visitante lo abre.
