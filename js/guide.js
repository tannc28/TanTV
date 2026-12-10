/* TanTV TV Guide (lịch phát sóng) + catch-up ("xem lại") — Pure ES5
 *
 * data/epg.json is produced by CI (scripts/tvguide.js) from open-epg.com and published on GitHub
 * Cloudflare. "Xem lại" uses the standard m3u catch-up attributes of a channel (catchup,
 * catchup-source, catchup-days): only playlists whose streams keep an archive provide them.
 */
var TPGuide = (function () {
    'use strict';

    var CACHE_KEY = 'tantv.tvguide.v1';
    var TTL = 2 * 60 * 60 * 1000;
    var B = window.TANTV_BUILD || {};
    var BASE = (B.otaBase || 'https://tantv.tannc28-bot-personal.workers.dev/') + 'data/';

    var epg = null;      // { alias: {normKey: channelId}, ch: {channelId: [[startSec, endSec, title], ...]} }
    var loadedTs = 0;
    var loading = false;
    var waiters = [];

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
            loading = false;
            if (e && e.ch) {
                epg = e;
                loadedTs = Date.now();
            }
            try {
                localStorage.setItem(CACHE_KEY, JSON.stringify({ ts: loadedTs, epg: epg }));
            } catch (e2) {}
            var w = waiters;
            waiters = [];
            for (var i = 0; i < w.length; i++) w[i]();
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
            p.catchupUrl = p.past ? catchupUrl(ch, p) : '';
            out.push(p);
        }
        if (current < 0) {
            for (var j = 0; j < out.length; j++) {
                if (!out[j].past) { current = j; break; }
            }
        }
        return { items: out, current: Math.max(0, current) };
    }

    function pad2(n) { return (n < 10 ? '0' : '') + n; }

    /* Build the archive URL of an aired programme from the channel's catch-up attributes.
     * Supports catchup-source templates ({utc} {utcend} {lutc} {duration} {offset} {Y}{m}{d}{H}{M}{S}
     * and ${start} ${end} ${now} ${timestamp} ${duration} ${offset}), "append", "shift"/"default"
     * (?utc=&lutc=) and "flussonic" (index-<start>-<duration>.m3u8). Empty when not available. */
    function catchupUrl(ch, prog) {
        if (!ch || !prog) return '';
        var type = String(ch.catchup || '').toLowerCase();
        var src = ch.catchupSource || '';
        if (!type && !src) return '';
        var days = ch.catchupDays || 7;
        var nowMs = Date.now();
        if (prog.end > nowMs || nowMs - prog.start > days * 86400000) return '';
        var s = Math.floor(prog.start / 1000);
        var e = Math.floor(prog.end / 1000);
        var now = Math.floor(nowMs / 1000);
        var d = new Date(prog.start);
        function fill(t) {
            return String(t)
                .replace(/\$\{start\}|\{utc\}|\{start\}/g, s)
                .replace(/\$\{end\}|\{utcend\}|\{end\}/g, e)
                .replace(/\$\{now\}|\$\{timestamp\}|\{lutc\}|\{now\}/g, now)
                .replace(/\$\{duration\}|\{duration\}/g, e - s)
                .replace(/\$\{offset\}|\{offset\}/g, now - s)
                .replace(/\{Y\}/g, d.getFullYear()).replace(/\{m\}/g, pad2(d.getMonth() + 1)).replace(/\{d\}/g, pad2(d.getDate()))
                .replace(/\{H\}/g, pad2(d.getHours())).replace(/\{M\}/g, pad2(d.getMinutes())).replace(/\{S\}/g, pad2(d.getSeconds()));
        }
        if (type === 'flussonic' || type === 'flussonic-hls' || type === 'fs') {
            var mf = /^(.*\/)(index|mono|video)(\.m3u8.*)$/.exec(ch.url || '');
            return mf ? (mf[1] + mf[2] + '-' + s + '-' + (e - s) + mf[3]) : '';
        }
        if (src) return /^https?:\/\//i.test(src) ? fill(src) : (ch.url + fill(src));
        if (type === 'shift' || type === 'timeshift' || type === 'default') {
            return ch.url + (ch.url.indexOf('?') >= 0 ? '&' : '?') + 'utc=' + s + '&lutc=' + now;
        }
        return '';
    }

    function fmtHm(ms) {
        var d = new Date(ms);
        return pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    }

    return {
        load: load,
        nowNext: nowNext,
        schedule: schedule,
        catchupUrl: catchupUrl,
        fmtHm: fmtHm,
        normKey: normKey
    };
})();
