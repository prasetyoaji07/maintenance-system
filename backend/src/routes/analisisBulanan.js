const express = require("express");
const db = require("../db");
const { verifyToken, requireRole } = require("../middleware/auth");
const { SUPERVISOR } = require("../middleware/roles");

const router = express.Router();

const SELISIH_WIB = 7 * 60 * 60 * 1000;
const JUMLAH_BULAN = 24;

function formatUtc(date) {
  return date.toISOString().slice(0, 19).replace("T", " ");
}

// Date yang sudah digeser ke WIB -> "YYYY-MM"
function kunciBulan(dateWib) {
  return dateWib.getUTCFullYear() + "-" + String(dateWib.getUTCMonth() + 1).padStart(2, "0");
}

// GET /analisis/bulanan
// Jumlah tiket kerusakan per bulan (WIB) untuk 24 bulan penuh terakhir.
// Bulan yang sedang berjalan tidak dihitung. Hanya membaca data.
router.get("/bulanan", verifyToken, requireRole(...SUPERVISOR), async (req, res) => {
  try {
    const wib = new Date(Date.now() + SELISIH_WIB);
    const tahun = wib.getUTCFullYear();
    const bulan0 = wib.getUTCMonth();

    const awalBulanIni = Date.UTC(tahun, bulan0, 1) - SELISIH_WIB;
    const awalRentang = Date.UTC(tahun, bulan0 - JUMLAH_BULAN, 1) - SELISIH_WIB;

    const daftarBulan = [];
    for (let k = JUMLAH_BULAN; k >= 1; k--) {
      daftarBulan.push(kunciBulan(new Date(Date.UTC(tahun, bulan0 - k, 1))));
    }
    const indeks = new Map(daftarBulan.map((b, i) => [b, i]));

    const [daftarMesin] = await db.query("SELECT id, nama FROM mesin ORDER BY id");
    const [tiket] = await db.query(
      "SELECT mesin_id, created_at FROM tiket_kerusakan WHERE jenis_tiket = 'kerusakan' AND created_at >= ? AND created_at < ?",
      [formatUtc(new Date(awalRentang)), formatUtc(new Date(awalBulanIni))]
    );

    const hitung = new Map(daftarMesin.map((m) => [m.id, new Array(JUMLAH_BULAN).fill(0)]));
    for (const t of tiket) {
      const baris = hitung.get(t.mesin_id);
      if (!baris) continue;
      const i = indeks.get(kunciBulan(new Date(new Date(t.created_at).getTime() + SELISIH_WIB)));
      if (i !== undefined) baris[i] += 1;
    }

    const mesin = daftarMesin.map((m) => ({
      mesin_id: m.id,
      nama: m.nama,
      jumlah: hitung.get(m.id),
    }));
    const total = daftarBulan.map((_, i) => mesin.reduce((a, m) => a + m.jumlah[i], 0));

    return res.json({
      catatan: "Analisis pada data simulasi. Hanya tiket jenis kerusakan yang dihitung.",
      bulan: daftarBulan,
      mesin,
      total,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

module.exports = router;