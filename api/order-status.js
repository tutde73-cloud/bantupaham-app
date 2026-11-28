import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "GET") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const orderId = String(req.query?.order_id || "").trim();
    if (!orderId) {
      return res.status(400).json({ error: "Parameter order_id wajib diisi." });
    }

    const { data, error } = await supabase
      .from("sn_orders")
      .select(
        "order_id, username, nama, gmail, no_hp, mapel, jenjang, catatan, preview_text, result_text, payment_status, status, payment_method, created_at"
      )
      .eq("order_id", orderId)
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: "Gagal mengambil status order dari database." });
    }

    if (!data) {
      return res.status(404).json({ error: "Order tidak ditemukan." });
    }

    return res.status(200).json({
      ok: true,
      order_id: data.order_id,
      mapel: data.mapel,
      jenjang: data.jenjang,
      catatan: data.catatan,
      preview_text: data.preview_text,
      result_text: data.result_text || "",
      payment_status: data.payment_status || "MENUNGGU_BAYAR",
      status: data.status || data.payment_status || "MENUNGGU_BAYAR"
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Terjadi kesalahan server." });
  }
}
