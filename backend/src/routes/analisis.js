const express = require("express");
const db = require("../db");
const { verifyToken, requireRole } = require("../middleware/auth");
const { SUPERVISOR } = require("../middleware/roles");
const { tulisNarasi } = require("../ai");

const router = express.Router();

const HARI_MS = 24 * 60 * 60 * 1000;
const AMBANG_TREN = 0.1; // selisih di bawah 10% disebut stabil
const MIN_TIKET_TREN = 10; // kurang dari ini, tren dianggap "data kurang"
const CACHE_MS = 10 * 60 * 1000;

const CATATAN = "Analisis pada data simulasi. Hanya tiket jenis kerusakan yang dihitung.";

// Tren dihitung oleh kode (bukan AI) supaya label tidak berlebihan.
function tentukanTren(terbaru, sebelumnya) {
  if (terbaru + sebelumnya < MIN_TIKET_TREN) return "data kurang";
  if (sebelumnya === 0) return terbaru > 0 ? "naik" : "stabil";
  const selisih = (terbaru - sebelumnya) / sebelumnya;
  if (selisih > AMBANG_TREN) return "naik";
  if (selisih < -AMBANG_TREN) return "turun";
  return "stabil";
}

function bulatkan1(angka) {
  return Math.round(angka * 10) / 10;
}

async function hitungAnalisis() {
  const sekarang = Date.now();
  // Tren memakai bulan penuh (WIB): 12 bulan penuh terakhir vs 12 bulan penuh sebelumnya.
  // Bulan yang sedang berjalan tidak dihitung agar tidak bias.
  const SELISIH_WIB = 7 * 60 * 60 * 1000;
  const wib = new Date(sekarang + SELISIH_WIB);
  const awalBulanIni = Date.UTC(wib.getUTCFullYear(), wib.getUTCMonth(), 1) - SELISIH_WIB;
  const batas12 = Date.UTC(wib.getUTCFullYear() - 1, wib.getUTCMonth(), 1) - SELISIH_WIB;
  const batas24 = Date.UTC(wib.getUTCFullYear() - 2, wib.getUTCMonth(), 1) - SELISIH_WIB;

  const [daftarMesin] = await db.query(
    "SELECT id, nama, divisi, `line` AS line_mesin FROM mesin ORDER BY id"
  );
  const [tiket] = await db.query(
    "SELECT mesin_id, created_at FROM tiket_kerusakan WHERE jenis_tiket = 'kerusakan' ORDER BY mesin_id, created_at"
  );
  const [biaya] = await db.query(
    `SELECT t.mesin_id, SUM(tp.qty_dipakai * p.harga) AS biaya
     FROM tiket_kerusakan t
     JOIN tiket_part tp ON tp.tiket_id = t.id AND tp.status = 'dipakai'
     JOIN spare_parts p ON p.id = tp.part_id
     WHERE t.jenis_tiket = 'kerusakan'
     GROUP BY t.mesin_id`
  );

  const waktuPerMesin = new Map();
  for (const r of tiket) {
    if (!waktuPerMesin.has(r.mesin_id)) waktuPerMesin.set(r.mesin_id, []);
    waktuPerMesin.get(r.mesin_id).push(new Date(r.created_at).getTime());
  }
  const biayaPerMesin = new Map(biaya.map((b) => [b.mesin_id, Number(b.biaya)]));

  const hasil = daftarMesin.map((m) => {
    const waktu = waktuPerMesin.get(m.id) || [];
    const n = waktu.length;
    const pertama = n > 0 ? waktu[0] : null;
    const terakhir = n > 0 ? waktu[n - 1] : null;

    // MTBF = rata-rata selisih antar kerusakan berurutan (n kerusakan punya n-1 selisih)
    const mtbf = n >= 2 ? bulatkan1((terakhir - pertama) / (n - 1) / HARI_MS) : null;
    const hariSejak = n > 0 ? Math.floor((sekarang - terakhir) / HARI_MS) : null;

    const terbaru = waktu.filter((t) => t >= batas12 && t < awalBulanIni).length;
    const sebelumnya = waktu.filter((t) => t >= batas24 && t < batas12).length;

    return {
      mesin_id: m.id,
      nama: m.nama,
      divisi: m.divisi,
      line: m.line_mesin,
      jumlah_kerusakan: n,
      mtbf_hari: mtbf,
      hari_sejak_kerusakan_terakhir: hariSejak,
      biaya_part: biayaPerMesin.get(m.id) || 0,
      kerusakan_12_bulan_terakhir: terbaru,
      kerusakan_12_bulan_sebelumnya: sebelumnya,
      tren: tentukanTren(terbaru, sebelumnya),
    };
  });

  hasil.sort((a, b) => b.jumlah_kerusakan - a.jumlah_kerusakan || a.mesin_id - b.mesin_id);
  hasil.forEach((h, i) => {
    h.peringkat = i + 1;
  });
  return hasil;
}

// GET /analisis/mesin
// Ringkasan angka per mesin dari tiket jenis kerusakan. Hanya membaca data.
router.get("/mesin", verifyToken, requireRole(...SUPERVISOR), async (req, res) => {
  try {
    const hasil = await hitungAnalisis();
    return res.json({
      catatan: CATATAN,
      dihitung_pada: new Date().toISOString(),
      mesin: hasil,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// GET /analisis/narasi
// Satu kalimat per mesin. Angka dari SQL, kalimat dari AI, diperiksa backend.
// Kalau AI gagal atau kalimatnya tidak lolos pemeriksaan, dipakai kalimat template.
let cacheNarasi = null;

router.get("/narasi", verifyToken, requireRole(...SUPERVISOR), async (req, res) => {
  try {
    if (cacheNarasi && Date.now() - cacheNarasi.waktu < CACHE_MS) {
      return res.json({ ...cacheNarasi.isi, dari_cache: true });
    }

    const hasil = await hitungAnalisis();
    const kalimat = await tulisNarasi(hasil);
    const peta = new Map(kalimat.map((k) => [k.mesin_id, k]));

    const isi = {
      catatan: CATATAN + " Kalimat bersumber AI hanya saran bacaan dan sudah diperiksa terhadap angka.",
      dihitung_pada: new Date().toISOString(),
      narasi: hasil.map((h) => ({
        mesin_id: h.mesin_id,
        nama: h.nama,
        peringkat: h.peringkat,
        kalimat: peta.get(h.mesin_id).kalimat,
        sumber: peta.get(h.mesin_id).sumber,
      })),
    };

    // Hanya simpan di cache kalau AI benar-benar dipakai
    if (isi.narasi.some((n) => n.sumber === "ai")) {
      cacheNarasi = { waktu: Date.now(), isi };
    }
    return res.json({ ...isi, dari_cache: false });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

module.exports = router;