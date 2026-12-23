// Sidepage beside other apps: as a slim strip at the edge of the screen, above the other windows, and one key that opens
// a quick note from whichever app is in front. Both are off until asked for.
use std::sync::Mutex;
use tauri::{AppHandle, Emitter, Manager, PhysicalPosition, PhysicalSize};
use tauri_plugin_global_shortcut::{Code, GlobalShortcut, GlobalShortcutExt, Modifiers, Shortcut, ShortcutState};

// How the window was before it became a strip.
struct Was { size: PhysicalSize<u32>, place: PhysicalPosition<i32>, whole: bool }
#[derive(Default)]
pub struct Before(Mutex<Option<Was>>);

const WIDE: f64 = 430.0;

// In front of the other windows, or among them again. On Windows the web view's own process ties a small typing window
// to Sidepage's, and Windows then drops the usual request without an error: asked to leave the tied windows where they
// are, it does as told.
fn keep_on_top(window: &tauri::Window, on: bool) -> tauri::Result<()> {
  window.set_always_on_top(on)?;
  #[cfg(windows)]
  {
    use windows::Win32::{Foundation::HWND, UI::WindowsAndMessaging::{SetWindowPos, HWND_NOTOPMOST, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOOWNERZORDER, SWP_NOSIZE}};
    let place = if on { HWND_TOPMOST } else { HWND_NOTOPMOST };
    unsafe { let _ = SetWindowPos(HWND(window.hwnd()?.0), Some(place), 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_NOOWNERZORDER); }
  }
  Ok(())
}

#[tauri::command]
pub fn beside(app: AppHandle, on: bool) -> Result<(), String> {
  let window = app.get_window("main").ok_or("no window")?;
  let say = |e: tauri::Error| e.to_string();
  let before = app.state::<Before>();
  let mut before = before.0.lock().unwrap();
  if on {
    if before.is_some() { return Ok(()) }
    let whole = window.is_maximized().unwrap_or(false);
    if window.is_fullscreen().unwrap_or(false) { window.set_fullscreen(false).map_err(say)?; }
    if whole { window.unmaximize().map_err(say)?; }
    let monitor = window.current_monitor().map_err(say)?.ok_or("no screen")?;
    let area = monitor.work_area();
    let (inner, outer) = (window.inner_size().map_err(say)?, window.outer_size().map_err(say)?);
    *before = Some(Was { size: inner, place: window.outer_position().map_err(say)?, whole });
    // The frame round the window (its title bar and edges) is part of the room it takes.
    let (frame_wide, frame_tall) = (outer.width.saturating_sub(inner.width), outer.height.saturating_sub(inner.height));
    let wide = ((WIDE * monitor.scale_factor()) as u32).min(area.size.width.saturating_sub(frame_wide));
    window.set_size(PhysicalSize::new(wide, area.size.height.saturating_sub(frame_tall))).map_err(say)?;
    window.set_position(PhysicalPosition::new(area.position.x + area.size.width as i32 - (wide + frame_wide) as i32, area.position.y)).map_err(say)?;
    keep_on_top(&window, true).map_err(say)
  } else {
    let Some(was) = before.take() else { return Ok(()) };
    keep_on_top(&window, false).map_err(say)?;
    window.set_size(was.size).map_err(say)?;
    window.set_position(was.place).map_err(say)?;
    if was.whole { window.maximize().map_err(say)?; }
    Ok(())
  }
}

fn jot() -> Shortcut { Shortcut::new(Some(Modifiers::CONTROL | Modifiers::ALT), Code::KeyJ) }

// Turns the key on or off; false when another app already has it. The listener is only started when first wanted.
#[tauri::command]
pub fn jot_key(app: AppHandle, on: bool) -> bool {
  if app.try_state::<GlobalShortcut<tauri::Wry>>().is_none() {
    if !on { return true }
    let listener = tauri_plugin_global_shortcut::Builder::new().with_handler(|app, _key, event| {
      if event.state() != ShortcutState::Pressed { return }
      let Some(window) = app.get_window("main") else { return };
      let away = window.is_minimized().unwrap_or(false);
      let _ = window.unminimize();
      let _ = window.show();
      let _ = window.set_focus();
      let _ = app.emit("jot", away);
    }).build();
    if app.plugin(listener).is_err() { return false }
  }
  let keys = app.global_shortcut();
  if on { keys.is_registered(jot()) || keys.register(jot()).is_ok() } else { !keys.is_registered(jot()) || keys.unregister(jot()).is_ok() }
}

// Back out of the way, once a note caught from another app is kept.
#[tauri::command]
pub fn step_back(app: AppHandle) {
  if let Some(window) = app.get_window("main") { let _ = window.minimize(); }
}
