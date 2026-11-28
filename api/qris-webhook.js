const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

async function jalankanAI(order) {
  const parts = [
    {
      text: `Kamu adalah asisten belajar untuk siswa tingkat ${order.jenjang} pada mata pelajaran ${order.mapel}.
Jelaskan langkah penyelesaian soal secara runtut, mudah dipahami, dan fokus pada pemahaman konsep. Sertakan juga 1 latihan soal serupa beserta langkah singkatnya.
Catatan siswa: ${order.catatan || "Tidak ada"}.`
    }
  ];

  if (order.image_base64 && order.image_mime) {
    parts.push({
      inline_data: {
        mime_type: order.image_mime,
        data: order.image_base64
      }
    });
  }

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${process.env.GEMINI_API_KEY}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contents: [{ parts }] })
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gemini error: ${errText}`);
  }

  const json = await res.json();
  return json.candidates?.[0]?.content?.parts?.[0]?.text || "Pembahasan tidak tersedia.";
}

async function kirimWhatsApp(noHp, nama, orderCode, hasil) {
  if (!process.env.FONNTE_TOKEN || !noHp) return;

  await fetch("https://api.fonnte.com/send", {
    method: "POST",
    headers: {
      Authorization: process.env.FONNTE_TOKEN,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      target: noHp,
      message: `Halo ${nama}, pembahasan soal SatisfyNex (${orderCode}) sudah selesai:\n\n${hasil}`
    })
  });
}

async function kirimGmail(gmail, nama, orderCode, hasil) {
  if (!process.env.RESEND_API_KEY || !gmail) return;

  await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: "SatisfyNex <hasil@satisfynex.com>",
      to: [gmail],
      subject: `Hasil Pembahasan Soal SatisfyNex (${orderCode})`,
      text: `Halo ${nama},\n\nBerikut hasil pembahasan soal Anda:\n\n${hasil}`
    })
  });
}

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method tidak diizinkan" });
  }

  try {
    const body = req.body || {};
    const orderId = body.order_id || body.external_id || body.merchantOrderId;
    const statusBayar = body.status || body.transaction_status || body.resultCode;

    if (!orderId) {
      return res.status(400).json({ error: "order_id tidak ditemukan." });
    }

    const sudahLunas = ["PAID", "SETTLED", "settlement", "capture", "00"].includes(
      String(statusBayar)
    );
    if (!sudahLunas) {
      return res.status(200).json({ message: "Pembayaran belum lunas." });
    }

    const { data: order, error } = await supabase
      .from("sn_orders")
      .select("*")
      .eq("order_code", orderId)
      .single();

    if (error || !order) {
      return res.status(404).json({ error: "Order tidak ditemukan." });
    }

    if (order.status === "COMPLETED") {
      return res.status(200).json({ message: "Order sudah selesai." });
    }

    await supabase
      .from("sn_orders")
      .update({ status: "PROCESSING", updated_at: new Date().toISOString() })
      .eq("order_code", orderId);

    const hasilText = await jalankanAI(order);

    await supabase
      .from("sn_orders")
      .update({
        status: "COMPLETED",
        result_text: hasilText,
        image_base64: null,
        updated_at: new Date().toISOString()
      })
      .eq("order_code", orderId);

    await Promise.allSettled([
      kirimWhatsApp(order.no_hp, order.nama, orderId, hasilText),
      kirimGmail(order.gmail, order.nama, orderId, hasilText)
    ]);

    return res.status(200).json({ ok: true });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal memproses webhook." });
  }
};
