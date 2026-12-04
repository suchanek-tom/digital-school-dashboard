import { useEffect, useRef } from 'react'
import { useForm } from 'react-hook-form'
import {
  X,
  Save,
  LoaderCircle,
  Info,
} from 'lucide-react'
import type {
  Screen,
  Dashboard,
  ScreenSettings,
} from '../types/screens'

interface ScreenSettingsDialogProps {
  screen: Screen
  dashboards: Dashboard[]
  isSaving: boolean
  error: string | null
  onSave: (settings: ScreenSettings) => Promise<void>
  onClose: () => void
}

export default function ScreenSettingsDialog({
  screen,
  dashboards,
  isSaving,
  error,
  onSave,
  onClose,
}: ScreenSettingsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ScreenSettings>({
    defaultValues: {
      name: screen.name,
      dashboardId: screen.dashboardId,
    },
  })

  useEffect(() => {
    const dialog = dialogRef.current

    dialog?.showModal()

    return () => {
      dialog?.close()
    }
  }, [])

  const handleSave = async (data: ScreenSettings) => {
    await onSave({
      name: data.name.trim(),
      dashboardId: data.dashboardId,
    })
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="screen-settings-title"
      onCancel={(event) => {
        event.preventDefault()

        if (!isSaving) {
          onClose()
        }
      }}
      className="fixed inset-0 m-auto max-h-[90vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border border-[#90CAF9] bg-white p-0 shadow-xl backdrop:bg-black/40"
    >
      <div className="flex items-center gap-3 border-b border-[#90CAF9] p-6">
        <div className="flex-1">
          <h2
            id="screen-settings-title"
            className="text-xl font-bold text-[#0D47A1]"
          >
            Nastavení obrazovky
          </h2>

          <p className="mt-1 text-sm text-gray-500">
            Upravte název a přiřazenou nástěnku.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          aria-label="Zavřít nastavení"
          className="rounded-lg p-2 text-gray-500 hover:bg-[#E3F2FD] disabled:opacity-50"
        >
          <X size={22} />
        </button>
      </div>

      <form onSubmit={handleSubmit(handleSave)} noValidate>
        <div className="space-y-5 p-6">
          <div>
            <label
              htmlFor="screen-name"
              className="mb-2 block font-semibold text-[#0D47A1]"
            >
              Název obrazovky
            </label>

            <input
              id="screen-name"
              type="text"
              placeholder="Např. Chodba 1. patro"
              disabled={isSaving}
              aria-invalid={!!errors.name}
              aria-describedby={
                errors.name ? 'screen-name-error' : undefined
              }
              {...register('name', {
                validate: (value) =>
                  value.trim().length > 0 ||
                  'Zadejte název obrazovky.',
              })}
              className={`w-full rounded-lg border px-4 py-3 text-[#0D47A1] outline-none focus:ring-2 focus:ring-[#90CAF9] ${
                errors.name
                  ? 'border-[#90CAF9] border-b-2 border-b-red-500'
                  : 'border-[#90CAF9]'
              }`}
            />

            {errors.name && (
              <p
                id="screen-name-error"
                className="mt-1 text-sm text-red-500"
              >
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="screen-dashboard"
              className="mb-2 block font-semibold text-[#0D47A1]"
            >
              Přiřazená nástěnka
            </label>

            <select
              id="screen-dashboard"
              disabled={isSaving}
              {...register('dashboardId', {
                setValueAs: (value) =>
                  value === '' || value === null
                    ? null
                    : Number(value),
              })}
              className="w-full rounded-lg border border-[#90CAF9] bg-white px-4 py-3 text-[#0D47A1] outline-none focus:ring-2 focus:ring-[#90CAF9]"
            >
              <option value="">Nepřiřazena</option>

              {dashboards.map((dashboard) => (
                <option
                  key={dashboard.id}
                  value={dashboard.id}
                >
                  {dashboard.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-start gap-3 rounded-lg bg-[#E3F2FD] p-4 text-sm text-[#0D47A1]">
            <Info size={20} className="shrink-0 text-[#2196F3]" />

            <p>
              Vybraná nástěnka určuje obsah zobrazovaný
              na této obrazovce.
            </p>
          </div>

          {error && (
            <p
              role="alert"
              className="rounded-lg bg-red-50 p-3 text-sm text-red-600"
            >
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-3 border-t border-[#90CAF9] p-6">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="rounded-lg border border-[#90CAF9] px-5 py-3 font-semibold text-[#0D47A1] hover:bg-[#E3F2FD] disabled:opacity-50"
          >
            Zrušit
          </button>

          <button
            type="submit"
            disabled={isSaving}
            className="flex items-center justify-center gap-2 rounded-lg bg-[#2196F3] px-5 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1] disabled:opacity-50"
          >
            {isSaving ? (
              <LoaderCircle size={20} className="animate-spin" />
            ) : (
              <Save size={20} />
            )}

            {isSaving ? 'Ukládání...' : 'Uložit změny'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
