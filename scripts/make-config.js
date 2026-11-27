// Crée site/config.js à partir des variables du dépôt GitHub.
// Lancé automatiquement par .github/workflows/deploy.yml.
const fs = require("fs");

function fail(msg) {
  console.error("::error::" + msg);
  process.exit(1);
}

const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
const key = (process.env.SUPABASE_KEY || "").trim();

if (!url || !key) {
  fail("Variables manquantes : ajoute SUPABASE_URL et SUPABASE_KEY dans Settings > Secrets and variables > Actions > onglet Variables.");
}
if (!/^https:\/\/[a-z0-9-]+\.supabase\.(co|in)$/i.test(url)) {
  fail("SUPABASE_URL doit ressembler à https://xxxxxxxx.supabase.co (adresse du projet, sans /rest ni autre chemin).");
}
if (/^sb_secret_/i.test(key)) {
  fail("SUPABASE_KEY est une clé SECRÈTE. Utilise la clé publique (sb_publishable_...). Supprime et régénère la clé secrète dans Supabase.");
}
try {
  const parts = key.split(".");
  if (parts.length === 3) {
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (payload.role === "service_role") {
      fail("SUPABASE_KEY est la clé service_role, qui donne tous les droits. Utilise la clé publishable ou la clé anon. Régénère la clé service_role dans Supabase.");
    }
  }
} catch (e) {
  /* clé qui n'est pas un JWT : rien à vérifier */
}

const config = { SUPABASE_URL: url, SUPABASE_KEY: key, POLL_MS: 5000 };
fs.writeFileSync("site/config.js", "window.VC_CONFIG = " + JSON.stringify(config, null, 2) + ";\n");
console.log("site/config.js créé pour " + url);
