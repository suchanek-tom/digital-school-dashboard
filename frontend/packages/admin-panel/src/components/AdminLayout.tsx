import { useState, useEffect, useRef } from 'react'
import {
  Monitor,
  LayoutDashboard,
  Users,
  LogOut,
  LoaderCircle,
  UserRound,
  ChevronDown,
} from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { logout } from '../api/auth'
import { useAuthStore } from '../store/authStore'

export default function AdminLayout() {
  const user = useAuthStore((state) => state.user)
  const clearSession = useAuthStore((state) => state.clearSession)

  const [isLoggingOut, setIsLoggingOut] = useState(false)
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

  const handleLogout = async () => {
    setIsLoggingOut(true)

    try {
      await logout()
    } finally {
      clearSession()
    }
  }

  const navigationItems = [
    { label: 'Obrazovky', path: '/screens', icon: Monitor },
    { label: 'Nástěnky', path: '/dashboards', icon: LayoutDashboard },
    { label: 'Uživatelé', path: '/users', icon: Users },
  ]

  return (
    <div className="flex min-h-screen flex-col bg-white">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#90CAF9] bg-[#0D47A1] px-6 py-5 text-white">
        <h1 className="text-xl font-bold md:text-3xl">
          Digitální nástěnka - Admin panel
        </h1>

        <div ref={dropdownRef} className="relative ml-auto">
        <button
             ref={dropdownButtonRef}
              type="button"
              onClick={() => setIsDropdownOpen((previous) => !previous)}
              aria-label="Uživatelská nabídka"
              aria-expanded={isDropdownOpen}
              aria-controls={isDropdownOpen ? 'user-dropdown' : undefined}
              className="flex cursor-pointer items-center gap-3 rounded-xl border-2 border-white px-3 py-2 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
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
                  {user?.email}
                </p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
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
      </header>

      <div className="flex flex-1 flex-col md:flex-row">
        <aside className="w-full border-r border-[#90CAF9] bg-[#0D47A1] py-6 md:w-64">
          <nav className="flex flex-col gap-2">
            {navigationItems.map(({ label, path, icon: Icon }) => (
              <NavLink
                key={path}
                to={path}
                className={({ isActive }: { isActive: boolean }) =>
                  `flex items-center gap-3 px-6 py-4 text-xl text-white transition-colors ${
                    isActive
                      ? 'bg-[#2196F3]'
                      : 'hover:bg-[#2196F3]/50'
                  }`
                }
              >
                <Icon size={26} strokeWidth={1.5} />
                {label}
              </NavLink>
            ))}
          </nav>
        </aside>

        <main className="min-w-0 flex-1 bg-white">
          <Outlet />
        </main>
      </div>
    </div>
  )
}