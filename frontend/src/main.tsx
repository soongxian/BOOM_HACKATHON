import React from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/geist'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource-variable/jetbrains-mono'
import './index.css'
import App from '@/App'

const root = document.getElementById('root')
if (!root) throw new Error('Missing BOOM root element')

createRoot(root).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
