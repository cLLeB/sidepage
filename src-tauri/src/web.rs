// Web pages as Sidepage tabs (src/viewers/WebView.tsx): each is a real web view of its own, laid inside the main
// window exactly over its tab's area, moved and resized with the tab, hidden when the tab is not in front or when a
// menu of Sidepage's opens over it. The page runs as it does in a browser; it cannot reach Sidepage (it is given
// none of the app's commands). A link it opens in a new window comes back as another Sidepage tab.
// The commands are async: run on the main thread (as a plain command is on Windows), making a web view waits on that
// same thread and the whole app freezes.
use tauri::{AppHandle, Emitter, LogicalPosition, LogicalSize, Manager, Url, WebviewBuilder, WebviewUrl};
use tauri::webview::NewWindowResponse;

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
  let (opens, loads, titles) = (app.clone(), app.clone(), app.clone());
  let (on_load, on_title) = (label.clone(), label.clone());
  let builder = WebviewBuilder::new(&label, WebviewUrl::External(parsed))
    .on_new_window(move |url, _| {
      if matches!(url.scheme(), "http" | "https") { let _ = opens.emit("open-web", url.to_string()); }
      NewWindowResponse::Deny
    })
    .on_page_load(move |_view, payload| { let _ = loads.emit("web-page", (on_load.clone(), payload.url().to_string())); })
    .on_document_title_changed(move |_view, title| { let _ = titles.emit("web-title", (on_title.clone(), title)); });
  window.add_child(builder, LogicalPosition::new(x, y), LogicalSize::new(w.max(1.0), h.max(1.0))).map_err(|e| e.to_string())?;
  Ok(())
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
    address => {
      let parsed = Url::parse(address).map_err(|e| format!("{e}"))?;
      if !matches!(parsed.scheme(), "http" | "https") { return Err("only web pages".into()) }
      view.navigate(parsed)
    }
  }.map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn web_close(app: AppHandle, label: String) -> Result<(), String> {
  if let Some(view) = app.get_webview(&label) { view.close().map_err(|e| e.to_string())?; }
  Ok(())
}
