/* TanTV TV Guide (lịch phát sóng) + Xem lại (official news replays) + YouTube overlay — Pure ES5
 *
 * data/epg.json and data/replays.json are produced by CI (scripts/tvguide.js) and published on
 * GitHub Pages: open-epg.com programme guide + bulletins from the stations' official YouTube
 * channels (VTV24, HTV Tin Tức, Đài Hà Nội).
 */
var TPGuide = (function () {
    'use strict';

    var CACHE_KEY = 'tantv.tvguide.v1';
    var TTL = 2 * 60 * 60 * 1000;
    var B = window.TANTV_BUILD || {};
    var BASE = (B.otaBase || 'https://tannc28.github.io/TanTV/') + 'data/';

    var epg = null;      // { alias: {normKey: channelId}, ch: {channelId: [[startSec, endSec, title], ...]} }
    var replays = [];    // [{ id, title, channel, station, published, thumb }]
    var loadedTs = 0;
    var loading = false;
    var waiters = [];
    var videoOpen = false;

    // Must stay identical to normKey() in scripts/tvguide.js
    function normKey(s) {
        var x = String(s || '').toLowerCase();
        x = x.replace(/@.*$/, '').replace(/\.vn$/, '');
        x = x.replace(/đ/g, 'd');
        if (x.normalize) x = x.normalize('NFD').replace(/[̀-ͯ]/g, '');
        x = x.replace(/[^a-z0-9]/g, '');
        x = x.replace(/(fhd|hd|sd)$/, '');
        x = x.replace(/tv(?=\d|$)/g, '');
        return x;
    }

    (function readCache() {
        try {
            var c = JSON.parse(localStorage.getItem(CACHE_KEY) || 'null');
            if (c && c.epg) {
                epg = c.epg;
                replays = c.replays || [];
                loadedTs = c.ts || 0;
            }
        } catch (e) {}
    })();

    function getJson(url, cb) {
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.timeout = 15000;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            var data = null;
            if (xhr.status === 200) {
                try { data = JSON.parse(xhr.responseText); } catch (e) {}
            }
            cb(data);
        };
        xhr.onerror = xhr.ontimeout = function () { cb(null); };
        xhr.send();
    }

    function load(cb) {
        if (epg && Date.now() - loadedTs < TTL) {
            if (cb) setTimeout(cb, 0);
            return;
        }
        if (cb) waiters.push(cb);
        if (loading) return;
        loading = true;
        var t = Date.now();
        getJson(BASE + 'epg.json?t=' + t, function (e) {
            getJson(BASE + 'replays.json?t=' + t, function (r) {
                loading = false;
                if (e && e.ch) {
                    epg = e;
                    loadedTs = Date.now();
                }
                if (r && r.items) replays = r.items;
                try {
                    localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: loadedTs, epg: epg, replays: replays }));
                } catch (e2) {}
                var w = waiters;
                waiters = [];
                for (var i = 0; i < w.length; i++) w[i]();
            });
        });
    }

    function programmes(ch) {
        if (!epg || !ch) return [];
        var keys = [normKey(ch.id), normKey(ch.tvgId), normKey(ch.name)];
        for (var i = 0; i < keys.length; i++) {
            var id = keys[i] && epg.alias[keys[i]];
            if (id && epg.ch[id]) return epg.ch[id];
        }
        return [];
    }

    function toProg(p) {
        return p ? { start: p[0] * 1000, end: p[1] * 1000, title: p[2] } : null;
    }

    function nowNext(ch) {
        var list = programmes(ch);
        var now = Date.now() / 1000;
        for (var i = 0; i < list.length; i++) {
            if (list[i][0] <= now && now < list[i][1]) return { now: toProg(list[i]), next: toProg(list[i + 1]) };
            if (list[i][0] > now) return { now: null, next: toProg(list[i]) };
        }
        return { now: null, next: null };
    }

    // Programmes of the last ~16h and the next ~24h, with the index of the one on air
    function schedule(ch) {
        var list = programmes(ch);
        var now = Date.now() / 1000;
        var out = [];
        var current = -1;
        for (var i = 0; i < list.length; i++) {
            var p = toProg(list[i]);
            p.past = list[i][1] <= now;
            p.onAir = list[i][0] <= now && now < list[i][1];
            if (p.onAir) current = out.length;
            p.replay = p.past ? findReplay(ch, p) : null;
            out.push(p);
        }
        if (current < 0) {
            for (var j = 0; j < out.length; j++) {
                if (!out[j].past) { current = j; break; }
            }
        }
        return { items: out, current: Math.max(0, current) };
    }

    function stationOf(ch) {
        var n = String((ch && ch.name) || '').toLowerCase();
        if (/^vtv/.test(n)) return 'VTV';
        if (/^htv/.test(n)) return 'HTV';
        if (/h[aà] n[oộ]i|hanoi/.test(n)) return 'HANOI';
        return '';
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    // Match an aired news programme to an official upload of the same day and time of day
    function findReplay(ch, prog) {
        var station = stationOf(ch);
        if (!station || !/th[oờ]i s[uự]|b[aả]n tin|tin t[uứ]c|60 gi[aâ]y/i.test(prog.title)) return null;
        var d = new Date(prog.start);
        var dd = pad2(d.getDate()) + '/' + pad2(d.getMonth() + 1);
        var d2 = d.getDate() + '/' + pad2(d.getMonth() + 1);
        var h = d.getHours();
        var part = h < 10 ? /s[aá]ng/i : h < 15 ? /tr[uư]a/i : h < 18 ? /chi[eề]u/i : /t[oố]i|20g|19h|20h/i;
        var best = null;
        var bestScore = 0;
        for (var i = 0; i < replays.length; i++) {
            var r = replays[i];
            if (r.station !== station) continue;
            var t = r.title;
            if (t.indexOf(dd) === -1 && t.indexOf(d2 + '/') === -1 && t.indexOf(' ' + d2) === -1) continue;
            var score = 1 + (part.test(t) ? 2 : 0) + (/th[oờ]i s[uự]/i.test(t) ? 1 : 0);
            if (score > bestScore) { best = r; bestScore = score; }
        }
        return best;
    }

    function latestReplays(limit) {
        return replays.slice(0, limit || 30);
    }

    // ---------- Full-screen YouTube player (official videos only) ----------
    function openVideo(video) {
        if (!video || !video.id) return;
        closeVideo();
        var ov = document.createElement('div');
        ov.id = 'video-overlay';
        ov.innerHTML = '<iframe src="https://www.youtube-nocookie.com/embed/' + encodeURIComponent(video.id) +
            '?autoplay=1&rel=0&modestbranding=1&playsinline=1" allow="autoplay; encrypted-media; fullscreen" allowfullscreen></iframe>' +
            '<div class="video-overlay-hint"><span class="kbd">BACK</span> Đóng</div>';
        document.body.appendChild(ov);
        videoOpen = true;
    }

    function closeVideo() {
        var ov = document.getElementById('video-overlay');
        if (ov) ov.parentNode.removeChild(ov);
        videoOpen = false;
    }

    function fmtHm(ms) {
        var d = new Date(ms);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    return {
        load: load,
        nowNext: nowNext,
        schedule: schedule,
        findReplay: findReplay,
        latestReplays: latestReplays,
        openVideo: openVideo,
        closeVideo: closeVideo,
        isVideoOpen: function () { return videoOpen; },
        fmtHm: fmtHm,
        normKey: normKey
    };
})();
