/* TanTV Hardware AVPlay Video & Live TV Player (with HTML5 fallback) — Pure ES5 */
var TPPlayer = (function () {
    'use strict';

    var PREPARE_TIMEOUT_MS = 15000;
    // AVPlay buffer sizes (seconds). Too small (1-2s) makes the player drain its buffer
    // almost immediately and stall again and again — spinner flickering on/off.
    // VOD can afford a deeper buffer; live keeps it shorter to stay near the live edge.
    var VOD_BUFFER_FOR_PLAY_SEC = 6;
    var VOD_BUFFER_FOR_RESUME_SEC = 8;
    var LIVE_BUFFER_FOR_PLAY_SEC = 5;
    var LIVE_BUFFER_FOR_RESUME_SEC = 8;
    // Hide brief mid-playback rebuffer blips: only show the spinner if a stall lasts this long
    var REBUFFER_SPINNER_DELAY_MS = 900;
    // Repeated LEFT/RIGHT presses are merged into ONE seekTo after the user pauses this long.
    // Firing seekTo on every press (while the previous seek is still running) made AVPlay
    // jump back and forth, and oncurrentplaytime kept dragging the bar back to the old time.
    var SEEK_COMMIT_DELAY_MS = 550;
    var SEEK_GUARD_MS = 10000;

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

    // Diagnostics & lifecycle state
    var lastError = null;
    var startupMs = 0;
    var attemptStartTs = 0;
    var currentStreamUrl = '';
    var prepareWatchdog = null;
    var liveReconnectTimer = null;
    var rebufferTimer = null;

    // Seek state
    var seekPendingMs = -1;     // target chosen by the user but not yet sent to the engine
    var seekCommitTimer = null;
    var seekInFlight = false;   // engine is seeking; ignore stale play-time callbacks meanwhile
    var seekGuardTimer = null;
    // Resume position for the stream being opened: AVPlay on Tizen 3 sometimes lands far from a
    // seekTo() issued before play(), so the position is checked again once playback runs.
    var resumeTargetMs = 0;
    var resumeChecked = false;
    // AVPlay (Tizen 3) silently ignores seekTo() while it is still buffering after a previous
    // seek, so seeks wait for buffering to finish and are verified afterwards.
    var avBuffering = false;
    var seekDeferred = false;
    var seekVerifyTimer = null;
    var seekRetries = 0;
    var lastSeekTarget = -1;
    var seekLog = [];   // last seek events, exposed by getState() for diagnostics
    function slog(what, a, b) {
        seekLog.push([Math.round((Date.now() - attemptStartTs) / 100) / 10, what, a, b]);
        if (seekLog.length > 30) seekLog.shift();
    }

    // Scrub mode (UP on the HUD): move a marker along the timeline, OK to jump there
    var scrubbing = false;
    var scrubTargetMs = 0;
    var scrubLastKeyTs = 0;
    var scrubRepeat = 0;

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
    var guideFocus = 0;
    var guideData = null;     // TPGuide.schedule() of the current channel while the guide is open
    var hudFocusIdx = 0;
    var hudButtons = [];
    var onCloseCallback = null;
    var html5El = null;
    var hlsInstance = null;
    var nextStreamDirect = false;  // web: load the next live stream without the proxy       // hls.js engine for browsers / Android WebView without native HLS
    var hlsJsState = 'none';      // 'none' | 'loading' | 'ready' | 'failed'
    var hlsJsWaiters = [];
    var playToken = 0;

    /* Minimal inline geometric SVG fallbacks in case window.TPIcons is unavailable */
    var FALLBACK_ICONS = {
        play: { fill: true, body: '<path d="M7.2 4.86C6.45 4.42 5.5 4.96 5.5 5.83v12.34c0 .87.95 1.41 1.7.97l10.65-6.17c.75-.43.75-1.51 0-1.94L7.2 4.86z"></path>' },
        pause: { fill: true, body: '<rect x="5.5" y="4.5" width="4.5" height="15" rx="1.4"></rect><rect x="14" y="4.5" width="4.5" height="15" rx="1.4"></rect>' },
        rewind15: { fill: false, body: '<path d="M4.3 9.7A8.3 8.3 0 1 0 12 4.8"></path><polyline points="14.5 2.2 11.4 4.8 14.5 7.4"></polyline><path d="M9 11.6l1.2-1v5.6"></path><path d="M15.8 10.6h-2.5l-.2 2.3c.35-.25.8-.38 1.3-.38 1 0 1.7.7 1.7 1.78 0 1.15-.8 1.9-1.95 1.9-.7 0-1.28-.28-1.65-.75"></path>' },
        forward15: { fill: false, body: '<path d="M19.7 9.7A8.3 8.3 0 1 1 12 4.8"></path><polyline points="9.5 2.2 12.6 4.8 9.5 7.4"></polyline><path d="M9 11.6l1.2-1v5.6"></path><path d="M15.8 10.6h-2.5l-.2 2.3c.35-.25.8-.38 1.3-.38 1 0 1.7.7 1.7 1.78 0 1.15-.8 1.9-1.95 1.9-.7 0-1.28-.28-1.65-.75"></path>' },
        next: { fill: false, body: '<polygon points="5.5 6 14.5 12 5.5 18 5.5 6" fill="currentColor"></polygon><line x1="18.5" y1="5.5" x2="18.5" y2="18.5"></line>' },
        'ch-prev': { fill: false, body: '<line x1="5.5" y1="5.5" x2="5.5" y2="18.5"></line><polygon points="18.5 6 9.5 12 18.5 18 18.5 6" fill="currentColor"></polygon>' },
        'ch-next': { fill: false, body: '<polygon points="5.5 6 14.5 12 5.5 18 5.5 6" fill="currentColor"></polygon><line x1="18.5" y1="5.5" x2="18.5" y2="18.5"></line>' },
        subtitles: { fill: false, body: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"></rect><line x1="6.5" y1="12" x2="10.5" y2="12"></line><line x1="13.5" y1="12" x2="17.5" y2="12"></line><line x1="6.5" y1="15.5" x2="13.5" y2="15.5"></line><line x1="16" y1="15.5" x2="17.5" y2="15.5"></line>' },
        mic: { fill: false, body: '<rect x="9" y="2.5" width="6" height="11" rx="3"></rect><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0"></path><line x1="12" y1="17" x2="12" y2="21"></line><line x1="8.5" y1="21" x2="15.5" y2="21"></line>' },
        episodes: { fill: false, body: '<rect x="3.5" y="8" width="17" height="12" rx="2"></rect><line x1="6" y1="4.5" x2="18" y2="4.5"></line><polygon points="10.2 11.3 15 14 10.2 16.7 10.2 11.3" fill="currentColor" stroke="none"></polygon>' },
        channels: { fill: false, body: '<line x1="8.5" y1="6.5" x2="20" y2="6.5"></line><line x1="8.5" y1="12" x2="20" y2="12"></line><line x1="8.5" y1="17.5" x2="20" y2="17.5"></line><circle cx="4.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="4.5" cy="17.5" r="1.2" fill="currentColor" stroke="none"></circle>' },
        'aspect-full': { fill: false, body: '<polyline points="4 9 4 5 8 5"></polyline><polyline points="20 9 20 5 16 5"></polyline><polyline points="4 15 4 19 8 19"></polyline><polyline points="20 15 20 19 16 19"></polyline>' },
        'aspect-fit': { fill: false, body: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><line x1="3" y1="8.2" x2="21" y2="8.2"></line><line x1="3" y1="15.8" x2="21" y2="15.8"></line>' },
        reload: { fill: false, body: '<polyline points="21 4.5 21 10 15.5 10"></polyline><path d="M19.8 14.5a8.5 8.5 0 1 1-2.1-8.7L21 10"></path>' },
        star: { fill: false, body: '<polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.7 12 17.6 6.2 20.7 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"></polygon>' },
        'star-filled': { fill: true, body: '<path d="M12 2.5l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.56l-5.9 3.11 1.13-6.57-4.78-4.66 6.6-.96L12 2.5z"></path>' },
        'chevron-left': { fill: false, body: '<polyline points="15 18 9 12 15 6"></polyline>' },
        'chevron-right': { fill: false, body: '<polyline points="9 18 15 12 9 6"></polyline>' },
        'chevron-up': { fill: false, body: '<polyline points="18 15 12 9 6 15"></polyline>' },
        'chevron-down': { fill: false, body: '<polyline points="6 9 12 15 18 9"></polyline>' }
    };

    function icon(name, size, extraClass) {
        if (window.TPIcons && window.TPIcons.svg) {
            var out = window.TPIcons.svg(name, size, extraClass);
            if (out) return out;
        }
        var def = FALLBACK_ICONS[name];
        if (!def) return '';
        var s = (size && size > 0) ? parseInt(size, 10) : 24;
        var cls = 'tp-ico tp-ico-' + name + (extraClass ? (' ' + extraClass) : '');
        var attrs = def.fill
            ? 'fill="currentColor" stroke="none"'
            : 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
        return '<svg class="' + cls + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" ' + attrs + ' aria-hidden="true" focusable="false">' + def.body + '</svg>';
    }

    function hasAVPlay() {
        try {
            return !!(window.webapis && window.webapis.avplay);
        } catch (e) {
            return false;
        }
    }

    function addClass(el, cls) {
        if (!el || !cls) return;
        var cur = el.className || '';
        var re = new RegExp('(^|\\s)' + cls + '(\\s|$)');
        if (!re.test(cur)) {
            el.className = cur ? (cur + ' ' + cls) : cls;
        }
    }

    function removeClass(el, cls) {
        if (!el || !cls) return;
        var cur = el.className || '';
        if (!cur) return;
        var re = new RegExp('(^|\\s)' + cls + '(?=\\s|$)', 'g');
        el.className = cur.replace(re, ' ').replace(/\s+/g, ' ').trim();
    }

    function setPlayingSurfaceClasses(isPlaying, isHtml5) {
        if (isPlaying) {
            addClass(document.documentElement, 'playing-video');
            addClass(document.body, 'playing-video');
            if (isHtml5) {
                addClass(document.body, 'playing-html5');
            } else {
                removeClass(document.body, 'playing-html5');
            }
        } else {
            removeClass(document.documentElement, 'playing-video');
            removeClass(document.body, 'playing-video');
            removeClass(document.body, 'playing-html5');
        }
    }

    function esc(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function pad2(n) {
        var num = parseInt(n, 10);
        if (isNaN(num) || num < 0) num = 0;
        return num < 10 ? ('0' + num) : String(num);
    }

    function fmtTime(ms) {
        if (!ms || ms < 0) ms = 0;
        var sec = Math.floor(ms / 1000);
        var h = Math.floor(sec / 3600);
        var m = Math.floor((sec % 3600) / 60);
        var s = sec % 60;
        return h > 0 ? (h + ':' + pad2(m) + ':' + pad2(s)) : (pad2(m) + ':' + pad2(s));
    }

    function shortServerName(name) {
        var s = String(name || '').replace(/^\s+|\s+$/g, '');
        if (!s) return 'Nguồn khác';
        var paren = /\(([^)]+)\)/.exec(s);
        if (paren && s.charAt(0) === '#') {
            var numMatch = /#\s*(\d+)/.exec(s);
            s = paren[1] + (numMatch ? (' #' + numMatch[1]) : '');
        }
        if (s.length > 20) s = s.slice(0, 19) + '…';
        return s;
    }

    function kbd(innerHtml) {
        return '<span class="hud-kbd">' + innerHtml + '</span>';
    }

    function hintItem(keysHtml, label) {
        return '<span class="hud-hint-item">' + keysHtml + '<span class="hud-hint-text">' + esc(label) + '</span></span>';
    }

    // Web only: optional stream proxy (proxy/worker.js) for live channels that browsers block
    function webStreamProxy() {
        var B = window.TANTV_BUILD || {};
        if (B.platform !== 'web' && B.platform !== 'dev') return '';
        var configured = (window.TPRemote && TPRemote.get('web.streamProxy', '')) || '';
        if (configured) return configured;
        // Served by our Cloudflare Worker: its /proxy endpoint is right here
        return (B.otaBase && (location.origin + '/') === B.otaBase) ? '/proxy' : '';
    }

    function proxied(proxy, u) {
        return proxy + (proxy.indexOf('?') >= 0 ? '&' : '?') + 'url=' + encodeURIComponent(u);
    }

    function translateError(raw) {
        var s = String(raw || '');
        if (s === 'WEB_BLOCKED' || s === 'MIXED_CONTENT') return 'nguồn này chặn trình duyệt web (xem được trên TV / Android TV)';
        var up = s.toUpperCase();
        if (up.indexOf('TIMEOUT') !== -1) return 'Quá thời gian chờ kết nối luồng (15s)';
        if (up.indexOf('CONNECTION_FAILED') !== -1 || up.indexOf('NETWORK') !== -1) return 'Không kết nối được máy chủ phát';
        if (up.indexOf('NOT_SUPPORTED_FILE') !== -1 || up.indexOf('NOT_SUPPORTED_FORMAT') !== -1) return 'Định dạng luồng video không được TV hỗ trợ';
        if (up.indexOf('INVALID_URI') !== -1 || up.indexOf('EMPTY_URL') !== -1) return 'Đường dẫn luồng phát không hợp lệ';
        if (up.indexOf('INVALID_STATE') !== -1) return 'Trình phát TV gặp lỗi trạng thái';
        if (up.indexOf('HTML5') !== -1) return 'Trình duyệt không hỗ trợ trực tiếp định dạng HLS';
        return s ? ('Lỗi luồng phát (' + s + ')') : 'Không thể kết nối luồng phát';
    }

    function setSpinner(show, text) {
        var el = document.getElementById('player-spinner');
        var tx = document.getElementById('player-spinner-text');
        if (text && tx) tx.textContent = text;
        if (el) el.className = show ? '' : 'hidden';
    }

    function clearPrepareWatchdog() {
        if (prepareWatchdog) {
            clearTimeout(prepareWatchdog);
            prepareWatchdog = null;
        }
    }

    function clearRebufferTimer() {
        if (rebufferTimer) {
            clearTimeout(rebufferTimer);
            rebufferTimer = null;
        }
    }

    function clearLiveReconnect() {
        if (liveReconnectTimer) {
            clearTimeout(liveReconnectTimer);
            liveReconnectTimer = null;
        }
    }

    function renderLangBadge(serverName) {
        var el = document.getElementById('hud-lang-badge');
        if (!el) return;
        if (mode === 'live') {
            el.innerHTML = '<span class="hud-live-pill"><span class="hud-live-dot"></span>TRỰC TIẾP</span>';
            return;
        }
        var flags = (window.TPApi && TPApi.parseLangFlags) ? TPApi.parseLangFlags(serverName) : { list: [] };
        var html = '';
        for (var i = 0; i < flags.list.length; i++) {
            html += '<span class="hud-meta-pill"><span class="hud-lang-dot dot-' + esc(flags.list[i].cls) + '"></span>' + esc(flags.list[i].label) + '</span>';
        }
        el.innerHTML = html;
    }

    function renderVodHeader(ep, srv) {
        var titleEl = document.getElementById('hud-movie-title');
        var infoEl = document.getElementById('hud-ep-info');
        if (titleEl && currentMovie) {
            titleEl.innerHTML = '<span class="hud-title-text">' + esc(currentMovie.name) + '</span>';
        }
        if (infoEl && ep) {
            var countStr = (srv && srv.episodes && srv.episodes.length > 1)
                ? (' (' + (epIdx + 1) + '/' + srv.episodes.length + ')')
                : '';
            infoEl.textContent = ep.name + countStr;
        }
        renderLangBadge(srv ? srv.name : '');
    }

    function renderLiveHeader(ch) {
        var titleEl = document.getElementById('hud-movie-title');
        var infoEl = document.getElementById('hud-ep-info');
        if (titleEl && ch) {
            var chNum = pad2(ch.num || (liveIdx + 1));
            var nameUpper = String(ch.name || '').toUpperCase();
            var hdHtml = (ch.quality === 'HD' && nameUpper.indexOf('HD') === -1)
                ? '<span class="hud-ch-hd-tag">HD</span>'
                : '';
            titleEl.innerHTML =
                '<span class="hud-ch-pill">CH ' + esc(chNum) + '</span>' +
                '<span class="hud-title-text">' + esc(ch.name) + '</span>' +
                hdHtml;
        }
        if (infoEl && ch) {
            var nn = window.TPGuide ? TPGuide.nowNext(ch) : {};
            if (nn.now) {
                infoEl.textContent = 'Đang phát: ' + nn.now.title + ' (' + TPGuide.fmtHm(nn.now.start) + '–' + TPGuide.fmtHm(nn.now.end) + ')' +
                    (nn.next ? ('  ·  Tiếp theo ' + TPGuide.fmtHm(nn.next.start) + ': ' + nn.next.title) : '');
            } else {
                infoEl.textContent = ch.groupLabel || 'Truyền hình Việt Nam';
            }
        }
        renderLangBadge('');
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
                    hintItem(kbd('CH+ / CH-'), 'Đổi kênh') +
                    hintItem(kbd(icon('chevron-left', 12)) + kbd(icon('chevron-right', 12)), 'Chọn chức năng') +
                    hintItem(kbd('OK'), 'Xác nhận') +
                    hintItem(kbd('BACK'), 'Thoát kênh');
            } else {
                hintsEl.innerHTML =
                    hintItem(kbd(icon('chevron-left', 12)) + kbd(icon('chevron-right', 12)), 'Tua 15s') +
                    hintItem(kbd('OK'), 'Tạm dừng / Phát') +
                    hintItem(kbd(icon('chevron-up', 12)), 'Tua nhanh') +
                    hintItem(kbd(icon('chevron-down', 12)), 'Ẩn điều khiển') +
                    hintItem(kbd('BACK'), 'Thoát');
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
            var isFav = (ch && window.TPStorage && TPStorage.isFavChannel) ? TPStorage.isFavChannel(ch.id) : false;
            hudButtons = [
                { id: 'ch_prev', kind: 'circle', icon: 'ch-prev', icoSize: 22, label: '' },
                { id: 'ch_next', kind: 'circle', icon: 'ch-next', icoSize: 22, label: '' },
                { id: 'drawer', kind: 'pill', icon: 'channels', icoSize: 18, label: 'Danh sách kênh' },
                { id: 'guide', kind: 'pill', icon: 'clock', icoSize: 17, label: 'Lịch phát sóng' },
                { id: 'ch_fav', kind: 'pill', icon: isFav ? 'star-filled' : 'star', icoSize: 18, label: isFav ? 'Đã lưu' : 'Lưu kênh', isFav: isFav },
                { id: 'reload', kind: 'pill', icon: 'reload', icoSize: 17, label: 'Tải lại' },
                { id: 'aspect', kind: 'pill', icon: aspectFull ? 'aspect-full' : 'aspect-fit', icoSize: 17, label: aspectFull ? 'Tỉ lệ: Đầy' : 'Tỉ lệ: Vừa' }
            ];
        } else {
            var srv = servers[serverIdx];
            var eps = srv ? srv.episodes : [];
            hudButtons = [
                { id: 'playpause', kind: 'hero', icon: playing ? 'pause' : 'play', icoSize: 26, label: '' },
                { id: 'rew', kind: 'circle', icon: 'rewind15', icoSize: 24, label: '' },
                { id: 'ff', kind: 'circle', icon: 'forward15', icoSize: 24, label: '' }
            ];
            if (epIdx + 1 < eps.length) {
                hudButtons.push({ id: 'next', kind: 'pill', icon: 'next', icoSize: 17, label: 'Tập tiếp' });
            }
            if (servers.length > 1) {
                // One pill per audio/subtitle version: OK switches instantly and keeps the position
                for (var li = 0; li < servers.length && li < 4; li++) {
                    var lf = (window.TPApi && TPApi.parseLangFlags) ? TPApi.parseLangFlags(servers[li].name) : {};
                    hudButtons.push({
                        id: 'lang:' + li,
                        kind: 'pill',
                        icon: (lf.hasTM || lf.hasLT) ? 'mic' : 'subtitles',
                        icoSize: 17,
                        label: shortServerName(servers[li].name),
                        isCurrent: li === serverIdx
                    });
                }
            }
            if (eps.length > 1 || servers.length > 1) {
                hudButtons.push({ id: 'drawer', kind: 'pill', icon: 'episodes', icoSize: 17, label: 'Danh sách tập' });
            }
            hudButtons.push({ id: 'aspect', kind: 'pill', icon: aspectFull ? 'aspect-full' : 'aspect-fit', icoSize: 17, label: aspectFull ? 'Tỉ lệ: Đầy' : 'Tỉ lệ: Vừa' });
        }

        if (hudFocusIdx >= hudButtons.length) hudFocusIdx = 0;
        var wrap = document.getElementById('hud-controls');
        if (!wrap) return;
        var html = '';
        var dividerInserted = false;
        for (var i = 0; i < hudButtons.length; i++) {
            var btn = hudButtons[i];
            if (btn.kind === 'pill' && !dividerInserted) {
                html += '<div class="hud-divider"></div>';
                dividerInserted = true;
            }
            var cls = 'hud-btn hud-btn-' + btn.kind;
            if (btn.isFav) cls += ' is-fav';
            if (btn.isCurrent) cls += ' is-current';
            if (i === hudFocusIdx) cls += ' focused';
            var inner = '<span class="hud-btn-ico">' + icon(btn.icon, btn.icoSize) + '</span>';
            if (btn.label) {
                inner += '<span class="hud-btn-label">' + esc(btn.label) + '</span>';
            }
            html += '<div class="' + cls + '" data-id="' + esc(btn.id) + '">' + inner + '</div>';
        }
        wrap.innerHTML = html;
    }

    function showHud(autoHide) {
        if (drawerOpen) return;
        if (mode === 'live' && !hudVisible && liveChannels[liveIdx]) renderLiveHeader(liveChannels[liveIdx]);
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
        if (scrubbing) return;
        if (!playing && !drawerOpen) return;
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

    function renderNextEpCountdown(cntEl, sec) {
        if (!cntEl) return;
        cntEl.innerHTML =
            'Tự phát sau <strong>' + sec + 's</strong>' +
            '<span class="next-ep-sep"></span>' +
            kbd('OK') + 'Xem ngay';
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
        renderNextEpCountdown(cntEl, nextSeconds);
        if (card) card.className = '';

        clearInterval(nextCountdownTimer);
        nextCountdownTimer = setInterval(function () {
            nextSeconds--;
            renderNextEpCountdown(cntEl, nextSeconds);
            if (nextSeconds <= 0) {
                clearNextEpCard();
                playEpisode(serverIdx, epIdx + 1, 0);
            }
        }, 1000);
    }

    function persistProgress() {
        if (mode !== 'vod' || !currentMovie || currentMovie.noHistory || !servers[serverIdx]) return;
        var ep = servers[serverIdx].episodes[epIdx];
        if (!ep) return;
        TPStorage.saveProgress(currentMovie, ep.slug, ep.name, servers[serverIdx].name, currentMs, durationMs);
    }

    function stopCurrentEngine() {
        clearPrepareWatchdog();
        clearRebufferTimer();
        resetSeekState();
        seekLog = [];
        if (scrubbing) {
            scrubbing = false;
            renderScrub();
        }
        previewStop();
        clearLiveReconnect();
        if (useAV) {
            var st = '';
            try { st = webapis.avplay.getState(); } catch (e0) {}
            if (st && st !== 'NONE' && st !== 'IDLE') {
                try { webapis.avplay.stop(); } catch (e1) {}
            }
            if (st !== 'NONE') {
                try { webapis.avplay.close(); } catch (e2) {}
            }
        }
        if (hlsInstance) {
            try { hlsInstance.destroy(); } catch (eH) {}
            hlsInstance = null;
        }
        if (html5El) {
            try {
                html5El.onwaiting = null;
                html5El.onplaying = null;
                html5El.onended = null;
                html5El.onloadedmetadata = null;
                html5El.ontimeupdate = null;
                html5El.onerror = null;
                html5El.onseeked = null;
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

    // End of stream: live streams reconnect, VOD continues with the next episode or closes
    function handleStreamEnded(myToken) {
        if (myToken !== playToken || !active) return;
        if (mode === 'live') {
            clearLiveReconnect();
            liveReconnectTimer = setTimeout(function () {
                if (myToken === playToken && active && mode === 'live') {
                    playLiveChannel(liveIdx);
                }
            }, 700);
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
    }

    function onPlaybackStarted() {
        playing = true;
        startupMs = Date.now() - attemptStartTs;
        setSpinner(false);
        buildHudControls();
        showHud(true);
        if (mode === 'live' && window.TPIptv && TPIptv.reportChannelResult) {
            TPIptv.reportChannelResult(liveChannels[liveIdx], true);
        }
    }

    // Lazy-load hls.js (bundled at js/vendor/hls.min.js) only on engines that need it
    function loadHlsJs(cb) {
        if (hlsJsState === 'ready') return cb(true);
        if (hlsJsState === 'failed') return cb(false);
        hlsJsWaiters.push(cb);
        if (hlsJsState === 'loading') return;
        hlsJsState = 'loading';
        var sc = document.createElement('script');
        sc.src = 'js/vendor/hls.min.js';
        sc.onload = function () {
            hlsJsState = window.Hls ? 'ready' : 'failed';
            flush();
        };
        sc.onerror = function () {
            hlsJsState = 'failed';
            flush();
        };
        document.body.appendChild(sc);
        function flush() {
            var w = hlsJsWaiters;
            hlsJsWaiters = [];
            for (var i = 0; i < w.length; i++) w[i](hlsJsState === 'ready');
        }
    }

    function wantsHlsJs(url, el) {
        if (!/\.m3u8(\?|#|$)/i.test(url)) return false;
        var ua = navigator.userAgent || '';
        var safari = /Safari/.test(ua) && !/Chrome|Chromium|Android/.test(ua);
        if (safari && el.canPlayType('application/vnd.apple.mpegurl')) return false; // native HLS is best there
        return !!(window.MediaSource || window.WebKitMediaSource);
    }

    function startStreamUrl(url, resumeMs, myToken, onFail) {
        stopCurrentEngine();
        durationMs = 0;
        currentMs = resumeMs || 0;
        startupMs = 0;
        lastError = null;
        currentStreamUrl = url || '';
        attemptStartTs = Date.now();
        resumeTargetMs = (mode === 'vod' && resumeMs > 5000) ? resumeMs : 0;
        resumeChecked = false;
        updateProgressUI();

        if (!url) {
            lastError = 'EMPTY_URL';
            if (onFail) onFail('EMPTY_URL');
            return;
        }

        var failed = false;
        function failOnce(rawErr) {
            if (failed || myToken !== playToken || !active) return;
            failed = true;
            clearPrepareWatchdog();
            lastError = String(rawErr || 'UNKNOWN');
            stopCurrentEngine();
            if (onFail) onFail(lastError);
        }

        // 15s watchdog so hanging prepareAsync / dead host triggers immediate failover
        prepareWatchdog = setTimeout(function () {
            failOnce('TIMEOUT_15S');
        }, PREPARE_TIMEOUT_MS);

        if (useAV) {
            setPlayingSurfaceClasses(true, false);
            try {
                webapis.avplay.open(url);
                applyDisplayMode();
                try {
                    webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_PLAY', 'PLAYER_BUFFER_SIZE_IN_SECOND',
                        mode === 'live' ? LIVE_BUFFER_FOR_PLAY_SEC : VOD_BUFFER_FOR_PLAY_SEC);
                } catch (e0) {}
                try {
                    webapis.avplay.setBufferingParam('PLAYER_BUFFER_FOR_RESUME', 'PLAYER_BUFFER_SIZE_IN_SECOND',
                        mode === 'live' ? LIVE_BUFFER_FOR_RESUME_SEC : VOD_BUFFER_FOR_RESUME_SEC);
                } catch (e1) {}

                webapis.avplay.setListener({
                    onbufferingstart: function () {
                        if (myToken !== playToken || !active) return;
                        avBuffering = true;
                        var msg = mode === 'live' ? 'Đang kết nối tín hiệu kênh...' : 'Đang đệm dữ liệu...';
                        if (!playing) {
                            // Initial load: spinner is already up, just update the text
                            setSpinner(true, msg);
                            return;
                        }
                        // Mid-playback stall: wait a moment before showing the spinner so
                        // sub-second rebuffers don't make it flash on and off
                        clearRebufferTimer();
                        rebufferTimer = setTimeout(function () {
                            rebufferTimer = null;
                            if (myToken !== playToken || !active) return;
                            setSpinner(true, msg);
                        }, REBUFFER_SPINNER_DELAY_MS);
                    },
                    onbufferingprogress: function (pct) {
                        if (myToken !== playToken || !active) return;
                        // While a mid-playback stall is still within the grace period, stay quiet
                        if (playing && rebufferTimer) return;
                        setSpinner(true, (mode === 'live' ? 'Đang tải kênh ' : 'Đang tải phim ') + pct + '%...');
                    },
                    onbufferingcomplete: function () {
                        if (myToken !== playToken || !active) return;
                        avBuffering = false;
                        clearRebufferTimer();
                        setSpinner(false);
                        if (seekDeferred) {
                            seekDeferred = false;
                            commitSeek();
                        }
                    },
                    oncurrentplaytime: function (ms) {
                        if (myToken !== playToken || !active) return;
                        if (isSeeking()) return; // stale position from before the seek
                        currentMs = ms || 0;
                        if (resumeTargetMs && !resumeChecked && playing && currentMs > 0) {
                            resumeChecked = true;
                            slog('resume-check', currentMs, resumeTargetMs);
                            if (Math.abs(currentMs - resumeTargetMs) > 10000) {
                                seekRetries = 0;
                                seekTo(resumeTargetMs, true);
                                return;
                            }
                        }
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
                        handleStreamEnded(myToken);
                    },
                    onerror: function (err) {
                        failOnce(err);
                    },
                    onevent: function () {}
                });
                webapis.avplay.prepareAsync(function () {
                    if (failed || myToken !== playToken || !active) return;
                    clearPrepareWatchdog();
                    applyDisplayMode();
                    if (mode === 'vod') {
                        try { durationMs = webapis.avplay.getDuration() || 0; } catch (e) {}
                        // Resume position is applied once playback runs (see oncurrentplaytime):
                        // a seekTo() before play() lands at random places on Tizen 3.
                        if (durationMs > 0 && resumeTargetMs >= durationMs - 15000) resumeTargetMs = 0;
                    }
                    try {
                        webapis.avplay.play();
                        onPlaybackStarted();
                    } catch (e3) {
                        failOnce(e3.message || 'PLAY_ERROR');
                    }
                }, function (err) {
                    failOnce(err || 'PREPARE_FAILED');
                });
            } catch (e) {
                failOnce(e.message || 'AVPLAY_EXCEPTION');
            }
        } else {
            // HTML5 engine (Android TV WebView, web browsers): hls.js over MSE, or native HLS/MP4
            html5El = document.getElementById('html5-player');
            setPlayingSurfaceClasses(true, true);
            var usingHlsJs = wantsHlsJs(url, html5El);
            // Web: live streams go through the optional proxy (CORS / http-on-https); without it,
            // plain http:// streams cannot load on an https page at all.
            var proxy = webStreamProxy();
            var viaProxy = !!(proxy && usingHlsJs && !nextStreamDirect && (mode === 'live' || /^http:/i.test(url)));
            nextStreamDirect = false;
            if (!viaProxy && /^http:/i.test(url) && location.protocol === 'https:') {
                failOnce('MIXED_CONTENT');
                return;
            }
            html5El.onloadedmetadata = function () {
                if (failed || myToken !== playToken || !active || playing) return;
                clearPrepareWatchdog();
                if (mode === 'vod') {
                    durationMs = isFinite(html5El.duration) ? Math.floor((html5El.duration || 0) * 1000) : 0;
                    if (!usingHlsJs && resumeMs > 5000) html5El.currentTime = resumeMs / 1000;
                }
                try {
                    var pr = html5El.play();
                    if (pr && pr['catch']) pr['catch'](function () {});
                } catch (ePlay) {}
                onPlaybackStarted();
            };
            html5El.ontimeupdate = function () {
                if (myToken !== playToken || !active) return;
                if (isSeeking()) return;
                currentMs = Math.floor((html5El.currentTime || 0) * 1000);
                if (mode === 'vod') {
                    updateProgressUI();
                    if (durationMs > 60000 && (durationMs - currentMs) <= 15000 && !nextCardShown) {
                        triggerNextEpCountdown();
                    }
                }
            };
            // Same debounced rebuffer spinner as AVPlay
            html5El.onwaiting = function () {
                if (myToken !== playToken || !active || !playing) return;
                clearRebufferTimer();
                rebufferTimer = setTimeout(function () {
                    rebufferTimer = null;
                    if (myToken !== playToken || !active) return;
                    setSpinner(true, mode === 'live' ? 'Đang kết nối tín hiệu kênh...' : 'Đang đệm dữ liệu...');
                }, REBUFFER_SPINNER_DELAY_MS);
            };
            html5El.onplaying = function () {
                if (myToken !== playToken || !active) return;
                clearRebufferTimer();
                if (playing) setSpinner(false);
            };
            html5El.onended = function () {
                handleStreamEnded(myToken);
            };
            html5El.onerror = function () {
                if (usingHlsJs) return; // hls.js reports its own errors
                failOnce('HTML5_VIDEO_ERROR');
            };

            if (usingHlsJs) {
                loadHlsJs(function (ok) {
                    if (failed || myToken !== playToken || !active) return;
                    if (!ok || !window.Hls || !Hls.isSupported()) {
                        failOnce('HTML5_NO_HLS');
                        return;
                    }
                    hlsInstance = new Hls({
                        // Route every playlist / segment request through the web stream proxy
                        xhrSetup: viaProxy ? function (xhr, u) {
                            if (u.indexOf(proxy) !== 0) xhr.open('GET', proxied(proxy, u), true);
                        } : undefined,
                        startPosition: (mode === 'vod' && resumeMs > 5000) ? resumeMs / 1000 : -1,
                        maxBufferLength: mode === 'live' ? 20 : 45,
                        backBufferLength: 30,
                        enableWorker: true
                    });
                    var mediaRecoveries = 0;
                    hlsInstance.on(Hls.Events.ERROR, function (evt, data) {
                        if (myToken !== playToken || !data || !data.fatal) return;
                        if (data.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRecoveries < 2) {
                            mediaRecoveries++;
                            try { hlsInstance.recoverMediaError(); } catch (eR) {}
                            return;
                        }
                        // A browser-only block (CORS) shows up as a manifest network error on the web
                        var webBlocked = !viaProxy && data.type === Hls.ErrorTypes.NETWORK_ERROR &&
                            /manifestLoadError|levelLoadError/.test(data.details || '') && !(data.response && data.response.code);
                        failOnce(webBlocked ? 'WEB_BLOCKED' : ('HLS_' + (data.details || data.type || 'FATAL')));
                    });
                    hlsInstance.loadSource(url);
                    hlsInstance.attachMedia(html5El);
                });
            } else {
                html5El.src = url;
            }
        }
    }

    function findMatchingEpisodeIndex(srv, targetEp, fallbackIdx) {
        if (!srv || !srv.episodes || !srv.episodes.length) return -1;
        var eps = srv.episodes;
        var i;
        if (targetEp && targetEp.slug) {
            for (i = 0; i < eps.length; i++) {
                if (eps[i] && eps[i].slug === targetEp.slug) return i;
            }
        }
        if (targetEp && targetEp.name) {
            for (i = 0; i < eps.length; i++) {
                if (eps[i] && eps[i].name === targetEp.name) return i;
            }
        }
        return Math.min(Math.max(0, fallbackIdx || 0), eps.length - 1);
    }

    function buildEpisodeCandidates(startSrvIdx, startEpIdx) {
        var candidates = [];
        var seenUrls = {};
        var primarySrv = servers[startSrvIdx];
        if (!primarySrv || !primarySrv.episodes || !primarySrv.episodes[startEpIdx]) return candidates;
        var primaryEp = primarySrv.episodes[startEpIdx];

        function pushCandidate(si, ei) {
            var s = servers[si];
            if (!s || !s.episodes || !s.episodes[ei]) return;
            var e = s.episodes[ei];
            if (!e || !e.url || seenUrls[e.url]) return;
            seenUrls[e.url] = true;
            candidates.push({ sIdx: si, eIdx: ei, srvName: s.name, ep: e, url: e.url });
        }

        pushCandidate(startSrvIdx, startEpIdx);
        for (var offset = 1; offset < servers.length; offset++) {
            var altIdx = (startSrvIdx + offset) % servers.length;
            var altEpIdx = findMatchingEpisodeIndex(servers[altIdx], primaryEp, startEpIdx);
            if (altEpIdx >= 0) pushCandidate(altIdx, altEpIdx);
        }
        return candidates;
    }

    function playEpisode(sIdx, eIdx, resumeMs) {
        serverIdx = sIdx;
        epIdx = eIdx;
        clearNextEpCard();
        var srv = servers[serverIdx];
        if (!srv || !srv.episodes[epIdx]) return;
        var ep = srv.episodes[epIdx];

        renderVodHeader(ep, srv);
        setSpinner(true, 'Đang mở ' + currentMovie.name + ' · ' + ep.name + '...');
        buildHudControls();
        showHud(false);

        if (!currentMovie.noHistory) TPStorage.recordTaste(currentMovie, 2.0, srv.name);
        playToken++;
        var myToken = playToken;

        var candidates = buildEpisodeCandidates(serverIdx, epIdx);
        var seenUrls = {};
        for (var c = 0; c < candidates.length; c++) {
            seenUrls[candidates[c].url] = true;
        }
        var triedFreshRefresh = false;
        var lastErr = '';

        function tryCandidate(idx, targetResumeMs) {
            if (myToken !== playToken || !active) return;

            if (idx < candidates.length) {
                var cand = candidates[idx];
                serverIdx = cand.sIdx;
                epIdx = cand.eIdx;
                var curSrv = servers[serverIdx];
                renderVodHeader(cand.ep, curSrv || { name: cand.srvName, episodes: [] });
                buildHudControls();

                if (idx > 0) {
                    setSpinner(true, 'Đang chuyển nguồn dự phòng: ' + cand.srvName + '...');
                    if (window.TPToast) TPToast('Nguồn trước lỗi, đang thử ' + cand.srvName + '...');
                }

                startStreamUrl(cand.url, targetResumeMs, myToken, function (errMsg) {
                    if (myToken !== playToken || !active) return;
                    lastErr = errMsg;
                    var nextResume = (currentMs > 5000) ? currentMs : targetResumeMs;
                    tryCandidate(idx + 1, nextResume);
                });
                return;
            }

            // All cached server links failed: refresh fresh detail once in case stream URLs rotated
            if (!triedFreshRefresh && currentMovie && currentMovie.slug && !currentMovie.noHistory && TPApi.fetchFreshDetail) {
                triedFreshRefresh = true;
                setSpinner(true, 'Đang làm mới liên kết phát từ máy chủ...');
                TPApi.fetchFreshDetail(currentMovie.slug, function (err, fresh) {
                    if (myToken !== playToken || !active) return;
                    if (!err && fresh && fresh.servers && fresh.servers.length > 0) {
                        servers = fresh.servers;
                        var added = false;
                        for (var si = 0; si < servers.length; si++) {
                            var matchIdx = findMatchingEpisodeIndex(servers[si], ep, epIdx);
                            if (matchIdx >= 0) {
                                var fEp = servers[si].episodes[matchIdx];
                                if (fEp && fEp.url && !seenUrls[fEp.url]) {
                                    seenUrls[fEp.url] = true;
                                    candidates.push({
                                        sIdx: si,
                                        eIdx: matchIdx,
                                        srvName: servers[si].name,
                                        ep: fEp,
                                        url: fEp.url
                                    });
                                    added = true;
                                }
                            }
                        }
                        if (added) {
                            tryCandidate(idx, targetResumeMs);
                            return;
                        }
                    }
                    showPlaybackFailure();
                });
                return;
            }

            showPlaybackFailure();
        }

        function showPlaybackFailure() {
            if (myToken !== playToken || !active) return;
            setSpinner(false);
            buildHudControls();
            showHud(false);
            if (window.TPToast) {
                TPToast('Không phát được phim: ' + translateError(lastErr) + ' · Bấm BACK hoặc thử nguồn khác');
            }
        }

        tryCandidate(0, resumeMs || 0);
    }

    function buildLiveCandidateUrls(ch) {
        var urls = [];
        var seen = {};
        function push(u) {
            if (u && typeof u === 'string' && !seen[u]) {
                seen[u] = true;
                urls.push(u);
            }
        }
        if (ch) {
            push(ch.url);
            if (Array.isArray(ch.altUrls)) {
                for (var i = 0; i < ch.altUrls.length; i++) push(ch.altUrls[i]);
            }
        }
        return urls;
    }

    function playLiveChannel(idx) {
        if (!liveChannels || liveChannels.length === 0) return;
        if (idx < 0) idx = liveChannels.length - 1;
        if (idx >= liveChannels.length) idx = 0;
        liveIdx = idx;
        var ch = liveChannels[liveIdx];

        renderLiveHeader(ch);
        setSpinner(true, 'Đang chuyển kênh: ' + ch.name + '...');
        buildHudControls();
        showHud(false);

        playToken++;
        var myToken = playToken;

        // Web with a stream proxy: try each https URL directly first (works when the source allows
        // CORS and avoids the proxy's region), then through the proxy.
        var plain = buildLiveCandidateUrls(ch);
        var urls = [];
        var webProxy = webStreamProxy();
        for (var pu = 0; pu < plain.length; pu++) {
            if (webProxy && /^https:/i.test(plain[pu])) urls.push({ url: plain[pu], direct: true });
            urls.push({ url: plain[pu], direct: false });
        }
        var lastErr = '';

        function tryLiveUrl(uIdx) {
            if (myToken !== playToken || !active) return;
            if (uIdx >= urls.length) {
                var webOnlyBlock = lastErr === 'WEB_BLOCKED' || lastErr === 'MIXED_CONTENT';
                if (!webOnlyBlock && window.TPIptv && TPIptv.reportChannelResult) TPIptv.reportChannelResult(ch, false);
                setSpinner(false);
                showHud(false);
                if (window.TPToast) {
                    TPToast(webOnlyBlock ?
                        ('Kênh ' + ch.name + ' không xem được trên web: ' + translateError(lastErr) + ' — bấm CH+ để đổi kênh') :
                        ('Kênh ' + ch.name + ' tạm gián đoạn (' + translateError(lastErr) + ') — bấm CH+ để đổi kênh'));
                }
                return;
            }
            if (uIdx > 0) {
                setSpinner(true, 'Đang thử nguồn dự phòng cho ' + ch.name + '...');
            }
            nextStreamDirect = urls[uIdx].direct;
            startStreamUrl(urls[uIdx].url, 0, myToken, function (errMsg) {
                if (myToken !== playToken || !active) return;
                lastErr = errMsg;
                tryLiveUrl(uIdx + 1);
            });
        }

        tryLiveUrl(0);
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
        setPlayingSurfaceClasses(true, !useAV);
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
        setPlayingSurfaceClasses(true, !useAV);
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
        setPlayingSurfaceClasses(false, false);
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

    function isSeeking() {
        return seekPendingMs >= 0 || seekInFlight;
    }

    function resetSeekState() {
        clearTimeout(seekCommitTimer);
        clearTimeout(seekGuardTimer);
        clearTimeout(seekVerifyTimer);
        seekVerifyTimer = null;
        seekDeferred = false;
        avBuffering = false;
        seekRetries = 0;
        lastSeekTarget = -1;
        seekCommitTimer = null;
        seekGuardTimer = null;
        seekPendingMs = -1;
        seekInFlight = false;
    }

    function clampSeek(ms) {
        var t = Math.max(0, ms);
        if (durationMs > 0) t = Math.min(durationMs - 2000, t);
        return Math.max(0, t);
    }

    // Choose a new target; the real seek is sent once the user stops pressing keys.
    function seekTo(targetMs, immediate) {
        if (!active || mode !== 'vod') return;
        seekPendingMs = clampSeek(targetMs);
        currentMs = seekPendingMs;
        updateProgressUI();
        clearTimeout(seekCommitTimer);
        seekCommitTimer = setTimeout(commitSeek, immediate ? 0 : SEEK_COMMIT_DELAY_MS);
    }

    function seekBy(deltaMs) {
        if (!active || mode !== 'vod') return;
        var base = seekPendingMs >= 0 ? seekPendingMs : currentMs;
        seekTo(base + deltaMs, false);
        showHud(true);
    }

    function commitSeek() {
        seekCommitTimer = null;
        if (seekPendingMs < 0 || !active || mode !== 'vod') return;
        if (seekInFlight) return; // finishSeek() sends the newest target when the current seek ends
        if (useAV && avBuffering) {
            slog('defer', seekPendingMs, 0);
            if (!seekDeferred) {
                seekDeferred = true; // sent from onbufferingcomplete
                var deferToken = playToken;
                setTimeout(function () {
                    // Safety net if AVPlay never reports the end of buffering
                    if (deferToken !== playToken || !seekDeferred) return;
                    seekDeferred = false;
                    avBuffering = false;
                    commitSeek();
                }, 6000);
            }
            return;
        }
        var target = seekPendingMs;
        if (target !== lastSeekTarget) seekRetries = 0;
        lastSeekTarget = target;
        var myToken = playToken;
        seekPendingMs = -1;
        seekInFlight = true;

        var finished = false;
        function finishSeek() {
            if (finished || myToken !== playToken) return;
            finished = true;
            clearTimeout(seekGuardTimer);
            seekGuardTimer = null;
            seekInFlight = false;
            // The user picked another position while this seek was running
            if (seekPendingMs >= 0 && !seekCommitTimer) { commitSeek(); return; }
            // Verify where AVPlay really landed; retry if it ignored the seek
            if (useAV) {
                clearTimeout(seekVerifyTimer);
                seekVerifyTimer = setTimeout(function () {
                    if (myToken !== playToken || !active || isSeeking()) return;
                    var pos = currentMs;
                    try { pos = webapis.avplay.getCurrentTime() || pos; } catch (eT) {}
                    slog('verify', pos, target);
                    if (Math.abs(pos - target) > 10000 && seekRetries < 2) {
                        seekRetries++;
                        seekPendingMs = target;
                        currentMs = target;
                        updateProgressUI();
                        commitSeek();
                    }
                }, 2500);
            }
        }
        clearTimeout(seekGuardTimer);
        seekGuardTimer = setTimeout(finishSeek, SEEK_GUARD_MS);

        if (useAV) {
            slog('seekTo', target, (function () { try { return webapis.avplay.getCurrentTime(); } catch (e) { return -1; } })());
            try {
                webapis.avplay.seekTo(target, finishSeek, finishSeek);
            } catch (e) {
                finishSeek();
            }
        } else if (html5El) {
            html5El.onseeked = finishSeek;
            try { html5El.currentTime = target / 1000; } catch (e2) { finishSeek(); }
        } else {
            finishSeek();
        }
    }

    // ---------- Scrub mode: UP on the HUD, LEFT/RIGHT to move (accelerates when held), OK to jump ----------
    function scrubStepMs() {
        var now = Date.now();
        scrubRepeat = (now - scrubLastKeyTs < 450) ? scrubRepeat + 1 : 0;
        scrubLastKeyTs = now;
        if (scrubRepeat < 3) return 10000;
        if (scrubRepeat < 8) return 30000;
        if (scrubRepeat < 16) return 60000;
        return 180000;
    }

    function renderScrub() {
        var wrap = document.getElementById('hud-progress-wrap');
        var bubble = document.getElementById('hud-scrub-bubble');
        var marker = document.getElementById('hud-scrub-marker');
        if (wrap && mode !== 'live') wrap.className = scrubbing ? 'progress-wrap scrubbing' : 'progress-wrap';
        var ctl = document.getElementById('hud-controls');
        if (ctl) ctl.className = scrubbing ? 'scrub-mode' : '';
        if (!bubble || !marker) return;
        if (!scrubbing) {
            bubble.className = 'hidden';
            marker.className = 'hidden';
            return;
        }
        var pct = (durationMs > 0) ? Math.min(100, Math.max(0, (scrubTargetMs / durationMs) * 100)) : 0;
        var delta = scrubTargetMs - currentMs;
        bubble.className = '';
        marker.className = '';
        bubble.style.left = pct.toFixed(2) + '%';
        marker.style.left = pct.toFixed(2) + '%';
        // Build once so the preview <canvas> survives every LEFT/RIGHT press
        if (!bubble.getAttribute('data-built')) {
            bubble.setAttribute('data-built', '1');
            bubble.innerHTML =
                '<div class="scrub-thumb hidden"><canvas width="320" height="180"></canvas>' +
                '<div class="scrub-thumb-wait">Đang tải ảnh...</div></div>' +
                '<div class="scrub-time"></div><div class="scrub-delta"></div>';
        }
        var thumbBox = bubble.querySelector('.scrub-thumb');
        if (thumbBox) thumbBox.className = previewSupported() ? 'scrub-thumb' : 'scrub-thumb hidden';
        bubble.querySelector('.scrub-time').textContent = fmtTime(scrubTargetMs);
        bubble.querySelector('.scrub-delta').textContent = (delta >= 0 ? '+' : '-') + fmtTime(Math.abs(delta));
        // Keep the bubble on screen near both ends of the bar
        var barW = bubble.parentNode ? bubble.parentNode.offsetWidth : 0;
        if (barW > 0) {
            var x = barW * pct / 100;
            var shift = 0;
            if (x < 150) shift = 150 - x;
            else if (x > barW - 150) shift = (barW - 150) - x;
            bubble.style.marginLeft = (-150 + shift) + 'px';
        }
    }

    /* ---------- Seek preview frames (HTML5 engine: Android TV / Web) ----------
     * A second, hidden, muted <video> (with its own hls.js) loads only the fragment around the
     * scrub position and the frame is copied into the bubble's <canvas>. Samsung AVPlay can't
     * share the decoder with an HTML5 video, so Tizen shows the time bubble only. */
    var PREVIEW_DEBOUNCE_MS = 280;
    var preview = { video: null, hls: null, url: '', timer: null, verifyTimer: null, wantMs: -1 };

    function previewSupported() {
        if (useAV || mode !== 'vod' || !currentStreamUrl) return false;
        var c = document.createElement('canvas');
        return !!(c.getContext && c.getContext('2d'));
    }

    function previewEnsure() {
        if (preview.video && preview.url === currentStreamUrl) return true;
        var keepWant = preview.wantMs;
        previewStop();
        preview.wantMs = keepWant;
        var v = document.createElement('video');
        v.muted = true;
        v.setAttribute('muted', '');
        v.setAttribute('playsinline', '');
        v.preload = 'auto';
        v.crossOrigin = 'anonymous';
        // Must stay "visible" to the browser or it may skip decoding frames
        v.style.cssText = 'position:fixed;left:0;top:0;width:160px;height:90px;opacity:0.01;pointer-events:none;z-index:0;';
        document.body.appendChild(v);
        preview.video = v;
        preview.url = currentStreamUrl;
        v.addEventListener('seeked', previewDraw);
        v.addEventListener('loadeddata', function () {
            if (preview.wantMs >= 0) previewSeekNow();
        });
        if (wantsHlsJs(currentStreamUrl, v) && window.Hls && Hls.isSupported()) {
            preview.hls = new Hls({
                autoStartLoad: true,
                startPosition: Math.max(0, preview.wantMs / 1000),
                maxBufferLength: 2,
                maxMaxBufferLength: 4,
                backBufferLength: 0,
                enableWorker: true
            });
            preview.hls.loadSource(currentStreamUrl);
            preview.hls.attachMedia(v);
        } else {
            v.src = currentStreamUrl;
        }
        return true;
    }

    function previewSeekNow() {
        var v = preview.video;
        if (!v || preview.wantMs < 0) return;
        if (v.readyState < 1) return; // loadeddata will call us again
        try { v.currentTime = preview.wantMs / 1000; } catch (e) {}
        // hls.js may still be applying its own start position on a fresh video: verify and retry
        clearTimeout(preview.verifyTimer);
        preview.verifyTimer = setTimeout(function () {
            if (!scrubbing || preview.video !== v || preview.wantMs < 0) return;
            if (Math.abs(v.currentTime * 1000 - preview.wantMs) > 2500) previewSeekNow();
        }, 1200);
    }

    function previewRequest(ms) {
        if (!scrubbing || !previewSupported()) return;
        preview.wantMs = ms;
        clearTimeout(preview.timer);
        preview.timer = setTimeout(function () {
            if (!scrubbing) return;
            previewEnsure();
            previewSeekNow();
        }, PREVIEW_DEBOUNCE_MS);
        var wait = document.querySelector('#hud-scrub-bubble .scrub-thumb-wait');
        if (wait) wait.className = 'scrub-thumb-wait';
    }

    function previewDraw() {
        var v = preview.video;
        if (!v || !scrubbing) return;
        var canvas = document.querySelector('#hud-scrub-bubble canvas');
        if (!canvas) return;
        try {
            canvas.getContext('2d').drawImage(v, 0, 0, canvas.width, canvas.height);
            var wait = document.querySelector('#hud-scrub-bubble .scrub-thumb-wait');
            if (wait) wait.className = 'scrub-thumb-wait hidden';
        } catch (e) {}
    }

    function previewStop() {
        clearTimeout(preview.timer);
        clearTimeout(preview.verifyTimer);
        preview.timer = null;
        if (preview.hls) {
            try { preview.hls.destroy(); } catch (e) {}
            preview.hls = null;
        }
        if (preview.video) {
            try {
                preview.video.removeAttribute('src');
                preview.video.load();
                preview.video.parentNode.removeChild(preview.video);
            } catch (e2) {}
            preview.video = null;
        }
        preview.url = '';
        preview.wantMs = -1;
        var canvas = document.querySelector('#hud-scrub-bubble canvas');
        if (canvas) {
            try { canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height); } catch (e3) {}
        }
    }

    function enterScrub() {
        if (mode !== 'vod' || durationMs <= 0) {
            showHud(true);
            return;
        }
        scrubbing = true;
        scrubTargetMs = seekPendingMs >= 0 ? seekPendingMs : currentMs;
        scrubRepeat = 0;
        scrubLastKeyTs = 0;
        showHud(false); // stay visible while scrubbing
        renderScrub();
        previewRequest(scrubTargetMs);
    }

    function exitScrub(commit) {
        if (!scrubbing) return;
        scrubbing = false;
        renderScrub();
        previewStop();
        if (commit) seekTo(scrubTargetMs, true);
        showHud(true);
    }

    function moveScrub(dir) {
        scrubTargetMs = clampSeek(scrubTargetMs + dir * scrubStepMs());
        renderScrub();
        previewRequest(scrubTargetMs);
    }

    function switchLanguageMidPlayback() {
        if (mode !== 'vod' || servers.length <= 1) return;
        switchToServer((serverIdx + 1) % servers.length);
    }

    function switchToServer(nextSrvIdx) {
        if (mode !== 'vod' || !servers[nextSrvIdx]) return;
        if (nextSrvIdx === serverIdx) {
            if (window.TPToast) TPToast('Đang phát bản ' + servers[serverIdx].name);
            return;
        }
        var savedMs = seekPendingMs >= 0 ? seekPendingMs : currentMs;
        var curEp = servers[serverIdx] && servers[serverIdx].episodes[epIdx];
        var targetEpIdx = findMatchingEpisodeIndex(servers[nextSrvIdx], curEp, epIdx);
        if (targetEpIdx < 0) targetEpIdx = 0;
        if (window.TPToast) TPToast('Chuyển sang ' + servers[nextSrvIdx].name + '...');
        playEpisode(nextSrvIdx, targetEpIdx, savedMs);
    }

    // ---------- In-Player Drawer (VOD Episodes/Servers OR Live TV Channels) ----------
    function openDrawer() {
        drawerOpen = true;
        hudVisible = false;
        clearTimeout(hudTimer);
        var hud = document.getElementById('player-hud');
        if (hud) hud.className = 'hud-hidden';

        if (mode === 'live') {
            drawerZone = 'channels';
            drawerChFocus = liveIdx;
        } else {
            drawerServerFocus = serverIdx;
            drawerEpFocus = epIdx;
            drawerZone = servers.length > 1 ? 'servers' : 'episodes';
        }
        var drawer = document.getElementById('player-drawer');
        if (drawer) drawer.className = '';
        renderDrawer();
    }

    // Programme guide of the current channel; aired programmes can be replayed when the channel's
    // stream offers catch-up (m3u catchup attributes)
    function openGuide() {
        var ch = liveChannels[liveIdx];
        if (!ch || !window.TPGuide) return;
        guideData = TPGuide.schedule(ch);
        if (!guideData.items.length) {
            if (window.TPToast) TPToast('Chưa có lịch phát sóng cho kênh ' + ch.name);
            TPGuide.load(function () {});
            return;
        }
        guideFocus = guideData.current;
        drawerOpen = true;
        drawerZone = 'guide';
        hudVisible = false;
        clearTimeout(hudTimer);
        var hud = document.getElementById('player-hud');
        if (hud) hud.className = 'hud-hidden';
        var drawer = document.getElementById('player-drawer');
        if (drawer) drawer.className = '';
        renderDrawer();
    }

    function renderGuideDrawer(titleEl, srvEl, listEl) {
        var ch = liveChannels[liveIdx];
        var items = guideData ? guideData.items : [];
        if (titleEl) titleEl.textContent = 'Lịch phát sóng · ' + (ch ? ch.name : '');
        if (srvEl) {
            srvEl.innerHTML = '';
            srvEl.className = 'chip-row empty';
        }
        if (!listEl) return;
        listEl.className = 'drawer-mode-live';
        var pageSize = 11;
        var start = Math.max(0, Math.min(items.length - pageSize, guideFocus - 4));
        var end = Math.min(items.length, start + pageSize);
        var html = '';
        var lastDay = '';
        for (var i = start; i < end; i++) {
            var p = items[i];
            var d = new Date(p.start);
            var day = d.getDate() + '/' + (d.getMonth() + 1);
            var right = p.onAir ? '<span class="drawer-playing-pill"><span class="drawer-live-dot"></span>ĐANG PHÁT</span>' :
                p.catchupUrl ? '<span class="guide-replay-pill">XEM LẠI</span>' :
                p.past ? '<span class="guide-past">Đã phát</span>' : '';
            html += '<div class="drawer-ch-item guide-item' + (p.past ? ' past' : '') + (p.onAir ? ' current' : '') + (i === guideFocus ? ' focused' : '') + '" data-idx="' + i + '">' +
                '<div class="drawer-ch-left">' +
                    '<span class="drawer-ch-num guide-time">' + TPGuide.fmtHm(p.start) + '</span>' +
                    (day !== lastDay && i > start ? '<span class="guide-day">' + esc(day) + '</span>' : '') +
                    '<span class="drawer-ch-name">' + esc(p.title) + '</span>' +
                '</div>' +
                '<div class="drawer-ch-right">' + right + '</div>' +
            '</div>';
            lastDay = day;
        }
        listEl.innerHTML = html;
    }

    function handleGuideKey(code) {
        var items = guideData ? guideData.items : [];
        if (code === 38 && guideFocus > 0) { guideFocus--; renderDrawer(); }
        else if (code === 40 && guideFocus + 1 < items.length) { guideFocus++; renderDrawer(); }
        else if (code === 37) { guideFocus = Math.max(0, guideFocus - 8); renderDrawer(); }
        else if (code === 39) { guideFocus = Math.min(items.length - 1, guideFocus + 8); renderDrawer(); }
        else if (code === 13) {
            var p = items[guideFocus];
            if (!p) return true;
            if (p.onAir) { closeDrawer(); return true; }
            if (p.catchupUrl) {
                closeDrawer();
                playCatchup(liveChannels[liveIdx], p);
            } else if (window.TPToast) {
                TPToast(p.past ? 'Kênh này không lưu lại chương trình đã phát' : ('Bắt đầu lúc ' + TPGuide.fmtHm(p.start)));
            }
        }
        return true;
    }

    // Play an aired programme from the channel's archive as a seekable recording.
    // Not added to "Đang xem tiếp" / taste history.
    function playCatchup(ch, prog) {
        var cb = onCloseCallback;
        var liveList = liveChannels;
        var movie = {
            slug: 'catchup-' + (ch.id || ch.name) + '-' + prog.start,
            name: ch.name + ' · ' + prog.title,
            noHistory: true
        };
        var label = TPGuide.fmtHm(prog.start) + ' ' + new Date(prog.start).getDate() + '/' + (new Date(prog.start).getMonth() + 1);
        open(movie, [{ name: 'Xem lại', episodes: [{ name: label, slug: 'catchup', url: prog.catchupUrl }] }], 0, 0, 0, cb);
        liveChannels = liveList;
    }

    function closeDrawer() {
        drawerOpen = false;
        var drawer = document.getElementById('player-drawer');
        if (drawer) drawer.className = 'hidden';
        showHud(true);
    }

    function renderDrawer() {
        var drawerEl = document.getElementById('player-drawer');
        var titleEl = document.getElementById('drawer-title');
        var srvEl = document.getElementById('drawer-servers');
        var listEl = document.getElementById('drawer-list');

        if (drawerEl) {
            var hintEl = drawerEl.querySelector('.drawer-hint');
            if (hintEl) {
                hintEl.innerHTML = kbd('BACK') + '<span>Đóng</span>';
            }
        }

        if (mode === 'live' && drawerZone === 'guide') {
            renderGuideDrawer(titleEl, srvEl, listEl);
            return;
        }
        if (mode === 'live') {
            if (titleEl) titleEl.textContent = 'Danh sách kênh (' + liveChannels.length + ')';
            if (srvEl) {
                srvEl.innerHTML = '';
                srvEl.className = 'chip-row empty';
            }
            if (listEl) listEl.className = 'drawer-mode-live';
            var pageSize = 12;
            var startCh = Math.max(0, Math.min(liveChannels.length - pageSize, drawerChFocus - 4));
            var endCh = Math.min(liveChannels.length, startCh + pageSize);
            var chHtml = '';
            for (var c = startCh; c < endCh; c++) {
                var ch = liveChannels[c];
                var isFav = (window.TPStorage && TPStorage.isFavChannel) ? TPStorage.isFavChannel(ch.id) : false;
                var favHtml = isFav ? ('<span class="drawer-ch-fav">' + icon('star-filled', 14) + '</span>') : '';
                var isCur = (c === liveIdx);
                var cCls = 'drawer-ch-item' + (isCur ? ' current' : '') + (c === drawerChFocus ? ' focused' : '');
                var rightHtml = '';
                if (isCur) {
                    rightHtml = '<span class="drawer-playing-pill"><span class="drawer-live-dot"></span>ĐANG PHÁT</span>';
                } else if (ch.quality === 'HD') {
                    rightHtml = '<span class="drawer-ch-quality">HD</span>';
                }
                chHtml += '<div class="' + cCls + '" data-idx="' + c + '">' +
                    '<div class="drawer-ch-left">' +
                        '<span class="drawer-ch-num">' + pad2(ch.num || (c + 1)) + '</span>' +
                        favHtml +
                        '<span class="drawer-ch-name">' + esc(ch.name) + '</span>' +
                    '</div>' +
                    '<div class="drawer-ch-right">' + rightHtml + '</div>' +
                    '</div>';
            }
            if (listEl) listEl.innerHTML = chHtml;
            return;
        }

        var eps = (servers[serverIdx] && servers[serverIdx].episodes) ? servers[serverIdx].episodes : [];
        var start = Math.max(0, Math.floor(drawerEpFocus / 36) * 36);
        var end = Math.min(eps.length, start + 36);

        if (titleEl) {
            titleEl.textContent = (eps.length > 36)
                ? ('Tập ' + (start + 1) + '–' + end + ' / ' + eps.length)
                : 'Tập phim & Ngôn ngữ';
        }
        if (srvEl) {
            var sHtml = '';
            for (var i = 0; i < servers.length; i++) {
                var isSel = (i === serverIdx);
                var cls = 'drawer-srv-chip' + (isSel ? ' selected' : '') + (drawerZone === 'servers' && i === drawerServerFocus ? ' focused' : '');
                sHtml += '<div class="' + cls + '">' +
                    (isSel ? '<span class="drawer-active-dot"></span>' : '') +
                    '<span>' + esc(servers[i].name) + '</span>' +
                    '</div>';
            }
            srvEl.innerHTML = sHtml;
            srvEl.className = servers.length > 0 ? 'chip-row' : 'chip-row empty';
        }

        if (listEl) {
            listEl.className = '';
            var eHtml = '';
            for (var j = start; j < end; j++) {
                var isCurEp = (j === epIdx);
                var eCls = 'drawer-ep-btn' + (isCurEp ? ' current' : '') + (drawerZone === 'episodes' && j === drawerEpFocus ? ' focused' : '');
                eHtml += '<div class="' + eCls + '" data-idx="' + j + '">' +
                    (isCurEp ? '<span class="drawer-ep-rail"></span>' : '') +
                    '<span class="drawer-ep-label">' + esc(eps[j].name) + '</span>' +
                    '</div>';
            }
            listEl.innerHTML = eHtml;
        }
    }

    function handleDrawerKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            closeDrawer();
            return true;
        }
        if (mode === 'live' && drawerZone === 'guide') return handleGuideKey(code);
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
                var curEp = servers[serverIdx] && servers[serverIdx].episodes[epIdx];
                var newEp = findMatchingEpisodeIndex(servers[drawerServerFocus], curEp, epIdx);
                if (newEp < 0) newEp = 0;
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
        else if (id.indexOf('lang:') === 0) switchToServer(parseInt(id.slice(5), 10));
        else if (id === 'drawer') openDrawer();
        else if (id === 'guide') openGuide();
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

        if (scrubbing) {
            if (code === 37 || code === 412) moveScrub(-1);
            else if (code === 39 || code === 417) moveScrub(1);
            else if (code === 13 || code === 415 || code === 10252) exitScrub(true);
            else if (code === 38 || code === 40 || code === 10009 || code === 27 || code === 8) exitScrub(false);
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
            if (code === 38) { enterScrub(); return true; }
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
            enterScrub();
        } else if (code === 40) {
            hideHud();
        } else if (code === 13) {
            if (hudButtons[hudFocusIdx]) runHudAction(hudButtons[hudFocusIdx].id);
        }
        return true;
    }

    // ---------- Mouse (web): click = focus + OK, click on the bar = seek, move = show controls ----------
    function closestAttr(el, attr, stop) {
        while (el && el !== stop && el !== document.body) {
            if (el.getAttribute && el.getAttribute(attr) !== null) return el;
            el = el.parentNode;
        }
        return null;
    }

    function handleClick(t, e) {
        if (!active) return;
        var nextCard = document.getElementById('next-ep-card');
        if (nextCard && nextCard.contains(t) && nextCardShown) { handleKey(13); return; }
        if (drawerOpen) {
            var drawer = document.getElementById('player-drawer');
            if (!drawer || !drawer.contains(t)) { closeDrawer(); return; }
            var item = closestAttr(t, 'data-idx', drawer);
            var srvBox = document.getElementById('drawer-servers');
            if (item) {
                var idx = parseInt(item.getAttribute('data-idx'), 10) || 0;
                if (mode === 'live' && drawerZone === 'guide') { guideFocus = idx; renderDrawer(); handleGuideKey(13); }
                else if (mode === 'live') { drawerChFocus = idx; handleDrawerKey(13); }
                else { drawerZone = 'episodes'; drawerEpFocus = idx; handleDrawerKey(13); }
            } else if (srvBox && srvBox.contains(t)) {
                var chip = t;
                while (chip && chip.parentNode !== srvBox) chip = chip.parentNode;
                var si = chip ? [].indexOf.call(srvBox.children, chip) : -1;
                if (si >= 0) { drawerZone = 'servers'; drawerServerFocus = si; handleDrawerKey(13); }
            }
            return;
        }
        var btn = closestAttr(t, 'data-id', document.getElementById('hud-controls'));
        if (btn && hudVisible) {
            var id = btn.getAttribute('data-id');
            for (var i = 0; i < hudButtons.length; i++) {
                if (hudButtons[i].id === id) { hudFocusIdx = i; break; }
            }
            buildHudControls();
            showHud(true);
            runHudAction(id);
            return;
        }
        var bar = document.querySelector('#hud-progress-wrap .progress-bar-bg');
        if (bar && bar.contains(t) && mode === 'vod' && durationMs > 0 && e) {
            var rect = bar.getBoundingClientRect();
            var frac = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
            if (scrubbing) exitScrub(false);
            seekTo(frac * durationMs, true);
            showHud(true);
            return;
        }
        if (!hudVisible) { showHud(true); return; }
        if (mode === 'vod') togglePlayPause();
        else showHud(true);
    }

    function handleMouseMove() {
        if (active && !drawerOpen && !scrubbing) showHud(true);
    }

    return {
        handleClick: handleClick,
        handleMouseMove: handleMouseMove,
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
                startupMs: startupMs,
                lastError: lastError,
                streamUrl: currentStreamUrl,
                movie: currentMovie ? currentMovie.name : null,
                server: servers[serverIdx] ? servers[serverIdx].name : null,
                channel: (mode === 'live' && liveChannels[liveIdx]) ? liveChannels[liveIdx].name : null,
                // diagnostics for seeking / resume (TV debugging)
                seek: {
                    pending: seekPendingMs, inFlight: seekInFlight, deferred: seekDeferred, buffering: avBuffering,
                    retries: seekRetries, resumeTarget: resumeTargetMs, resumeChecked: resumeChecked, log: seekLog.slice(-12)
                }
            };
        },
        open: open,
        openLive: openLive,
        close: close,
        handleKey: handleKey
    };
})();
