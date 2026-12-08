/* TanTV Storage & Taste Profile — Pure ES5 (Chrome 47 safe) */
var TPStorage = (function () {
    'use strict';

    var KEYS = {
        HISTORY: 'tantv.history.v1',
        FAVS: 'tantv.favs.v1',
        FAV_CHANNELS: 'tantv.fav_channels.v1',
        TASTE: 'tantv.taste.v1',
        SEARCHES: 'tantv.searches.v1'
    };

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
        } catch (e) {}
    }

    function trimMovieMeta(m) {
        return {
            slug: m.slug,
            name: m.name || '',
            origin_name: m.origin_name || '',
            poster_url: m.poster_url || '',
            thumb_url: m.thumb_url || '',
            year: m.year || '',
            lang: m.lang || '',
            quality: m.quality || '',
            type: m.type || '',
            episode_current: m.episode_current || '',
            tmdb: m.tmdb || null,
            category: m.category || [],
            country: m.country || []
        };
    }

    // ---------- Watch History & Resume Progress ----------
    function getHistory() {
        var list = readJson(KEYS.HISTORY, []);
        return Array.isArray(list) ? list : [];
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
            item.savedAt = Date.now();
            next.unshift(item);
            recordTaste(movie, 3.0);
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
            next.unshift({
                id: ch.id,
                name: ch.name || '',
                logo: ch.logo || '',
                groupLabel: ch.groupLabel || '',
                url: ch.url || '',
                initials: ch.initials || 'TV'
            });
        }
        writeJson(KEYS.FAV_CHANNELS, next.slice(0, 60));
        return !exists;
    }

    return {
        getHistory: getHistory,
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
        addSearch: addSearch
    };
})();
