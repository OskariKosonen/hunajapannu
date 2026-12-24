import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
// With the optical size axis, so a headline is drawn as a headline.
import '@fontsource-variable/inter/opsz.css'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from './App.jsx'
import { printConsoleBanner, watchForDevTools } from './lib/flavour'

printConsoleBanner()
watchForDevTools()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
