import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { AdminApp } from './admin/AdminApp.tsx'

const hostname = window.location.hostname
const isAdminHost = hostname.startsWith('admin.') || hostname.startsWith('admin-')

createRoot(document.getElementById('root')!).render(
  <StrictMode>{isAdminHost ? <AdminApp /> : <App />}</StrictMode>,
)
