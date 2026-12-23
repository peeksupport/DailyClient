import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/poppins/400.css'
import '@fontsource/poppins/500.css'
import '@fontsource/poppins/600.css'
import '@fontsource/poppins/700.css'
import './styles/tokens.css'
import './styles/app.css'
import App from './App'
import { resolveLang, setLanguage } from './lib/i18n'
import { StoreProvider } from './lib/store'

try { setLanguage(resolveLang((localStorage.getItem('dc.lang') as 'es' | 'en' | null) ?? 'auto')) } catch { /* noop */ }
createRoot(document.getElementById('root')!).render(<StrictMode><StoreProvider><App /></StoreProvider></StrictMode>)
