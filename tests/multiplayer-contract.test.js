"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const migrations = fs.readdirSync(path.join(root, "supabase", "migrations"))
  .filter((file) => /^\d+_.*\.sql$/.test(file))
  .sort()
  .map((file) => fs.readFileSync(path.join(root, "supabase", "migrations", file), "utf8"))
  .join("\n");
const frontend = ["net.js", "supabase.js", "screens/play.js", "screens/match.js", "screens/meta2.js"]
  .map((file) => fs.readFileSync(path.join(root, "js", file), "utf8"))
  .join("\n");

test("online client has one Supabase transport and no bot fallback", () => {
  assert.doesNotMatch(frontend, /BroadcastChannel/);
  assert.doesNotMatch(frontend, /Data\.botForElo|START VS BOT|Net\.createRoom|Net\.matchMsg|Net\.onMatchMsg/);
  assert.doesNotMatch(frontend, /SUPABASE_SERVICE_ROLE|service_role|private_key/i);
  assert.match(frontend, /joinMatchmaking/);
  assert.match(frontend, /submitGuess/);
  assert.match(frontend, /subscribeMatch/);
});

test("database contract owns state, timers, RLS, and idempotency", () => {
  for (const name of ["matchmaking_queue", "matches", "match_players", "match_moves", "match_events", "match_results", "player_presence", "match_challenges"]) {
    assert.match(migrations, new RegExp(`create table if not exists public\\.${name}`));
  }
  assert.match(migrations, /status in \('waiting','starting','active','completed','abandoned','cancelled'\)/);
  assert.match(migrations, /turn_started_at timestamptz/);
  assert.match(migrations, /turn_deadline timestamptz/);
  assert.match(migrations, /unique \(match_id, action_id\)/);
  assert.match(migrations, /for update/);
  assert.match(migrations, /alter table public\.matches enable row level security/);
  assert.match(migrations, /revoke (?:all|insert, update, delete) on [^;]*public\.matches/);
  assert.match(migrations, /case when v_match\.status in \('completed','abandoned'\) then v_match\.answer else null end/);
  assert.match(migrations, /create or replace function public\.finalize_match/);
  assert.match(migrations, /connection_state = 'grace'/);
  assert.match(migrations, /public\.remove_friend/);
});

test("canonical bootstrap contains the migration chain", () => {
  const schema = fs.readFileSync(path.join(root, "supabase", "schema.sql"), "utf8");
  assert.match(schema, /0001_core_profiles_words\.sql/);
  assert.match(schema, /0006_social_history_cleanup\.sql/);
  assert.match(schema, /public\.join_matchmaking/);
  assert.match(schema, /public\.submit_guess/);
});
