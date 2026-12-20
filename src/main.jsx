import React from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { AuthProvider } from './auth/AuthProvider'

/** The boot watchdog in index.html waits for this flag before it decides the
 * app never arrived; it is set on the first committed render, not on the call. */
function Mounted() {
  React.useEffect(() => {
    window.__pvmMounted = true
  }, [])
  return null
}

const root = createRoot(document.getElementById('root'))
root.render(
  <React.StrictMode>
    <AuthProvider>
      <App />
    </AuthProvider>
    <Mounted />
  </React.StrictMode>,
)
