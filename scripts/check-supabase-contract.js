"use strict";

const fs = require("node:fs");
const path = require("node:path");

const root = path.join(__dirname, "..");
const schema = fs.readFileSync(path.join(root, "supabase", "schema.sql"), "utf8");
const required = [
  "profiles",
  "game_words",
  "match_sessions",
  "match_participants",
  "match_guesses",
  "match_settlements",
  "friend_requests",
  "friends",
  "leaderboard_global",
  "handle_new_user",
  "save_profile_settings",
  "start_ranked_match",
  "get_match_state",
  "evaluate_word",
  "submit_match_guess",
  "forfeit_match",
  "send_friend_request",
  "respond_friend_request",
  "delete_friend_request"
];
const missing = required.filter((name) => !schema.includes(name));
if (missing.length) {
  console.error(`Missing Supabase contract objects: ${missing.join(", ")}`);
  process.exit(1);
}
const removed = [
  "battle_pass_seasons",
  "battle_pass_rewards",
  "battle_pass_progress",
  "battle_pass_claims",
  "battle_pass_xp_events",
  "claim_battle_pass_reward",
  "award_battle_pass_xp_internal",
  "shop_catalog",
  "purchase_cosmetic",
  "coins int not null default 0",
  "gems int not null default 0"
];
const stillPresent = removed.filter((name) => schema.includes(name));
if (stillPresent.length) {
  console.error(`Economy objects still present in schema: ${stillPresent.join(", ")}`);
  process.exit(1);
}
console.log("Supabase contract checks OK");
