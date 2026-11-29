const express = require("express");
const db = require("../db");
const { verifyToken, requireRole } = require("../middleware/auth");
const { SUPERVISOR } = require("../middleware/roles");
const { tulisNarasi, tulisInsight } = require("../ai");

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

function juta(rupiah) {
  return Math.round(rupiah / 1e5) / 10;
}

function median(angka) {
  if (angka.length === 0) return null;
  const s = [...angka].sort((a, b) => a - b);
  const t = Math.floor(s.length / 2);
  return s.length % 2 === 1 ? s[t] : bulatkan1((s[t - 1] + s[t]) / 2);
}

// Angka turunan per mesin. Semua dihitung kode dan ditambahkan ke objek hasil.
// Mengembalikan median MTBF seluruh mesin (null kalau tidak ada MTBF sama sekali).
function tambahTurunan(hasil) {
  const med = median(hasil.filter((h) => h.mtbf_hari !== null).map((h) => h.mtbf_hari));
  for (const h of hasil) {
    const adaMtbf = med !== null && h.mtbf_hari !== null;
    h.median_mtbf_hari = med;
    h.mtbf_di_bawah_median = adaMtbf ? h.mtbf_hari < med : null;
    h.selisih_mtbf_dari_median_hari = adaMtbf ? bulatkan1(Math.abs(med - h.mtbf_hari)) : null;
    h.biaya_per_kerusakan_juta =
      h.jumlah_kerusakan > 0 && h.biaya_part > 0
        ? Math.round(h.biaya_part / h.jumlah_kerusakan / 1e4) / 100
        : null;
    const berubah = h.tren === "naik" || h.tren === "turun";
    h.persen_perubahan_12_bulan =
      berubah && h.kerusakan_12_bulan_sebelumnya > 0
        ? Math.round(
            (Math.abs(h.kerusakan_12_bulan_terakhir - h.kerusakan_12_bulan_sebelumnya) /
              h.kerusakan_12_bulan_sebelumnya) *
              100
          )
        : null;
  }
  return med;
}

// Fakta agregat untuk kotak Insight. Semua angka dihitung di sini (kode), bukan oleh AI.
function hitungFakta(hasil) {
  const med = tambahTurunan(hasil);
  const hitungTren = (label) => hasil.filter((h) => h.tren === label).length;
  const totalBiaya = hasil.reduce((s, h) => s + h.biaya_part, 0);
  const totalKerusakan = hasil.reduce((s, h) => s + h.jumlah_kerusakan, 0);

  const tigaTeratas = hasil
    .filter((h) => h.biaya_part > 0)
    .sort((a, b) => b.biaya_part - a.biaya_part || a.mesin_id - b.mesin_id)
    .slice(0, 3);
  const biayaTiga = tigaTeratas.reduce((s, h) => s + h.biaya_part, 0);
  const persen = totalBiaya > 0 ? Math.round((biayaTiga / totalBiaya) * 100) : 0;

  // hasil sudah terurut menurut jumlah kerusakan. Kalau dua teratas seri, tidak ada "terbanyak" tunggal.
  const pertama = hasil[0];
  const kedua = hasil[1];
  const seri = Boolean(pertama && kedua && pertama.jumlah_kerusakan === kedua.jumlah_kerusakan);

  // Mesin bertren naik
  const naik = hasil.filter((h) => h.tren === "naik");
  const biayaNaik = naik.reduce((s, h) => s + h.biaya_part, 0);
  const naikMtbfRendah = naik
    .filter((h) => h.mtbf_di_bawah_median === true)
    .sort((a, b) => a.mtbf_hari - b.mtbf_hari || a.mesin_id - b.mesin_id)
    .map((h) => ({ nama: h.nama, mtbf_hari: h.mtbf_hari }));

  // Biaya part per kerusakan
  const kandidat = hasil.filter((h) => h.biaya_per_kerusakan_juta !== null);
  let biayaPerKerusakan = null;
  if (kandidat.length >= 2 && totalKerusakan > 0) {
    const urut = [...kandidat].sort(
      (a, b) => b.biaya_per_kerusakan_juta - a.biaya_per_kerusakan_juta || a.mesin_id - b.mesin_id
    );
    const tertinggi = urut[0];
    const terendah = urut[urut.length - 1];
    biayaPerKerusakan = {
      tertinggi: { nama: tertinggi.nama, juta: tertinggi.biaya_per_kerusakan_juta },
      terendah: { nama: terendah.nama, juta: terendah.biaya_per_kerusakan_juta },
      rata_rata_juta: Math.round(totalBiaya / totalKerusakan / 1e4) / 100,
    };
  }

  return {
    jumlah_mesin: hasil.length,
    tren_naik: hitungTren("naik"),
    tren_turun: hitungTren("turun"),
    tren_stabil: hitungTren("stabil"),
    tren_data_kurang: hitungTren("data kurang"),
    total_biaya_juta: juta(totalBiaya),
    tiga_teratas_biaya: tigaTeratas.map((h) => h.nama),
    biaya_tiga_teratas_juta: juta(biayaTiga),
    persen_tiga_teratas: persen,
    mesin_terbanyak:
      pertama && pertama.jumlah_kerusakan > 0 && !seri
        ? { nama: pertama.nama, jumlah: pertama.jumlah_kerusakan }
        : null,
    // Turunan baru
    persen_mesin_tren_naik: hasil.length > 0 ? bulatkan1((naik.length / hasil.length) * 100) : 0,
    nama_tren_naik: naik.map((h) => h.nama),
    biaya_tren_naik_juta: juta(biayaNaik),
    persen_biaya_tren_naik: totalBiaya > 0 ? Math.round((biayaNaik / totalBiaya) * 100) : 0,
    median_mtbf_hari: med,
    mesin_naik_mtbf_rendah: naikMtbfRendah,
    biaya_per_kerusakan: biayaPerKerusakan,
    semua_nama: hasil.map((h) => h.nama),
  };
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
    tambahTurunan(hasil);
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

// GET /analisis/insight
// Ringkasan agregat (tren, porsi biaya part, median MTBF, biaya per kerusakan). Deskriptif, bukan prediksi.
// Angka dihitung kode (hitungFakta). AI hanya merangkai kalimat, lalu diperiksa; gagal = template.
let cacheInsight = null;

router.get("/insight", verifyToken, requireRole(...SUPERVISOR), async (req, res) => {
  try {
    if (cacheInsight && Date.now() - cacheInsight.waktu < CACHE_MS) {
      return res.json({ ...cacheInsight.isi, dari_cache: true });
    }

    const hasil = await hitungAnalisis();
    const fakta = hitungFakta(hasil);
    const insight = await tulisInsight(fakta);

    const isi = {
      catatan: CATATAN + " Angka dihitung dari data tiket. Kalimat bersumber AI sudah diperiksa terhadap angka.",
      dihitung_pada: new Date().toISOString(),
      fakta,
      insight,
    };

    if (insight.some((i) => i.sumber === "ai")) {
      cacheInsight = { waktu: Date.now(), isi };
    }
    return res.json({ ...isi, dari_cache: false });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

// GET /analisis/narasi/:mesinId
// Satu kalimat untuk satu mesin (mengikuti dropdown grafik). Angka dari SQL, kalimat dari AI, diperiksa backend.
// Seluruh daftar mesin tetap dihitung dulu supaya peringkat benar, lalu diambil satu mesin.
// Kalau AI gagal atau kalimatnya tidak lolos pemeriksaan, dipakai kalimat template.
const cacheNarasiMesin = new Map();

router.get("/narasi/:mesinId", verifyToken, requireRole(...SUPERVISOR), async (req, res) => {
  try {
    const teksId = String(req.params.mesinId);
    if (!/^\d+$/.test(teksId)) {
      return res.status(400).json({ error: "ID mesin tidak valid" });
    }
    const mesinId = Number(teksId);

    const tersimpan = cacheNarasiMesin.get(mesinId);
    if (tersimpan && Date.now() - tersimpan.waktu < CACHE_MS) {
      return res.json({ ...tersimpan.isi, dari_cache: true });
    }

    const hasil = await hitungAnalisis();
    tambahTurunan(hasil);
    const mesin = hasil.find((h) => h.mesin_id === mesinId);
    if (!mesin) {
      return res.status(404).json({ error: "Mesin tidak ditemukan" });
    }

    const [k] = await tulisNarasi([mesin]);

    const isi = {
      catatan: CATATAN + " Kalimat bersumber AI hanya saran bacaan dan sudah diperiksa terhadap angka.",
      dihitung_pada: new Date().toISOString(),
      narasi: {
        mesin_id: mesin.mesin_id,
        nama: mesin.nama,
        peringkat: mesin.peringkat,
        kalimat: k.kalimat,
        sumber: k.sumber,
      },
    };

    // Hanya simpan di cache kalau AI benar-benar dipakai
    if (k.sumber === "ai") {
      cacheNarasiMesin.set(mesinId, { waktu: Date.now(), isi });
    }
    return res.json({ ...isi, dari_cache: false });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Terjadi kesalahan server" });
  }
});

module.exports = router;