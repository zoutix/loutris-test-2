"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const migrationDir = path.join(root, "supabase", "migrations");
const migration = fs.readdirSync(migrationDir).filter((file) => /^\d+_.*\.sql$/.test(file)).sort().map((file) => fs.readFileSync(path.join(migrationDir, file), "utf8")).join("\n");
const supabase = fs.readFileSync(path.join(root, "js", "supabase.js"), "utf8");
const net = fs.readFileSync(path.join(root, "js", "net.js"), "utf8");
const match = fs.readFileSync(path.join(root, "js", "screens", "match.js"), "utf8");

function assertContains(text, pattern, message) { assert.match(text, pattern, message); }

test("settlement uses deterministic profile locks and immutable result rows", () => {
  assertContains(migration, /perform 1 from public\.profiles where id in \(least\(v_a\.user_id, v_b\.user_id\), greatest\(v_a\.user_id, v_b\.user_id\)\) order by id for update/);
  assertContains(migration, /create table if not exists public\.match_results/);
  assertContains(migration, /primary key \(match_id, user_id\)/);
  assertContains(migration, /create or replace function public\.finalize_match/);
});

test("authoritative online RPCs are authenticated-only", () => {
  assertContains(supabase, /joinMatchmaking: joinMatchmaking/);
  assertContains(supabase, /submitGuess: submitGuess/);
  assertContains(supabase, /getMatchState: getMatchState/);
  assertContains(supabase, /subscribeMatch: subscribeMatch/);
  assertContains(migration, /grant execute on function public\.join_matchmaking\(text,smallint,uuid\) to authenticated/);
  assertContains(migration, /grant execute on function public\.submit_guess\(uuid,uuid,integer,integer,text\) to authenticated/);
  assertContains(migration, /grant execute on function public\.forfeit_match\(uuid,uuid\) to authenticated/);
});

test("Ranked and Casual use Supabase matchmaking without fallback bots", () => {
  assertContains(net, /joinMatchmaking/);
  assertContains(match, /if \(cfg\.remoteMatch\) return openRemote\(cfg\)/);
  assert.doesNotMatch(net, /BroadcastChannel|botForElo/);
  assert.doesNotMatch(match, /Net\.matchMsg|Net\.onMatchMsg/);
});

test("remote match result is rendered from server state", () => {
  assertContains(match, /function showRemoteResult/);
  assertContains(match, /state\.server\.results/);
  assertContains(match, /Official server result/);
});
