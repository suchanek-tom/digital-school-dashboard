import { FileQuestion, LayoutDashboard } from 'lucide-react'
import { Link } from 'react-router-dom'

export default function NotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[#E3F2FD] px-4 py-8">
      <div className="w-full max-w-lg rounded-2xl border border-[#90CAF9] bg-white p-8 text-center shadow-lg sm:p-12">
        <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-[#E3F2FD]">
          <FileQuestion size={40} className="text-[#2196F3]" aria-hidden="true" />
        </div>

        <h1 className="text-7xl font-bold text-[#0D47A1]">
          404
        </h1>

        <h2 className="mt-4 text-2xl font-bold text-[#0D47A1]">
          Stránka nebyla nalezena
        </h2>

        <p className="mt-3 text-gray-600">
          Požadovaná stránka neexistuje nebo byla přesunuta.
        </p>

        <div className="mt-8">
          <Link
            to="/admin"
            className="flex items-center justify-center gap-2 rounded-lg bg-[#2196F3] px-6 py-3 font-semibold text-white transition-colors hover:bg-[#0D47A1]"
          >
            <LayoutDashboard size={20} aria-hidden="true" />
            Zpět do administrace
          </Link>
        </div>
      </div>
    </main>
  )
}