import { useCallback, useEffect, useState } from 'react'
import { ambil } from '../api'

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

function rupiah(angka: number): string {
  return 'Rp ' + angka.toLocaleString('id-ID')
}

function desimal(angka: number | null): string {
  return angka === null ? '-' : String(angka).replace('.', ',')
}

function badgeTren(tren: string): string {
  if (tren === 'naik') return 'bg-red-100 text-red-700'
  if (tren === 'turun') return 'bg-green-100 text-green-800'
  if (tren === 'stabil') return 'bg-slate-200 text-slate-700'
  return 'bg-amber-100 text-amber-800'
}

function AnalisisMesin() {
  const [dataMesin, setDataMesin] = useState<DataMesin | null>(null)
  const [errorMesin, setErrorMesin] = useState('')
  const [memuatMesin, setMemuatMesin] = useState(false)

  const [dataNarasi, setDataNarasi] = useState<DataNarasi | null>(null)
  const [errorNarasi, setErrorNarasi] = useState('')
  const [memuatNarasi, setMemuatNarasi] = useState(false)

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

  useEffect(() => {
    void muatMesin()
    void muatNarasi()
  }, [muatMesin, muatNarasi])

  function muatUlang() {
    void muatMesin()
    void muatNarasi()
  }

  const daftarMesin = [...(dataMesin?.mesin ?? [])].sort(
    (a, b) => a.peringkat - b.peringkat,
  )
  const daftarNarasi = [...(dataNarasi?.narasi ?? [])].sort(
    (a, b) => a.peringkat - b.peringkat,
  )

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-semibold text-slate-800">
          Analisis Kerusakan per Mesin
        </h2>
        <button
          onClick={muatUlang}
          className="rounded-lg bg-slate-700 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-800"
        >
          Muat Ulang
        </button>
      </div>

      <p className="rounded-lg bg-amber-100 p-3 text-sm text-amber-800">
        Analisis pada data simulasi. Angka dihitung dari data tiket kerusakan
        yang selesai; bukan gambaran kondisi pabrik yang sebenarnya.
      </p>

      {errorMesin && (
        <p className="rounded-lg bg-red-100 p-3 text-red-700">{errorMesin}</p>
      )}
      {memuatMesin && !dataMesin && (
        <p className="text-slate-600">Memuat angka...</p>
      )}

      {dataMesin && (
        <div className="rounded-xl bg-white p-6 shadow">
          <h3 className="font-semibold text-slate-800">Angka per Mesin</h3>
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-slate-500">
                  <th className="py-2 pr-4">#</th>
                  <th className="py-2 pr-4">Mesin</th>
                  <th className="py-2 pr-4">Kerusakan</th>
                  <th className="py-2 pr-4">MTBF (hari)</th>
                  <th className="py-2 pr-4">Hari sejak terakhir</th>
                  <th className="py-2 pr-4">Biaya part</th>
                  <th className="py-2 pr-4">12 bln terakhir</th>
                  <th className="py-2 pr-4">12 bln sebelumnya</th>
                  <th className="py-2">Tren</th>
                </tr>
              </thead>
              <tbody>
                {daftarMesin.map((m) => (
                  <tr key={m.mesin_id} className="border-b">
                    <td className="py-2 pr-4">{m.peringkat}</td>
                    <td className="py-2 pr-4 font-semibold">{m.nama}</td>
                    <td className="py-2 pr-4">{m.jumlah_kerusakan}</td>
                    <td className="py-2 pr-4">{desimal(m.mtbf_hari)}</td>
                    <td className="py-2 pr-4">
                      {m.hari_sejak_kerusakan_terakhir ?? '-'}
                    </td>
                    <td className="py-2 pr-4">{rupiah(m.biaya_part)}</td>
                    <td className="py-2 pr-4">
                      {m.kerusakan_12_bulan_terakhir}
                    </td>
                    <td className="py-2 pr-4">
                      {m.kerusakan_12_bulan_sebelumnya}
                    </td>
                    <td className="py-2">
                      <span
                        className={
                          'rounded-full px-2 py-0.5 text-xs font-semibold ' +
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
          <p className="mt-3 text-xs text-slate-500">
            MTBF = rata-rata selisih hari antar tiket kerusakan berurutan.
            Tren membandingkan 12 bulan penuh terakhir dengan 12 bulan penuh
            sebelumnya (bulan berjalan tidak dihitung); tren hanya dinilai
            bila datanya cukup. Biaya part dihitung dari part berstatus
            dipakai.
          </p>
        </div>
      )}

      <div className="rounded-xl bg-white p-6 shadow">
        <h3 className="font-semibold text-slate-800">Ringkasan Narasi</h3>
        <p className="mt-1 text-xs text-slate-500">
          Kalimat hanya merangkum angka di tabel. Kalimat berlabel AI ditulis
          Gemini lalu diperiksa sistem (nama mesin harus disebut, semua angka
          harus berasal dari data mesin itu); jika tidak lolos atau AI
          gagal, dipakai kalimat template. AI tidak menebak penyebab dan tidak
          menyarankan tindakan.
        </p>

        {memuatNarasi && !dataNarasi && (
          <p className="mt-3 text-slate-600">Memuat narasi...</p>
        )}
        {errorNarasi && (
          <p className="mt-3 rounded-lg bg-amber-100 p-3 text-amber-800">
            Narasi tidak dapat dimuat ({errorNarasi}). Tabel angka di atas
            tetap berlaku.
          </p>
        )}

        {daftarNarasi.length > 0 && (
          <ul className="mt-3 space-y-3">
            {daftarNarasi.map((n) => (
              <li
                key={n.mesin_id}
                className="flex flex-wrap items-start gap-2 border-b pb-3 text-sm"
              >
                <span
                  className={
                    'rounded-full px-2 py-0.5 text-xs font-semibold ' +
                    (n.sumber === 'ai'
                      ? 'bg-blue-100 text-blue-800'
                      : 'bg-slate-200 text-slate-700')
                  }
                >
                  {n.sumber === 'ai' ? 'AI' : 'Template'}
                </span>
                <span className="min-w-0 flex-1 text-slate-800">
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