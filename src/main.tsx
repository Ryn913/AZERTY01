import './lib/zodConfig'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router'
import { App } from './app/App'
import { listenForInstallPrompt } from './features/install/installPrompt'
import './index.css'

const root = document.getElementById('root')
if (!root) throw new Error('Élément #root introuvable')

listenForInstallPrompt()

createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
)
