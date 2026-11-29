import { useCallback, useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ambil } from '../api'

interface Downtime {
  mesin_id: number
  mesin_nama: string
  jumlah_tiket_selesai: number
  total_downtime_menit: number
}

interface PartTerpakai {
  part_id: number
  part_nama: string
  satuan: string
  total_qty_dipakai: number
}

interface Mttr {
  jumlah_tiket_selesai: number
  mttr_menit: number | null
}

interface StokMenipis {
  id: number
  nama: string
  stok: number
  satuan: string
  minimum_stok: number
}

type Periode = 'semua' | 'hari' | 'minggu' | 'bulan'

const PILIHAN_PERIODE: { nilai: Periode; label: string }[] = [
  { nilai: 'semua', label: 'Semua waktu' },
  { nilai: 'hari', label: 'Hari ini' },
  { nilai: 'minggu', label: '7 hari terakhir' },
  { nilai: 'bulan', label: 'Bulan ini' },
]

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'

function KotakAngka({
  judul,
  nilai,
  keterangan,
  strip,
}: {
  judul: string
  nilai: string
  keterangan: string
  strip: string
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className={'px-4 py-2 text-sm font-medium text-slate-800 ' + strip}>
        {judul}
      </div>
      <div className="px-4 py-4">
        <p className="break-words text-2xl font-semibold text-slate-900 sm:text-3xl">
          {nilai}
        </p>
        <p className="mt-1 text-xs text-slate-500">{keterangan}</p>
      </div>
    </div>
  )
}

function Dashboard() {
  const [periode, setPeriode] = useState<Periode>('semua')
  const [bulan, setBulan] = useState('')
  const [downtime, setDowntime] = useState<Downtime[]>([])
  const [part, setPart] = useState<PartTerpakai[]>([])
  const [mttr, setMttr] = useState<Mttr | null>(null)
  const [menipis, setMenipis] = useState<StokMenipis[]>([])
  const [error, setError] = useState('')

  const muat = useCallback(async () => {
    setError('')
    try {
      const q = bulan ? `?bulan=${bulan}` : `?periode=${periode}`
      const [d, p, m, s] = await Promise.all([
        ambil<Downtime[]>(`/dashboard/downtime${q}`),
        ambil<PartTerpakai[]>(`/dashboard/part-terpakai${q}`),
        ambil<Mttr>(`/dashboard/mttr${q}`),
        ambil<StokMenipis[]>('/dashboard/stok-menipis'),
      ])
      setDowntime(d)
      setPart(p)
      setMttr(m)
      setMenipis(s)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat dashboard')
    }
  }, [periode, bulan])

  useEffect(() => {
    void muat()
  }, [muat])

  const nilaiMttr =
    mttr && mttr.jumlah_tiket_selesai > 0 && mttr.mttr_menit !== null
      ? Number(mttr.mttr_menit).toFixed(1) + ' menit'
      : '-'

  const totalDowntime = downtime.reduce(
    (a, d) => a + Number(d.total_downtime_menit),
    0,
  )

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          Dashboard
        </h2>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {PILIHAN_PERIODE.map((p) => (
            <button
              key={p.nilai}
              onClick={() => {
                setPeriode(p.nilai)
                setBulan('')
              }}
              className={
                'rounded-full px-4 py-1.5 text-center text-sm font-medium transition-colors duration-300 ' +
                (bulan === '' && periode === p.nilai
                  ? 'bg-blue-700 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100')
              }
            >
              {p.label}
            </button>
          ))}
          <input
            type="month"
            value={bulan}
            onChange={(e) => setBulan(e.target.value)}
            className={
              'col-span-2 w-full rounded-xl border px-3 py-1.5 text-sm sm:col-span-1 sm:w-auto ' +
              (bulan
                ? 'border-blue-600 bg-blue-50'
                : 'border-slate-300 bg-white')
            }
            aria-label="Pilih bulan"
          />
          <button
            onClick={() => void muat()}
            className="col-span-2 rounded-xl bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors duration-300 hover:bg-slate-700 sm:col-span-1"
          >
            Muat Ulang
          </button>
        </div>
      </div>

      {error && (
        <p className="rounded-xl bg-red-100 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <KotakAngka
          judul="MTTR"
          nilai={nilaiMttr}
          keterangan="rata-rata waktu perbaikan"
          strip="bg-blue-100"
        />
        <KotakAngka
          judul="Tiket selesai"
          nilai={String(mttr?.jumlah_tiket_selesai ?? 0)}
          keterangan="pada periode ini"
          strip="bg-green-100"
        />
        <KotakAngka
          judul="Total downtime"
          nilai={String(totalDowntime)}
          keterangan="menit, semua mesin"
          strip="bg-amber-100"
        />
        <KotakAngka
          judul="Stok menipis"
          nilai={String(menipis.length)}
          keterangan="part, kondisi saat ini"
          strip="bg-red-100"
        />
      </div>

      <div className={KARTU}>
        <h3 className="text-lg font-semibold text-slate-900">
          Total Downtime per Mesin (menit)
        </h3>
        <div className="mt-4 h-64">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={downtime}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="#e5e7eb"
                vertical={false}
              />
              <XAxis
                dataKey="mesin_nama"
                tick={{ fontSize: 11, fill: '#7a7390' }}
                stroke="#e5e7eb"
              />
              <YAxis
                allowDecimals={false}
                tick={{ fontSize: 11, fill: '#7a7390' }}
                stroke="#e5e7eb"
              />
              <Tooltip
                contentStyle={{
                  borderRadius: 12,
                  border: '1px solid #e5e7eb',
                  fontSize: 12,
                }}
              />
              <Bar
                dataKey="total_downtime_menit"
                name="Downtime (menit)"
                fill="#6a5fc1"
                radius={[6, 6, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className={KARTU}>
        <h3 className="text-lg font-semibold text-slate-900">
          Spare Part Terpakai
        </h3>
        {part.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">
            Belum ada part terpakai pada periode ini.
          </p>
        ) : (
          <div className="mt-4 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={part}>
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#e5e7eb"
                  vertical={false}
                />
                <XAxis
                  dataKey="part_nama"
                  tick={{ fontSize: 11, fill: '#7a7390' }}
                  stroke="#e5e7eb"
                />
                <YAxis
                  allowDecimals={false}
                  tick={{ fontSize: 11, fill: '#7a7390' }}
                  stroke="#e5e7eb"
                />
                <Tooltip
                  contentStyle={{
                    borderRadius: 12,
                    border: '1px solid #e5e7eb',
                    fontSize: 12,
                  }}
                />
                <Bar
                  dataKey="total_qty_dipakai"
                  name="Jumlah dipakai"
                  fill="#a79ce0"
                  radius={[6, 6, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      <div className={KARTU}>
        <h3 className="text-lg font-semibold text-slate-900">
          Stok Menipis (kondisi saat ini)
        </h3>
        {menipis.length === 0 ? (
          <p className="mt-2 text-sm text-slate-600">
            Semua stok di atas minimum.
          </p>
        ) : (
          <ul className="mt-4 space-y-2">
            {menipis.map((s) => (
              <li
                key={s.id}
                className="flex flex-wrap items-center gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-800"
              >
                <span className="rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-medium">
                  menipis
                </span>
                <span className="font-semibold">{s.nama}</span>
                <span>
                  stok {s.stok} {s.satuan} (minimum {s.minimum_stok})
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default Dashboard