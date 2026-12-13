// A ready-made block (a diagram, a graph, code you can run, Typst…) asked for from outside the note, by its name
// in the note's Insert menu: from a drawer, the Atlas or Go to anything. It waits for the note to be open and ready.
let waiting: { notebook: string; name: string } | null = null
export function askInsert(notebook: string, name: string) {
  waiting = { notebook, name }
  window.dispatchEvent(new Event('sidepage:note-insert'))
}
export function takeInsert(notebook: string): string | null {
  if (!waiting || waiting.notebook !== notebook) return null
  const { name } = waiting
  waiting = null
  return name
}
