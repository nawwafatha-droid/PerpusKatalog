import { Link, NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const linkClass = ({ isActive }) =>
  `px-3.5 py-2 rounded-xl text-sm font-medium transition ${
    isActive ? 'bg-emerald-800 text-white shadow-sm' : 'text-slate-600 hover:bg-slate-100'
  }`

export default function Navbar() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => {
    logout()
    navigate('/login')
  }

  return (
    <header className="bg-white border-b border-slate-200">
      <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-3">
        <Link to="/admin" className="flex items-center gap-2 mr-4">
          <img src="/logo.svg" alt="" className="h-8 w-8" />
          <span className="font-bold text-emerald-700 text-lg">PerpusKatalog</span>
        </Link>

        <nav className="flex flex-wrap gap-1 flex-1">
          <NavLink to="/admin" end className={linkClass}>Dashboard</NavLink>
          <NavLink to="/" end className={linkClass}>Katalog</NavLink>
          <NavLink to="/admin/books/new" className={linkClass}>Tambah Buku</NavLink>
          <NavLink to="/admin/scan" className={linkClass}>Catatan Pinjaman</NavLink>
          <NavLink to="/admin/damages" className={linkClass}>Buku Rusak</NavLink>
        </nav>

        <div className="flex items-center gap-3 text-sm">
          <div className="flex items-center gap-2 rounded-full bg-slate-100 py-1.5 pl-1.5 pr-4">
            <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-800 text-white">
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21c0-4 4-6 8-6s8 2 8 6" />
              </svg>
            </span>
            <span className="font-medium text-slate-700">{user?.name}</span>
            <span className="text-xs text-slate-400">(petugas)</span>
          </div>

          <button
            onClick={handleLogout}
            className="flex items-center gap-1.5 rounded-lg border border-red-100 bg-red-50 px-3 py-1.5 font-medium text-red-600 hover:bg-red-100"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
              <path d="M16 17l5-5-5-5" />
              <path d="M21 12H9" />
            </svg>
            Keluar
          </button>
        </div>
      </div>
    </header>
  )
}