/** The colors a theme picks. Everything else in the app is worked out from these. */
export interface Theme {
  id: string
  name: string
  by?: string
  dark: boolean
  /** tab strip and canvas, panels, editor, lines between them */
  base: string; panel: string; editor: string; line: string
  ink: string; mut: string; acc: string; select: string
  key: string; str: string; num: string; type: string; prop: string; com: string
  err: string; ok: string; warn: string
}

const t = (id: string, name: string, by: string, dark: boolean, ui: string, code: string, marks: string): Theme => {
  const [base, panel, editor, line, ink, mut, acc, select] = ui.split(' ')
  const [key, str, num, type, prop, com] = code.split(' ')
  const [err, ok, warn] = marks.split(' ')
  return { id, name, by, dark, base, panel, editor, line, ink, mut, acc, select, key, str, num, type, prop, com, err, ok, warn }
}

//                                                     base    panel   editor  line    ink     muted   accent  select      keyword string  number  type    property comment      error   ok      warning
export const THEMES: Theme[] = [
  t('light', 'Light', '', false,                     '#f3f3f3 #ffffff #ffffff #e4e4e4 #1e1e1e #6a6a6a #1668c1 #cfe1f6', '#9a3ea0 #2d7a3e #a4550b #1668c1 #3d4a57 #6a737d', '#c0341d #217a47 #8a5a00'),
  t('dark', 'Dark', '', true,                        '#181818 #232323 #1e1e1e #343434 #ececec #a2a2a2 #2b7bd6 #28466a', '#d79adb #93c79b #e0a872 #7db5f0 #c3ccd6 #8a8a8a', '#ff8a70 #6cc48d #e2b25c'),
  t('black', 'True dark', '', true,                  '#000000 #0a0a0a #000000 #242424 #ededed #9a9a9a #4c9df3 #1d3a5c', '#c792ea #a5d6a7 #f2ae72 #82b6ff #cfd8e3 #7a7a7a', '#ff8a70 #6cc48d #e2b25c'),
  t('latte', 'Catppuccin Latte', 'Catppuccin', false, '#dce0e8 #eff1f5 #eff1f5 #ccd0da #4c4f69 #6c6f85 #8839ef #ccd0ee', '#8839ef #40a02b #fe640b #df8e1d #1e66f5 #7c7f93', '#d20f39 #40a02b #df8e1d'),
  t('frappe', 'Catppuccin Frappé', 'Catppuccin', true, '#232634 #292c3c #303446 #414559 #c6d0f5 #a5adce #ca9ee6 #51576d', '#ca9ee6 #a6d189 #ef9f76 #e5c890 #8caaee #949cbb', '#e78284 #a6d189 #e5c890'),
  t('macchiato', 'Catppuccin Macchiato', 'Catppuccin', true, '#181926 #1e2030 #24273a #363a4f #cad3f5 #a5adcb #c6a0f6 #494d64', '#c6a0f6 #a6da95 #f5a97f #eed49f #8aadf4 #939ab7', '#ed8796 #a6da95 #eed49f'),
  t('mocha', 'Catppuccin Mocha', 'Catppuccin', true, '#11111b #181825 #1e1e2e #313244 #cdd6f4 #a6adc8 #cba6f7 #45475a', '#cba6f7 #a6e3a1 #fab387 #f9e2af #89b4fa #9399b2', '#f38ba8 #a6e3a1 #f9e2af'),
  t('tokyo', 'Tokyo Night', 'enkia', true,           '#13141c #16161e #1a1b26 #292e42 #c0caf5 #9aa5ce #7aa2f7 #283457', '#bb9af7 #9ece6a #ff9e64 #2ac3de #73daca #565f89', '#f7768e #9ece6a #e0af68'),
  t('tokyo-storm', 'Tokyo Night Storm', 'enkia', true, '#1b1e2e #1f2335 #24283b #3b4261 #c0caf5 #9aa5ce #7aa2f7 #2e3c64', '#bb9af7 #9ece6a #ff9e64 #2ac3de #73daca #565f89', '#f7768e #9ece6a #e0af68'),
  t('monokai', 'Monokai', 'Wimer Hazenberg', true,   '#1a1b17 #21221c #272822 #3e3d32 #f8f8f2 #a8a694 #a6e22e #49483e', '#f92672 #e6db74 #ae81ff #66d9ef #a6e22e #75715e', '#ff6188 #a6e22e #fd971f'),
  t('one-dark', 'One Dark', 'Atom', true,            '#1b1e23 #21252b #282c34 #3a3f4b #d7dae0 #9da5b4 #61afef #3e4451', '#c678dd #98c379 #d19a66 #e5c07b #61afef #7f848e', '#e06c75 #98c379 #e5c07b'),
  t('dracula', 'Dracula', 'Dracula Theme', true,     '#191a21 #21222c #282a36 #44475a #f8f8f2 #a9b2d6 #bd93f9 #44475a', '#ff79c6 #f1fa8c #bd93f9 #8be9fd #50fa7b #6272a4', '#ff5555 #50fa7b #ffb86c'),
  t('nord', 'Nord', 'Sven Greb', true,               '#242933 #2b303b #2e3440 #3b4252 #eceff4 #b3bccb #88c0d0 #434c5e', '#81a1c1 #a3be8c #b48ead #8fbcbb #88c0d0 #7b88a1', '#d57780 #a3be8c #ebcb8b'),
  t('gruvbox', 'Gruvbox', 'Pavel Pertsev', true,     '#1d2021 #242424 #282828 #3c3836 #ebdbb2 #a89984 #fabd2f #504945', '#fb4934 #b8bb26 #d3869b #fabd2f #83a598 #928374', '#fb4934 #b8bb26 #fe8019'),
  t('gruvbox-light', 'Gruvbox Light', 'Pavel Pertsev', false, '#ebdbb2 #f9f5d7 #fbf1c7 #d5c4a1 #3c3836 #7c6f64 #076678 #e3d3a5', '#9d0006 #79740e #8f3f71 #b57614 #076678 #928374', '#9d0006 #79740e #af3a03'),
  t('rose-pine', 'Rosé Pine', 'Rosé Pine', true,     '#14121d #1f1d2e #191724 #2a273f #e0def4 #908caa #c4a7e7 #403d52', '#c4a7e7 #f6c177 #ebbcba #9ccfd8 #ebbcba #6e6a86', '#eb6f92 #9ccfd8 #f6c177'),
  t('everforest', 'Everforest', 'Sainnhe Park', true, '#232a2e #272e33 #2d353b #3d484d #d3c6aa #9da9a0 #a7c080 #475258', '#e67e80 #a7c080 #d699b6 #dbbc7f #7fbbb3 #859289', '#e67e80 #a7c080 #dbbc7f'),
  t('solarized', 'Solarized Dark', 'Ethan Schoonover', true, '#00212b #04303c #002b36 #0d4250 #c4cfcf #93a1a1 #268bd2 #0a4a5a', '#859900 #2aa198 #d33682 #b58900 #268bd2 #586e75', '#ec6a66 #859900 #b58900'),
  t('solarized-light', 'Solarized Light', 'Ethan Schoonover', false, '#eee8d5 #fdf6e3 #fdf6e3 #e0d9c3 #37535c #657b83 #1b74b3 #e2dbc4', '#859900 #2aa198 #d33682 #b58900 #268bd2 #93a1a1', '#dc322f #5f6e00 #8c6a00'),
]
export const themeOf = (id: string) => THEMES.find((x) => x.id === id) ?? THEMES[0]

type RGB = [number, number, number]
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB
const mix = (a: string, b: string, amount: number) => {
  const [x, y] = [rgb(a), rgb(b)]
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * amount).toString(16).padStart(2, '0')).join('')
}
const light = (hex: string) => {
  const [r, g, b] = rgb(hex).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
export const contrast = (a: string, b: string) => {
  const [x, y] = [light(a), light(b)].sort((p, q) => q - p)
  return (x + 0.05) / (y + 0.05)
}
/** Moves a color toward the text color until it can be read on every one of the backgrounds. */
const legible = (color: string, ink: string, least: number, ...on: string[]) => {
  let out = color
  for (let n = 1; n <= 20 && on.some((bg) => contrast(out, bg) < least); n++) out = mix(color, ink, n / 20)
  return out
}

const done = new Map<string, Record<string, string>>()
export function variables(x: Theme): Record<string, string> {
  if (!done.has(x.id)) done.set(x.id, derive(x))
  return done.get(x.id)!
}

function derive(x: Theme): Record<string, string> {
  const black = '#000000', white = '#ffffff'
  const on = (bg: string) => (contrast(bg, white) >= 4 ? white : mix(bg, black, 0.86))
  const raise = x.dark ? mix(x.panel, x.ink, 0.05) : x.panel
  const field = mix(x.panel, x.ink, x.dark ? 0.08 : 0.055)
  return {
    '--bg': x.base, '--canvas': x.dark ? x.base : mix(x.base, x.ink, 0.045), '--panel': x.panel, '--editor': x.editor, '--raise': raise, '--line': x.line,
    '--field': field, '--hover': mix(x.panel, x.ink, x.dark ? 0.055 : 0.04), '--thumb': x.dark ? mix(x.panel, x.ink, 0.2) : x.panel,
    '--tile': x.dark ? mix(x.panel, x.ink, 0.2) : mix(x.panel, x.ink, 0.11), '--off': mix(x.panel, x.ink, x.dark ? 0.26 : 0.24),
    '--ink': x.ink, '--mut': legible(x.mut, x.ink, 4.5, x.panel, x.base, field), '--faint': mix(x.editor, x.ink, 0.42),
    '--acc': x.acc, '--on-acc': on(x.acc), '--acc-ink': legible(x.acc, x.ink, 4.5, x.panel, x.base), '--acc-soft': mix(x.panel, x.acc, x.dark ? 0.2 : 0.13),
    '--err': legible(x.err, x.ink, 4.5, x.panel, x.editor), '--err-soft': mix(x.panel, x.err, 0.16), '--ok': x.ok, '--warn': x.warn,
    '--line-hl': mix(x.editor, x.ink, x.dark ? 0.045 : 0.032), '--select': x.select, '--match': mix(x.editor, x.acc, x.dark ? 0.24 : 0.16),
    '--c-key': legible(x.key, x.ink, 4, x.editor), '--c-str': legible(x.str, x.ink, 4, x.editor), '--c-num': legible(x.num, x.ink, 4, x.editor),
    '--c-type': legible(x.type, x.ink, 4, x.editor), '--c-prop': legible(x.prop, x.ink, 4, x.editor), '--c-com': legible(x.com, x.ink, 3.6, x.editor),
  }
}

export function apply(theme: Theme) {
  const root = document.documentElement
  for (const [k, v] of Object.entries(variables(theme))) root.style.setProperty(k, v)
  root.dataset.mode = theme.dark ? 'dark' : 'light'
  root.dataset.theme = theme.id
}
