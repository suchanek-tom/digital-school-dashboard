import { Navigate } from 'react-router-dom'
import { MonitorCheck } from 'lucide-react'
import { loadDeviceToken } from '../pairing/tokenStorage'

export default function DisplayPage() {
  if (!loadDeviceToken()) {
    return <Navigate to="/pairing" replace />
  }

  return (
    <main
      className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#E3F2FD] p-6 text-center text-[#0D47A1]"
      data-testid="display-page"
    >
      <div className="mb-2 flex h-32 w-32 items-center justify-center rounded-full border-2 border-[#90CAF9] bg-white shadow-sm">
        <MonitorCheck size={72} strokeWidth={1.5} aria-hidden="true" />
      </div>

      <h1 className="text-[clamp(1.5rem,4vw,3rem)] font-bold">
        Obrazovka je spárována
      </h1>

      <p className="text-[clamp(1rem,2vw,1.5rem)]">
        Čekám na přiřazenou nástěnku.
      </p>
    </main>
  )
}