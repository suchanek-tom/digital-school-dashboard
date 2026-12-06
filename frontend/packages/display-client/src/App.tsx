import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import DisplayPage from './pages/DisplayPage'
import PairingPage from './pages/PairingPage'
import RootRedirect from './pages/RootRedirect'
import { loadDeviceToken } from './pairing/tokenStorage'

/** Už spárovaná obrazovka se na párování nevrací. */
function PairingRoute() {
  return loadDeviceToken() ? <Navigate to="/display" replace /> : <PairingPage />
}

export function AppRoutes() {
  return (
    <Routes>
      <Route path="/" element={<RootRedirect />} />
      <Route path="/pairing" element={<PairingRoute />} />
      <Route path="/display" element={<DisplayPage />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}

function App() {
  return (
    <BrowserRouter>
      <AppRoutes />
    </BrowserRouter>
  )
}

export default App
