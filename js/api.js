/* TanTV API Client — Direct KKPhim (phimapi.com) + NguonC Fallback — Pure ES5 */
var TPApi = (function () {
    'use strict';

    var BASE = 'https://phimapi.com';
    var IMG_CDN = 'https://phimimg.com/';
    var NGUONC_BASE = 'https://phim.nguonc.com/api';
    var CACHE_TTL = 5 * 60 * 1000;
    var cache = {};

    function imgUrl(raw) {
        if (!raw) return '';
        var s = String(raw);
        if (s.indexOf('http://') === 0 || s.indexOf('https://') === 0) return s;
        if (s.charAt(0) === '/') s = s.slice(1);
        return IMG_CDN + s;
    }

    function parseLangFlags(langStr) {
        var raw = String(langStr || '');
        var low = raw.toLowerCase();
        var hasTM = low.indexOf('thuyết minh') !== -1 || low.indexOf('thuyet minh') !== -1 || low.indexOf('tm') !== -1;
        var hasLT = low.indexOf('lồng tiếng') !== -1 || low.indexOf('long tieng') !== -1 || low.indexOf('lt') !== -1;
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

    // Bayesian weighted score (prevents 1-vote 10/10 noise from beating real top movies)
    function bayesianScore(item) {
        var R = getTmdbScore(item);
        var v = getTmdbVotes(item);
        if (R <= 0 || v <= 0) return 5.5;
        var m = 25;
        var C = 6.5;
        return ((v / (v + m)) * R) + ((m / (v + m)) * C);
    }

    function normalizeItem(it) {
        if (!it) return null;
        return {
            slug: it.slug || '',
            name: it.name || '',
            origin_name: it.origin_name || '',
            poster_url: imgUrl(it.poster_url || it.thumb_url),
            thumb_url: imgUrl(it.thumb_url || it.poster_url),
            year: it.year || '',
            lang: it.lang || 'Vietsub',
            quality: it.quality || 'HD',
            type: it.type || '',
            time: it.time || '',
            chieurap: !!it.chieurap,
            episode_current: it.episode_current || '',
            tmdb: it.tmdb || null,
            category: Array.isArray(it.category) ? it.category : [],
            country: Array.isArray(it.country) ? it.country : []
        };
    }

    function xhrJson(url, cb, skipCache) {
        var now = Date.now();
        if (!skipCache && cache[url] && (now - cache[url].ts < CACHE_TTL)) {
            setTimeout(function () { cb(null, cache[url].data); }, 0);
            return;
        }
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.timeout = 12000;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status >= 200 && xhr.status < 300) {
                try {
                    var data = JSON.parse(xhr.responseText);
                    cache[url] = { ts: Date.now(), data: data };
                    cb(null, data);
                } catch (e) {
                    cb(new Error('JSON parse error'));
                }
            } else {
                cb(new Error('HTTP ' + xhr.status));
            }
        };
        xhr.onerror = function () { cb(new Error('Network error')); };
        xhr.ontimeout = function () { cb(new Error('Request timeout')); };
        xhr.send();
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

    function fetchList(endpoint, params, cb) {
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
        });
    }

    function fetchDetail(slug, cb) {
        var url = BASE + '/phim/' + encodeURIComponent(slug);
        xhrJson(url, function (err, data) {
            if (err || !data || !data.movie) return cb(err || new Error('Không tìm thấy phim'), null);
            var m = data.movie;
            var movie = normalizeItem(m);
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
                var sdata = Array.isArray(srv.server_data) ? srv.server_data : [];
                for (var j = 0; j < sdata.length; j++) {
                    if (sdata[j] && sdata[j].link_m3u8) {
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
            cb(null, { movie: movie, servers: servers });
        });
    }

    function searchMovies(keyword, cb) {
        var url = BASE + '/v1/api/tim-kiem?keyword=' + encodeURIComponent(keyword) + '&limit=24';
        xhrJson(url, function (err, data) {
            if (err) return cb(err, []);
            cb(null, extractItems(data));
        });
    }

    function fetchByFilter(opts, cb) {
        var typePath = '/v1/api/danh-sach/' + (opts.typeSlug || 'phim-le');
        var params = {
            page: opts.page || 1,
            limit: opts.limit || 24,
            sort_field: opts.sortField || 'modified.time',
            sort_type: 'desc'
        };
        if (opts.lang) params.sort_lang = opts.lang;
        if (opts.country) params.country = opts.country;
        if (opts.category) params.category = opts.category;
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
                results[key] = err ? [] : val;
                remaining--;
                if (remaining === 0) done(results);
            });
        });
    }

    // Deduplicate & sort top rated with Bayesian weighting
    function dedupe(lists) {
        var seen = {};
        var out = [];
        for (var i = 0; i < lists.length; i++) {
            var arr = lists[i] || [];
            for (var j = 0; j < arr.length; j++) {
                if (arr[j] && arr[j].slug && !seen[arr[j].slug]) {
                    seen[arr[j].slug] = true;
                    out.push(arr[j]);
                }
            }
        }
        return out;
    }

    function fetchHomeData(cb) {
        parallel({
            moi1: function (next) { fetchList('/danh-sach/phim-moi-cap-nhat-v3', { page: 1 }, next); },
            moi2: function (next) { fetchList('/danh-sach/phim-moi-cap-nhat-v3', { page: 2 }, next); },
            thuyetMinh: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 20, sort_lang: 'thuyet-minh' }, next); },
            longTieng: function (next) { fetchList('/v1/api/danh-sach/phim-bo', { page: 1, limit: 20, sort_lang: 'long-tieng' }, next); },
            phimLe: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 20 }, next); },
            phimBoHan: function (next) { fetchList('/v1/api/danh-sach/phim-bo', { page: 1, limit: 20, country: 'han-quoc' }, next); },
            phimBoTrung: function (next) { fetchList('/v1/api/danh-sach/phim-bo', { page: 1, limit: 20, country: 'trung-quoc' }, next); },
            auMy: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 20, country: 'au-my' }, next); },
            hoatHinh: function (next) { fetchList('/v1/api/danh-sach/hoat-hinh', { page: 1, limit: 20 }, next); },
            vietNam: function (next) { fetchList('/v1/api/danh-sach/phim-le', { page: 1, limit: 16, country: 'viet-nam' }, next); }
        }, function (res) {
            var pool = dedupe([
                res.phimLe, res.thuyetMinh, res.longTieng, res.phimBoHan,
                res.phimBoTrung, res.auMy, res.hoatHinh, res.vietNam, res.moi1, res.moi2
            ]);

            // Build Top 10 Ranked using Bayesian TMDB score
            var topRated = pool.slice().sort(function (a, b) {
                return bayesianScore(b) - bayesianScore(a);
            }).slice(0, 10);

            // Combine Thuyết Minh + Lồng Tiếng row
            var dubbed = dedupe([res.thuyetMinh, res.longTieng]).slice(0, 20);

            cb({
                pool: pool,
                heroList: topRated.slice(0, 6),
                top10: topRated,
                moiCapNhat: res.moi1,
                dubbed: dubbed,
                phimLe: res.phimLe,
                phimBoHan: res.phimBoHan,
                phimBoTrung: res.phimBoTrung,
                auMy: res.auMy,
                hoatHinh: res.hoatHinh,
                vietNam: res.vietNam
            });
        });
    }

    // Fallback stream search via NguonC if a KKPhim m3u8 fails
    function fetchNguonCFallback(movieName, epSlug, cb) {
        var url = NGUONC_BASE + '/films/search?keyword=' + encodeURIComponent(movieName);
        xhrJson(url, function (err, data) {
            if (err || !data || !Array.isArray(data.items) || !data.items.length) return cb(null);
            var slug = data.items[0].slug;
            xhrJson(NGUONC_BASE + '/film/' + encodeURIComponent(slug), function (err2, d2) {
                if (err2 || !d2 || !d2.movie || !Array.isArray(d2.movie.episodes)) return cb(null);
                var eps = d2.movie.episodes[0] && d2.movie.episodes[0].items;
                if (!Array.isArray(eps) || !eps.length) return cb(null);
                for (var i = 0; i < eps.length; i++) {
                    if (eps[i].slug === epSlug && eps[i].embed) {
                        return cb(eps[i].m3u8 || null);
                    }
                }
                cb(eps[0].m3u8 || null);
            }, true);
        }, true);
    }

    return {
        imgUrl: imgUrl,
        parseLangFlags: parseLangFlags,
        getTmdbScore: getTmdbScore,
        getTmdbVotes: getTmdbVotes,
        bayesianScore: bayesianScore,
        fetchHomeData: fetchHomeData,
        fetchByFilter: fetchByFilter,
        fetchDetail: fetchDetail,
        searchMovies: searchMovies,
        fetchList: fetchList,
        fetchNguonCFallback: fetchNguonCFallback
    };
})();
