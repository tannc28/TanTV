/* TanTV Hardware AVPlay Video & Live TV Player (with HTML5 fallback) — Pure ES5 */
var TPPlayer = (function () {
    'use strict';

    var active = false;
    var mode = 'vod'; // 'vod' | 'live'
    var useAV = false;
    var playing = false;

    // VOD state
    var currentMovie = null;
    var servers = [];
    var serverIdx = 0;
    var epIdx = 0;
    var durationMs = 0;
    var currentMs = 0;

    // Live TV state
    var liveChannels = [];
    var liveIdx = 0;

    var aspectFull = true;
    var hudVisible = true;
    var hudTimer = null;
    var saveTimer = null;
    var nextCountdownTimer = null;
    var nextSeconds = 0;
    var nextCardShown = false;
    var drawerOpen = false;
    var drawerZone = 'episodes'; // 'servers' | 'episodes' | 'channels'
    var drawerServerFocus = 0;
    var drawerEpFocus = 0;
    var drawerChFocus = 0;
    var hudFocusIdx = 0;
    var hudButtons = [];
    var onCloseCallback = null;
    var html5El = null;
    var playToken = 0;

    function hasAVPlay() {
        try {
            return !!(window.webapis && window.webapis.avplay);
        } catch (e) {
            return false;
        }
    }

    function esc(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function fmtTime(ms) {
        if (!ms || ms < 0) ms = 0;
        var sec = Math.floor(ms / 1000);
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        function pad(n) { return n < 10 ? ('0' + n) : String(n); }
        return h > 0 ? (h + ':' + pad(m) + ':' + pad(s)) : (pad(m) + ':' + pad(s));
    }

    function setSpinner(show, text) {
        var el = document.getElementById('player-spinner');
        var tx = document.getElementById('player-spinner-text');
        if (text && tx) tx.textContent = text;
        if (el) el.className = show ? '' : 'hidden';
    }

    function renderLangBadge(serverName) {
        var el = document.getElementById('hud-lang-badge');
        if (!el) return;
        if (mode === 'live') {
            el.innerHTML = '<span class="live-pill">● TRỰC TIẾP</span>';
            return;
        }
        var flags = TPApi.parseLangFlags(serverName);
        var html = '';
        for (var i = 0; i < flags.list.length; i++) {
            html += '<span class="lang-flag flag-' + flags.list[i].cls + '">' + flags.list[i].label + '</span>';
        }
        el.innerHTML = html;
    }

    function updateModeChrome() {
        var progWrap = document.getElementById('hud-progress-wrap');
        var hintsEl = document.getElementById('hud-hints');
        if (progWrap) {
            progWrap.className = (mode === 'live') ? 'progress-wrap hidden' : 'progress-wrap';
        }
        if (hintsEl) {
            if (mode === 'live') {
                hintsEl.innerHTML =
                    '<span>CH+ / CH- hoặc ▲ ▼ Đổi kênh</span>' +
                    '<span>OK Chọn chức năng</span>' +
                    '<span>BACK Thoát kênh</span>';
            } else {
                hintsEl.innerHTML =
                    '<span>◀ ▶ Tua 15 giây</span>' +
                    '<span>OK Tạm dừng / Phát</span>' +
                    '<span>▼ Điều khiển &amp; Đổi Thuyết Minh / Tập</span>' +
                    '<span>BACK Thoát</span>';
            }
        }
    }

    function updateProgressUI() {
        if (mode === 'live') return;
        var curEl = document.getElementById('hud-time-cur');
        var durEl = document.getElementById('hud-time-dur');
        var fillEl = document.getElementById('hud-progress-fill');
        var dotEl = document.getElementById('hud-progress-dot');
        if (curEl) curEl.textContent = fmtTime(currentMs);
        if (durEl) durEl.textContent = fmtTime(durationMs);
        var pct = (durationMs > 0) ? Math.min(100, Math.max(0, (currentMs / durationMs) * 100)) : 0;
        if (fillEl) fillEl.style.width = pct.toFixed(2) + '%';
        if (dotEl) dotEl.style.left = pct.toFixed(2) + '%';
    }

    function buildHudControls() {
        if (mode === 'live') {
            var ch = liveChannels[liveIdx];
            var isFav = ch ? TPStorage.isFavChannel(ch.id) : false;
            hudButtons = [
                { id: 'ch_prev', label: '⏮ Kênh trước' },
                { id: 'ch_next', label: '⏭ Kênh sau' },
                { id: 'drawer', label: '📺 Danh sách kênh' },
                { id: 'ch_fav', label: isFav ? '★ Đã lưu kênh' : '☆ Lưu kênh' },
                { id: 'reload', label: '🔄 Tải lại' },
                { id: 'aspect', label: aspectFull ? '📐 Tỉ lệ: Đầy' : '📐 Tỉ lệ: Vừa' }
            ];
        } else {
            var srv = servers[serverIdx];
            var eps = srv ? srv.episodes : [];
            hudButtons = [
                { id: 'playpause', label: playing ? '⏸ Tạm dừng' : '▶ Phát' },
                { id: 'rew', label: '⏪ -15s' },
                { id: 'ff', label: '⏩ +15s' }
            ];
            if (epIdx + 1 < eps.length) {
                hudButtons.push({ id: 'next', label: '⏭ Tập tiếp theo' });
            }
            if (servers.length > 1) {
                var nextSrv = servers[(serverIdx + 1) % servers.length];
                hudButtons.push({ id: 'switchlang', label: '🎙 Đổi: ' + nextSrv.name });
            }
            if (eps.length > 1 || servers.length > 1) {
                hudButtons.push({ id: 'drawer', label: '📋 Tập & Ngôn ngữ' });
            }
            hudButtons.push({ id: 'aspect', label: aspectFull ? '📐 Tỉ lệ: Đầy' : '📐 Tỉ lệ: Vừa' });
        }

        if (hudFocusIdx >= hudButtons.length) hudFocusIdx = 0;
        var wrap = document.getElementById('hud-controls');
        if (!wrap) return;
        var html = '';
        for (var i = 0; i < hudButtons.length; i++) {
            html += '<div class="hud-btn' + (i === hudFocusIdx ? ' focused' : '') + '">' + esc(hudButtons[i].label) + '</div>';
        }
        wrap.innerHTML = html;
    }

    function showHud(autoHide) {
        hudVisible = true;
        var hud = document.getElementById('player-hud');
        if (hud) hud.className = '';
        clearTimeout(hudTimer);
        if (autoHide !== false && playing && !drawerOpen) {
            hudTimer = setTimeout(function () {
                hideHud();
            }, 4500);
        }
    }

    function hideHud() {
        if (!playing || drawerOpen) return;
        hudVisible = false;
        var hud = document.getElementById('player-hud');
        if (hud) hud.className = 'hud-hidden';
    }

    function clearNextEpCard() {
        clearInterval(nextCountdownTimer);
        nextCountdownTimer = null;
        nextCardShown = false;
        var card = document.getElementById('next-ep-card');
        if (card) card.className = 'hidden';
    }

    function triggerNextEpCountdown() {
        if (mode !== 'vod') return;
        var srv = servers[serverIdx];
        if (!srv || epIdx + 1 >= srv.episodes.length || nextCardShown) return;
        nextCardShown = true;
        nextSeconds = 10;
        var nextEp = srv.episodes[epIdx + 1];
        var card = document.getElementById('next-ep-card');
        var titleEl = document.getElementById('next-ep-title');
        var cntEl = document.getElementById('next-ep-countdown');
        if (titleEl) titleEl.textContent = currentMovie.name + ' · ' + nextEp.name;
        if (cntEl) cntEl.textContent = 'Tự phát sau ' + nextSeconds + 's · Bấm OK để xem ngay';
        if (card) card.className = '';

        clearInterval(nextCountdownTimer);
        nextCountdownTimer = setInterval(function () {
            nextSeconds--;
            if (cntEl) cntEl.textContent = 'Tự phát sau ' + nextSeconds + 's · Bấm OK để xem ngay';
            if (nextSeconds <= 0) {
                clearNextEpCard();
                playEpisode(serverIdx, epIdx + 1, 0);
            }
        }, 1000);
    }

    function persistProgress() {
        if (mode !== 'vod' || !currentMovie || !servers[serverIdx]) return;
        var ep = servers[serverIdx].episodes[epIdx];
        if (!ep) return;
        TPStorage.saveProgress(currentMovie, ep.slug, ep.name, servers[serverIdx].name, currentMs, durationMs);
    }

    function stopCurrentEngine() {
        if (useAV) {
            try { webapis.avplay.stop(); } catch (e) {}
            try { webapis.avplay.close(); } catch (e2) {}
        } else if (html5El) {
            try {
                html5El.pause();
                html5El.removeAttribute('src');
                html5El.load();
            } catch (e3) {}
        }
        playing = false;
    }

    function applyDisplayMode() {
        if (!useAV) return;
        try {
            webapis.avplay.setDisplayRect(0, 0, 1920, 1080);
            webapis.avplay.setDisplayMethod(
                aspectFull ? 'PLAYER_DISPLAY_MODE_FULL_SCREEN' : 'PLAYER_DISPLAY_MODE_LETTER_BOX'
            );
        } catch (e) {}
    }

    function startStreamUrl(url, resumeMs, myToken, onFail) {
        stopCurrentEngine();
        durationMs = 0;
        currentMs = resumeMs || 0;
        updateProgressUI();

        if (useAV) {
            try {
                webapis.avplay.open(url);
                applyDisplayMode();
                try { webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND', mode === 'live' ? 2 : 3); } catch (e0) {}
                try { webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND', 4); } catch (e1) {}

                webapis.avplay.setListener({
                    onbufferingstart: function () {
                        if (myToken !== playToken) return;
                        setSpinner(true, mode === 'live' ? 'Đang kết nối tín hiệu kênh...' : 'Đang đệm dữ liệu...');
                    },
                    onbufferingprogress: function (pct) {
                        if (myToken !== playToken) return;
                        setSpinner(true, (mode === 'live' ? 'Đang tải kênh ' : 'Đang tải phim ') + pct + '%...');
                    },
                    onbufferingcomplete: function () {
                        if (myToken !== playToken) return;
                        setSpinner(false);
                    },
                    oncurrentplaytime: function (ms) {
                        if (myToken !== playToken) return;
                        currentMs = ms || 0;
                        if (mode === 'vod') {
                            if (durationMs <= 0) {
                                try { durationMs = webapis.avplay.getDuration() || 0; } catch (e) {}
                            }
                            updateProgressUI();
                            if (durationMs > 60000 && (durationMs - currentMs) <= 15000 && !nextCardShown) {
                                triggerNextEpCountdown();
                            }
                        }
                    },
                    onstreamcompleted: function () {
                        if (myToken !== playToken) return;
                        if (mode === 'live') {
                            // Reconnect live stream automatically if segment stream ended
                            playLiveChannel(liveIdx);
                            return;
                        }
                        persistProgress();
                        var srv = servers[serverIdx];
                        if (srv && epIdx + 1 < srv.episodes.length) {
                            clearNextEpCard();
                            playEpisode(serverIdx, epIdx + 1, 0);
                        } else {
                            close();
                        }
                    },
                    onerror: function (err) {
                        if (myToken !== playToken) return;
                        if (onFail) onFail(String(err));
                    },
                    onevent: function () {}
                });

                webapis.avplay.prepareAsync(function () {
                    if (myToken !== playToken || !active) return;
                    applyDisplayMode();
                    if (mode === 'vod') {
                        try { durationMs = webapis.avplay.getDuration() || 0; } catch (e) {}
                        if (resumeMs && resumeMs > 5000 && (durationMs === 0 || resumeMs < durationMs - 15000)) {
                            try { webapis.avplay.seekTo(resumeMs); } catch (e2) {}
                        }
                    }
                    try {
                        webapis.avplay.play();
                        playing = true;
                        setSpinner(false);
                        buildHudControls();
                        showHud(true);
                    } catch (e3) {
                        if (onFail) onFail(e3.message);
                    }
                }, function (err) {
                    if (myToken !== playToken) return;
                    if (onFail) onFail(String(err));
                });
            } catch (e) {
                if (onFail) onFail(e.message);
            }
        } else {
            // HTML5 fallback (for Mac/browser preview)
            html5El = document.getElementById('html5-player');
            document.body.className = 'playing-video playing-html5';
            html5El.src = url;
            html5El.onloadedmetadata = function () {
                if (myToken !== playToken) return;
                if (mode === 'vod') {
                    durationMs = Math.floor((html5El.duration || 0) * 1000);
                    if (resumeMs > 5000) html5El.currentTime = resumeMs / 1000;
                }
                html5El.play();
                playing = true;
                setSpinner(false);
                buildHudControls();
                showHud(true);
            };
            html5El.ontimeupdate = function () {
                if (myToken !== playToken) return;
                currentMs = Math.floor((html5El.currentTime || 0) * 1000);
                updateProgressUI();
            };
            html5El.onerror = function () {
                if (myToken !== playToken) return;
                if (onFail) onFail('HTML5 video error');
            };
        }
    }

    function playEpisode(sIdx, eIdx, resumeMs) {
        serverIdx = sIdx;
        epIdx = eIdx;
        clearNextEpCard();
        var srv = servers[serverIdx];
        if (!srv || !srv.episodes[epIdx]) return;
        var ep = srv.episodes[epIdx];

        document.getElementById('hud-movie-title').textContent = currentMovie.name;
        document.getElementById('hud-ep-info').textContent = ep.name + (srv.episodes.length > 1 ? (' (' + (epIdx + 1) + '/' + srv.episodes.length + ')') : '');
        renderLangBadge(srv.name);
        setSpinner(true, 'Đang mở ' + currentMovie.name + ' · ' + ep.name + '...');
        buildHudControls();
        showHud(false);

        TPStorage.recordTaste(currentMovie, 2.0, srv.name);
        playToken++;
        var myToken = playToken;

        startStreamUrl(ep.url, resumeMs || 0, myToken, function (errMsg) {
            if (servers.length > 1) {
                var altIdx = (serverIdx + 1) % servers.length;
                var altEp = servers[altIdx].episodes[Math.min(epIdx, servers[altIdx].episodes.length - 1)];
                if (altEp && altEp.url !== ep.url) {
                    if (window.TPToast) TPToast('Nguồn chính lỗi, tự chuyển sang ' + servers[altIdx].name + '...');
                    serverIdx = altIdx;
                    renderLangBadge(servers[altIdx].name);
                    startStreamUrl(altEp.url, resumeMs || 0, myToken, function () {
                        setSpinner(false);
                        if (window.TPToast) TPToast('Không phát được luồng phim này (' + errMsg + ')');
                    });
                    return;
                }
            }
            TPApi.fetchNguonCFallback(currentMovie.name, ep.slug, function (fallbackUrl) {
                if (myToken !== playToken) return;
                if (fallbackUrl) {
                    if (window.TPToast) TPToast('Đang chuyển sang nguồn dự phòng NguonC...');
                    startStreamUrl(fallbackUrl, resumeMs || 0, myToken, function () {
                        setSpinner(false);
                        if (window.TPToast) TPToast('Lỗi phát phim: ' + errMsg);
                    });
                } else {
                    setSpinner(false);
                    if (window.TPToast) TPToast('Lỗi phát phim: ' + errMsg);
                }
            });
        });
    }

    function playLiveChannel(idx) {
        if (!liveChannels || liveChannels.length === 0) return;
        if (idx < 0) idx = liveChannels.length - 1;
        if (idx >= liveChannels.length) idx = 0;
        liveIdx = idx;
        var ch = liveChannels[liveIdx];

        document.getElementById('hud-movie-title').textContent = ch.name;
        document.getElementById('hud-ep-info').textContent = 'Kênh ' + (ch.num || (liveIdx + 1)) + ' · ' + (ch.groupLabel || 'Truyền hình Việt Nam');
        renderLangBadge('');
        setSpinner(true, 'Đang chuyển kênh: ' + ch.name + '...');
        buildHudControls();
        showHud(false);

        playToken++;
        var myToken = playToken;

        startStreamUrl(ch.url, 0, myToken, function () {
            if (myToken !== playToken) return;
            setSpinner(false);
            showHud(false);
            if (window.TPToast) TPToast('Kênh ' + ch.name + ' tạm gián đoạn — bấm CH+ để đổi kênh');
        });
    }

    function open(movie, srvList, sIdx, eIdx, resumeMs, onClose) {
        mode = 'vod';
        currentMovie = movie;
        servers = srvList || [];
        liveChannels = [];
        onCloseCallback = onClose || null;
        useAV = hasAVPlay();
        active = true;
        drawerOpen = false;
        hudFocusIdx = 0;

        updateModeChrome();
        document.body.className = 'playing-video';
        document.getElementById('player-overlay').className = 'overlay';
        document.getElementById('player-drawer').className = 'hidden';

        clearInterval(saveTimer);
        saveTimer = setInterval(function () {
            if (active && mode === 'vod' && playing && currentMs > 3000) persistProgress();
        }, 5000);

        playEpisode(sIdx || 0, eIdx || 0, resumeMs || 0);
    }

    function openLive(channelList, chIdx, onClose) {
        mode = 'live';
        currentMovie = null;
        servers = [];
        liveChannels = channelList || [];
        onCloseCallback = onClose || null;
        useAV = hasAVPlay();
        active = true;
        drawerOpen = false;
        hudFocusIdx = 2; // Focus "Danh sách kênh" by default in Live HUD

        clearInterval(saveTimer);
        clearNextEpCard();
        updateModeChrome();
        document.body.className = 'playing-video';
        document.getElementById('player-overlay').className = 'overlay';
        document.getElementById('player-drawer').className = 'hidden';

        playLiveChannel(chIdx || 0);
    }

    function close() {
        if (!active) return;
        persistProgress();
        playToken++;
        clearTimeout(hudTimer);
        clearInterval(saveTimer);
        clearNextEpCard();
        stopCurrentEngine();
        active = false;
        drawerOpen = false;
        document.body.className = '';
        document.getElementById('player-overlay').className = 'overlay hidden';
        if (onCloseCallback) onCloseCallback();
    }

    function togglePlayPause() {
        if (!active) return;
        if (useAV) {
            try {
                var st = webapis.avplay.getState();
                if (st === 'PLAYING') {
                    webapis.avplay.pause();
                    playing = false;
                    persistProgress();
                } else {
                    webapis.avplay.play();
                    playing = true;
                }
            } catch (e) {}
        } else if (html5El) {
            if (html5El.paused) { html5El.play(); playing = true; }
            else { html5El.pause(); playing = false; }
        }
        buildHudControls();
        showHud(playing);
    }

    function seekBy(deltaMs) {
        if (!active || mode !== 'vod') return;
        var target = Math.max(0, currentMs + deltaMs);
        if (durationMs > 0) target = Math.min(durationMs - 2000, target);
        currentMs = target;
        updateProgressUI();
        showHud(true);
        if (useAV) {
            try { webapis.avplay.seekTo(target); } catch (e) {}
        } else if (html5El) {
            html5El.currentTime = target / 1000;
        }
    }

    function switchLanguageMidPlayback() {
        if (mode !== 'vod' || servers.length <= 1) return;
        var nextSrvIdx = (serverIdx + 1) % servers.length;
        var savedMs = currentMs;
        var targetEpIdx = Math.min(epIdx, servers[nextSrvIdx].episodes.length - 1);
        if (window.TPToast) TPToast('Chuyển sang ' + servers[nextSrvIdx].name + '...');
        playEpisode(nextSrvIdx, targetEpIdx, savedMs);
    }

    // ---------- In-Player Drawer (VOD Episodes/Servers OR Live TV Channels) ----------
    function openDrawer() {
        drawerOpen = true;
        if (mode === 'live') {
            drawerZone = 'channels';
            drawerChFocus = liveIdx;
        } else {
            drawerServerFocus = serverIdx;
            drawerEpFocus = epIdx;
            drawerZone = servers.length > 1 ? 'servers' : 'episodes';
        }
        document.getElementById('player-drawer').className = '';
        showHud(false);
        renderDrawer();
    }

    function closeDrawer() {
        drawerOpen = false;
        document.getElementById('player-drawer').className = 'hidden';
        showHud(true);
    }

    function renderDrawer() {
        var titleEl = document.getElementById('drawer-title');
        var srvEl = document.getElementById('drawer-servers');
        var listEl = document.getElementById('drawer-list');

        if (mode === 'live') {
            if (titleEl) titleEl.textContent = 'Kênh TV (' + liveChannels.length + ')';
            srvEl.innerHTML = '';
            var pageSize = 12;
            var startCh = Math.max(0, Math.min(liveChannels.length - pageSize, drawerChFocus - 4));
            var endCh = Math.min(liveChannels.length, startCh + pageSize);
            var chHtml = '';
            for (var c = startCh; c < endCh; c++) {
                var ch = liveChannels[c];
                var favMark = TPStorage.isFavChannel(ch.id) ? '★ ' : '';
                var cCls = 'drawer-ch-item' + (c === liveIdx ? ' current' : '') + (c === drawerChFocus ? ' focused' : '');
                chHtml += '<div class="' + cCls + '">' +
                    '<div class="drawer-ch-left"><span class="drawer-ch-num">' + (ch.num || (c + 1)) + '</span>' + esc(favMark + ch.name) + '</div>' +
                    '<span class="live-dot-badge">' + (c === liveIdx ? 'ĐANG XEM' : 'LIVE') + '</span>' +
                    '</div>';
            }
            listEl.innerHTML = chHtml;
            return;
        }

        if (titleEl) titleEl.textContent = 'Chọn tập / Ngôn ngữ';
        var sHtml = '';
        for (var i = 0; i < servers.length; i++) {
            var cls = 'chip' + (i === serverIdx ? ' selected' : '') + (drawerZone === 'servers' && i === drawerServerFocus ? ' focused' : '');
            sHtml += '<div class="' + cls + '">' + esc(servers[i].name) + '</div>';
        }
        srvEl.innerHTML = sHtml;

        var eps = (servers[serverIdx] && servers[serverIdx].episodes) ? servers[serverIdx].episodes : [];
        var start = Math.max(0, Math.floor(drawerEpFocus / 36) * 36);
        var end = Math.min(eps.length, start + 36);
        var eHtml = '';
        for (var j = start; j < end; j++) {
            var eCls = 'ep-btn' + (j === epIdx ? ' current' : '') + (drawerZone === 'episodes' && j === drawerEpFocus ? ' focused' : '');
            eHtml += '<div class="' + eCls + '">' + esc(eps[j].name) + '</div>';
        }
        listEl.innerHTML = eHtml;
    }

    function handleDrawerKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            closeDrawer();
            return true;
        }
        if (mode === 'live') {
            if (code === 38) {
                drawerChFocus = (drawerChFocus - 1 + liveChannels.length) % liveChannels.length;
                renderDrawer();
            } else if (code === 40) {
                drawerChFocus = (drawerChFocus + 1) % liveChannels.length;
                renderDrawer();
            } else if (code === 37) {
                drawerChFocus = Math.max(0, drawerChFocus - 10);
                renderDrawer();
            } else if (code === 39) {
                drawerChFocus = Math.min(liveChannels.length - 1, drawerChFocus + 10);
                renderDrawer();
            } else if (code === 13) {
                var pick = drawerChFocus;
                closeDrawer();
                playLiveChannel(pick);
            }
            return true;
        }

        var eps = (servers[serverIdx] && servers[serverIdx].episodes) ? servers[serverIdx].episodes : [];
        if (drawerZone === 'servers') {
            if (code === 37 && drawerServerFocus > 0) { drawerServerFocus--; renderDrawer(); }
            else if (code === 39 && drawerServerFocus + 1 < servers.length) { drawerServerFocus++; renderDrawer(); }
            else if (code === 40 && eps.length > 0) { drawerZone = 'episodes'; renderDrawer(); }
            else if (code === 13) {
                var saved = currentMs;
                var newEp = Math.min(epIdx, servers[drawerServerFocus].episodes.length - 1);
                closeDrawer();
                playEpisode(drawerServerFocus, newEp, saved);
            }
            return true;
        }
        var cols = 3;
        if (code === 37 && drawerEpFocus > 0) { drawerEpFocus--; renderDrawer(); }
        else if (code === 39 && drawerEpFocus + 1 < eps.length) { drawerEpFocus++; renderDrawer(); }
        else if (code === 38) {
            if (drawerEpFocus >= cols) { drawerEpFocus -= cols; renderDrawer(); }
            else if (servers.length > 1) { drawerZone = 'servers'; renderDrawer(); }
        } else if (code === 40 && drawerEpFocus + cols < eps.length) {
            drawerEpFocus += cols; renderDrawer();
        } else if (code === 13) {
            var chosen = drawerEpFocus;
            closeDrawer();
            playEpisode(serverIdx, chosen, 0);
        }
        return true;
    }

    function runHudAction(id) {
        if (id === 'playpause') togglePlayPause();
        else if (id === 'rew') seekBy(-15000);
        else if (id === 'ff') seekBy(15000);
        else if (id === 'next') playEpisode(serverIdx, epIdx + 1, 0);
        else if (id === 'switchlang') switchLanguageMidPlayback();
        else if (id === 'drawer') openDrawer();
        else if (id === 'ch_prev') playLiveChannel(liveIdx - 1);
        else if (id === 'ch_next') playLiveChannel(liveIdx + 1);
        else if (id === 'reload') playLiveChannel(liveIdx);
        else if (id === 'ch_fav') {
            var ch = liveChannels[liveIdx];
            if (ch) {
                var added = TPStorage.toggleFavChannel(ch);
                if (window.TPToast) TPToast(added ? ('Đã lưu kênh ' + ch.name) : ('Đã bỏ lưu kênh ' + ch.name));
                buildHudControls();
                showHud(true);
            }
        } else if (id === 'aspect') {
            aspectFull = !aspectFull;
            applyDisplayMode();
            buildHudControls();
            showHud(true);
        }
    }

    function handleKey(code) {
        if (!active) return false;
        if (drawerOpen) return handleDrawerKey(code);

        // Next-ep prompt quick accept
        if (mode === 'vod' && nextCardShown && code === 13) {
            clearNextEpCard();
            playEpisode(serverIdx, epIdx + 1, 0);
            return true;
        }

        // Back / Stop
        if (code === 10009 || code === 27 || code === 8 || code === 413) {
            close();
            return true;
        }

        // Live TV dedicated keys: Channel Up (427) / Channel Down (428)
        if (mode === 'live') {
            if (code === 427) { playLiveChannel(liveIdx + 1); return true; }
            if (code === 428) { playLiveChannel(liveIdx - 1); return true; }
            if (!hudVisible) {
                if (code === 38) { playLiveChannel(liveIdx + 1); return true; }
                if (code === 40) { playLiveChannel(liveIdx - 1); return true; }
                showHud(true);
                return true;
            }
            showHud(true);
            if (code === 37 && hudFocusIdx > 0) { hudFocusIdx--; buildHudControls(); }
            else if (code === 39 && hudFocusIdx + 1 < hudButtons.length) { hudFocusIdx++; buildHudControls(); }
            else if (code === 38) { hideHud(); }
            else if (code === 13 && hudButtons[hudFocusIdx]) { runHudAction(hudButtons[hudFocusIdx].id); }
            return true;
        }

        // VOD Hardware media keys
        if (code === 415 || code === 19 || code === 10252 || code === 32) {
            togglePlayPause();
            return true;
        }
        if (code === 412) { seekBy(-15000); return true; }
        if (code === 417) { seekBy(15000); return true; }
        if (code === 423) {
            var s = servers[serverIdx];
            if (s && epIdx + 1 < s.episodes.length) playEpisode(serverIdx, epIdx + 1, 0);
            return true;
        }
        if (code === 422 && epIdx > 0) {
            playEpisode(serverIdx, epIdx - 1, 0);
            return true;
        }

        if (!hudVisible) {
            if (code === 37) { seekBy(-15000); return true; }
            if (code === 39) { seekBy(15000); return true; }
            if (code === 13) { togglePlayPause(); return true; }
            showHud(true);
            return true;
        }

        showHud(true);
        if (code === 37) {
            if (hudFocusIdx > 0) { hudFocusIdx--; buildHudControls(); }
            else { seekBy(-15000); }
        } else if (code === 39) {
            if (hudFocusIdx + 1 < hudButtons.length) { hudFocusIdx++; buildHudControls(); }
            else { seekBy(15000); }
        } else if (code === 38) {
            hideHud();
        } else if (code === 13) {
            if (hudButtons[hudFocusIdx]) runHudAction(hudButtons[hudFocusIdx].id);
        }
        return true;
    }

    return {
        isActive: function () { return active; },
        getState: function () {
            return {
                active: active,
                mode: mode,
                playing: playing,
                useAV: useAV,
                avState: useAV ? (function () { try { return webapis.avplay.getState(); } catch (e) { return 'ERR'; } })() : 'HTML5',
                currentMs: currentMs,
                durationMs: durationMs,
                movie: currentMovie ? currentMovie.name : null,
                server: servers[serverIdx] ? servers[serverIdx].name : null,
                channel: (mode === 'live' && liveChannels[liveIdx]) ? liveChannels[liveIdx].name : null
            };
        },
        open: open,
        openLive: openLive,
        close: close,
        handleKey: handleKey
    };
})();
