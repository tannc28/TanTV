#!/usr/bin/env node
/**
 * Builds data/football.json for the "Bóng đá" page (run by CI, published on Cloudflare (Worker "tantv")):
 *   - fixtures & results from ESPN's public scoreboard API (no key) for the main leagues
 * Running server-side avoids CORS/geo issues on TVs and browsers. Leagues are listed in
 * config/sources.json ("football") so they can be changed without code changes.
 *
 *   node scripts/football.js [outFile]   (default dist/web/data/football.json)
 */
'use strict';
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const OUT = process.argv[2] || path.join(ROOT, 'dist/web/data/football.json');
const cfg = (JSON.parse(fs.readFileSync(path.join(ROOT, 'config/sources.json'), 'utf8')).football) || {};

const LEAGUES = cfg.leagues || [];

function ymd(d) {
    return d.toISOString().slice(0, 10).replace(/-/g, '');
}

async function getText(url) {
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (TanTV CI)' } });
    if (!res.ok) throw new Error(res.status + ' ' + url);
    return res.text();
}

function parseEvents(lg, data, out, seen) {
    for (const ev of data.events || []) {
        if (seen[ev.id]) continue;
        seen[ev.id] = true;
        const comp = (ev.competitions || [])[0] || {};
        const teams = comp.competitors || [];
        const home = teams.find((t) => t.homeAway === 'home') || teams[0] || {};
        const away = teams.find((t) => t.homeAway === 'away') || teams[1] || {};
        const st = (comp.status || ev.status || {}).type || {};
        const team = (t) => ({
            name: (t.team && (t.team.shortDisplayName || t.team.displayName)) || '',
            logo: (t.team && t.team.logo) || '',
            score: t.score != null && st.state !== 'pre' ? String(t.score) : ''
        });
        out.push({
            id: ev.id,
            league: lg.name,
            date: ev.date,
            state: st.state || 'pre', // pre | in | post
            status: st.shortDetail || st.description || '',
            home: team(home),
            away: team(away)
        });
    }
}

// One request per league per day (ESPN rejects long date ranges with HTTP 400)
async function fixtures() {
    const now = Date.now();
    const out = [];
    for (const lg of LEAGUES) {
        const seen = {};
        let ok = 0;
        let errors = 0;
        for (let d = -3; d <= 4; d++) {
            const day = ymd(new Date(now + d * 86400000));
            const url = 'https://site.api.espn.com/apis/site/v2/sports/soccer/' + lg.id + '/scoreboard?dates=' + day;
            try {
                parseEvents(lg, JSON.parse(await getText(url)), out, seen);
                ok++;
            } catch (e) {
                errors++;
                if (errors === 1) console.warn('fixtures', lg.id, day, 'failed:', e.message);
            }
        }
        console.log('fixtures', lg.id, Object.keys(seen).length, 'events,', ok, 'days ok,', errors, 'failed');
    }
    out.sort((a, b) => a.date.localeCompare(b.date));
    return out;
}

(async () => {
    const data = { updated: new Date().toISOString(), matches: await fixtures() };
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify(data));
    console.log('football.json ->', OUT, data.matches.length, 'matches');
})().catch((e) => {
    console.error(e);
    process.exit(0); // never fail the build because of sports data
});
