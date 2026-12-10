#!/usr/bin/env node
/**
 * Local 1920x1080 development server for TanTV.
 * Open http://127.0.0.1:8787 in Chrome (set DevTools device size to 1920x1080).
 */
const http = require('http');
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PORT || 8787);

const MIME = {
    '.html': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.xml': 'application/xml; charset=utf-8'
};

const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
    const safePath = path.normalize(path.join(ROOT, rel));

    if (!safePath.startsWith(ROOT)) {
        res.writeHead(403);
        return res.end('Forbidden');
    }

    fs.readFile(safePath, (err, buf) => {
        if (err) {
            res.writeHead(404);
            return res.end('Not found');
        }
        const ext = path.extname(safePath).toLowerCase();
        res.writeHead(200, {
            'Content-Type': MIME[ext] || 'application/octet-stream',
            'Cache-Control': 'no-store'
        });
        res.end(buf);
    });
});

server.listen(PORT, '127.0.0.1', () => {
    console.log(`TanTV preview server running at http://127.0.0.1:${PORT}/`);
    console.log('Tip: In Chrome DevTools, toggle Device Toolbar -> Responsive 1920x1080 (DPR=1).');
});
