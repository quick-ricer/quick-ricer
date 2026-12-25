import { qmlbox } from 'qmlbox/vite'
import { defineConfig } from 'vite'

/**
 * VS Code answers a page's file requests with a service worker, which doesn't reach frames inside that page.
 * qmlbox loads Qt's scripts from such a frame, so the page fetches them first and hands over blob addresses.
 */
const locate = {
  name: 'qmlbox-locate',
  transform(code: string, id: string) {
    if (!/qmlbox[\\/]dist[\\/]index\.js/.test(id)) return
    const from = 'const locate = (name) => new URL(name, base).href;'
    if (!code.includes(from)) throw new Error('qmlbox changed how it finds its files. Update vite.config.mts.')
    return code.replace(from, 'const locate = (name) => globalThis.qmlboxFiles?.[name] ?? new URL(name, base).href;')
  },
}

export default defineConfig({
  root: 'webview',
  base: './',
  plugins: [qmlbox(), locate],
  build: {
    outDir: '../dist/webview',
    emptyOutDir: true,
    target: 'es2022',
    assetsInlineLimit: 0,
    chunkSizeWarningLimit: 2000,
    rolldownOptions: { output: { entryFileNames: 'assets/[name].js', assetFileNames: 'assets/[name][extname]' } },
  },
})
