// A small structural reader for QML. It finds objects, simple property values
// and commands without running anything.

export interface Obj {
  type: string
  id: string
  start: number // offset of the type name
  open: number // offset just after "{"
  end: number // offset of "}"
  line: number
  depth: number
  children: Obj[]
}

export interface Prop {
  name: string
  kind: 'color' | 'number' | 'bool' | 'string'
  value: string // without quotes
  from: number // offsets of the value inside the text, without quotes
  to: number
  line: number
}

interface Scan {
  roots: Obj[]
  flat: Obj[]
  /** Innermost object open at the start of each line, or null inside plain code blocks. */
  owner: (Obj | null)[]
}

// The outline, inspector and preview all ask about the same few texts, so the last ones are kept.
const recent: { text: string; result: Scan }[] = []
export function scan(text: string): Scan {
  const hit = recent.findIndex((r) => r.text === text)
  if (hit === 0) return recent[0].result
  const found = hit > 0 ? recent.splice(hit, 1)[0] : { text, result: read(text) }
  recent.unshift(found)
  recent.length = Math.min(recent.length, 12)
  return found.result
}

function read(text: string): Scan {
  const roots: Obj[] = []
  const flat: Obj[] = []
  const stack: (Obj | null)[] = []
  const owner: (Obj | null)[] = [null]
  let line = 1
  let mark = 0 // start of the current statement
  let i = 0
  const top = () => (stack.length ? stack[stack.length - 1] : null)
  while (i < text.length) {
    const c = text[i]
    if (c === '\n') {
      line++
      owner.push(top())
      mark = i + 1
    } else if (c === '/' && text[i + 1] === '/') {
      while (i < text.length && text[i] !== '\n') i++
      continue
    } else if (c === '/' && text[i + 1] === '*') {
      const stop = text.indexOf('*/', i + 2)
      const until = stop < 0 ? text.length : stop + 2
      for (; i < until; i++) if (text[i] === '\n') { line++; owner.push(null) }
      mark = i
      continue
    } else if (c === '"' || c === "'" || c === '`') {
      i++
      while (i < text.length && text[i] !== c && (c === '`' || text[i] !== '\n')) {
        if (text[i] === '\\') i++
        if (text[i] === '\n') { line++; owner.push(top()) }
        i++
      }
    } else if (c === '{') {
      const head = /([A-Z][\w.]*)(?:\s+on\s+[\w.]+)?\s*$/.exec(text.slice(mark, i))
      const parent = [...stack].reverse().find((o): o is Obj => o !== null)
      const inCode = stack.length > 0 && top() === null
      if (head && !inCode) {
        const obj: Obj = { type: head[1], id: '', start: mark + head.index, open: i + 1, end: text.length, line, depth: parent ? parent.depth + 1 : 0, children: [] }
        ;(parent ? parent.children : roots).push(obj)
        flat.push(obj)
        stack.push(obj)
      } else stack.push(null)
      mark = i + 1
    } else if (c === '}') {
      const obj = stack.pop()
      if (obj) obj.end = i
      mark = i + 1
    } else if (c === ';') mark = i + 1
    i++
  }
  for (const obj of flat) {
    const m = /(?:^|[\n;{])\s*id\s*:\s*(\w+)/.exec(ownText(text, obj))
    if (m) obj.id = m[1]
  }
  return { roots, flat, owner }
}

/** The text of an object with its children blanked out. */
function ownText(text: string, obj: Obj): string {
  let out = ''
  let at = obj.open
  for (const child of obj.children) {
    out += text.slice(at, child.start) + ' '.repeat(Math.max(0, child.end + 1 - child.start))
    at = child.end + 1
  }
  return out + text.slice(at, obj.end)
}

export function objectAt(s: Scan, pos: number): Obj | null {
  let found: Obj | null = null
  for (const obj of s.flat) if (obj.start <= pos && pos <= obj.end + 1 && (!found || obj.depth >= found.depth)) found = obj
  return found
}

const PROP = /^(\s*(?:(?:readonly|required|default)\s+)*(?:property\s+([\w<>.]+)\s+)?([a-z][\w.]*)\s*:\s*)("(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?|true|false)\s*(?:\/\/.*)?$/

export function propsOf(text: string, s: Scan, obj: Obj): Prop[] {
  const out: Prop[] = []
  let offset = text.lastIndexOf('\n', obj.start) + 1
  for (let n = obj.line - 1; offset <= obj.end && offset <= text.length; n++) {
    const stop = text.indexOf('\n', offset)
    const row = text.slice(offset, stop < 0 ? text.length : stop)
    if (s.owner[n] === obj) {
      const m = PROP.exec(row)
      if (m && m[3] !== 'id') {
        const quoted = m[4].startsWith('"')
        const value = quoted ? m[4].slice(1, -1) : m[4]
        const color = quoted && (/^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.test(value) || m[2] === 'color')
        const from = offset + m[1].length + (quoted ? 1 : 0)
        out.push({ name: m[3], kind: color ? 'color' : quoted ? 'string' : /^(true|false)$/.test(value) ? 'bool' : 'number', value, from, to: from + value.length, line: n + 1 })
      }
    }
    offset += row.length + 1
  }
  return out
}

export const stripComments = (code: string) => code.replace(/("(?:[^"\\\n]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, s) => s ?? '')

/** Commands a file can run, as far as reading the code can tell. */
export function commandsIn(text: string): { command: string; line: number }[] {
  const out: { command: string; line: number }[] = []
  const re = /(?:execDetached\s*\(\s*|\bcommand\s*:\s*)(?:\{\s*command\s*:\s*)?\[([\s\S]*?)\]/g
  for (let m; (m = re.exec(text)); ) {
    const words = [...m[1].matchAll(/"((?:[^"\\]|\\.)*)"|'((?:[^'\\]|\\.)*)'/g)].map((w) => w[1] ?? w[2])
    out.push({ command: words.join(' ') || 'built at runtime', line: text.slice(0, m.index).split('\n').length })
  }
  return out
}

/**
 * Rewrites the few things the browser runtime can't express, keeping line numbers.
 * PanelWindow's `anchors` becomes `edges`, and layer-shell attached properties are blanked.
 */
export function forPreview(text: string): string {
  let out = text
  if (/\bPanelWindow\b/.test(text)) {
    const { flat } = scan(text)
    out = text.replace(/\banchors(?=\s*[.{])/g, (word, at: number) => {
      if (!/(^|[{};\n])\s*$/.test(text.slice(Math.max(0, at - 200), at))) return word
      let inner = null as Obj | null
      for (const o of flat) if (o.open <= at && at < o.end && (!inner || o.depth > inner.depth)) inner = o
      return inner?.type === 'PanelWindow' ? 'edges' : word
    })
  }
  return out.replace(/^(\s*)(WlrLayershell\.\w+\s*:.*)$/gm, '$1//$2')
}
