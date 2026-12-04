import { useState } from 'react'
import { RouterProvider } from 'react-router'
import { createAppRouter } from './app/router'
import { fetchModules } from './api/client'
import type { Lang, ModuleInfo } from './api/types'
import { createLocalStorageStore, type ProgressStore } from './store/progress'

interface Props {
  store?: ProgressStore
  loadModules?: (lang: Lang) => Promise<ModuleInfo[]>
  initialEntries?: string[]
}

// Routing lives in app/router; the router (and its deps) is created once per mounted App.
export default function App({ store = createLocalStorageStore(), loadModules = fetchModules, initialEntries }: Props) {
  const [router] = useState(() => createAppRouter({ store, loadModules }, initialEntries))
  return <RouterProvider router={router} />
}
