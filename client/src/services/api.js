import axios from 'axios'

export const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000'

const api = axios.create({ baseURL: `${API_URL}/api` })

// Sisipkan token login di setiap request
api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token')
  if (token) config.headers.Authorization = `Bearer ${token}`
  return config
})

// Kalau token kedaluwarsa, paksa login ulang
api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401 && localStorage.getItem('token')) {
      localStorage.removeItem('token')
      localStorage.removeItem('user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  },
)

// Ubah path "/uploads/..." jadi URL lengkap
export const fileUrl = (path) => {
  if (!path) return null
  return /^(blob:|data:|https?:)/.test(path) ? path : `${API_URL}${path}`
}

export default api