import { Check, ChevronDown } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { Pill, useGhost } from './motion'

/** Closes something on a click elsewhere. The button that opened it closes it by itself. */
export function useOutside(ref: RefObject<HTMLElement | null>, anchor: HTMLElement, close: () => void) {
  useEffect(() => {
    const down = (e: Event) => { if (!ref.current?.contains(e.target as Node) && !anchor.contains(e.target as Node)) close() }
    addEventListener('pointerdown', down, true)
    addEventListener('blur', close)
    addEventListener('resize', close)
    return () => { removeEventListener('pointerdown', down, true); removeEventListener('blur', close); removeEventListener('resize', close) }
  }, [])
}

export type Choice = { value: string; label: string; icon?: ReactNode }

/** A drop-down list. It opens with the chosen item under the pointer's row and works from the keyboard. */
export function Select({ label, value, options, onChange, className = '' }: { label: string; value: string; options: Choice[]; onChange: (value: string) => void; className?: string }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const now = options.find((o) => o.value === value) ?? options[0]
  return (
    <>
      <button ref={button} type="button" className={`select ${className}`} role="combobox" aria-haspopup="listbox" aria-expanded={open} aria-label={label} onClick={() => setOpen(!open)}
        onKeyDown={(e) => { if (!open && ['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); setOpen(true) } }}>
        {now.icon}<span className="cut grow">{now.label}</span><ChevronDown size={13} />
      </button>
      {open && createPortal(<List label={label} value={value} options={options} anchor={button.current!} close={() => setOpen(false)} pick={(v) => { setOpen(false); button.current?.focus({ focusVisible: false } as FocusOptions); if (v !== value) onChange(v) }} />, document.body)}
    </>
  )
}

function List({ label, value, options, anchor, close, pick }: { label: string; value: string; options: Choice[]; anchor: HTMLElement; close: () => void; pick: (value: string) => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const [at, setAt] = useState(Math.max(0, options.findIndex((o) => o.value === value)))
  const [spot, setSpot] = useState({ left: 0, top: 0, width: 0 })
  const typed = useRef({ text: '', when: 0 })
  useGhost(ref, { transform: 'translateY(-3px)' }, 110)
  useLayoutEffect(() => {
    const a = anchor.getBoundingClientRect(), el = ref.current!
    const width = Math.max(a.width, 168)
    const below = a.bottom + 4 + el.offsetHeight <= innerHeight - 4
    setSpot({ left: Math.max(4, a.left + width > innerWidth - 4 ? a.right - width : a.left), top: below ? a.bottom + 4 : a.top - el.offsetHeight - 4, width })
  }, [])
  useEffect(() => { ref.current!.focus({ preventScroll: true }) }, [])
  useOutside(ref, anchor, close)
  return (
    <div ref={ref} className="pop list" role="listbox" tabIndex={-1} aria-label={label} aria-activedescendant={`choice-${at}`} style={spot}
      onKeyDown={(e) => {
        const n = options.length
        if (e.key === 'Escape') { e.stopPropagation(); return pick(value) }
        if (e.key === 'Tab') return pick(options[at].value)
        const to = { ArrowDown: (at + 1) % n, ArrowUp: (at - 1 + n) % n, Home: 0, End: n - 1 }[e.key]
        if (to !== undefined) { e.preventDefault(); return setAt(to) }
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); return pick(options[at].value) }
        if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return
        const t = typed.current
        t.text = (e.timeStamp - t.when < 700 ? t.text : '') + e.key.toLowerCase()
        t.when = e.timeStamp
        const hit = options.findIndex((o) => o.label.toLowerCase().startsWith(t.text))
        if (hit >= 0) setAt(hit)
      }}>
      {options.map((o, n) => (
        <div key={o.value} id={`choice-${n}`} role="option" aria-selected={o.value === value} data-on={n === at || undefined} onPointerMove={() => n !== at && setAt(n)} onClick={() => pick(o.value)}>
          {o.icon}<span className="cut grow">{o.label}</span>{o.value === value && <Check size={14} />}
        </div>
      ))}
      <Pill at={at} on="[data-on]" />
    </div>
  )
}
