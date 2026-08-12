"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const vm = require("node:vm");

function loadNet(supabase) {
  const timers = [];
  const context = {
    window: {},
    Math,
    setInterval(fn) { timers.push(fn); return timers.length; },
    clearInterval() {},
    setTimeout,
    clearTimeout,
    crypto: { randomUUID: () => "00000000-0000-4000-8000-000000000001" },
    Supabase: supabase,
    Store: { get: () => ({ authed: true }) }
  };
  context.window.window = context.window;
  context.window.Supabase = supabase;
  vm.runInNewContext(fs.readFileSync(path.join(__dirname, "..", "js", "net.js"), "utf8"), context);
  return context.window.Net;
}

test("unconfigured Supabase never starts a fake opponent", () => {
  let status = null;
  const Net = loadNet({ configured: false, isReady: () => false, isAuthed: () => false });
  Net.findMatch({ ranked: true, length: 5 }, () => assert.fail("must not create a match"), (value) => { status = value; });
  assert.equal(status.state, "offline");
  assert.equal(status.error, "AUTH_REQUIRED");
});

test("matchmaking delegates to server queue and reports a real match", () => {
  const calls = [];
  const supabase = {
    configured: true,
    isReady: () => true,
    isAuthed: () => true,
    userId: () => "me",
    joinMatchmaking(mode, length, requestId, cb) {
      calls.push([mode, length, requestId]);
      cb({ match: { id: "match-1", players: [{ user_id: "me", player_no: 1 }, { user_id: "other", player_no: 2 }] } }, null);
    },
    setPresence() {},
    heartbeatMatch() {},
    onlineCount(cb) { cb(2); },
    subscribeChallenges() { return () => {}; }
  };
  const Net = loadNet(supabase);
  let found = null;
  Net.findMatch({ ranked: true, length: 5 }, (match) => { found = match; });
  assert.deepEqual(calls[0].slice(0, 2), ["ranked", 5]);
  assert.equal(found.matchId, "match-1");
  assert.equal(found.type, "pvp");
  assert.equal(found.opponent.user_id, "other");
});

test("match channel events are de-duplicated by server sequence", () => {
  let eventHandler;
  const supabase = {
    configured: true,
    isReady: () => true,
    isAuthed: () => true,
    userId: () => "me",
    subscribeMatch(id, onEvent) { eventHandler = onEvent; return () => {}; },
    setPresence() {},
    heartbeatMatch() {},
    onlineCount(cb) { cb(1); },
    subscribeChallenges() { return () => {}; }
  };
  const Net = loadNet(supabase);
  const events = [];
  Net.subscribeMatch("m1", (event) => events.push(event));
  eventHandler({ sequence_no: 2, event_type: "turn_changed" });
  eventHandler({ sequence_no: 2, event_type: "turn_changed" });
  eventHandler({ sequence_no: 3, event_type: "match_completed" });
  assert.equal(events.length, 2);
  assert.equal(events[1].sequence_no, 3);
});
