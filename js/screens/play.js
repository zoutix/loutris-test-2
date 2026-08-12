/* =====================================================================
   LOUTRIS — js/screens/play.js
   Mode select, Classic options (length / daily / practice / unlimited),
   Training modes, Custom game lobby.
   ===================================================================== */
(function (global) {
  "use strict";

  // ---- Classic options screen ----
  function classicOptions() {
    UI.pop();
    setTimeout(function () {
      MatchScreen.open({
        mode: "classic", subMode: "practice", length: 5, maxGuesses: 6,
        hardMode: false, hints: 1, title: "CLASSIC",
        victAnim: Store.get().profile.victAnim
      });
    }, 280);
  }

  // ---- Multiplayer lobby ----
  function multiplayerLobby() {
    var scr = UI.screen({ title: "MULTIPLAYER", sub: "Live PvP duels" });
    var grid = UI.el("div", { class: "mode-select" });
    [
      { k: "ranked", name: "RANKED DUEL", desc: "Real players. ELO on the line.", icon: UI.ICON.crown, color: "blue" },
      { k: "casual", name: "CASUAL DUEL", desc: "Real players. No ELO risk.", icon: UI.ICON.user, color: "purple" }
    ].forEach(function (m) {
      var modeClass = m.k === "ranked" ? "ranked-duel" : (m.color === "blue" ? "classic" : "multi");
      var card = UI.el("div", { class: "mode " + modeClass, style: { cursor: "pointer", "min-height": "180px" }, onclick: function () { handleMultiChoice(m.k, scr); } }, [
        UI.el("div", { class: "m-head" }, [UI.el("div", { class: "m-ico", html: m.icon }), UI.el("div", { class: "m-tag", text: m.k.toUpperCase() })]),
        UI.el("div", { class: "m-name", text: m.name }),
        UI.el("div", { class: "m-sub", text: m.desc })
      ]);
      grid.appendChild(card);
    });
    scr._body.appendChild(grid);
    UI.push(scr);
  }
  function handleMultiChoice(k, scr) {
    if (k === "private") { UI.pop(); setTimeout(customLobby, 280); return; }
    var ranked = k === "ranked";
    UI.pop();
    showMatchmaking({ mode: "multiplayer", ranked: ranked, length: 5, maxGuesses: 6, title: ranked ? "RANKED DUEL" : "CASUAL DUEL", raceMode: true, victAnim: Store.get().profile.victAnim });
  }

  // ---- Supabase matchmaking overlay ----
  function showMatchmaking(cfg) {
    var scr = UI.screen({ title: "MATCHMAKING", sub: cfg.ranked ? "Ranked human matchmaking" : "Casual human matchmaking" });
    var stage = UI.el("div", { class: "center-stage" });
    var status = UI.el("div", { class: "lt", text: "SEARCHING FOR OPPONENT" });
    var detail = UI.el("div", { class: "ls", text: "Real players only · Search range ±200 ELO" });
    stage.appendChild(UI.el("div", { class: "spinner" }));
    stage.appendChild(status);
    stage.appendChild(detail);
    var cancelled = false;
    var cancelBtn = UI.button("CANCEL SEARCH", { ghost: true, onclick: function () {
      if (cancelled) return;
      cancelled = true;
      Net.cancelMatchmaking(function () { UI.pop(); });
    } });
    stage.appendChild(cancelBtn);
    scr._body.appendChild(stage);
    UI.push(scr);
    Net.findMatch({ mode: cfg.mode, length: cfg.length, ranked: cfg.ranked }, function (match) {
      if (cancelled) return;
      var opp = match.opponent || {};
      var veil = UI.el("div", { class: "mf-veil" });
      var card = UI.el("div", { class: "mf-card" }, [
        UI.el("div", { class: "mft", text: "MATCH FOUND" }),
        UI.el("div", { class: "mfs", text: "REAL PLAYER · CROSS-DEVICE" }),
        UI.el("div", { class: "vs-pair" }, [
          UI.el("div", { class: "vs-side" }, [UI.el("div", { class: "vs-av", text: Store.get().profile.avatar }), UI.el("div", { class: "hud-pn", text: Store.get().profile.name })]),
          UI.el("div", { class: "vs-mid", text: "VS" }),
          UI.el("div", { class: "vs-side" }, [UI.el("div", { class: "vs-av", text: opp.avatar || "LX" }), UI.el("div", { class: "hud-pn", text: opp.name || "PLAYER" })])
        ]),
        UI.el("div", { class: "countdown-big", text: "3" })
      ]);
      veil.appendChild(card);
      document.getElementById("fx-layer").appendChild(veil);
      Audio.play("matchFound");
      var n = 3;
      var ci = setInterval(function () {
        n--;
        if (n > 0) { card.querySelector(".countdown-big").textContent = String(n); Audio.play("countdown"); }
        else if (n === 0) { card.querySelector(".countdown-big").textContent = "GO!"; Audio.play("go"); }
        else {
          clearInterval(ci); veil.remove(); UI.pop();
          MatchScreen.open(Object.assign({}, cfg, { remoteMatch: true, matchId: match.matchId, serverState: match.state, opponent: opp, raceMode: true }));
        }
      }, 900);
    }, function (info) {
      if (cancelled || !info) return;
      if (info.state === "searching") {
        status.textContent = "SEARCHING FOR OPPONENT";
        detail.textContent = "Real players only · Search range ±" + (info.range || 200) + " ELO";
      } else if (info.state === "offline" || info.state === "error") {
        status.textContent = "MULTIPLAYER UNAVAILABLE";
        detail.textContent = info.error === "AUTH_REQUIRED" ? "Sign in to play online." : "Reconnect to Supabase and try again.";
      }
    });
  }

  // ---- Teams lobby ----
  function teamsLobby() {
    var scr = UI.screen({ title: "TEAMS", sub: "Cooperative word strategy" });
    var grid = UI.el("div", { class: "mode-select" });
    [
      { k: "2v2", name: "2 VERSUS 2", desc: "Pair up. Shared guesses, shared timer.", players: 2 },
      { k: "3v3", name: "3 VERSUS 3", desc: "Six-player cooperative chaos.", players: 3 }
    ].forEach(function (m) {
      var card = UI.el("div", { class: "mode teams", style: { cursor: "pointer", "min-height": "180px" }, onclick: function () { startTeamMatch(m.k, m.players); } }, [
        UI.el("div", { class: "m-head" }, [UI.el("div", { class: "m-ico", html: UI.ICON.user }), UI.el("div", { class: "m-tag", text: "CO-OP" })]),
        UI.el("div", { class: "m-name", text: m.name }),
        UI.el("div", { class: "m-sub", text: m.desc })
      ]);
      grid.appendChild(card);
    });
    scr._body.appendChild(grid);
    UI.push(scr);
  }
  function startTeamMatch() {
    UI.toast("Team tables are offline-only while online team matchmaking is being prepared.", "info");
  }

  // ---- Friend challenges ----
  function customLobby() {
    var scr = UI.screen({ title: "PRIVATE CHALLENGE", sub: "Challenge a friend across devices" });
    var card = UI.el("div", { class: "gcard", style: { "max-width": "620px", margin: "0 auto" } }, [
      UI.el("div", { class: "gtitle", html: "CHALLENGE A <span class='accent'>FRIEND</span>" }),
      UI.el("div", { class: "ls", text: "Open Circle to invite an accepted friend. Private matches use the same server-authoritative rules as Casual." }),
      UI.button("OPEN CIRCLE", { primary: true, onclick: function () { UI.pop(); MetaScreen.friends(); } })
    ]);
    scr._body.appendChild(card);
    UI.push(scr);
  }

  // ---- Training hub ----
  function trainingHub() {
    var scr = UI.screen({ title: "TRAINING", sub: "Sharpen your skills" });
    var grid = UI.el("div", { class: "train-grid" });
    [
      { k: "word", name: "WORD PRACTICE", desc: "Unlimited words, no pressure. Learn patterns.", icon: UI.ICON.star },
      { k: "speed", name: "SPEED MODE", desc: "Beat the clock. Fast solves earn more.", icon: UI.ICON.fire },
      { k: "reaction", name: "REACTION TRAINING", desc: "Tap the green target as fast as you can.", icon: UI.ICON.trophy },
      { k: "memory", name: "MEMORY MODE", desc: "Memorize and repeat the letter sequence.", icon: UI.ICON.crown }
    ].forEach(function (t) {
      var c = UI.el("div", { class: "train-card", onclick: function () { launchTraining(t.k); } }, [
        UI.el("div", { class: "tr-ico", html: t.icon }), UI.el("div", { class: "tr-name", text: t.name }), UI.el("div", { class: "tr-desc", text: t.desc })
      ]);
      grid.appendChild(c);
    });
    scr._body.appendChild(grid);
    UI.push(scr);
  }
  function launchTraining(k) {
    UI.pop();
    setTimeout(function () {
      if (k === "word") MatchScreen.open({ mode: "training", subMode: "practice", length: 5, maxGuesses: 8, hints: 2, title: "WORD PRACTICE", victAnim: Store.get().profile.victAnim });
      else if (k === "speed") MatchScreen.open({ mode: "training", subMode: "speed", length: 5, maxGuesses: 6, timeLimit: 60, hints: 0, title: "SPEED MODE", victAnim: Store.get().profile.victAnim });
      else if (k === "reaction") reactionTraining();
      else if (k === "memory") memoryTraining();
    }, 280);
  }

  function reactionTraining() {
    var scr = UI.screen({ title: "REACTION TRAINING", sub: "Click when it turns green" });
    var stage = UI.el("div", { class: "react-stage" });
    var target = UI.el("div", { class: "react-target idle", text: "WAIT" });
    var resultText = UI.el("div", { class: "ls", text: "Best time: —" });
    stage.appendChild(target); stage.appendChild(resultText);
    scr._body.appendChild(stage);
    UI.push(scr);
    var best = Infinity, startTime = 0, goTimeout = null, waiting = false;
    function reset() {
      target.className = "react-target wait"; target.textContent = "GET READY"; waiting = true;
      goTimeout = setTimeout(function () { target.className = "react-target go"; target.textContent = "CLICK!"; startTime = performance.now(); waiting = false; }, 800 + Math.random() * 2000);
    }
    target.addEventListener("click", function () {
      if (waiting) { // clicked too early
        clearTimeout(goTimeout); target.className = "react-target done"; target.textContent = "TOO EARLY!"; Audio.play("error");
        setTimeout(reset, 1200); return;
      }
      if (startTime) {
        var rt = Math.round(performance.now() - startTime);
        if (rt < best) { best = rt; resultText.textContent = "Best time: " + best + "ms"; Store.addXp(5); }
        target.className = "react-target done"; target.textContent = rt + "ms"; Audio.play("reward");
        startTime = 0; setTimeout(reset, 1400);
      }
    });
    reset();
  }

  function memoryTraining() {
    var scr = UI.screen({ title: "MEMORY MODE", sub: "Repeat the sequence" });
    var stage = UI.el("div", { class: "center-stage", style: { "min-height": "auto" } });
    var grid = UI.el("div", { class: "mem-grid", style: { width: "420px", "grid-template-columns": "repeat(4,1fr)" } });
    var status = UI.el("div", { class: "ls", text: "Level 1" });
    stage.appendChild(status); stage.appendChild(grid);
    scr._body.appendChild(stage);
    UI.push(scr);
    var letters = "ABCDEFGH".split(""), level = 1, seq = [], showing = false;
    var cells = letters.slice(0, 8).map(function (l) {
      var c = UI.el("div", { class: "mem-cell", text: l });
      c.addEventListener("click", function () { if (showing) return; handlePick(l, c); });
      grid.appendChild(c); return c;
    });
    var idx = 0;
    function nextLevel() { status.textContent = "Level " + level; seq = []; for (var i = 0; i < level + 2; i++) seq.push(letters[Math.floor(Math.random() * 8)]); idx = 0; playSeq(); }
    function playSeq() {
      showing = true;
      seq.forEach(function (l, i) { setTimeout(function () { var ci = letters.indexOf(l); cells[ci].classList.add("show"); Audio.play("hint"); setTimeout(function () { cells[ci].classList.remove("show"); }, 500); }, i * 700); });
      setTimeout(function () { showing = false; }, seq.length * 700 + 200);
    }
    function handlePick(l, cell) {
      if (l === seq[idx]) { cell.classList.add("correct"); setTimeout(function () { cell.classList.remove("correct"); }, 300); Audio.play("correct"); idx++; if (idx >= seq.length) { level++; Store.addXp(10); Audio.play("reward"); setTimeout(nextLevel, 600); } }
      else { cell.classList.add("wrong"); setTimeout(function () { cell.classList.remove("wrong"); }, 300); Audio.play("error"); UI.toast("Wrong! Back to level 1", "error"); level = 1; setTimeout(nextLevel, 800); }
    }
    nextLevel();
  }

  // ---- helpers ----
  function syncChips(row, onText) {
    $$(".chip", row).forEach(function (c) { c.classList.toggle("on", c.textContent === onText); });
  }

  global.PlayScreen = {
    classicOptions: classicOptions,
    multiplayerLobby: multiplayerLobby,
    teamsLobby: teamsLobby,
    customLobby: customLobby,
    trainingHub: trainingHub,
    showMatchmaking: showMatchmaking
  };
})(window);
