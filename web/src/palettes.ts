import type { Files } from './engine'
import { propsOf, scan } from './qml'
import type { Palette } from './store'
import { themeOf } from './themes'

export const PALETTES: [string, Palette][] = [
  ['Dusk', ['#1b2024', '#e6e3dc', '#e3a857']], ['Paper', ['#f4f0e6', '#2b2a27', '#b4532a']], ['Moss', ['#161a15', '#dce3d3', '#9dbf6b']],
  ['Graphite', ['#1c1c1f', '#ededed', '#c7c7cc']], ['Harbor', ['#12222e', '#dfe9ee', '#5fb3c8']], ['Plum', ['#231a24', '#eee3ea', '#d98aa8']],
  ...['mocha', 'latte', 'tokyo', 'monokai', 'dracula', 'nord', 'gruvbox', 'rose-pine', 'everforest'].map(themeOf).map((x) => [x.name, [x.editor, x.ink, x.acc]] as [string, Palette]),
]

/** The project's own theme file: a singleton with at least two colors in it. */
export function themeFile(files: Files) {
  for (const [file, code] of Object.entries(files)) {
    if (typeof code !== 'string' || !/^\s*pragma\s+Singleton/m.test(code)) continue
    const s = scan(code)
    const root = s.roots[0]
    const colors = root ? propsOf(code, s, root).filter((p) => p.kind === 'color') : []
    if (colors.length > 1) return { file, owner: root, colors }
  }
  return null
}
export function projectColors(files: Files): Palette | null {
  const found = themeFile(files)?.colors
  const list = ['ground', 'ink', 'accent'].map((n) => found?.find((c) => c.name === n)?.value)
  return list.every((c) => c && /^#[\da-f]{6}$/i.test(c)) ? (list as Palette) : null
}
