// Copies the parts shared with the web app: the preview engine, the stand-ins and the library.
//   npm run sync -- ../quick-ricer/web
import { cpSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const web = process.argv[2]
if (!web) throw new Error('Give the path to the web app, for example ../quick-ricer/web')
for (const file of ['engine.ts', 'qml.ts']) cpSync(join(web, 'src', file), join('webview', 'shared', file))
for (const folder of ['runtime', 'library', 'wallpapers']) {
  rmSync(join('webview', folder), { recursive: true, force: true })
  cpSync(join(web, folder), join('webview', folder), { recursive: true })
}
