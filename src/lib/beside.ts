import { isMobile, isTauri } from './platform'
import { getPref, setPref } from './prefs'

// On a computer: Sidepage as a slim strip beside other apps, and one key that catches a note from any of them
// (src-tauri/src/beside.rs).
export const canBeside = isTauri && !isMobile
const invoke = async <T,>(command: string, args?: Record<string, unknown>) => (await import('@tauri-apps/api/core')).invoke<T>(command, args)

export async function goBeside(on: boolean) {
  await invoke('beside', { on })
  // Not remembered: opened again, Sidepage is its own size.
  window.dispatchEvent(new CustomEvent('sidepage:beside', { detail: on }))
}
export const JOT_KEYS = 'Ctrl+Alt+J'
export async function setJotKey(on: boolean): Promise<boolean> {
  const done = await invoke<boolean>('jot_key', { on }).catch(() => false)
  setPref('jot-key', on && done)
  return done
}
export const stepBack = () => { void invoke('step_back') }
// Told when the key is pressed, and whether Sidepage was out of sight then.
export function onJot(told: (away: boolean) => void): () => void {
  if (!canBeside) return () => {}
  let stop: (() => void) | undefined, gone = false
  void import('@tauri-apps/api/event').then(async ({ listen }) => { const done = await listen<boolean>('jot', event => told(event.payload)); if (gone) done(); else stop = done })
  if (getPref('jot-key', false)) void invoke('jot_key', { on: true }).catch(() => {})
  return () => { gone = true; stop?.() }
}
