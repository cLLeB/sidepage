package io.github.clleb.sidepage

import android.app.DownloadManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.Handler
import android.os.Looper
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Bundle
import android.os.Environment
import android.os.Message
import android.view.Gravity
import android.view.KeyEvent
import android.view.ViewGroup
import android.webkit.CookieManager
import android.webkit.URLUtil
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import android.provider.DocumentsContract
import android.provider.OpenableColumns
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.content.FileProvider
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

// Sidepage's Android screen. The release workflow copies this over the one Tauri generates.
private const val TEST_BUILD = false

class MainActivity : TauriActivity() {
  // Books handed to Sidepage by another app ("Open with", Share) and not yet taken by the page.
  private val opened = mutableListOf<Uri>()
  private var web: WebView? = null

  // A folder the reader picks in Android's own folder picker. Sidepage keeps the leave to read it (and what is
  // inside, folders within folders too), so it is read where it is, like a folder on a computer.
  private val pickTree = registerForActivityResult(ActivityResultContracts.OpenDocumentTree()) { uri ->
    val told = JSONObject()
    if (uri != null) {
      try { contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (e: Exception) { }
      told.put("uri", uri.toString()).put("name", treeName(uri))
    }
    web?.post { web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('sidepage:android-folder', { detail: $told }))", null) }
  }

  private fun treeName(tree: Uri): String = try {
    val root = DocumentsContract.buildDocumentUriUsingTree(tree, DocumentsContract.getTreeDocumentId(tree))
    contentResolver.query(root, arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME), null, null, null)
      ?.use { found -> if (found.moveToFirst()) found.getString(0) ?: "" else "" } ?: ""
  } catch (e: Exception) {
    ""
  }.ifBlank { DocumentsContract.getTreeDocumentId(tree).substringAfterLast(':').substringAfterLast('/').ifBlank { "Folder" } }

  private data class Item(val id: String, val name: String, val folder: Boolean, val size: Long)

  private fun childrenOf(tree: Uri, documentId: String): List<Item> {
    val items = mutableListOf<Item>()
    val kids = DocumentsContract.buildChildDocumentsUriUsingTree(tree, documentId)
    val columns = arrayOf(
      DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
      DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_SIZE,
    )
    contentResolver.query(kids, columns, null, null, null)?.use { found ->
      while (found.moveToNext()) {
        items.add(Item(found.getString(0), found.getString(1) ?: "", found.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR, if (found.isNull(3)) 0 else found.getLong(3)))
      }
    }
    return items
  }

  private fun remember(intent: Intent?) {
    val uri = when (intent?.action) {
      Intent.ACTION_VIEW -> intent.data
      Intent.ACTION_SEND -> @Suppress("DEPRECATION") intent.getParcelableExtra<Uri>(Intent.EXTRA_STREAM)
      else -> null
    } ?: return
    synchronized(opened) { opened.add(uri) }
  }

  // Another book opened with Sidepage while it is open: the page is told to take it.
  override fun onNewIntent(intent: Intent) {
    super.onNewIntent(intent)
    remember(intent)
    web?.post { web?.evaluateJavascript("window.dispatchEvent(new Event('sidepage:android-open'))", null) }
  }

  override fun onCreate(savedInstanceState: Bundle?) {
    enableEdgeToEdge()
    super.onCreate(savedInstanceState)
    remember(intent)
    // Android lets an app draw under the status bar (clock, battery), the navigation bar and the on-screen
    // keyboard. Sidepage should not: its top bar belongs right below the status bar, and what is being written
    // must stay above the keyboard. So the room those take is turned into padding around the app.
    val content = findViewById<View>(android.R.id.content)
    ViewCompat.setOnApplyWindowInsetsListener(content) { view, insets ->
      val taken = insets.getInsets(
        WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
      )
      view.setPadding(taken.left, taken.top, taken.right, taken.bottom)
      WindowInsetsCompat.CONSUMED
    }
    onBackPressedDispatcher.addCallback(this, leaveOnBack)
  }

  // Back (the button, or the swipe from the screen's edge) steps out before it leaves the app: a video's full
  // screen first, then Sidepage's own full screen, then a page back in a web tab in front; only then Android's own.
  // Escape on a keyboard does the first two.
  private var appFocus = false
  private fun backStep(): Boolean {
    if (fullView != null) { leaveFull(false); return true }
    if (appFocus) { appFocus = false; tellWeb("{ kind: 'leave-focus' }"); refreshBack(); return true }
    val page = pages.values.firstOrNull { it.visibility == View.VISIBLE && it.canGoBack() } ?: return false
    page.goBack()
    return true
  }
  private fun refreshBack() {
    leaveOnBack.isEnabled = fullView != null || appFocus || pages.values.any { it.visibility == View.VISIBLE && it.canGoBack() }
  }
  private val leaveOnBack = object : OnBackPressedCallback(false) {
    override fun handleOnBackPressed() { if (!backStep()) { isEnabled = false; onBackPressedDispatcher.onBackPressed() } }
  }
  override fun dispatchKeyEvent(event: KeyEvent): Boolean {
    val back = event.keyCode == KeyEvent.KEYCODE_BACK
    val escape = event.keyCode == KeyEvent.KEYCODE_ESCAPE && (fullView != null || appFocus)
    if (back || escape) {
      val steps = fullView != null || appFocus || (back && pages.values.any { it.visibility == View.VISIBLE && it.canGoBack() })
      if (steps) {
        if (event.action == KeyEvent.ACTION_UP) backStep()
        return true
      }
    }
    return super.dispatchKeyEvent(event)
  }


  // Media keys (earbuds, a headset, a Bluetooth speaker, the lock screen): an app's web view never hears them, so
  // Sidepage holds a media session of its own while a web tab has a video or sound, and hands each press to it.
  private var media: MediaSession? = null
  private var mediaPage: WebView? = null
  private val ticks = Handler(Looper.getMainLooper())
  private val watchMedia = object : Runnable {
    override fun run() {
      if (pages.isEmpty()) { media?.isActive = false; return }
      checkMedia()
      ticks.postDelayed(this, 1500)
    }
  }
  private val PROBE = """(() => { const all = [...document.querySelectorAll('video, audio')].filter(m => m.currentSrc || m.src); const on = all.find(m => !m.paused && !m.ended); const md = navigator.mediaSession && navigator.mediaSession.metadata; return JSON.stringify({ playing: !!on, has: all.length > 0, title: (md && md.title) || document.title || '', artist: (md && md.artist) || location.hostname }) })()"""

  private fun checkMedia() {
    for (page in pages.values.toList()) {
      page.evaluateJavascript(PROBE) { answer ->
        val found = try { JSONObject(org.json.JSONTokener(answer ?: "").nextValue() as String) } catch (e: Exception) { null } ?: return@evaluateJavascript
        val playing = found.optBoolean("playing")
        if (playing || (page == mediaPage && found.optBoolean("has"))) {
          mediaPage = page
          showMedia(playing, found.optString("title"), found.optString("artist"))
        } else if (page == mediaPage) {
          mediaPage = null
          media?.isActive = false
        }
      }
    }
  }

  private fun showMedia(playing: Boolean, title: String, artist: String) {
    val session = media ?: MediaSession(this, "Sidepage").also { made ->
      made.setCallback(object : MediaSession.Callback() {
        override fun onPlay() { control("play") }
        override fun onPause() { control("pause") }
        override fun onStop() { control("pause") }
        override fun onSkipToNext() { control("next") }
        override fun onSkipToPrevious() { control("previous") }
        override fun onFastForward() { control("forward") }
        override fun onRewind() { control("back") }
      })
      media = made
    }
    val actions = PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_STOP or
      PlaybackState.ACTION_SKIP_TO_NEXT or PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_FAST_FORWARD or PlaybackState.ACTION_REWIND
    session.setPlaybackState(PlaybackState.Builder().setActions(actions)
      .setState(if (playing) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f).build())
    session.setMetadata(MediaMetadata.Builder().putString(MediaMetadata.METADATA_KEY_TITLE, title).putString(MediaMetadata.METADATA_KEY_ARTIST, artist).build())
    session.isActive = true
  }

  // A press handed to the page: play and pause its video; next and previous use the site's own buttons where it has
  // them (YouTube's), or skip within the video.
  private fun control(action: String) {
    val page = mediaPage ?: return
    page.evaluateJavascript("""((a) => {
      const all = [...document.querySelectorAll('video, audio')].filter(m => m.currentSrc || m.src)
      const m = all.find(x => !x.paused) || all[0]
      if (!m) return
      const press = selector => { const b = document.querySelector(selector); if (b) { b.click(); return true } return false }
      if (a === 'play') m.play()
      else if (a === 'pause') m.pause()
      else if (a === 'next') { if (!press('.ytp-next-button, .player-controls-next-button, button[aria-label="Next video"], button[aria-label="Next"]')) m.currentTime = Math.min(m.duration || m.currentTime + 10, m.currentTime + 10) }
      else if (a === 'previous') { if (m.currentTime > 3 || !press('.ytp-prev-button, .player-controls-prev-button, button[aria-label="Previous video"]')) m.currentTime = 0 }
      else if (a === 'forward') m.currentTime += 10
      else if (a === 'back') m.currentTime = Math.max(0, m.currentTime - 10)
    })('""" + action + """')""", null)
    ticks.postDelayed({ checkMedia() }, 400)
  }

  // Signed in stays signed in: Android's web view keeps sign-ins across restarts, but writes them down only now and
  // then; they are written whenever Sidepage goes to the background, before Android may close it.
  override fun onPause() {
    CookieManager.getInstance().flush()
    super.onPause()
  }

  override fun onDestroy() {
    media?.release()
    media = null
    super.onDestroy()
  }

  override fun onWebViewCreate(webView: WebView) {
    web = webView
    webView.addJavascriptInterface(Files(), "SidepageAndroid")
    webView.addJavascriptInterface(Updates(), "SidepageUpdates")
    webView.addJavascriptInterface(Folders(), "SidepageFolders")
    webView.addJavascriptInterface(Share(), "SidepageShare")
    webView.addJavascriptInterface(Pages(), "SidepageWeb")
    // The device's "font size" setting would stretch the writing but not the paper's rules under it.
    // Sidepage has its own text sizes, for books and for notes.
    webView.settings.textZoom = 100
    // Test builds (never a release) can be inspected from a computer, to try touches on a real screen.
    if (TEST_BUILD) WebView.setWebContentsDebuggingEnabled(true)
  }

  // Android's file picker hands a book over as an internal reference ("document:19111"), not by name.
  // The app asks here for the name the person actually sees in their files.
  inner class Files {
    // The books waiting, each copied into the app's own space under its real name (another app's file may only
    // be read while Android allows it), as a JSON list of paths.
    @JavascriptInterface
    fun takeOpened(): String {
      val waiting = synchronized(opened) { opened.toList().also { opened.clear() } }
      val paths = JSONArray()
      val folder = File(cacheDir, "opened").apply { mkdirs() }
      for (uri in waiting) {
        try {
          val name = nameOf(uri.toString()).ifBlank { uri.lastPathSegment?.substringAfterLast('/') ?: "book" }
          val copy = File(folder, name.replace(Regex("[\\\\/:*?\"<>|]"), "_"))
          contentResolver.openInputStream(uri)?.use { input -> copy.outputStream().use { input.copyTo(it) } }
          paths.put(copy.absolutePath)
        } catch (e: Exception) {
          // Not readable any more: left out.
        }
      }
      return paths.toString()
    }

    @JavascriptInterface
    fun nameOf(reference: String): String = try {
      contentResolver.query(Uri.parse(reference), arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
        ?.use { found -> if (found.moveToFirst()) found.getString(0) ?: "" else "" } ?: ""
    } catch (e: Exception) {
      ""
    }
  }
  // A new version of Sidepage, fetched here like on a computer, then handed to Android's installer. It carries the
  // same signature as this copy, so it installs over it and keeps everything. Android asks the person to confirm.
  inner class Updates {
    private val apk get() = File(File(cacheDir, "update"), "Sidepage.apk")

    private fun tell(what: JSONObject) {
      web?.post { web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('sidepage:android-update', { detail: $what }))", null) }
    }

    @JavascriptInterface
    fun download(url: String) {
      Thread {
        try {
          val file = apk
          file.parentFile?.apply { mkdirs(); listFiles()?.forEach { it.delete() } }
          val part = File(file.parentFile, "Sidepage.part")
          val connection = URL(url).openConnection() as HttpURLConnection
          connection.instanceFollowRedirects = true
          connection.connectTimeout = 20000
          connection.readTimeout = 30000
          if (connection.responseCode !in 200..299) throw Exception("The download answered ${connection.responseCode}.")
          val total = connection.contentLengthLong
          connection.inputStream.use { input ->
            part.outputStream().use { output ->
              val buffer = ByteArray(64 * 1024)
              var got = 0L
              var told = 0L
              while (true) {
                val read = input.read(buffer)
                if (read < 0) break
                output.write(buffer, 0, read)
                got += read
                if (total > 0 && got - told >= total / 100) {
                  told = got
                  tell(JSONObject().put("state", "progress").put("share", got.toDouble() / total))
                }
              }
            }
          }
          if (!part.renameTo(file)) throw Exception("The download could not be kept.")
          tell(JSONObject().put("state", "done"))
        } catch (e: Exception) {
          tell(JSONObject().put("state", "failed").put("message", e.message ?: "The download broke off."))
        }
      }.start()
    }

    // Opens Android's installer on the version fetched. The first time, Android asks to let Sidepage install apps.
    @JavascriptInterface
    fun install(): Boolean = try {
      val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", apk)
      val open = Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
      runOnUiThread { startActivity(open) }
      apk.exists()
    } catch (e: Exception) {
      false
    }
  }
  // Sharing: Android's own share sheet, with the book (put in the cache by Sidepage) as a file WhatsApp, Gmail,
  // Drive or any other app can take.
  inner class Share {
    // The book arrives in pieces (base64), as the web view can hand over only text, and is written to the cache.
    private var writing: java.io.FileOutputStream? = null
    private var written: File? = null

    @JavascriptInterface
    fun begin(name: String): Boolean = try {
      writing?.close()
      val dir = File(cacheDir, "share")
      dir.deleteRecursively()
      dir.mkdirs()
      val plain = name.replace(Regex("[/\\\\:*?\"<>|]"), "_").ifBlank { "book" }
      written = File(dir, plain)
      writing = java.io.FileOutputStream(written)
      true
    } catch (e: Exception) {
      false
    }

    @JavascriptInterface
    fun add(piece: String): Boolean = try {
      writing?.write(android.util.Base64.decode(piece, android.util.Base64.DEFAULT))
      writing != null
    } catch (e: Exception) {
      false
    }

    @JavascriptInterface
    fun send(type: String, title: String): Boolean {
      try { writing?.close() } catch (e: Exception) {}
      writing = null
      val file = written ?: return false
      return share(file.absolutePath, type, title)
    }

    @JavascriptInterface
    fun share(path: String, type: String, title: String): Boolean = try {
      val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", File(path))
      val send = Intent(Intent.ACTION_SEND)
        .setType(type.ifBlank { "application/octet-stream" })
        .putExtra(Intent.EXTRA_STREAM, uri)
        .putExtra(Intent.EXTRA_TITLE, title)
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      send.clipData = android.content.ClipData.newRawUri(title, uri)
      runOnUiThread { startActivity(Intent.createChooser(send, title).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)) }
      true
    } catch (e: Exception) {
      false
    }
  }
  inner class Folders {
    @JavascriptInterface
    fun pick() { runOnUiThread { pickTree.launch(null) } }

    // Whether Sidepage still has the leave to read the folder.
    @JavascriptInterface
    fun has(reference: String): Boolean = contentResolver.persistedUriPermissions.any { it.uri.toString() == reference && it.isReadPermission }

    @JavascriptInterface
    fun forget(reference: String) {
      try { contentResolver.releasePersistableUriPermission(Uri.parse(reference), Intent.FLAG_GRANT_READ_URI_PERMISSION) } catch (e: Exception) { }
    }

    // The system's own clutter, left out of a folder's list of every file.
    private fun clutter(name: String): Boolean { val n = name.lowercase(); return n == "desktop.ini" || n == "thumbs.db" || n.startsWith("~$") || n.endsWith(".tmp") || n.endsWith(".crdownload") || n.endsWith(".part") }

    // The folder's files of the kinds asked for ("*": every file), as a tree: [{ id: "path/within/it", name, size, children? }].
    @JavascriptInterface
    fun list(reference: String, kinds: String): String {
      val tree = Uri.parse(reference)
      val wanted = JSONArray(kinds).let { list -> (0 until list.length()).map { list.getString(it) }.toSet() }
      var budget = 5000
      fun walk(documentId: String, prefix: String, depth: Int): JSONArray {
        val found = JSONArray()
        for (item in childrenOf(tree, documentId)) {
          if (budget <= 0 || item.name.startsWith(".")) continue
          val id = if (prefix.isEmpty()) item.name else "$prefix/${item.name}"
          if (item.folder) {
            if (depth < 8) {
              val inside = walk(item.id, id, depth + 1)
              if (inside.length() > 0) found.put(JSONObject().put("id", id).put("name", item.name).put("size", 0).put("children", inside))
            }
          } else if (if ("*" in wanted) !clutter(item.name) else item.name.substringAfterLast('.', "").lowercase() in wanted) {
            budget--
            found.put(JSONObject().put("id", id).put("name", item.name).put("size", item.size))
          }
        }
        return found
      }
      return try { walk(DocumentsContract.getTreeDocumentId(tree), "", 0).toString() } catch (e: Exception) { "" }
    }

    // One file of the folder, by its path within it, copied into the app's own space to be opened. Gives its path.
    @JavascriptInterface
    fun read(reference: String, path: String): String = try {
      val tree = Uri.parse(reference)
      var documentId = DocumentsContract.getTreeDocumentId(tree)
      for (part in path.split('/')) documentId = childrenOf(tree, documentId).first { it.name == part }.id
      val folder = File(cacheDir, "folder").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
      val copy = File(folder, path.substringAfterLast('/').replace(Regex("[\\\\/:*?\"<>|]"), "_"))
      contentResolver.openInputStream(DocumentsContract.buildDocumentUriUsingTree(tree, documentId))?.use { input -> copy.outputStream().use { input.copyTo(it) } }
      copy.absolutePath
    } catch (e: Exception) {
      ""
    }
  }
  // Web pages as tabs (src/viewers/WebView.tsx, src/lib/webTabs.ts), as on a computer (src-tauri/src/web.rs): each is
  // a web view of its own laid over its tab's place in the page, moved, resized and hidden with it. The page is told
  // what happens in it (a new address, a link for a new tab, a book, a download, full screen) as 'sidepage:android-web'.
  private val pages = mutableMapOf<String, WebView>()
  private var fullView: View? = null
  private var fullBack: WebChromeClient.CustomViewCallback? = null
  private var fullClose: View? = null
  private var pageAgent = ""

  private fun tellWeb(detail: String) {
    web?.post { web?.evaluateJavascript("window.dispatchEvent(new CustomEvent('sidepage:android-web', { detail: $detail }))", null) }
  }
  private fun q(text: String) = JSONObject.quote(text)
  private val content get() = findViewById<FrameLayout>(android.R.id.content)

  private fun isBook(url: String): Boolean {
    val path = (Uri.parse(url).path ?: "").lowercase()
    return listOf(".pdf", ".epub", ".djvu", ".docx", ".pptx", ".mobi", ".azw3", ".fb2", ".cbz").any { path.endsWith(it) }
  }
  // A link the page wants in a tab of its own, or a book, handed to Sidepage.
  private fun handOver(url: String) {
    val scheme = Uri.parse(url).scheme?.lowercase() ?: ""
    if (scheme != "http" && scheme != "https") return
    tellWeb(if (isBook(url)) "{ kind: 'book', url: ${q(url)} }" else "{ kind: 'open', url: ${q(url)} }")
  }

  private fun leaveFull(fromPage: Boolean) {
    val view = fullView ?: return
    content.removeView(view)
    fullClose?.let { content.removeView(it) }
    fullView = null
    fullClose = null
    val back = fullBack
    fullBack = null
    if (!fromPage) back?.onCustomViewHidden()
    refreshBack()
    WindowCompat.getInsetsController(window, window.decorView).show(WindowInsetsCompat.Type.systemBars())
    tellWeb("{ kind: 'fullscreen', on: false }")
  }

  private fun placePage(page: WebView, x: Int, y: Int, w: Int, h: Int, shown: Boolean) {
    if (shown) {
      val spot = page.layoutParams as FrameLayout.LayoutParams
      if (spot.leftMargin != x || spot.topMargin != y || spot.width != w || spot.height != h) {
        spot.leftMargin = x; spot.topMargin = y; spot.width = maxOf(1, w); spot.height = maxOf(1, h)
        page.layoutParams = spot
      }
      page.visibility = View.VISIBLE
    } else {
      page.visibility = View.INVISIBLE
    }
    refreshBack()
  }

  private fun setUp(label: String, page: WebView) {
    page.settings.apply {
      javaScriptEnabled = true
      domStorageEnabled = true
      loadWithOverviewMode = true
      useWideViewPort = true
      builtInZoomControls = true
      displayZoomControls = false
      setSupportMultipleWindows(true)
      javaScriptCanOpenWindowsAutomatically = true
      mediaPlaybackRequiresUserGesture = false
      // Seen as the phone's Chrome: some sites (Google's sign-in among them) turn an app's web view away.
      userAgentString = userAgentString.replace("; wv", "").replace(Regex("Version/\\d+\\.\\d+ "), "")
      pageAgent = userAgentString
    }
    CookieManager.getInstance().setAcceptThirdPartyCookies(page, true)
    page.webViewClient = object : WebViewClient() {
      override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
        val url = request.url.toString()
        val scheme = request.url.scheme?.lowercase() ?: ""
        if (scheme == "http" || scheme == "https") {
          // The page's own button (or Escape) for leaving Sidepage's full screen asks for this address; it never loads.
          if (request.url.host == "leave-full-screen.sidepage.invalid") { tellWeb("{ kind: 'leave-focus' }"); return true }
          if (isBook(url)) { handOver(url); return true }
          return false
        }
        // Another app's link (mail, phone, maps, an app's own page): that app opens it, or the page's own fallback.
        try {
          val intent = Intent.parseUri(url, Intent.URI_INTENT_SCHEME).apply { addCategory(Intent.CATEGORY_BROWSABLE); component = null; selector = null }
          try { startActivity(intent) } catch (e: Exception) { intent.getStringExtra("browser_fallback_url")?.let { view.loadUrl(it) } }
        } catch (e: Exception) { }
        return true
      }
      override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
        refreshBack()
        tellWeb("{ kind: 'page', label: ${q(label)}, url: ${q(url)} }")
      }
    }
    page.webChromeClient = object : WebChromeClient() {
      override fun onShowCustomView(view: View, callback: CustomViewCallback) {
        if (fullView != null) { callback.onCustomViewHidden(); return }
        fullView = view
        fullBack = callback
        view.setBackgroundColor(Color.BLACK)
        content.addView(view, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        val density = resources.displayMetrics.density
        val close = TextView(this@MainActivity).apply {
          text = "✕"
          setTextColor(Color.WHITE)
          textSize = 17f
          gravity = Gravity.CENTER
          alpha = 0.8f
          contentDescription = "Leave full screen"
          background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(0x80000000.toInt()) }
          setOnClickListener { leaveFull(false) }
        }
        val size = (40 * density).toInt()
        content.addView(close, FrameLayout.LayoutParams(size, size, Gravity.TOP or Gravity.END).apply { topMargin = (14 * density).toInt(); rightMargin = (14 * density).toInt() })
        fullClose = close
        refreshBack()
        WindowCompat.getInsetsController(window, window.decorView).apply {
          hide(WindowInsetsCompat.Type.systemBars())
          systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        tellWeb("{ kind: 'fullscreen', on: true }")
      }
      override fun onHideCustomView() { leaveFull(true) }
      // A link for a new window: its address is caught by a web view that never shows, and opens as a new tab.
      override fun onCreateWindow(view: WebView, isDialog: Boolean, isUserGesture: Boolean, resultMsg: Message): Boolean {
        val catcher = WebView(this@MainActivity)
        var done = false
        fun caught(it: WebView, url: String) {
          if (done) return
          done = true
          handOver(url)
          it.post { it.stopLoading(); it.destroy() }
        }
        catcher.webViewClient = object : WebViewClient() {
          override fun shouldOverrideUrlLoading(it: WebView, request: WebResourceRequest): Boolean { caught(it, request.url.toString()); return true }
          override fun onPageStarted(it: WebView, url: String, favicon: Bitmap?) { if (url != "about:blank") caught(it, url) }
        }
        (resultMsg.obj as WebView.WebViewTransport).webView = catcher
        resultMsg.sendToTarget()
        return true
      }
    }
    // A download (a PDF Android's web view cannot show among them): Sidepage opens what it reads, saves the rest.
    page.setDownloadListener { url, _, disposition, mime, _ ->
      val name = URLUtil.guessFileName(url, disposition, mime)
      tellWeb("{ kind: 'download', url: ${q(url)}, name: ${q(name)}, mime: ${q(mime ?: "")} }")
    }
  }

  inner class Pages {
    // Places are in the screen's own pixels, from the top left corner of Sidepage's page.
    @JavascriptInterface
    fun open(label: String, url: String, x: Int, y: Int, w: Int, h: Int) {
      runOnUiThread {
        val known = pages[label]
        if (known != null) { placePage(known, x, y, w, h, true); return@runOnUiThread }
        val page = WebView(this@MainActivity)
        setUp(label, page)
        content.addView(page, FrameLayout.LayoutParams(maxOf(1, w), maxOf(1, h)).apply { leftMargin = x; topMargin = y })
        pages[label] = page
        page.loadUrl(url)
        ticks.removeCallbacks(watchMedia)
        ticks.post(watchMedia)
      }
    }

    @JavascriptInterface
    fun place(label: String, x: Int, y: Int, w: Int, h: Int, shown: Boolean) {
      runOnUiThread { pages[label]?.let { placePage(it, x, y, w, h, shown) } }
    }

    @JavascriptInterface
    fun go(label: String, to: String) {
      runOnUiThread {
        val page = pages[label] ?: return@runOnUiThread
        when (to) {
          "back" -> if (page.canGoBack()) page.goBack()
          "forward" -> if (page.canGoForward()) page.goForward()
          "reload" -> page.reload()
          "leave-fullscreen" -> leaveFull(false)
          // Sidepage's own script for the page (see src/lib/webTabs.ts): the button that leaves its full screen.
          else -> if (to.startsWith("script:")) page.evaluateJavascript(to.substring(7), null)
            else if (to.startsWith("http://") || to.startsWith("https://")) page.loadUrl(to)
        }
      }
    }

    @JavascriptInterface
    fun close(label: String) {
      runOnUiThread { pages.remove(label)?.let { if (it == mediaPage) { mediaPage = null; media?.isActive = false }; (it.parent as? ViewGroup)?.removeView(it); it.destroy() } }
    }

    // Sidepage's own full screen, on or off: Back then leaves it first.
    @JavascriptInterface
    fun setFocus(on: Boolean) { runOnUiThread { appFocus = on; refreshBack() } }

    // Sidepage's page started afresh (a reload): web views it made before are no one's any more.
    @JavascriptInterface
    fun closeAll() {
      runOnUiThread {
        leaveFull(false)
        for (page in pages.values) { (page.parent as? ViewGroup)?.removeView(page); page.destroy() }
        pages.clear()
        mediaPage = null
        media?.isActive = false
      }
    }

    // The words of the page as it is now (for Ask AI), sent back as a 'text' message.
    @JavascriptInterface
    fun text(label: String) {
      runOnUiThread {
        val page = pages[label]
        if (page == null) { tellWeb("{ kind: 'text', label: ${q(label)}, value: '' }"); return@runOnUiThread }
        page.evaluateJavascript("JSON.stringify({ title: document.title, url: location.href, text: document.body ? document.body.innerText : '' })") { value ->
          tellWeb("{ kind: 'text', label: ${q(label)}, value: ${value ?: "''"} }")
        }
      }
    }

    // A file a page links to (a PDF, an e-book), fetched as the page itself would (its cookies, its browser's name:
    // many sites turn anything else away) into the app's space, to open as a book. Answered as a 'fetched' message.
    @JavascriptInterface
    fun fetch(url: String, name: String) {
      Thread {
        val told = JSONObject().put("kind", "fetched").put("url", url)
        try {
          var address = url
          var connection: HttpURLConnection
          var hops = 0
          while (true) {
            connection = URL(address).openConnection() as HttpURLConnection
            connection.instanceFollowRedirects = false
            connection.connectTimeout = 20000
            connection.readTimeout = 30000
            if (pageAgent.isNotBlank()) connection.setRequestProperty("User-Agent", pageAgent)
            CookieManager.getInstance().getCookie(address)?.let { connection.setRequestProperty("Cookie", it) }
            val code = connection.responseCode
            if (code in 300..399 && hops++ < 8) { address = URL(URL(address), connection.getHeaderField("Location")).toString(); connection.disconnect(); continue }
            if (code !in 200..299) throw Exception("The site answered $code.")
            break
          }
          val called = name.ifBlank { URLUtil.guessFileName(address, connection.getHeaderField("Content-Disposition"), connection.contentType) }
          val folder = File(cacheDir, "web").apply { mkdirs(); listFiles()?.forEach { it.delete() } }
          val file = File(folder, called.replace(Regex("[\\\\/:*?\"<>|]"), "_"))
          connection.inputStream.use { input -> file.outputStream().use { input.copyTo(it) } }
          told.put("path", file.absolutePath).put("name", file.name).put("mime", connection.contentType ?: "")
        } catch (e: Exception) {
          told.put("error", e.message ?: "The file could not be fetched.")
        }
        tellWeb(told.toString())
      }.start()
    }

    // A file kept in Downloads by Android's own download manager (with the site's cookies, as the page had them).
    @JavascriptInterface
    fun save(url: String, name: String, mime: String): Boolean = try {
      val request = DownloadManager.Request(Uri.parse(url))
        .setTitle(name)
        .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
        .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name)
      if (mime.isNotBlank()) request.setMimeType(mime)
      CookieManager.getInstance().getCookie(url)?.let { request.addRequestHeader("Cookie", it) }
      (getSystemService(DOWNLOAD_SERVICE) as DownloadManager).enqueue(request)
      true
    } catch (e: Exception) {
      false
    }
  }

}
