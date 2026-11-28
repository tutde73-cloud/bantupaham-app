import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const {
      username,
      nama,
      gmail,
      no_hp,
      mapel,
      jenjang,
      single_subject_confirmed,
      catatan = "",
      images = []
    } = req.body || {};

    if (!single_subject_confirmed) {
      return res.status(400).json({ error: "Wajib menyetujui aturan 1 order = 1 mata pelajaran." });
    }

    if (!mapel || (!images.length && !catatan.trim())) {
      return res.status(400).json({ error: "Pilih mata pelajaran dan upload minimal 1 foto atau catatan." });
    }

    const orderId = `SN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;
    const safeImages = Array.isArray(images) ? images.slice(0, 5) : [];

    const promptText = `
Kamu adalah asisten belajar SatisfyNex untuk tingkat ${jenjang}.
Mata pelajaran yang dipilih pada order ini adalah: ${mapel} (aturan ketat: 1 order = 1 mata pelajaran).
Catatan siswa: ${catatan || "-"}

Tugasmu:
1. Periksa seluruh gambar/catatan soal. Deteksi apakah ada soal atau halaman yang berbeda mata pelajaran dari ${mapel}.
2. Buat [SPILL] (maks. 3-4 kalimat): sebutkan mapel, jumlah lembar terbaca, beri peringatan jelas jika ada campuran mata pelajaran berbeda, dan tulis pembuka langkah pertama tanpa membocorkan seluruh jawaban akhir.
3. Buat [FULL]: pembahasan lengkap langkah demi langkah sesuai tingkat ${jenjang}. Jika ada bagian yang beda mapel, beri tanda dan ingatkan untuk membuat order terpisah per mapel.

Format keluaran wajib:
[SPILL]
...
[/SPILL]
[FULL]
...
[/FULL]
`.trim();

    const parts = [{ text: promptText }];
    for (const img of safeImages) {
      if (img && img.base64) {
        parts.push({
          inline_data: {
            mime_type: img.mime || "image/jpeg",
            data: img.base64
          }
        });
      }
    }

    const aiRes = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts }] })
      }
    );

    const aiData = await aiRes.json();
    const rawText =
      aiData.candidates?.[0]?.content?.parts?.map((p) => p.text || "").join("\n").trim() || "";

    const spillMatch = rawText.match(/\[SPILL\]([\s\S]*?)\[\/SPILL\]/i);
    const fullMatch = rawText.match(/\[FULL\]([\s\S]*?)\[\/FULL\]/i);

    const previewText = spillMatch
      ? spillMatch[1].trim()
      : `Mapel ${mapel} (${jenjang}) dari ${safeImages.length} lembar foto sudah diproses.\nLangkah 1: Identifikasi konsep utama & data soal...`;

    const resultText = fullMatch ? fullMatch[1].trim() : rawText;

    const { error: dbError } = await supabase.from("sn_orders").insert({
      order_id: orderId,
      username,
      nama,
      gmail,
      no_hp,
      mapel,
      jenjang,
      catatan,
      photo_count: safeImages.length,
      preview_text: previewText,
      result_text: resultText,
      payment_status: "MENUNGGU_BAYAR",
      status: "MENUNGGU_BAYAR"
    });

    if (dbError) {
      return res.status(500).json({ error: "Gagal menyimpan order ke database." });
    }

    return res.status(200).json({
      order_id: orderId,
      preview_text: previewText,
      qris_image_url: "qris-bayar.png"
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Terjadi kesalahan pada server order." });
  }
}
