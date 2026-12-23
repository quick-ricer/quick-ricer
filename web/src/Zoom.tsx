import { Check } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { command, keyLabel } from './actions'
import { Pill, useGhost } from './motion'
import { useOutside } from './Select'
import { set, type Zoom } from './store'

export const LEAST = 0.05, MOST = 5
export const STEPS = [0.1, 0.25, 0.33, 0.5, 0.67, 0.75, 1, 1.25, 1.5, 2, 3, 4, 5]
const FITS: [Zoom, string, string][] = [['fit', 'Fit', 'zoom-fit'], ['width', 'Fit width', 'zoom-width'], ['height', 'Fit height', 'zoom-height']]
const SIZES = [0.25, 0.5, 0.75, 1, 1.5, 2, 3]
const ROWS: [Zoom, string, string?][] = [...FITS, ...SIZES.map((n): [Zoom, string, string?] => [n, `${n * 100}%`, n === 1 ? 'zoom-100' : undefined])]

/** The percentage in the preview's toolbar. It opens a list, and takes any number typed into it. */
export function ZoomMenu({ zoom, pref }: { zoom: number; pref: Zoom }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  return (
    <>
      <button ref={button} className="pick zoom" title="Zoom" aria-haspopup="dialog" aria-expanded={open} onClick={() => setOpen(!open)}>{Math.round(zoom * 100)}%</button>
      {open && createPortal(<Menu zoom={zoom} pref={pref} anchor={button.current!} close={() => setOpen(false)} />, document.body)}
    </>
  )
}

function Menu({ zoom, pref, anchor, close }: { zoom: number; pref: Zoom; anchor: HTMLElement; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const input = useRef<HTMLInputElement>(null)
  const [at, setAt] = useState(-1)
  const [text, setText] = useState(String(Math.round(zoom * 100)))
  const [spot, setSpot] = useState({ left: 0, top: 0 })
  useGhost(ref, { transform: 'translateY(3px)' }, 110)
  useOutside(ref, anchor, close)
  useLayoutEffect(() => {
    const a = anchor.getBoundingClientRect(), el = ref.current!
    setSpot({ left: Math.max(4, Math.min(a.left + (a.width - el.offsetWidth) / 2, innerWidth - el.offsetWidth - 4)), top: Math.max(4, a.top - el.offsetHeight - 10) })
  }, [])
  useEffect(() => { input.current!.select() }, [])
  const done = () => { close(); anchor.focus({ focusVisible: false } as FocusOptions) }
  const pick = (value: Zoom) => { set({ zoom: value }); done() }
  const typed = parseFloat(text.replace(',', '.')) / 100
  return (
    <div ref={ref} className="pop list up zooms" role="dialog" aria-label="Zoom" style={spot} onKeyDown={(e) => {
      if (e.key === 'Escape') { e.stopPropagation(); done() }
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((at + (e.key === 'ArrowDown' ? 1 : at < 0 ? 0 : -1) + ROWS.length) % ROWS.length) }
      if (e.key !== 'Enter') return
      e.preventDefault()
      if (at >= 0) pick(ROWS[at][0])
      else if (typed > 0) pick(Math.max(LEAST, Math.min(MOST, typed)))
    }}>
      <label className="typed"><input ref={input} className="field" inputMode="decimal" autoComplete="off" aria-label="Zoom in percent" value={text} onChange={(e) => { setText(e.target.value); setAt(-1) }} /><span>%</span></label>
      <div className="rows" role="listbox" aria-label="Zoom levels">
        {ROWS.map(([value, label, id], n) => (
          <div key={label} role="option" aria-selected={pref === value} data-on={n === at || undefined} className={n === FITS.length ? 'after' : ''} onPointerMove={() => n !== at && setAt(n)} onClick={() => pick(value)}>
            <span className="grow">{label}</span>{pref === value ? <Check size={14} /> : id && command(id).keys && <kbd>{keyLabel(command(id).keys!)}</kbd>}
          </div>
        ))}
        <Pill at={at} on="[data-on]" />
      </div>
    </div>
  )
}
