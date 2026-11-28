const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method tidak diizinkan" });
  }

  try {
    const {
      username,
      nama,
      gmail,
      no_hp,
      mapel,
      jenjang,
      catatan,
      image_base64,
      image_mime
    } = req.body || {};

    if (!username || (!image_base64 && !catatan)) {
      return res.status(400).json({ error: "Data akun atau foto/catatan soal belum lengkap." });
    }

    const orderCode = `SN-${Date.now()}-${Math.floor(100 + Math.random() * 900)}`;

    // Ganti dengan URL QRIS / payment link dari gateway pilihanmu (Midtrans / Xendit / Duitku)
    const paymentUrl = process.env.QRIS_PAYMENT_URL || "";

    const { error } = await supabase.from("sn_orders").insert({
      order_code: orderCode,
      username: String(username).trim().toLowerCase(),
      nama: nama || username,
      gmail: gmail || "",
      no_hp: no_hp || "",
      mapel: mapel || "Umum",
      jenjang: jenjang || "SMP/SMA",
      catatan: catatan || "",
      image_base64: image_base64 || null,
      image_mime: image_mime || null,
      status: "PENDING_PAYMENT",
      payment_url: paymentUrl
    });

    if (error) throw error;

    return res.status(200).json({
      order_id: orderCode,
      payment_url: paymentUrl
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal membuat order." });
  }
};
