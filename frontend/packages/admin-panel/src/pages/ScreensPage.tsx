import { Monitor } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function ScreensPage() {
  
  const screens: { id: number; name: string }[] = [
   //  { id: 1, name: 'Obrazovka 1' },
   //  { id: 2, name: 'Obrazovka 2' },
   //  { id: 3, name: 'Obrazovka 3' },
  ]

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
            <div
              key={screen.id}
              className="flex flex-col items-center gap-4 rounded-xl border border-[#90CAF9] bg-white p-6 shadow-sm"
            >
              <Monitor
                size={100}
                strokeWidth={1.5}
                className="text-[#0D47A1]"
              />

              <h3 className="text-lg font-semibold text-[#0D47A1]">
                {screen.name}
              </h3>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}