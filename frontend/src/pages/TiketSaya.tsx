import { useCallback, useEffect, useRef, useState } from 'react'
import { ambil, kirim } from '../api'
import PartPicker from '../components/PartPicker'
import type { SparePart, StatusTiket, Tiket, TiketDetail, User } from '../types'

interface Props {
  user: User
}

const KARTU = 'rounded-2xl border border-slate-200 bg-white p-6'
const KARTU_TTD = 'rounded-2xl border border-blue-200 bg-white p-6'

const WARNA: Record<StatusTiket, string> = {
  pending: 'bg-yellow-100 text-yellow-800',
  diproses: 'bg-blue-100 text-blue-800',
  diproses_maintenance: 'bg-blue-100 text-blue-800',
  menunggu_approval: 'bg-orange-100 text-orange-800',
  selesai: 'bg-green-100 text-green-800',
}

const LABEL: Record<StatusTiket, string> = {
  pending: 'pending',
  diproses: 'diproses',
  diproses_maintenance: 'Diproses Maintenance',
  menunggu_approval: 'menunggu_approval',
  selesai: 'selesai',
}

const INTERVAL_MS = 6000

function waktu(iso: string | null): string {
  if (!iso) return '-'
  return (
    new Date(iso).toLocaleString('id-ID', {
      timeZone: 'Asia/Jakarta',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }) + ' WIB'
  )
}

// Beep 3x lewat Web Audio API (tanpa file suara).
function bunyi(ctx: AudioContext | null) {
  if (!ctx) return
  for (let i = 0; i < 3; i++) {
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'square'
    osc.frequency.value = 880
    gain.gain.value = 0.15
    osc.connect(gain)
    gain.connect(ctx.destination)
    const mulai = ctx.currentTime + i * 0.6
    osc.start(mulai)
    osc.stop(mulai + 0.4)
  }
}

// Menentukan apakah tombol Lanjut boleh aktif.
// Syarat: semua permintaan part sudah disetujui dan stok semua part cukup.
function cekLanjut(
  t: TiketDetail,
  daftarPart: SparePart[]
): { bisa: boolean; pesan: string } {
  const antrean = t.parts.filter((p) => p.status !== 'dipakai')

  if (antrean.some((p) => p.status === 'menunggu_approval')) {
    return {
      bisa: false,
      pesan: 'Menunggu supervisor menyetujui permintaan part.',
    }
  }

  // Total kebutuhan per part (satu part bisa diminta lebih dari sekali)
  const butuh = new Map<number, { nama: string; jumlah: number }>()
  for (const p of antrean) {
    const lama = butuh.get(p.part_id)
    butuh.set(p.part_id, {
      nama: p.part,
      jumlah: (lama?.jumlah ?? 0) + p.qty_dipakai,
    })
  }

  const kurang: string[] = []
  for (const [partId, { nama, jumlah }] of butuh) {
    const stok = daftarPart.find((x) => x.id === partId)?.stok ?? 0
    if (stok < jumlah) {
      kurang.push(`${nama} (stok ${stok}, butuh ${jumlah})`)
    }
  }

  if (kurang.length > 0) {
    return {
      bisa: false,
      pesan: `Stok belum cukup: ${kurang.join(', ')}. Menunggu SPV menambah stok.`,
    }
  }

  return {
    bisa: true,
    pesan: 'Part disetujui dan stok sudah cukup. Silakan tekan Lanjut.',
  }
}

function TiketSaya({ user }: Props) {
  const [tiket, setTiket] = useState<TiketDetail[]>([])
  const [parts, setParts] = useState<SparePart[]>([])
  const [pilihPart, setPilihPart] = useState<Record<number, string>>({})
  const [qty, setQty] = useState<Record<number, string>>({})
  const [resetPart, setResetPart] = useState(0)
  const [info, setInfo] = useState('')
  const [error, setError] = useState('')
  const [sibuk, setSibuk] = useState(false)
  const [aktif, setAktif] = useState(false)
  const [bannerBaru, setBannerBaru] = useState('')

  const audioRef = useRef<AudioContext | null>(null)
  const dikenal = useRef<Set<number> | null>(null)

  const muat = useCallback(
    async (diam = false) => {
      try {
        const [daftar, sp] = await Promise.all([
          ambil<Tiket[]>('/tiket?status=aktif'),
          ambil<SparePart[]>('/spare-parts'),
        ])

        // Deteksi tiket pending yang baru muncul
        const pending = daftar.filter((t) => t.status === 'pending')
        if (dikenal.current === null) {
          dikenal.current = new Set(pending.map((t) => t.id))
        } else {
          const baru = pending.filter((t) => !dikenal.current!.has(t.id))
          if (baru.length > 0) {
            const teks = baru
              .map((t) => `#${t.id} ${t.mesin}: ${t.keluhan}`)
              .join(' | ')
            setBannerBaru(`Tiket baru: ${teks}`)
            bunyi(audioRef.current)
            if (
              typeof Notification !== 'undefined' &&
              Notification.permission === 'granted'
            ) {
              new Notification('Tiket baru', { body: teks })
            }
          }
          dikenal.current = new Set(pending.map((t) => t.id))
        }

        const relevan = daftar.filter(
          (t) => t.status === 'pending' || t.teknisi_id === user.id
        )
        const detail = await Promise.all(
          relevan.map((t) =>
            t.status === 'pending'
              ? Promise.resolve({ ...t, parts: [] } as TiketDetail)
              : ambil<TiketDetail>(`/tiket/${t.id}`)
          )
        )
        setTiket(detail)
        setParts(sp)
      } catch (e) {
        if (!diam) {
          setError(e instanceof Error ? e.message : 'Gagal memuat tiket')
        }
      }
    },
    [user.id]
  )

  useEffect(() => {
    void muat()
    const timer = setInterval(() => void muat(true), INTERVAL_MS)
    return () => clearInterval(timer)
  }, [muat])

  async function aktifkanNotifikasi() {
    const Ctx = window.AudioContext
    const ctx = new Ctx()
    await ctx.resume()
    audioRef.current = ctx
    bunyi(ctx) // beep uji sekaligus membuka izin audio
    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      await Notification.requestPermission()
    }
    setAktif(true)
  }

  async function jalankan(aksi: () => Promise<string>) {
    setError('')
    setInfo('')
    setSibuk(true)
    try {
      setInfo(await aksi())
      await muat()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Aksi gagal')
    } finally {
      setSibuk(false)
    }
  }

  function terima(t: TiketDetail) {
    void jalankan(async () => {
      await kirim(`/tiket/${t.id}/terima`, 'PATCH', { teknisi_id: user.id })
      setBannerBaru('')
      return `Tiket #${t.id} diterima.`
    })
  }

  function pakaiPart(t: TiketDetail) {
    const partId = Number(pilihPart[t.id])
    const jumlah = Number(qty[t.id])
    if (!partId || !Number.isInteger(jumlah) || jumlah < 1) {
      setInfo('')
      setError('Pilih part dan isi jumlah (angka bulat, minimal 1).')
      return
    }
    void jalankan(async () => {
      const hasil = await kirim<{
        status_part: string
        stok_sisa?: number
        stok_tersedia?: number
      }>(`/tiket/${t.id}/part`, 'POST', {
        teknisi_id: user.id,
        part_id: partId,
        qty: jumlah,
      })
      setPilihPart((s) => ({ ...s, [t.id]: '' }))
      setQty((s) => ({ ...s, [t.id]: '' }))
      setResetPart((v) => v + 1)
      return hasil.status_part === 'dipakai'
        ? `Part dipakai. Stok sisa: ${hasil.stok_sisa}.`
        : `Stok kurang (tersedia ${hasil.stok_tersedia}). Menunggu approval supervisor.`
    })
  }

  function lanjut(t: TiketDetail) {
    void jalankan(async () => {
      await kirim(`/tiket/${t.id}/lanjut`, 'PATCH', { teknisi_id: user.id })
      return `Tiket #${t.id} dilanjutkan.`
    })
  }

  function selesai(t: TiketDetail) {
    const dariTtd = t.status === 'diproses_maintenance'
    if (
      dariTtd &&
      !window.confirm(
        `Selesaikan maintenance tiket #${t.id} untuk mesin ${t.mesin}? Pastikan perbaikan sudah selesai.`
      )
    ) {
      return
    }
    void jalankan(async () => {
      await kirim(`/tiket/${t.id}/selesai`, 'PATCH', { teknisi_id: user.id })
      return dariTtd
        ? `Maintenance tiket #${t.id} berhasil diselesaikan.`
        : `Tiket #${t.id} selesai.`
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold text-slate-900">Tiket Saya</h2>
          <p className="mt-0.5 text-sm text-slate-500">
            Teknisi: {user.nama} · diperbarui otomatis tiap 6 detik
          </p>
        </div>
        {aktif ? null : (
          <button
            onClick={() => void aktifkanNotifikasi()}
            className="rounded-xl bg-yellow-500 px-4 py-2 text-sm font-semibold text-white hover:bg-yellow-600"
          >
            Aktifkan Notifikasi
          </button>
        )}
      </div>

      {bannerBaru && (
        <div className="flex items-start justify-between gap-3 rounded-xl bg-yellow-100 px-4 py-3 text-yellow-900">
          <p className="text-sm font-semibold">{bannerBaru}</p>
          <button
            onClick={() => setBannerBaru('')}
            className="text-sm font-semibold underline"
          >
            Tutup
          </button>
        </div>
      )}

      {info && (
        <p className="rounded-xl bg-green-100 px-4 py-3 text-sm text-green-800">
          {info}
        </p>
      )}
      {error && (
        <p className="rounded-xl bg-red-100 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      {tiket.length === 0 && !error && (
        <p className={`${KARTU} text-sm text-slate-600`}>
          Tidak ada tiket untuk Anda saat ini.
        </p>
      )}

      {tiket.map((t) => {
        const milik = t.teknisi_id === user.id
        const dikerjakan =
          t.status === 'diproses' || t.status === 'diproses_maintenance'
        const dariTtd = t.status === 'diproses_maintenance' || !!t.ditugaskan_ke
        const lanjutInfo =
          t.status === 'menunggu_approval' ? cekLanjut(t, parts) : null
        return (
          <div key={t.id} className={dariTtd ? KARTU_TTD : KARTU}>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                {dariTtd && (
                  <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
                    Maintenance dari TTD Surat
                  </p>
                )}
                <h3 className="font-semibold text-slate-900">
                  #{t.id} - {t.mesin}
                  {t.jenis_tiket === 'pm' && (
                    <span className="ml-2 rounded-full bg-indigo-100 px-2 py-0.5 text-xs font-semibold text-indigo-800">
                      PM
                    </span>
                  )}
                </h3>
                {dariTtd && t.divisi && (
                  <p className="text-sm text-slate-500">
                    Divisi {t.divisi} · {t.lokasi}
                  </p>
                )}
              </div>
              <span
                className={
                  'rounded-full px-3 py-1 text-xs font-semibold ' +
                  (WARNA[t.status] ?? 'bg-slate-100 text-slate-700')
                }
              >
                {LABEL[t.status] ?? t.status}
              </span>
            </div>

            {dariTtd ? (
              <div className="mt-3 space-y-2 text-sm text-slate-700">
                <p>
                  <span className="font-semibold">Keluhan awal:</span>{' '}
                  {t.keluhan}
                </p>
                {t.laporan_leader && (
                  <p>
                    <span className="font-semibold">Laporan Leader:</span>{' '}
                    {t.laporan_leader}
                  </p>
                )}
                {t.laporan_installer && (
                  <p>
                    <span className="font-semibold">Laporan Installer:</span>{' '}
                    {t.laporan_installer}
                  </p>
                )}
                {t.laporan_permasalahan && (
                  <p>
                    <span className="font-semibold">Laporan Permasalahan:</span>{' '}
                    {t.laporan_permasalahan}
                  </p>
                )}
                <p className="text-xs text-slate-500">
                  Ditugaskan untuk maintenance pada {waktu(t.diproses_at)}
                </p>
              </div>
            ) : (
              <>
                <p className="mt-2 text-sm text-slate-700">{t.keluhan}</p>
                <p className="mt-1 text-sm text-slate-500">
                  {t.jenis_tiket === 'pm' ? 'Dijadwalkan oleh' : 'Dilapor'}{' '}
                  {t.operator} pada {waktu(t.created_at)}
                </p>
                <p className="text-sm text-slate-500">
                  Teknisi: {t.teknisi ?? '-'} | Mulai diproses:{' '}
                  {waktu(t.diproses_at)}
                </p>
              </>
            )}

            {t.parts.length > 0 && (
              <ul className="mt-3 list-disc pl-5 text-sm text-slate-700">
                {t.parts.map((p) => (
                  <li key={p.id}>
                    {p.part} x {p.qty_dipakai} ({p.status})
                  </li>
                ))}
              </ul>
            )}

            <div className="mt-4 flex flex-wrap items-start gap-3">
              {t.status === 'pending' && (
                <button
                  onClick={() => terima(t)}
                  disabled={sibuk}
                  className="rounded-xl bg-slate-900 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-700 disabled:bg-slate-400"
                >
                  Terima Tiket
                </button>
              )}

              {dikerjakan && milik && (
                <>
                  <PartPicker
                    key={`part-${t.id}-${resetPart}`}
                    parts={parts}
                    onChange={(id) =>
                      setPilihPart((s) => ({
                        ...s,
                        [t.id]: id ? String(id) : '',
                      }))
                    }
                    wrapperClassName="w-96 max-w-full"
                  />
                  <input
                    type="number"
                    min={1}
                    placeholder="Jumlah"
                    className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-200"
                    value={qty[t.id] ?? ''}
                    onChange={(e) =>
                      setQty((s) => ({ ...s, [t.id]: e.target.value }))
                    }
                  />
                  <button
                    onClick={() => pakaiPart(t)}
                    disabled={sibuk}
                    className="rounded-xl bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 disabled:bg-slate-400"
                  >
                    Pakai Part
                  </button>
                  <button
                    onClick={() => selesai(t)}
                    disabled={sibuk}
                    className="rounded-xl bg-green-600 px-4 py-2 text-sm font-semibold text-white hover:bg-green-700 disabled:bg-slate-400"
                  >
                    {dariTtd ? 'Selesaikan Maintenance' : 'Selesai'}
                  </button>
                </>
              )}

              {t.status === 'menunggu_approval' && milik && lanjutInfo && (
                <>
                  <button
                    onClick={() => lanjut(t)}
                    disabled={sibuk || !lanjutInfo.bisa}
                    className="rounded-xl bg-orange-600 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:bg-slate-400"
                  >
                    Lanjut
                  </button>
                  <p
                    className={
                      'text-sm ' +
                      (lanjutInfo.bisa ? 'text-green-700' : 'text-slate-500')
                    }
                  >
                    {lanjutInfo.pesan}
                  </p>
                </>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export default TiketSaya