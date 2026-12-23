/** Messages between the extension and the preview page. */
export type Data = string | Uint8Array

export type ToPage =
  | { type: 'open'; name: string; files: Record<string, Data>; entry: string; wallpaper: string; picture: Uint8Array | null }
  | { type: 'change'; path: string; data: Data | null }
  | { type: 'entry'; path: string }
  | { type: 'wallpaper'; color: string }
  | { type: 'own'; data: Uint8Array | null }
  | { type: 'picture' }
  | { type: 'reload' }

export interface Problem {
  path: string
  line: number
  column: number
  message: string
}

export type ToExtension =
  | { type: 'ready' }
  | { type: 'problems'; list: Problem[] }
  | { type: 'console'; text: string }
  | { type: 'command'; text: string }
  | { type: 'goto'; problem: Problem }
  | { type: 'picture'; name: string; png: Uint8Array }
  | { type: 'output' }
  | { type: 'choose' }
  | { type: 'notice'; text: string }
