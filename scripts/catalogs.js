#!/usr/bin/env node
/**
 * "Phim Netflix / Disney+ / HBO Max / Apple TV+ / Prime Video" rows (run by CI, published with the web):
 *   1. read the public title lists (metadata only) of each platform from the Stremio "Streaming
 *      Catalogs" add-on (config/sources.json -> catalogs)
 *   2. find each title in KKPhim by name and keep it only when the IMDb id matches (newest season
 *      for series)
 *   -> data/catalogs.json (rows for the app) and data/catalog-cache.json (lookup cache, re-used on the
 *      next run so KKPhim is not searched again for titles already resolved)
 *
 *   node scripts/catalogs.js [outDir]   (default dist/web/data)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = process.argv[2] || path.join(ROOT, 'dist/web/data');
const SRC = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/sources.json'), 'utf8'));
const CFG = SRC.catalogs || {};
const KK = ((SRC.kkphim || {}).api || 'https://phimapi.com').replace(/\/+$/, '');
const SITE = process.env.SITE_BASE || 'https://tantv.tannc28-bot-personal.workers.dev/';
const PER_TYPE = CFG.perType || 30;
const MAX_ROW = CFG.maxPerPlatform || 24;
const NEG_TTL = 7 * 86400000;     // retry titles not found on KKPhim after a week
const POS_TTL = 3 * 86400000;     // refresh found titles (new seasons / episodes) every 3 days
const KEEP = ['name', 'slug', 'origin_name', 'poster_url', 'thumb_url', 'year', 'lang', 'quality',
    'episode_current', 'tmdb', 'imdb', 'category', 'country', 'type', 'time', 'chieurap'];

async function getJson(url, timeoutMs) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), timeoutMs || 15000);
    try {
        const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (TanTV CI)' }, signal: ctl.signal });
        if (!res.ok) throw new Error(res.status + ' ' + url);
        return await res.json();
    } finally {
        clearTimeout(t);
    }
}

function slim(it) {
    const o = {};
    for (const k of KEEP) if (it[k] !== undefined) o[k] = it[k];
    return o;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failures = 0;

async function lookup(meta) {
    let data = null;
    for (let attempt = 0; attempt < 3 && !data; attempt++) {
        try {
            data = await getJson(KK + '/v1/api/tim-kiem?keyword=' + encodeURIComponent(meta.name) + '&limit=20', 12000);
        } catch (e) {
            if (attempt === 2) { failures++; throw e; }
            await sleep(1500 * (attempt + 1)); // KKPhim rate-limits bursts
        }
    }
    await sleep(250);
    const items = ((data && data.data) || {}).items || [];
    let best = null;
    for (const it of items) {
        if (!it.imdb || it.imdb.id !== meta.id) continue;
        if (!best || (parseInt(it.year, 10) || 0) > (parseInt(best.year, 10) || 0)) best = it;
    }
    return best ? slim(best) : null;
}

async function pool(tasks, n) {
    let i = 0;
    async function worker() {
        while (i < tasks.length) { const t = tasks[i++]; await t(); }
    }
    await Promise.all(Array.from({ length: n }, worker));
}

(async () => {
    let cache = {};
    try {
        cache = await getJson(SITE + 'data/catalog-cache.json?t=' + Date.now(), 15000);
    } catch (e) {
        console.warn('no previous catalog cache:', e.message);
    }
    const now = Date.now();
    const platforms = [];
    let searched = 0;
    for (const p of CFG.platforms || []) {
        const lists = [];
        for (const type of ['movie', 'series']) {
            try {
                const d = await getJson(CFG.addon.replace(/\/+$/, '') + '/catalog/' + type + '/' + p.id + '.json', 20000);
                lists.push((d.metas || []).filter((m) => /^tt\d+$/.test(m.id || '') && m.name).slice(0, PER_TYPE));
            } catch (e) {
                console.warn('catalog', p.id, type, 'failed:', e.message);
                lists.push([]);
            }
        }
        // interleave movies and series so the row mixes both
        const metas = [];
        for (let k = 0; k < PER_TYPE; k++) for (const l of lists) if (l[k]) metas.push(l[k]);

        const tasks = metas.map((m) => async () => {
            const c = cache[m.id];
            if (c && now - c.ts < (c.item ? POS_TTL : NEG_TTL)) return;
            searched++;
            try {
                cache[m.id] = { ts: now, item: await lookup(m) };
            } catch (e) {
                /* keep the old entry; try again next run */
            }
        });
        await pool(tasks, 2);

        const items = [];
        const seen = {};
        for (const m of metas) {
            const it = cache[m.id] && cache[m.id].item;
            if (it && !seen[it.slug]) {
                seen[it.slug] = true;
                items.push(it);
            }
            if (items.length >= MAX_ROW) break;
        }
        console.log('catalog', p.name, metas.length, 'titles ->', items.length, 'on KKPhim');
        platforms.push({ id: p.id, name: p.name, items });
    }
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(path.join(OUT_DIR, 'catalogs.json'), JSON.stringify({ updated: new Date().toISOString(), platforms }));
    fs.writeFileSync(path.join(OUT_DIR, 'catalog-cache.json'), JSON.stringify(cache));
    console.log('catalogs.json written,', searched, 'KKPhim searches,', failures, 'failed');
})().catch((e) => {
    console.error(e);
    process.exit(0); // never fail the build because of catalog data
});
