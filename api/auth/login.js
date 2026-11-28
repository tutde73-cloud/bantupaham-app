const { createClient } = require("@supabase/supabase-js");
const bcrypt = require("bcryptjs");

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY
);

module.exports = async (req, res) => {
  if (req.method !== "POST") {
    return res.status(405).json({ error: "Method tidak diizinkan" });
  }

  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ error: "Username dan password wajib diisi." });
    }

    const cleanUsername = String(username).trim().toLowerCase();

    const { data: user, error } = await supabase
      .from("sn_users")
      .select("id, nama, no_hp, gmail, username, password_hash")
      .eq("username", cleanUsername)
      .single();

    if (error || !user) {
      return res.status(401).json({ error: "Username atau password salah." });
    }

    const valid = await bcrypt.compare(String(password), user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: "Username atau password salah." });
    }

    return res.status(200).json({
      user: {
        id: user.id,
        nama: user.nama,
        no_hp: user.no_hp,
        gmail: user.gmail,
        username: user.username
      }
    });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal login." });
  }
};
