import { createRoot } from 'react-dom/client'
import '@fontsource-variable/dm-sans'
import '@fontsource-variable/plus-jakarta-sans'
import './app/globals.css'
import App from './app/page'
import { ThemeProvider } from './src/Theme'
import './app/theme.css'
import './app/mobile.css'

createRoot(document.getElementById('root')!).render(<ThemeProvider><App /></ThemeProvider>)
