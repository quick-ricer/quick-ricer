import react from '@vitejs/plugin-react'
import { qmlbox } from 'qmlbox/vite'
import { defineConfig } from 'vite'

export default defineConfig({ base: './', plugins: [react(), qmlbox()], assetsInclude: ['**/*.otf'], build: { assetsInlineLimit: 0 } })
