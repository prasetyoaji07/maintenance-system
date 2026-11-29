import { useCallback, useEffect, useState } from 'react'
import { ambil } from '../api'

interface LaporanTiketPart {
  part: string
  qty_dipakai: number
  satuan: string
}

interface LaporanTiket {
  id: number
  jenis_tiket: 'kerusakan' | 'pm'
  mesin_id: number
  mesin_nama: string
  keluhan: string
  status: string
  teknisi: string | null
  created_at: string
  diproses_at: string | null
  selesai_at: string
  downtime_menit: number | null
  durasi_pengerjaan_menit: number | null
  parts: LaporanTiketPart[]
}

interface PenambahanStok {
  id: number
  part_number: string
  part: string
  satuan: string
  qty_tambah: number
  stok_sebelum: number
  stok_sesudah: number
  created_at: string
  supervisor: string
}

interface Ringkasan {
  jumlah_tiket_kerusakan: number
  jumlah_tiket_pm: number
  total_downtime_menit: number
  mttr_menit: number
  jumlah_penambahan_stok: number
}

interface LaporanBulananData {
  bulan: string
  ringkasan: Ringkasan
  tiket: LaporanTiket[]
  penambahan_stok: PenambahanStok[]
}

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-6'
const TH = 'py-2 pr-3 text-xs font-semibold uppercase tracking-wide text-slate-500'

function KotakAngka({
  judul,
  nilai,
  warna,
}: {
  judul: string
  nilai: string | number
  warna: string
}) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{judul}</p>
      <div className={`mt-2 rounded-xl px-3 py-2 ${warna}`}>
        <p className="text-2xl font-bold">{nilai}</p>
      </div>
    </div>
  )
}

function formatTanggal(iso: string | null): string {
  if (!iso) return '-'
  return new Date(iso).toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function labelBulan(bulan: string): string {
  const [tahun, bulanAngka] = bulan.split('-')
  const nama = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
  ]
  return `${nama[Number(bulanAngka) - 1]} ${tahun}`
}

function LaporanBulanan() {
  const [bulan, setBulan] = useState('')
  const [data, setData] = useState<LaporanBulananData | null>(null)
  const [error, setError] = useState('')
  const [memuat, setMemuat] = useState(false)

  const muat = useCallback(async (bulanDipilih: string) => {
    setMemuat(true)
    setError('')
    try {
      const q = bulanDipilih ? `?bulan=${bulanDipilih}` : ''
      const hasil = await ambil<LaporanBulananData>(`/laporan/bulanan${q}`)
      setData(hasil)
      setBulan(hasil.bulan)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat laporan bulanan')
    } finally {
      setMemuat(false)
    }
  }, [])

  useEffect(() => {
    void muat('')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const r = data?.ringkasan

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Laporan Bulanan</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Ringkasan tiket selesai dan penambahan stok per bulan.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="month"
            value={bulan}
            onChange={(e) => {
              setBulan(e.target.value)
              void muat(e.target.value)
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
            aria-label="Pilih bulan"
          />
          <button
            onClick={() => void muat(bulan)}
            className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Muat Ulang
          </button>
          <button
            onClick={() => window.print()}
            disabled={!data}
            className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:opacity-50"
          >
            Cetak
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-red-100 px-4 py-3 text-sm text-red-700">{error}</p>
      )}

      {memuat && !data && <p className="text-sm text-slate-600">Memuat laporan...</p>}

      {data && (
        <>
          <h2 className="hidden text-xl font-bold text-slate-800 print:block">
            Laporan Bulanan — {labelBulan(data.bulan)}
          </h2>

          <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
            <KotakAngka
              judul="Tiket Kerusakan"
              nilai={r?.jumlah_tiket_kerusakan ?? 0}
              warna="bg-red-100 text-red-800"
            />
            <KotakAngka
              judul="Tiket PM"
              nilai={r?.jumlah_tiket_pm ?? 0}
              warna="bg-blue-100 text-blue-800"
            />
            <KotakAngka
              judul="Total Downtime"
              nilai={`${r?.total_downtime_menit ?? 0} mnt`}
              warna="bg-amber-100 text-amber-800"
            />
            <KotakAngka
              judul="MTTR"
              nilai={`${r ? Number(r.mttr_menit).toFixed(1) : 0} mnt`}
              warna="bg-green-100 text-green-800"
            />
            <KotakAngka
              judul="Penambahan Stok"
              nilai={r?.jumlah_penambahan_stok ?? 0}
              warna="bg-slate-100 text-slate-800"
            />
          </div>

          <div className={KARTU}>
            <h3 className="font-semibold text-slate-900">
              Tiket Selesai ({data.tiket.length})
            </h3>
            {data.tiket.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                Tidak ada tiket selesai pada bulan ini.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className={TH}>Mesin</th>
                      <th className={TH}>Jenis</th>
                      <th className={TH}>Keluhan</th>
                      <th className={TH}>Teknisi</th>
                      <th className={TH}>Selesai</th>
                      <th className={TH}>Downtime</th>
                      <th className={TH}>Part Dipakai</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-700">
                    {data.tiket.map((t) => (
                      <tr key={t.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3">{t.mesin_nama}</td>
                        <td className="py-2 pr-3">
                          <span
                            className={
                              'rounded-full px-2 py-0.5 text-xs font-semibold ' +
                              (t.jenis_tiket === 'pm'
                                ? 'bg-indigo-100 text-indigo-800'
                                : 'bg-red-100 text-red-800')
                            }
                          >
                            {t.jenis_tiket === 'pm' ? 'PM' : 'Kerusakan'}
                          </span>
                        </td>
                        <td className="py-2 pr-3">{t.keluhan}</td>
                        <td className="py-2 pr-3">{t.teknisi ?? '-'}</td>
                        <td className="py-2 pr-3">{formatTanggal(t.selesai_at)}</td>
                        <td className="py-2 pr-3">
                          {t.downtime_menit !== null ? `${t.downtime_menit} mnt` : '-'}
                        </td>
                        <td className="py-2 pr-3">
                          {t.parts.length === 0
                            ? '-'
                            : t.parts
                                .map((p) => `${p.part} x${p.qty_dipakai} ${p.satuan}`)
                                .join(', ')}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className={KARTU}>
            <h3 className="font-semibold text-slate-900">
              Penambahan Stok ({data.penambahan_stok.length})
            </h3>
            {data.penambahan_stok.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                Tidak ada penambahan stok pada bulan ini.
              </p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-slate-200">
                      <th className={TH}>Part</th>
                      <th className={TH}>Nomor Part</th>
                      <th className={TH}>Jumlah</th>
                      <th className={TH}>Stok Sebelum → Sesudah</th>
                      <th className={TH}>Oleh</th>
                      <th className={TH}>Tanggal</th>
                    </tr>
                  </thead>
                  <tbody className="text-slate-700">
                    {data.penambahan_stok.map((s) => (
                      <tr key={s.id} className="border-b border-slate-100 last:border-0">
                        <td className="py-2 pr-3">{s.part}</td>
                        <td className="py-2 pr-3">{s.part_number}</td>
                        <td className="py-2 pr-3">
                          {s.qty_tambah} {s.satuan}
                        </td>
                        <td className="py-2 pr-3">
                          {s.stok_sebelum} → {s.stok_sesudah}
                        </td>
                        <td className="py-2 pr-3">{s.supervisor}</td>
                        <td className="py-2 pr-3">{formatTanggal(s.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default LaporanBulanan