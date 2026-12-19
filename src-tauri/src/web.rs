// Web pages as Sidepage tabs (src/viewers/WebView.tsx): each is a real web view of its own, laid inside the main
// window exactly over its tab's area, moved and resized with the tab, hidden when the tab is not in front or when a
// menu of Sidepage's opens over it. The page runs as it does in a browser; it cannot reach Sidepage (it is given
// none of the app's commands). A link it opens in a new window comes back as another Sidepage tab.
// The commands are async: run on the main thread (as a plain command is on Windows), making a web view waits on that
// same thread and the whole app freezes.
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, WebviewBuilder, WebviewUrl};
use tauri::webview::{DownloadEvent, NewWindowResponse};

// Put into every page of a web tab: Escape, and a small button in the corner, always bring a video or anything
// else shown full screen back to the tab (inside an app, a page's own way out is not always there).
const PAGE_SCRIPT: &str = r#"(() => {
  const leave = () => { if (document.fullscreenElement) document.exitFullscreen().catch(() => {}) }
  addEventListener('keydown', e => { if (e.key === 'Escape' && document.fullscreenElement) { e.preventDefault(); leave() } }, true)
  let button = null
  document.addEventListener('fullscreenchange', () => {
    const shown = document.fullscreenElement
    if (!shown) { if (button) button.remove(); return }
    if (!button) {
      button = document.createElement('button')
      button.title = 'Leave full screen (Esc)'
      button.setAttribute('aria-label', 'Leave full screen')
      button.textContent = '✕'
      button.style.cssText = 'position:fixed;top:14px;right:14px;z-index:2147483647;width:38px;height:38px;border-radius:19px;border:0;background:rgba(0,0,0,.5);color:#fff;font:17px/38px system-ui,sans-serif;cursor:pointer;opacity:.75'
      button.addEventListener('click', e => { e.stopPropagation(); leave() }, true)
    }
    shown.appendChild(button)
  }, true)
})()"#;

const MEDIA_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection --enable-features=HardwareMediaKeyHandling";

// The files a web tab can hand to Sidepage as books rather than leave in the downloads.
fn is_book(url: &Url) -> bool {
  let path = url.path().to_ascii_lowercase();
  [".pdf", ".epub", ".djvu", ".docx", ".pptx", ".mobi", ".azw3", ".fb2", ".cbz"].iter().any(|ending| path.ends_with(ending))
}

fn bounds(x: f64, y: f64, w: f64, h: f64) -> tauri::Rect {
  tauri::Rect { position: LogicalPosition::new(x, y).into(), size: LogicalSize::new(w.max(1.0), h.max(1.0)).into() }
}

#[tauri::command]
pub async fn web_open(app: AppHandle, label: String, url: String, x: f64, y: f64, w: f64, h: f64) -> Result<(), String> {
  let parsed = Url::parse(&url).map_err(|e| format!("{e}"))?;
  if !matches!(parsed.scheme(), "http" | "https") { return Err("only web pages".into()) }
  if let Some(open) = app.get_webview(&label) {
    let _ = open.set_bounds(bounds(x, y, w, h));
    return open.show().map_err(|e| e.to_string());
  }
  let window = app.get_window("main").ok_or("no window")?;
  let (opens, loads, titles, books, saves) = (app.clone(), app.clone(), app.clone(), app.clone(), app.clone());
  let (on_load, on_title) = (label.clone(), label.clone());
  let downloads = app.path().download_dir().ok();
  let builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed))
    // The same as the main window's (tauri.conf.json): web views sharing a folder must share these. With them, the
    // keyboard's and earbuds' media keys (play, pause, next) reach a video playing in a web tab.
    .additional_browser_args(MEDIA_ARGS)
    // Pinching and Ctrl with the wheel zoom a web page, as in any browser.
    .zoom_hotkeys_enabled(true)
    .initialization_script(PAGE_SCRIPT)
    // A link to a PDF or an e-book opens it as a book in Sidepage instead.
    .on_navigation(move |url| {
      // The page's own button (or Escape) for leaving Sidepage's full screen asks for this address; it never loads.
      if url.host_str() == Some("leave-full-screen.sidepage.invalid") { let _ = books.emit("web-leave-focus", ()); return false }
      if is_book(url) { let _ = books.emit("web-book", url.to_string()); return false }
      true
    })
    // Anything else downloaded goes to the Downloads folder; Sidepage says so, and opens it if it can.
    .on_download(move |_view, event| {
      match event {
        DownloadEvent::Requested { url, destination } => {
          if let Some(folder) = &downloads {
            let name = destination.file_name().map(|n| n.to_owned()).or_else(|| url.path_segments().and_then(|mut s| s.next_back()).map(|n| n.into())).unwrap_or_else(|| "download".into());
            *destination = folder.join(name);
          }
        }
        DownloadEvent::Finished { path, success, .. } => {
          if let (true, Some(path)) = (success, path) { let _ = saves.emit("web-download", path.to_string_lossy().to_string()); }
        }
        _ => {}
      }
      true
    })
    .on_new_window(move |url, _| {
      if matches!(url.scheme(), "http" | "https") {
        // A file meant for a new tab (a PDF, slides): opened as a book rather than as an empty web tab.
        if is_book(&url) { let _ = opens.emit("web-book", url.to_string()); } else { let _ = opens.emit("open-web", url.to_string()); }
      }
      NewWindowResponse::Deny
    })
    .on_page_load(move |view, payload| {
      let _ = loads.emit("web-page", (on_load.clone(), payload.url().to_string()));
      // A PDF whose address does not say so (arxiv.org/pdf/…) opens as a book too, and the tab goes back.
      if matches!(payload.event(), tauri::webview::PageLoadEvent::Finished) {
        #[cfg(windows)]
        keep_sign_ins(&view);
        let (tells, url, back) = (loads.clone(), payload.url().to_string(), view.clone());
        let _ = view.eval_with_callback("document.contentType", move |kind| {
          if kind.contains("application/pdf") {
            let _ = tells.emit("web-book", url.clone());
            let _ = back.eval("history.length > 1 && history.back()");
          }
        });
      }
    })
    .on_document_title_changed(move |view, title| {
      #[cfg(windows)]
      keep_sign_ins(&view);
      let _ = titles.emit("web-title", (on_title.clone(), title));
    });
  let view = window.add_child(builder, LogicalPosition::new(x, y), LogicalSize::new(w.max(1.0), h.max(1.0))).map_err(|e| e.to_string())?;
  // A video gone full screen fills the whole Sidepage window, as in a browser; Sidepage is told, to give it room.
  #[cfg(windows)]
  {
    let (tells, which) = (app.clone(), label.clone());
    let _ = view.with_webview(move |webview| unsafe {
      if let Ok(core) = webview.controller().CoreWebView2() {
        let tells = tells.clone();
        let which = which.clone();
        let handler = webview2_com::ContainsFullScreenElementChangedEventHandler::create(Box::new(move |sender, _| {
          let mut full = windows::core::BOOL(0);
          if let Some(sender) = sender { let _ = sender.ContainsFullScreenElement(&mut full); }
          let _ = tells.emit("web-fullscreen", (which.clone(), full.as_bool()));
          Ok(())
        }));
        let mut token = 0i64;
        let _ = core.add_ContainsFullScreenElementChanged(&handler, &mut token);
      }
    });
  }
  Ok(())
}

// Signed in stays signed in. Many sites sign a person in with a cookie that lasts only while the browser is open; a
// browser that brings back its last session keeps it, and so does Sidepage: such a cookie is given an end date (400
// days on, the longest a browser allows, renewed on every visit), so a sign-in survives closing Sidepage and its
// updates. The cookies stay in Sidepage's own browser profile, which Windows keeps encrypted for the person's account;
// nothing is copied out or sent anywhere. Done after a page loads or its title changes, at most every ten seconds.
#[cfg(windows)]
pub fn keep_sign_ins(view: &tauri::Webview) {
  use std::sync::atomic::{AtomicU64, Ordering};
  use std::time::{SystemTime, UNIX_EPOCH};
  static LAST: AtomicU64 = AtomicU64::new(0);
  let now = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0);
  if now.saturating_sub(LAST.swap(now, Ordering::Relaxed)) < 10 { return }
  let _ = view.with_webview(move |webview| unsafe {
    use webview2_com::Microsoft::Web::WebView2::Win32::{ICoreWebView2_2, ICoreWebView2CookieList};
    use windows::core::Interface;
    let Ok(core) = webview.controller().CoreWebView2() else { return };
    let Ok(core) = core.cast::<ICoreWebView2_2>() else { return };
    let Ok(cookies) = core.CookieManager() else { return };
    let keeper = cookies.clone();
    let until = now as f64 + 400.0 * 86_400.0;
    let handler = webview2_com::GetCookiesCompletedHandler::create(Box::new(move |result, list: Option<ICoreWebView2CookieList>| {
      result?;
      let Some(list) = list else { return Ok(()) };
      let mut count = 0u32;
      list.Count(&mut count)?;
      for i in 0..count {
        let cookie = list.GetValueAtIndex(i)?;
        let mut session = windows::core::BOOL(0);
        cookie.IsSession(&mut session)?;
        if session.as_bool() {
          cookie.SetExpires(until)?;
          keeper.AddOrUpdateCookie(&cookie)?;
        }
      }
      Ok(())
    }));
    let _ = cookies.GetCookies(windows::core::w!(""), &handler);
  });
}

// A file a page links to (a PDF, slides, an e-book), fetched with the web tabs' own cookies, as the page itself would:
// a course site or a drive gives its files only to the signed-in reader. Kept in Sidepage's cache; Sidepage opens it.
#[derive(serde::Serialize)]
pub struct Fetched { path: String, name: String, mime: String }

#[tauri::command]
pub async fn web_fetch_file(app: AppHandle, url: String, name: String) -> Result<Fetched, String> {
  use tauri_plugin_http::reqwest;
  let parsed = Url::parse(&url).map_err(|e| format!("{e}"))?;
  if !matches!(parsed.scheme(), "http" | "https") { return Err("only web files".into()) }
  // Every web tab shares one cookie store; any of Sidepage's web views can read it.
  let view = app.webviews().into_values().next().ok_or("no web view")?;
  let cookies = view.cookies_for_url(parsed.clone()).unwrap_or_default()
    .iter().map(|c| format!("{}={}", c.name(), c.value())).collect::<Vec<_>>().join("; ");
  let client = reqwest::Client::builder().redirect(reqwest::redirect::Policy::limited(10)).build().map_err(|e| e.to_string())?;
  let mut request = client.get(parsed)
    .header("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36 Edg/140.0.0.0");
  if !cookies.is_empty() { request = request.header("Cookie", cookies) }
  let answer = request.send().await.map_err(|e| e.to_string())?;
  if !answer.status().is_success() { return Err(format!("The site answered {}.", answer.status().as_u16())) }
  let mime = answer.headers().get("content-type").and_then(|v| v.to_str().ok()).unwrap_or("").to_string();
  // The name the site gives (Content-Disposition), else the one asked for, else the address's last part.
  let given = answer.headers().get("content-disposition").and_then(|v| v.to_str().ok()).and_then(|v| {
    let lower = v.to_ascii_lowercase();
    let at = lower.find("filename*=").map(|i| (i + 10, true)).or_else(|| lower.find("filename=").map(|i| (i + 9, false)))?;
    let mut value = v[at.0..].split(';').next()?.trim().trim_matches('"').to_string();
    if at.1 { if let Some(i) = value.find("''") { value = value[i + 2..].to_string() } }
    Some(value)
  });
  let last = answer.url().path_segments().and_then(|mut s| s.next_back()).unwrap_or("download").to_string();
  let mut called = given.filter(|n| !n.is_empty()).unwrap_or_else(|| if name.is_empty() { last } else { name });
  called = percent_decode(&called).replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
  if mime.contains("application/pdf") && !called.to_ascii_lowercase().ends_with(".pdf") { called.push_str(".pdf") }
  let bytes = answer.bytes().await.map_err(|e| e.to_string())?;
  let folder = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("web");
  let _ = std::fs::remove_dir_all(&folder);
  std::fs::create_dir_all(&folder).map_err(|e| e.to_string())?;
  let path = folder.join(&called);
  std::fs::write(&path, &bytes).map_err(|e| e.to_string())?;
  Ok(Fetched { path: path.to_string_lossy().into_owned(), name: called, mime })
}

fn percent_decode(text: &str) -> String {
  let bytes = text.as_bytes();
  let mut out = Vec::with_capacity(bytes.len());
  let mut i = 0;
  while i < bytes.len() {
    if bytes[i] == b'%' && i + 2 < bytes.len() {
      if let Ok(byte) = u8::from_str_radix(&text[i + 1..i + 3], 16) { out.push(byte); i += 3; continue; }
    }
    out.push(bytes[i]);
    i += 1;
  }
  String::from_utf8_lossy(&out).into_owned()
}

// The words of the page a tab shows now, as the reader sees them: what Ask AI reads, straight from the tab.
#[tauri::command]
pub async fn web_text(app: AppHandle, label: String) -> Result<String, String> {
  let Some(view) = app.get_webview(&label) else { return Err("no such tab".into()) };
  let (tx, rx) = std::sync::mpsc::channel::<String>();
  view.eval_with_callback("JSON.stringify({ title: document.title, url: location.href, text: document.body ? document.body.innerText : '' })", move |answer| { let _ = tx.send(answer); })
    .map_err(|e| e.to_string())?;
  tauri::async_runtime::spawn_blocking(move || rx.recv_timeout(std::time::Duration::from_secs(8)))
    .await.map_err(|e| e.to_string())?
    .map_err(|_| "the page did not answer".to_string())
}

#[tauri::command]
pub async fn web_place(app: AppHandle, label: String, x: f64, y: f64, w: f64, h: f64, shown: bool) -> Result<(), String> {
  let Some(view) = app.get_webview(&label) else { return Ok(()) };
  if shown {
    view.set_bounds(bounds(x, y, w, h)).map_err(|e| e.to_string())?;
    view.show().map_err(|e| e.to_string())
  } else {
    view.hide().map_err(|e| e.to_string())
  }
}

#[tauri::command]
pub async fn web_go(app: AppHandle, label: String, to: String) -> Result<(), String> {
  let Some(view) = app.get_webview(&label) else { return Ok(()) };
  match to.as_str() {
    "back" => view.eval("history.back()"),
    "forward" => view.eval("history.forward()"),
    "reload" => view.eval("location.reload()"),
    "leave-fullscreen" => view.eval("document.fullscreenElement && document.exitFullscreen()"),
    // Sidepage's own script for the page (see src/lib/webTabs.ts): the button that leaves its full screen.
    script if script.starts_with("script:") => view.eval(&script[7..]),
    address => {
      let parsed = Url::parse(address).map_err(|e| format!("{e}"))?;
      if !matches!(parsed.scheme(), "http" | "https") { return Err("only web pages".into()) }
      view.navigate(parsed)
    }
  }.map_err(|e| e.to_string())
}

// Sidepage's page started afresh (a reload): the web tabs it made before are no one's any more.
#[tauri::command]
pub async fn web_close_all(app: AppHandle) -> Result<(), String> {
  for (label, view) in app.webviews() {
    if label.starts_with("web") { let _ = view.close(); }
  }
  Ok(())
}

#[tauri::command]
pub async fn web_close(app: AppHandle, label: String) -> Result<(), String> {
  if let Some(view) = app.get_webview(&label) { view.close().map_err(|e| e.to_string())?; }
  Ok(())
}
