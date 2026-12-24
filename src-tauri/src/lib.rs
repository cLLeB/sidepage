#[cfg(desktop)]
mod ai;
#[cfg(windows)]
mod asks;
#[cfg(desktop)]
mod beside;
#[cfg(desktop)]
mod web;
use std::sync::Mutex;
#[cfg(desktop)]
use tauri::{Emitter, Manager};

// Files the reader opened with Sidepage from outside (a double-click, "Open with", a file dropped on the Dock
// icon) and the page has not taken yet. On Windows and Linux they come as the program's arguments, from the first
// copy started or from a second one; on macOS the system hands them over in an "Opened" event. The page takes
// them with `take_opened`, at start and whenever an "open-pending" event says there are more.
static OPENED: Mutex<Vec<String>> = Mutex::new(Vec::new());

fn remember(path: &str) {
  if std::path::Path::new(path).is_file() {
    OPENED.lock().unwrap().push(path.to_string());
  }
}

#[tauri::command]
fn take_opened() -> Vec<String> {
  std::mem::take(&mut *OPENED.lock().unwrap())
}

// A file's bytes: one opened from outside, or one Android copied into the app's own space.
#[tauri::command]
fn read_path(path: String) -> Result<tauri::ipc::Response, String> {
  std::fs::read(path).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}

// A file read a stretch at a time, where it lies: a 100 GB offline Wikipedia opens at once and nothing is copied.
#[tauri::command]
fn file_size(path: String) -> Result<u64, String> {
  std::fs::metadata(path).map(|m| m.len()).map_err(|e| e.to_string())
}

fn read_stretch(path: &str, offset: u64, length: u64) -> std::io::Result<Vec<u8>> {
  use std::io::{Read, Seek, SeekFrom};
  let mut file = std::fs::File::open(path)?;
  file.seek(SeekFrom::Start(offset))?;
  let mut bytes = Vec::with_capacity(length.min(64 * 1024 * 1024) as usize);
  file.take(length).read_to_end(&mut bytes)?;
  Ok(bytes)
}

#[tauri::command]
fn read_range(path: String, offset: u64, length: u64) -> Result<tauri::ipc::Response, String> {
  read_stretch(&path, offset, length).map(tauri::ipc::Response::new).map_err(|e| e.to_string())
}

// A file the reader opened and changed (a text, a spreadsheet), saved back where it came from. It is written beside
// itself first and then put in place, so a failure halfway never leaves half a file.
#[tauri::command]
fn write_path(request: tauri::ipc::Request) -> Result<(), String> {
  let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("nothing to write".into()) };
  let path = request.headers().get("path").and_then(|v| v.to_str().ok()).map(percent_decode).ok_or("no path given")?;
  write_back(&path, bytes)
}

fn write_back(path: &str, bytes: &[u8]) -> Result<(), String> {
  let target = std::path::Path::new(path);
  if !target.is_file() { return Err("The file is not where it was opened from any more.".into()); }
  let fresh = target.with_extension(format!("{}.sidepage-saving", target.extension().and_then(|e| e.to_str()).unwrap_or("")));
  std::fs::write(&fresh, bytes).map_err(|e| e.to_string())?;
  std::fs::rename(&fresh, target).map_err(|e| { let _ = std::fs::remove_file(&fresh); e.to_string() })
}

#[cfg(test)]
mod tests {
  use super::*;

  fn scratch(name: &str, bytes: &[u8]) -> String {
    let path = std::env::temp_dir().join(format!("sidepage-test-{}-{name}", std::process::id()));
    std::fs::write(&path, bytes).unwrap();
    path.to_string_lossy().into_owned()
  }

  #[test]
  fn reads_a_stretch_and_stops_at_the_end() {
    let path = scratch("range.bin", &(0u8..=255).collect::<Vec<_>>());
    assert_eq!(read_stretch(&path, 10, 4).unwrap(), vec![10, 11, 12, 13]);
    assert_eq!(read_stretch(&path, 250, 100).unwrap(), vec![250, 251, 252, 253, 254, 255]);
    assert!(read_stretch(&path, 1000, 10).unwrap().is_empty());
    std::fs::remove_file(path).unwrap();
  }

  #[test]
  fn writes_back_in_place_and_leaves_nothing_beside_it() {
    let path = scratch("notes.txt", b"before");
    write_back(&path, b"after, and longer").unwrap();
    assert_eq!(std::fs::read(&path).unwrap(), b"after, and longer");
    assert!(!std::path::Path::new(&format!("{path}.sidepage-saving")).exists());
    assert!(!std::path::Path::new(&path.replace("notes.txt", "notes.txt.sidepage-saving")).exists());
    std::fs::remove_file(path).unwrap();
  }

  #[test]
  fn will_not_write_a_file_that_is_gone() {
    let missing = std::env::temp_dir().join("sidepage-test-never-there.txt");
    assert!(write_back(&missing.to_string_lossy(), b"x").is_err());
    assert!(!missing.exists());
  }

  #[test]
  fn reads_a_percent_encoded_path() {
    assert_eq!(percent_decode("C%3A%5CUsers%5Cme%5Cnotes%20%C3%A9t%C3%A9.txt"), "C:\\Users\\me\\notes été.txt");
  }
}

// A recording opened from the computer, played as it is read (seeking included) through the asset protocol, which
// is let at this one file and no other.
#[cfg(desktop)]
#[tauri::command]
fn allow_stream(app: tauri::AppHandle, path: String) -> Result<(), String> {
  app.asset_protocol_scope().allow_file(&path).map_err(|e| e.to_string())
}

// Sharing a book: a copy is put under its own name in Sidepage's cache, where the phone's share sheet (Android)
// or the clipboard (a computer) can hand it to WhatsApp, an email or anything else. Its path is given back.
#[tauri::command]
fn share_file(app: tauri::AppHandle, request: tauri::ipc::Request) -> Result<String, String> {
  use tauri::Manager;
  let tauri::ipc::InvokeBody::Raw(bytes) = request.body() else { return Err("no file given".into()) };
  let name = request.headers().get("name").and_then(|v| v.to_str().ok()).unwrap_or("book");
  let name = percent_decode(name).replace(['/', '\\', ':', '*', '?', '"', '<', '>', '|'], "_");
  let dir = app.path().app_cache_dir().map_err(|e| e.to_string())?.join("share");
  let _ = std::fs::remove_dir_all(&dir);
  std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
  let path = dir.join(if name.trim().is_empty() { "book".to_string() } else { name });
  std::fs::write(&path, bytes).map_err(|e| e.to_string())?;
  Ok(path.to_string_lossy().into_owned())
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

// On a computer, the file itself is put on the clipboard, as the file manager's Copy does: pasted into WhatsApp,
// an email or a chat, it arrives as the file.
#[cfg(desktop)]
#[tauri::command]
fn copy_file(path: String) -> Result<(), String> {
  use std::process::Command;
  #[cfg(windows)]
  let done = {
    use std::os::windows::process::CommandExt;
    Command::new("powershell").args(["-NoProfile", "-NonInteractive", "-Command", "Set-Clipboard -LiteralPath $env:SIDEPAGE_SHARE"])
      .env("SIDEPAGE_SHARE", &path).creation_flags(0x0800_0000).status().map(|s| s.success()).unwrap_or(false)
  };
  #[cfg(target_os = "macos")]
  let done = Command::new("osascript").args(["-e", "on run argv", "-e", "set the clipboard to (POSIX file (item 1 of argv))", "-e", "end run", &path])
    .status().map(|s| s.success()).unwrap_or(false);
  #[cfg(all(unix, not(target_os = "macos")))]
  let done = {
    use std::io::Write;
    use std::process::Stdio;
    let list = format!("file://{}
", path.replace(' ', "%20"));
    let tries: [(&str, &[&str]); 2] = [("wl-copy", &["-t", "text/uri-list"]), ("xclip", &["-selection", "clipboard", "-t", "text/uri-list", "-i"])];
    tries.iter().any(|(tool, args)| {
      Command::new(tool).args(*args).stdin(Stdio::piped()).spawn().ok().map(|mut child| {
        let _ = child.stdin.take().map(|mut input| input.write_all(list.as_bytes()));
        child.wait().map(|s| s.success()).unwrap_or(false)
      }).unwrap_or(false)
    })
  };
  if done { Ok(()) } else { Err("the clipboard could not take the file".into()) }
}

// A folder the reader opened in Sidepage: its readable files and subfolders, as a tree (hidden folders and the
// usual heaps of program files left out, at most a few thousand entries).
#[derive(serde::Serialize)]
struct Entry { id: String, name: String, children: Option<Vec<Entry>>, size: u64, changed: Option<u64> }

// Whether a file belongs in a folder's list: of a kind asked for, or ("*") any file that is not the system's own
// clutter (Windows' and macOS's hidden notes, an Office document's lock file, a download not finished).
fn wanted(name: &str, kinds: &[String]) -> bool {
  let lower = name.to_lowercase();
  if kinds.iter().any(|kind| kind == "*") {
    return !(lower == "desktop.ini" || lower == "thumbs.db" || lower.starts_with("~$") || lower.ends_with(".tmp") || lower.ends_with(".crdownload") || lower.ends_with(".part") || lower.ends_with(".sidepage-saving"));
  }
  kinds.iter().any(|kind| lower.ends_with(&format!(".{kind}")))
}

fn walk(root: &std::path::Path, dir: &std::path::Path, kinds: &[String], depth: u32, budget: &mut u32) -> Vec<Entry> {
  let mut found = Vec::new();
  if depth > 8 || *budget == 0 { return found; }
  let Ok(read) = std::fs::read_dir(dir) else { return found };
  let mut items: Vec<_> = read.flatten().collect();
  items.sort_by_key(|item| item.file_name().to_string_lossy().to_lowercase());
  for item in items {
    if *budget == 0 { break; }
    let name = item.file_name().to_string_lossy().into_owned();
    if name.starts_with('.') || ["node_modules", "$RECYCLE.BIN", "System Volume Information"].contains(&name.as_str()) { continue; }
    let path = item.path();
    let id = path.strip_prefix(root).unwrap_or(&path).to_string_lossy().replace('\\', "/");
    if path.is_dir() {
      let children = walk(root, &path, kinds, depth + 1, budget);
      if !children.is_empty() { found.push(Entry { id, name, children: Some(children), size: 0, changed: None }); }
    } else if wanted(&name, kinds) {
      *budget -= 1;
      let about = item.metadata().ok();
      // When it was last changed, in milliseconds, as the page counts time.
      let changed = about.as_ref().and_then(|m| m.modified().ok()).and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map(|t| t.as_millis() as u64);
      found.push(Entry { id, name, children: None, size: about.map(|m| m.len()).unwrap_or(0), changed });
    }
  }
  found
}

#[tauri::command]
fn list_folder(path: String, kinds: Vec<String>) -> Result<Vec<Entry>, String> {
  let root = std::path::PathBuf::from(&path);
  if !root.is_dir() { return Err("This folder is not there any more.".into()); }
  let mut budget = 5000;
  Ok(walk(&root, &root, &kinds, 0, &mut budget))
}

// The AI commands exist on computers only: a phone cannot start other programs.
#[cfg(desktop)]
fn handlers() -> impl Fn(tauri::ipc::Invoke) -> bool {
  tauri::generate_handler![take_opened, read_path, file_size, read_range, write_path, allow_stream, list_folder, share_file, copy_file, beside::beside, beside::jot_key, beside::step_back, ai::ai_tools, ai::ai_start, ai::ai_stop, web::web_open, web::web_place, web::web_go, web::web_close, web::web_close_all, web::web_text, web::web_fetch_file, #[cfg(windows)] asks::leave_answer]
}
#[cfg(mobile)]
fn handlers() -> impl Fn(tauri::ipc::Invoke) -> bool {
  tauri::generate_handler![take_opened, read_path, file_size, read_range, write_path, list_folder, share_file]
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
  if let Some(path) = std::env::args().nth(1) {
    remember(&path);
  }
  let builder = tauri::Builder::default();
  // Only one Sidepage at a time on a computer: a second one brings the first to the front with its file.
  #[cfg(desktop)]
  let builder = builder.plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
    if let Some(window) = app.get_webview_window("main") {
      let _ = window.unminimize();
      let _ = window.set_focus();
    }
    if let Some(path) = argv.get(1) {
      remember(path);
      let _ = app.emit("open-pending", ());
    }
  }));
  #[cfg(desktop)]
  let builder = builder
    .manage(ai::Running::default())
    .manage(beside::Before::default())
    .plugin(tauri_plugin_updater::Builder::new().build())
    .plugin(tauri_plugin_process::init());
  builder
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init())
    .plugin(tauri_plugin_http::init())
    // The opener's own click catcher is left out: it is put into every web view, the web tabs' pages too, where it
    // swallowed every link meant for a new tab. Sidepage's window sends its links itself (see src/main.tsx).
    .plugin(tauri_plugin_opener::Builder::new().open_js_links_on_click(false).build())
    .invoke_handler(handlers())
    .setup(|_app| {
      // A pinch on a touchpad reaches the page only while the web view's own pinch zoom is on: switched off (as Tauri
      // leaves it), the pinch is dropped before the page hears of it. The page keeps the window itself from being
      // magnified, and zooms what is under the fingers (see src/main.tsx and src/lib/pinch.ts).
      #[cfg(windows)]
      if let Some(window) = _app.get_webview_window("main") {
        let app = _app.handle().clone();
        let _ = window.with_webview(move |webview| unsafe {
          use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Settings5;
          use windows::core::Interface;
          if let Ok(core) = webview.controller().CoreWebView2() {
            if let Ok(settings) = core.Settings() {
              if let Ok(settings) = settings.cast::<ICoreWebView2Settings5>() {
                let _ = settings.SetIsPinchZoomEnabled(true);
              }
            }
            // The web view's own right-click menu offers to Share the page: what it shares is the app's inner
            // address (http://tauri.localhost/), of no use to anyone. That item is taken out; More, Share sends the
            // book itself.
            if let Ok(core) = core.cast::<webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_11>() {
              let handler = webview2_com::ContextMenuRequestedEventHandler::create(Box::new(|_sender, args| {
                let Some(args) = args else { return Ok(()) };
                let items = args.MenuItems()?;
                let mut count = 0u32;
                items.Count(&mut count)?;
                for index in (0..count).rev() {
                  let item = items.GetValueAtIndex(index)?;
                  let mut name = windows::core::PWSTR::null();
                  item.Name(&mut name)?;
                  let name = webview2_com::take_pwstr(name);
                  if name == "share" || name == "webCapture" { items.RemoveValueAtIndex(index)?; }
                }
                Ok(())
              }));
              let mut token = 0i64;
              let _ = core.add_ContextMenuRequested(&handler, &mut token);
            }
            asks::ask_as_sidepage(&app, &core);
            // A page asking for a window of its own (a link meant for a new tab) would get a bare browser window
            // beside Sidepage. It opens as one of Sidepage's own tabs instead (see src/lib/links.ts).
            let app = app.clone();
            let environment = webview.environment();
            let opener = webview2_com::NewWindowRequestedEventHandler::create(Box::new(move |_sender, args| {
              let Some(args) = args else { return Ok(()) };
              let mut uri = windows::core::PWSTR::null();
              args.Uri(&mut uri)?;
              let uri = webview2_com::take_pwstr(uri);
              if asks::is_recorder(&uri) { return asks::open_recorder(&app, &environment, args); }
              args.SetHandled(true)?;
              if uri.starts_with("http://") || uri.starts_with("https://") {
                use tauri::Emitter;
                let _ = app.emit("open-web", uri);
              }
              Ok(())
            }));
            let mut token = 0i64;
            let _ = core.add_NewWindowRequested(&opener, &mut token);
          }
        });
      }
      Ok(())
    })
    .build(tauri::generate_context!())
    .expect("error while building tauri application")
    .run(|_app, _event| {
      // macOS hands files over in an event, at start and while running.
      #[cfg(target_os = "macos")]
      if let tauri::RunEvent::Opened { urls } = _event {
        for url in urls {
          if let Ok(path) = url.to_file_path() {
            remember(&path.to_string_lossy());
          }
        }
        let _ = _app.emit("open-pending", ());
      }
    });
}
