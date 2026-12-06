import { Navigate } from 'react-router-dom'
import { loadDeviceToken } from '../pairing/tokenStorage'

export default function RootRedirect() {
  return <Navigate to={loadDeviceToken() ? '/display' : '/pairing'} replace />
}
