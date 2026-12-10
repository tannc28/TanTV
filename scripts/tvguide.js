#!/usr/bin/env node
/**
 * TV guide + "xem lại" data for the app (run by CI every few hours, published on GitHub Pages):
 *   data/epg.json      programme guide for Vietnamese channels from open-epg.com (XMLTV)
 *   data/replays.json  news bulletins uploaded by the stations' OFFICIAL YouTube channels
 *                      (VTV24, HTV Tin Tức, Hà Nội…). YouTube RSS only lists the latest 15
 *                      videos, so the previously published list is merged in and kept ~14 days.
 * Sources are configured in config/sources.json ("tv").
 *
 *   node scripts/tvguide.js [outDir]   (default dist/web/data)
 */
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = process.argv[2] || path.join(ROOT, 'dist/web/data');
const tv = (JSON.parse(fs.readFileSync(path.join(ROOT, 'config/sources.json'), 'utf8')).tv) || {};
const PAGES = process.env.PAGES_BASE || 'https://tannc28.github.io/TanTV/';
const KEEP_REPLAYS_DAYS = 14;

// Must stay identical to normKey() in js/guide.js
function normKey(s) {
    let x = String(s || '').toLowerCase();
    x = x.replace(/@.*$/, '').replace(/\.vn$/, '');
    x = x.replace(/đ/g, 'd');
    if (x.normalize) x = x.normalize('NFD').replace(/[̀-ͯ]/g, '');
    x = x.replace(/[^a-z0-9]/g, '');
    x = x.replace(/(fhd|hd|sd)$/, '');
    x = x.replace(/tv(?=\d|$)/g, '');
    return x;
}

async function fetchBuf(url) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (TanTV CI)' } });
    if (!res.ok) throw new Error(res.status + ' ' + url);
    return Buffer.from(await res.arrayBuffer());
}

function decodeXml(s) {
    return String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
        .replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}

// "20261209120000 +0000" -> epoch seconds
function xmltvTime(s) {
    const m = /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-])(\d{2})(\d{2})/.exec(s || '');
    if (!m) return 0;
    const utc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5], +m[6]);
    const off = (m[7] === '-' ? -1 : 1) * ((+m[8]) * 60 + (+m[9])) * 60000;
    return Math.round((utc - off) / 1000);
}

async function buildEpg() {
    const url = tv.epgUrl || 'https://www.open-epg.com/files/vietnam.xml.gz';
    let buf = await fetchBuf(url);
    if (buf[0] === 0x1f && buf[1] === 0x8b) buf = zlib.gunzipSync(buf);
    const xml = buf.toString('utf8');

    const alias = {};
    const chRe = /<channel id="([^"]+)">([\s\S]*?)<\/channel>/g;
    let m;
    while ((m = chRe.exec(xml))) {
        const id = m[1];
        alias[normKey(id)] = id;
        const names = m[2].match(/<display-name[^>]*>([^<]*)<\/display-name>/g) || [];
        for (const n of names) {
            const k = normKey(decodeXml(n.replace(/<[^>]+>/g, '')));
            if (k && !alias[k]) alias[k] = id;
        }
    }
    for (const k of Object.keys(tv.epgAliases || {})) alias[normKey(k)] = tv.epgAliases[k];

    // Only keep channels that exist in our IPTV playlists (keeps the file small for TVs)
    const wanted = {};
    const iptv = (JSON.parse(fs.readFileSync(path.join(ROOT, 'config/sources.json'), 'utf8')).iptv) || {};
    for (const pl of iptv.playlists || []) {
        try {
            const text = (await fetchBuf(pl)).toString('utf8');
            const re = /tvg-id="([^"]*)"[^\n]*,([^\n]*)/g;
            let t;
            while ((t = re.exec(text))) {
                for (const k of [normKey(t[1]), normKey(t[2])]) if (alias[k]) wanted[alias[k]] = true;
            }
        } catch (e) {
            console.warn('playlist', pl, 'failed:', e.message);
        }
    }
    const filterOn = Object.keys(wanted).length > 0;
    const now = Date.now() / 1000;
    const from = now - 16 * 3600;
    const to = now + 24 * 3600;
    const ch = {};
    const pRe = /<programme start="([^"]+)" stop="([^"]+)" channel="([^"]+)">([\s\S]*?)<\/programme>/g;
    let count = 0;
    while ((m = pRe.exec(xml))) {
        const s = xmltvTime(m[1]);
        const e = xmltvTime(m[2]);
        if (!s || e < from || s > to || (filterOn && !wanted[m[3]])) continue;
        const title = decodeXml((/<title[^>]*>([^<]*)<\/title>/.exec(m[4]) || [])[1] || '').trim();
        if (!title) continue;
        (ch[m[3]] = ch[m[3]] || []).push([s, e, title]);
        count++;
    }
    for (const id of Object.keys(ch)) ch[id].sort((a, b) => a[0] - b[0]);
    for (const k of Object.keys(alias)) if (!ch[alias[k]]) delete alias[k];
    console.log('epg:', Object.keys(ch).length, 'channels,', count, 'programmes');
    return { updated: new Date().toISOString(), alias, ch };
}

async function buildReplays() {
    let prev = [];
    try {
        prev = JSON.parse((await fetchBuf(PAGES + 'data/replays.json?t=' + Date.now())).toString('utf8')).items || [];
    } catch (e) {
        console.warn('no previous replays.json:', e.message);
    }
    const byId = {};
    for (const r of prev) byId[r.id] = r;
    for (const c of tv.replayChannels || []) {
        try {
            const xml = (await fetchBuf('https://www.youtube.com/feeds/videos.xml?channel_id=' + encodeURIComponent(c.id))).toString('utf8');
            const re = new RegExp(c.titlePattern || 'thời sự', 'i');
            let n = 0;
            for (const e of xml.split('<entry>').slice(1)) {
                const id = (/<yt:videoId>([^<]+)<\/yt:videoId>/.exec(e) || [])[1];
                const title = decodeXml((/<title>([^<]*)<\/title>/.exec(e) || [])[1]);
                const published = (/<published>([^<]+)<\/published>/.exec(e) || [])[1] || '';
                if (!id || !re.test(title)) continue;
                byId[id] = { id, title, channel: c.name, station: c.station, published, thumb: 'https://i.ytimg.com/vi/' + id + '/hqdefault.jpg' };
                n++;
            }
            console.log('replays', c.name, n, 'new/updated');
        } catch (e) {
            console.warn('replays', c.name, 'failed:', e.message);
        }
    }
    const cutoff = new Date(Date.now() - KEEP_REPLAYS_DAYS * 86400000).toISOString();
    const items = Object.keys(byId).map((k) => byId[k]).filter((r) => r.published >= cutoff)
        .sort((a, b) => b.published.localeCompare(a.published));
    console.log('replays total:', items.length);
    return { updated: new Date().toISOString(), items };
}

(async () => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    try {
        fs.writeFileSync(path.join(OUT_DIR, 'epg.json'), JSON.stringify(await buildEpg()));
    } catch (e) {
        console.warn('EPG failed:', e.message);
    }
    try {
        fs.writeFileSync(path.join(OUT_DIR, 'replays.json'), JSON.stringify(await buildReplays()));
    } catch (e) {
        console.warn('Replays failed:', e.message);
    }
})();
