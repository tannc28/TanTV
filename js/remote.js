/* TanTV Remote Config — movie/IPTV source list that can be changed without reinstalling — Pure ES5
 *
 * config/sources.json is published to Cloudflare (Worker "tantv") together with the web build. Every app
 * (Tizen, Android TV, Web) reads the copy saved from the previous launch synchronously, so
 * startup never waits on the network, and fetches a fresh copy in the background for next time.
 * When a source dies: edit config/sources.json, push, and every install picks it up.
 */
var TPRemote = (function () {
    'use strict';

    var STORE_KEY = 'tantv.remote_cfg.v1';
    var FETCH_TIMEOUT_MS = 8000;
    var B = window.TANTV_BUILD || {};
    var CONFIG_URL = (B.otaBase || 'https://tantv.tannc28-bot-personal.workers.dev/') + 'config/sources.json';

    function readStored() {
        try {
            var o = JSON.parse(localStorage.getItem(STORE_KEY) || 'null');
            return (o && o.data && typeof o.data === 'object') ? o : null;
        } catch (e) {
            return null;
        }
    }

    var stored = readStored();
    var cfg = stored ? stored.data : {};

    // get('kkphim.api', 'https://phimapi.com') — dotted path lookup with a default
    function get(path, def) {
        var parts = String(path).split('.');
        var cur = cfg;
        for (var i = 0; i < parts.length; i++) {
            if (!cur || typeof cur !== 'object' || !(parts[i] in cur)) return def;
            cur = cur[parts[i]];
        }
        if (cur === null || cur === undefined || cur === '') return def;
        if (def !== undefined && Object.prototype.toString.call(def) !== Object.prototype.toString.call(cur)) return def;
        return cur;
    }

    function isValid(data) {
        return data && typeof data === 'object' && typeof data.version === 'number';
    }

    // Fetch the newest config; it is applied on the next launch so one session never mixes sources.
    function refresh(cb) {
        var done = false;
        function finish(err, data) {
            if (done) return;
            done = true;
            if (cb) cb(err, data);
        }
        try {
            var xhr = new XMLHttpRequest();
            xhr.open('GET', CONFIG_URL + '?t=' + Date.now(), true);
            xhr.timeout = FETCH_TIMEOUT_MS;
            xhr.onreadystatechange = function () {
                if (xhr.readyState !== 4) return;
                if (xhr.status !== 200) return finish(new Error('HTTP ' + xhr.status));
                var data = null;
                try { data = JSON.parse(xhr.responseText); } catch (e) {}
                if (!isValid(data)) return finish(new Error('Bad config'));
                try {
                    localStorage.setItem(STORE_KEY, JSON.stringify({ ts: Date.now(), data: data }));
                } catch (e2) {}
                finish(null, data);
            };
            xhr.onerror = function () { finish(new Error('Network error')); };
            xhr.ontimeout = function () { finish(new Error('Timeout')); };
            xhr.send();
        } catch (e3) {
            finish(e3);
        }
    }

    return {
        get: get,
        refresh: refresh,
        url: CONFIG_URL,
        version: function () { return cfg && cfg.version ? cfg.version : 0; },
        notice: function () { return get('notice', ''); }
    };
})();
