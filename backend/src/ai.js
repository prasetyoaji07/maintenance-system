require("dotenv").config();

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const BATAS_WAKTU_MS = 30000;
const PERCOBAAN = 2;
const ANGKA_UMUM = [12]; // "12 bulan terakhir" boleh muncul di kalimat

function koma(angka) {
  return String(angka).replace(".", ",");
}

// Kalimat cadangan tanpa AI. Selalu benar karena hanya menyalin angka.
function kalimatTemplate(m) {
  const mtbf = m.mtbf_hari === null ? "MTBF belum dapat dihitung" : `MTBF ${koma(m.mtbf_hari)} hari`;
  return `${m.nama}: ${m.jumlah_kerusakan} kerusakan, ${mtbf}, tren ${m.tren}.`;
}

// Data yang dikirim ke AI. Hanya angka ringkasan, tanpa data pribadi.
function ringkas(m) {
  return {
    mesin_id: m.mesin_id,
    nama: m.nama,
    peringkat: m.peringkat,
    jumlah_kerusakan: m.jumlah_kerusakan,
    mtbf_hari: m.mtbf_hari,
    hari_sejak_kerusakan_terakhir: m.hari_sejak_kerusakan_terakhir,
    biaya_juta_rupiah: Math.round(m.biaya_part / 1e5) / 10,
    kerusakan_12_bulan_terakhir: m.kerusakan_12_bulan_terakhir,
    kerusakan_12_bulan_sebelumnya: m.kerusakan_12_bulan_sebelumnya,
    tren: m.tren,
  };
}

// Sorotan dipilih oleh kode, bukan AI. Isinya hanya angka yang sudah ada di data mesin.
function sorotan(m) {
  const s = [];
  if (m.peringkat === 1) s.push("peringkat 1, kerusakan terbanyak dari semua mesin");
  else if (m.peringkat <= 3) s.push(`masuk tiga besar, peringkat ${m.peringkat}`);

  if (m.tren === "naik") {
    s.push(`tren naik, dari ${m.kerusakan_12_bulan_sebelumnya} kerusakan menjadi ${m.kerusakan_12_bulan_terakhir} kerusakan`);
  } else if (m.tren === "turun") {
    s.push(`tren turun, dari ${m.kerusakan_12_bulan_sebelumnya} kerusakan menjadi ${m.kerusakan_12_bulan_terakhir} kerusakan`);
  } else if (m.tren === "stabil") {
    s.push("tren stabil");
  } else {
    s.push("data belum cukup untuk menilai tren");
  }

  const h = m.hari_sejak_kerusakan_terakhir;
  if (typeof h === "number") {
    if (h >= 30) s.push(`sudah ${h} hari tanpa kerusakan baru`);
    else if (h <= 1) s.push(`kerusakan terakhir baru ${h} hari lalu`);
  }

  if (m.mtbf_hari !== null && m.mtbf_hari !== undefined) {
    s.push(`MTBF ${koma(m.mtbf_hari)} hari`);
  }
  return s;
}

function angkaDalam(teks) {
  return (teks.match(/\d+(?:[.,]\d+)?/g) || []).map((s) => Number(s.replace(",", ".")));
}

// Pemeriksaan: nama mesin harus disebut, dan semua angka harus berasal dari data mesin itu.
function kalimatValid(m, kalimat) {
  if (typeof kalimat !== "string") return false;
  const teks = kalimat.trim();
  if (teks.length < 10 || teks.length > 400) return false;
  if (!teks.includes(m.nama)) return false;
  // Hapus nama mesin dulu, supaya angka di dalam nama (A1, C3, dst.) tidak dihitung sebagai angka data.
  const tanpaNama = teks.split(m.nama).join(" ");
  // Kata terlarang (sebab-akibat, prediksi, saran, penilaian) ditolak oleh kode, bukan hanya oleh prompt.
  if (KATA_DILARANG.test(tanpaNama)) return false;
  const r = ringkas(m);
  const boleh = [
    r.peringkat,
    r.jumlah_kerusakan,
    r.mtbf_hari,
    r.hari_sejak_kerusakan_terakhir,
    r.biaya_juta_rupiah,
    r.kerusakan_12_bulan_terakhir,
    r.kerusakan_12_bulan_sebelumnya,
    ...ANGKA_UMUM,
  ].filter((x) => typeof x === "number");
  return angkaDalam(tanpaNama).every((a) => boleh.some((b) => Math.abs(a - b) < 1e-9));
}

// suhu = tingkat variasi kalimat. Bawaan 0.7 (sama seperti sebelumnya).
async function panggilGemini(prompt, suhu = 0.7) {
  for (let i = 0; i < PERCOBAAN; i++) {
    try {
      const r = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "x-goog-api-key": process.env.GEMINI_API_KEY,
          },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: {
              temperature: suhu,
              maxOutputTokens: 4000,
              responseMimeType: "application/json",
            },
          }),
          signal: AbortSignal.timeout(BATAS_WAKTU_MS),
        }
      );
      if (!r.ok) {
        console.error("[AI] Status", r.status);
        continue;
      }
      const d = await r.json();
      const parts = d.candidates?.[0]?.content?.parts || [];
      return parts.map((p) => p.text || "").join("");
    } catch (e) {
      console.error("[AI] Gagal:", e.message);
    }
  }
  return null;
}

// Mengembalikan [{ mesin_id, kalimat, sumber: "ai" | "template" }]. Tidak pernah melempar error.
async function tulisNarasi(daftar) {
  const cadangan = daftar.map((m) => ({
    mesin_id: m.mesin_id,
    kalimat: kalimatTemplate(m),
    sumber: "template",
  }));
  if (!process.env.GEMINI_API_KEY) return cadangan;

  const prompt =
    "Kamu menulis ringkasan analisis kerusakan mesin untuk supervisor maintenance. " +
    "Untuk setiap mesin pada data di bawah, tulis TEPAT SATU kalimat bahasa Indonesia (maksimal 35 kata) " +
    "yang menonjolkan isi 'sorotan' mesin itu. Tidak wajib memuat semua angka; pilih yang paling menarik.\n" +
    "Aturan ketat:\n" +
    "- Hanya pakai angka yang ada pada data mesin itu. Dilarang menghitung, membulatkan ulang, menjumlahkan, mengurangi, atau membandingkan angka sendiri.\n" +
    "- Sebut nama mesin persis seperti pada data. Jangan menambahkan kata 'Mesin' di depan nama.\n" +
    "- Variasikan kalimat antar mesin: jangan semua dimulai dengan nama mesin atau kata 'peringkat'. " +
    "Boleh dibuka dari tren, dari jeda sejak kerusakan terakhir, atau dari biaya. Jangan memakai pola kalimat yang sama untuk dua mesin berurutan.\n" +
    "- Jangan menebak penyebab kerusakan, jangan menyarankan part atau tindakan.\n" +
    "- Untuk tren, pakai label apa adanya: naik, turun, stabil. Jika tren 'data kurang', tulis bahwa data belum cukup untuk menilai tren.\n" +
    "- Biaya part, jika disebut, ditulis dalam juta rupiah memakai nilai biaya_juta_rupiah, misalnya 'Rp 114,9 juta'.\n" +
    "- Jika mtbf_hari bernilai null, jangan menyebut MTBF.\n" +
    'Keluaran: JSON array murni, tiap elemen {"mesin_id": angka, "kalimat": "..."}. Tanpa teks lain.\n' +
    "Data:\n" +
    JSON.stringify(daftar.map((m) => ({ ...ringkas(m), sorotan: sorotan(m) })));

  const teks = await panggilGemini(prompt);
  if (!teks) return cadangan;

  let arr;
  try {
    arr = JSON.parse(teks.replace(/```json|```/g, "").trim());
  } catch (e) {
    console.error("[AI] Keluaran bukan JSON yang valid");
    return cadangan;
  }
  if (!Array.isArray(arr)) return cadangan;

  const peta = new Map(arr.map((x) => [x && x.mesin_id, x && x.kalimat]));
  return daftar.map((m, i) => {
    const k = peta.get(m.mesin_id);
    if (kalimatValid(m, k)) return { mesin_id: m.mesin_id, kalimat: k.trim(), sumber: "ai" };
    console.error(`[AI] Kalimat untuk mesin ${m.mesin_id} ditolak pemeriksaan, pakai template`);
    return cadangan[i];
  });
}

// ---------------------------------------------------------------
// INSIGHT AGREGAT
// Semua angka dihitung oleh kode (analisis.js). AI hanya menulis ulang kalimat
// dari "bahan" yang sudah berisi angka, lalu hasilnya diperiksa per kalimat.
// Ini analisis deskriptif (apa yang terjadi), bukan prediksi.
//
// Bentuk fakta (f) yang diharapkan dari analisis.js:
// {
//   jumlah_mesin, tren_naik, tren_turun, tren_stabil, tren_data_kurang,
//   total_biaya_juta, tiga_teratas_biaya: [nama...], biaya_tiga_teratas_juta, persen_tiga_teratas,
//   mesin_terbanyak: { nama, jumlah } atau null,
//   semua_nama: [nama semua mesin]
// }
// ---------------------------------------------------------------

// Kata yang tidak boleh muncul: prediksi, sebab-akibat, saran tindakan, dan penilaian.
const KATA_DILARANG =
  /prediktif|prediksi|memprediksi|diprediksi|ramalan|meramal|penyebab|menyebabkan|disebabkan|dikarenakan|karena|akibat|gejala|sehingga|dampak|indikasi|degradasi|memburuk|membaik|parah|mengkhawatirkan|waspada|bermasalah|kritis|sebaiknya|disarankan|rekomendasi|segera|\bperlu\b|\bharus\b|\bakan\b|ke depan|mendatang|diperkirakan|perkiraan|proyeksi|diproyeksikan|berpotensi|potensi|cenderung|paling aman|terbaik|terburuk|berbahaya/i;

function daftarNama(nama) {
  if (nama.length <= 1) return nama.join("");
  return nama.slice(0, -1).join(", ") + " dan " + nama[nama.length - 1];
}

// Tiap slot = satu kalimat Insight: bahan (template yang benar), angka yang boleh, kata yang wajib ada.
function slotInsight(f) {
  const slot = [];
  const p = (x) => String(x).replace(".", ",");

  slot.push({
    kunci: "tren",
    template:
      `Dari ${f.jumlah_mesin} mesin, ${f.tren_naik} bertren naik, ${f.tren_turun} turun, ${f.tren_stabil} stabil, ` +
      `dan ${f.tren_data_kurang} belum cukup data untuk menilai tren ` +
      `(12 bulan penuh terakhir dibanding 12 bulan penuh sebelumnya).`,
    boleh: [f.jumlah_mesin, f.tren_naik, f.tren_turun, f.tren_stabil, f.tren_data_kurang, 12],
    wajib: ["tren"],
  });

  if (
    f.tren_naik > 0 &&
    typeof f.persen_mesin_tren_naik === "number" &&
    typeof f.biaya_tren_naik_juta === "number" &&
    typeof f.persen_biaya_tren_naik === "number" &&
    f.total_biaya_juta > 0
  ) {
    slot.push({
      kunci: "konsentrasi",
      template:
        `${f.tren_naik} mesin bertren naik (${p(f.persen_mesin_tren_naik)}% dari ${f.jumlah_mesin} mesin) menyerap ` +
        `Rp ${koma(f.biaya_tren_naik_juta)} juta, sekitar ${p(f.persen_biaya_tren_naik)}% dari total biaya part ` +
        `Rp ${koma(f.total_biaya_juta)} juta.`,
      boleh: [
        f.tren_naik,
        f.persen_mesin_tren_naik,
        f.jumlah_mesin,
        f.biaya_tren_naik_juta,
        f.persen_biaya_tren_naik,
        f.total_biaya_juta,
      ],
      wajib: ["biaya part"],
    });
  }

  if (
    Array.isArray(f.mesin_naik_mtbf_rendah) &&
    f.mesin_naik_mtbf_rendah.length > 0 &&
    typeof f.median_mtbf_hari === "number"
  ) {
    const k = f.mesin_naik_mtbf_rendah;
    const daftar = k.map((m) => `${m.nama} (${p(m.mtbf_hari)} hari)`).join(", ");
    slot.push({
      kunci: "kritis",
      template:
        `${k.length} mesin memenuhi dua kriteria sekaligus, yaitu tren naik dan MTBF di bawah median ` +
        `${p(f.median_mtbf_hari)} hari: ${daftar}.`,
      boleh: [k.length, f.median_mtbf_hari, ...k.map((m) => m.mtbf_hari)],
      wajib: ["median", ...k.map((m) => m.nama)],
    });
  }

  const bpk = f.biaya_per_kerusakan;
  if (bpk && bpk.tertinggi && bpk.terendah && typeof bpk.rata_rata_juta === "number") {
    slot.push({
      kunci: "perkerusakan",
      template:
        `Biaya part per kerusakan paling tinggi pada ${bpk.tertinggi.nama} sebesar Rp ${koma(bpk.tertinggi.juta)} juta ` +
        `dan paling rendah pada ${bpk.terendah.nama} sebesar Rp ${koma(bpk.terendah.juta)} juta, ` +
        `dengan rata-rata Rp ${koma(bpk.rata_rata_juta)} juta.`,
      boleh: [bpk.tertinggi.juta, bpk.terendah.juta, bpk.rata_rata_juta],
      wajib: ["per kerusakan", bpk.tertinggi.nama, bpk.terendah.nama],
    });
  }

  if (f.total_biaya_juta > 0 && Array.isArray(f.tiga_teratas_biaya) && f.tiga_teratas_biaya.length > 0) {
    const n = f.tiga_teratas_biaya.length;
    slot.push({
      kunci: "biaya",
      template:
        `${n} mesin dengan biaya part terbesar (${daftarNama(f.tiga_teratas_biaya)}) menyerap ` +
        `Rp ${koma(f.biaya_tiga_teratas_juta)} juta, sekitar ${f.persen_tiga_teratas}% dari total biaya part ` +
        `Rp ${koma(f.total_biaya_juta)} juta.`,
      boleh: [n, f.biaya_tiga_teratas_juta, f.persen_tiga_teratas, f.total_biaya_juta],
      wajib: ["biaya part", ...f.tiga_teratas_biaya],
    });
  }

  if (f.mesin_terbanyak && f.mesin_terbanyak.jumlah > 0) {
    slot.push({
      kunci: "terbanyak",
      template: `${f.mesin_terbanyak.nama} mencatat kerusakan terbanyak, yaitu ${f.mesin_terbanyak.jumlah} kali.`,
      boleh: [f.mesin_terbanyak.jumlah],
      wajib: [f.mesin_terbanyak.nama],
    });
  }

  return slot;
}

function insightValid(f, slot, kalimat) {
  if (typeof kalimat !== "string") return false;
  const teks = kalimat.trim();
  if (teks.length < 20 || teks.length > 450) return false;
  if (KATA_DILARANG.test(teks)) return false;

  const rendah = teks.toLowerCase();
  if (!slot.wajib.every((w) => rendah.includes(String(w).toLowerCase()))) return false;

  // Hapus semua nama mesin dulu (nama seperti A2 atau D1 memuat angka). Nama terpanjang dulu.
  let tanpaNama = teks;
  const semua = [...(f.semua_nama || [])].sort((a, b) => b.length - a.length);
  for (const nama of semua) tanpaNama = tanpaNama.split(nama).join(" ");

  return angkaDalam(tanpaNama).every((a) => slot.boleh.some((b) => Math.abs(a - b) < 1e-9));
}

// Mengembalikan [{ kunci, kalimat, sumber: "ai" | "template" }]. Tidak pernah melempar error.
async function tulisInsight(f) {
  const slot = slotInsight(f);
  const cadangan = slot.map((s) => ({ kunci: s.kunci, kalimat: s.template, sumber: "template" }));
  if (slot.length === 0 || !process.env.GEMINI_API_KEY) return cadangan;

  const prompt =
    "Kamu menulis ringkasan agregat analisis kerusakan mesin untuk supervisor maintenance. " +
    "Di bawah ada daftar 'bahan'. Untuk SETIAP bahan, tulis TEPAT SATU kalimat bahasa Indonesia " +
    "(maksimal 40 kata) yang menyampaikan isi bahan itu dengan susunan yang lebih luwes.\n" +
    "Aturan ketat:\n" +
    "- Pertahankan semua angka dan nama mesin persis seperti pada bahan. Dilarang menambah angka baru, menghitung, membulatkan ulang, atau membandingkan angka sendiri.\n" +
    "- Biaya selalu disebut 'biaya part', bukan 'biaya operasional' atau istilah lain.\n" +
    "- Jangan menebak penyebab, jangan menyarankan tindakan, jangan menilai (misalnya 'paling aman' atau 'berbahaya'), dan jangan menyebut prediksi atau ramalan.\n" +
    "- Jangan menambah informasi di luar bahan.\n" +
    "Keluaran: JSON array murni berisi string kalimat, jumlah dan urutannya sama dengan bahan. Tanpa teks lain.\n" +
    "Bahan:\n" +
    JSON.stringify(slot.map((s) => s.template));

  const teks = await panggilGemini(prompt, 0.4);
  if (!teks) return cadangan;

  let arr;
  try {
    arr = JSON.parse(teks.replace(/```json|```/g, "").trim());
  } catch (e) {
    console.error("[AI] Insight: keluaran bukan JSON yang valid");
    return cadangan;
  }
  if (!Array.isArray(arr)) return cadangan;

  return slot.map((s, i) => {
    const k = arr[i];
    if (insightValid(f, s, k)) return { kunci: s.kunci, kalimat: k.trim(), sumber: "ai" };
    console.error(`[AI] Insight '${s.kunci}' ditolak pemeriksaan, pakai template`);
    return cadangan[i];
  });
}

module.exports = { tulisNarasi, tulisInsight, kalimatTemplate, kalimatValid };