import { Plus, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { command } from './actions'
import { useGhost } from './motion'
import { removeWallpaper, setPrefs, useStore, type Wallpaper } from './store'
import { Switch } from './ui'

export const useWallpaper = () => {
  const id = useStore((s) => s.prefs.picture)
  return useStore((s) => s.wallpapers.find((w) => w.id === id)) ?? null
}

/** The picture's bytes, for the preview. Null for a plain color. */
export async function bytesOf(wall: Wallpaper | null): Promise<Uint8Array | null> {
  return wall && new Uint8Array(await (wall.data ?? (await fetch(wall.url))).arrayBuffer())
}

export function WallpaperButton({ up = false }: { up?: boolean }) {
  const [open, setOpen] = useState(false)
  const now = useWallpaper()
  const color = useStore((s) => s.prefs.wallpaper)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={button} className="wallbtn" aria-haspopup="dialog" aria-expanded={open} title="Wallpaper" aria-label="Wallpaper" onClick={() => setOpen(!open)} style={now ? { backgroundImage: `url("${now.small}")` } : { background: color }} />
      {open && createPortal(<Picker anchor={button.current!} up={up} close={() => setOpen(false)} />, document.body)}
    </>
  )
}

function Picker({ anchor, up, close }: { anchor: HTMLElement; up: boolean; close: () => void }) {
  const list = useStore((s) => s.wallpapers)
  const { picture, wallpaper, behindWidgets } = useStore((s) => s.prefs)
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState({ left: 0, top: 0 })
  useGhost(ref, { transform: `translateY(${up ? 3 : -3}px)` }, 110)
  useLayoutEffect(() => {
    const a = anchor.getBoundingClientRect(), b = ref.current!.getBoundingClientRect()
    setAt({ left: Math.max(8, Math.min(a.right - b.width, innerWidth - b.width - 8)), top: up ? a.top - b.height - 8 : a.bottom + 8 })
  }, [list.length])
  useEffect(() => {
    const down = (e: Event) => { if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) close() }
    const key = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); anchor.focus() } }
    addEventListener('pointerdown', down, true)
    addEventListener('keydown', key, true)
    addEventListener('blur', close)
    ref.current!.querySelector<HTMLElement>('[aria-pressed=true]')?.focus({ focusVisible: false } as FocusOptions)
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('keydown', key, true); removeEventListener('blur', close) }
  }, [])
  return (
    <div ref={ref} className={`pop walls ${up ? 'up' : ''}`} role="dialog" aria-label="Wallpaper" style={at}>
      <div className="wallgrid">
        {list.map((w) => (
          <div key={w.id}>
            <button aria-pressed={picture === w.id} title={w.name} aria-label={w.name} style={{ backgroundImage: `url("${w.small}")` }} onClick={() => setPrefs({ picture: w.id })} />
            {w.data && <button className="x" aria-label={`Delete ${w.name}`} title="Delete" onClick={() => removeWallpaper(w.id)}><X size={11} /></button>}
          </div>
        ))}
        <div><label className={picture === '' ? 'on' : ''} title="Plain color" style={{ background: wallpaper }}><input type="color" aria-label="Plain color" value={wallpaper} onClick={() => setPrefs({ picture: '' })} onChange={(e) => setPrefs({ wallpaper: e.target.value, picture: '' })} /></label></div>
        <div><button className="new" onClick={() => { close(); command('wallpaper').run() }}><Plus size={15} />Upload</button></div>
      </div>
      <div className="set"><span>Behind widgets</span><Switch label="Behind widgets" on={behindWidgets} onChange={(v) => setPrefs({ behindWidgets: v })} /></div>
    </div>
  )
}
