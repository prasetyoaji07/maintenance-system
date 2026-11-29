import { useEffect, useState } from 'react'
import { ambil, kirim } from '../api'
import type { Mesin, User } from '../types'

interface Props {
  user: User
  mesinAwal?: string | null
}

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-6'
const LABEL = 'mt-5 block text-sm font-medium text-slate-700'
const INPUT =
  'mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200 disabled:bg-slate-100 disabled:text-slate-400'

function LaporKerusakan({ user, mesinAwal = null }: Props) {
  const [mesin, setMesin] = useState<Mesin[]>([])
  const [line, setLine] = useState('')
  const [mesinId, setMesinId] = useState('')
  const [keluhan, setKeluhan] = useState('')
  const [sukses, setSukses] = useState('')
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const [mengirim, setMengirim] = useState(false)

  useEffect(() => {
    ambil<Mesin[]>('/mesin')
      .then((data) => {
        setMesin(data)

        if (mesinAwal) {
          const m = data.find((x) => String(x.id) === mesinAwal)

          if (m) {
            setLine(m.lokasi)
            setMesinId(String(m.id))
            setInfo(`Mesin terisi dari QR: ${m.nama}. Kamu masih bisa menggantinya.`)
          } else {
            setInfo(`Mesin dengan kode ${mesinAwal} dari QR tidak ditemukan. Pilih mesin secara manual.`)
          }
        }
      })
      .catch((e: Error) => setError(e.message))
  }, [mesinAwal])

  const daftarLine = Array.from(new Set(mesin.map((m) => m.lokasi))).sort()
  const mesinDiLine = mesin.filter((m) => m.lokasi === line)

  function gantiLine(nilai: string) {
    setLine(nilai)
    setMesinId('')
  }

  async function kirimLaporan() {
    setSukses('')
    setError('')
    setInfo('')

    if (!line || !mesinId || !keluhan.trim()) {
      setError('Pilih line, mesin, dan isi keluhan dulu.')
      return
    }

    setMengirim(true)

    const endpoint =
      user.role === 'leader_divisi'
        ? '/tiket/alur-divisi/lapor'
        : '/tiket'

    try {
      const hasil = await kirim<{ id: number }>(endpoint, 'POST', {
        mesin_id: Number(mesinId),
        operator_id: user.id,
        keluhan: keluhan.trim(),
      })

      setSukses(`Laporan terkirim. Nomor tiket: #${hasil.id}`)
      setLine('')
      setMesinId('')
      setKeluhan('')
      setMesin(await ambil<Mesin[]>('/mesin'))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal mengirim laporan')
    } finally {
      setMengirim(false)
    }
  }

  return (
    <div className={`${KARTU} mx-auto max-w-2xl`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Lapor Kerusakan</h2>
          <p className="mt-1 text-sm text-slate-500">
            Pilih line dan mesin, lalu tulis keluhan yang terlihat.
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-600">
          Pelapor: {user.nama}
        </span>
      </div>

      {info && (
        <p className="mt-5 rounded-xl bg-blue-100 px-4 py-3 text-sm text-blue-800">
          {info}
        </p>
      )}

      <label className={LABEL}>
        Line
        <select
          className={INPUT}
          value={line}
          onChange={(e) => gantiLine(e.target.value)}
        >
          <option value="">-- pilih line --</option>
          {daftarLine.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </label>

      <label className={LABEL}>
        Mesin
        <select
          className={INPUT}
          value={mesinId}
          onChange={(e) => setMesinId(e.target.value)}
          disabled={!line}
        >
          <option value="">
            {line ? '-- pilih mesin --' : 'Pilih line dulu'}
          </option>
          {mesinDiLine.map((m) => (
            <option key={m.id} value={m.id}>
              {m.nama} - {m.status}
            </option>
          ))}
        </select>
      </label>

      <label className={LABEL}>
        Keluhan
        <textarea
          className={INPUT}
          rows={4}
          value={keluhan}
          onChange={(e) => setKeluhan(e.target.value)}
          placeholder="Contoh: suara kasar dan panas berlebih"
        />
      </label>

      <button
        onClick={kirimLaporan}
        disabled={mengirim}
        className="mt-6 rounded-xl bg-slate-900 px-5 py-2.5 text-sm font-semibold text-white hover:bg-slate-700 disabled:bg-slate-400"
      >
        {mengirim ? 'Mengirim...' : 'Kirim Laporan'}
      </button>

      {sukses && (
        <p className="mt-5 rounded-xl bg-green-100 px-4 py-3 text-sm text-green-800">
          {sukses}
        </p>
      )}

      {error && (
        <p className="mt-5 rounded-xl bg-red-100 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}
    </div>
  )
}

export default LaporKerusakan