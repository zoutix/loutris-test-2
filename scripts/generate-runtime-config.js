"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const url = process.env.SUPABASE_URL || "";
const key = process.env.SUPABASE_PUBLISHABLE_KEY || "";
const content = `window.LOUTRIS_RUNTIME_CONFIG = ${JSON.stringify({ SUPABASE_URL: url, SUPABASE_PUBLISHABLE_KEY: key }, null, 2)};\n`;
fs.writeFileSync(path.join(root, "js", "runtime-config.js"), content, "utf8");
console.log(`Generated frontend runtime config (${url ? "configured" : "offline-safe"}).`);
