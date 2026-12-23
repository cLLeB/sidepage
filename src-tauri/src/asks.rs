// Whatever asks for a person's leave, or tells them something is going on, is called Sidepage. Left to itself the web
// view on Windows names the page's address, and the address of Sidepage's own page is http://tauri.localhost (it stays
// that: everything the reader keeps in the app belongs to that address).
// - The microphone, the camera, the location: the web view's question is held back, and Sidepage's own page asks it
//   (src/Asks.tsx) and answers with `leave_answer`.
// - Recording the screen: the window for choosing what to record, and the bar shown while it goes on, cannot be replaced.
//   They name whichever page asks, so a small web view whose address is https://sidepage does the recording
//   (src/lib/screen.ts, src/recorder.ts). Its page is one of the app's own files, and never comes from the network.
// On macOS and Android the system asks, by the app's name.
#![allow(unsafe_op_in_unsafe_fn)]
use std::cell::{Cell, RefCell};
use std::collections::HashMap;
use tauri::{AppHandle, Emitter, Manager};
use webview2_com::Microsoft::Web::WebView2::Win32::*;
use webview2_com::*;
use windows::core::{w, Interface, HSTRING, PWSTR};
use windows::Win32::Foundation::{HWND, RECT};
use windows::Win32::UI::WindowsAndMessaging::{FindWindowExW, SetWindowPos, HWND_TOP, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE};

const HOME: &str = "http://tauri.localhost";
const RECORDER: &str = "https://sidepage/";

thread_local! {
  // Both belong to the main thread, where the web view lives.
  static WAITING: RefCell<HashMap<u32, (ICoreWebView2PermissionRequestedEventArgs, ICoreWebView2Deferral)>> = RefCell::new(HashMap::new());
  static NEXT: Cell<u32> = const { Cell::new(1) };
  static RECORDING: RefCell<Option<ICoreWebView2Controller>> = const { RefCell::new(None) };
}

fn text(read: impl FnOnce(*mut PWSTR) -> windows::core::Result<()>) -> windows::core::Result<String> {
  let mut value = PWSTR::null();
  read(&mut value)?;
  Ok(take_pwstr(value))
}

pub unsafe fn ask_as_sidepage(app: &AppHandle, core: &ICoreWebView2) {
  let app = app.clone();
  let handler = PermissionRequestedEventHandler::create(Box::new(move |_, args| {
    let Some(args) = args else { return Ok(()) };
    let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
    args.PermissionKind(&mut kind)?;
    let kind = match kind {
      COREWEBVIEW2_PERMISSION_KIND_MICROPHONE => "microphone",
      COREWEBVIEW2_PERMISSION_KIND_CAMERA => "camera",
      COREWEBVIEW2_PERMISSION_KIND_GEOLOCATION => "location",
      COREWEBVIEW2_PERMISSION_KIND_NOTIFICATIONS => "notifications",
      _ => return Ok(()),
    };
    // A page of someone else's shown inside Sidepage goes on asking in its own name.
    let from = text(|uri| args.Uri(uri))?;
    if from.trim_end_matches('/') != HOME { return Ok(()) }
    let id = NEXT.with(|next| next.replace(next.get() + 1));
    let wait = args.GetDeferral()?;
    WAITING.with(|all| all.borrow_mut().insert(id, (args, wait)));
    let _ = app.emit_to("main", "ask-leave", serde_json::json!({ "id": id, "kind": kind }));
    Ok(())
  }));
  let mut token = 0i64;
  let _ = core.add_PermissionRequested(&handler, &mut token);
}

#[tauri::command]
pub fn leave_answer(app: AppHandle, id: u32, allow: bool) {
  let _ = app.run_on_main_thread(move || {
    let Some((args, wait)) = WAITING.with(|all| all.borrow_mut().remove(&id)) else { return };
    unsafe {
      let _ = args.SetState(if allow { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY });
      if !allow {
        if let Ok(args) = args.cast::<ICoreWebView2PermissionRequestedEventArgs3>() { let _ = args.SetSavesInProfile(false); }
      }
      let _ = wait.Complete();
    }
  });
}

pub fn is_recorder(uri: &str) -> bool { uri.starts_with(RECORDER) }

// Where the recorder's view is while something is being chosen: at the top in the middle, the size of the web view's own
// window for choosing, which is drawn inside it.
fn while_choosing(app: &AppHandle) -> RECT {
  let window = app.get_window("main");
  let scale = window.as_ref().and_then(|w| w.scale_factor().ok()).unwrap_or(1.0);
  let (wide, high) = window.and_then(|w| w.inner_size().ok()).map(|s| (s.width as i32, s.height as i32)).unwrap_or((1000, 700));
  let (w, h) = (((616.0 * scale) as i32).min(wide), ((544.0 * scale) as i32).min(high));
  let (left, top) = ((wide - w) / 2, ((high - h) / 3).max(0));
  RECT { left, top, right: left + w, bottom: top + h }
}

fn close_recorder() {
  if let Some(controller) = RECORDING.with(|r| r.borrow_mut().take()) { unsafe { let _ = controller.Close(); } }
}

pub unsafe fn open_recorder(app: &AppHandle, environment: &ICoreWebView2Environment, args: ICoreWebView2NewWindowRequestedEventArgs) -> windows::core::Result<()> {
  close_recorder();
  args.SetHandled(true)?;
  let Some(parent) = app.get_window("main").and_then(|w| w.hwnd().ok()) else { return Ok(()) };
  let wait = args.GetDeferral()?;
  let parent = HWND(parent.0);
  let (app, env, over) = (app.clone(), environment.clone(), parent.0 as isize);
  let ready = CreateCoreWebView2ControllerCompletedHandler::create(Box::new(move |result, controller| {
    let made = match (result, controller) {
      (Ok(()), Some(controller)) => set_up_recorder(&app, &env, &controller, &args).map(|_| controller),
      (Err(error), _) => Err(error),
      _ => Err(windows::core::Error::empty()),
    };
    if let Ok(controller) = made {
      RECORDING.with(|r| r.borrow_mut().replace(controller));
      // Made under the app's own web view: brought above it. The app's own ones each lie in a window of Tauri's.
      if let Ok(view) = FindWindowExW(Some(HWND(over as _)), None, w!("Chrome_WidgetWin_0"), None) {
        let _ = SetWindowPos(view, Some(HWND_TOP), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
      }
    }
    wait.Complete()
  }));
  environment.CreateCoreWebView2Controller(parent, &ready)
}

unsafe fn set_up_recorder(app: &AppHandle, environment: &ICoreWebView2Environment, controller: &ICoreWebView2Controller, args: &ICoreWebView2NewWindowRequestedEventArgs) -> windows::core::Result<()> {
  let core = controller.CoreWebView2()?;
  let mut token = 0i64;
  controller.SetBounds(while_choosing(app))?;
  // Its pages are the app's own files.
  core.AddWebResourceRequestedFilter(w!("https://sidepage/*"), COREWEBVIEW2_WEB_RESOURCE_CONTEXT_ALL)?;
  let (files, env) = (app.clone(), environment.clone());
  core.add_WebResourceRequested(&WebResourceRequestedEventHandler::create(Box::new(move |_, args| {
    let Some(args) = args else { return Ok(()) };
    let request = args.Request()?;
    let uri = text(|uri| request.Uri(uri))?;
    let path = uri.strip_prefix(RECORDER).unwrap_or("").split(['?', '#']).next().unwrap_or("").to_string();
    let response = match files.asset_resolver().get(path) {
      Some(file) => {
        let body = windows::Win32::UI::Shell::SHCreateMemStream(Some(&file.bytes));
        env.CreateWebResourceResponse(body.as_ref(), 200, w!("OK"), &HSTRING::from(format!("Content-Type: {}", file.mime_type)))?
      }
      None => env.CreateWebResourceResponse(None, 404, w!("Not Found"), w!(""))?,
    };
    args.SetResponse(&response)
  })), &mut token)?;
  // It never goes anywhere else.
  core.add_NavigationStarting(&NavigationStartingEventHandler::create(Box::new(|_, args| {
    let Some(args) = args else { return Ok(()) };
    if !is_recorder(&text(|uri| args.Uri(uri))?) { args.SetCancel(true)?; }
    Ok(())
  })), &mut token)?;
  // The microphone was asked for by Sidepage's page just before.
  core.add_PermissionRequested(&PermissionRequestedEventHandler::create(Box::new(|_, args| {
    let Some(args) = args else { return Ok(()) };
    let mut kind = COREWEBVIEW2_PERMISSION_KIND::default();
    args.PermissionKind(&mut kind)?;
    args.SetState(if kind == COREWEBVIEW2_PERMISSION_KIND_MICROPHONE { COREWEBVIEW2_PERMISSION_STATE_ALLOW } else { COREWEBVIEW2_PERMISSION_STATE_DENY })?;
    if let Ok(args) = args.cast::<ICoreWebView2PermissionRequestedEventArgs3>() { args.SetSavesInProfile(false)?; }
    Ok(())
  })), &mut token)?;
  // Choosing a screen has to follow a click; the click was on Record, in Sidepage's page.
  core.add_NavigationCompleted(&NavigationCompletedEventHandler::create(Box::new(|core, _| {
    let Some(core) = core else { return Ok(()) };
    let done = CallDevToolsProtocolMethodCompletedHandler::create(Box::new(|_, _| Ok(())));
    core.CallDevToolsProtocolMethod(w!("Runtime.evaluate"), w!(r#"{"expression":"void choose()","userGesture":true}"#), &done)
  })), &mut token)?;
  // Chosen: the view stays, a single point in the corner (a hidden one would be slowed down).
  core.add_WebMessageReceived(&WebMessageReceivedEventHandler::create(Box::new(|_, _| {
    RECORDING.with(|r| if let Some(controller) = &*r.borrow() { let _ = controller.SetBounds(RECT { left: 0, top: 0, right: 1, bottom: 1 }); });
    Ok(())
  })), &mut token)?;
  let back = app.clone();
  core.add_WindowCloseRequested(&WindowCloseRequestedEventHandler::create(Box::new(move |_, _| {
    // Closed once this event is over (closing the view from inside its own event freezes the app; asked for from another
    // thread, it is done afterwards), and the keyboard goes back to Sidepage's page.
    let app = back.clone();
    std::thread::spawn(move || {
      let main = app.clone();
      let _ = app.run_on_main_thread(move || {
        close_recorder();
        if let Some(main) = main.get_webview("main") { let _ = main.set_focus(); }
      });
    });
    Ok(())
  })), &mut token)?;
  controller.SetIsVisible(true)?;
  args.SetNewWindow(&core)
}
