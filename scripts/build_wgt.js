#!/usr/bin/env node
/**
 * Build & dual-sign TanTV into dist/TanTV-signed.wgt (Tizen Public privilege level).
 *
 * Works without Tizen Studio:
 *   1. Downloads Tizen Public CA & Distributor certs (via `tizen` package) to ~/share/.tizen-cert/.
 *   2. Generates a valid Author cert whose validity fits inside Tizen Developers CA notAfter (2027-01-01).
 *   3. Signs all TV app runtime files (whitelist: config.xml, index.html, icons, css/, js/)
 *      with AuthorSignature + DistributorSignature and writes dist/TanTV-signed.wgt.
 *
 * Optional env overrides if you want to reuse your own Tizen Studio P12 files:
 *   AUTHOR_P12=/path/to/author.p12 AUTHOR_PASS=... \
 *   DIST_P12=/path/to/distributor.p12 DIST_PASS=... \
 *   node scripts/build_wgt.js
 */
const fs = require('fs');
const path = require('path');
const { homedir } = require('os');
const JSZip = require('jszip');
const forge = require('node-forge');
const { Signature, TizenCertificateCreator } = require('tizen');

const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'dist');
const OUT_WGT = path.join(OUT_DIR, 'TanTV-signed.wgt');

function collectAppFiles(baseDir, relPath, out) {
    const entries = fs.readdirSync(path.join(baseDir, relPath), { withFileTypes: true });
    for (const ent of entries) {
        const rel = relPath ? (relPath + '/' + ent.name) : ent.name;
        // Strict whitelist for Samsung TV runtime payload
        if (relPath === '') {
            const okRoot = ['config.xml', 'index.html', 'icon.png', 'icon_16b9.png', 'css', 'js'];
            if (okRoot.indexOf(ent.name) === -1) continue;
        }
        const full = path.join(baseDir, rel);
        if (ent.isDirectory()) {
            collectAppFiles(baseDir, rel, out);
        } else if (ent.isFile()) {
            out.push({ uri: encodeURIComponent(rel), data: fs.readFileSync(full) });
        }
    }
}

function loadP12(p12Path, password) {
    const der = forge.asn1.fromDer(forge.util.createBuffer(fs.readFileSync(p12Path)));
    return forge.pkcs12.pkcs12FromAsn1(der, false, password);
}

async function getSigners() {
    const creator = new TizenCertificateCreator();
    await creator._downloadTizenCertificates();

    const certRoot = path.join(homedir(), 'share', '.tizen-cert');

    let authorP12;
    if (process.env.AUTHOR_P12) {
        authorP12 = loadP12(process.env.AUTHOR_P12, process.env.AUTHOR_PASS || '123456');
    } else {
        const authorPwd = '123456';
        const key = forge.pki.rsa.generateKeyPair(1024);
        const cert = forge.pki.createCertificate();
        cert.publicKey = key.publicKey;
        cert.serialNumber = String(Date.now()).slice(-6);

        const devCaPem = fs.readFileSync(path.join(certRoot, 'developer/tizen-developer-ca.cer'), 'utf8');
        const devCaCert = forge.pki.certificateFromPem(devCaPem);
        // Author cert validity MUST lie strictly inside Tizen Developers CA validity (notAfter=2027-01-01),
        // otherwise Samsung TV install fails with error [118].
        cert.validity.notBefore = new Date('2024-01-01T00:00:00Z');
        cert.validity.notAfter = new Date(devCaCert.validity.notAfter.getTime() - 60000);

        cert.setSubject([{ name: 'commonName', value: 'TanTVDev' }, { name: 'countryName', value: 'VN' }]);
        cert.setIssuer([
            { shortName: 'O', value: 'Tizen Association' },
            { shortName: 'OU', value: 'Tizen Association' },
            { shortName: 'CN', value: 'Tizen Developers CA' }
        ]);

        const devCaKeyPem = fs.readFileSync(path.join(certRoot, 'developer/tizen-developer-ca-privatekey.pem'), 'utf8');
        const devCaKey = forge.pki.decryptRsaPrivateKey(devCaKeyPem, 'tizencertificatefordevelopercaroqkfwk');
        cert.sign(devCaKey, forge.md.sha512.create());

        const authorLeafPem = forge.pki.certificateToPem(cert);
        const asn1 = forge.pkcs12.toPkcs12Asn1(key.privateKey, [authorLeafPem, devCaPem], authorPwd, {
            generateLocalKeyId: true,
            friendlyName: 'UserCertificate'
        });
        authorP12 = forge.pkcs12.pkcs12FromAsn1(
            forge.asn1.fromDer(forge.asn1.toDer(asn1).getBytes()),
            false,
            authorPwd
        );
    }

    const distPath = process.env.DIST_P12 ||
        path.join(certRoot, 'distributor/sdk-public/tizen-distributor-signer.p12');
    const distPass = process.env.DIST_PASS || 'tizenpkcs12passfordsigner';
    const distP12 = loadP12(distPath, distPass);

    return { authorP12, distP12 };
}

(async () => {
    const files = [];
    collectAppFiles(ROOT, '', files);
    console.log(`Collected ${files.length} app files:`, files.map((f) => decodeURIComponent(f.uri)).join(', '));

    const { authorP12, distP12 } = await getSigners();
    const authorSig = new Signature('AuthorSignature', files);
    const filesWithAuthor = await authorSig.sign(authorP12);
    const distSig = new Signature('DistributorSignature', filesWithAuthor);
    const signedFiles = await distSig.sign(distP12);

    const outZip = new JSZip();
    for (const f of signedFiles) {
        outZip.file(decodeURIComponent(f.uri), f.data);
    }
    const buf = await outZip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
    fs.mkdirSync(OUT_DIR, { recursive: true });
    fs.writeFileSync(OUT_WGT, buf);
    console.log(`Built & signed ${OUT_WGT} (${buf.length} bytes, ${signedFiles.length} entries).`);
})().catch((err) => {
    console.error('BUILD FAILED:', err);
    process.exit(1);
});
