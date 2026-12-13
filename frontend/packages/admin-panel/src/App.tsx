import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import LoginPage from './pages/LoginPage'
import AdminLayout from './components/AdminLayout'
import ScreensPage from './pages/ScreensPage'
import ScreenPairingPage from './pages/ScreenPairingPage'
import NotFoundPage from './pages/NotFoundPage'

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<LoginPage />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/" element={<Navigate to="/screens" replace />} />
          <Route path="/admin" element={<Navigate to="/screens" replace />} />

          <Route element={<AdminLayout />}>
            <Route path="/screens" element={<ScreensPage />} />
            <Route path="/screens/new" element={<ScreenPairingPage />} />
          </Route>
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  )
}

export default App