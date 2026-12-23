import { unzipSync, zipSync, strFromU8, strToU8 } from 'fflate'
import type { Files } from './engine'

const TEXT = /\.(qml|js|mjs|json|md|txt|conf|ini|css|frag|vert|glsl|svg|toml|ya?ml|sh|py|lua|qmldir)$|(^|\/)(qmldir|LICENSE|README|\.gitignore|\.qmlls\.ini)$/i
const SKIP = /(^|\/)(\.git|node_modules|__MACOSX|\.DS_Store)(\/|$)/
const MAX_FILE = 5 * 1024 * 1024
const MAX_FILES = 1500

export const isText = (path: string) => TEXT.test(path)
export const decode = (path: string, bytes: Uint8Array): string | Uint8Array => (isText(path) ? strFromU8(bytes) : bytes)

/** Drops a folder that wraps everything, as in most zips and downloads. */
export function unwrap(files: Files): { files: Files; root: string } {
  const paths = Object.keys(files)
  const root = paths[0]?.split('/')[0] ?? ''
  if (!paths.length || !paths.every((p) => p.startsWith(root + '/'))) return { files, root: '' }
  return { files: Object.fromEntries(paths.map((p) => [p.slice(root.length + 1), files[p]])), root }
}

export function clean(files: Files): Files {
  const kept = Object.entries(files).filter(([p, d]) => p && !p.endsWith('/') && !SKIP.test(p) && !p.split('/').includes('..') && d.length <= MAX_FILE)
  if (kept.length > MAX_FILES) throw new Error(`That has ${kept.length} files. The limit is ${MAX_FILES}.`)
  if (!kept.length) throw new Error('There are no files to open there.')
  return Object.fromEntries(kept)
}

export async function readZip(file: Blob) {
  const raw = unzipSync(new Uint8Array(await file.arrayBuffer()), { filter: (f) => f.originalSize <= MAX_FILE && !SKIP.test(f.name) })
  return unwrap(clean(Object.fromEntries(Object.entries(raw).map(([p, d]) => [p, decode(p, d)]))))
}

export async function readList(list: Iterable<File>): Promise<Files> {
  const files: Files = {}
  for (const file of list) {
    const path = file.webkitRelativePath || file.name
    if (!SKIP.test(path) && file.size <= MAX_FILE) files[path] = decode(path, new Uint8Array(await file.arrayBuffer()))
  }
  return clean(files)
}

export const zip = (name: string, files: Files) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([p, d]) => [`${name}/${p}`, typeof d === 'string' ? strToU8(d) : d])))

// ---- folders on this computer (Chromium browsers, and only outside an embedded frame)

type Dir = FileSystemDirectoryHandle
export const canUseFolders = () => 'showDirectoryPicker' in window && window.top === window.self

export async function readDir(dir: Dir, prefix = '', files: Files = {}): Promise<Files> {
  for await (const [name, handle] of (dir as any).entries() as AsyncIterable<[string, FileSystemHandle]>) {
    const path = prefix + name
    if (SKIP.test(path)) continue
    if (handle.kind === 'directory') await readDir(handle as Dir, path + '/', files)
    else {
      const file = await (handle as FileSystemFileHandle).getFile()
      if (file.size <= MAX_FILE) files[path] = decode(path, new Uint8Array(await file.arrayBuffer()))
    }
  }
  return files
}

async function parent(dir: Dir, path: string, create: boolean) {
  const parts = path.split('/')
  const name = parts.pop()!
  for (const part of parts) dir = await dir.getDirectoryHandle(part, { create })
  return { dir, name }
}

export async function writeTo(root: Dir, path: string, data: string | Uint8Array) {
  const { dir, name } = await parent(root, path, true)
  const out = await (await dir.getFileHandle(name, { create: true })).createWritable()
  await out.write(data as FileSystemWriteChunkType)
  await out.close()
}

export async function removeFrom(root: Dir, path: string) {
  const { dir, name } = await parent(root, path, false)
  await dir.removeEntry(name, { recursive: true })
}

// ---- downloads

export async function download(name: string, data: string | Uint8Array, type: string) {
  const blob = new Blob([data as BlobPart], { type })
  const claude = (window as any).claude
  if (claude?.use) {
    const saver = await claude.use('downloads')
    if (!saver) throw new Error('Downloads are not available in this view.')
    await saver.save({ filename: name, data: blob })
    return
  }
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
}

// ---- browser storage. Every call tolerates storage being unavailable.

function db(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('quick-ricer', 2)
    open.onupgradeneeded = () => {
      for (const name of ['projects', 'wallpapers'] as const) if (!open.result.objectStoreNames.contains(name)) open.result.createObjectStore(name, { keyPath: 'id' })
    }
    open.onsuccess = () => resolve(open.result)
    open.onerror = () => reject(open.error)
  })
}

type Store = 'projects' | 'wallpapers'
async function request<T>(name: Store, mode: IDBTransactionMode, run: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const store = (await db()).transaction(name, mode).objectStore(name)
    return await new Promise<T>((resolve, reject) => {
      const r = run(store)
      r.onsuccess = () => resolve(r.result)
      r.onerror = () => reject(r.error)
    })
  } catch (error) {
    console.warn('storage', error)
    return undefined
  }
}

export const loadAll = <T>(name: Store = 'projects') => request<T[]>(name, 'readonly', (s) => s.getAll())
export const put = (value: unknown, name: Store = 'projects') => request(name, 'readwrite', (s) => s.put(value))
export const drop = (id: string, name: Store = 'projects') => request(name, 'readwrite', (s) => s.delete(id))

export function remembered<T extends object>(key: string, fallback: T): T {
  try {
    return { ...fallback, ...JSON.parse(localStorage.getItem(key) ?? '{}') }
  } catch {
    return fallback
  }
}
export function remember(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {}
}
