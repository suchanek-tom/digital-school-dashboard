import { useEffect, useState } from 'react'
import { Monitor, LoaderCircle, CircleAlert } from 'lucide-react'
import { Link } from 'react-router-dom'
import { getDevices } from '../api/devices'
import type { Device } from '../api/devices'

export default function ScreensPage() {
  const [screens, setScreens] = useState<Device[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false

    const loadScreens = async () => {
      try {
        const devices = await getDevices()

        if (!cancelled) {
          setScreens(devices)
        }
      } catch {
        if (!cancelled) {
          setError('Nepodařilo se načíst seznam obrazovek.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadScreens()

    return () => {
      cancelled = true
    }
  }, [])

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

      {isLoading ? (
        <div
          role="status"
          className="flex flex-col items-center justify-center gap-4 px-6 py-32 text-[#0D47A1]"
        >
          <LoaderCircle size={48} className="animate-spin" />
          <p>Načítání obrazovek...</p>
        </div>
      ) : error ? (
        <div
          role="alert"
          className="m-6 flex items-center gap-3 rounded-lg bg-red-50 p-4 text-red-700"
        >
          <CircleAlert size={22} />
          {error}
        </div>
      ) : screens.length === 0 ? (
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
            <div
              key={screen.uid}
              className="flex flex-col items-center gap-4 rounded-xl border border-[#90CAF9] bg-white p-6 shadow-sm"
            >
              <Monitor
                size={100}
                strokeWidth={1.5}
                className="text-[#0D47A1]"
              />

              <h3 className="w-full wrap-break-word text-center text-lg font-semibold text-[#0D47A1]">
                {screen.name || 'Nepojmenovaná obrazovka'}
              </h3>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
