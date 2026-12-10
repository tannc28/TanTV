/* TanTV boot loader + over-the-air (OTA) updates — Pure ES5
 *
 * Packaged apps (Tizen .wgt, Android TV .apk) carry a full copy of the app so they always start,
 * even offline. On every launch they look at <otaBase>/version.json (published by CI to GitHub
 * Cloudflare Worker "tantv"). When a newer version exists it is remembered, and from the next launch (or when the app
 * comes back to the foreground while idle) the newer HTML/CSS/JS are loaded from Cloudflare
 * instead of the bundled copy — no reinstall needed.
 *
 * Safety: if a remote version fails to start (load error or no window.TanTV within 25s) it is
 * marked bad and the app reloads with the bundled copy. A newer published version is tried again.
 */
(function () {
    'use strict';

    var B = window.TANTV_BUILD || { version: '0.0.0', platform: 'dev', css: [], js: [] };
    var OTA_KEY = 'tantv.ota.v1';
    var BAD_KEY = 'tantv.ota.bad.v1';
    var NOTICE_KEY = 'tantv.notice_seen.v1';
    var CHECK_DELAY_MS = 6000;
    var RESUME_CHECK_MIN_GAP_MS = 30 * 60 * 1000;   // TVs keep apps alive for days: re-check on resume
    var PERIODIC_CHECK_MS = 6 * 60 * 60 * 1000;
    var lastCheckTs = 0;
    var START_WATCHDOG_MS = 25000;
    var packaged = B.platform === 'tizen' || B.platform === 'android';
    var pendingUpdate = null;

    function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
    function lsDel(k) { try { localStorage.removeItem(k); } catch (e) {} }

    function readJson(k) {
        try { return JSON.parse(lsGet(k) || 'null'); } catch (e) { return null; }
    }

    // Compare 'MAJOR.MINOR.PATCH' versions numerically
    function cmpVer(a, b) {
        var pa = String(a || '0').split(/[.\-+]/);
        var pb = String(b || '0').split(/[.\-+]/);
        for (var i = 0; i < 3; i++) {
            var na = parseInt(pa[i], 10) || 0;
            var nb = parseInt(pb[i], 10) || 0;
            if (na !== nb) return na > nb ? 1 : -1;
        }
        return 0;
    }

    function get(url, timeoutMs, cb) {
        var done = false;
        function finish(err, text) {
            if (done) return;
            done = true;
            cb(err, text);
        }
        try {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', url, true);
            xhr.timeout = timeoutMs;
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) return;
                if (xhr.status === 200) finish(null, xhr.responseText);
                else finish(new Error('HTTP ' + xhr.status));
            };
            xhr.onerror = function () { finish(new Error('network')); };
            xhr.ontimeout = function () { finish(new Error('timeout')); };
            xhr.send();
        } catch (e) {
            finish(e);
        }
    }

    function setStylesheets(list, base, q) {
        var head = document.getElementsByTagName('head')[0];
        var old = document.querySelectorAll('link[data-tantv]');
        for (var i = 0; i < old.length; i++) old[i].parentNode.removeChild(old[i]);
        for (var j = 0; j < list.length; j++) {
            var link = document.createElement('link');
            link.rel = 'stylesheet';
            link.href = base + list[j] + q;
            link.setAttribute('data-tantv', '1');
            head.appendChild(link);
        }
    }

    // Load scripts one after another (they depend on each other)
    function loadScripts(list, base, q, done, fail) {
        var i = 0;
        function next() {
            if (i >= list.length) { done(); return; }
            var sc = document.createElement('script');
            var src = base + list[i] + q;
            i++;
            sc.src = src;
            sc.onload = next;
            sc.onerror = function () { fail(src); };
            document.body.appendChild(sc);
        }
        next();
    }

    function startBundled(reason) {
        window.TANTV_RUNNING = { version: B.version, source: 'bundled', reason: reason || '' };
        loadScripts(B.js, '', '', afterStart, function (src) {
            if (window.console) console.error('TanTV: cannot load ' + src);
        });
    }

    function startRemote(m) {
        var base = B.otaBase;
        var q = '?v=' + encodeURIComponent(m.version);
        var gaveUp = false;
        function fallback(why) {
            if (gaveUp) return;
            gaveUp = true;
            lsSet(BAD_KEY, m.version);
            if (window.console) console.warn('TanTV OTA ' + m.version + ' failed (' + why + '), using bundled ' + B.version);
            location.reload();
        }
        var watchdog = setTimeout(function () {
            if (!window.TanTV) fallback('watchdog');
        }, START_WATCHDOG_MS);

        get(base + 'index.html' + q, 10000, function (err, html) {
            if (err) {
                // Offline or Cloudflare unreachable: just run the bundled copy this time
                clearTimeout(watchdog);
                gaveUp = true;
                startBundled('remote-unreachable');
                return;
            }
            var mb = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html || '');
            if (!mb) { fallback('html'); return; }
            // Take the new markup, without its scripts (we load them ourselves below)
            document.body.innerHTML = mb[1].replace(/<script[\s\S]*?<\/script>/gi, '');
            setStylesheets(m.css || B.css, base, q);
            window.TANTV_RUNNING = { version: m.version, source: 'remote' };
            loadScripts(m.js || B.js, base, q, function () {
                clearTimeout(watchdog);
                if (!window.TanTV) { fallback('no-app'); return; }
                afterStart();
            }, function () { fallback('script'); });
        });
    }

    function runningVersion() {
        return (window.TANTV_RUNNING && window.TANTV_RUNNING.version) || B.version;
    }

    function toast(msg) {
        if (window.TPToast) {
            try { window.TPToast(msg); } catch (e) {}
        }
    }

    function checkForUpdate(cb) {
        lastCheckTs = Date.now();
        get(B.otaBase + 'version.json?t=' + Date.now(), 10000, function (err, text) {
            var m = null;
            if (!err) {
                try { m = JSON.parse(text); } catch (e) {}
            }
            if (!m || !m.version) { if (cb) cb(null); return; }
            if (cmpVer(m.version, B.version) <= 0) {
                // The installed package is already the newest (e.g. just reinstalled)
                lsDel(OTA_KEY);
                if (cb) cb(null);
                return;
            }
            lsSet(OTA_KEY, JSON.stringify(m));
            if (cmpVer(m.version, runningVersion()) > 0 && lsGet(BAD_KEY) !== m.version) {
                pendingUpdate = m;
                toast('Đã có TanTV ' + m.version + ' — tự áp dụng khi mở lại ứng dụng');
            }
            if (cb) cb(m);
        });
    }

    // Apply a downloaded update when the user comes back to the app and nothing is playing
    function applyPendingIfIdle() {
        if (!pendingUpdate) return;
        if (document.hidden) return;
        if (window.TPPlayer && TPPlayer.isActive && TPPlayer.isActive()) return;
        location.reload();
    }

    function showRemoteNotice() {
        if (!window.TPRemote) return;
        var n = TPRemote.notice();
        if (n && lsGet(NOTICE_KEY) !== n) {
            lsSet(NOTICE_KEY, n);
            toast(n);
        }
    }

    function afterStart() {
        setTimeout(function () {
            showRemoteNotice();
            if (window.TPRemote) TPRemote.refresh();
            if (packaged) checkForUpdate();
        }, CHECK_DELAY_MS);
        // Coming back to the app (TV apps are usually resumed, not restarted): apply a downloaded
        // update, or look for one if the last check is old enough; then apply it right away when idle.
        document.addEventListener('visibilitychange', function () {
            if (document.hidden) return;
            setTimeout(function () {
                if (pendingUpdate) { applyPendingIfIdle(); return; }
                if (packaged && Date.now() - lastCheckTs > RESUME_CHECK_MIN_GAP_MS) {
                    checkForUpdate(function () { applyPendingIfIdle(); });
                }
            }, 500);
        });
        if (packaged) {
            setInterval(function () { checkForUpdate(); }, PERIODIC_CHECK_MS);
        }
    }

    // Desktop browsers: scale the fixed 1920x1080 TV layout to fit the window
    function fitToWindow() {
        if (packaged) return;
        function apply() {
            var w = window.innerWidth || 1920;
            var h = window.innerHeight || 1080;
            var s = Math.min(w / 1920, h / 1080);
            var st = document.body.style;
            if (Math.abs(s - 1) < 0.01) {
                st.transform = st.webkitTransform = '';
                st.marginLeft = '';
                return;
            }
            st.transformOrigin = st.webkitTransformOrigin = '0 0';
            st.transform = st.webkitTransform = 'scale(' + s + ')';
            st.marginLeft = Math.max(0, Math.round((w - 1920 * s) / 2)) + 'px';
            document.documentElement.style.background = '#000';
        }
        apply();
        window.addEventListener('resize', apply);
    }

    window.TanTVUpdate = {
        check: checkForUpdate,
        info: function () {
            return {
                bundled: B.version,
                running: runningVersion(),
                source: window.TANTV_RUNNING ? window.TANTV_RUNNING.source : 'bundled',
                platform: B.platform,
                sha: B.sha,
                pending: pendingUpdate ? pendingUpdate.version : null
            };
        }
    };

    fitToWindow();
    var saved = packaged ? readJson(OTA_KEY) : null;
    if (saved && saved.version && cmpVer(saved.version, B.version) > 0 && lsGet(BAD_KEY) !== saved.version) {
        startRemote(saved);
    } else {
        startBundled(saved ? 'bad-or-old' : '');
    }
})();
