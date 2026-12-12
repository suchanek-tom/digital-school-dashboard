import { useEffect, useState } from 'react'
import { getDevices, updateDevice } from '../api/devices'
import { getBoards } from '../api/boards'
import type {
  Screen,
  Dashboard,
  ScreenSettings,
} from '../types/screens'

export function useScreenSettings() {
  const [screens, setScreens] = useState<Screen[]>([])
  const [dashboards, setDashboards] = useState<Dashboard[]>([])
  const [selectedScreen, setSelectedScreen] = useState<Screen | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [success, setSuccess] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false

    const loadData = async () => {
      try {
        const [devices, boards] = await Promise.all([
          getDevices(),
          getBoards(),
        ])

        if (!cancelled) {
          setScreens(devices)
          setDashboards(boards)
        }
      } catch {
        if (!cancelled) {
          setLoadError('Nepodařilo se načíst obrazovky nebo nástěnky.')
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false)
        }
      }
    }

    void loadData()

    return () => {
      cancelled = true
    }
  }, [])

  const handleEdit = (screen: Screen) => {
    setError(null)
    setSuccess(null)
    setSelectedScreen(screen)
  }

  const handleClose = () => {
    if (isSaving) return

    setSelectedScreen(null)
    setError(null)
  }

  const handleSave = async (settings: ScreenSettings) => {
    if (!selectedScreen || isSaving) return

    setIsSaving(true)
    setError(null)

    try {
      const updatedScreen = await updateDevice(
        selectedScreen.uid,
        settings,
      )

      setScreens((previousScreens) =>
        previousScreens.map((screen) =>
          screen.uid === updatedScreen.uid
            ? updatedScreen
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

  const clearSuccess = () => {
    setSuccess(null)
  }

  return {
    screens,
    dashboards,
    selectedScreen,
    isLoading,
    isSaving,
    loadError,
    error,
    success,
    handleEdit,
    handleClose,
    handleSave,
    clearSuccess,
  }
}