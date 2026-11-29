import { useState } from 'react'
import { login, simpanSesi } from '../api'
import type { User } from '../types'

interface Props {
  onLogin: (user: User) => void
}

const INPUT =
  'w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition-colors duration-300 focus:border-blue-600 focus:ring-2 focus:ring-blue-200'

function Login({ onLogin }: Props) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [memuat, setMemuat] = useState(false)

  async function kirimLogin(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setMemuat(true)
    try {
      const hasil = await login(email.trim(), password)
      simpanSesi(hasil.token, hasil.user)
      onLogin(hasil.user)
    } catch (err) {
      setError((err as Error).message)
    } finally {
      setMemuat(false)
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-6">
      <form
        onSubmit={kirimLogin}
        className="w-full max-w-sm overflow-hidden rounded-2xl border border-slate-200 bg-white"
      >
        <div className="bg-blue-100 px-8 py-3 text-sm font-medium text-blue-800">
          Masuk ke akun Anda
        </div>

        <div className="p-8">
          <h1 className="text-2xl font-semibold text-slate-900">
            Sistem Maintenance dan Spare Part
          </h1>
          <p className="mb-6 mt-1 text-sm text-slate-500">
            Masuk untuk melanjutkan
          </p>

          <label
            htmlFor="email"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            autoFocus
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={INPUT + ' mb-4'}
          />

          <label
            htmlFor="password"
            className="mb-1 block text-sm font-medium text-slate-700"
          >
            Password
          </label>
          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={INPUT + ' mb-4'}
          />

          {error && (
            <p className="mb-4 rounded-xl bg-red-100 p-3 text-sm text-red-700">
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={memuat}
            className="w-full rounded-xl bg-blue-700 px-4 py-2.5 text-sm font-medium text-white transition-colors duration-300 hover:bg-blue-800 disabled:opacity-60"
          >
            {memuat ? 'Memeriksa...' : 'Masuk'}
          </button>
        </div>
      </form>
    </div>
  )
}

export default Login