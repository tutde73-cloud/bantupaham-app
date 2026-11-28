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
    const { nama, no_hp, gmail, username, password } = req.body || {};

    if (!nama || !no_hp || !gmail || !username || !password) {
      return res.status(400).json({ error: "Nama, no. HP, Gmail, username, dan password wajib diisi." });
    }

    const cleanUsername = String(username).trim().toLowerCase();
    const cleanGmail = String(gmail).trim().toLowerCase();
    const passwordHash = await bcrypt.hash(String(password), 10);

    const { data, error } = await supabase
      .from("sn_users")
      .insert({
        nama: String(nama).trim(),
        no_hp: String(no_hp).trim(),
        gmail: cleanGmail,
        username: cleanUsername,
        password_hash: passwordHash
      })
      .select("id, nama, no_hp, gmail, username")
      .single();

    if (error) {
      if (error.code === "23505") {
        return res.status(409).json({ error: "Username sudah terdaftar." });
      }
      throw error;
    }

    return res.status(200).json({ user: data });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Gagal mendaftarkan akun." });
  }
};
