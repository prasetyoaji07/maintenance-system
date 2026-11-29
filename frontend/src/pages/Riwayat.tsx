import { useEffect, useState } from 'react'
import { ambil } from '../api'
import DropdownPilih from '../components/DropdownPilih'
import type { Mesin, RiwayatMesin } from '../types'

interface Props {
  mesinAwal?: string | null
}

const KARTU = 'rounded-2xl border border-slate-200 bg-white'

// Database menyimpan waktu UTC, tampilannya dikonversi ke WIB
function tampilWaktu(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function tampilDurasi(menit: number | null): string {
  if (menit === null) return 'Belum selesai'
  if (menit < 60) return `${menit} menit`
  const jam = Math.floor(menit / 60)
  const sisa = menit % 60
  return sisa === 0 ? `${jam} jam` : `${jam} jam ${sisa} menit`
}

const WARNA_STATUS: Record<string, string> = {
  pending: 'bg-amber-100 text-amber-800',
  diproses: 'bg-blue-100 text-blue-800',
  menunggu_approval: 'bg-orange-100 text-orange-800',
  selesai: 'bg-green-100 text-green-800',
}

function KotakRingkas({
  judul,
  nilai,
  strip,
}: {
  judul: string
  nilai: string | number
  strip: string
}) {
  return (
    <div className={KARTU + ' overflow-hidden'}>
      <div className={'px-4 py-2 text-sm font-medium text-slate-800 ' + strip}>
        {judul}
      </div>
      <div className="px-4 py-4">
        <p className="text-2xl font-semibold text-slate-900">{nilai}</p>
      </div>
    </div>
  )
}

function Riwayat({ mesinAwal = null }: Props) {
  const [daftarMesin, setDaftarMesin] = useState<Mesin[]>([])
  const [mesinId, setMesinId] = useState<number | null>(null)
  const [data, setData] = useState<RiwayatMesin | null>(null)
  const [error, setError] = useState('')
  const [infoQR, setInfoQR] = useState('')
  const [memuat, setMemuat] = useState(false)

  useEffect(() => {
    ambil<Mesin[]>('/mesin')
      .then((m) => {
        setDaftarMesin(m)
        if (mesinAwal !== null) {
          // Dibuka dari QR: pilih mesinnya, atau beri tahu kalau kodenya tidak dikenal
          const id = Number(mesinAwal)
          const ada = Number.isInteger(id) ? m.find((x) => x.id === id) : undefined
          if (ada) {
            setMesinId(ada.id)
          } else {
            setInfoQR(
              `Mesin dengan kode ${mesinAwal} dari QR tidak ditemukan. Pilih mesin secara manual.`
            )
          }
          return
        }
        if (m.length > 0) setMesinId(m[0].id)
      })
      .catch((e: Error) => setError(e.message))
  }, [mesinAwal])

  useEffect(() => {
    if (mesinId === null) return
    setMemuat(true)
    setError('')
    ambil<RiwayatMesin>(`/mesin/${mesinId}/riwayat`)
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setMemuat(false))
  }, [mesinId])

  const selesai = data?.tiket.filter((t) => t.downtime_menit !== null) ?? []
  const totalDowntime = selesai.reduce((s, t) => s + (t.downtime_menit ?? 0), 0)

  function gantiMesin(nilai: string) {
    setInfoQR('')
    if (nilai === '') {
      setMesinId(null)
      setData(null)
      return
    }
    setMesinId(Number(nilai))
  }

  return (
    <div className="space-y-6">
      <div className={KARTU + ' p-6'}>
        <h2 className="mb-4 text-2xl font-semibold text-slate-900">
          Riwayat Kerusakan per Mesin
        </h2>
        {infoQR && (
          <p className="mb-4 rounded-xl bg-blue-100 p-3 text-sm text-blue-800">
            {infoQR}
          </p>
        )}
        <label className="flex flex-wrap items-center gap-2 text-sm text-slate-600">
          <DropdownPilih
            className="w-full sm:w-64"
            ariaLabel="Pilih mesin"
            nilai={mesinId !== null ? String(mesinId) : ''}
            onPilih={gantiMesin}
            placeholder="-- pilih mesin --"
            opsi={daftarMesin.map((m) => ({
              nilai: String(m.id),
              label: `${m.nama} (${m.lokasi})`,
            }))}
          />
        </label>
      </div>

      {error && (
        <p className="rounded-xl bg-red-100 p-4 text-sm text-red-700">
          Gagal memuat: {error}
        </p>
      )}
      {memuat && <p className="text-sm text-slate-500">Memuat...</p>}

      {data && !memuat && mesinId !== null && (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <KotakRingkas
              judul="Jumlah kerusakan"
              nilai={
                data.tiket.filter((t) => t.jenis_tiket === 'kerusakan').length
              }
              strip="bg-red-100"
            />
            <KotakRingkas
              judul="Total downtime"
              nilai={tampilDurasi(totalDowntime)}
              strip="bg-amber-100"
            />
            <KotakRingkas
              judul="Status sekarang"
              nilai={data.mesin.status}
              strip="bg-blue-100"
            />
          </div>

          {data.tiket.length === 0 && (
            <p className={KARTU + ' p-6 text-sm text-slate-500'}>
              Mesin ini belum pernah rusak.
            </p>
          )}

          {data.tiket.map((t) => (
            <div key={t.id} className={KARTU + ' p-5'}>
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">
                  Tiket #{t.id}
                  {t.jenis_tiket === 'pm' && (
                    <span className="ml-2 rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
                      PM
                    </span>
                  )}
                </p>
                <span
                  className={
                    'rounded-full px-3 py-1 text-xs font-medium ' +
                    (WARNA_STATUS[t.status] ?? 'bg-slate-100 text-slate-700')
                  }
                >
                  {t.status}
                </span>
              </div>
              <p className="mb-3 text-slate-700">{t.keluhan}</p>
              <div className="grid grid-cols-1 gap-x-6 gap-y-1 text-sm text-slate-600 sm:grid-cols-2">
                <p>
                  {t.jenis_tiket === 'pm' ? 'Dijadwalkan oleh' : 'Operator'}:{' '}
                  {t.operator}
                </p>
                <p>Teknisi: {t.teknisi ?? '-'}</p>
                <p>Dilaporkan: {tampilWaktu(t.created_at)}</p>
                <p>Selesai: {tampilWaktu(t.selesai_at)}</p>
                <p className="font-semibold text-slate-900 sm:col-span-2">
                  Downtime:{' '}
                  {t.jenis_tiket === 'pm'
                    ? 'Tidak ada (mesin tetap jalan)'
                    : tampilDurasi(t.downtime_menit)}
                </p>
              </div>
              {t.parts.length > 0 && (
                <p className="mt-3 text-sm text-slate-600">
                  Part dipakai:{' '}
                  {t.parts
                    .map((p) => `${p.part} (${p.qty_dipakai} ${p.satuan})`)
                    .join(', ')}
                </p>
              )}
            </div>
          ))}
        </>
      )}
    </div>
  )
}

export default Riwayat