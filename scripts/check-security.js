"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const jsFiles = [
  path.join(root, "js", "net.js"),
  path.join(root, "js", "supabase.js"),
  path.join(root, "js", "screens", "play.js"),
  path.join(root, "js", "screens", "match.js"),
  path.join(root, "js", "screens", "meta2.js")
];
const sqlFiles = fs.readdirSync(path.join(root, "supabase", "migrations"))
  .filter((file) => /^\d+_.*\.sql$/.test(file))
  .sort()
  .map((file) => path.join(root, "supabase", "migrations", file));
const frontend = jsFiles.map((file) => fs.readFileSync(file, "utf8")).join("\n");
const sql = sqlFiles.map((file) => fs.readFileSync(file, "utf8")).join("\n");

const forbidden = [
  { pattern: /BroadcastChannel/, message: "BroadcastChannel is forbidden in the multiplayer frontend" },
  { pattern: /Data\.botForElo|START VS BOT/, message: "Bot fallback leaked into online multiplayer code" },
  { pattern: /service_role|SUPABASE_SERVICE_ROLE|private_key/i, message: "Server secret marker found in audited files" },
  { pattern: /\.from\(["'](?:matches|matchmaking_queue|match_players|match_moves|match_events|match_results)["']\)\s*\n?\s*\.(?:insert|update|upsert|delete)/, message: "Direct authoritative table write found in browser code" },
  { pattern: /winner_id\s*[:=]\s*[^,;]+.*set|set\s+.*elo\s*[:=]/i, message: "Client-derived authoritative result write pattern found" }
];
for (const check of forbidden) {
  if (check.pattern.test(frontend)) {
    console.error(check.message);
    process.exit(1);
  }
}

const requiredSql = [
  "matchmaking_queue",
  "matches",
  "match_players",
  "match_moves",
  "match_events",
  "match_results",
  "player_presence",
  "match_challenges",
  "create or replace function public.join_matchmaking",
  "create or replace function public.submit_guess",
  "create or replace function public.get_match_state",
  "create or replace function public.finalize_match",
  "create or replace function public.expire_due_matches",
  "create or replace function public.heartbeat_match",
  "create or replace function public.mark_match_disconnected",
  "create or replace function public.send_match_challenge",
  "create or replace function public.request_rematch",
  "alter table public.matchmaking_queue enable row level security",
  "alter table public.matches enable row level security",
  "revoke insert, update, delete on public.matchmaking_queue"
];
const missing = requiredSql.filter((name) => !sql.includes(name));
if (missing.length) {
  console.error(`Missing multiplayer security contract: ${missing.join(", ")}`);
  process.exit(1);
}
if (!/revoke (?:all|insert, update, delete) on [^;]*public\.matches/.test(sql)) {
  console.error("Authoritative matches table is not write-protected");
  process.exit(1);
}
if (/create policy[^\n]+with check\s*\(true\)/i.test(sql)) {
  console.error("Permissive RLS policy found");
  process.exit(1);
}
console.log("Security source checks OK");
