
import { Navigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

export default function ProtectedRoute({ children }) {
  const { user } = useAuth()

  if (!user) return <Navigate to="/login" replace />

  if (user.role === 'petugas') return children

  if (user.role === 'admin') return children

  return <Navigate to="/login" replace />
}
