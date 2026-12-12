import { addon, fromNpm } from './addons'

// A language model run on this device by WebLLM (mlc-ai/web-llm, Apache-2.0), on the graphics chip through WebGPU:
// no account, no key, nothing sent anywhere. The model (about 1 GB) is fetched once and kept. To the AI SDK it
// looks like any OpenAI-style service: requests to its address are answered here (see directai.ts).
export const DEVICE_ADDRESS = 'https://on-this-device.sidepage.invalid/v1'
export const DEVICE_MODELS: Record<string, string> = {
  'Qwen2.5-1.5B-Instruct-q4f16_1-MLC': 'Qwen 2.5, 1.5B (about 1 GB, good all round)',
  'Llama-3.2-1B-Instruct-q4f16_1-MLC': 'Llama 3.2, 1B (about 0.9 GB, quickest)',
  'Phi-3.5-mini-instruct-q4f16_1-MLC': 'Phi 3.5 mini (about 2.2 GB, best answers)',
  'Qwen2.5-3B-Instruct-q4f16_1-MLC': 'Qwen 2.5, 3B (about 2 GB, more languages)',
}
export const DEFAULT_DEVICE_MODEL = 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC'

type Engine = { chat: { completions: { create(request: Record<string, unknown>): Promise<unknown> } }; reload?(model: string): Promise<void> }
let engine: Promise<Engine> | null = null
let loadedModel = ''
// What the model is doing while it is fetched and started (shown in Ask AI).
let telling: ((status: string) => void) | null = null
export const tellDeviceStatus = (to: ((status: string) => void) | null) => { telling = to }

export const canRunHere = () => typeof navigator !== 'undefined' && 'gpu' in navigator

async function engineFor(model: string): Promise<Engine> {
  if (!canRunHere()) throw new Error('This device cannot run a model itself (its web view has no WebGPU). Use a key or the link to your computer instead.')
  if (engine && loadedModel === model) return engine
  loadedModel = model
  engine = (async () => {
    const webllm = await addon<{ CreateMLCEngine(model: string, options: Record<string, unknown>): Promise<Engine>; prebuiltAppConfig: Record<string, unknown> }>(fromNpm('@mlc-ai/web-llm@0.2.89', 'lib/index.js'))
    return await webllm.CreateMLCEngine(model, {
      // Kept in IndexedDB: the browser's cache cannot keep the model files, which Hugging Face serves through a redirect.
      appConfig: { ...webllm.prebuiltAppConfig, cacheBackend: 'indexeddb' },
      initProgressCallback: (report: { text: string; progress: number }) => telling?.(report.progress < 1 ? `Getting the model ready, once: ${Math.round(report.progress * 100)}%` : ''),
    })
  })()
  engine.catch(() => { engine = null; loadedModel = '' })
  return engine
}

// The AI SDK's requests, answered by the model on this device (in OpenAI's chat format, streamed as it does).
export const deviceFetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input)
  if (!url.endsWith('/chat/completions')) return new Response(JSON.stringify({ error: { message: 'Not here.' } }), { status: 404 })
  const body = JSON.parse(String(init?.body ?? '{}'))
  const ready = await engineFor(body.model || DEFAULT_DEVICE_MODEL)
  const request = { messages: body.messages, stream: !!body.stream, temperature: body.temperature ?? 0.4, max_tokens: body.max_tokens ?? body.max_completion_tokens ?? 1024, ...(body.stream ? { stream_options: { include_usage: true } } : {}) }
  const answer = await ready.chat.completions.create(request)
  if (!body.stream) return new Response(JSON.stringify(answer), { headers: { 'content-type': 'application/json' } })
  const encoder = new TextEncoder()
  const stream = new ReadableStream({
    async start(controller) {
      try {
        for await (const chunk of answer as AsyncIterable<unknown>) controller.enqueue(encoder.encode(`data: ${JSON.stringify(chunk)}\n\n`))
        controller.enqueue(encoder.encode('data: [DONE]\n\n'))
      } catch (error) { controller.error(error) }
      controller.close()
    },
  })
  return new Response(stream, { headers: { 'content-type': 'text/event-stream' } })
}) as typeof fetch
