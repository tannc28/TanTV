#!/usr/bin/env node
/**
 * TanTV unified build: one source tree -> Web (Cloudflare (Worker "tantv")), Samsung Tizen (.wgt), Android TV (assets).
 *
 *   node scripts/build.js --platform web     [--version 1.0.42] [--sha abc123]
 *   node scripts/build.js --platform tizen   [--version ...]     -> dist/TanTV-<version>.wgt
 *   node scripts/build.js --platform android [--version ...]     -> android/app/src/main/assets/www
 *
 * Version defaults to $TANTV_VERSION or 1.0.0; sha to $GITHUB_SHA or 'local'.
 *
 * Tizen signing (no Tizen Studio needed):
 *   - Downloads the public Tizen Developer CA + distributor certs (`tizen` npm package).
 *   - Author key: $TIZEN_AUTHOR_KEY (JSON {keyPem, certPem}) or ~/share/.tizen-cert/developer/tantv-author.json.
 *     Keep the SAME author key for every build, otherwise the TV refuses updates ([118]) and the
 *     app must be uninstalled first (which wipes history/favourites).
 *   - Without a key a new one is generated and saved to that file (local builds only).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const { homedir } = require('os');

const ROOT = path.resolve(__dirname, '..');
const DIST = path.join(ROOT, 'dist');
const APP_FILES = ['index.html', 'icon.png', 'icon_16b9.png', 'css', 'js'];

function arg(name, def) {
    const i = process.argv.indexOf('--' + name);
    return i !== -1 && process.argv[i + 1] ? process.argv[i + 1] : def;
}

const platform = arg('platform', 'web');
const version = arg('version', process.env.TANTV_VERSION || '1.0.0');
const sha = arg('sha', (process.env.GITHUB_SHA || 'local').slice(0, 7));
const builtAt = new Date().toISOString();

if (!/^\d+\.\d+\.\d+$/.test(version)) {
    console.error('Version must be MAJOR.MINOR.PATCH, got ' + version);
    process.exit(1);
}

function rmrf(p) { fs.rmSync(p, { recursive: true, force: true }); }

function copyRec(src, dst) {
    const st = fs.statSync(src);
    if (st.isDirectory()) {
        fs.mkdirSync(dst, { recursive: true });
        for (const name of fs.readdirSync(src)) {
            if (name === '.DS_Store') continue;
            copyRec(path.join(src, name), path.join(dst, name));
        }
    } else {
        fs.copyFileSync(src, dst);
    }
}

// Copy the app into `out` and stamp js/version.js for this platform
function stage(out) {
    rmrf(out);
    fs.mkdirSync(out, { recursive: true });
    for (const f of APP_FILES) copyRec(path.join(ROOT, f), path.join(out, f));
    const vfile = path.join(out, 'js/version.js');
    let v = fs.readFileSync(vfile, 'utf8');
    v = v.replace(/version: '[^']*'/, "version: '" + version + "'")
        .replace(/sha: '[^']*'/, "sha: '" + sha + "'")
        .replace(/builtAt: '[^']*'/, "builtAt: '" + builtAt + "'")
        .replace(/platform: '[^']*'/, "platform: '" + platform + "'");
    fs.writeFileSync(vfile, v);
    return out;
}

// Read the css/js load lists from js/version.js (single source of truth)
function appLists() {
    const sandbox = { window: {} };
    require('vm').runInNewContext(fs.readFileSync(path.join(ROOT, 'js/version.js'), 'utf8'), sandbox);
    return { css: sandbox.window.TANTV_BUILD.css, js: sandbox.window.TANTV_BUILD.js };
}

function buildWeb() {
    const out = stage(path.join(DIST, 'web'));
    copyRec(path.join(ROOT, 'config'), path.join(out, 'config'));
    const lists = appLists();
    // OTA manifest read by installed TV/Android apps (js/boot.js)
    fs.writeFileSync(path.join(out, 'version.json'), JSON.stringify({
        version, sha, builtAt, css: lists.css, js: lists.js
    }, null, 2));
    fs.writeFileSync(path.join(out, '.nojekyll'), '');
    console.log('Web build ->', out, '(v' + version + ')');
}

function buildAndroid() {
    const out = stage(path.join(ROOT, 'android/app/src/main/assets/www'));
    console.log('Android assets ->', out, '(v' + version + ')');
}

async function buildTizen() {
    const JSZip = require('jszip');
    const forge = require('node-forge');
    const { Signature, TizenCertificateCreator } = require('tizen');

    const src = stage(path.join(DIST, 'tizen'));
    const cfg = fs.readFileSync(path.join(ROOT, 'config.xml'), 'utf8')
        .replace(/(<widget[^>]*\sversion=")[^"]*(")/, '$1' + version + '$2');
    fs.writeFileSync(path.join(src, 'config.xml'), cfg);

    // Optional test-only LAN bridge (never set in CI)
    if (process.env.TEST_AGENT_HOST && process.env.TEST_AGENT_JS) {
        const agent = fs.readFileSync(process.env.TEST_AGENT_JS, 'utf8').replace('__HOST__', process.env.TEST_AGENT_HOST);
        fs.writeFileSync(path.join(src, 'js/tvagent.js'), agent);
        const idxPath = path.join(src, 'index.html');
        fs.writeFileSync(idxPath, fs.readFileSync(idxPath, 'utf8')
            .replace('<script src="js/version.js"></script>', '<script src="js/tvagent.js"></script>\n    <script src="js/version.js"></script>'));
        console.log('TEST BUILD: LAN bridge ->', process.env.TEST_AGENT_HOST);
    }

    const files = [];
    (function collect(rel) {
        for (const ent of fs.readdirSync(path.join(src, rel), { withFileTypes: true })) {
            const r = rel ? rel + '/' + ent.name : ent.name;
            if (ent.isDirectory()) collect(r);
            else files.push({ uri: encodeURIComponent(r), data: fs.readFileSync(path.join(src, r)) });
        }
    })('');

    await new TizenCertificateCreator()._downloadTizenCertificates();
    const certRoot = path.join(homedir(), 'share', '.tizen-cert');
    const devCaPem = fs.readFileSync(path.join(certRoot, 'developer/tizen-developer-ca.cer'), 'utf8');

    let keyPair;
    const keyFile = path.join(certRoot, 'developer/tantv-author.json');
    if (process.env.TIZEN_AUTHOR_KEY) {
        keyPair = JSON.parse(process.env.TIZEN_AUTHOR_KEY);
    } else if (fs.existsSync(keyFile)) {
        keyPair = JSON.parse(fs.readFileSync(keyFile, 'utf8'));
    } else {
        console.warn('No author key found: generating one (save it as the TIZEN_AUTHOR_KEY secret for CI).');
        const key = forge.pki.rsa.generateKeyPair(1024);
        const cert = forge.pki.createCertificate();
        cert.publicKey = key.publicKey;
        cert.serialNumber = String(Date.now()).slice(-6);
        const caCert = forge.pki.certificateFromPem(devCaPem);
        // Must lie inside the Tizen Developers CA validity, otherwise install error [118]
        cert.validity.notBefore = new Date('2024-01-01T00:00:00Z');
        cert.validity.notAfter = new Date(caCert.validity.notAfter.getTime() - 60000);
        cert.setSubject([{ name: 'commonName', value: 'TanTVDev' }, { name: 'countryName', value: 'VN' }]);
        cert.setIssuer([
            { shortName: 'O', value: 'Tizen Association' },
            { shortName: 'OU', value: 'Tizen Association' },
            { shortName: 'CN', value: 'Tizen Developers CA' }
        ]);
        const caKey = forge.pki.decryptRsaPrivateKey(
            fs.readFileSync(path.join(certRoot, 'developer/tizen-developer-ca-privatekey.pem'), 'utf8'),
            'tizencertificatefordevelopercaroqkfwk');
        cert.sign(caKey, forge.md.sha512.create());
        keyPair = { keyPem: forge.pki.privateKeyToPem(key.privateKey), certPem: forge.pki.certificateToPem(cert) };
        fs.mkdirSync(path.dirname(keyFile), { recursive: true });
        fs.writeFileSync(keyFile, JSON.stringify(keyPair), { mode: 0o600 });
    }

    const pwd = 'tantv';
    const asn = forge.pkcs12.toPkcs12Asn1(forge.pki.privateKeyFromPem(keyPair.keyPem),
        [keyPair.certPem, devCaPem], pwd, { generateLocalKeyId: true, friendlyName: 'UserCertificate' });
    const authorP12 = forge.pkcs12.pkcs12FromAsn1(forge.asn1.fromDer(forge.asn1.toDer(asn).getBytes()), false, pwd);
    const distP12 = forge.pkcs12.pkcs12FromAsn1(
        forge.asn1.fromDer(forge.util.createBuffer(fs.readFileSync(path.join(certRoot, 'distributor/sdk-public/tizen-distributor-signer.p12')))),
        false, 'tizenpkcs12passfordsigner');

    const withAuthor = await new Signature('AuthorSignature', files).sign(authorP12);
    const signed = await new Signature('DistributorSignature', withAuthor).sign(distP12);
    const zip = new JSZip();
    for (const f of signed) zip.file(decodeURIComponent(f.uri), f.data);
    const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    const outWgt = path.join(DIST, 'TanTV-' + version + '.wgt');
    fs.writeFileSync(outWgt, buf);
    fs.copyFileSync(outWgt, path.join(DIST, 'TanTV-signed.wgt')); // stable name used by scripts/tv_ctl.py
    console.log('Tizen build ->', outWgt, '(' + buf.length + ' bytes, ' + signed.length + ' entries)');
}

(async () => {
    fs.mkdirSync(DIST, { recursive: true });
    if (platform === 'web') buildWeb();
    else if (platform === 'android') buildAndroid();
    else if (platform === 'tizen') await buildTizen();
    else throw new Error('Unknown platform ' + platform);
})().catch((err) => {
    console.error('BUILD FAILED:', err);
    process.exit(1);
});
