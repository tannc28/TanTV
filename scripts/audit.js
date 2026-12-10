#!/usr/bin/env node
/**
 * TanTV Static ES5 & Samsung Tizen 3.0 (Chrome 47 / WebKit 538.1) Compatibility Audit.
 * Uses only Node.js built-in modules so it works with zero npm dependencies.
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const errors = [];

function checkExists(rel) {
    const p = path.join(ROOT, rel);
    if (!fs.existsSync(p)) {
        errors.push('Missing required file: ' + rel);
        return false;
    }
    return true;
}

const REQUIRED = [
    'config.xml',
    'index.html',
    'icon.png',
    'icon_16b9.png',
    'css/app.css',
    'css/player.css',
    'js/storage.js',
    'js/api.js',
    'js/iptv.js',
    'js/icons.js',
    'js/recommend.js',
    'js/player.js',
    'js/app.js'
];
REQUIRED.forEach(checkExists);

const JS_BANNED = [
    [/\bconst\s+/, 'ES6 const'],
    [/\blet\s+/, 'ES6 let'],
    [/=>/, 'ES6 arrow function'],
    [/`/, 'ES6 template literal'],
    [/\.includes\s*\(/, 'ES2016 .includes()'],
    [/Object\.assign\s*\(/, 'ES6 Object.assign()'],
    [/Object\.values\s*\(/, 'ES2017 Object.values()'],
    [/Object\.entries\s*\(/, 'ES2017 Object.entries()'],
    [/\?\./, 'ES2020 optional chaining (?.)'],
    [/\?\?/, 'ES2020 nullish coalescing (??)'],
    [/\basync\s+function\b/, 'ES2017 async function'],
    [/\bawait\s+/, 'ES2017 await'],
    [/\bfetch\s*\(/, 'Fetch API (use XMLHttpRequest)'],
    [/\bclass\s+[A-Z]/, 'ES6 class declaration'],
    [/\.\.\.[A-Za-z_]/, 'ES6/ES2018 spread/rest']
];

const CSS_BANNED = [
    [/display\s*:\s*grid\b/i, 'CSS Grid (not supported reliably on Tizen 3.0)'],
    [/(?<![a-z-])gap\s*:/i, 'Flex/Grid gap (not supported on Chrome 47)'],
    [/var\s*\(--/, 'CSS custom properties var(--*)'],
    [/backdrop-filter/i, 'backdrop-filter'],
    [/aspect-ratio/i, 'aspect-ratio'],
    [/clamp\s*\(/i, 'CSS clamp()']
];

const EMOJI_RE = /[⏸⏪⏩⏭⏮⏯⏹⏺🎙📋📐📺🔄🔍❤⏱📡⌫◀▶▲▼●★☆🎬✨🏠]/;

const jsDir = path.join(ROOT, 'js');
if (fs.existsSync(jsDir)) {
    const jsFiles = fs.readdirSync(jsDir).filter((f) => f.endsWith('.js')).sort();
    for (const file of jsFiles) {
        const full = path.join(jsDir, file);
        const src = fs.readFileSync(full, 'utf8');
        try {
            new vm.Script(src, { filename: 'js/' + file });
        } catch (err) {
            errors.push('JS syntax error in js/' + file + ': ' + err.message);
        }

        const lines = src.split(/\r?\n/);
        lines.forEach((line, i) => {
            const trimmed = line.trim();
            if (trimmed.startsWith('//') || trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
            for (const [pat, label] of JS_BANNED) {
                if (pat.test(line)) {
                    errors.push(`JS Chrome 47 violation (${label}) at js/${file}:${i + 1} -> ${trimmed}`);
                }
            }
            if (file !== 'iptv.js' && EMOJI_RE.test(line)) {
                errors.push(`Raw emoji/dingbat found at js/${file}:${i + 1} -> ${trimmed}`);
            }
        });
        console.log(`OK  js/${file} (${src.length} bytes)`);
    }
}

const cssDir = path.join(ROOT, 'css');
if (fs.existsSync(cssDir)) {
    const cssFiles = fs.readdirSync(cssDir).filter((f) => f.endsWith('.css')).sort();
    for (const file of cssFiles) {
        const full = path.join(cssDir, file);
        const src = fs.readFileSync(full, 'utf8');
        const lines = src.split(/\r?\n/);
        lines.forEach((line, i) => {
            const trimmed = line.trim();
            if (trimmed.startsWith('/*') || trimmed.startsWith('*')) return;
            for (const [pat, label] of CSS_BANNED) {
                if (pat.test(line)) {
                    errors.push(`CSS Chrome 47 violation (${label}) at css/${file}:${i + 1} -> ${trimmed}`);
                }
            }
        });
        console.log(`OK  css/${file} (${src.length} bytes)`);
    }
}

const indexPath = path.join(ROOT, 'index.html');
if (fs.existsSync(indexPath)) {
    const html = fs.readFileSync(indexPath, 'utf8');
    if (EMOJI_RE.test(html)) {
        errors.push('Raw emoji/dingbat found in index.html');
    }
    if (!html.includes('application/avplayer')) {
        errors.push('index.html missing <object type="application/avplayer">');
    }
    console.log(`OK  index.html (${html.length} bytes)`);
}

if (errors.length > 0) {
    console.error('\nAUDIT FAILED:');
    errors.forEach((e) => console.error('  -', e));
    process.exit(1);
}

console.log('\nALL TIZEN 3.0 / CHROME 47 AUDITS PASSED (0 violations).');
