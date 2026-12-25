import '@fontsource-variable/plus-jakarta-sans/index.css'
import './styles/index.css'
import { createRoot } from 'react-dom/client'
import { useLayoutEffect } from 'react'
import { Boundary } from './lib/startup/Boundary'
import { AppShell } from './components/AppShell'

function Startup() {
  useLayoutEffect(() => {
    document.getElementById('startup')!.hidden = true
  }, [])
  return <Boundary><AppShell /></Boundary>
}

createRoot(document.getElementById('root')!).render(<Startup />)
