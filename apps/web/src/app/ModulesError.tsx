import { t } from '../i18n'
import { Button } from '../ui/Button'
import { Card } from '../ui/Card'
import { useShell } from './shellContext'

/** Shown instead of the map/guards when the module list could not be loaded. */
export function ModulesError() {
  const { lang, reloadModules } = useShell()
  return (
    <Card as="section" role="alert" className="p-5 mx-4 my-6 flex max-w-md flex-col items-start gap-4 md:mx-auto">
      <p className="font-bold text-ink">{t(lang, 'modulesLoadError')}</p>
      <Button onClick={reloadModules}>{t(lang, 'retry')}</Button>
    </Card>
  )
}
