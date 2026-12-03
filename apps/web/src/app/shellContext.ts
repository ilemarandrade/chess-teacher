import { useOutletContext } from 'react-router'
import type { Lang, ModuleInfo } from '../api/types'
import type { Progress } from '../store/progress'
import type { VoiceInput } from '../voice/input'
import type { VoiceOutput } from '../voice/output'

export type ShellContext = {
  progress: Progress | null
  lang: Lang
  modules: ModuleInfo[] | null
  /** The module list failed to load: `modules` stays null until `reloadModules` succeeds. */
  modulesError: boolean
  reloadModules(): void
  update(next: Progress): void
  startAccount(name: string): Progress
  changeLang(l: Lang): void
  voice: VoiceOutput
  input: VoiceInput
}

export const useShell = () => useOutletContext<ShellContext>()
