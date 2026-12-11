/* ============================================================================
   SFV-X Games — Shared data layer (sfvx-data.js) — NEW FILE, v1.0, 2026-11-28
   Target repo path: games/02-Games/sfvx-data.js
   Loaded BEFORE games.js / videos.js / game-player.js (see the .patch files).

   What it does:
   - ONE visitor id (anonymous, stored in localStorage) — no accounts, no login.
   - REAL play counts: every game open is counted (locally always; in Supabase
     too once the backend below is configured).
   - REAL ratings: 1–5 stars, one rating per visitor per game, changeable.
   - REAL leaderboard + achievements, computed from real activity.
   - Profile (name + avatar) stored locally, stats from real activity.

   ---------------------------------------------------------------------------
   ★ THE ONLY CONFIG — BACKEND (Supabase, free tier) ★
   Everything else in this file reads these two values. Leave both as "" and
   the whole site keeps working in localStorage-only mode (counts and ratings
   are real, but only on each visitor's own device). To switch on the shared
   backend, paste the two values from the Supabase dashboard (see
   backend/supabase-setup.md) — no other file needs editing.
   ---------------------------------------------------------------------------
   - SUPABASE_URL:      e.g. "https://abcdefghijklm.supabase.co" (or "" = off)
   - SUPABASE_ANON_KEY: the "anon public" key from Settings → API (or "" = off)
     The anon key is PUBLIC by design (it is shipped in the page on purpose);
     the database is protected by Row Level Security — see schema.sql. Never
     paste the "service_role" (secret) key here.
   ============================================================================ */
(function (global) {
    "use strict";

    /* ==================== ★ CONFIG — EDIT ONLY THIS BLOCK ★ ==================== */
    var CONFIG = {
        SUPABASE_URL: "https://szncvwvhrskfrbuclajw.supabase.co",
        SUPABASE_ANON_KEY: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InN6bmN2d3ZocnNrZnJidWNsYWp3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTcwMjE0NjUsImV4cCI6MjExMjU5Nzc2NX0.MTPYnYNGAZ8v1gesXPnmAZt7TS86H4MHzrw0JmLNcYo"
    };
    /* ==================== end of config — nothing below needs editing ==================== */

    var LS = {
        VISITOR: "sfvx_visitor_id",
        PLAYS: "sfvx_play_counts",          // { gameId: n } — this device
        PLAYED: "sfvx_played_games",        // { gameId: {title,thumb,category,plays,lastPlayed} }
        PLAY_DAYS: "sfvx_play_days",        // ["2026-11-27", ...] — for the streak
        MY_RATINGS: "sfvx_my_ratings",     // { gameId: 1..5 } — my own rating
        AGG: "sfvx_ratings_agg",           // { gameId: {plays, sum, count} } — backend cache
        ACHIEVEMENTS: "sfvx_achievements", // ["first-play", ...] — unlocked ids
        PROFILE: "sfvx_profile",           // { name, avatar }
        FAVORITES: "sfvx_favorites"        // same key games.js already uses
    };

    /* ---- achievements: genuinely unlockable from real activity ---- */
    var ACHIEVEMENTS = [
        { id: "first-play",   icon: "🎮", ar: "أول لعبة",        en: "First game",        desc_ar: "العب أي لعبة لأول مرة",        desc_en: "Play any game for the first time" },
        { id: "play-5",       icon: "🕹️", ar: "مستكشف",          en: "Explorer",          desc_ar: "العب 5 ألعاب مختلفة",          desc_en: "Play 5 different games" },
        { id: "play-10",      icon: "🔥", ar: "لاعب نشط",        en: "Active player",     desc_ar: "العب 10 مرات إجمالاً",          desc_en: "Play 10 times in total" },
        { id: "rate-3",       icon: "⭐", ar: "ناقد الألعاب",     en: "Game critic",       desc_ar: "قيّم 3 ألعاب",                  desc_en: "Rate 3 games" },
        { id: "streak-3",     icon: "📅", ar: "3 أيام متتالية",   en: "3-day streak",     desc_ar: "العب 3 أيام متتالية",           desc_en: "Play on 3 days in a row" },
        { id: "fav-5",        icon: "❤️", ar: "جامع المفضلة",     en: "Collector",         desc_ar: "أضف 5 ألعاب إلى المفضلة",       desc_en: "Add 5 games to favorites" }
    ];

    /* ---------------- localStorage helpers ---------------- */
    function readJSON(key, fallback) {
        try {
            var v = localStorage.getItem(key);
            return v ? JSON.parse(v) : fallback;
        } catch (e) { return fallback; }
    }
    function writeJSON(key, value) {
        try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) { /* storage full/blocked: ignore */ }
    }
    function todayStr() {
        var d = new Date();
        function p(n) { return (n < 10 ? "0" : "") + n; }
        return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
    }
    function uuid() {
        if (global.crypto && crypto.randomUUID) return crypto.randomUUID();
        return "v-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 10);
    }

    /* ---------------- visitor ---------------- */
    function getVisitorId() {
        var id = null;
        try { id = localStorage.getItem(LS.VISITOR); } catch (e) {}
        if (!id) {
            id = uuid();
            try { localStorage.setItem(LS.VISITOR, id); } catch (e) {}
        }
        return id;
    }

    /* ---------------- backend (Supabase REST, no SDK needed) ---------------- */
    function backendOn() {
        return !!(CONFIG.SUPABASE_URL && CONFIG.SUPABASE_ANON_KEY);
    }
    function sb(path, options) {
        if (!backendOn()) return Promise.reject(new Error("backend not configured"));
        var url = CONFIG.SUPABASE_URL.replace(/\/$/, "") + "/rest/v1/" + path;
        var headers = {
            "apikey": CONFIG.SUPABASE_ANON_KEY,
            "Authorization": "Bearer " + CONFIG.SUPABASE_ANON_KEY,
            "Content-Type": "application/json",
            "Prefer": "return=minimal"
        };
        var opts = options || {};
        opts.headers = headers;
        return fetch(url, opts);
    }
    function rpc(fnName, body) {
        return sb("rpc/" + fnName, { method: "POST", body: JSON.stringify(body || {}) })
            .then(function (r) { if (!r.ok) throw new Error("rpc " + fnName + " HTTP " + r.status); return r; })
            .catch(function (e) { if (global.console) console.warn("[SFVX] backend call failed:", e.message); });
    }

    /* ---------------- plays ---------------- */
    function getLocalPlays(id) {
        var counts = readJSON(LS.PLAYS, {});
        return Number(counts[String(id)]) || 0;
    }
    function getPlays(id) {
        // Backend total when we have one cached; otherwise this device's count.
        var agg = readJSON(LS.AGG, {})[String(id)];
        if (agg && typeof agg.plays === "number") return agg.plays;
        return getLocalPlays(id);
    }
    function getPlayedGames() {
        return readJSON(LS.PLAYED, {});
    }
    function getPlayedIds() {
        return Object.keys(getPlayedGames());
    }

    function checkAchievements() {
        var unlocked = readJSON(LS.ACHIEVEMENTS, []);
        var played = getPlayedGames();
        var distinct = Object.keys(played).length;
        var totalPlays = 0;
        Object.keys(played).forEach(function (k) { totalPlays += Number(played[k].plays) || 0; });
        var ratings = readJSON(LS.MY_RATINGS, {});
        var favs = readJSON(LS.FAVORITES, []);
        var days = readJSON(LS.PLAY_DAYS, []);
        // streak: count consecutive days ending today
        var streak = 0;
        var cursor = new Date();
        var daySet = {};
        days.forEach(function (d) { daySet[d] = true; });
        while (true) {
            var p = function (n) { return (n < 10 ? "0" : "") + n; };
            var key = cursor.getFullYear() + "-" + p(cursor.getMonth() + 1) + "-" + p(cursor.getDate());
            if (daySet[key]) { streak++; cursor.setDate(cursor.getDate() - 1); }
            else break;
        }
        var earned = {
            "first-play": distinct >= 1,
            "play-5": distinct >= 5,
            "play-10": totalPlays >= 10,
            "rate-3": Object.keys(ratings).length >= 3,
            "streak-3": streak >= 3,
            "fav-5": Array.isArray(favs) && favs.length >= 5
        };
        var newly = [];
        Object.keys(earned).forEach(function (id) {
            if (earned[id] && unlocked.indexOf(id) === -1) {
                unlocked.push(id);
                newly.push(id);
            }
        });
        if (newly.length) writeJSON(LS.ACHIEVEMENTS, unlocked);
        return newly; // ids unlocked by this action (for the toast)
    }

    /* Record one real play. `meta` = {title, thumb, category} when known.
       Dedupes per browser session so a click on games.html + the load of
       game-player.html count as ONE play, not two. */
    function recordPlay(id, meta) {
        if (id === undefined || id === null || id === "") return [];
        id = String(id);
        var sessionKey = "sfvx_counted_" + id;
        try {
            if (sessionStorage.getItem(sessionKey)) return [];
        } catch (e) {}
        try { sessionStorage.setItem(sessionKey, "1"); } catch (e) {}

        var counts = readJSON(LS.PLAYS, {});
        counts[id] = (Number(counts[id]) || 0) + 1;
        writeJSON(LS.PLAYS, counts);

        var played = getPlayedGames();
        var prev = played[id] || { title: "", thumb: "", category: "", plays: 0 };
        played[id] = {
            title: (meta && meta.title) || prev.title || "",
            thumb: (meta && meta.thumb) || prev.thumb || "",
            category: (meta && meta.category) || prev.category || "",
            plays: (Number(prev.plays) || 0) + 1,
            lastPlayed: Date.now()
        };
        writeJSON(LS.PLAYED, played);

        var days = readJSON(LS.PLAY_DAYS, []);
        var t = todayStr();
        if (days.indexOf(t) === -1) { days.push(t); writeJSON(LS.PLAY_DAYS, days.slice(-30)); }

        if (backendOn()) {
            rpc("increment_play", {
                p_game_id: id,
                p_visitor_id: getVisitorId(),
                p_title: played[id].title || null
            });
        }
        return checkAchievements();
    }
    /* Called from game-player.html: counts the play only if games.html did
       not already count this click in this session (see recordPlay). */
    function notePlayerOpen(id, meta) {
        return recordPlay(id, meta);
    }

    /* ---------------- ratings ---------------- */
    function getMyRating(id) {
        var r = readJSON(LS.MY_RATINGS, {})[String(id)];
        return (r === undefined || r === null) ? null : Number(r);
    }
    /* Returns { avg: number|null, count: number, my: number|null }.
       avg is null when NOBODY has rated the game yet — never a fake 5.0. */
    function getRating(id) {
        id = String(id);
        var agg = readJSON(LS.AGG, {})[id];
        var my = getMyRating(id);
        if (agg && typeof agg.count === "number" && agg.count > 0) {
            return { avg: agg.sum / agg.count, count: agg.count, my: my };
        }
        if (my !== null) return { avg: my, count: 1, my: my };
        return { avg: null, count: 0, my: null };
    }
    function rate(id, score) {
        id = String(id);
        score = Math.max(1, Math.min(5, Math.round(Number(score) || 0)));
        if (!score) return [];
        var ratings = readJSON(LS.MY_RATINGS, {});
        ratings[id] = score;
        writeJSON(LS.MY_RATINGS, ratings);
        if (backendOn()) {
            rpc("submit_rating", {
                p_game_id: id,
                p_visitor_id: getVisitorId(),
                p_score: score
            }).then(function () { refreshStats([id]); });
        }
        return checkAchievements();
    }

    /* ---------------- backend stats ---------------- */
    function refreshStats(ids) {
        if (!backendOn() || !ids || !ids.length) return Promise.resolve(false);
        var list = ids.map(function (x) { return String(x); }).filter(Boolean).slice(0, 200);
        if (!list.length) return Promise.resolve(false);
        var inList = list.map(function (x) { return '"' + x.replace(/"/g, "") + '"'; }).join(",");
        var param = "in.(" + inList + ")";
        return sb("game_stats?select=game_id,plays,rating_sum,rating_count&game_id=" + encodeURIComponent(param), { method: "GET" })
            .then(function (r) { if (!r.ok) throw new Error("stats HTTP " + r.status); return r.json(); })
            .then(function (rows) {
                var agg = readJSON(LS.AGG, {});
                (rows || []).forEach(function (row) {
                    agg[String(row.game_id)] = {
                        plays: Number(row.plays) || 0,
                        sum: Number(row.rating_sum) || 0,
                        count: Number(row.rating_count) || 0
                    };
                });
                writeJSON(LS.AGG, agg);
                return true;
            })
            .catch(function (e) {
                if (global.console) console.warn("[SFVX] stats refresh failed (local mode):", e.message);
                return false;
            });
    }
    function getTopPlayers(limit) {
        if (!backendOn()) return Promise.resolve(null); // null = backend off
        return sb("visitor_activity?select=display_name,games_played,total_plays,ratings_given&order=total_plays.desc&limit=" + (limit || 10), { method: "GET" })
            .then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
            .catch(function () { return []; });
    }

    /* ---------------- profile ---------------- */
    var AVATARS = ["🦊", "🐼", "🦁", "🐸", "🦄", "🤖", "🎮", "👾"];
    function getProfile() {
        var p = readJSON(LS.PROFILE, {});
        return { name: p.name || "", avatar: p.avatar || "👤" };
    }
    function saveProfile(name, avatar) {
        var clean = String(name || "").trim().slice(0, 30);
        var av = AVATARS.indexOf(avatar) !== -1 ? avatar : "👤";
        writeJSON(LS.PROFILE, { name: clean, avatar: av });
        if (backendOn()) {
            rpc("set_display_name", { p_visitor_id: getVisitorId(), p_name: clean || null });
        }
        return { name: clean, avatar: av };
    }
    function getProfileStats() {
        var played = getPlayedGames();
        var distinct = Object.keys(played).length;
        var total = 0;
        Object.keys(played).forEach(function (k) { total += Number(played[k].plays) || 0; });
        var ratings = readJSON(LS.MY_RATINGS, {});
        var unlocked = readJSON(LS.ACHIEVEMENTS, []);
        return {
            gamesPlayed: distinct,
            totalPlays: total,
            ratingsGiven: Object.keys(ratings).length,
            favoritesCount: (readJSON(LS.FAVORITES, []) || []).length,
            achievementsUnlocked: unlocked.length,
            achievementsTotal: ACHIEVEMENTS.length
        };
    }
    function listAchievements() {
        var unlocked = readJSON(LS.ACHIEVEMENTS, []);
        return ACHIEVEMENTS.map(function (a) {
            return {
                id: a.id, icon: a.icon, ar: a.ar, en: a.en,
                desc_ar: a.desc_ar, desc_en: a.desc_en,
                unlocked: unlocked.indexOf(a.id) !== -1
            };
        });
    }
    function achievementById(id) {
        for (var i = 0; i < ACHIEVEMENTS.length; i++) {
            if (ACHIEVEMENTS[i].id === id) return ACHIEVEMENTS[i];
        }
        return null;
    }

    /* ---------------- init ---------------- */
    function init() {
        getVisitorId();
        return Promise.resolve(backendOn());
    }

    global.SFVX = {
        CONFIG: CONFIG,
        AVATARS: AVATARS,
        backendOn: backendOn,
        init: init,
        getVisitorId: getVisitorId,
        getPlays: getPlays,
        getLocalPlays: getLocalPlays,
        getPlayedGames: getPlayedGames,
        getPlayedIds: getPlayedIds,
        recordPlay: recordPlay,
        notePlayerOpen: notePlayerOpen,
        getMyRating: getMyRating,
        getRating: getRating,
        rate: rate,
        refreshStats: refreshStats,
        getTopPlayers: getTopPlayers,
        getProfile: getProfile,
        saveProfile: saveProfile,
        getProfileStats: getProfileStats,
        listAchievements: listAchievements,
        achievementById: achievementById,
        checkAchievements: checkAchievements
    };
})(window);
