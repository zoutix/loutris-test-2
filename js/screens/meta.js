/* =====================================================================
   LOUTRIS — js/screens/meta.js (part 1)
   Profile, Quests + shared helpers exposed on window._metaH for meta2.js.
   ===================================================================== */
(function (global) {
  "use strict";

  // ---- shared helpers (also used by meta2.js) ----
  function escapeHtml(s) { return (s || "").replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function timeAgo(ts) { var d = (Date.now() - ts) / 1000; if (d < 60) return "just now"; if (d < 3600) return Math.floor(d / 60) + "m ago"; if (d < 86400) return Math.floor(d / 3600) + "h ago"; return Math.floor(d / 86400) + "d ago"; }
  function avatarNode(p, size) {
    var a = UI.el("div", { class: "pf-av", style: { width: size + "px", height: size + "px", flex: "none" } });
    a.appendChild(UI.el("div", { class: "in", style: { "font-size": (size * 0.35) + "px" }, text: p.avatar }));
    return a;
  }
  function pill(label, val) { return UI.el("div", { class: "pf-pill" }, [UI.el("span", { text: label + ": " }), UI.el("b", { text: String(val) })]); }
  function catKey(cat) { return { Themes: "theme", "Tile Skins": "tile", Keyboards: "kbd", Frames: "frame", Emotes: "emote", "Victory Animations": "va" }[cat]; }
  function findItem(id) {
    var parts = String(id).split("_");
    var cat = { theme: "themes", tile: "tiles", kbd: "keyboards", frame: "frames", emote: "emotes", va: "victanim" }[parts[0]];
    if (!cat || parts.length < 2) return null;
    return { id: id, cat: cat, name: parts.slice(1).join(" ").toUpperCase() };
  }
  function isEquipped(s, id) {
    var item = findItem(id); if (!item) return false;
    var eq = s.inventory.equipped[item.cat];
    if (item.cat === "themes") eq = s.profile.skin;
    if (item.cat === "tiles") eq = s.profile.tileSkin;
    if (item.cat === "keyboards") eq = s.profile.kbdSkin;
    if (item.cat === "frames") eq = s.profile.frame;
    if (item.cat === "victanim") eq = s.profile.victAnim;
    return eq === id;
  }
  function equipItem(s, id) {
    var item = findItem(id); if (!item) return;
    Store.patch(function (st) {
      if (item.cat === "themes") st.profile.skin = id;
      else if (item.cat === "tiles") st.profile.tileSkin = id;
      else if (item.cat === "keyboards") st.profile.kbdSkin = id;
      else if (item.cat === "frames") st.profile.frame = id;
      else if (item.cat === "victanim") st.profile.victAnim = id;
      else st.inventory.equipped[item.cat] = id;
    });
    Audio.play("reward");
  }
  function claimQuest(id, q) {
    Store.patch(function (s) { s.quests.claimed[id] = true; });
    Store.addXp(q.xp);
    Audio.play("reward"); UI.toast("Quest complete: +" + q.xp + " XP", "gold");
    UI.pop(); setTimeout(quests, 280);
  }

  global._metaH = { escapeHtml: escapeHtml, timeAgo: timeAgo, avatarNode: avatarNode, pill: pill, catKey: catKey, findItem: findItem, isEquipped: isEquipped, equipItem: equipItem, claimQuest: claimQuest };
  global.MetaScreen = global.MetaScreen || {};

  // ============ PROFILE ============
  function profile() {
    var s = Store.get();
    var scr = UI.screen({ title: "PROFILE", sub: s.profile.name + " · " + s.profile.title });
    var hero = UI.el("div", { class: "gcard profile-hero" }, [
      avatarNode(s.profile, 120),
      UI.el("div", { style: { flex: "1" } }, [
        UI.el("div", { class: "pf-name", text: s.profile.name }),
        UI.el("div", { class: "pf-title", text: s.profile.title }),
        UI.el("div", { class: "pf-meta" }, [pill("LEVEL", s.profile.level), pill("ELO", s.ranked.elo), pill("WINS", s.stats.wins), pill("STREAK", s.stats.currentStreak)]),
        UI.el("div", { class: "xp-bar" }, [UI.el("div", { class: "bar-meta", style: { "margin-bottom": "4px" } }, [UI.el("span", { text: "Level XP" }), UI.el("span", { text: s.profile.xp + "/" + Store.levelNeed(s.profile.level) })]), UI.progressBar((s.profile.xp / Store.levelNeed(s.profile.level)) * 100)])
      ])
    ]);
    scr._body.appendChild(hero);
    // team allegiance + season record
    var myTeam = s.profile.team;
    var badges = Store.teamBadges(s);
    var curSeason = s.ranked.season || 1;
    var algClass = myTeam === "blue" ? "blue" : myTeam === "red" ? "red" : "";
    var algBlock = UI.el("div", { class: "allegiance" + (algClass ? " " + algClass : "") }, [
      UI.el("div", { class: "alg-crest", html: UI.ICON.shield }),
      UI.el("div", { class: "alg-info" }, [
        UI.el("div", { class: "alg-kicker", text: "YOUR ALLEGIANCE" }),
        UI.el("div", { class: "alg-name", text: myTeam === "blue" ? "BLUE TEAM" : myTeam === "red" ? "RED TEAM" : "NO TEAM" }),
        UI.el("div", { class: "alg-sub", text: myTeam ? "SEASON " + curSeason + " · ACTIVE" : "AWAITING DRAFT" })
      ])
    ]);
    scr._body.appendChild(UI.el("div", { style: { "margin-top": "16px" } }, [algBlock]));
    var champSeasons = {};
    badges.forEach(function (b) { champSeasons[b.season] = true; });
    var record = (s.profile.teamSeasons || []).map(function (t) {
      return { season: t.season, team: t.team, champ: !!champSeasons[t.season], cur: false };
    });
    if (myTeam) record.push({ season: curSeason, team: myTeam, champ: false, cur: true });
    record.sort(function (a, b) { return b.season - a.season; });
    var sWrap = UI.el("div", { class: "gcard season-record", style: { "margin-top": "14px" } });
    sWrap.appendChild(UI.el("div", { class: "gtitle", style: { "margin-bottom": "12px" }, text: "SEASON RECORD" }));
    if (record.length) {
      var rail = UI.el("div", { class: "srail" });
      record.forEach(function (r, i) {
        rail.appendChild(UI.el("div", { class: "snode" + (r.champ ? " champ" : "") + (i === record.length - 1 ? " last" : "") }, [
          UI.el("div", { class: "snode-dot " + (r.champ ? "gold" : r.team) }),
          UI.el("div", { class: "snode-body" }, [
            UI.el("div", { class: "snode-meta" }, [
              UI.el("span", { text: "SEASON " + r.season }),
              r.cur ? UI.el("span", { class: "snode-tag on", text: "ACTIVE" })
                : r.champ ? UI.el("span", { class: "snode-tag champ", html: UI.ICON.crown + "CHAMPION" })
                : null
            ]),
            UI.el("div", { class: "snode-team " + r.team, text: r.team === "blue" ? "BLUE TEAM" : "RED TEAM" })
          ])
        ]));
      });
      sWrap.appendChild(rail);
    } else {
      sWrap.appendChild(UI.el("div", { class: "empty", html: '<span class="e-ico">' + UI.ICON.shield + "</span>No seasons played yet." }));
    }
    scr._body.appendChild(sWrap);
    var tabRow = UI.el("div", { class: "tabs" });
    ["STATS", "ACHIEVEMENTS", "HISTORY", "WORDS"].forEach(function (t) {
      var tab = UI.el("div", { class: "tab" + (t === "STATS" ? " on" : ""), text: t, onclick: function () { $$(".tab", tabRow).forEach(function (x) { x.classList.remove("on"); }); tab.classList.add("on"); showTab(t); } });
      tabRow.appendChild(tab);
    });
    scr._body.appendChild(tabRow);
    var tabBody = UI.el("div", {});
    scr._body.appendChild(tabBody);
    function showTab(t) {
      UI.clear(tabBody);
      if (t === "STATS") tabBody.appendChild(statsTab(s));
      else if (t === "ACHIEVEMENTS") tabBody.appendChild(achievementsTab(s));
      else if (t === "HISTORY") tabBody.appendChild(historyTab(s));
      else if (t === "WORDS") tabBody.appendChild(wordsTab(s));
    }
    showTab("STATS"); UI.push(scr);
  }
  function statsTab(s) {
    var wr = s.stats.matchesPlayed ? ((s.stats.wins / s.stats.matchesPlayed) * 100).toFixed(1) : "0.0";
    var avg = s.stats.matchesPlayed ? (s.stats.totalGuesses / s.stats.matchesPlayed).toFixed(2) : "0.00";
    var grid = UI.el("div", { class: "grid cols-4" });
    [["Win Rate", wr + "%", "g"], ["Matches", s.stats.matchesPlayed, ""], ["Wins", s.stats.wins, "g"], ["Losses", s.stats.losses, ""],
     ["Current Streak", s.stats.currentStreak, "p"], ["Best Streak", s.stats.bestStreak, "b"], ["Perfect Solves", s.stats.perfectSolves, "g"], ["Avg Guesses", avg, ""],
     ["Multiplayer", s.stats.multiPlayed, "p"], ["Team Wins", s.stats.teamWins, "b"], ["Daily Solved", s.stats.dailySolved, "g"], ["Ranked Played", s.ranked.rankedPlayed, ""],
     ["Current ELO", s.ranked.elo, "g"], ["Peak ELO", s.ranked.peakElo, "b"], ["Level", s.profile.level, "p"]
    ].forEach(function (r) { grid.appendChild(UI.el("div", { class: "stat" }, [UI.el("div", { class: "s-lbl", text: r[0] }), UI.el("div", { class: "s-val " + r[2], text: String(r[1]) })])); });
    return grid;
  }
  function achievementsTab(s) {
    var grid = UI.el("div", { class: "ach-grid" });
    Data.ACHIEVEMENTS.forEach(function (a) {
      var unlocked = !!s.achievements[a.id];
      grid.appendChild(UI.el("div", { class: "ach" + (unlocked ? " unlocked" : "") }, [
        UI.el("div", { class: "a-ico", html: UI.ICON[a.icon] || UI.ICON.star }), UI.el("div", { class: "a-name", text: a.name }), UI.el("div", { class: "a-desc", text: a.desc }),
        unlocked ? UI.el("div", { class: "chip on", style: { "margin-top": "8px" }, text: "UNLOCKED" }) : UI.el("div", { class: "chip", style: { "margin-top": "8px", opacity: ".5" }, text: "LOCKED" })
      ]));
    });
    return grid;
  }
  function historyTab(s) {
    var wrap = UI.el("div", {});
    var empty = null;
    function addLocal() {
      s.history.forEach(function (h) {
        wrap.appendChild(UI.el("div", { class: "hist-row" }, [
          UI.el("div", { class: "hist-w " + h.result, text: h.result }),
          UI.el("div", { class: "hist-mode", text: (h.type ? h.type.toUpperCase() + " · " : "") + h.mode }),
          UI.el("div", { class: "hist-word", text: (h.word || "—").toUpperCase() }),
          UI.el("div", { class: "hist-when", text: timeAgo(h.when) + (h.eloDelta ? " · " + (h.eloDelta >= 0 ? "+" : "") + h.eloDelta + " ELO" : "") })
        ]));
      });
    }
    function addServer(rows) {
      if (rows && rows.length && empty) { empty.remove(); empty = null; }
      (rows || []).forEach(function (h) {
        wrap.appendChild(UI.el("div", { class: "hist-row" }, [
          UI.el("div", { class: "hist-w " + (h.result === "win" ? "W" : h.result === "loss" ? "L" : "D"), text: h.result.toUpperCase() }),
          UI.el("div", { class: "hist-mode", text: "SERVER · " + h.mode.toUpperCase() + " · " + (h.opponent_name || "PLAYER") }),
          UI.el("div", { class: "hist-word", text: h.reason.toUpperCase() }),
          UI.el("div", { class: "hist-when", text: timeAgo(Date.parse(h.created_at) || Date.now()) + (h.elo_delta ? " · " + (h.elo_delta >= 0 ? "+" : "") + h.elo_delta + " ELO" : "") })
        ]));
      });
    }
    addLocal();
    if (global.Supabase && Supabase.configured && Supabase.isReady() && Supabase.isAuthed() && Supabase.listMatchHistory) {
      Supabase.listMatchHistory(50, 0, function (data) { if (data && data.history) addServer(data.history); });
    }
    if (!wrap.children.length) {
      empty = UI.el("div", { class: "empty", html: '<span class="e-ico">' + UI.ICON.doc + '</span>No matches yet. Play a game!' });
      wrap.appendChild(empty);
    }
    return wrap;
  }
  function wordsTab(s) {
    var entries = Object.keys(s.stats.favoriteWords).map(function (w) { return [w, s.stats.favoriteWords[w]]; }).sort(function (a, b) { return b[1] - a[1]; }).slice(0, 30);
    if (!entries.length) return UI.el("div", { class: "empty", html: '<span class="e-ico">' + UI.ICON.book + '</span>No favorite words yet.' });
    var grid = UI.el("div", { class: "grid cols-auto" });
    entries.forEach(function (e) { grid.appendChild(UI.el("div", { class: "gcard", style: { padding: "14px", "text-align": "center" } }, [UI.el("div", { style: { "font-family": "Barlow Semi Condensed,sans-serif", "font-weight": "700", "font-size": "22px", "letter-spacing": "3px", color: "var(--neon)" }, text: e[0].toUpperCase() }), UI.el("div", { class: "mute", style: { "margin-top": "6px" }, text: "Solved " + e[1] + "x" })])); });
    return grid;
  }
  function collectionTab(s) {
    var wrap = UI.el("div", {});
    ["Themes", "Tile Skins", "Keyboards", "Frames", "Emotes", "Victory Animations"].forEach(function (cat) {
      var key = catKey(cat);
      var owned = Object.keys(s.inventory.owned).filter(function (id) { return id.startsWith(key) && id !== key; });
      wrap.appendChild(UI.el("div", { class: "gtitle", style: { margin: "16px 0 8px" }, text: cat.toUpperCase() }));
      if (!owned.length) { wrap.appendChild(UI.el("div", { class: "mute", text: "Nothing owned in this category yet." })); return; }
      var row = UI.el("div", { class: "flex wrap gap12" });
      owned.forEach(function (id) { var item = findItem(id); row.appendChild(UI.el("div", { class: "chip" + (isEquipped(s, id) ? " on" : ""), html: (item ? item.name : id) + (isEquipped(s, id) ? ' <span class="chip-ico">' + UI.ICON.check + '</span>' : ""), onclick: function () { equipItem(s, id); UI.toast("Equipped " + (item ? item.name : id), "success"); } })); });
      wrap.appendChild(row);
    });
    return wrap;
  }

  // ============ QUESTS ============
  function quests() {
    ensureQuests(); var s = Store.get();
    var scr = UI.screen({ title: "QUESTS", sub: "Daily · Weekly · Monthly" });
    ["daily", "weekly", "monthly"].forEach(function (bucket) {
      scr._body.appendChild(UI.el("div", { class: "gtitle", style: { margin: "0 0 10px", "text-transform": "uppercase" }, text: bucket }));
      var defs = s.quests[bucket] || {}; var keys = Object.keys(defs);
      if (!keys.length) scr._body.appendChild(UI.el("div", { class: "mute", text: "No " + bucket + " quests." }));
      keys.forEach(function (id) {
        var q = defs[id]; var pct = Math.min(100, ((q.progress || 0) / q.goal) * 100);
        scr._body.appendChild(UI.el("div", { class: "quest-card" + (q.done ? " done" : "") }, [
          UI.el("div", { class: "q-head" }, [UI.el("div", {}, [UI.el("div", { class: "q-name", text: q.name }), UI.el("div", { class: "q-type " + bucket, text: bucket.toUpperCase() })]), UI.el("div", { class: "q-reward", text: "+" + q.xp + " XP" })]),
          UI.el("div", { class: "bar-meta", style: { margin: "8px 0 4px" } }, [UI.el("span", { text: (q.progress || 0) + "/" + q.goal }), UI.el("span", { text: q.done ? "COMPLETE" : "IN PROGRESS" })]),
          UI.progressBar(pct),
          q.done && !s.quests.claimed[id] ? UI.el("div", { class: "tc", style: { "margin-top": "10px" } }, [UI.button("CLAIM", { gold: true, sm: true, onclick: function () { claimQuest(id, q); } })]) : null,
          s.quests.claimed[id] ? UI.el("div", { class: "chip on", style: { "margin-top": "8px" }, html: '<span class="chip-ico">' + UI.ICON.check + '</span>CLAIMED' }) : null
        ]));
      });
    });
    UI.push(scr);
  }
  function ensureQuests() {
    Store.patch(function (s) {
      var today = new Date().toDateString(), now = Date.now(), templates = Data.questTemplates();
      if (s.quests.refreshedDaily !== today) { s.quests.daily = instantiate(templates.daily); s.quests.refreshedDaily = today; }
      if (!s.quests.refreshedWeekly || now - s.quests.refreshedWeekly > 7 * 864e5) { s.quests.weekly = instantiate(templates.weekly); s.quests.refreshedWeekly = now; }
      if (!s.quests.refreshedMonthly || now - s.quests.refreshedMonthly > 30 * 864e5) { s.quests.monthly = instantiate(templates.monthly); s.quests.refreshedMonthly = now; }
    });
  }
  function instantiate(arr) { var o = {}; arr.forEach(function (t) { o[t.id] = Object.assign({ progress: 0, done: false }, t); }); return o; }

  // expose part-1 screens + collectionTab/statsTab for reuse
  global.MetaScreen.profile = profile;
  global.MetaScreen.quests = quests;
  global.MetaScreen.ensureQuests = ensureQuests;
  global.MetaScreen._collectionTab = collectionTab;
  global.MetaScreen._statsTab = statsTab;
})(window);
