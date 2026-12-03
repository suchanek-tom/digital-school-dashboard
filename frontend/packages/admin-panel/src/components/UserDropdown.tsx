
import { useState, useEffect, useRef } from 'react'
import {
  LogOut,
  LoaderCircle,
  UserRound,
  ChevronDown,
} from 'lucide-react'

interface UserDropdownProps {
  email?: string
  onLogout: () => Promise<void>
  isLoggingOut: boolean
}

export default function UserDropdown({
  email,
  onLogout,
  isLoggingOut,
}: UserDropdownProps) {
  const [isDropdownOpen, setIsDropdownOpen] = useState(false)

  const dropdownRef = useRef<HTMLDivElement>(null)
  const dropdownButtonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false)
      }
    }

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && isDropdownOpen) {
        setIsDropdownOpen(false)
        dropdownButtonRef.current?.focus()
      }
    }

    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleEscape)

    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleEscape)
    }
  }, [isDropdownOpen])

  return (
    <div ref={dropdownRef} className="relative ml-auto">
      <button
        ref={dropdownButtonRef}
        type="button"
        onClick={() => setIsDropdownOpen((previous) => !previous)}
        aria-label="Uživatelská nabídka"
        aria-expanded={isDropdownOpen}
        aria-controls={isDropdownOpen ? 'user-dropdown' : undefined}
        className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-white px-3 py-2 transition-colors hover:bg-white/10 focus-visible:outline-0 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        <UserRound size={28} strokeWidth={1.5} aria-hidden="true" />

        <span className="h-6 w-[2px] bg-white" aria-hidden="true" />

        <ChevronDown
          size={22}
          aria-hidden="true"
          className={`transition-transform ${
            isDropdownOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {isDropdownOpen && (
        <div
          id="user-dropdown"
          className="absolute right-0 top-full z-50 mt-3 w-max min-w-[240px] max-w-[calc(100vw-3rem)] rounded-xl border border-[#90CAF9] bg-white p-4 text-[#0D47A1] shadow-lg"
        >
          <div className="relative border-b border-[#90CAF9] pb-3">
            <p className="text-sm text-gray-500">
              Přihlášený uživatel
            </p>

            <p className="mt-1 max-w-[420px] font-semibold [overflow-wrap:anywhere]">
              {email}
            </p>
          </div>

          <button
            type="button"
            onClick={onLogout}
            disabled={isLoggingOut}
            className="mt-2 flex w-full cursor-pointer items-center gap-3 rounded-lg px-2 py-3 text-left font-semibold transition-colors hover:bg-[#E3F2FD] disabled:cursor-not-allowed disabled:opacity-70"
          >
            {isLoggingOut ? (
              <LoaderCircle
                size={24}
                className="animate-spin"
                aria-hidden="true"
              />
            ) : (
              <LogOut size={24} aria-hidden="true" />
            )}

            Odhlásit se
          </button>
        </div>
      )}
    </div>
  )
}
