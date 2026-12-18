// Add-ons: the parts of Sidepage that only some readers use (a 3D model viewer, a circuit board viewer, the AI
// models' engine…) are not packed into the app. Each is fetched the first time it is needed, from the open-source
// project's own published package, and then kept by the web view for use offline. The app to install stays small.

// A published npm package, as a browser module, from jsDelivr (the CDN that serves every npm package).
export const fromNpm = (spec: string, file = '+esm') => `https://cdn.jsdelivr.net/npm/${spec}/${file}`

// An add-on module, fetched on first use (and remembered while the app is open).
const loaded = new Map<string, Promise<unknown>>()
export function addon<T = Record<string, unknown>>(url: string): Promise<T> {
  let found = loaded.get(url) as Promise<T> | undefined
  if (!found) {
    found = import(/* @vite-ignore */ url) as Promise<T>
    found.catch(() => loaded.delete(url))
    loaded.set(url, found)
  }
  return found
}

// Engines this device has fetched before (and so keeps): another kind of file that one of them also reads is given
// to it rather than to a second engine that would have to be fetched as well.
const KEPT = 'sidepage:engines-kept'
export const engineKept = (name: string) => { try { return (JSON.parse(localStorage.getItem(KEPT) ?? '[]') as string[]).includes(name) } catch { return false } }
export const keepEngine = (name: string) => {
  if (engineKept(name)) return
  try { localStorage.setItem(KEPT, JSON.stringify([...(JSON.parse(localStorage.getItem(KEPT) ?? '[]') as string[]), name])) } catch { /* not remembered */ }
}

// A classic script (one that defines its own globals or custom elements), added to the page once.
const scripts = new Map<string, Promise<void>>()
export function addonScript(url: string, module = false): Promise<void> {
  let found = scripts.get(url)
  if (!found) {
    found = new Promise<void>((resolve, reject) => {
      const tag = document.createElement('script')
      tag.src = url
      if (module) tag.type = 'module'
      tag.onload = () => resolve()
      tag.onerror = () => { scripts.delete(url); tag.remove(); reject(new Error('The add-on could not be fetched. It needs the internet the first time.')) }
      document.head.appendChild(tag)
    })
    scripts.set(url, found)
  }
  return found
}

// The engine that runs AI models on this device (ONNX Runtime, about 40 MB): fetched the first time a model runs,
// in the very build transformers.js was made for.
export const ORT_FOR_TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.31.0-dev.20260914-8d85527a0/dist/'

// transformers.js (Hugging Face's library for running its models in the app), with its engine fetched on demand.
export async function transformers() {
  const library = await import('@huggingface/transformers')
  library.env.allowLocalModels = false
  const wasm = library.env.backends.onnx.wasm as { wasmPaths?: string } | undefined
  if (wasm) wasm.wasmPaths = ORT_FOR_TRANSFORMERS
  return library
}

// A plain message for a failed fetch of an add-on.
export const addonProblem = (error: unknown) =>
  /fetch|network|load|import/i.test(String((error as Error)?.message ?? error))
    ? 'This part of Sidepage is fetched the first time it is used, and needs the internet for that.'
    : String((error as Error)?.message ?? error)

// A Hugging Face model as a transformers.js pipeline, fetched once with its progress told, and fetched again (twice)
// when a download breaks off, as large downloads from the model hub sometimes do.
export async function hfPipeline<T = (...args: unknown[]) => Promise<unknown>>(task: string, model: string, onStep?: (step: string) => void, dtype = 'q8'): Promise<T> {
  const { pipeline } = await transformers()
  const seen = new Map<string, number>()
  const options = {
    dtype,
    progress_callback: (update: { status: string; file?: string; loaded?: number; total?: number }) => {
      if (update.status !== 'progress' || !update.file || !update.total) return
      seen.set(update.file, (update.loaded ?? 0) / update.total)
      const share = [...seen.values()].reduce((a, b) => a + b, 0) / seen.size
      onStep?.(`Fetching the model, once… ${Math.round(share * 100)}%`)
    },
  }
  for (let attempt = 1; ; attempt++) {
    try { return await pipeline(task as never, model, options as never) as unknown as T } catch (error) {
      if (attempt >= 3 || !/fetch|network|load/i.test(String(error))) throw error
      onStep?.('The download broke off; trying again…')
      await new Promise(resolve => setTimeout(resolve, 1500 * attempt))
    }
  }
}
