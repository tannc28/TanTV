/* TanTV Storage, Settings, SWR Cache & Taste Profile — Pure ES5 (Chrome 47 safe) */
var TPStorage = (function () {
    'use strict';

    var KEYS = {
        HISTORY: 'tantv.history.v1',
        FAVS: 'tantv.favs.v1',
        FAV_CHANNELS: 'tantv.fav_channels.v1',
        TASTE: 'tantv.taste.v1',
        SEARCHES: 'tantv.searches.v1',
        SETTINGS: 'tantv.settings.v1',
        HOME_CACHE: 'tantv.home_cache.v1',
        LAST_CHANNEL: 'tantv.last_channel.v1'
    };

    var HOME_CACHE_MAX_AGE = 24 * 60 * 60 * 1000; // 24 hours max SWR staleness

    function readJson(key, fallback) {
        try {
            var raw = localStorage.getItem(key);
            if (!raw) return fallback;
            var parsed = JSON.parse(raw);
            return parsed !== null && parsed !== undefined ? parsed : fallback;
        } catch (e) {
            return fallback;
        }
    }

    function writeJson(key, val) {
        try {
            localStorage.setItem(key, JSON.stringify(val));
            return true;
        } catch (e) {
            return false;
        }
    }

    function trimMovieMeta(m) {
        if (!m || !m.slug) return null;
        var out = {
            slug: m.slug,
            name: m.name || '',
            origin_name: m.origin_name || '',
            poster_url: m.poster_url || '',
            thumb_url: m.thumb_url || '',
            year: m.year || '',
            lang: m.lang || '',
            quality: m.quality || '',
            type: m.type || '',
            time: m.time || '',
            chieurap: !!m.chieurap,
            episode_current: m.episode_current || '',
            tmdb: m.tmdb || null,
            category: Array.isArray(m.category) ? m.category.slice(0, 4) : [],
            country: Array.isArray(m.country) ? m.country.slice(0, 3) : []
        };
        if (m.poster_fallback) out.poster_fallback = m.poster_fallback;
        if (m.thumb_fallback) out.thumb_fallback = m.thumb_fallback;
        if (m.trendingRank) out.trendingRank = m.trendingRank;
        if (m.trendingTag) out.trendingTag = m.trendingTag;
        if (m.fastPosterUrl) out.fastPosterUrl = m.fastPosterUrl;
        if (m.fastBackdropUrl) out.fastBackdropUrl = m.fastBackdropUrl;
        if (m.backdrop_url) out.backdrop_url = m.backdrop_url;
        if (m.poster_thumb) out.poster_thumb = m.poster_thumb;
        if (m.source) out.source = m.source;
        if (m.rank) out.rank = m.rank;
        if (m.badge) out.badge = m.badge;
        return out;
    }

    function trimList(arr, maxLen) {
        if (!Array.isArray(arr)) return [];
        var out = [];
        var cap = Math.min(arr.length, maxLen || 20);
        for (var i = 0; i < cap; i++) {
            var item = trimMovieMeta(arr[i]);
            if (item) out.push(item);
        }
        return out;
    }

    // ---------- Watch History & Resume Progress ----------
    function getHistory() {
        var list = readJson(KEYS.HISTORY, []);
        return Array.isArray(list) ? list : [];
    }

    function clearHistory() {
        writeJson(KEYS.HISTORY, []);
    }

    function getProgress(slug) {
        var list = getHistory();
        for (var i = 0; i < list.length; i++) {
            if (list[i].slug === slug) return list[i];
        }
        return null;
    }

    function saveProgress(movie, epSlug, epName, serverName, timeMs, durationMs) {
        if (!movie || !movie.slug) return;
        var list = getHistory().filter(function (x) { return x.slug !== movie.slug; });
        var pct = (durationMs && durationMs > 0) ? Math.min(100, Math.round((timeMs / durationMs) * 100)) : 0;
        var entry = trimMovieMeta(movie);
        if (!entry) return;
        entry.epSlug = epSlug || '';
        entry.epName = epName || '';
        entry.serverName = serverName || '';
        entry.timeMs = Math.max(0, Math.floor(timeMs || 0));
        entry.durationMs = Math.max(0, Math.floor(durationMs || 0));
        entry.pct = pct;
        entry.updatedAt = Date.now();
        list.unshift(entry);
        if (list.length > 40) list = list.slice(0, 40);
        writeJson(KEYS.HISTORY, list);
    }

    function getContinueWatching() {
        var list = getHistory();
        var out = [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].pct < 95 || list[i].type === 'series' || list[i].type === 'hoathinh') {
                out.push(list[i]);
            }
        }
        return out.slice(0, 18);
    }

    // ---------- Favorites (My List) ----------
    function getFavorites() {
        var list = readJson(KEYS.FAVS, []);
        return Array.isArray(list) ? list : [];
    }

    function isFavorite(slug) {
        var list = getFavorites();
        for (var i = 0; i < list.length; i++) {
            if (list[i].slug === slug) return true;
        }
        return false;
    }

    function toggleFavorite(movie) {
        if (!movie || !movie.slug) return false;
        var list = getFavorites();
        var exists = false;
        var next = [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].slug === movie.slug) {
                exists = true;
            } else {
                next.push(list[i]);
            }
        }
        if (!exists) {
            var item = trimMovieMeta(movie);
            if (item) {
                item.savedAt = Date.now();
                next.unshift(item);
                recordTaste(movie, 3.0);
            }
        }
        writeJson(KEYS.FAVS, next.slice(0, 60));
        return !exists;
    }

    // ---------- Taste Profile (On-Device Recommendation Weights) ----------
    function getTaste() {
        var t = readJson(KEYS.TASTE, null);
        if (!t || typeof t !== 'object') {
            return { categories: {}, countries: {}, langs: {}, types: {}, totalSignals: 0 };
        }
        t.categories = t.categories || {};
        t.countries = t.countries || {};
        t.langs = t.langs || {};
        t.types = t.types || {};
        t.totalSignals = t.totalSignals || 0;
        return t;
    }

    function bump(map, key, delta) {
        if (!key) return;
        map[key] = (map[key] || 0) + delta;
    }

    function recordTaste(movie, weight, chosenServerName) {
        if (!movie) return;
        var t = getTaste();
        var w = weight || 1.0;
        var i;
        if (Array.isArray(movie.category)) {
            for (i = 0; i < movie.category.length; i++) {
                if (movie.category[i] && movie.category[i].slug) {
                    bump(t.categories, movie.category[i].slug, w);
                }
            }
        }
        if (Array.isArray(movie.country)) {
            for (i = 0; i < movie.country.length; i++) {
                if (movie.country[i] && movie.country[i].slug) {
                    bump(t.countries, movie.country[i].slug, w);
                }
            }
        }
        if (movie.type) bump(t.types, movie.type, w);
        var langSrc = String(chosenServerName || movie.lang || '').toLowerCase();
        if (langSrc.indexOf('thuyết minh') !== -1 || langSrc.indexOf('thuyet minh') !== -1) {
            bump(t.langs, 'thuyet-minh', w * 1.4);
        } else if (langSrc.indexOf('lồng tiếng') !== -1 || langSrc.indexOf('long tieng') !== -1) {
            bump(t.langs, 'long-tieng', w * 1.4);
        } else if (langSrc.indexOf('vietsub') !== -1) {
            bump(t.langs, 'vietsub', w);
        }
        t.totalSignals += 1;
        writeJson(KEYS.TASTE, t);
    }

    // ---------- Recent Searches ----------
    function getSearches() {
        var list = readJson(KEYS.SEARCHES, []);
        return Array.isArray(list) ? list : [];
    }

    function addSearch(q) {
        q = String(q || '').trim();
        if (!q) return;
        var list = getSearches().filter(function (x) { return x.toLowerCase() !== q.toLowerCase(); });
        list.unshift(q);
        writeJson(KEYS.SEARCHES, list.slice(0, 8));
    }

    // ---------- Favorite Live TV Channels ----------
    function getFavChannels() {
        var list = readJson(KEYS.FAV_CHANNELS, []);
        return Array.isArray(list) ? list : [];
    }

    function isFavChannel(id) {
        var list = getFavChannels();
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === id) return true;
        }
        return false;
    }

    function toggleFavChannel(ch) {
        if (!ch || !ch.id) return false;
        var list = getFavChannels();
        var exists = false;
        var next = [];
        for (var i = 0; i < list.length; i++) {
            if (list[i].id === ch.id) {
                exists = true;
            } else {
                next.push(list[i]);
            }
        }
        if (!exists) {
            var saved = {
                id: ch.id,
                name: ch.name || '',
                logo: ch.logo || '',
                groupLabel: ch.groupLabel || '',
                groupKey: ch.groupKey || '',
                url: ch.url || '',
                initials: ch.initials || 'TV'
            };
            if (ch.brandColor) saved.brandColor = ch.brandColor;
            if (ch.brandColorEnd) saved.brandColorEnd = ch.brandColorEnd;
            if (ch.brandGradient) saved.brandGradient = ch.brandGradient;
            if (ch.brandGroup) saved.brandGroup = ch.brandGroup;
            if (ch.quality) saved.quality = ch.quality;
            if (Array.isArray(ch.altUrls) && ch.altUrls.length) saved.altUrls = ch.altUrls.slice(0, 3);
            next.unshift(saved);
        }
        writeJson(KEYS.FAV_CHANNELS, next.slice(0, 60));
        return !exists;
    }

    // ---------- App Settings (Startup Live TV, etc.) ----------
    function getSettings() {
        var raw = readJson(KEYS.SETTINGS, null);
        var out = {
            startInLiveTV: false
        };
        if (raw && typeof raw === 'object') {
            if (typeof raw.startInLiveTV === 'boolean') out.startInLiveTV = raw.startInLiveTV;
        }
        return out;
    }

    function getSetting(key, fallback) {
        var s = getSettings();
        if (s.hasOwnProperty(key)) return s[key];
        return fallback;
    }

    function setSetting(key, val) {
        var s = getSettings();
        s[key] = val;
        writeJson(KEYS.SETTINGS, s);
        return s;
    }

    // ---------- Last Watched Live TV Channel ----------
    function getLastChannelId() {
        try {
            return localStorage.getItem(KEYS.LAST_CHANNEL) || '';
        } catch (e) {
            return '';
        }
    }

    function setLastChannelId(id) {
        try {
            if (id) localStorage.setItem(KEYS.LAST_CHANNEL, String(id));
        } catch (e) {}
    }

    // ---------- Stale-While-Revalidate Home Cache ----------
    function saveHomeCache(data) {
        if (!data || typeof data !== 'object') return false;
        var payload = {
            ts: Date.now(),
            data: {
                heroList: trimList(data.heroList, 8),
                top10: trimList(data.top10, 12),
                topWeek: trimList(data.topWeek, 12),
                trending: trimList(data.trending, 16),
                chieuRap: trimList(data.chieuRap, 18),
                dubbed: trimList(data.dubbed, 18),
                moiCapNhat: trimList(data.moiCapNhat, 18),
                phimLe: trimList(data.phimLe, 18),
                phimBoHan: trimList(data.phimBoHan, 18),
                phimBoTrung: trimList(data.phimBoTrung, 18),
                auMy: trimList(data.auMy, 18),
                hoatHinh: trimList(data.hoatHinh, 18),
                vietNam: trimList(data.vietNam, 14)
            }
        };
        if (data.top10Title) payload.data.top10Title = data.top10Title;
        if (data.top10Badge) payload.data.top10Badge = data.top10Badge;

        // Rebuild compact deduplicated pool from rows so recommendations work immediately on cold start
        var seen = {};
        var pool = [];
        var keys = ['top10', 'topWeek', 'chieuRap', 'dubbed', 'phimLe', 'phimBoHan', 'phimBoTrung', 'auMy', 'hoatHinh', 'vietNam', 'moiCapNhat'];
        for (var k = 0; k < keys.length; k++) {
            var arr = payload.data[keys[k]] || [];
            for (var i = 0; i < arr.length; i++) {
                if (arr[i] && arr[i].slug && !seen[arr[i].slug]) {
                    seen[arr[i].slug] = true;
                    pool.push(arr[i]);
                }
            }
        }
        payload.data.pool = pool;
        return writeJson(KEYS.HOME_CACHE, payload);
    }

    function getHomeCache() {
        var cached = readJson(KEYS.HOME_CACHE, null);
        if (!cached || !cached.data || !cached.ts) return null;
        var age = Date.now() - cached.ts;
        if (age < 0 || age > HOME_CACHE_MAX_AGE) return null;
        var d = cached.data;
        var hasAny = (d.top10 && d.top10.length > 0) ||
                     (d.topWeek && d.topWeek.length > 0) ||
                     (d.chieuRap && d.chieuRap.length > 0) ||
                     (d.phimLe && d.phimLe.length > 0) ||
                     (d.moiCapNhat && d.moiCapNhat.length > 0);
        if (!hasAny) return null;
        return {
            ts: cached.ts,
            ageMs: age,
            data: d
        };
    }

    function clearHomeCache() {
        try {
            localStorage.removeItem(KEYS.HOME_CACHE);
            localStorage.removeItem('tantv.home_cache.v2');
        } catch (e) {}
    }

    return {
        getHistory: getHistory,
        clearHistory: clearHistory,
        getProgress: getProgress,
        saveProgress: saveProgress,
        getContinueWatching: getContinueWatching,
        getFavorites: getFavorites,
        isFavorite: isFavorite,
        toggleFavorite: toggleFavorite,
        getFavChannels: getFavChannels,
        isFavChannel: isFavChannel,
        toggleFavChannel: toggleFavChannel,
        getTaste: getTaste,
        recordTaste: recordTaste,
        getSearches: getSearches,
        addSearch: addSearch,
        getSettings: getSettings,
        getSetting: getSetting,
        setSetting: setSetting,
        getLastChannelId: getLastChannelId,
        setLastChannelId: setLastChannelId,
        saveHomeCache: saveHomeCache,
        getHomeCache: getHomeCache,
        clearHomeCache: clearHomeCache
    };
})();
