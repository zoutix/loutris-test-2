/* Loutris online multiplayer coordinator. Supabase is the only online transport. */
(function (global) {
  "use strict";

  var handlers = {};
  var queueTimer = null;
  var presenceTimer = null;
  var activeQueue = null;
  var activeMatch = null;
  var matchUnsubscribe = null;
  var challengeUnsubscribe = null;
  var cachedOnline = 0;
  var connectionId = "conn-" + Math.random().toString(36).slice(2, 12);
  var lastEvents = {};
  var inviteHandlers = [];

  function on(type, fn) {
    (handlers[type] = handlers[type] || []).push(fn);
    return function () { handlers[type] = (handlers[type] || []).filter(function (item) { return item !== fn; }); };
  }
  function emit(type, payload) {
    (handlers[type] || []).slice().forEach(function (fn) { try { fn(payload); } catch (e) {} });
  }
  function configured() { return !!(global.Supabase && Supabase.configured && Supabase.isReady() && Supabase.isAuthed()); }
  function uuid() {
    if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, function (c) { var r = Math.random() * 16 | 0, v = c === "x" ? r : (r & 3 | 8); return v.toString(16); });
  }

  function startPresence() {
    stopPresence();
    if (!configured()) return;
    function heartbeat(state, matchId) {
      if (!configured()) return;
      if (matchId) Supabase.heartbeatMatch(matchId, connectionId, function () {});
      else Supabase.setPresence(state || "online", null, connectionId, function () {});
    }
    heartbeat(activeMatch ? "in_match" : activeQueue ? "searching" : "online", activeMatch && activeMatch.matchId);
    presenceTimer = setInterval(function () { heartbeat(activeMatch ? "in_match" : activeQueue ? "searching" : "online", activeMatch && activeMatch.matchId); }, 15000);
    Supabase.onlineCount(function (count) { cachedOnline = count || 0; emit("presence", { online: cachedOnline }); });
    if (!challengeUnsubscribe) {
      challengeUnsubscribe = Supabase.subscribeChallenges(function (challenge) {
        inviteHandlers.slice().forEach(function (handler) { try { handler({ fromName: challenge && challenge.from_name || "A friend", challengeId: challenge && challenge.id, raw: challenge }); } catch (e) {} });
        emit("challenge", challenge);
      });
    }
  }
  function stopPresence() {
    if (presenceTimer) clearInterval(presenceTimer);
    presenceTimer = null;
    if (challengeUnsubscribe) challengeUnsubscribe();
    challengeUnsubscribe = null;
    activeQueue = null;
    activeMatch = null;
  }
  function onlineCount() { return cachedOnline; }
  function refreshOnlineCount() { if (configured()) Supabase.onlineCount(function (count) { cachedOnline = count || 0; emit("presence", { online: cachedOnline }); }); }

  function clearQueueTimer() { if (queueTimer) clearInterval(queueTimer); queueTimer = null; }
  function findMe(summary) {
    var id = Supabase && Supabase.userId ? Supabase.userId() : null;
    var me = null, opponent = null;
    (summary.players || []).forEach(function (player) { if (player.user_id === id) me = player; else if (!opponent) opponent = player; });
    return { me: me, opponent: opponent };
  }

  function handleQueueResult(data, error, onMatch, onStatus) {
    if (error) { if (onStatus) onStatus({ state: "error", error: error.code || "MATCHMAKING_ERROR" }); return; }
    if (!data) { if (onStatus) onStatus({ state: "offline", error: "CLOUD_UNAVAILABLE" }); return; }
    var summary = data.match || data;
    if (summary.id) {
      clearQueueTimer();
      activeQueue = null;
      activeMatch = { matchId: summary.id };
      var sides = findMe(summary);
      if (onStatus) onStatus({ state: "found", match: summary });
      if (onMatch) onMatch({ type: "pvp", matchId: summary.id, state: summary, opponent: sides.opponent, me: sides.me, ranked: !!summary.ranked });
      startPresence();
      return;
    }
    if (data.queued) {
      if (onStatus) onStatus({ state: "searching", range: data.search_range || 200, enqueuedAt: data.enqueued_at, queueId: data.queue_id });
      activeQueue = { requestId: activeQueue && activeQueue.requestId, queueId: data.queue_id, mode: data.mode, length: data.length };
    }
  }

  function findMatch(opts, onMatch, onStatus) {
    opts = opts || {};
    if (!configured()) { if (onStatus) onStatus({ state: "offline", error: "AUTH_REQUIRED" }); return function () {}; }
    var mode = opts.ranked ? "ranked" : "casual";
    var requestId = uuid();
    activeQueue = { requestId: requestId, mode: mode, length: opts.length || 5 };
    clearQueueTimer();
    function check() { Supabase.queueStatus(function (data, error) { handleQueueResult(data, error, onMatch, onStatus); }); }
    Supabase.joinMatchmaking(mode, opts.length || 5, requestId, function (data, error) {
      handleQueueResult(data, error, onMatch, onStatus);
      if (data && data.queued) {
        clearQueueTimer();
        queueTimer = setInterval(check, 2000);
      }
    });
    startPresence();
    return function () { cancelMatchmaking(); };
  }

  function cancelMatchmaking(cb) {
    clearQueueTimer();
    var requestId = activeQueue && activeQueue.requestId;
    activeQueue = null;
    if (!configured()) { if (cb) cb(false); return; }
    Supabase.cancelMatchmaking(requestId, function (data, error) { startPresence(); if (cb) cb(!error && (!data || data.ok !== false)); });
  }

  function recoverActiveMatch(cb) {
    if (!configured()) { if (cb) cb(null); return; }
    Supabase.activeMatch(function (data) {
      if (!data || !data.match || !data.match.id) { if (cb) cb(null); return; }
      activeMatch = { matchId: data.match.id };
      if (cb) cb({ matchId: data.match.id, state: data.match });
    });
  }

  function subscribeMatch(matchId, onEvent, onStatus) {
    if (matchUnsubscribe) matchUnsubscribe();
    activeMatch = { matchId: matchId };
    matchUnsubscribe = Supabase.subscribeMatch(matchId, function (event) {
      if (!event) return;
      var sequence = event.sequence_no;
      if (sequence != null) {
        if (lastEvents[matchId] != null && sequence <= lastEvents[matchId]) return;
        lastEvents[matchId] = sequence;
      }
      if (event.event_type === "presence") emit("match:presence", event.payload);
      if (onEvent) onEvent(event);
      emit("match:event", event);
    }, onStatus);
    startPresence();
    return function () { if (matchUnsubscribe) matchUnsubscribe(); matchUnsubscribe = null; };
  }

  function getMatchState(matchId, cb) { if (!configured()) { if (cb) cb(null, { code: "AUTH_REQUIRED" }); return; } Supabase.getMatchState(matchId, cb); }
  function submitGuess(matchId, actionId, expectedRound, expectedRow, word, cb) { Supabase.submitGuess(matchId, actionId, expectedRound, expectedRow, word, cb); }
  function forfeitMatch(matchId, cb) { Supabase.forfeitOnlineMatch(matchId, uuid(), cb); }
  function disconnectMatch(matchId) { if (configured()) Supabase.markMatchDisconnected(matchId, connectionId, function () {}); }
  function rematch(matchId, cb) { Supabase.requestRematch(matchId, uuid(), cb); }
  function setOnline() {
    activeMatch = null;
    if (configured()) Supabase.setPresence("online", null, connectionId, function () {});
  }

  function subscribeChallenges(onEvent, onStatus) {
    if (challengeUnsubscribe) challengeUnsubscribe();
    challengeUnsubscribe = Supabase.subscribeChallenges(onEvent, onStatus);
    return function () { if (challengeUnsubscribe) challengeUnsubscribe(); challengeUnsubscribe = null; };
  }
  function onInvite(fn) {
    if (fn) inviteHandlers.push(fn);
    if (configured() && !challengeUnsubscribe) startPresence();
    return function () { inviteHandlers = inviteHandlers.filter(function (handler) { return handler !== fn; }); };
  }
  function challenge(targetId, mode, length, cb) { Supabase.sendMatchChallenge(targetId, mode, length, uuid(), cb); }
  function respondChallenge(id, accept, cb) { Supabase.respondMatchChallenge(id, accept, cb); }

  global.Net = {
    isLive: function () { return configured(); },
    on: on,
    startPresence: startPresence,
    stopPresence: stopPresence,
    onlineCount: onlineCount,
    refreshOnlineCount: refreshOnlineCount,
    findMatch: findMatch,
    cancelMatchmaking: cancelMatchmaking,
    recoverActiveMatch: recoverActiveMatch,
    subscribeMatch: subscribeMatch,
    getMatchState: getMatchState,
    submitGuess: submitGuess,
    forfeitMatch: forfeitMatch,
    disconnectMatch: disconnectMatch,
    rematch: rematch,
    setOnline: setOnline,
    subscribeChallenges: subscribeChallenges,
    onInvite: onInvite,
    challenge: challenge,
    respondChallenge: respondChallenge
  };
})(window);
