// codegraph: tooling
/// <reference types="vite/client" />
import { StrictMode, lazy, Suspense, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/ibm-plex-sans/400.css'
import '@fontsource/ibm-plex-sans/500.css'
import '@fontsource/ibm-plex-sans/600.css'
import '@fontsource/ibm-plex-mono/400.css'
import '@fontsource/ibm-plex-mono/500.css'
import './design-system/theme.css'
import './design-system/app.css'
import { wearTheme } from './design-system/kit.js'
import { LevelsHelp } from './components/levels-help.js'
import { CanvasPage } from './pages/canvas.js'
import { ProjectsPage } from './pages/projects.js'
import { SettingsPage } from './pages/settings.js'
import { SketchPage } from './pages/sketch.js'

/** Which page the window shows, kept in the address so a reload stays put. */
const projectInAddress = (): string => window.location.hash.match(/^#\/projects\/(.+)$/)?.[1] ?? ''
const settingsInAddress = (): boolean => window.location.hash === '#/settings'

const sketchInAddress = (): string => window.location.hash.match(/^#\/sketches\/(.+\/.+)$/)?.[1] ?? ''

const App = () => {
  const [project, setProject] = useState(projectInAddress)
  const [sketch, setSketch] = useState(sketchInAddress)
  const [settings, setSettings] = useState(settingsInAddress)
  useEffect(() => {
    const moved = (): void => {
      setProject(projectInAddress())
      setSketch(sketchInAddress())
      setSettings(settingsInAddress())
    }
    window.addEventListener('hashchange', moved)
    return () => window.removeEventListener('hashchange', moved)
  }, [])
  const [library = '', sketchId = ''] = sketch.split('/')
  const page = settings ? (
    <SettingsPage onLeave={() => (window.location.hash = '')} />
  ) : sketch ? (
    <SketchPage key={sketch} library={library} sketchId={sketchId} onLeave={() => (window.location.hash = '#/sketches')} />
  ) : project ? (
    <CanvasPage key={project} projectId={project} onLeave={() => (window.location.hash = '')} />
  ) : (
    <ProjectsPage onOpen={(id) => (window.location.hash = `#/projects/${id}`)} onOpenSketch={(from, id) => (window.location.hash = `#/sketches/${from}/${id}`)} />
  )
  return (
    <>
      {page}
      {/* What the levels are, in the same corner on every page. */}
      <LevelsHelp />
    </>
  )
}

wearTheme()

/** Codegraph's live view of one UI block, only while the app runs from its
 *  dev server: in a build this is false, and the page is left out of it. */
const LiveUiBlock =
  import.meta.env.DEV && window.location.pathname === '/__codegraph/ui-block'
    ? lazy(() => import('./ui-block.js').then((page) => ({ default: page.CodegraphUiBlock })))
    : null

const root = document.getElementById('root')
if (!root) throw new Error('the window has no root to draw in')

createRoot(root).render(
  <StrictMode>
    {LiveUiBlock ? (
      <Suspense fallback={null}>
        <LiveUiBlock />
      </Suspense>
    ) : (
      <App />
    )}
  </StrictMode>,
)
