import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/inter'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.jsx'
import { printConsoleBanner, watchForDevTools } from './lib/flavour'

printConsoleBanner()
watchForDevTools()

// A deploy replaces the files behind lazily loaded views. A page opened before
// it asks for names that no longer exist, and a reload gets the new ones. Once
// per minute at most, so a file that is really missing cannot loop.
window.addEventListener('vite:preloadError', (event) => {
  try {
    const last = Number(sessionStorage.getItem('hunajapannu:reloaded-at'))
    if (Date.now() - last < 60_000) return
    sessionStorage.setItem('hunajapannu:reloaded-at', String(Date.now()))
  } catch {
    return
  }
  event.preventDefault()
  window.location.reload()
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
