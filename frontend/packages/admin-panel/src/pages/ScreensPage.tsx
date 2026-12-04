
import { useState } from 'react'
import { CheckCircle, Monitor, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import ScreenCard from '../components/ScreenCard'
import ScreenSettingsDialog from '../components/ScreenSettingsDialog'
import { mockScreens } from '../mocks/screens'
import { mockDashboards } from '../mocks/dashboards'
import type { Screen, ScreenSettings } from '../types/screens'

export default function ScreensPage() {
  const [screens, setScreens] = useState<Screen[]>(mockScreens)
  const [selectedScreen, setSelectedScreen] = useState<Screen | null>(null)
  const [isSaving, setIsSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  const handleEdit = (screen: Screen) => {
    setError(null)
    setSuccess(null)
    setSelectedScreen(screen)
  }

  const handleClose = () => {
    setSelectedScreen(null)
    setError(null)
  }

  const handleSave = async (settings: ScreenSettings) => {
    if (!selectedScreen) return

    setIsSaving(true)
    setError(null)

    try {
      await new Promise((resolve) => setTimeout(resolve, 600))

      setScreens((previousScreens) =>
        previousScreens.map((screen) =>
          screen.id === selectedScreen.id
            ? { ...screen, ...settings }
            : screen,
        ),
      )

      setSelectedScreen(null)
      setSuccess('Nastavení obrazovky bylo úspěšně uloženo.')
    } catch {
      setError('Nastavení se nepodařilo uložit. Zkuste to znovu.')
    } finally {
      setIsSaving(false)
    }
  }

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#90CAF9] px-6 py-5">
        <h2 className="text-3xl font-bold text-[#0D47A1] md:text-4xl">
          Obrazovky
        </h2>

        <Link
          to="/screens/new"
          className="rounded-lg bg-[#2196F3] px-5 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1]"
        >
          Spárovat obrazovku
        </Link>
      </div>

      {success && (
        <div
          role="status"
          className="mx-6 mt-6 flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 p-4 text-green-700"
        >
          <CheckCircle size={22} className="shrink-0" />

          <p className="flex-1">{success}</p>

          <button
            type="button"
            onClick={() => setSuccess(null)}
            aria-label="Zavřít oznámení"
            className="rounded-md p-1 hover:bg-green-100"
          >
            <X size={20} />
          </button>
        </div>
      )}

      {screens.length === 0 ? (
        <div className="flex flex-col items-center justify-center px-6 py-32 text-center text-[#0D47A1]">
          <Monitor size={110} strokeWidth={1.5} />

          <h3 className="mt-6 text-2xl font-semibold">
            Zatím není spárována žádná obrazovka.
          </h3>

          <p className="mt-3 text-lg text-gray-500">
            Novou obrazovku přidáte pomocí tlačítka Spárovat obrazovku.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 p-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {screens.map((screen) => (
            <ScreenCard
              key={screen.id}
              screen={screen}
              dashboardName={
                mockDashboards.find(
                  (dashboard) => dashboard.id === screen.dashboardId,
                )?.name ?? null
              }
              onEdit={handleEdit}
            />
          ))}
        </div>
      )}

      {selectedScreen && (
        <ScreenSettingsDialog
          key={selectedScreen.id}
          screen={selectedScreen}
          dashboards={mockDashboards}
          isSaving={isSaving}
          error={error}
          onSave={handleSave}
          onClose={handleClose}
        />
      )}
    </div>
  )
}
