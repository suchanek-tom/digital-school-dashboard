import { Navigate } from 'react-router-dom'
import { loadDeviceToken } from '../pairing/tokenStorage'

/**
 * Režim zobrazování obsahu. Zatím jen zástupná obrazovka – skutečné vykreslení
 * nástěnky (FR-08, US-10) bude navazovat a využije uložený token zařízení.
 */
export default function DisplayPage() {
  if (!loadDeviceToken()) {
    return <Navigate to="/pairing" replace />
  }

  return (
    <main className="display" data-testid="display-page">
      <h1>Obrazovka je spárována</h1>
      <p>Čekám na přiřazenou nástěnku.</p>
    </main>
  )
}
