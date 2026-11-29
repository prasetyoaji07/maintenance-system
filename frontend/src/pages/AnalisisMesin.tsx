import { useCallback, useEffect, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts'
import { ambil } from '../api'
import DropdownPilih from '../components/DropdownPilih'

interface MesinAnalisis {
  mesin_id: number
  nama: string
  divisi: string | null
  line: string | null
  jumlah_kerusakan: number
  mtbf_hari: number | null
  hari_sejak_kerusakan_terakhir: number | null
  biaya_part: number
  kerusakan_12_bulan_terakhir: number
  kerusakan_12_bulan_sebelumnya: number
  tren: string
  peringkat: number
}

interface DataMesin {
  catatan?: string
  dihitung_pada?: string
  mesin: MesinAnalisis[]
}

interface ItemNarasi {
  mesin_id: number
  nama: string
  peringkat: number
  kalimat: string
  sumber: 'ai' | 'template'
}

interface DataNarasi {
  catatan?: string
  dihitung_pada?: string
  narasi: ItemNarasi[]
  dari_cache?: boolean
}

interface DataNarasiMesin {
  catatan?: string
  dihitung_pada?: string
  narasi: ItemNarasi
  dari_cache?: boolean
}

interface ItemInsight {
  kunci: string
  kalimat: string
  sumber: 'ai' | 'template'
}

interface DataInsight {
  catatan?: string
  dihitung_pada?: string
  insight?: ItemInsight[]
  dari_cache?: boolean
}

interface BulananMesin {
  mesin_id: number
  nama: string
  jumlah: number[]
}

interface DataBulanan {
  catatan?: string
  bulan: string[]
  mesin: BulananMesin[]
  total: number[]
}

const NAMA_BULAN = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
]

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-4 sm:p-6'

function rupiah(angka: number): string {
  return 'Rp ' + angka.toLocaleString('id-ID')
}

function desimal(angka: number | null): string {
  return angka === null ? '-' : String(angka).replace('.', ',')
}

function labelBulan(kunci: string): string {
  const [tahun, bulan] = kunci.split('-')
  return NAMA_BULAN[Number(bulan) - 1] + ' ' + tahun.slice(2)
}

function jumlahkan(angka: number[]): number {
  return angka.reduce((a, b) => a + b, 0)
}

function badgeTren(tren: string): string {
  if (tren === 'naik') return 'bg-red-100 text-red-700'
  if (tren === 'turun') return 'bg-green-100 text-green-800'
  if (tren === 'stabil') return 'bg-blue-100 text-blue-800'
  return 'bg-amber-100 text-amber-800'
}

function badgeSumber(sumber: 'ai' | 'template'): string {
  return sumber === 'ai'
    ? 'bg-blue-100 text-blue-800'
    : 'bg-slate-200 text-slate-600'
}

function KotakTren({
  judul,
  jumlah,
  strip,
}: {
  judul: string
  jumlah: number
  strip: string
}) {
  return (
    <div className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
      <div className={'px-4 py-2 text-sm font-medium text-slate-800 ' + strip}>
        {judul}
      </div>
      <div className="px-4 py-4">
        <p className="text-3xl font-semibold text-slate-900 sm:text-4xl">
          {jumlah}
        </p>
        <p className="mt-1 text-xs text-slate-500">mesin</p>
      </div>
    </div>
  )
}

function AnalisisMesin() {
  const [dataMesin, setDataMesin] = useState<DataMesin | null>(null)
  const [errorMesin, setErrorMesin] = useState('')
  const [memuatMesin, setMemuatMesin] = useState(false)
  const [semuaAngka, setSemuaAngka] = useState(false)

  const [dataBulanan, setDataBulanan] = useState<DataBulanan | null>(null)
  const [errorBulanan, setErrorBulanan] = useState('')
  const [memuatBulanan, setMemuatBulanan] = useState(false)
  const [pilihMesin, setPilihMesin] = useState('semua')

  const [dataInsight, setDataInsight] = useState<DataInsight | null>(null)
  const [errorInsight, setErrorInsight] = useState('')
  const [memuatInsight, setMemuatInsight] = useState(false)

  const [dataNarasi, setDataNarasi] = useState<DataNarasi | null>(null)
  const [errorNarasi, setErrorNarasi] = useState('')
  const [memuatNarasi, setMemuatNarasi] = useState(false)

  const [narasiMesin, setNarasiMesin] = useState<DataNarasiMesin | null>(null)
  const [errorNarasiMesin, setErrorNarasiMesin] = useState('')
  const [memuatNarasiMesin, setMemuatNarasiMesin] = useState(false)

  const muatMesin = useCallback(async () => {
    setErrorMesin('')
    setMemuatMesin(true)
    try {
      setDataMesin(await ambil<DataMesin>('/analisis/mesin'))
    } catch (e) {
      setErrorMesin(e instanceof Error ? e.message : 'Gagal memuat angka')
    } finally {
      setMemuatMesin(false)
    }
  }, [])

  const muatBulanan = useCallback(async () => {
    setErrorBulanan('')
    setMemuatBulanan(true)
    try {
      setDataBulanan(await ambil<DataBulanan>('/analisis/bulanan'))
    } catch (e) {
      setErrorBulanan(e instanceof Error ? e.message : 'Gagal memuat grafik')
    } finally {
      setMemuatBulanan(false)
    }
  }, [])

  const muatInsight = useCallback(async () => {
    setErrorInsight('')
    setMemuatInsight(true)
    try {
      setDataInsight(await ambil<DataInsight>('/analisis/insight'))
    } catch (e) {
      setErrorInsight(e instanceof Error ? e.message : 'Gagal memuat insight')
    } finally {
      setMemuatInsight(false)
    }
  }, [])

  const muatNarasi = useCallback(async () => {
    setErrorNarasi('')
    setMemuatNarasi(true)
    try {
      setDataNarasi(await ambil<DataNarasi>('/analisis/narasi'))
    } catch (e) {
      setErrorNarasi(e instanceof Error ? e.message : 'Gagal memuat narasi')
    } finally {
      setMemuatNarasi(false)
    }
  }, [])

  const muatNarasiMesin = useCallback(async (mesinId: string) => {
    setErrorNarasiMesin('')
    setMemuatNarasiMesin(true)
    try {
      setNarasiMesin(
        await ambil<DataNarasiMesin>(
          '/analisis/narasi/' + encodeURIComponent(mesinId),
        ),
      )
    } catch (e) {
      setNarasiMesin(null)
      setErrorNarasiMesin(
        e instanceof Error ? e.message : 'Gagal memuat narasi mesin',
      )
    } finally {
      setMemuatNarasiMesin(false)
    }
  }, [])

  useEffect(() => {
    void muatMesin()
    void muatBulanan()
    void muatInsight()
    void muatNarasi()
  }, [muatMesin, muatBulanan, muatInsight, muatNarasi])

  useEffect(() => {
    if (pilihMesin === 'semua') {
      setNarasiMesin(null)
      setErrorNarasiMesin('')
      return
    }
    void muatNarasiMesin(pilihMesin)
  }, [pilihMesin, muatNarasiMesin])

  function muatUlang() {
    void muatMesin()
    void muatBulanan()
    void muatInsight()
    void muatNarasi()
    if (pilihMesin !== 'semua') void muatNarasiMesin(pilihMesin)
  }

  const daftarMesin = [...(dataMesin?.mesin ?? [])].sort(
    (a, b) => a.peringkat - b.peringkat,
  )
  const daftarInsight = dataInsight?.insight ?? []
  const daftarNarasi = [...(dataNarasi?.narasi ?? [])].sort(
    (a, b) => a.peringkat - b.peringkat,
  )

  const hitungTren = (label: string) =>
    daftarMesin.filter((m) => m.tren === label).length

  // Data grafik: 24 bulan penuh. 12 bulan pertama = "sebelumnya", 12 terakhir = "terakhir".
  let dataGrafik: { bulan: string; jumlah: number; terakhir: boolean }[] = []
  let jumlahSebelumnya = 0
  let jumlahTerakhir = 0
  let namaTerpilih = 'Semua mesin'
  if (dataBulanan) {
    const terpilih = dataBulanan.mesin.find(
      (m) => String(m.mesin_id) === pilihMesin,
    )
    const angka =
      pilihMesin === 'semua' || !terpilih ? dataBulanan.total : terpilih.jumlah
    if (pilihMesin !== 'semua' && terpilih) namaTerpilih = terpilih.nama
    const batas = Math.max(angka.length - 12, 0)
    dataGrafik = dataBulanan.bulan.map((b, i) => ({
      bulan: labelBulan(b),
      jumlah: angka[i] ?? 0,
      terakhir: i >= batas,
    }))
    jumlahSebelumnya = jumlahkan(angka.slice(0, batas))
    jumlahTerakhir = jumlahkan(angka.slice(batas))
  }

  return (
    <div className="space-y-4 sm:space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 sm:gap-4">
        <h2 className="text-xl font-semibold text-slate-900 sm:text-2xl">
          Analisis Kerusakan per Mesin
        </h2>
        <button
          onClick={muatUlang}
          className="rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-medium text-white transition-colors duration-300 hover:bg-slate-700"
        >
          Muat Ulang
        </button>
      </div>

      <p className="rounded-xl bg-amber-100 px-4 py-3 text-sm text-amber-800">
        Analisis pada data simulasi. Angka dihitung dari data tiket kerusakan
        yang selesai.
      </p>

      {errorMesin && (
        <p className="rounded-xl bg-red-100 p-3 text-sm text-red-700">
          {errorMesin}
        </p>
      )}
      {memuatMesin && !dataMesin && (
        <p className="text-sm text-slate-500">Memuat angka...</p>
      )}

      {dataMesin && (
        <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
          <KotakTren
            judul="Tren naik"
            jumlah={hitungTren('naik')}
            strip="bg-red-100"
          />
          <KotakTren
            judul="Tren turun"
            jumlah={hitungTren('turun')}
            strip="bg-green-100"
          />
          <KotakTren
            judul="Tren stabil"
            jumlah={hitungTren('stabil')}
            strip="bg-blue-100"
          />
          <KotakTren
            judul="Data kurang"
            jumlah={hitungTren('data kurang')}
            strip="bg-amber-100"
          />
        </div>
      )}

      {dataMesin && (
        <div className={KARTU}>
          <h3 className="text-lg font-semibold text-slate-900">
            Angka per Mesin
          </h3>

          {/* Layar kecil (HP): satu kartu per mesin, angka lengkap lewat centang */}
          <div className="md:hidden">
            <label className="mt-3 flex items-center gap-2 text-sm text-slate-600">
              <input
                type="checkbox"
                checked={semuaAngka}
                onChange={(e) => setSemuaAngka(e.target.checked)}
              />
              Tampilkan semua angka
            </label>
            <ul className="mt-3 space-y-3">
              {daftarMesin.map((m) => (
                <li
                  key={m.mesin_id}
                  className="rounded-xl border border-slate-200 p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-start gap-2">
                      <span className="mt-0.5 shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">
                        #{m.peringkat}
                      </span>
                      <p className="break-words font-medium text-slate-900">
                        {m.nama}
                      </p>
                    </div>
                    <span
                      className={
                        'shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                        badgeTren(m.tren)
                      }
                    >
                      {m.tren}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Kerusakan</dt>
                      <dd className="text-slate-800">{m.jumlah_kerusakan}</dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">MTBF (hari)</dt>
                      <dd className="text-slate-800">
                        {desimal(m.mtbf_hari)}
                      </dd>
                    </div>
                    {semuaAngka && (
                      <>
                        <div>
                          <dt className="text-xs text-slate-500">
                            Hari sejak terakhir
                          </dt>
                          <dd className="text-slate-800">
                            {m.hari_sejak_kerusakan_terakhir ?? '-'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">Biaya part</dt>
                          <dd className="text-slate-800">
                            {rupiah(m.biaya_part)}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">
                            12 bln terakhir
                          </dt>
                          <dd className="text-slate-800">
                            {m.kerusakan_12_bulan_terakhir}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-xs text-slate-500">
                            12 bln sebelumnya
                          </dt>
                          <dd className="text-slate-800">
                            {m.kerusakan_12_bulan_sebelumnya}
                          </dd>
                        </div>
                      </>
                    )}
                  </dl>
                </li>
              ))}
            </ul>
          </div>

          {/* Layar lebar: tabel seperti sebelumnya */}
          <div className="mt-4 hidden overflow-x-auto md:block">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs uppercase tracking-wide text-slate-500">
                  <th className="py-3 pr-4 font-medium">#</th>
                  <th className="py-3 pr-4 font-medium">Mesin</th>
                  <th className="py-3 pr-4 font-medium">Kerusakan</th>
                  <th className="py-3 pr-4 font-medium">MTBF (hari)</th>
                  <th className="py-3 pr-4 font-medium">Hari sejak terakhir</th>
                  <th className="py-3 pr-4 font-medium">Biaya part</th>
                  <th className="py-3 pr-4 font-medium">12 bln terakhir</th>
                  <th className="py-3 pr-4 font-medium">12 bln sebelumnya</th>
                  <th className="py-3 font-medium">Tren</th>
                </tr>
              </thead>
              <tbody>
                {daftarMesin.map((m) => (
                  <tr
                    key={m.mesin_id}
                    className="border-b border-slate-100 transition-colors hover:bg-slate-50"
                  >
                    <td className="py-3 pr-4 text-slate-500">{m.peringkat}</td>
                    <td className="py-3 pr-4 font-medium text-slate-900">
                      {m.nama}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {m.jumlah_kerusakan}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {desimal(m.mtbf_hari)}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {m.hari_sejak_kerusakan_terakhir ?? '-'}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {rupiah(m.biaya_part)}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {m.kerusakan_12_bulan_terakhir}
                    </td>
                    <td className="py-3 pr-4 text-slate-600">
                      {m.kerusakan_12_bulan_sebelumnya}
                    </td>
                    <td className="py-3">
                      <span
                        className={
                          'rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                          badgeTren(m.tren)
                        }
                      >
                        {m.tren}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-4 text-xs leading-relaxed text-slate-500">
            MTBF = rata-rata selisih hari antar tiket kerusakan berurutan.
            Tren membandingkan 12 bulan penuh terakhir dengan 12 bulan penuh
            sebelumnya (bulan berjalan tidak dihitung); tren hanya dinilai
            bila datanya cukup. Biaya part dihitung dari part berstatus
            dipakai.
          </p>
        </div>
      )}

      <div className={KARTU}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-lg font-semibold text-slate-900">
            Kerusakan per Bulan (24 bulan penuh terakhir)
          </h3>
          <DropdownPilih className="w-full sm:w-64" ariaLabel="Pilih mesin untuk grafik" 
                    nilai={pilihMesin}
                    onPilih={setPilihMesin}
                    opsi={[
                    { nilai: 'semua', label: 'Semua mesin' }, ...(dataBulanan?.mesin ?? []).map((m) => ({
                    nilai: String(m.mesin_id),
                    label: m.nama,
              })),
            ]}
          />
        </div>

        {memuatBulanan && !dataBulanan && (
          <p className="mt-4 text-sm text-slate-500">Memuat grafik...</p>
        )}
        {errorBulanan && (
          <p className="mt-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-800">
            Grafik tidak dapat dimuat ({errorBulanan}). Tabel angka tetap
            berlaku.
          </p>
        )}

        {dataBulanan && (
          <div className="mt-4">
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                    data={dataGrafik}
                    margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
                    >
                  <CartesianGrid
                    strokeDasharray="3 3"
                    stroke="#e5e7eb"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="bulan"
                    interval={1}
                    angle={-45}
                    textAnchor="end"
                    height={55}
                    tick={{ fontSize: 11, fill: '#7a7390' }}
                    stroke="#e5e7eb"
                  />
                  <YAxis
                    allowDecimals={false}
                    domain={[0, 'auto']}
                    width={32}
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
                    dataKey="jumlah"
                    name="Jumlah kerusakan"
                    radius={[6, 6, 0, 0]}
                  >
                    {dataGrafik.map((d, i) => (
                      <Cell
                        key={i}
                        fill={d.terakhir ? '#6a5fc1' : '#d4cfef'}
                      />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-4 text-sm text-slate-700">
              {namaTerpilih}: {jumlahTerakhir} kerusakan dalam 12 bulan
              terakhir (ungu tua) dan {jumlahSebelumnya} kerusakan dalam 12
              bulan sebelumnya (ungu muda).
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Grafik hanya menggambar jumlah tiket kerusakan per bulan dari
              data simulasi. Sumbu vertikal mulai dari 0. Bulan berjalan tidak
              dihitung.
            </p>
          </div>
        )}
      </div>

      <div className={KARTU}>
        <h3 className="text-lg font-semibold text-slate-900">
          Insight Keseluruhan
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Gambaran keseluruhan mesin. Semua angka dihitung sistem dari data
          simulasi dan hanya menjelaskan kondisi saat ini, bukan perkiraan
          kejadian berikutnya. Kalimat berlabel AI ditulis Gemini lalu
          diperiksa sistem.
        </p>

        {memuatInsight && !dataInsight && (
          <p className="mt-4 text-sm text-slate-500">Memuat insight...</p>
        )}
        {errorInsight && (
          <p className="mt-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-800">
            Insight tidak dapat dimuat ({errorInsight}). Tabel angka tetap
            berlaku.
          </p>
        )}

        {daftarInsight.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100">
            {daftarInsight.map((n) => (
              <li
                key={n.kunci}
                className="flex flex-wrap items-start gap-3 py-3 text-sm"
              >
                <span
                  className={
                    'rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                    badgeSumber(n.sumber)
                  }
                >
                  {n.sumber === 'ai' ? 'AI' : 'Template'}
                </span>
                <span className="min-w-0 flex-1 text-slate-700">
                  {n.kalimat}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className={KARTU}>
        <h3 className="text-lg font-semibold text-slate-900">
          Ringkasan Narasi
        </h3>
        <p className="mt-2 text-xs leading-relaxed text-slate-500">
          Kalimat hanya merangkum angka di tabel. Kalimat berlabel AI ditulis
          Gemini lalu diperiksa sistem.
        </p>

        {pilihMesin !== 'semua' && (
          <div className="mt-4 rounded-xl bg-slate-50 p-3 text-sm">
            <p className="text-xs font-medium text-slate-500">
              Narasi mesin terpilih: {namaTerpilih}
            </p>
            {memuatNarasiMesin && (
              <p className="mt-2 text-slate-500">Memuat narasi mesin...</p>
            )}
            {errorNarasiMesin && (
              <p className="mt-2 text-amber-800">
                Narasi mesin tidak dapat dimuat ({errorNarasiMesin}). Grafik
                dan tabel tetap berlaku.
              </p>
            )}
            {narasiMesin && !memuatNarasiMesin && (
              <div className="mt-2 flex flex-wrap items-start gap-3">
                <span
                  className={
                    'rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                    badgeSumber(narasiMesin.narasi.sumber)
                  }
                >
                  {narasiMesin.narasi.sumber === 'ai' ? 'AI' : 'Template'}
                </span>
                <span className="min-w-0 flex-1 text-slate-700">
                  {narasiMesin.narasi.kalimat}
                </span>
              </div>
            )}
          </div>
        )}

        {memuatNarasi && !dataNarasi && (
          <p className="mt-4 text-sm text-slate-500">Memuat narasi...</p>
        )}
        {errorNarasi && (
          <p className="mt-4 rounded-xl bg-amber-100 p-3 text-sm text-amber-800">
            Narasi tidak dapat dimuat ({errorNarasi}). Tabel angka di atas
            tetap berlaku.
          </p>
        )}

        {daftarNarasi.length > 0 && (
          <ul className="mt-4 divide-y divide-slate-100">
            {daftarNarasi.map((n) => (
              <li
                key={n.mesin_id}
                className="flex flex-wrap items-start gap-3 py-3 text-sm"
              >
                <span
                  className={
                    'rounded-full px-2.5 py-0.5 text-xs font-medium ' +
                    badgeSumber(n.sumber)
                  }
                >
                  {n.sumber === 'ai' ? 'AI' : 'Template'}
                </span>
                <span className="min-w-0 flex-1 text-slate-700">
                  {n.kalimat}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}

export default AnalisisMesin