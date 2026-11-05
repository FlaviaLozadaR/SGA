import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router-dom'
import { router } from '@/app/rutas'
import { DatosComunesProvider } from '@/sesion/datos-comunes'
import { SesionProvider } from '@/sesion/sesion'
import './index.css'

const raiz = document.getElementById('root')
if (!raiz) throw new Error('Falta el elemento #root en index.html')

createRoot(raiz).render(
  <StrictMode>
    <DatosComunesProvider>
      <SesionProvider>
        <RouterProvider router={router} />
      </SesionProvider>
    </DatosComunesProvider>
  </StrictMode>,
)
