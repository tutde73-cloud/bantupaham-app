const { createClient } = require("@supabase/supabase-js");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  const orderId = req.query.order_id;
  if (!orderId) {
    return res.status(400).json({ error: "order_id wajib disertakan." });
  }

  const { data, error } = await supabase
    .from("sn_orders")
    .select("status, result_text, error_message")
    .eq("order_code", orderId)
    .single();

  if (error || !data) {
    return res.status(404).json({ error: "Order tidak ditemukan." });
  }

  return res.status(200).json(data);
};
