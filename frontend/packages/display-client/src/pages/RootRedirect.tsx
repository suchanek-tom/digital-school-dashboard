import { Navigate } from 'react-router-dom'
import { loadDeviceToken } from '../pairing/tokenStorage'

/** Rozcestník: spárovaná obrazovka → /display, jinak → /pairing. */
export default function RootRedirect() {
  return <Navigate to={loadDeviceToken() ? '/display' : '/pairing'} replace />
}
