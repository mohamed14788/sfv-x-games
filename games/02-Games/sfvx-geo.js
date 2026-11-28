/**
 * =========================================================
 * SFV-X GAMES — IP Geolocation Language Detection
 * File: games/02-Games/sfvx-geo.js
 * Version: 1.0.0 (2026-11-28)
 * =========================================================
 *
 * Detects the visitor's country from their IP and maps it to one of the
 * site's 9 languages (ar, en, es, fr, de, pt, ru, tr, zh), so the games
 * page opens in the visitor's own language.
 *
 * APIs (both free, no API key, HTTPS, CORS-enabled — see README.md):
 *   Primary : https://ipwho.is/          -> { success, country_code }
 *   Fallback: https://ipapi.co/json/     -> { country_code } (or { error })
 *
 * RULES (binding — do not change without the site owner's say-so):
 *   1. An EXPLICIT user choice (localStorage "sfvx_language", written by
 *      setLanguage() when the visitor picks a language in the dropdown)
 *      ALWAYS wins. Geo detection never overrides it.
 *   2. A cached geo result (localStorage "sfvx_geo_lang", 7 days) is used
 *      synchronously on page load — no network wait.
 *   3. A fresh lookup is async, ~3 s timeout, and FAILS SILENTLY
 *      (no error shown, no language change, no retry loop).
 *   4. Fallback chain: saved choice -> IP country -> browser language
 *      -> Arabic (ar). Countries not in the map fall through to the
 *      browser language, then Arabic.
 *
 * LOAD ORDER (games.html, all deferred, order preserved):
 *   sfvx-data.js -> sfvx-geo.js -> games.js
 * This file must load BEFORE games.js: games.js reads window.SFVXGeo
 * synchronously inside loadLanguage() and calls it again in init().
 *
 * This file is standalone: it does NOT touch the DOM, does NOT call
 * applyTranslations() itself, and does NOT write "sfvx_language".
 * games.js owns all language state; this file only answers questions:
 *   SFVXGeo.getCachedLanguage()  -> "ar"|...|null  (sync, cache only)
 *   SFVXGeo.detectAsync(cb)      -> calls cb(lang) once, or never on
 *                                    failure (silent). Also caches.
 *   SFVXGeo.languageForCountry(cc) -> "ar"|...|null (pure mapping)
 *   SFVXGeo.hasExplicitChoice()  -> true if the user ever picked a
 *                                    language themselves.
 */

(function (global) {
    "use strict";

    /* ---------------------------------------------------------
       1. CONFIG
       --------------------------------------------------------- */
    var GEO_CACHE_KEY = "sfvx_geo_lang";      // { cc, lang, ts }
    var LANGUAGE_KEY = "sfvx_language";       // explicit user choice (games.js)
    var CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7 days
    var LOOKUP_TIMEOUT_MS = 3000;             // ~3 s, then give up silently

    var PRIMARY_URL = "https://ipwho.is/";
    var FALLBACK_URL = "https://ipapi.co/json/";

    // The site's 9 languages (must match TRANSLATIONS in games.js).
    var SUPPORTED = ["ar", "en", "es", "fr", "de", "pt", "ru", "tr", "zh"];

    /* ---------------------------------------------------------
       2. COUNTRY (ISO 3166-1 alpha-2) -> LANGUAGE MAP
       ---------------------------------------------------------
       Only countries whose main language is one of the 9 are listed.
       Every other country returns null and falls through to the
       browser language, then Arabic.
       Where a country has several official languages, the map uses
       the most widely spoken one that the site supports (noted below).
       NOTE: there is no Hindi (hi) in the site's 9 languages, so
       India (IN) maps to "en" — English is an official language of
       India and the most common fallback for Indian visitors. */
    var COUNTRY_TO_LANGUAGE = {
        // Arabic (ar) — 22 Arab League states
        EG: "ar", SA: "ar", AE: "ar", QA: "ar", KW: "ar", BH: "ar",
        OM: "ar", JO: "ar", LB: "ar", SY: "ar", IQ: "ar", YE: "ar",
        LY: "ar", TN: "ar", DZ: "ar", MA: "ar", MR: "ar", SD: "ar",
        SO: "ar", DJ: "ar", KM: "ar", PS: "ar",

        // English (en)
        US: "en", GB: "en", CA: "en", AU: "en", NZ: "en", IE: "en",
        IN: "en", PK: "en", BD: "en", NG: "en", KE: "en", GH: "en",
        ZA: "en", SG: "en", PH: "en", MY: "en", JM: "en", TT: "en",
        BZ: "en", GY: "en", MT: "en", CY: "en", MU: "en",

        // Spanish (es) — Spain + Latin America
        ES: "es", MX: "es", AR: "es", CL: "es", CO: "es", PE: "es",
        VE: "es", EC: "es", BO: "es", PY: "es", UY: "es", CU: "es",
        DO: "es", GT: "es", HN: "es", SV: "es", NI: "es", CR: "es",
        PA: "es", PR: "es", GQ: "es",

        // French (fr) — France + francophone countries
        // (BE: French is the best available of the 9 — Dutch is not
        //  offered by the site; CH: French-speaking Romandy is large,
        //  but German is the majority, so CH maps to "de" below.)
        FR: "fr", BE: "fr", MC: "fr", LU: "fr", SN: "fr", CI: "fr",
        ML: "fr", BF: "fr", NE: "fr", TD: "fr", GN: "fr", BJ: "fr",
        TG: "fr", CM: "fr", CD: "fr", CG: "fr", GA: "fr", MG: "fr",
        HT: "fr", NC: "fr", PF: "fr", RE: "fr", SC: "fr", VU: "fr",

        // German (de) — DACH + Liechtenstein
        DE: "de", AT: "de", CH: "de", LI: "de",

        // Portuguese (pt) — Portugal, Brazil, Lusophone Africa/Asia
        PT: "pt", BR: "pt", AO: "pt", MZ: "pt", CV: "pt", GW: "pt",
        ST: "pt", TL: "pt",

        // Russian (ru) — Russia + Russian-speaking former Soviet states
        RU: "ru", UA: "ru", BY: "ru", KZ: "ru", KG: "ru", MD: "ru",
        AM: "ru", AZ: "ru", GE: "ru", TJ: "ru", TM: "ru", UZ: "ru",

        // Turkish (tr)
        TR: "tr",

        // Chinese (zh) — China, Taiwan, Hong Kong, Macau
        CN: "zh", TW: "zh", HK: "zh", MO: "zh"
    };

    /* ---------------------------------------------------------
       3. PURE MAPPING — no I/O, safe to unit-test
       --------------------------------------------------------- */
    function languageForCountry(countryCode) {
        if (!countryCode || typeof countryCode !== "string") return null;
        var lang = COUNTRY_TO_LANGUAGE[countryCode.toUpperCase()];
        return (lang && SUPPORTED.indexOf(lang) !== -1) ? lang : null;
    }

    /* ---------------------------------------------------------
       4. EXPLICIT CHOICE — the user's own pick always wins
       --------------------------------------------------------- */
    function hasExplicitChoice() {
        try {
            var saved = global.localStorage.getItem(LANGUAGE_KEY);
            return !!saved && SUPPORTED.indexOf(saved) !== -1;
        } catch (e) {
            return false;
        }
    }

    /* ---------------------------------------------------------
       5. CACHE — 7 days in localStorage, read synchronously
       --------------------------------------------------------- */
    function readCache() {
        try {
            var raw = global.localStorage.getItem(GEO_CACHE_KEY);
            if (!raw) return null;
            var entry = JSON.parse(raw);
            if (!entry || !entry.lang || !entry.ts) return null;
            if (Date.now() - entry.ts > CACHE_TTL_MS) return null; // expired
            if (SUPPORTED.indexOf(entry.lang) === -1) return null;
            return entry;
        } catch (e) {
            return null;
        }
    }

    function writeCache(countryCode, lang) {
        try {
            global.localStorage.setItem(GEO_CACHE_KEY, JSON.stringify({
                cc: countryCode || null,
                lang: lang,
                ts: Date.now()
            }));
        } catch (e) { /* storage full / private mode — ignore silently */ }
    }

    // Sync answer for loadLanguage(): cached geo language, or null.
    // Returns null when there is an explicit choice (geo must not run),
    // when there is no cache, or when the cache is expired/invalid.
    function getCachedLanguage() {
        if (hasExplicitChoice()) return null;
        var entry = readCache();
        return entry ? entry.lang : null;
    }

    /* ---------------------------------------------------------
       6. NETWORK — primary + fallback, 3 s timeout, silent fail
       --------------------------------------------------------- */
    function fetchWithTimeout(url, timeoutMs) {
        var controller = null;
        var timer = null;
        var options = {};
        if (typeof AbortController !== "undefined") {
            controller = new AbortController();
            options.signal = controller.signal;
            timer = setTimeout(function () {
                try { controller.abort(); } catch (e) {}
            }, timeoutMs);
        }
        return global.fetch(url, options).then(function (response) {
            if (timer) clearTimeout(timer);
            if (!response || !response.ok) {
                throw new Error("HTTP " + (response && response.status));
            }
            return response.json();
        }).catch(function (err) {
            if (timer) clearTimeout(timer);
            throw err;
        });
    }

    // ipwho.is: { success: true, country_code: "EG", ... }
    // On quota exhaustion it answers 429 (per its docs).
    function lookupPrimary() {
        return fetchWithTimeout(PRIMARY_URL, LOOKUP_TIMEOUT_MS)
            .then(function (data) {
                if (!data || data.success !== true || !data.country_code) {
                    throw new Error("ipwho.is: bad response");
                }
                return String(data.country_code).toUpperCase();
            });
    }

    // ipapi.co: { country_code: "EG", ... } on success.
    // IMPORTANT: when its free quota is used up it answers HTTP 200
    // with { error: true, reason: "RateLimited", ... } instead of a
    // 429 — so the error flag must be checked, not just the status.
    function lookupFallback() {
        return fetchWithTimeout(FALLBACK_URL, LOOKUP_TIMEOUT_MS)
            .then(function (data) {
                if (!data || data.error === true || !data.country_code) {
                    throw new Error("ipapi.co: " + (data && data.reason || "bad response"));
                }
                return String(data.country_code).toUpperCase();
            });
    }

    /**
     * Async detection. Calls cb(lang) AT MOST ONCE, only when:
     *   - there is NO explicit user choice, AND
     *   - the country maps to one of the 9 languages.
     * On any failure (timeout, offline, quota, unmapped country,
     * ad-blocker, no fetch) it calls cb NEVER and fails silently —
     * the page simply keeps the language loadLanguage() already set.
     * A successful result is cached for 7 days (even an unmapped
     * country is NOT cached: the visitor may travel / the map may
     * grow, and caching "no language" would block future detection).
     */
    function detectAsync(cb) {
        if (typeof cb !== "function") return;
        if (hasExplicitChoice()) return;              // rule 1: never override
        var cached = readCache();
        if (cached) { cb(cached.lang); return; }      // already known

        lookupPrimary()
            .catch(function () { return lookupFallback(); })
            .then(function (countryCode) {
                if (hasExplicitChoice()) return;      // user picked meanwhile
                var lang = languageForCountry(countryCode);
                if (!lang) return;                    // unmapped -> silent
                writeCache(countryCode, lang);
                cb(lang);
            })
            .catch(function () { /* silent fail — keep current language */ });
    }

    /* ---------------------------------------------------------
       7. PUBLIC API (games.js uses these; nothing else)
       --------------------------------------------------------- */
    global.SFVXGeo = {
        SUPPORTED: SUPPORTED,
        COUNTRY_TO_LANGUAGE: COUNTRY_TO_LANGUAGE,
        GEO_CACHE_KEY: GEO_CACHE_KEY,
        CACHE_TTL_DAYS: 7,
        LOOKUP_TIMEOUT_MS: LOOKUP_TIMEOUT_MS,
        languageForCountry: languageForCountry,
        hasExplicitChoice: hasExplicitChoice,
        getCachedLanguage: getCachedLanguage,
        detectAsync: detectAsync
    };

    // Node smoke-test hook only — harmless in the browser
    // (typeof module is "undefined" there).
    if (typeof module !== "undefined" && module.exports) {
        module.exports = global.SFVXGeo;
    }

})(typeof window !== "undefined" ? window : globalThis);
