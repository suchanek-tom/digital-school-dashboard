import { Monitor, Settings, AlertTriangle } from 'lucide-react'
import type { Screen } from '../types/screens'

interface ScreenCardProps {
  screen: Screen
  dashboardName: string | null
  onEdit: (screen: Screen) => void
}

export default function ScreenCard({
  screen,
  dashboardName,
  onEdit,
}: ScreenCardProps) {
  const isUnassigned = dashboardName === null
  const screenName = screen.name?.trim() || 'Nepojmenovaná obrazovka'

  return (
    <div className="relative flex h-full flex-col items-center rounded-xl border border-[#90CAF9] bg-white p-6 shadow-sm transition-shadow hover:shadow-md">
      <button
        type="button"
        onClick={() => onEdit(screen)}
        aria-label={`Nastavení obrazovky ${screenName}`}
        title="Nastavení obrazovky"
        className="absolute right-4 top-4 rounded-lg p-2 text-[#0D47A1] transition-colors hover:bg-[#E3F2FD]"
      >
        <Settings size={40} />
      </button>

      <div className="mb-5 mt-4 flex h-28 w-28 shrink-0 items-center justify-center rounded-full bg-[#E3F2FD]">
        <Monitor
          size={64}
          strokeWidth={1.5}
          className="text-[#0D47A1]"
        />
      </div>

      <h3 className="mb-4 min-h-7 w-full wrap-break-word text-center text-xl font-semibold text-[#0D47A1]">
        {screenName}
      </h3>

      <div
        className={`mt-auto w-full rounded-lg px-4 py-3 text-center ${
          isUnassigned ? 'bg-orange-50' : 'bg-[#E3F2FD]'
        }`}
      >
        <p
          className={`text-sm ${
            isUnassigned ? 'text-orange-700' : 'text-gray-500'
          }`}
        >
          Přiřazená nástěnka
        </p>

        <p
          className={`mt-1 flex min-h-6 items-center justify-center gap-2 font-semibold ${
            isUnassigned ? 'text-orange-700' : 'text-[#0D47A1]'
          }`}
        >
          {isUnassigned && <AlertTriangle size={18} />}
          {dashboardName ?? 'Nepřiřazena'}
        </p>
      </div>
    </div>
  )
}