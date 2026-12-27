import { createRoot } from 'react-dom/client'
import { BrowserRouter, HashRouter } from 'react-router-dom'
import '@fontsource-variable/inter/index.css'
import '@fontsource-variable/space-grotesk/index.css'
import '@fontsource-variable/jetbrains-mono/index.css'
import '@fontsource-variable/noto-sans-thai/index.css'
import './styles.css'
import App from './app/App'
const Router = import.meta.env.MODE === 'pages' ? HashRouter : BrowserRouter
createRoot(document.getElementById('root')!).render(
  <Router>
    <App />
  </Router>,
)
