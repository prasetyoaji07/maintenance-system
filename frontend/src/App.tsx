import { useState } from 'react'
import { ambilUserTersimpan, hapusSesi } from './api'
import AlurDivisi from './pages/AlurDivisi'
import Approval from './pages/Approval'
import Dashboard from './pages/Dashboard'
import JadwalPM from './pages/JadwalPM'
import LaporanBulanan from './pages/LaporanBulanan'
import LaporKerusakan from './pages/LaporKerusakan'
import Login from './pages/Login'
import Prediksi from './pages/Prediksi'
import QRMesin from './pages/QRMesin'
import Riwayat from './pages/Riwayat'
import TiketSaya from './pages/TiketSaya'
import TTDSurat from './pages/TTDSurat'
import PenugasanMaintenance from './pages/PenugasanMaintenance'
import AnalisisMesin from './pages/AnalisisMesin'
import type { Role, User } from './types'

const MENU: Record<Role, string[]> = {
  operator: ['Lapor Kerusakan'],
  leader_divisi: ['Lapor Kerusakan', 'Alur Divisi', 'Riwayat'],
  installer_divisi: ['Alur Divisi', 'Riwayat', 'TTD Surat'],
  foreman_divisi: ['Riwayat', 'TTD Surat'],
  spv_divisi: ['Riwayat', 'TTD Surat'],
  teknisi: ['Tiket Saya', 'Riwayat', 'Jadwal PM', 'Laporan Bulanan'],
  mekanik_mtnc: ['Tiket Saya', 'Riwayat', 'Jadwal PM', 'Laporan Bulanan'],
  supervisor: [
    'Approval',
    'Dashboard',
    'Riwayat',
    'Prediksi',
    'Analisis Mesin',
    'Jadwal PM',
    'Laporan Bulanan',
    'QR Mesin',
  ],
  spv_mtnc: [
    'Approval',
    'Dashboard',
    'Riwayat',
    'Prediksi',
    'Analisis Mesin',
    'Jadwal PM',
    'Laporan Bulanan',
    'QR Mesin',
    'Penugasan Maintenance',
  ],
}

function bacaMesinQR(): string | null {
  return new URLSearchParams(window.location.search).get('mesin')
}

function halamanAwal(u: User, mesinQR: string | null): string {
  if (
    mesinQR !== null &&
    !['operator', 'leader_divisi', 'installer_divisi'].includes(u.role)
  ) {
    return 'Riwayat'
  }

  return MENU[u.role]?.[0] || 'Riwayat'
}

function MenuDropdown({
  menu,
  aktif,
  onPilih,
}: {
  menu: string[]
  aktif: string
  onPilih: (m: string) => void
}) {
  const [buka, setBuka] = useState(false)

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setBuka(!buka)}
        aria-haspopup="listbox"
        aria-expanded={buka}
        className="flex w-full items-center justify-between rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-800"
      >
        <span className="truncate">
          {menu.includes(aktif) ? aktif : 'Pilih menu'}
        </span>
        <span aria-hidden="true" className="ml-2 text-xs text-slate-500">
          {buka ? '▲' : '▼'}
        </span>
      </button>

      {buka && (
        <ul
          role="listbox"
          className="absolute left-0 right-0 z-20 mt-1 max-h-72 overflow-y-auto rounded-lg border border-slate-200 bg-white py-1"
        >
          {menu.map((m) => (
            <li key={m} role="option" aria-selected={m === aktif}>
              <button
                type="button"
                onClick={() => {
                  onPilih(m)
                  setBuka(false)
                }}
                className={
                  'block w-full px-3 py-2 text-left text-sm ' +
                  (m === aktif
                    ? 'bg-blue-50 font-semibold text-blue-700'
                    : 'text-slate-700 hover:bg-slate-100')
                }
              >
                {m}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function App() {
  const [user, setUser] = useState<User | null>(ambilUserTersimpan)
  const [mesinQR] = useState<string | null>(bacaMesinQR)
  const [halaman, setHalaman] = useState(
    user ? halamanAwal(user, mesinQR) : '',
  )

  function sudahLogin(u: User) {
    setUser(u)
    setHalaman(halamanAwal(u, mesinQR))
  }

  function logout() {
    hapusSesi()
    setUser(null)
    setHalaman('')
  }

  if (!user) {
    return <Login onLogin={sudahLogin} />
  }

  const menuUser = MENU[user.role] || MENU.operator

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white print:hidden">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-6">
          <h1 className="text-lg font-semibold text-slate-900">
            Sistem Maintenance dan Spare Part
          </h1>

          <div className="flex items-center gap-3 text-sm text-slate-600">
            <span>
              {user.nama} ({user.role})
            </span>
            <button
              onClick={logout}
              className="rounded-lg border border-slate-300 px-3 py-1.5 font-medium text-slate-700 transition-colors duration-300 hover:bg-slate-100"
            >
              Keluar
            </button>
          </div>
        </div>

        {/* Layar kecil (HP): menu berupa dropdown */}
        <div className="mx-auto max-w-7xl px-4 pb-3 sm:hidden">
                   <MenuDropdown menu={menuUser} aktif={halaman} onPilih={setHalaman} />
        </div>

        {/* Layar lebar: tab seperti sebelumnya */}
        <nav className="mx-auto hidden max-w-7xl flex-wrap gap-x-6 px-6 sm:flex">
          {menuUser.map((m) => (
            <button
              key={m}
              onClick={() => setHalaman(m)}
              className={
                'border-b-2 py-3 text-sm font-medium transition-colors duration-300 ' +
                (halaman === m
                  ? 'border-blue-700 text-blue-700'
                  : 'border-transparent text-slate-500 hover:text-slate-900')
              }
            >
              {m}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-7xl p-4 sm:p-6">
        {halaman === 'Lapor Kerusakan' && (
          <LaporKerusakan
            key={user.id}
            user={user}
            mesinAwal={mesinQR}
          />
        )}

        {halaman === 'Alur Divisi' && (
          <AlurDivisi key={user.id} user={user} />
        )}

        {halaman === 'Tiket Saya' && (
          <TiketSaya key={user.id} user={user} />
        )}

        {halaman === 'Approval' && (
          <Approval key={user.id} user={user} />
        )}

        {halaman === 'Dashboard' && <Dashboard key={user.id} />}

        {halaman === 'Riwayat' && (
          <Riwayat key={user.id} mesinAwal={mesinQR} />
        )}

        {halaman === 'Prediksi' && <Prediksi key={user.id} />}

        {halaman === 'Analisis Mesin' && <AnalisisMesin key={user.id} />}

        {halaman === 'Jadwal PM' && (
          <JadwalPM key={user.id} user={user} />
        )}

        {halaman === 'QR Mesin' && <QRMesin key={user.id} />}

        {halaman === 'Laporan Bulanan' && (
          <LaporanBulanan key={user.id} />
        )}

        {halaman === 'TTD Surat' && (
          <TTDSurat key={user.id} user={user} />
        )}

        {halaman === 'Penugasan Maintenance' &&
          user.role === 'spv_mtnc' && (
            <PenugasanMaintenance key={user.id} />
          )}
      </main>
    </div>
  )
}

export default App