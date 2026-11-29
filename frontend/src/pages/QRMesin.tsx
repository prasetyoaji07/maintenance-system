import { useEffect, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { ambil } from '../api'
import type { Mesin } from '../types'

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-6'
const INPUT =
  'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200'

function QRMesin() {
  const [mesin, setMesin] = useState<Mesin[]>([])
  const [alamat, setAlamat] = useState(window.location.origin)
  const [error, setError] = useState('')

  useEffect(() => {
    ambil<Mesin[]>('/mesin')
      .then(setMesin)
      .catch((e: Error) => setError(e.message))
  }, [])

  const dasar = alamat.trim().replace(/\/+$/, '')
  const pakaiLocalhost = /localhost|127\.0\.0\.1/.test(dasar)

  return (
    <div className="space-y-4">
      <div className={`${KARTU} print:hidden`}>
        <h2 className="text-lg font-semibold text-slate-900">QR Mesin</h2>
        <p className="mt-1 text-sm text-slate-500">
          Cetak dan tempel QR di tiap mesin. Operator memindai QR, masuk, lalu
          form Lapor Kerusakan terbuka dengan mesin sudah terisi.
        </p>

        <label className="mt-5 block text-sm font-medium text-slate-700">
          Alamat aplikasi (yang dibuka HP saat QR dipindai)
          <input
            className={INPUT}
            value={alamat}
            onChange={(e) => setAlamat(e.target.value)}
          />
        </label>

        {pakaiLocalhost && (
          <p className="mt-3 rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-800">
            sistem masih dalam jangkauan localhost
          </p>
        )}
        {error && (
          <p className="mt-3 rounded-xl bg-red-100 px-4 py-3 text-sm text-red-700">
            {error}
          </p>
        )}

        <button
          onClick={() => window.print()}
          className="mt-5 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700"
        >
          Cetak
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 print:grid-cols-3">
        {mesin.map((m) => (
          <div
            key={m.id}
            className="min-w-0 break-inside-avoid rounded-2xl border border-slate-200 bg-white p-3 text-center sm:p-4 print:border-slate-300"
          >
            <div className="mx-auto w-full max-w-[150px] rounded-xl bg-white p-2">
              <QRCodeSVG
                value={`${dasar}/?mesin=${m.id}`}
                size={150}
                level="M"
                style={{ width: '100%', height: 'auto' }}
              />
            </div>
            <p className="mt-2 font-semibold text-slate-900">{m.nama}</p>
            <p className="text-sm text-slate-500">{m.lokasi}</p>
            <p className="mt-1 break-all text-xs text-slate-500 print:hidden">
              {`${dasar}/?mesin=${m.id}`}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}

export default QRMesin