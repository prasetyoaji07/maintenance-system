import { useCallback, useEffect, useState } from 'react'
import { ambil } from '../api'

interface Backtest {
  jendela: number
  wape: number | null
  jumlah_uji: number
}

interface Prakiraan {
  part_id: number
  part_number: string
  nama: string
  kategori: string
  satuan: string
  stok: number
  minimum_stok: number
  prakiraan_qty: number
  kebutuhan_tambahan: number
  status: 'aman' | 'menipis' | 'kurang'
}

interface Prediksi {
  bulan_target: string
  bulan_riwayat_awal?: string
  bulan_riwayat_akhir?: string
  jumlah_bulan_riwayat: number
  jendela_terbaik: number | null
  jendela_dipakai: number | null
  backtest: Backtest[]
  prakiraan: Prakiraan[]
  pesan?: string
}

type PilihanJendela = 'otomatis' | '3' | '6' | '12'

const PILIHAN: { nilai: PilihanJendela; label: string }[] = [
  { nilai: 'otomatis', label: 'Otomatis (terbaik)' },
  { nilai: '3', label: '3 bulan' },
  { nilai: '6', label: '6 bulan' },
  { nilai: '12', label: '12 bulan' },
]

const NAMA_BULAN = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
]

const BADGE: Record<Prakiraan['status'], string> = {
  aman: 'bg-green-100 text-green-800',
  menipis: 'bg-amber-100 text-amber-800',
  kurang: 'bg-red-100 text-red-700',
}

const LABEL_STATUS: Record<Prakiraan['status'], string> = {
  aman: 'Aman',
  menipis: 'Menipis',
  kurang: 'Kurang',
}

const URUTAN: Record<Prakiraan['status'], number> = {
  kurang: 0,
  menipis: 1,
  aman: 2,
}

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'

function namaBulan(kunci: string): string {
  const [tahun, bulan] = kunci.split('-')
  return `${NAMA_BULAN[Number(bulan) - 1]} ${tahun}`
}

function persen(wape: number | null): string {
  return wape === null ? '-' : (wape * 100).toFixed(1) + '%'
}

function KotakAngka({
  judul,
  nilai,
  keterangan,
  strip,
}: {
  judul: string
  nilai: string | number
  keterangan: string
  strip: string
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className={'px-4 py-2 text-sm font-medium text-slate-800 ' + strip}>
        {judul}
      </div>
      <div className="px-4 py-4">
        <p className="break-words text-xl font-semibold text-slate-900 sm:text-2xl">
          {nilai}
        </p>
        <p className="mt-1 text-xs text-slate-500">{keterangan}</p>
      </div>
    </div>
  )
}

function Prediksi() {
  const [jendela, setJendela] = useState<PilihanJendela>('otomatis')
  const [semua, setSemua] = useState(false)
  const [data, setData] = useState<Prediksi | null>(null)
  const [error, setError] = useState('')
  const [memuatData, setMemuatData] = useState(false)

  const muat = useCallback(async () => {
    setError('')
    setMemuatData(true)
    try {
      const q = jendela === 'otomatis' ? '' : `?jendela=${jendela}`
      setData(await ambil<Prediksi>(`/prediksi/part${q}`))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat prediksi')
    } finally {
      setMemuatData(false)
    }
  }, [jendela])

  useEffect(() => {
    void muat()
  }, [muat])

  const daftar = (data?.prakiraan ?? [])
    .filter((p) => semua || p.status !== 'aman')
    .sort(
      (a, b) =>
        URUTAN[a.status] - URUTAN[b.status] ||
        b.kebutuhan_tambahan - a.kebutuhan_tambahan,
    )

  const jumlahKurang = (data?.prakiraan ?? []).filter(
    (p) => p.status === 'kurang',
  ).length
  const jumlahMenipis = (data?.prakiraan ?? []).filter(
    (p) => p.status === 'menipis',
  ).length

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          Prediksi Kebutuhan Part
        </h2>
        <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:items-center">
          {PILIHAN.map((p) => (
            <button
              key={p.nilai}
              onClick={() => setJendela(p.nilai)}
              className={
                'rounded-full px-4 py-1.5 text-center text-sm font-medium transition-colors duration-300 ' +
                (jendela === p.nilai
                  ? 'bg-blue-700 text-white'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:bg-slate-100')
              }
            >
              {p.label}
            </button>
          ))}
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
      {memuatData && !data && (
        <p className="text-sm text-slate-600">Memuat...</p>
      )}

      {data?.pesan && (
        <p className="rounded-xl bg-amber-100 p-3 text-sm text-amber-800">
          {data.pesan}
        </p>
      )}

      {data && data.jendela_dipakai !== null && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            <KotakAngka
              judul="Bulan target"
              nilai={namaBulan(data.bulan_target)}
              keterangan="prakiraan kebutuhan untuk bulan ini"
              strip="bg-blue-100"
            />
            <KotakAngka
              judul="Jendela dipakai"
              nilai={`${data.jendela_dipakai} bulan`}
              keterangan="metode WMA"
              strip="bg-green-100"
            />
            <KotakAngka
              judul="Stok kurang"
              nilai={jumlahKurang}
              keterangan="part"
              strip="bg-red-100"
            />
            <KotakAngka
              judul="Stok menipis"
              nilai={jumlahMenipis}
              keterangan="part"
              strip="bg-amber-100"
            />
          </div>

          <div className={KARTU}>
            <p className="text-sm text-slate-600">
              Metode WMA jendela {data.jendela_dipakai} bulan
              {data.jendela_terbaik === data.jendela_dipakai
                ? ' (terbaik menurut backtest)'
                : ` (jendela terbaik menurut backtest: ${data.jendela_terbaik} bulan)`}
              . Riwayat {data.jumlah_bulan_riwayat} bulan
              {data.bulan_riwayat_awal && data.bulan_riwayat_akhir
                ? `, ${namaBulan(data.bulan_riwayat_awal)} sampai ${namaBulan(data.bulan_riwayat_akhir)}`
                : ''}
              .
            </p>
          </div>

          <div className={KARTU}>
            <h3 className="text-lg font-semibold text-slate-900">
              Hasil Backtest per Jendela
            </h3>
                       <div className="mt-3 overflow-x-auto sm:mt-4">
              <table className="w-full text-center text-sm">
                <thead>
                  <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                    <th className="px-2 py-2.5 text-center font-medium sm:py-3">
                      Jendela
                    </th>
                    <th className="px-2 py-2.5 text-center font-medium sm:py-3">
                      Galat (WAPE)
                    </th>
                    <th className="px-2 py-2.5 text-center font-medium sm:py-3">
                      Jumlah uji
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {data.backtest.map((b) => (
                    <tr
                      key={b.jendela}
                      className={
                        'border-b border-slate-100 ' +
                        (b.jendela === data.jendela_terbaik
                          ? 'bg-blue-50 font-semibold text-slate-900'
                          : 'text-slate-700')
                      }
                    >
                      <td className="px-2 py-2.5 text-center sm:py-3">
                        {b.jendela} bulan
                      </td>
                      <td className="px-2 py-2.5 text-center sm:py-3">
                        {persen(b.wape)}
                      </td>
                      <td className="px-2 py-2.5 text-center sm:py-3">
                        {b.jumlah_uji}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-slate-500 sm:mt-4">
              WAPE = total selisih absolut prakiraan dan pemakaian aktual dibagi
              total pemakaian aktual, makin kecil makin baik. Data riwayat
              adalah simulasi, jadi angka ini bukan akurasi di dunia nyata.
            </p>
          </div>

          <div className={KARTU}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-lg font-semibold text-slate-900">
                Prakiraan per Part
              </h3>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input
                  type="checkbox"
                  checked={semua}
                  onChange={(e) => setSemua(e.target.checked)}
                />
                Tampilkan semua part ({data.prakiraan.length})
              </label>
            </div>

            {daftar.length === 0 ? (
              <p className="mt-2 text-sm text-slate-600">
                Semua stok aman untuk bulan ini.
              </p>
            ) : (
              <>
                {/* Layar kecil (HP): satu kartu per part */}
                <ul className="mt-4 space-y-3 md:hidden">
                  {daftar.map((p) => (
                    <li
                      key={p.part_id}
                      className="rounded-xl border border-slate-200 p-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="break-words font-medium text-slate-900">
                            {p.part_number}
                          </p>
                          <p className="break-words text-sm text-slate-500">
                            {p.nama}
                          </p>
                        </div>
                        <span
                          className={
                            'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                            BADGE[p.status]
                          }
                        >
                          {LABEL_STATUS[p.status]}
                        </span>
                      </div>
                      <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                        <div>
                          <dt className="text-xs text-slate-500">Kategori</dt>
                          <dd className="text-slate-800">{p.kategori}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Stok</dt>
                          <dd className="text-slate-800">
                            {p.stok} {p.satuan}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Minimum</dt>
                          <dd className="text-slate-800">{p.minimum_stok}</dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Prakiraan</dt>
                          <dd className="text-slate-800">{p.prakiraan_qty}</dd>
                        </div>
                        <div className="col-span-2">
                          <dt className="text-xs text-slate-500">
                            Perlu ditambah
                          </dt>
                          <dd className="text-slate-800">
                            {p.kebutuhan_tambahan > 0
                              ? `+${p.kebutuhan_tambahan} ${p.satuan}`
                              : '-'}
                          </dd>
                        </div>
                      </dl>
                    </li>
                  ))}
                </ul>

                {/* Layar lebar: tabel seperti sebelumnya */}
                <div className="mt-4 hidden overflow-x-auto md:block">
                  <table className="w-full text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                        <th className="py-3 pr-4 font-medium">Part</th>
                        <th className="py-3 pr-4 font-medium">Kategori</th>
                        <th className="py-3 pr-4 font-medium">Stok</th>
                        <th className="py-3 pr-4 font-medium">Minimum</th>
                        <th className="py-3 pr-4 font-medium">Prakiraan</th>
                        <th className="py-3 pr-4 font-medium">
                          Perlu ditambah
                        </th>
                        <th className="py-3 font-medium">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {daftar.map((p) => (
                        <tr
                          key={p.part_id}
                          className="border-b border-slate-100 text-slate-700 transition-colors hover:bg-slate-50"
                        >
                          <td className="py-3 pr-4">
                            <span className="font-medium text-slate-900">
                              {p.part_number}
                            </span>
                            <br />
                            <span className="text-slate-500">{p.nama}</span>
                          </td>
                          <td className="py-3 pr-4">{p.kategori}</td>
                          <td className="py-3 pr-4">
                            {p.stok} {p.satuan}
                          </td>
                          <td className="py-3 pr-4">{p.minimum_stok}</td>
                          <td className="py-3 pr-4">{p.prakiraan_qty}</td>
                          <td className="py-3 pr-4">
                            {p.kebutuhan_tambahan > 0
                              ? `+${p.kebutuhan_tambahan} ${p.satuan}`
                              : '-'}
                          </td>
                          <td className="py-3">
                            <span
                              className={
                                'rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                                BADGE[p.status]
                              }
                            >
                              {LABEL_STATUS[p.status]}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  )
}

export default Prediksi