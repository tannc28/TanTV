/* TanTV API Client — Direct KKPhim (phimapi.com) + TMDB Trending + Photon CDN — Pure ES5 */
var TPApi = (function () {
    'use strict';

    // Source URLs can be overridden remotely via config/sources.json (see js/remote.js)
    var R = window.TPRemote || { get: function (k, d) { return d; } };
    var BASE = R.get('kkphim.api', 'https://phimapi.com').replace(/\/+$/, '');
    var IMG_CDN = R.get('kkphim.img', 'https://phimimg.com/');
    var NGUONC_BASE = 'https://phim.nguonc.com/api';
    var TMDB_TRENDING_URL = R.get('rankings.tmdbTrending', 'https://94c8cb9f702d-tmdb-addon.baby-beamup.club/catalog/movie/tmdb.trending.json');
    var TMDB_TOP_URL = R.get('rankings.tmdbTop', 'https://94c8cb9f702d-tmdb-addon.baby-beamup.club/catalog/movie/tmdb.top.json');
    var CINEMETA_TOP_URL = R.get('rankings.cinemetaTop', 'https://cinemeta-catalogs.strem.io/top/catalog/movie/top.json');

    var CACHE_TTL = 5 * 60 * 1000;
    var DETAIL_CACHE_TTL = 10 * 60 * 1000;
    var DETAIL_CACHE_MAX = 40;
    var HOME_CACHE_KEY = 'tantv.home_cache.v3'; // v3: dedicated lồng tiếng / thuyết minh lists
    try { localStorage.removeItem('tantv.home_cache.v2'); } catch (eOld) {}
    var HOME_FRESH_TTL = 10 * 60 * 1000;
    var HOME_BG_REFRESH_AFTER = 5 * 60 * 1000;
    var HOME_STALE_MAX = 24 * 60 * 60 * 1000;

    var cache = {};
    var detailCache = {};
    var detailOrder = [];
    var inflightDetails = {};
    var activePrefetches = 0;
    var MAX_CONCURRENT_PREFETCH = 2;

    function rawImgUrl(raw) {
        if (!raw) return '';
        var s = String(raw);
        if (s.indexOf('http://') === 0 || s.indexOf('https://') === 0) return s;
        if (s.charAt(0) === '/') s = s.slice(1);
        return IMG_CDN + s;
    }

    function hashString(str) {
        var h = 5381;
        for (var i = 0; i < str.length; i++) {
            h = ((h << 5) + h) + str.charCodeAt(i);
            h = h & 0x7fffffff;
        }
        return h;
    }

    function photonUrl(raw, width, quality) {
        var full = rawImgUrl(raw);
        if (!full) return '';
        if (full.indexOf('.wp.com/') !== -1 || full.indexOf('image.tmdb.org/') !== -1) {
            return full;
        }
        var noProto = full.replace(/^https?:\/\//, '');
        if (!noProto) return full;
        var shard = hashString(noProto) % 4;
        var w = width || 260;
        var q = quality || 75;
        return 'https://i' + shard + '.wp.com/' + noProto + '?w=' + w + '&quality=' + q;
    }

    function fastPosterUrl(raw) {
        return photonUrl(raw, 260, 75);
    }

    function fastBackdropUrl(raw) {
        return photonUrl(raw, 960, 75);
    }

    function imgUrl(raw) {
        return rawImgUrl(raw);
    }

    function parseLangFlags(langStr) {
        var raw = String(langStr || '');
        var low = raw.toLowerCase();
        // Short codes only as whole words ('tm', 'lt'), so names like 'html'/'multi' don't match
        var hasTM = low.indexOf('thuyết minh') !== -1 || low.indexOf('thuyet minh') !== -1 || /(^|[^a-z])tm([^a-z]|$)/.test(low);
        var hasLT = low.indexOf('lồng tiếng') !== -1 || low.indexOf('long tieng') !== -1 || /(^|[^a-z])lt([^a-z]|$)/.test(low);
        var hasVS = low.indexOf('vietsub') !== -1 || low.indexOf('phụ đề') !== -1 || (!hasTM && !hasLT && raw.length > 0);
        var list = [];
        if (hasVS) list.push({ code: 'VS', label: 'Vietsub', cls: 'vs' });
        if (hasTM) list.push({ code: 'TM', label: 'Thuyết Minh', cls: 'tm' });
        if (hasLT) list.push({ code: 'LT', label: 'Lồng Tiếng', cls: 'lt' });
        return { hasVS: hasVS, hasTM: hasTM, hasLT: hasLT, list: list };
    }

    function getTmdbScore(item) {
        if (!item || !item.tmdb) return 0;
        var v = Number(item.tmdb.vote_average);
        return isNaN(v) ? 0 : v;
    }

    function getTmdbVotes(item) {
        if (!item || !item.tmdb) return 0;
        var c = Number(item.tmdb.vote_count);
        return isNaN(c) ? 0 : c;
    }

    function getTmdbId(item) {
        if (!item || !item.tmdb || !item.tmdb.id) return '';
        return String(item.tmdb.id);
    }

    function getImdbId(item) {
        if (!item || !item.imdb || !item.imdb.id) return '';
        return String(item.imdb.id);
    }

    function hasCountrySlug(item, slug) {
        if (!item || !Array.isArray(item.country)) return false;
        for (var i = 0; i < item.country.length; i++) {
            if (item.country[i] && item.country[i].slug === slug) return true;
        }
        return false;
    }

    // Bayesian weighted score (prevents 1-vote 10/10 noise from beating real top movies)
    function bayesianScore(item) {
        var R = getTmdbScore(item);
        var v = getTmdbVotes(item);
        if (R <= 0 || v <= 0) return 5.5;
        var m = 30;
        var C = 6.5;
        return ((v / (v + m)) * R) + ((m / (v + m)) * C);
    }

    // Real-world popularity score combining TMDB trending rank, vote volume, rating, recency, and VN cinema
    function popularityScore(item) {
        if (!item) return 0;
        var curYear = new Date().getFullYear();
        var v = getTmdbVotes(item);
        var r = getTmdbScore(item);
        var tr = Number(item.trendingRank) || 0;
        var yr = parseInt(item.year, 10) || 0;
        var isVN = hasCountrySlug(item, 'viet-nam');
        var cr = !!item.chieurap;

        var base = (v > 0 && r > 0) ? ((Math.log(v + 1) / Math.LN10) * r) : 0;
        var trendBoost = tr > 0 ? Math.max(10, 30 - (tr * 0.85)) : 0;
        var recency = 0;
        if (yr >= curYear) recency = 8;
        else if (yr === curYear - 1) recency = 4;
        else if (yr > 0 && yr < curYear - 4) recency = -6;

        var crBoost = cr ? 6 : 0;
        var vnCinemaBoost = (isVN && cr && yr >= curYear - 1) ? 21 : 0;
        var lowVotePenalty = (v < 20 && !tr && !(isVN && cr)) ? -20 : 0;
        var posterBonus = item.poster_url ? 0 : -15;

        return base + trendBoost + recency + crBoost + vnCinemaBoost + lowVotePenalty + posterBonus;
    }

    function normalizeItem(it) {
        if (!it) return null;
        var rawPoster = rawImgUrl(it.poster_fallback || it.poster_url || it.thumb_url);
        var rawThumb = rawImgUrl(it.thumb_fallback || it.thumb_url || it.poster_url);
        var posterFast = fastPosterUrl(rawPoster);
        var thumbFast = fastBackdropUrl(rawThumb);

        var out = {
            slug: it.slug || '',
            name: it.name || '',
            origin_name: it.origin_name || '',
            poster_url: posterFast || rawPoster,
            poster_fallback: rawPoster,
            thumb_url: thumbFast || rawThumb,
            thumb_fallback: rawThumb,
            year: it.year || '',
            lang: it.lang || 'Vietsub',
            quality: it.quality || 'HD',
            type: it.type || '',
            time: it.time || '',
            chieurap: !!it.chieurap,
            episode_current: it.episode_current || '',
            tmdb: it.tmdb || null,
            imdb: it.imdb || null,
            category: Array.isArray(it.category) ? it.category : [],
            country: Array.isArray(it.country) ? it.country : []
        };
        if (it.trendingRank) out.trendingRank = it.trendingRank;
        if (it.trendingTag) out.trendingTag = it.trendingTag;
        return out;
    }

    function xhrJson(url, cb, opts) {
        var skipCache = false;
        var timeoutMs = 10000;
        if (typeof opts === 'boolean') {
            skipCache = opts;
        } else if (opts && typeof opts === 'object') {
            skipCache = !!opts.skipCache;
            if (opts.timeout) timeoutMs = opts.timeout;
        }

        var now = Date.now();
        if (!skipCache && cache[url] && (now - cache[url].ts < CACHE_TTL)) {
            setTimeout(function () { cb(null, cache[url].data); }, 0);
            return;
        }

        var settled = false;
        function finish(err, data) {
            if (settled) return;
            settled = true;
            cb(err, data);
        }

        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.timeout = timeoutMs;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    var data = JSON.parse(xhr.responseText);
                    cache[url] = { ts: Date.now(), data: data };
                    finish(null, data);
                } catch (e) {
                    finish(new Error('JSON parse error'), null);
                }
            } else {
                finish(new Error('HTTP ' + xhr.status), null);
            }
        };
        xhr.onerror = function () { finish(new Error('Network error'), null); };
        xhr.ontimeout = function () { finish(new Error('Request timeout'), null); };
        try {
            xhr.send();
        } catch (sendErr) {
            finish(sendErr, null);
        }
    }

    function extractItems(data) {
        var raw = [];
        if (data && Array.isArray(data.items)) raw = data.items;
        else if (data && data.data && Array.isArray(data.data.items)) raw = data.data.items;
        var out = [];
        for (var i = 0; i < raw.length; i++) {
            var n = normalizeItem(raw[i]);
            if (n && n.slug) out.push(n);
        }
        return out;
    }

    function fetchList(endpoint, params, cb, opts) {
        var qs = [];
        for (var k in params) {
            if (params.hasOwnProperty(k) && params[k] !== '' && params[k] !== null && params[k] !== undefined) {
                qs.push(encodeURIComponent(k) + '=' + encodeURIComponent(params[k]));
            }
        }
        var url = BASE + endpoint + (qs.length ? ('?' + qs.join('&')) : '');
        xhrJson(url, function (err, data) {
            if (err) return cb(err, []);
            cb(null, extractItems(data));
        }, opts);
    }

    function isValidStreamUrl(u) {
        if (!u || typeof u !== 'string') return false;
        return u.indexOf('http://') === 0 || u.indexOf('https://') === 0;
    }

    function parseDetailResponse(data) {
        if (!data || !data.movie) return null;
        var m = data.movie;
        var movie = normalizeItem(m);
        if (!movie || !movie.slug) return null;
        movie.content = String(m.content || '').replace(/<[^>]+>/g, '').trim();
        movie.actor = Array.isArray(m.actor) ? m.actor : [];
        movie.director = Array.isArray(m.director) ? m.director : [];
        movie.episode_total = m.episode_total || '';
        movie.status = m.status || '';

        var servers = [];
        var rawEps = Array.isArray(data.episodes) ? data.episodes : [];
        for (var i = 0; i < rawEps.length; i++) {
            var srv = rawEps[i];
            var eps = [];
            var sdata = (srv && Array.isArray(srv.server_data)) ? srv.server_data : [];
            for (var j = 0; j < sdata.length; j++) {
                if (sdata[j] && isValidStreamUrl(sdata[j].link_m3u8)) {
                    eps.push({
                        name: sdata[j].name || ('Tập ' + (j + 1)),
                        slug: sdata[j].slug || String(j + 1),
                        url: sdata[j].link_m3u8
                    });
                }
            }
            if (eps.length > 0) {
                var sname = srv.server_name || 'Vietsub';
                servers.push({
                    name: sname,
                    flags: parseLangFlags(sname),
                    episodes: eps
                });
            }
        }
        // KKPhim often names its only server 'Vietsub' even when the movie is dubbed/narrated
        // (movie.lang = 'Thuyết Minh'). Trust movie.lang when it names exactly one language.
        if (servers.length === 1) {
            var movieLang = parseLangFlags(m.lang);
            if (movieLang.list.length === 1 && servers[0].flags.list.length === 1 &&
                movieLang.list[0].code !== servers[0].flags.list[0].code) {
                servers[0].name = movieLang.list[0].label;
                servers[0].flags = movieLang;
            }
        }
        return { movie: movie, servers: servers };
    }

    function putDetailCache(slug, detailObj) {
        if (!slug || !detailObj) return;
        if (!detailCache[slug]) {
            detailOrder.push(slug);
            if (detailOrder.length > DETAIL_CACHE_MAX) {
                var oldest = detailOrder.shift();
                if (oldest && oldest !== slug) delete detailCache[oldest];
            }
        }
        detailCache[slug] = { ts: Date.now(), data: detailObj };
    }

    function getDetailFromCache(slug) {
        var entry = detailCache[slug];
        if (!entry) return null;
        if ((Date.now() - entry.ts) >= DETAIL_CACHE_TTL) {
            delete detailCache[slug];
            return null;
        }
        return entry.data;
    }

    function fetchDetailInternal(slug, cb, skipCache) {
        if (!slug) {
            setTimeout(function () { cb(new Error('Thiếu mã phim'), null); }, 0);
            return;
        }
        if (!skipCache) {
            var cached = getDetailFromCache(slug);
            if (cached) {
                setTimeout(function () { cb(null, cached); }, 0);
                return;
            }
            if (inflightDetails[slug]) {
                inflightDetails[slug].push(cb);
                return;
            }
            inflightDetails[slug] = [cb];
        }

        var url = BASE + '/phim/' + encodeURIComponent(slug);
        xhrJson(url, function (err, data) {
            var parsed = (!err && data) ? parseDetailResponse(data) : null;
            var outErr = parsed ? null : (err || new Error('Không tìm thấy phim'));
            if (parsed) putDetailCache(slug, parsed);

            if (skipCache) {
                cb(outErr, parsed);
                return;
            }
            var listeners = inflightDetails[slug] || [];
            delete inflightDetails[slug];
            for (var i = 0; i < listeners.length; i++) {
                try { listeners[i](outErr, parsed); } catch (e) {}
            }
        }, { skipCache: !!skipCache, timeout: 10000 });
    }

    function fetchDetail(slug, cb) {
        fetchDetailInternal(slug, cb, false);
    }

    function fetchFreshDetail(slug, cb) {
        fetchDetailInternal(slug, cb, true);
    }

    function prefetchDetail(slug) {
        if (!slug) return;
        if (getDetailFromCache(slug)) return;
        if (inflightDetails[slug]) return;
        if (activePrefetches >= MAX_CONCURRENT_PREFETCH) return;
        activePrefetches++;
        fetchDetailInternal(slug, function () {
            activePrefetches = Math.max(0, activePrefetches - 1);
        }, false);
    }

    function searchMovies(keyword, cb) {
        var url = BASE + '/v1/api/tim-kiem?keyword=' + encodeURIComponent(keyword) + '&limit=24';
        xhrJson(url, function (err, data) {
            if (err) return cb(err, []);
            cb(null, extractItems(data));
        });
    }

    function shallowCopy(o, over) {
        var r = {};
        var k;
        for (k in o) if (o.hasOwnProperty(k)) r[k] = o[k];
        for (k in over) if (over.hasOwnProperty(k)) r[k] = over[k];
        return r;
    }

    /* ---------- Extra rows for the Phim page (loaded when the page opens, cached 6h) ---------- */
    var EXTRA_KEY = 'tantv.extra_rows.v1';
    var EXTRA_TTL = 6 * 60 * 60 * 1000;
    var EXTRA_ROWS = [
        { id: 'qg-han', title: 'Phim Hàn Quốc', ep: '/v1/api/quoc-gia/han-quoc', browse: { type: 'all', country: 'han-quoc' } },
        { id: 'qg-trung', title: 'Phim Trung Quốc', ep: '/v1/api/quoc-gia/trung-quoc', browse: { type: 'all', country: 'trung-quoc' } },
        { id: 'qg-nhat', title: 'Phim Nhật Bản', ep: '/v1/api/quoc-gia/nhat-ban', browse: { type: 'all', country: 'nhat-ban' } },
        { id: 'qg-thai', title: 'Phim Thái Lan', ep: '/v1/api/quoc-gia/thai-lan', browse: { type: 'all', country: 'thai-lan' } },
        { id: 'qg-ando', title: 'Phim Ấn Độ', ep: '/v1/api/quoc-gia/an-do', browse: { type: 'all', country: 'an-do' } },
        { id: 'tl-hanhdong', title: 'Hành Động', ep: '/v1/api/the-loai/hanh-dong', browse: { type: 'all', cat: 'hanh-dong' } },
        { id: 'tl-kinhdi', title: 'Kinh Dị', ep: '/v1/api/the-loai/kinh-di', browse: { type: 'all', cat: 'kinh-di' } },
        { id: 'tl-haihuoc', title: 'Hài Hước', ep: '/v1/api/the-loai/hai-huoc', browse: { type: 'all', cat: 'hai-huoc' } },
        { id: 'tl-tinhcam', title: 'Tình Cảm', ep: '/v1/api/the-loai/tinh-cam', browse: { type: 'all', cat: 'tinh-cam' } },
        { id: 'tl-cotrang', title: 'Cổ Trang', ep: '/v1/api/the-loai/co-trang', browse: { type: 'all', cat: 'co-trang' } },
        { id: 'tl-vientuong', title: 'Viễn Tưởng', ep: '/v1/api/the-loai/vien-tuong', browse: { type: 'all', cat: 'vien-tuong' } },
        { id: 'tl-hinhsu', title: 'Hình Sự', ep: '/v1/api/the-loai/hinh-su', browse: { type: 'all', cat: 'hinh-su' } }
    ];

    function fetchExtraRows(cb) {
        try {
            var c = JSON.parse(localStorage.getItem(EXTRA_KEY) || 'null');
            if (c && c.rows && Date.now() - c.ts < EXTRA_TTL) { setTimeout(function () { cb(c.rows); }, 0); return; }
        } catch (e) {}
        var tasks = {};
        EXTRA_ROWS.forEach(function (r) {
            tasks[r.id] = function (next) { fetchList(r.ep, { page: 1, limit: 18 }, next); };
        });
        parallel(tasks, function (res) {
            var rows = [];
            EXTRA_ROWS.forEach(function (r) {
                if (res[r.id] && res[r.id].length) rows.push({ id: r.id, title: r.title, browse: r.browse, items: res[r.id] });
            });
            try { localStorage.setItem(EXTRA_KEY, JSON.stringify({ ts: Date.now(), rows: rows })); } catch (e2) {}
            cb(rows);
        });
    }

    /* ---------- Streaming platform rows (Netflix, Disney+...): CI-built data/catalogs.json ---------- */
    var CATALOG_KEY = 'tantv.catalogs.v1';
    var CATALOG_TTL = 6 * 60 * 60 * 1000;

    function fetchCatalogs(cb) {
        try {
            var c = JSON.parse(localStorage.getItem(CATALOG_KEY) || 'null');
            if (c && c.platforms && Date.now() - c.ts < CATALOG_TTL) { setTimeout(function () { cb(c.platforms); }, 0); return; }
        } catch (e) {}
        var base = (window.TANTV_BUILD && TANTV_BUILD.otaBase) || '';
        xhrJson(base + 'data/catalogs.json?t=' + Date.now(), function (err, data) {
            var out = [];
            var list = (!err && data && data.platforms) || [];
            for (var i = 0; i < list.length; i++) {
                var items = [];
                for (var j = 0; j < (list[i].items || []).length; j++) {
                    var n = normalizeItem(list[i].items[j]);
                    if (n && n.slug) items.push(n);
                }
                if (items.length) out.push({ id: list[i].id, name: list[i].name, items: items });
            }
            if (out.length) {
                try { localStorage.setItem(CATALOG_KEY, JSON.stringify({ ts: Date.now(), platforms: out })); } catch (e2) {}
            }
            cb(out);
        }, { skipCache: true, timeout: 10000 });
    }

    function fetchByFilter(opts, cb) {
        var typePath = '/v1/api/danh-sach/' + (opts.typeSlug || 'phim-le');
        // 'all' = every type: use the genre / country listing instead of a type listing
        if (opts.typeSlug === 'all') {
            if (opts.category) { typePath = '/v1/api/the-loai/' + opts.category; opts = shallowCopy(opts, { category: '' }); }
            else if (opts.country) { typePath = '/v1/api/quoc-gia/' + opts.country; opts = shallowCopy(opts, { country: '' }); }
            else typePath = '/v1/api/danh-sach/phim-le';
        }
        var params = {
            page: opts.page || 1,
            limit: opts.limit || 24,
            sort_field: opts.sortField || 'modified.time',
            sort_type: 'desc'
        };
        if (opts.lang) params.sort_lang = opts.lang;
        if (opts.country) params.country = opts.country;
        if (opts.category) params.category = opts.category;
        if (opts.year) params.year = opts.year;
        fetchList(typePath, params, cb);
    }

    // Parallel helper (pure ES5)
    function parallel(tasks, done) {
        var keys = [];
        for (var k in tasks) {
            if (tasks.hasOwnProperty(k)) keys.push(k);
        }
        var results = {};
        var remaining = keys.length;
        if (remaining === 0) return done(results);
        keys.forEach(function (key) {
            tasks[key](function (err, val) {
                results[key] = err ? null : val;
                remaining--;
                if (remaining === 0) done(results);
            });
        });
    }

    // Deduplicate movie lists preserving highest-metadata item
    function dedupe(lists) {
        var seen = {};
        var out = [];
        for (var i = 0; i < lists.length; i++) {
            var arr = lists[i] || [];
            for (var j = 0; j < arr.length; j++) {
                var item = arr[j];
                if (item && item.slug) {
                    if (!seen[item.slug]) {
                        seen[item.slug] = item;
                        out.push(item);
                    } else {
                        var existing = seen[item.slug];
                        if (item.chieurap && !existing.chieurap) existing.chieurap = true;
                        if (item.trendingRank && (!existing.trendingRank || item.trendingRank < existing.trendingRank)) {
                            existing.trendingRank = item.trendingRank;
                            existing.trendingTag = item.trendingTag || existing.trendingTag;
                        }
                        if (getTmdbVotes(item) > getTmdbVotes(existing)) existing.tmdb = item.tmdb;
                    }
                }
            }
        }
        return out;
    }

    // Compact localStorage SWR Home Cache
    function compactHomeForCache(home) {
        return {
            ts: home.updatedAt || Date.now(),
            heroList: home.heroList || [],
            top10: home.top10 || [],
            chieuRap: home.chieuRap || [],
            moiCapNhat: home.moiCapNhat || [],
            dubbed: home.dubbed || [],
            thuyetMinh: (home.thuyetMinh || []).slice(0, 18),
            longTiengLe: (home.longTiengLe || []).slice(0, 18),
            longTiengBo: (home.longTiengBo || []).slice(0, 18),
            longTiengHH: (home.longTiengHH || []).slice(0, 18),
            phimLe: home.phimLe || [],
            phimBoHan: home.phimBoHan || [],
            phimBoTrung: home.phimBoTrung || [],
            auMy: home.auMy || [],
            hoatHinh: home.hoatHinh || [],
            vietNam: home.vietNam || []
        };
    }

    function hydrateCachedHome(stored) {
        if (!stored || !Array.isArray(stored.top10) || stored.top10.length === 0) return null;
        var pool = dedupe([
            stored.top10, stored.chieuRap, stored.phimLe, stored.dubbed,
            stored.phimBoHan, stored.phimBoTrung, stored.auMy,
            stored.hoatHinh, stored.vietNam, stored.moiCapNhat
        ]);
        if (pool.length === 0) return null;
        return {
            pool: pool,
            heroList: (stored.heroList && stored.heroList.length) ? stored.heroList : stored.top10.slice(0, 6),
            top10: stored.top10,
            topWeek: stored.top10,
            chieuRap: stored.chieuRap || [],
            moiCapNhat: stored.moiCapNhat || [],
            dubbed: stored.dubbed || [],
            thuyetMinh: stored.thuyetMinh || [],
            longTiengLe: stored.longTiengLe || [],
            longTiengBo: stored.longTiengBo || [],
            longTiengHH: stored.longTiengHH || [],
            phimLe: stored.phimLe || [],
            phimBoHan: stored.phimBoHan || [],
            phimBoTrung: stored.phimBoTrung || [],
            auMy: stored.auMy || [],
            hoatHinh: stored.hoatHinh || [],
            vietNam: stored.vietNam || [],
            updatedAt: stored.ts || Date.now()
        };
    }

    function getCachedHomeData() {
        try {
            var raw = localStorage.getItem(HOME_CACHE_KEY);
            if (!raw) return null;
            var parsed = JSON.parse(raw);
            if (!parsed || !parsed.ts) return null;
            var age = Date.now() - parsed.ts;
            if (age > HOME_STALE_MAX) return null;
            var hydrated = hydrateCachedHome(parsed);
            if (!hydrated) return null;
            return {
                data: hydrated,
                ts: parsed.ts,
                ageMs: age,
                isFresh: age < HOME_FRESH_TTL
            };
        } catch (e) {
            return null;
        }
    }

    function saveCachedHomeData(homeData) {
        try {
            if (!homeData || !homeData.top10 || !homeData.top10.length) return;
            localStorage.setItem(HOME_CACHE_KEY, JSON.stringify(compactHomeForCache(homeData)));
        } catch (e) {}
    }

    function fetchExternalRankings(cb) {
        parallel({
            trending: function (next) {
                xhrJson(TMDB_TRENDING_URL, function (err, data) {
                    if (!err && data && Array.isArray(data.metas) && data.metas.length > 0) {
                        return next(null, { source: 'tmdb', metas: data.metas });
                    }
                    // Fallback to Cinemeta top movies if tmdb-addon is unreachable
                    xhrJson(CINEMETA_TOP_URL, function (err2, data2) {
                        if (!err2 && data2 && Array.isArray(data2.metas)) {
                            return next(null, { source: 'cinemeta', metas: data2.metas.slice(0, 25) });
                        }
                        next(null, { source: 'none', metas: [] });
                    }, { timeout: 3500 });
                }, { timeout: 4500 });
            },
            top: function (next) {
                xhrJson(TMDB_TOP_URL, function (err, data) {
                    if (!err && data && Array.isArray(data.metas)) {
                        return next(null, { source: 'tmdb', metas: data.metas });
                    }
                    next(null, { source: 'none', metas: [] });
                }, { timeout: 4500 });
            }
        }, function (res) {
            cb(res.trending || { source: 'none', metas: [] }, res.top || { source: 'none', metas: [] });
        });
    }

    function resolveTmdbMatches(basePool, trendingPack, topPack, cb) {
        var curYear = new Date().getFullYear();
        var existingByTmdb = {};
        var existingByImdb = {};
        var i;

        for (i = 0; i < basePool.length; i++) {
            var tid = getTmdbId(basePool[i]);
            var iid = getImdbId(basePool[i]);
            if (tid) existingByTmdb[tid] = basePool[i];
            if (iid) existingByImdb[iid] = basePool[i];
        }

        var tmdbRankMap = {};
        var imdbRankMap = {};
        var toLookup = [];
        var seenId = {};

        function ingest(pack, rankOffset, tagLabel) {
            if (!pack || !Array.isArray(pack.metas)) return;
            for (var k = 0; k < pack.metas.length; k++) {
                var m = pack.metas[k];
                if (!m || !m.id) continue;
                var rawId = String(m.id);
                var yr = parseInt(m.year || m.releaseInfo || '0', 10) || 0;
                var rating = parseFloat(m.imdbRating || '0') || 0;
                if (yr > curYear) continue;
                if (rating <= 0) continue;

                var rank = rankOffset + k + 1;
                if (rawId.indexOf('tmdb:') === 0) {
                    var numId = rawId.slice(5);
                    if (!numId || seenId[numId]) continue;
                    seenId[numId] = true;
                    tmdbRankMap[numId] = { rank: rank, tag: tagLabel };
                    if (existingByTmdb[numId]) {
                        existingByTmdb[numId].trendingRank = rank;
                        existingByTmdb[numId].trendingTag = tagLabel;
                    } else if (toLookup.length < 12) {
                        toLookup.push({ id: numId, rank: rank, tag: tagLabel });
                    }
                } else if (rawId.indexOf('tt') === 0) {
                    if (!imdbRankMap[rawId]) {
                        imdbRankMap[rawId] = { rank: rank, tag: tagLabel };
                        if (existingByImdb[rawId]) {
                            existingByImdb[rawId].trendingRank = rank;
                            existingByImdb[rawId].trendingTag = tagLabel;
                        }
                    }
                }
            }
        }

        ingest(trendingPack, 0, 'THỊNH HÀNH TUẦN');
        ingest(topPack, 12, 'TOP PHỔ BIẾN THÁNG');

        if (toLookup.length === 0) {
            return cb([]);
        }

        var matched = [];
        var remaining = toLookup.length;

        function onLookupDone(entry, err, data) {
            if (!err && data) {
                var parsed = parseDetailResponse(data);
                if (parsed && parsed.movie && parsed.servers && parsed.servers.length > 0) {
                    parsed.movie.trendingRank = entry.rank;
                    parsed.movie.trendingTag = entry.tag;
                    putDetailCache(parsed.movie.slug, parsed);
                    matched.push(parsed.movie);
                }
            }
            remaining--;
            if (remaining === 0) {
                matched.sort(function (a, b) {
                    return (a.trendingRank || 99) - (b.trendingRank || 99);
                });
                cb(matched);
            }
        }

        for (i = 0; i < toLookup.length; i++) {
            (function (entry) {
                xhrJson(BASE + '/tmdb/movie/' + encodeURIComponent(entry.id), function (err, data) {
                    onLookupDone(entry, err, data);
                }, { timeout: 3500 });
            })(toLookup[i]);
        }
    }

    function buildTopWeekList(pool) {
        var sorted = pool.slice().sort(function (a, b) {
            return popularityScore(b) - popularityScore(a);
        });
        var top = [];
        var vnLowVoteCount = 0;
        var i;
        for (i = 0; i < sorted.length && top.length < 10; i++) {
            var item = sorted[i];
            if (!item || !item.slug || !item.poster_url) continue;
            var isVnNoVotes = hasCountrySlug(item, 'viet-nam') && getTmdbVotes(item) < 20;
            if (isVnNoVotes) {
                if (vnLowVoteCount >= 2) continue;
                vnLowVoteCount++;
            }
            top.push(item);
        }
        return top;
    }

    function fetchHomeDataFresh(cb) {
        var curYear = new Date().getFullYear();
        parallel({
            chieuRap1: function (next) { fetchList('/v1/api/danh-sach/phim-chieu-rap', { page: 1, limit: 24 }, next); },
            chieuRap2: function (next) { fetchList('/v1/api/danh-sach/phim-chieu-rap', { page: 2, limit: 24 }, next); },
            moi1: function (next) { fetchList('/danh-sach/phim-moi-cap-nhat-v3', { page: 1 }, next); },
            thuyetMinh: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 18, sort_lang: 'thuyet-minh' }, next); },
            longTieng: function (next) { fetchList('/v1/api/danh-sach/phim-bo', { page: 1, limit: 18, sort_lang: 'long-tieng' }, next); },
            longTiengLe: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 20, sort_lang: 'long-tieng' }, next); },
            longTiengHH: function (next) { fetchList('/v1/api/danh-sach/hoat-hinh', { page: 1, limit: 18, sort_lang: 'long-tieng' }, next); },
            phimLe: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 20, year: curYear }, next); },
            phimBoHan: function (next) { fetchList('/v1/api/danh-sach/phim-bo', { page: 1, limit: 18, country: 'han-quoc' }, next); },
            phimBoTrung: function (next) { fetchList('/v1/api/danh-sach/phim-bo', { page: 1, limit: 18, country: 'trung-quoc' }, next); },
            auMy: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 18, country: 'au-my' }, next); },
            hoatHinh: function (next) { fetchList('/v1/api/danh-sach/hoat-hinh', { page: 1, limit: 18 }, next); },
            vietNam: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 18, country: 'viet-nam' }, next); },
            rankings: function (next) {
                fetchExternalRankings(function (trendingPack, topPack) {
                    next(null, { trending: trendingPack, top: topPack });
                });
            }
        }, function (res) {
            var chieuRap1 = res.chieuRap1 || [];
            var chieuRap2 = res.chieuRap2 || [];
            var moi1 = res.moi1 || [];
            var thuyetMinh = res.thuyetMinh || [];
            var longTieng = res.longTieng || [];
            var longTiengLe = res.longTiengLe || [];
            var longTiengHH = res.longTiengHH || [];
            var phimLe = (res.phimLe && res.phimLe.length > 0) ? res.phimLe : chieuRap1;
            var phimBoHan = res.phimBoHan || [];
            var phimBoTrung = res.phimBoTrung || [];
            var auMy = res.auMy || [];
            var hoatHinh = res.hoatHinh || [];
            var vietNam = res.vietNam || [];
            var rankPack = res.rankings || { trending: null, top: null };

            var basePool = dedupe([
                chieuRap1, chieuRap2, phimLe, auMy, vietNam,
                thuyetMinh, longTieng, longTiengLe, longTiengHH, phimBoHan, phimBoTrung, hoatHinh, moi1
            ]);

            resolveTmdbMatches(basePool, rankPack.trending, rankPack.top, function (tmdbMatched) {
                var pool = dedupe([tmdbMatched, basePool]);
                var topWeek = buildTopWeekList(pool);

                // Dedicated Phim Chiếu Rạp row ranked with newest & biggest hits up front
                var chieuRapPool = dedupe([chieuRap1, chieuRap2]);
                for (var t = 0; t < tmdbMatched.length; t++) {
                    if (tmdbMatched[t].chieurap) chieuRapPool = dedupe([[tmdbMatched[t]], chieuRapPool]);
                }
                var chieuRap = chieuRapPool.slice().sort(function (a, b) {
                    return popularityScore(b) - popularityScore(a);
                }).slice(0, 20);

                // Hero carousel: top 6 trending/box-office hits with valid backdrops
                var heroList = [];
                for (var h = 0; h < topWeek.length && heroList.length < 6; h++) {
                    if (topWeek[h].thumb_url || topWeek[h].poster_url) {
                        heroList.push(topWeek[h]);
                    }
                }
                if (heroList.length === 0) heroList = topWeek.slice(0, 6);

                // Mix narrated (thuyết minh) and dubbed (lồng tiếng) titles alternately for the hub row
                var dubbed = [];
                var mixSrc = [thuyetMinh, longTiengLe, longTieng];
                for (var mi = 0; mi < 20 && dubbed.length < 20; mi++) {
                    for (var ms = 0; ms < mixSrc.length; ms++) if (mixSrc[ms][mi]) dubbed.push(mixSrc[ms][mi]);
                }
                dubbed = dedupe([dubbed]).slice(0, 20);

                var homeData = {
                    pool: pool,
                    heroList: heroList,
                    top10: topWeek,
                    topWeek: topWeek,
                    chieuRap: chieuRap,
                    moiCapNhat: moi1,
                    dubbed: dubbed,
                    thuyetMinh: thuyetMinh,
                    longTiengLe: longTiengLe,
                    longTiengBo: longTieng,
                    longTiengHH: longTiengHH,
                    phimLe: phimLe,
                    phimBoHan: phimBoHan,
                    phimBoTrung: phimBoTrung,
                    auMy: auMy,
                    hoatHinh: hoatHinh,
                    vietNam: vietNam,
                    updatedAt: Date.now()
                };

                if (topWeek.length > 0) {
                    saveCachedHomeData(homeData);
                }
                cb(homeData);
            });
        });
    }

    var bgRefreshRunning = false;
    function fetchHomeData(cb, onRefresh) {
        var cached = getCachedHomeData();

        // Stale-while-revalidate mode when caller supplies onRefresh callback
        if (typeof onRefresh === 'function') {
            if (cached) {
                setTimeout(function () { cb(cached.data, { fromCache: true }); }, 0);
                if (!bgRefreshRunning) {
                    bgRefreshRunning = true;
                    fetchHomeDataFresh(function (fresh) {
                        bgRefreshRunning = false;
                        if (fresh && fresh.pool && fresh.pool.length > 0) {
                            onRefresh(fresh);
                        }
                    });
                }
                return;
            }
            fetchHomeDataFresh(function (fresh) {
                cb(fresh, { fromCache: false });
            });
            return;
        }

        // Backwards-compatible single-callback mode: serve fresh cache immediately (<50ms)
        if (cached && cached.isFresh) {
            setTimeout(function () { cb(cached.data); }, 0);
            if (cached.ageMs > HOME_BG_REFRESH_AFTER && !bgRefreshRunning) {
                bgRefreshRunning = true;
                fetchHomeDataFresh(function () { bgRefreshRunning = false; });
            }
            return;
        }

        fetchHomeDataFresh(function (fresh) {
            if ((!fresh || !fresh.pool || fresh.pool.length === 0) && cached) {
                cb(cached.data);
                return;
            }
            cb(fresh);
        });
    }

    // Legacy fallback helper kept for backwards compatibility (NguonC currently removed direct m3u8)
    function fetchNguonCFallback(movieName, epSlug, cb) {
        if (!movieName) return cb(null);
        var url = NGUONC_BASE + '/films/search?keyword=' + encodeURIComponent(movieName);
        xhrJson(url, function (err, data) {
            if (err || !data || !Array.isArray(data.items) || !data.items.length) return cb(null);
            var slug = data.items[0].slug;
            if (!slug) return cb(null);
            xhrJson(NGUONC_BASE + '/film/' + encodeURIComponent(slug), function (err2, d2) {
                if (err2 || !d2 || !d2.movie || !Array.isArray(d2.movie.episodes)) return cb(null);
                var eps = d2.movie.episodes[0] && d2.movie.episodes[0].items;
                if (!Array.isArray(eps) || !eps.length) return cb(null);
                for (var i = 0; i < eps.length; i++) {
                    if (eps[i] && eps[i].slug === epSlug && isValidStreamUrl(eps[i].m3u8)) {
                        return cb(eps[i].m3u8);
                    }
                }
                cb(isValidStreamUrl(eps[0] && eps[0].m3u8) ? eps[0].m3u8 : null);
            }, { skipCache: true, timeout: 4000 });
        }, { skipCache: true, timeout: 4000 });
    }

    return {
        imgUrl: imgUrl,
        rawImgUrl: rawImgUrl,
        fastPosterUrl: fastPosterUrl,
        fastBackdropUrl: fastBackdropUrl,
        parseLangFlags: parseLangFlags,
        getTmdbScore: getTmdbScore,
        getTmdbVotes: getTmdbVotes,
        bayesianScore: bayesianScore,
        popularityScore: popularityScore,
        getCachedHomeData: getCachedHomeData,
        fetchHomeData: fetchHomeData,
        fetchByFilter: fetchByFilter,
        fetchDetail: fetchDetail,
        fetchFreshDetail: fetchFreshDetail,
        prefetchDetail: prefetchDetail,
        searchMovies: searchMovies,
        fetchList: fetchList,
        fetchNguonCFallback: fetchNguonCFallback,
        fetchExtraRows: fetchExtraRows,
        fetchCatalogs: fetchCatalogs
    };
})();
