/**
 * TanTV on Cloudflare (Worker + static assets, see ../wrangler.toml):
 *   - serves the web build (dist/web: app, version.json for OTA updates, data/*.json, config/)
 *   - /proxy?url=<encoded stream url>: stream proxy that lets the WEB version play live TV streams
 *     browsers block (no CORS headers, or plain http:// on the https site). TV / Android never use it.
 *
 * - follows redirects, adds Access-Control-Allow-Origin: *
 * - HLS playlists are rewritten so every segment / key / sub-playlist URL is absolute
 *   (the player then routes those through the proxy too)
 * - only http(s) URLs of HLS playlists / media segments are accepted (not an open proxy for pages)
 *
 * Deployed by CI (npx wrangler deploy from the repo root). Standalone use (no assets) still works:
 * cd proxy && npx wrangler deploy  ->  https://tantv-proxy.<you>.workers.dev/?url=...
 */
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
  'Access-Control-Allow-Headers': 'Range, Content-Type',
  'Access-Control-Expose-Headers': 'Content-Length, Content-Range'
};
const ALLOWED_EXT = /\.(m3u8?|ts|aac|m4s|mp4|m4a|m4v|key|vtt|webvtt)(\?|$)/i;

function absolutize(text, base) {
  const abs = (u) => { try { return new URL(u, base).toString(); } catch (e) { return u; } };
  return text.split('\n').map((line) => {
    const t = line.trim();
    if (!t) return line;
    if (t.startsWith('#')) return line.replace(/URI="([^"]+)"/g, (m, u) => 'URI="' + abs(u) + '"');
    return abs(t);
  }).join('\n');
}

export async function handleProxy(req) {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS });
    const target = new URL(req.url).searchParams.get('url');
    if (!target) return new Response('TanTV stream proxy OK', { headers: CORS });
    let url;
    try { url = new URL(target); } catch (e) { return new Response('bad url', { status: 400, headers: CORS }); }
    if (!/^https?:$/.test(url.protocol)) return new Response('bad scheme', { status: 400, headers: CORS });

    const headers = { 'User-Agent': 'Mozilla/5.0 (SMART-TV; LINUX; Tizen 3.0) AppleWebKit/538.1 TV Safari/538.1' };
    const range = req.headers.get('Range');
    if (range) headers.Range = range;
    const upstream = await fetch(url.toString(), { headers, redirect: 'follow' });

    const finalUrl = upstream.url || url.toString();
    const type = (upstream.headers.get('content-type') || '').toLowerCase();
    const isPlaylist = /mpegurl/.test(type) || /\.m3u8?(\?|$)/i.test(finalUrl) || /\.m3u8?(\?|$)/i.test(url.pathname);
    if (!isPlaylist && !ALLOWED_EXT.test(finalUrl) && !/video|audio|octet-stream|mp2t/.test(type)) {
      return new Response('not a media url', { status: 403, headers: CORS });
    }

    const out = new Headers(CORS);
    for (const h of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'cache-control']) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    if (isPlaylist) {
      const text = await upstream.text();
      if (text.indexOf('#EXTM3U') === -1) return new Response(text, { status: upstream.status, headers: out });
      out.set('content-type', 'application/vnd.apple.mpegurl');
      out.delete('content-length');
      out.set('cache-control', 'no-cache');
      return new Response(absolutize(text, finalUrl), { status: upstream.status, headers: out });
    }
    return new Response(upstream.body, { status: upstream.status, headers: out });
}

export default {
  async fetch(req, env) {
    const path = new URL(req.url).pathname;
    if (env && env.ASSETS && path !== '/proxy' && path !== '/proxy/') return env.ASSETS.fetch(req);
    return handleProxy(req);
  }
};
