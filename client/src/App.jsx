import { Routes, Route, Navigate } from 'react-router-dom'
import ProtectedRoute from './components/ProtectedRoute'
import Login from './pages/Login'
import HomeCatalog from './pages/HomeCatalog'
import AdminDashboard from './pages/admin/AdminDashboard'
import AddBook from './pages/admin/AddBook'
import ScanTransaction from './pages/admin/ScanTransaction'
import DamageLog from './pages/admin/DamageLog'

const guard = (page) => <ProtectedRoute>{page}</ProtectedRoute>

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />

      <Route path="/" element={guard(<HomeCatalog />)} />
      <Route path="/admin" element={guard(<AdminDashboard />)} />
      <Route path="/admin/books/new" element={guard(<AddBook />)} />
      <Route path="/admin/scan" element={guard(<ScanTransaction />)} />
      <Route path="/admin/damages" element={guard(<DamageLog />)} />

      <Route path="*" element={<Navigate to="/admin" replace />} />
    </Routes>
  )
}