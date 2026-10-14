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

async function panggilGemini(prompt) {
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
              temperature: 0.7,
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
module.exports = { tulisNarasi, kalimatTemplate, kalimatValid };