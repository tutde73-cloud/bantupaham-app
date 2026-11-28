import { createClient } from "@supabase/supabase-js";

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");

  if (req.method === "OPTIONS") {
    return res.status(200).end();
  }

  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method not allowed" });
  }

  try {
    const { order_id, payment_status, result_text } = req.body || {};

    const cleanOrderId = String(order_id || "").trim();
    const cleanStatus = String(payment_status || "LUNAS").trim().toUpperCase();

    if (!cleanOrderId) {
      return res.status(400).json({ error: "order_id wajib diisi." });
    }

    if (!["MENUNGGU_BAYAR", "LUNAS"].includes(cleanStatus)) {
      return res.status(400).json({ error: "payment_status tidak valid." });
    }

    const updatePayload = {
      payment_status: cleanStatus,
      status: cleanStatus === "LUNAS" ? "COMPLETED" : "MENUNGGU_BAYAR"
    };

    if (typeof result_text === "string") {
      updatePayload.result_text = result_text.trim();
    }

    const { data, error } = await supabase
      .from("sn_orders")
      .update(updatePayload)
      .eq("order_id", cleanOrderId)
      .select("order_id, payment_status, status, result_text")
      .maybeSingle();

    if (error) {
      return res.status(500).json({ error: "Gagal memperbarui order di Supabase." });
    }

    if (!data) {
      return res.status(404).json({ error: "Order tidak ditemukan di Supabase." });
    }

    return res.status(200).json({
      ok: true,
      order: data
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Terjadi kesalahan server." });
  }
}
