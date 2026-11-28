import { GoogleGenAI } from "@google/genai";
import { createClient } from "@supabase/supabase-js";

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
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
      payment_method,
      catatan,
      images = []
    } = req.body || {};

    if (!username || !mapel || !jenjang) {
      return res.status(400).json({ error: "username, mapel, dan jenjang wajib diisi." });
    }

    if (!single_subject_confirmed) {
      return res.status(400).json({ error: "Konfirmasi aturan 1 mata pelajaran wajib dicentang." });
    }

    if (!Array.isArray(images) || images.length > 5) {
      return res.status(400).json({ error: "Maksimal 5 foto soal per order." });
    }

    const cleanImages = images
      .filter((img) => img && typeof img.base64 === "string" && img.base64.length > 0)
      .slice(0, 5);

    if (cleanImages.length === 0 && (!catatan || !String(catatan).trim())) {
      return res.status(400).json({ error: "Sertakan minimal 1 foto soal atau catatan." });
    }

    const orderId = `SN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    const promptText = [
      `Kamu adalah tutor pelajaran ${mapel} untuk tingkat ${jenjang} di Indonesia.`,
      "Analisis seluruh foto soal dan catatan siswa secara akurat.",
      "Jika ada soal di luar mata pelajaran yang dipilih, beri catatan singkat di akhir bahwa order ini khusus 1 mapel.",
      "Kembalikan HANYA JSON valid dengan format persis:",
      '{"preview_text":"cuplikan singkat 2-4 kalimat tanpa membocorkan jawaban akhir penuh","result_text":"pembahasan lengkap langkah demi langkah per nomor soal beserta jawaban akhirnya"}',
      catatan ? `Catatan siswa: ${catatan}` : "Catatan siswa: (tidak ada)"
    ].join("\n");

    const contents = [
      ...cleanImages.map((img) => ({
        inlineData: {
          mimeType: img.mime || "image/jpeg",
          data: img.base64
        }
      })),
      promptText
    ];

    const response = await ai.models.generateContent({
      model: "gemini-2.5-flash",
      contents,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2
      }
    });

    let previewText = `Mapel ${mapel} (${jenjang}) dari ${cleanImages.length} foto soal sudah masuk antrean analisis.`;
    let resultText = "";

    try {
      const parsed = JSON.parse(response.text || "{}");
      if (parsed.preview_text) previewText = String(parsed.preview_text).trim();
      if (parsed.result_text) resultText = String(parsed.result_text).trim();
    } catch {
      resultText = String(response.text || "").trim();
    }

    const { error: dbError } = await supabase.from("sn_orders").insert({
      order_id: orderId,
      username: String(username).trim().toLowerCase(),
      nama: nama || null,
      gmail: gmail || null,
      no_hp: no_hp || null,
      mapel,
      jenjang,
      single_subject_confirmed: true,
      payment_method: payment_method || "BNI 2081691431 (Ketut Gede Ariyasa)",
      catatan: catatan || "",
      photo_count: cleanImages.length,
      images_json: cleanImages.map((img) => ({
        name: img.name || "soal.jpg",
        mime: img.mime || "image/jpeg"
      })),
      preview_text: previewText,
      result_text: resultText,
      payment_status: "MENUNGGU_BAYAR",
      status: "MENUNGGU_BAYAR"
    });

    if (dbError) {
      return res.status(500).json({ error: "Gagal menyimpan order ke Supabase." });
    }

    return res.status(200).json({
      ok: true,
      order_id: orderId,
      preview_text: previewText
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal memproses order." });
  }
}
