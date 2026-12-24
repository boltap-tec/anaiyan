import { createRoot } from 'react-dom/client'
import '@fontsource/mukta-malar/400.css'
import '@fontsource/mukta-malar/500.css'
import '@fontsource/mukta-malar/700.css'
import './styles.css'
import { App } from './App'
import { getLang, setLang } from './i18n'
setLang(getLang())
createRoot(document.getElementById('root')!).render(<App />)
