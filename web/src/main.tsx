import '@fontsource-variable/inter/wght.css'
import '@fontsource/jetbrains-mono/latin-400.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import './styles.css'
import { shownTheme, useStore } from './store'
import { apply } from './themes'

apply(shownTheme(useStore.getState()))

createRoot(document.getElementById('root')!).render(<App />)
