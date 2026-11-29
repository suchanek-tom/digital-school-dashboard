import { useState } from 'react'
import { Monitor, LayoutDashboard, Users, LogOut, LoaderCircle } from 'lucide-react'
import { NavLink, Outlet } from 'react-router-dom'
import { logout } from '../api/auth'
import { useAuthStore } from '../store/authStore'

export default function AdminLayout() {
  const user = useAuthStore((state) => state.user)
  const clearSession = useAuthStore((state) => state.clearSession)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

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

        <div className="flex items-center gap-4">
          {user && (
            <span className="hidden text-sm sm:inline">
              {user.email}
            </span>
          )}

          <button
            type="button"
            onClick={handleLogout}
            disabled={isLoggingOut}
            className="flex cursor-pointer items-center gap-2 text-lg font-semibold transition-colors hover:text-[#90CAF9] disabled:cursor-not-allowed disabled:opacity-70"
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