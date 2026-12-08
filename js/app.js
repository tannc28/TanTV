/* TanTV Main Application & D-Pad Remote Controller — Pure ES5 (Chrome 47 / Tizen 3.0 safe) */
(function () {
    'use strict';

    // ==================== GLOBAL TOAST ====================
    var toastTimer = null;
    window.TPToast = function (msg) {
        var el = document.getElementById('toast');
        if (!el) return;
        el.textContent = String(msg || '');
        el.className = '';
        clearTimeout(toastTimer);
        toastTimer = setTimeout(function () {
            el.className = 'hidden';
        }, 3200);
    };

    // ==================== HELPERS ====================
    function esc(s) {
        return String(s || '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;');
    }

    function setTranslate(el, x, y) {
        if (!el) return;
        var val = 'translate3d(' + x + 'px, ' + y + 'px, 0)';
        el.style.webkitTransform = val;
        el.style.transform = val;
    }

    function fmtClock() {
        var d = new Date();
        var h = d.getHours();
        var m = d.getMinutes();
        return (h < 10 ? '0' : '') + h + ':' + (m < 10 ? '0' : '') + m;
    }

    function updateClocks() {
        var t = fmtClock();
        var c1 = document.getElementById('sidebar-clock');
        var c2 = document.getElementById('hud-clock');
        if (c1) c1.textContent = t;
        if (c2) c2.textContent = t;
    }

    function fmtShortTime(ms) {
        if (!ms || ms < 1000) return '';
        var sec = Math.floor(ms / 1000);
        var m = Math.floor(sec / 60);
        var s = sec % 60;
        return (m < 10 ? '0' : '') + m + ':' + (s < 10 ? '0' : '') + s;
    }

    function renderMiniFlagsHtml(langStr) {
        var flags = TPApi.parseLangFlags(langStr);
        var out = '';
        for (var i = 0; i < flags.list.length; i++) {
            out += '<span class="mini-flag mini-' + flags.list[i].cls + '">' + flags.list[i].code + '</span>';
        }
        return out;
    }

    function renderFullFlagsHtml(langStr) {
        var flags = TPApi.parseLangFlags(langStr);
        var out = '';
        for (var i = 0; i < flags.list.length; i++) {
            out += '<span class="lang-flag flag-' + flags.list[i].cls + '">' + flags.list[i].label + '</span>';
        }
        return out;
    }

    function activateLazyImg(img) {
        if (!img) return;
        var dsrc = img.getAttribute('data-src');
        if (!dsrc) return;
        img.removeAttribute('data-src');
        img.onload = function () {
            if (this.className.indexOf('loaded') === -1) this.className += ' loaded';
        };
        img.onerror = function () {
            var fb = this.getAttribute('data-fallback');
            if (fb && this.src !== fb) {
                this.removeAttribute('data-fallback');
                this.src = fb;
            }
        };
        img.src = dsrc;
    }

    function activateLazyRange(container, selector, startIdx, endIdx) {
        if (!container) return;
        var imgs = container.querySelectorAll(selector);
        var s = Math.max(0, startIdx || 0);
        var e = Math.min(imgs.length, endIdx || imgs.length);
        for (var i = s; i < e; i++) {
            activateLazyImg(imgs[i]);
        }
    }

    function buildMovieCardHtml(movie, opts) {
        opts = opts || {};
        var score = TPApi.getTmdbScore(movie);
        var ratingHtml = '';
        if (movie.matchPct) {
            ratingHtml = '<span class="mini-rating" style="color:#46d369;border-color:rgba(70,211,105,0.5);">' + movie.matchPct + '%</span>';
        } else if (score > 0) {
            ratingHtml = '<span class="mini-rating">★ ' + score.toFixed(1) + '</span>';
        }

        var epLine = movie.epName || movie.episode_current || (movie.year ? String(movie.year) : '');
        var progHtml = '';
        if (opts.showProgress && movie.pct > 0) {
            progHtml = '<div class="card-progress-bg"><div class="card-progress-fill" style="width:' + Math.min(100, Math.max(4, movie.pct)) + '%"></div></div>';
        }

        var imgSrc = movie.poster_url || movie.thumb_url || '';
        var fbSrc = (movie.thumb_url && movie.thumb_url !== imgSrc) ? movie.thumb_url : '';
        var imgAttr = opts.eager ? ('src="' + esc(imgSrc) + '" onload="if(this.className.indexOf(\'loaded\')===-1)this.className+=\' loaded\'"') :
                                   ('data-src="' + esc(imgSrc) + '"' + (fbSrc ? (' data-fallback="' + esc(fbSrc) + '"') : ''));

        var cardInner =
            '<div class="card' + (opts.focused ? ' focused' : '') + '" data-slug="' + esc(movie.slug) + '">' +
                '<img class="card-poster" ' + imgAttr + ' alt="">' +
                '<div class="card-top-badges">' +
                    '<div class="card-flags-col">' + renderMiniFlagsHtml(movie.lang) + '</div>' +
                    ratingHtml +
                '</div>' +
                '<div class="card-bottom">' +
                    (epLine ? ('<div class="card-ep">' + esc(epLine) + '</div>') : '') +
                    '<div class="card-title">' + esc(movie.name) + '</div>' +
                    progHtml +
                '</div>' +
            '</div>';

        if (opts.top10Rank) {
            return '<div class="card-top10-wrap"><div class="top10-num">' + opts.top10Rank + '</div>' + cardInner + '</div>';
        }
        return cardInner;
    }

    function buildChannelCardHtml(ch, focused) {
        var isFav = TPStorage.isFavChannel(ch.id);
        var logoImgHtml = ch.logo ? ('<img class="channel-logo-img" data-src="' + esc(ch.logo) + '" alt="">') : '';
        return '<div class="channel-card' + (focused ? ' focused' : '') + '">' +
            '<div class="channel-logo-box">' +
                '<div class="channel-logo-fallback">' + esc(ch.initials || 'TV') + '</div>' +
                logoImgHtml +
            '</div>' +
            '<div class="channel-info">' +
                '<div class="channel-top-row">' +
                    '<span class="channel-num">#' + (ch.num || '') + '</span>' +
                    '<span class="live-dot-badge">LIVE</span>' +
                    (isFav ? '<span class="channel-fav-star">★</span>' : '') +
                '</div>' +
                '<div class="channel-name">' + esc(ch.name) + '</div>' +
                '<div class="channel-group">' + esc(ch.groupLabel || 'Truyền hình VN') + '</div>' +
            '</div>' +
        '</div>';
    }

    // ==================== CONFIG & CONSTANTS ====================
    var NAV_ITEMS = [
        { id: 'search', icon: '🔍', label: 'Tìm kiếm', view: 'search' },
        { id: 'home', icon: '🏠', label: 'Trang chủ', view: 'home' },
        { id: 'phim-le', icon: '🎬', label: 'Phim lẻ', view: 'browse', typeSlug: 'phim-le', title: 'Phim Lẻ Tuyển Chọn' },
        { id: 'phim-bo', icon: '📺', label: 'Phim bộ', view: 'browse', typeSlug: 'phim-bo', title: 'Phim Bộ Hot' },
        { id: 'thuyet-minh', icon: '🎙', label: 'Thuyết minh', view: 'browse', typeSlug: 'phim-le', defaultLang: 'thuyet-minh', title: 'Phim Thuyết Minh & Lồng Tiếng' },
        { id: 'hoat-hinh', icon: '✨', label: 'Hoạt hình', view: 'browse', typeSlug: 'hoat-hinh', title: 'Hoạt Hình & Anime' },
        { id: 'livetv', icon: '📡', label: 'Truyền hình', view: 'livetv' },
        { id: 'mylist', icon: '❤', label: 'Của tôi', view: 'mylist' }
    ];

    var LANG_FILTERS = [
        { val: '', label: 'Tất cả ngôn ngữ' },
        { val: 'thuyet-minh', label: '🎙 Thuyết Minh' },
        { val: 'long-tieng', label: '🔊 Lồng Tiếng' },
        { val: 'vietsub', label: '💬 Vietsub' }
    ];

    var COUNTRY_FILTERS = [
        { val: '', label: 'Tất cả quốc gia' },
        { val: 'han-quoc', label: 'Hàn Quốc' },
        { val: 'trung-quoc', label: 'Trung Quốc' },
        { val: 'au-my', label: 'Âu Mỹ' },
        { val: 'nhat-ban', label: 'Nhật Bản' },
        { val: 'viet-nam', label: 'Việt Nam' },
        { val: 'thai-lan', label: 'Thái Lan' },
        { val: 'hong-kong', label: 'Hồng Kông' }
    ];

    var CAT_FILTERS = [
        { val: '', label: 'Tất cả thể loại' },
        { val: 'hanh-dong', label: 'Hành Động' },
        { val: 'tinh-cam', label: 'Tình Cảm' },
        { val: 'hai-huoc', label: 'Hài Hước' },
        { val: 'co-trang', label: 'Cổ Trang' },
        { val: 'hinh-su', label: 'Hình Sự' },
        { val: 'kinh-di', label: 'Kinh Dị' },
        { val: 'vien-tuong', label: 'Viễn Tưởng' },
        { val: 'tam-ly', label: 'Tâm Lý' },
        { val: 'phieu-luu', label: 'Phiêu Lưu' }
    ];

    var KB_ROWS = [
        ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J'],
        ['K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T'],
        ['U', 'V', 'W', 'X', 'Y', 'Z', '0', '1', '2', '3'],
        ['4', '5', '6', '7', '8', '9'],
        [
            { key: 'SPACE', label: 'Cách', wide: true, action: true },
            { key: 'BACK', label: '⌫ Xóa', wide: true, action: true },
            { key: 'CLEAR', label: 'Xóa hết', wide: true, action: true },
            { key: 'SEARCH', label: '🔍 Tìm', wide: true, action: true }
        ]
    ];

    var DEFAULT_QUICK_SEARCHES = ['Thuyết Minh', 'Hàn Quốc', 'Cổ Trang', 'Hành Động', 'Marvel', 'Anime', 'Kinh Dị', 'Việt Nam'];

    var MYLIST_TABS = [
        { id: 'favs', label: '❤ Phim yêu thích' },
        { id: 'history', label: '⏱ Đang xem / Lịch sử' },
        { id: 'channels', label: '📡 Kênh TV yêu thích' }
    ];

    // ==================== APP STATE ====================
    var state = {
        ready: false,
        focusArea: 'home', // 'sidebar' | 'home' | 'browse' | 'search' | 'livetv' | 'mylist' | 'detail' | 'exit'
        activeNavIdx: 1,   // default Home
        sidebarFocusIdx: 1,

        // Home
        homeData: null,
        homeRows: [],
        homeZone: 'rows',  // 'hero' | 'rows'
        homeHeroBtnIdx: 0,
        homeRowIdx: 0,
        homeColIdx: 0,
        heroMovie: null,
        heroTag: 'NỔI BẬT HÔM NAY',
        heroDebounce: null,

        // Browse
        browseType: 'phim-le',
        browseTitle: 'Phim Lẻ Tuyển Chọn',
        browseLangIdx: 0,
        browseCountryIdx: 0,
        browseCatIdx: 0,
        browseZone: 'grid', // 'lang' | 'country' | 'cat' | 'grid' | 'loadmore'
        browseItems: [],
        browsePage: 1,
        browseHasMore: true,
        browseLoading: false,
        browseGridIdx: 0,

        // Search
        searchQuery: '',
        searchZone: 'keyboard', // 'keyboard' | 'chips' | 'results'
        kbRow: 0,
        kbCol: 0,
        searchChipIdx: 0,
        searchChips: [],
        searchResults: [],
        searchResultIdx: 0,
        searchDebounce: null,

        // Live TV
        liveAllChannels: [],
        liveLoaded: false,
        liveLoading: false,
        liveGroupIdx: 0, // 0 = Tất cả
        liveFiltered: [],
        liveZone: 'grid', // 'groups' | 'grid'
        liveGridIdx: 0,

        // My List
        myListTabIdx: 0,
        myListZone: 'grid', // 'tabs' | 'grid'
        myListItems: [],
        myListGridIdx: 0,

        // Detail Overlay
        detailOpen: false,
        detailReturnArea: 'home',
        detailStack: [],
        detailMovie: null,
        detailServers: [],
        detailServerIdx: 0,
        detailEpRangeIdx: 0,
        detailSimilar: [],
        detailZone: 'actions', // 'actions' | 'servers' | 'epRanges' | 'episodes' | 'similar'
        detailActionIdx: 0,
        detailEpIdx: 0,
        detailSimilarIdx: 0,

        // Exit Modal
        exitOpen: false,
        exitBtnIdx: 0
    };

    // ==================== SIDEBAR ====================
    function renderSidebar() {
        var sidebar = document.getElementById('sidebar');
        sidebar.className = (state.focusArea === 'sidebar') ? 'expanded' : '';
        var list = document.getElementById('nav-list');
        var html = '';
        for (var i = 0; i < NAV_ITEMS.length; i++) {
            var item = NAV_ITEMS[i];
            var cls = 'nav-item' +
                (i === state.activeNavIdx ? ' active' : '') +
                (state.focusArea === 'sidebar' && i === state.sidebarFocusIdx ? ' focused' : '');
            html += '<div class="' + cls + '">' +
                '<span class="nav-icon">' + item.icon + '</span>' +
                '<span class="nav-label">' + esc(item.label) + '</span>' +
            '</div>';
        }
        list.innerHTML = html;
    }

    function openSidebar() {
        state.sidebarFocusIdx = state.activeNavIdx;
        state.focusArea = 'sidebar';
        renderSidebar();
        clearCurrentViewFocus();
    }

    function closeSidebar() {
        var nav = NAV_ITEMS[state.activeNavIdx];
        state.focusArea = nav.view;
        renderSidebar();
        refreshActiveViewFocus();
    }

    function switchToNav(idx) {
        if (idx < 0 || idx >= NAV_ITEMS.length) return;
        state.activeNavIdx = idx;
        state.sidebarFocusIdx = idx;
        var nav = NAV_ITEMS[idx];

        // Toggle active view section
        var views = ['home', 'browse', 'search', 'mylist', 'livetv'];
        for (var i = 0; i < views.length; i++) {
            var el = document.getElementById('view-' + views[i]);
            if (el) el.className = (views[i] === nav.view) ? 'view active' : 'view';
        }

        state.focusArea = nav.view;
        renderSidebar();

        if (nav.view === 'home') {
            refreshHomeDynamicRows();
            updateHomeFocus();
        } else if (nav.view === 'browse') {
            state.browseType = nav.typeSlug || 'phim-le';
            state.browseTitle = nav.title || nav.label;
            state.browseLangIdx = 0;
            if (nav.defaultLang) {
                for (var l = 0; l < LANG_FILTERS.length; l++) {
                    if (LANG_FILTERS[l].val === nav.defaultLang) state.browseLangIdx = l;
                }
            }
            state.browseCountryIdx = 0;
            state.browseCatIdx = 0;
            state.browseZone = 'grid';
            state.browseGridIdx = 0;
            loadBrowse(true);
        } else if (nav.view === 'search') {
            state.searchZone = 'keyboard';
            renderSearchAll();
        } else if (nav.view === 'livetv') {
            state.liveZone = 'grid';
            ensureLiveTVLoaded();
        } else if (nav.view === 'mylist') {
            state.myListZone = 'tabs';
            state.myListGridIdx = 0;
            renderMyList();
        }
    }

    function clearCurrentViewFocus() {
        var focused = document.querySelectorAll('#main-stage .focused');
        for (var i = 0; i < focused.length; i++) {
            focused[i].className = focused[i].className.replace(/\bfocused\b/g, '').trim();
        }
    }

    function refreshActiveViewFocus() {
        if (state.focusArea === 'home') updateHomeFocus();
        else if (state.focusArea === 'browse') renderBrowseChromeAndFocus();
        else if (state.focusArea === 'search') renderSearchAll();
        else if (state.focusArea === 'livetv') renderLiveTV();
        else if (state.focusArea === 'mylist') renderMyList();
    }

    // ==================== VIEW 1: HOME ====================
    function buildHomeRows(data, recs) {
        var rows = [];
        var cont = TPStorage.getContinueWatching();
        if (cont.length > 0) {
            rows.push({ id: 'continue', title: 'Đang Xem Tiếp', badge: 'Tiếp tục từ chỗ dừng', items: cont, showProgress: true });
        }
        if (recs && recs.length > 0) {
            rows.push({ id: 'recommend', title: 'Dành Riêng Cho Bạn', badge: 'Gợi ý theo gu xem', items: recs });
        }
        if (data.top10 && data.top10.length > 0) {
            rows.push({ id: 'top10', title: 'Top 10 Phim Điểm Cao Nhất', badge: 'TMDB Xếp hạng', items: data.top10, top10: true });
        }
        if (data.dubbed && data.dubbed.length > 0) {
            rows.push({ id: 'dubbed', title: 'Thuyết Minh & Lồng Tiếng Chọn Lọc', badge: 'Nghe trực tiếp Tiếng Việt', items: data.dubbed });
        }
        if (data.moiCapNhat && data.moiCapNhat.length > 0) {
            rows.push({ id: 'moi', title: 'Phim Mới Cập Nhật', items: data.moiCapNhat });
        }
        if (data.phimLe && data.phimLe.length > 0) {
            rows.push({ id: 'le', title: 'Phim Lẻ Chiếu Rạp & Nổi Bật', items: data.phimLe });
        }
        if (data.phimBoHan && data.phimBoHan.length > 0) {
            rows.push({ id: 'han', title: 'Phim Bộ Hàn Quốc', items: data.phimBoHan });
        }
        if (data.phimBoTrung && data.phimBoTrung.length > 0) {
            rows.push({ id: 'trung', title: 'Phim Bộ Trung Quốc', items: data.phimBoTrung });
        }
        if (data.auMy && data.auMy.length > 0) {
            rows.push({ id: 'aumy', title: 'Phim Âu Mỹ Đặc Sắc', items: data.auMy });
        }
        if (data.hoatHinh && data.hoatHinh.length > 0) {
            rows.push({ id: 'anime', title: 'Hoạt Hình & Anime', items: data.hoatHinh });
        }
        if (data.vietNam && data.vietNam.length > 0) {
            rows.push({ id: 'vn', title: 'Phim Việt Nam', items: data.vietNam });
        }
        return rows;
    }

    function renderHomeRowsDOM() {
        var track = document.getElementById('home-rows-track');
        if (!track) return;
        var html = '';
        for (var r = 0; r < state.homeRows.length; r++) {
            var row = state.homeRows[r];
            var cardsHtml = '';
            for (var c = 0; c < row.items.length; c++) {
                cardsHtml += buildMovieCardHtml(row.items[c], {
                    top10Rank: row.top10 ? (c + 1) : 0,
                    showProgress: !!row.showProgress
                });
            }
            html += '<div class="movie-row" id="home-row-' + r + '">' +
                '<div class="row-header">' +
                    '<div class="row-title">' + esc(row.title) + '</div>' +
                    (row.badge ? ('<div class="row-badge">' + esc(row.badge) + '</div>') : '') +
                '</div>' +
                '<div class="row-cards-viewport">' +
                    '<div class="row-cards-track" id="home-row-track-' + r + '">' + cardsHtml + '</div>' +
                '</div>' +
            '</div>';
        }
        track.innerHTML = html;
    }

    function renderHero(movie, tagText) {
        if (!movie) return;
        state.heroMovie = movie;
        if (tagText) state.heroTag = tagText;

        var bg = document.getElementById('hero-bg');
        var bgUrl = movie.thumb_url || movie.poster_url || '';
        if (bg) bg.style.backgroundImage = bgUrl ? ('url("' + bgUrl.replace(/"/g, '%22') + '")') : 'none';

        document.getElementById('hero-tag').textContent = state.heroTag || 'NỔI BẬT HÔM NAY';
        document.getElementById('hero-title').textContent = movie.name || '';
        document.getElementById('hero-origin').textContent = movie.origin_name || '';

        var metaParts = [];
        if (movie.matchPct) {
            metaParts.push('<span class="meta-item meta-match">' + movie.matchPct + '% Phù hợp</span>');
        }
        var score = TPApi.getTmdbScore(movie);
        if (score > 0) {
            metaParts.push('<span class="meta-item meta-rating">★ ' + score.toFixed(1) + ' TMDB</span>');
        }
        if (movie.year) metaParts.push('<span class="meta-item">' + esc(movie.year) + '</span>');
        if (movie.quality) metaParts.push('<span class="meta-item meta-hd">' + esc(movie.quality) + '</span>');
        if (movie.episode_current) metaParts.push('<span class="meta-item">' + esc(movie.episode_current) + '</span>');
        document.getElementById('hero-meta').innerHTML = metaParts.join('');

        document.getElementById('hero-flags').innerHTML = renderFullFlagsHtml(movie.lang);

        var catNames = [];
        var i;
        if (Array.isArray(movie.category)) {
            for (i = 0; i < movie.category.length; i++) if (movie.category[i].name) catNames.push(movie.category[i].name);
        }
        if (Array.isArray(movie.country)) {
            for (i = 0; i < movie.country.length; i++) if (movie.country[i].name) catNames.push(movie.country[i].name);
        }
        document.getElementById('hero-cats').textContent = catNames.join('  •  ');

        renderHeroButtons();
    }

    function renderHeroButtons() {
        var wrap = document.getElementById('hero-actions');
        if (!wrap || !state.heroMovie) return;
        var prog = TPStorage.getProgress(state.heroMovie.slug);
        var playLabel = (prog && prog.timeMs > 10000) ? ('▶ Tiếp tục' + (prog.epName ? (' · ' + prog.epName) : '')) : '▶ Xem ngay';
        var isFav = TPStorage.isFavorite(state.heroMovie.slug);
        var btns = [
            { label: playLabel, primary: true },
            { label: 'ℹ Chi tiết', primary: false },
            { label: isFav ? '✓ Đã lưu' : '+ Danh sách', primary: false }
        ];
        var html = '';
        for (var i = 0; i < btns.length; i++) {
            var isFoc = (state.focusArea === 'home' && state.homeZone === 'hero' && state.homeHeroBtnIdx === i);
            html += '<div class="btn' + (btns[i].primary ? ' btn-primary' : '') + (isFoc ? ' focused' : '') + '">' + esc(btns[i].label) + '</div>';
        }
        wrap.innerHTML = html;
    }

    function updateHomeFocus() {
        // Clear existing focus inside #view-home
        var prev = document.querySelectorAll('#view-home .focused');
        for (var i = 0; i < prev.length; i++) {
            prev[i].className = prev[i].className.replace(/\bfocused\b/g, '').trim();
        }
        renderHeroButtons();

        if (state.focusArea !== 'home' || state.homeRows.length === 0) return;

        if (state.homeRowIdx >= state.homeRows.length) state.homeRowIdx = state.homeRows.length - 1;
        if (state.homeRowIdx < 0) state.homeRowIdx = 0;

        var rowsTrack = document.getElementById('home-rows-track');
        if (state.homeZone === 'hero') {
            setTranslate(rowsTrack, 0, 0);
            activateHomeVisibleImages(0, 0);
            return;
        }

        var row = state.homeRows[state.homeRowIdx];
        if (!row || !row.items.length) return;
        if (state.homeColIdx >= row.items.length) state.homeColIdx = row.items.length - 1;
        if (state.homeColIdx < 0) state.homeColIdx = 0;

        // Vertical scroll: keep focused row at top of rows viewport
        var rowY = -(state.homeRowIdx * 402);
        setTranslate(rowsTrack, 0, rowY);

        // Focus specific card DOM element without rebuilding HTML
        var cardTrack = document.getElementById('home-row-track-' + state.homeRowIdx);
        if (cardTrack) {
            var cards = cardTrack.querySelectorAll('.card');
            if (cards[state.homeColIdx]) {
                cards[state.homeColIdx].className += ' focused';
            }
            var stride = row.top10 ? 306 : 234;
            var visibleCols = row.top10 ? 5 : 7;
            var maxOffset = Math.max(0, (row.items.length - visibleCols) * stride);
            var targetX = Math.max(0, (state.homeColIdx - 1) * stride);
            if (targetX > maxOffset) targetX = maxOffset;
            setTranslate(cardTrack, -targetX, 0);
        }

        activateHomeVisibleImages(state.homeRowIdx, state.homeColIdx);

        // Debounced hero preview update
        var focusedMovie = row.items[state.homeColIdx];
        var tag = row.top10 ? ('TOP 10 ĐIỂM CAO  #' + (state.homeColIdx + 1)) : row.title.toUpperCase();
        clearTimeout(state.heroDebounce);
        state.heroDebounce = setTimeout(function () {
            renderHero(focusedMovie, tag);
        }, 160);
    }

    var lazyNextRowTimer = null;
    function activateHomeVisibleImages(rowIdx, colIdx) {
        // Prioritize visible cards in the focused row IMMEDIATELY
        var curTrack = document.getElementById('home-row-track-' + rowIdx);
        if (curTrack) {
            var cStart = Math.max(0, colIdx - 1);
            activateLazyRange(curTrack, 'img.card-poster', cStart, cStart + 8);
        }
        // Load peeking next row shortly after so active row & hero get full bandwidth first
        clearTimeout(lazyNextRowTimer);
        lazyNextRowTimer = setTimeout(function () {
            var nextTrack = document.getElementById('home-row-track-' + (rowIdx + 1));
            if (nextTrack) {
                activateLazyRange(nextTrack, 'img.card-poster', 0, 8);
            }
        }, 400);
    }

    function refreshHomeDynamicRows() {
        if (!state.homeData) return;
        TPRecommend.buildRecommendations(state.homeData.pool, function (recs) {
            state.homeRows = buildHomeRows(state.homeData, recs);
            renderHomeRowsDOM();
            if (state.focusArea === 'home') updateHomeFocus();
        });
    }

    function quickPlayMovie(movie) {
        if (!movie || !movie.slug) return;
        TPToast('Đang tải luồng phát cho ' + movie.name + '...');
        TPApi.fetchDetail(movie.slug, function (err, res) {
            if (err || !res || !res.servers || !res.servers.length) {
                TPToast('Không tìm thấy nguồn phát cho phim này');
                return;
            }
            var sIdx = choosePreferredServer(res.servers, res.movie.slug);
            var prog = TPStorage.getProgress(res.movie.slug);
            var eIdx = 0;
            var resumeMs = 0;
            if (prog && prog.epSlug) {
                var eps = res.servers[sIdx].episodes;
                for (var i = 0; i < eps.length; i++) {
                    if (eps[i].slug === prog.epSlug) {
                        eIdx = i;
                        resumeMs = prog.timeMs || 0;
                        break;
                    }
                }
            }
            TPPlayer.open(res.movie, res.servers, sIdx, eIdx, resumeMs, function () {
                refreshHomeDynamicRows();
                if (state.detailOpen) renderDetail();
            });
        });
    }

    function handleHomeKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            openExitModal();
            return;
        }
        if (state.homeZone === 'hero') {
            if (code === 37) {
                if (state.homeHeroBtnIdx > 0) { state.homeHeroBtnIdx--; renderHeroButtons(); }
                else { openSidebar(); }
            } else if (code === 39) {
                if (state.homeHeroBtnIdx < 2) { state.homeHeroBtnIdx++; renderHeroButtons(); }
            } else if (code === 40) {
                if (state.homeRows.length > 0) {
                    state.homeZone = 'rows';
                    updateHomeFocus();
                }
            } else if (code === 13 && state.heroMovie) {
                if (state.homeHeroBtnIdx === 0) quickPlayMovie(state.heroMovie);
                else if (state.homeHeroBtnIdx === 1) openDetail(state.heroMovie.slug, 'home');
                else if (state.homeHeroBtnIdx === 2) {
                    var added = TPStorage.toggleFavorite(state.heroMovie);
                    TPToast(added ? 'Đã thêm vào Danh sách của tôi' : 'Đã xóa khỏi Danh sách của tôi');
                    renderHeroButtons();
                }
            }
            return;
        }

        // Rows navigation
        var row = state.homeRows[state.homeRowIdx];
        if (!row) return;
        if (code === 37) {
            if (state.homeColIdx > 0) { state.homeColIdx--; updateHomeFocus(); }
            else { openSidebar(); }
        } else if (code === 39) {
            if (state.homeColIdx + 1 < row.items.length) { state.homeColIdx++; updateHomeFocus(); }
        } else if (code === 38) {
            if (state.homeRowIdx > 0) {
                state.homeRowIdx--;
                state.homeColIdx = Math.min(state.homeColIdx, state.homeRows[state.homeRowIdx].items.length - 1);
                updateHomeFocus();
            } else {
                state.homeZone = 'hero';
                state.homeHeroBtnIdx = 0;
                updateHomeFocus();
            }
        } else if (code === 40) {
            if (state.homeRowIdx + 1 < state.homeRows.length) {
                state.homeRowIdx++;
                state.homeColIdx = Math.min(state.homeColIdx, state.homeRows[state.homeRowIdx].items.length - 1);
                updateHomeFocus();
            }
        } else if (code === 13) {
            var m = row.items[state.homeColIdx];
            if (m) openDetail(m.slug, 'home');
        }
    }

    // ==================== VIEW 2: BROWSE / FILTER GRID ====================
    function renderFilterBar(elId, list, activeIdx, focused) {
        var el = document.getElementById(elId);
        if (!el) return;
        var html = '';
        for (var i = 0; i < list.length; i++) {
            var cls = 'chip' + (i === activeIdx ? ' selected' : '') + (focused && i === activeIdx ? ' focused' : '');
            html += '<div class="' + cls + '">' + esc(list[i].label) + '</div>';
        }
        el.innerHTML = html;
    }

    function loadBrowse(reset) {
        if (state.browseLoading) return;
        if (reset) {
            state.browsePage = 1;
            state.browseItems = [];
            state.browseHasMore = true;
            state.browseGridIdx = 0;
        }
        state.browseLoading = true;
        document.getElementById('browse-title').textContent = state.browseTitle;
        document.getElementById('browse-subtitle').textContent = 'Đang tải phim...';
        renderBrowseChromeAndFocus();

        TPApi.fetchByFilter({
            typeSlug: state.browseType,
            page: state.browsePage,
            limit: 21,
            lang: LANG_FILTERS[state.browseLangIdx].val,
            country: COUNTRY_FILTERS[state.browseCountryIdx].val,
            category: CAT_FILTERS[state.browseCatIdx].val
        }, function (err, items) {
            state.browseLoading = false;
            if (!err && items && items.length > 0) {
                state.browseItems = state.browseItems.concat(items);
                state.browseHasMore = items.length >= 14;
            } else {
                state.browseHasMore = false;
            }
            document.getElementById('browse-subtitle').textContent =
                state.browseItems.length + ' phim · ' +
                LANG_FILTERS[state.browseLangIdx].label + ' · ' +
                COUNTRY_FILTERS[state.browseCountryIdx].label + ' · ' +
                CAT_FILTERS[state.browseCatIdx].label;
            renderBrowseGridDOM();
            renderBrowseChromeAndFocus();
        });
    }

    function renderBrowseGridDOM() {
        var grid = document.getElementById('browse-grid');
        if (!grid) return;
        if (!state.browseItems.length) {
            grid.innerHTML = '<div class="empty-state">Không tìm thấy phim phù hợp với bộ lọc này. Hãy thử đổi ngôn ngữ hoặc quốc gia.</div>';
            document.getElementById('browse-load-more').innerHTML = '';
            return;
        }
        var html = '';
        for (var i = 0; i < state.browseItems.length; i++) {
            html += buildMovieCardHtml(state.browseItems[i], {});
        }
        grid.innerHTML = html;
    }

    function renderBrowseChromeAndFocus() {
        var isActive = (state.focusArea === 'browse');
        renderFilterBar('filter-lang-row', LANG_FILTERS, state.browseLangIdx, isActive && state.browseZone === 'lang');
        renderFilterBar('filter-country-row', COUNTRY_FILTERS, state.browseCountryIdx, isActive && state.browseZone === 'country');
        renderFilterBar('filter-cat-row', CAT_FILTERS, state.browseCatIdx, isActive && state.browseZone === 'cat');

        var grid = document.getElementById('browse-grid');
        var cards = grid ? grid.querySelectorAll('.card') : [];
        for (var i = 0; i < cards.length; i++) {
            cards[i].className = 'card' + (isActive && state.browseZone === 'grid' && i === state.browseGridIdx ? ' focused' : '');
        }

        var lm = document.getElementById('browse-load-more');
        if (lm) {
            if (state.browseItems.length > 0 && state.browseHasMore) {
                var lmCls = 'btn' + (isActive && state.browseZone === 'loadmore' ? ' btn-primary focused' : '');
                lm.innerHTML = '<div class="' + lmCls + '">' + (state.browseLoading ? 'Đang tải thêm...' : '+ Tải thêm phim') + '</div>';
            } else {
                lm.innerHTML = '';
            }
        }

        // Scroll grid smoothly (7 columns, 354px per row)
        var cols = 7;
        var row = Math.floor(state.browseGridIdx / cols);
        var scrollRow = (state.browseZone === 'loadmore') ? Math.max(0, Math.ceil(state.browseItems.length / cols) - 2) : Math.max(0, row - 0);
        if (state.browseZone === 'lang' || state.browseZone === 'country' || state.browseZone === 'cat') scrollRow = 0;
        setTranslate(grid, 0, -(scrollRow * 354));
        if (lm) setTranslate(lm, 0, -(scrollRow * 354));
        activateLazyRange(grid, 'img.card-poster', scrollRow * cols, (scrollRow + 3) * cols);
    }

    function handleBrowseKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            openSidebar();
            return;
        }
        var cols = 7;
        if (state.browseZone === 'lang') {
            if (code === 37) {
                if (state.browseLangIdx > 0) { state.browseLangIdx--; loadBrowse(true); }
                else openSidebar();
            } else if (code === 39 && state.browseLangIdx + 1 < LANG_FILTERS.length) {
                state.browseLangIdx++; loadBrowse(true);
            } else if (code === 40) {
                state.browseZone = 'country'; renderBrowseChromeAndFocus();
            } else if (code === 13) { loadBrowse(true); }
            return;
        }
        if (state.browseZone === 'country') {
            if (code === 37) {
                if (state.browseCountryIdx > 0) { state.browseCountryIdx--; loadBrowse(true); }
                else openSidebar();
            } else if (code === 39 && state.browseCountryIdx + 1 < COUNTRY_FILTERS.length) {
                state.browseCountryIdx++; loadBrowse(true);
            } else if (code === 38) {
                state.browseZone = 'lang'; renderBrowseChromeAndFocus();
            } else if (code === 40) {
                state.browseZone = 'cat'; renderBrowseChromeAndFocus();
            } else if (code === 13) { loadBrowse(true); }
            return;
        }
        if (state.browseZone === 'cat') {
            if (code === 37) {
                if (state.browseCatIdx > 0) { state.browseCatIdx--; loadBrowse(true); }
                else openSidebar();
            } else if (code === 39 && state.browseCatIdx + 1 < CAT_FILTERS.length) {
                state.browseCatIdx++; loadBrowse(true);
            } else if (code === 38) {
                state.browseZone = 'country'; renderBrowseChromeAndFocus();
            } else if (code === 40 && state.browseItems.length > 0) {
                state.browseZone = 'grid'; renderBrowseChromeAndFocus();
            } else if (code === 13) { loadBrowse(true); }
            return;
        }
        if (state.browseZone === 'loadmore') {
            if (code === 38) { state.browseZone = 'grid'; renderBrowseChromeAndFocus(); }
            else if (code === 37) openSidebar();
            else if (code === 13 && state.browseHasMore) {
                state.browsePage++;
                state.browseZone = 'grid';
                loadBrowse(false);
            }
            return;
        }
        // Grid
        if (!state.browseItems.length) {
            if (code === 38) { state.browseZone = 'cat'; renderBrowseChromeAndFocus(); }
            else if (code === 37) openSidebar();
            return;
        }
        if (code === 37) {
            if (state.browseGridIdx % cols === 0) openSidebar();
            else { state.browseGridIdx--; renderBrowseChromeAndFocus(); }
        } else if (code === 39) {
            if (state.browseGridIdx + 1 < state.browseItems.length) { state.browseGridIdx++; renderBrowseChromeAndFocus(); }
        } else if (code === 38) {
            if (state.browseGridIdx >= cols) { state.browseGridIdx -= cols; renderBrowseChromeAndFocus(); }
            else { state.browseZone = 'cat'; renderBrowseChromeAndFocus(); }
        } else if (code === 40) {
            if (state.browseGridIdx + cols < state.browseItems.length) {
                state.browseGridIdx += cols;
                renderBrowseChromeAndFocus();
            } else if (state.browseHasMore) {
                state.browseZone = 'loadmore';
                renderBrowseChromeAndFocus();
            }
        } else if (code === 13) {
            var item = state.browseItems[state.browseGridIdx];
            if (item) openDetail(item.slug, 'browse');
        }
    }

    // ==================== VIEW 3: SEARCH ====================
    function getQuickChips() {
        var recent = TPStorage.getSearches();
        var merged = [];
        var seen = {};
        var all = recent.concat(DEFAULT_QUICK_SEARCHES);
        for (var i = 0; i < all.length && merged.length < 10; i++) {
            var low = all[i].toLowerCase();
            if (!seen[low]) {
                seen[low] = true;
                merged.push(all[i]);
            }
        }
        return merged;
    }

    function runSearchNow(q) {
        q = String(q || '').trim();
        var stEl = document.getElementById('search-status');
        if (!q) {
            state.searchResults = [];
            if (stEl) stEl.textContent = 'Gõ tên phim (có dấu hoặc không dấu) để tìm ngay';
            renderSearchResultsDOM();
            return;
        }
        if (stEl) stEl.textContent = 'Đang tìm "' + q + '"...';
        TPApi.searchMovies(q, function (err, items) {
            state.searchResults = (!err && items) ? items : [];
            state.searchResultIdx = 0;
            if (state.searchResults.length > 0) {
                TPStorage.addSearch(q);
                if (stEl) stEl.textContent = 'Tìm thấy ' + state.searchResults.length + ' kết quả cho "' + q + '"';
            } else {
                if (stEl) stEl.textContent = 'Không tìm thấy phim nào cho "' + q + '"';
            }
            renderSearchResultsDOM();
            renderSearchAll();
        });
    }

    function scheduleSearch() {
        clearTimeout(state.searchDebounce);
        var q = state.searchQuery.trim();
        if (q.length < 2) {
            if (!q) runSearchNow('');
            return;
        }
        state.searchDebounce = setTimeout(function () {
            runSearchNow(q);
        }, 420);
    }

    function renderSearchResultsDOM() {
        var grid = document.getElementById('search-results-grid');
        if (!grid) return;
        if (!state.searchResults.length) {
            grid.innerHTML = '<div class="empty-state">Nhập từ khóa bên trái hoặc chọn gợi ý nhanh để tìm phim.</div>';
            return;
        }
        var html = '';
        for (var i = 0; i < state.searchResults.length; i++) {
            html += buildMovieCardHtml(state.searchResults[i], {});
        }
        grid.innerHTML = html;
    }

    function renderSearchAll() {
        var isActive = (state.focusArea === 'search');
        var qEl = document.getElementById('search-query-text');
        if (qEl) {
            if (state.searchQuery) {
                qEl.textContent = state.searchQuery + '_';
                qEl.className = '';
            } else {
                qEl.textContent = 'Nhập tên phim cần tìm...';
                qEl.className = 'placeholder';
            }
        }

        // Keyboard
        var kbEl = document.getElementById('search-keyboard');
        var kbHtml = '';
        for (var r = 0; r < KB_ROWS.length; r++) {
            kbHtml += '<div class="kb-row">';
            for (var c = 0; c < KB_ROWS[r].length; c++) {
                var cell = KB_ROWS[r][c];
                var label = (typeof cell === 'string') ? cell : cell.label;
                var wide = (typeof cell === 'object' && cell.wide);
                var act = (typeof cell === 'object' && cell.action);
                var foc = isActive && state.searchZone === 'keyboard' && state.kbRow === r && state.kbCol === c;
                kbHtml += '<div class="kb-key' + (wide ? ' wide' : '') + (act ? ' action' : '') + (foc ? ' focused' : '') + '">' + esc(label) + '</div>';
            }
            kbHtml += '</div>';
        }
        if (kbEl) kbEl.innerHTML = kbHtml;

        // Quick chips
        state.searchChips = getQuickChips();
        var chipEl = document.getElementById('search-quick-chips');
        var cHtml = '';
        for (var k = 0; k < state.searchChips.length; k++) {
            var cFoc = isActive && state.searchZone === 'chips' && state.searchChipIdx === k;
            cHtml += '<div class="chip' + (cFoc ? ' focused' : '') + '">' + esc(state.searchChips[k]) + '</div>';
        }
        if (chipEl) chipEl.innerHTML = cHtml;

        // Results focus & scroll (4 columns, 368px per row)
        var grid = document.getElementById('search-results-grid');
        var cards = grid ? grid.querySelectorAll('.card') : [];
        for (var m = 0; m < cards.length; m++) {
            cards[m].className = 'card' + (isActive && state.searchZone === 'results' && state.searchResultIdx === m ? ' focused' : '');
        }
        var resRow = Math.floor(state.searchResultIdx / 4);
        var scrollRow = (state.searchZone === 'results' && resRow >= 2) ? (resRow - 1) : 0;
        setTranslate(grid, 0, -(scrollRow * 368));
        activateLazyRange(grid, 'img.card-poster', scrollRow * 4, (scrollRow + 3) * 4);
    }

    function handleSearchKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            if (state.searchZone === 'results') {
                state.searchZone = 'keyboard';
                renderSearchAll();
            } else {
                openSidebar();
            }
            return;
        }
        if (state.searchZone === 'keyboard') {
            var rowLen = KB_ROWS[state.kbRow].length;
            if (code === 37) {
                if (state.kbCol > 0) { state.kbCol--; renderSearchAll(); }
                else openSidebar();
            } else if (code === 39) {
                if (state.kbCol + 1 < rowLen) { state.kbCol++; renderSearchAll(); }
                else if (state.searchResults.length > 0) { state.searchZone = 'results'; renderSearchAll(); }
            } else if (code === 38) {
                if (state.kbRow > 0) {
                    state.kbRow--;
                    state.kbCol = Math.min(state.kbCol, KB_ROWS[state.kbRow].length - 1);
                    renderSearchAll();
                }
            } else if (code === 40) {
                if (state.kbRow + 1 < KB_ROWS.length) {
                    state.kbRow++;
                    state.kbCol = Math.min(state.kbCol, KB_ROWS[state.kbRow].length - 1);
                    renderSearchAll();
                } else if (state.searchChips.length > 0) {
                    state.searchZone = 'chips';
                    state.searchChipIdx = 0;
                    renderSearchAll();
                }
            } else if (code === 13) {
                var cell = KB_ROWS[state.kbRow][state.kbCol];
                if (typeof cell === 'string') {
                    state.searchQuery += cell;
                    renderSearchAll();
                    scheduleSearch();
                } else if (cell.key === 'SPACE') {
                    state.searchQuery += ' ';
                    renderSearchAll();
                } else if (cell.key === 'BACK') {
                    state.searchQuery = state.searchQuery.slice(0, -1);
                    renderSearchAll();
                    scheduleSearch();
                } else if (cell.key === 'CLEAR') {
                    state.searchQuery = '';
                    renderSearchAll();
                    runSearchNow('');
                } else if (cell.key === 'SEARCH') {
                    runSearchNow(state.searchQuery);
                }
            }
            return;
        }

        if (state.searchZone === 'chips') {
            if (code === 37) {
                if (state.searchChipIdx > 0) { state.searchChipIdx--; renderSearchAll(); }
                else openSidebar();
            } else if (code === 39) {
                if (state.searchChipIdx + 1 < state.searchChips.length) { state.searchChipIdx++; renderSearchAll(); }
                else if (state.searchResults.length > 0) { state.searchZone = 'results'; renderSearchAll(); }
            } else if (code === 38) {
                state.searchZone = 'keyboard';
                state.kbRow = KB_ROWS.length - 1;
                state.kbCol = 0;
                renderSearchAll();
            } else if (code === 13) {
                state.searchQuery = state.searchChips[state.searchChipIdx] || '';
                renderSearchAll();
                runSearchNow(state.searchQuery);
            }
            return;
        }

        // Results (4 cols)
        var cols = 4;
        if (code === 37) {
            if (state.searchResultIdx % cols === 0) { state.searchZone = 'keyboard'; renderSearchAll(); }
            else { state.searchResultIdx--; renderSearchAll(); }
        } else if (code === 39 && state.searchResultIdx + 1 < state.searchResults.length) {
            state.searchResultIdx++; renderSearchAll();
        } else if (code === 38 && state.searchResultIdx >= cols) {
            state.searchResultIdx -= cols; renderSearchAll();
        } else if (code === 40 && state.searchResultIdx + cols < state.searchResults.length) {
            state.searchResultIdx += cols; renderSearchAll();
        } else if (code === 13) {
            var item = state.searchResults[state.searchResultIdx];
            if (item) openDetail(item.slug, 'search');
        }
    }

    // ==================== VIEW 4: LIVE TV (TRUYỀN HÌNH) ====================
    function ensureLiveTVLoaded(cb) {
        if (state.liveLoaded && state.liveAllChannels.length > 0) {
            applyLiveGroupFilter();
            renderLiveTVGridDOM();
            updateLiveTVFocus();
            if (cb) cb();
            return;
        }
        if (state.liveLoading) return;
        state.liveLoading = true;
        document.getElementById('livetv-subtitle').textContent = 'Đang tải danh sách kênh truyền hình Việt Nam...';
        renderLiveTVGridDOM();
        updateLiveTVFocus();

        TPIptv.fetchChannels(function (err, list) {
            state.liveLoading = false;
            if (!err && list && list.length > 0) {
                state.liveAllChannels = list;
                state.liveLoaded = true;
            }
            applyLiveGroupFilter();
            renderLiveTVGridDOM();
            updateLiveTVFocus();
            if (cb) cb();
        });
    }

    function applyLiveGroupFilter() {
        var grp = TPIptv.GROUPS[state.liveGroupIdx] || TPIptv.GROUPS[0];
        state.liveFiltered = TPIptv.filterByGroup(state.liveAllChannels, grp.id);
        if (state.liveGridIdx >= state.liveFiltered.length) state.liveGridIdx = 0;
        var sub = document.getElementById('livetv-subtitle');
        if (sub) {
            if (state.liveAllChannels.length > 0) {
                sub.textContent = state.liveFiltered.length + ' kênh · Nhóm: ' + grp.label + ' · Bấm OK xem, phím Vàng/Đỏ lưu kênh yêu thích';
            } else {
                sub.textContent = 'Không tải được danh sách kênh truyền hình';
            }
        }
    }

    function renderLiveTVGridDOM() {
        var grid = document.getElementById('livetv-grid');
        if (!grid) return;
        if (state.liveLoading) {
            grid.innerHTML = '<div class="empty-state">Đang tải hơn 100 kênh Truyền hình Việt Nam...</div>';
            setTranslate(grid, 0, 0);
            return;
        }
        if (!state.liveFiltered.length) {
            grid.innerHTML = '<div class="empty-state">Chưa có kênh nào trong nhóm này.</div>';
            setTranslate(grid, 0, 0);
            return;
        }
        var html = '';
        for (var j = 0; j < state.liveFiltered.length; j++) {
            html += buildChannelCardHtml(state.liveFiltered[j], false);
        }
        grid.innerHTML = html;
    }

    function updateLiveTVFocus() {
        var isActive = (state.focusArea === 'livetv');
        var grpEl = document.getElementById('livetv-groups');
        if (grpEl) {
            var gHtml = '';
            for (var i = 0; i < TPIptv.GROUPS.length; i++) {
                var cls = 'chip' + (i === state.liveGroupIdx ? ' selected' : '') + (isActive && state.liveZone === 'groups' && i === state.liveGroupIdx ? ' focused' : '');
                gHtml += '<div class="' + cls + '">' + esc(TPIptv.GROUPS[i].label) + '</div>';
            }
            grpEl.innerHTML = gHtml;
        }

        var grid = document.getElementById('livetv-grid');
        if (!grid) return;
        var cards = grid.querySelectorAll('.channel-card');
        for (var k = 0; k < cards.length; k++) {
            cards[k].className = 'channel-card' + (isActive && state.liveZone === 'grid' && k === state.liveGridIdx ? ' focused' : '');
        }

        // 5 columns, row height 172px (152 + 20)
        var cols = 5;
        var row = Math.floor(state.liveGridIdx / cols);
        var scrollRow = (state.liveZone === 'grid' && row >= 3) ? (row - 2) : 0;
        setTranslate(grid, 0, -(scrollRow * 172));
        activateLazyRange(grid, 'img.channel-logo-img', scrollRow * cols, (scrollRow + 5) * cols);
    }

    function renderLiveTV() {
        updateLiveTVFocus();
    }

    function handleLiveTVKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            openSidebar();
            return;
        }
        if (state.liveZone === 'groups') {
            if (code === 37) {
                if (state.liveGroupIdx > 0) { state.liveGroupIdx--; state.liveGridIdx = 0; applyLiveGroupFilter(); renderLiveTVGridDOM(); updateLiveTVFocus(); }
                else openSidebar();
            } else if (code === 39 && state.liveGroupIdx + 1 < TPIptv.GROUPS.length) {
                state.liveGroupIdx++; state.liveGridIdx = 0; applyLiveGroupFilter(); renderLiveTVGridDOM(); updateLiveTVFocus();
            } else if (code === 40 && state.liveFiltered.length > 0) {
                state.liveZone = 'grid'; updateLiveTVFocus();
            } else if (code === 13 && state.liveFiltered.length > 0) {
                state.liveZone = 'grid'; updateLiveTVFocus();
            }
            return;
        }

        var cols = 5;
        if (!state.liveFiltered.length) {
            if (code === 38) { state.liveZone = 'groups'; updateLiveTVFocus(); }
            else if (code === 37) openSidebar();
            return;
        }

        // Red (403) or Yellow (405) toggles favorite channel
        if (code === 403 || code === 405) {
            var fCh = state.liveFiltered[state.liveGridIdx];
            if (fCh) {
                var added = TPStorage.toggleFavChannel(fCh);
                TPToast(added ? ('Đã lưu kênh ★ ' + fCh.name) : ('Đã bỏ lưu kênh ' + fCh.name));
                applyLiveGroupFilter();
                renderLiveTVGridDOM();
                updateLiveTVFocus();
            }
            return;
        }

        if (code === 37) {
            if (state.liveGridIdx % cols === 0) openSidebar();
            else { state.liveGridIdx--; updateLiveTVFocus(); }
        } else if (code === 39) {
            if (state.liveGridIdx + 1 < state.liveFiltered.length) { state.liveGridIdx++; updateLiveTVFocus(); }
        } else if (code === 38) {
            if (state.liveGridIdx >= cols) { state.liveGridIdx -= cols; updateLiveTVFocus(); }
            else { state.liveZone = 'groups'; updateLiveTVFocus(); }
        } else if (code === 40) {
            if (state.liveGridIdx + cols < state.liveFiltered.length) { state.liveGridIdx += cols; updateLiveTVFocus(); }
        } else if (code === 13) {
            TPPlayer.openLive(state.liveFiltered, state.liveGridIdx, function () {
                applyLiveGroupFilter();
                renderLiveTVGridDOM();
                updateLiveTVFocus();
            });
        }
    }

    // ==================== VIEW 5: MY LIST ====================
    function renderMyList() {
        var isActive = (state.focusArea === 'mylist');
        var sumEl = document.getElementById('mylist-taste-summary');
        if (sumEl) sumEl.textContent = TPRecommend.describeTaste();

        var tabsEl = document.getElementById('mylist-tabs');
        var tHtml = '';
        for (var i = 0; i < MYLIST_TABS.length; i++) {
            var cls = 'chip' + (i === state.myListTabIdx ? ' selected' : '') + (isActive && state.myListZone === 'tabs' && i === state.myListTabIdx ? ' focused' : '');
            tHtml += '<div class="' + cls + '">' + esc(MYLIST_TABS[i].label) + '</div>';
        }
        if (tabsEl) tabsEl.innerHTML = tHtml;

        var tab = MYLIST_TABS[state.myListTabIdx];
        if (tab.id === 'favs') state.myListItems = TPStorage.getFavorites();
        else if (tab.id === 'history') state.myListItems = TPStorage.getHistory();
        else state.myListItems = TPStorage.getFavChannels();

        if (state.myListGridIdx >= state.myListItems.length) state.myListGridIdx = Math.max(0, state.myListItems.length - 1);

        var grid = document.getElementById('mylist-grid');
        if (!grid) return;
        if (!state.myListItems.length) {
            var emptyText = tab.id === 'favs' ? 'Bạn chưa lưu phim yêu thích nào. Hãy mở 1 phim và bấm "+ Danh sách".' :
                            (tab.id === 'history' ? 'Bạn chưa xem phim nào trên TanTV.' : 'Bạn chưa lưu kênh Truyền hình yêu thích nào.');
            grid.innerHTML = '<div class="empty-state">' + emptyText + '</div>';
            setTranslate(grid, 0, 0);
            return;
        }

        var html = '';
        var isChannels = (tab.id === 'channels');
        for (var j = 0; j < state.myListItems.length; j++) {
            var foc = isActive && state.myListZone === 'grid' && j === state.myListGridIdx;
            if (isChannels) {
                html += buildChannelCardHtml(state.myListItems[j], foc);
            } else {
                html += buildMovieCardHtml(state.myListItems[j], { focused: foc, showProgress: tab.id === 'history' });
            }
        }
        grid.innerHTML = html;

        var cols = isChannels ? 5 : 7;
        var rowH = isChannels ? 172 : 354;
        var row = Math.floor(state.myListGridIdx / cols);
        var scrollRow = (state.myListZone === 'grid' && row > 0) ? (isChannels ? Math.max(0, row - 2) : row) : 0;
        setTranslate(grid, 0, -(scrollRow * rowH));
        activateLazyRange(grid, isChannels ? 'img.channel-logo-img' : 'img.card-poster', scrollRow * cols, (scrollRow + 4) * cols);
    }

    function handleMyListKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            openSidebar();
            return;
        }
        var isChannels = (MYLIST_TABS[state.myListTabIdx].id === 'channels');
        var cols = isChannels ? 5 : 7;

        if (state.myListZone === 'tabs') {
            if (code === 37) {
                if (state.myListTabIdx > 0) { state.myListTabIdx--; state.myListGridIdx = 0; renderMyList(); }
                else openSidebar();
            } else if (code === 39 && state.myListTabIdx + 1 < MYLIST_TABS.length) {
                state.myListTabIdx++; state.myListGridIdx = 0; renderMyList();
            } else if ((code === 40 || code === 13) && state.myListItems.length > 0) {
                state.myListZone = 'grid'; renderMyList();
            }
            return;
        }

        if (!state.myListItems.length) {
            if (code === 38) { state.myListZone = 'tabs'; renderMyList(); }
            else if (code === 37) openSidebar();
            return;
        }
        if (code === 37) {
            if (state.myListGridIdx % cols === 0) openSidebar();
            else { state.myListGridIdx--; renderMyList(); }
        } else if (code === 39 && state.myListGridIdx + 1 < state.myListItems.length) {
            state.myListGridIdx++; renderMyList();
        } else if (code === 38) {
            if (state.myListGridIdx >= cols) { state.myListGridIdx -= cols; renderMyList(); }
            else { state.myListZone = 'tabs'; renderMyList(); }
        } else if (code === 40 && state.myListGridIdx + cols < state.myListItems.length) {
            state.myListGridIdx += cols; renderMyList();
        } else if (code === 13) {
            if (isChannels) {
                TPPlayer.openLive(state.myListItems, state.myListGridIdx, function () {
                    renderMyList();
                });
            } else {
                var item = state.myListItems[state.myListGridIdx];
                if (item) openDetail(item.slug, 'mylist');
            }
        }
    }

    // ==================== VIEW 6: DETAIL OVERLAY ====================
    function choosePreferredServer(servers, slug) {
        if (!servers || servers.length <= 1) return 0;
        var prog = TPStorage.getProgress(slug);
        var i;
        if (prog && prog.serverName) {
            for (i = 0; i < servers.length; i++) {
                if (servers[i].name === prog.serverName) return i;
            }
        }
        // Prefer user's learned language preference if strong
        var taste = TPStorage.getTaste();
        var tmW = (taste.langs && taste.langs['thuyet-minh']) || 0;
        var ltW = (taste.langs && taste.langs['long-tieng']) || 0;
        var vsW = (taste.langs && taste.langs['vietsub']) || 0;
        if (tmW > vsW && tmW >= ltW) {
            for (i = 0; i < servers.length; i++) if (servers[i].flags && servers[i].flags.hasTM) return i;
        } else if (ltW > vsW) {
            for (i = 0; i < servers.length; i++) if (servers[i].flags && servers[i].flags.hasLT) return i;
        }
        return 0;
    }

    function openDetail(slug, returnArea, pushStack) {
        if (!slug) return;
        if (pushStack && state.detailOpen && state.detailMovie) {
            state.detailStack.push(state.detailMovie.slug);
        } else if (!state.detailOpen) {
            state.detailReturnArea = returnArea || state.focusArea;
            state.detailStack = [];
        }

        state.detailOpen = true;
        state.focusArea = 'detail';
        state.detailZone = 'actions';
        state.detailActionIdx = 0;
        state.detailServerIdx = 0;
        state.detailEpRangeIdx = 0;
        state.detailEpIdx = 0;
        state.detailSimilar = [];
        state.detailSimilarIdx = 0;

        document.getElementById('detail-overlay').className = 'overlay';
        document.getElementById('detail-title').textContent = 'Đang tải thông tin phim...';
        document.getElementById('detail-origin').textContent = '';
        document.getElementById('detail-meta').innerHTML = '';
        document.getElementById('detail-flags').innerHTML = '';
        document.getElementById('detail-desc').textContent = '';
        document.getElementById('detail-cast').textContent = '';
        document.getElementById('detail-actions').innerHTML = '';
        document.getElementById('detail-servers-section').className = 'detail-section hidden';
        document.getElementById('detail-episodes-section').className = 'detail-section hidden';
        document.getElementById('detail-similar-section').className = 'detail-section hidden';
        setTranslate(document.getElementById('detail-inner'), 0, 0);

        TPApi.fetchDetail(slug, function (err, res) {
            if (err || !res || !res.movie) {
                TPToast('Không tải được chi tiết phim');
                closeDetail();
                return;
            }
            state.detailMovie = res.movie;
            state.detailServers = res.servers || [];
            state.detailServerIdx = choosePreferredServer(state.detailServers, res.movie.slug);

            var prog = TPStorage.getProgress(res.movie.slug);
            var srv = state.detailServers[state.detailServerIdx];
            if (prog && prog.epSlug && srv) {
                for (var i = 0; i < srv.episodes.length; i++) {
                    if (srv.episodes[i].slug === prog.epSlug) {
                        state.detailEpIdx = i;
                        state.detailEpRangeIdx = Math.floor(i / 30);
                        break;
                    }
                }
            }

            TPStorage.recordTaste(res.movie, 0.5);
            renderDetail();

            TPRecommend.fetchSimilar(res.movie, function (sim) {
                state.detailSimilar = sim || [];
                renderDetail();
            });
        });
    }

    function closeDetail() {
        if (state.detailStack.length > 0) {
            var prevSlug = state.detailStack.pop();
            openDetail(prevSlug, state.detailReturnArea, false);
            return;
        }
        state.detailOpen = false;
        document.getElementById('detail-overlay').className = 'overlay hidden';
        state.focusArea = state.detailReturnArea || 'home';
        refreshActiveViewFocus();
    }

    function getDetailEpRanges() {
        var srv = state.detailServers[state.detailServerIdx];
        var total = srv ? srv.episodes.length : 0;
        var ranges = [];
        for (var start = 0; start < total; start += 30) {
            var end = Math.min(total, start + 30);
            ranges.push({ start: start, end: end, label: (start + 1) + '–' + end });
        }
        return ranges;
    }

    function renderDetail() {
        var m = state.detailMovie;
        if (!m) return;

        var bgUrl = m.thumb_url || m.poster_url || '';
        document.getElementById('detail-bg').style.backgroundImage = bgUrl ? ('url("' + bgUrl.replace(/"/g, '%22') + '")') : 'none';
        document.getElementById('detail-poster').src = m.poster_url || m.thumb_url || '';
        document.getElementById('detail-status-badge').textContent = m.episode_current || (m.type === 'single' ? 'PHIM LẺ' : 'PHIM BỘ');
        document.getElementById('detail-title').textContent = m.name || '';
        document.getElementById('detail-origin').textContent = m.origin_name || '';

        var meta = [];
        var score = TPApi.getTmdbScore(m);
        if (score > 0) meta.push('<span class="meta-item meta-rating">★ ' + score.toFixed(1) + ' TMDB</span>');
        if (m.year) meta.push('<span class="meta-item">' + esc(m.year) + '</span>');
        if (m.time) meta.push('<span class="meta-item">' + esc(m.time) + '</span>');
        if (m.quality) meta.push('<span class="meta-item meta-hd">' + esc(m.quality) + '</span>');
        var cats = [];
        for (var c = 0; c < (m.category || []).length; c++) cats.push(m.category[c].name);
        if (cats.length) meta.push('<span class="meta-item">' + esc(cats.slice(0, 4).join(', ')) + '</span>');
        document.getElementById('detail-meta').innerHTML = meta.join('');

        // Combine flags from movie.lang + available server names
        var langSummary = m.lang || '';
        for (var s = 0; s < state.detailServers.length; s++) {
            langSummary += ' ' + state.detailServers[s].name;
        }
        document.getElementById('detail-flags').innerHTML = renderFullFlagsHtml(langSummary);
        document.getElementById('detail-desc').textContent = m.content || 'Đang cập nhật nội dung phim...';

        var castParts = [];
        if (m.director && m.director.length && m.director[0]) castParts.push('Đạo diễn: ' + m.director.slice(0, 2).join(', '));
        if (m.actor && m.actor.length && m.actor[0]) castParts.push('Diễn viên: ' + m.actor.slice(0, 5).join(', '));
        document.getElementById('detail-cast').textContent = castParts.join('  •  ');

        // Actions
        var prog = TPStorage.getProgress(m.slug);
        var playLbl = (prog && prog.timeMs > 10000) ?
            ('▶ Tiếp tục' + (prog.epName ? (' ' + prog.epName) : '') + ' (' + fmtShortTime(prog.timeMs) + ')') :
            '▶ Xem ngay';
        var isFav = TPStorage.isFavorite(m.slug);
        var actions = [
            { label: playLbl, primary: true },
            { label: isFav ? '✓ Đã lưu danh sách' : '+ Danh sách của tôi', primary: false },
            { label: '← Quay lại', primary: false }
        ];
        var actHtml = '';
        for (var a = 0; a < actions.length; a++) {
            var aFoc = (state.detailZone === 'actions' && state.detailActionIdx === a);
            actHtml += '<div class="btn' + (actions[a].primary ? ' btn-primary' : '') + (aFoc ? ' focused' : '') + '">' + esc(actions[a].label) + '</div>';
        }
        document.getElementById('detail-actions').innerHTML = actHtml;

        // Servers section
        var srvSec = document.getElementById('detail-servers-section');
        if (state.detailServers.length > 0) {
            srvSec.className = 'detail-section';
            var sHtml = '';
            for (var si = 0; si < state.detailServers.length; si++) {
                var sCls = 'chip' + (si === state.detailServerIdx ? ' selected' : '') + (state.detailZone === 'servers' && si === state.detailServerIdx ? ' focused' : '');
                sHtml += '<div class="' + sCls + '">' + esc(state.detailServers[si].name) + ' (' + state.detailServers[si].episodes.length + ' tập)</div>';
            }
            document.getElementById('detail-servers').innerHTML = sHtml;
        } else {
            srvSec.className = 'detail-section hidden';
        }

        // Episodes section
        var epSec = document.getElementById('detail-episodes-section');
        var curSrv = state.detailServers[state.detailServerIdx];
        var eps = curSrv ? curSrv.episodes : [];
        if (eps.length > 0) {
            epSec.className = 'detail-section';
            document.getElementById('detail-episodes-label').textContent = 'Danh sách tập (' + eps.length + ')';
            var ranges = getDetailEpRanges();
            if (state.detailEpRangeIdx >= ranges.length) state.detailEpRangeIdx = 0;
            var rEl = document.getElementById('detail-ep-ranges');
            if (ranges.length > 1) {
                var rHtml = '';
                for (var ri = 0; ri < ranges.length; ri++) {
                    var rCls = 'chip' + (ri === state.detailEpRangeIdx ? ' selected' : '') + (state.detailZone === 'epRanges' && ri === state.detailEpRangeIdx ? ' focused' : '');
                    rHtml += '<div class="' + rCls + '">Tập ' + ranges[ri].label + '</div>';
                }
                rEl.innerHTML = rHtml;
            } else {
                rEl.innerHTML = '';
            }

            var activeRange = ranges[state.detailEpRangeIdx] || { start: 0, end: eps.length };
            var eHtml = '';
            for (var ei = activeRange.start; ei < activeRange.end; ei++) {
                var isCur = prog && prog.epSlug === eps[ei].slug;
                var eCls = 'ep-btn' + (isCur ? ' current' : '') + (state.detailZone === 'episodes' && state.detailEpIdx === ei ? ' focused' : '');
                eHtml += '<div class="' + eCls + '">' + esc(eps[ei].name) + '</div>';
            }
            document.getElementById('detail-episodes-grid').innerHTML = eHtml;
        } else {
            epSec.className = 'detail-section hidden';
        }

        // Similar section
        var simSec = document.getElementById('detail-similar-section');
        if (state.detailSimilar.length > 0) {
            simSec.className = 'detail-section';
            var simHtml = '';
            for (var mi = 0; mi < state.detailSimilar.length; mi++) {
                simHtml += buildMovieCardHtml(state.detailSimilar[mi], { focused: state.detailZone === 'similar' && state.detailSimilarIdx === mi, eager: true });
            }
            document.getElementById('detail-similar-row').innerHTML = simHtml;
        } else {
            simSec.className = 'detail-section hidden';
        }

        // Smooth scroll detail viewport according to active zone
        var scrollY = 0;
        if (state.detailZone === 'servers') scrollY = -120;
        else if (state.detailZone === 'epRanges') scrollY = -260;
        else if (state.detailZone === 'episodes') scrollY = -360;
        else if (state.detailZone === 'similar') scrollY = -620;
        setTranslate(document.getElementById('detail-inner'), 0, scrollY);
    }

    function launchDetailPlayback(sIdx, eIdx, resumeMs) {
        if (!state.detailMovie || !state.detailServers.length) {
            TPToast('Phim hiện chưa có nguồn phát');
            return;
        }
        TPPlayer.open(state.detailMovie, state.detailServers, sIdx, eIdx, resumeMs || 0, function () {
            renderDetail();
            refreshHomeDynamicRows();
        });
    }

    function handleDetailKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            closeDetail();
            return;
        }
        var curSrv = state.detailServers[state.detailServerIdx];
        var eps = curSrv ? curSrv.episodes : [];
        var ranges = getDetailEpRanges();
        var activeRange = ranges[state.detailEpRangeIdx] || { start: 0, end: eps.length };
        var epCols = 12;

        if (state.detailZone === 'actions') {
            if (code === 37 && state.detailActionIdx > 0) { state.detailActionIdx--; renderDetail(); }
            else if (code === 39 && state.detailActionIdx < 2) { state.detailActionIdx++; renderDetail(); }
            else if (code === 40) {
                if (state.detailServers.length > 0) state.detailZone = 'servers';
                else if (state.detailSimilar.length > 0) state.detailZone = 'similar';
                renderDetail();
            } else if (code === 13) {
                if (state.detailActionIdx === 0) {
                    var prog = TPStorage.getProgress(state.detailMovie.slug);
                    var startEp = state.detailEpIdx || 0;
                    var resumeMs = (prog && curSrv && curSrv.episodes[startEp] && curSrv.episodes[startEp].slug === prog.epSlug) ? (prog.timeMs || 0) : 0;
                    launchDetailPlayback(state.detailServerIdx, startEp, resumeMs);
                } else if (state.detailActionIdx === 1) {
                    var added = TPStorage.toggleFavorite(state.detailMovie);
                    TPToast(added ? 'Đã lưu vào Danh sách của tôi' : 'Đã xóa khỏi Danh sách của tôi');
                    renderDetail();
                } else {
                    closeDetail();
                }
            }
            return;
        }

        if (state.detailZone === 'servers') {
            if (code === 37 && state.detailServerIdx > 0) {
                state.detailServerIdx--; state.detailEpRangeIdx = 0; state.detailEpIdx = 0; renderDetail();
            } else if (code === 39 && state.detailServerIdx + 1 < state.detailServers.length) {
                state.detailServerIdx++; state.detailEpRangeIdx = 0; state.detailEpIdx = 0; renderDetail();
            } else if (code === 38) {
                state.detailZone = 'actions'; renderDetail();
            } else if (code === 40) {
                if (ranges.length > 1) state.detailZone = 'epRanges';
                else if (eps.length > 0) { state.detailZone = 'episodes'; state.detailEpIdx = activeRange.start; }
                else if (state.detailSimilar.length > 0) state.detailZone = 'similar';
                renderDetail();
            } else if (code === 13) {
                if (eps.length > 0) { state.detailZone = 'episodes'; state.detailEpIdx = activeRange.start; renderDetail(); }
            }
            return;
        }

        if (state.detailZone === 'epRanges') {
            if (code === 37 && state.detailEpRangeIdx > 0) {
                state.detailEpRangeIdx--; state.detailEpIdx = ranges[state.detailEpRangeIdx].start; renderDetail();
            } else if (code === 39 && state.detailEpRangeIdx + 1 < ranges.length) {
                state.detailEpRangeIdx++; state.detailEpIdx = ranges[state.detailEpRangeIdx].start; renderDetail();
            } else if (code === 38) {
                state.detailZone = 'servers'; renderDetail();
            } else if (code === 40 || code === 13) {
                state.detailZone = 'episodes';
                state.detailEpIdx = ranges[state.detailEpRangeIdx].start;
                renderDetail();
            }
            return;
        }

        if (state.detailZone === 'episodes') {
            if (code === 37 && state.detailEpIdx > activeRange.start) {
                state.detailEpIdx--; renderDetail();
            } else if (code === 39 && state.detailEpIdx + 1 < activeRange.end) {
                state.detailEpIdx++; renderDetail();
            } else if (code === 38) {
                if (state.detailEpIdx - epCols >= activeRange.start) { state.detailEpIdx -= epCols; renderDetail(); }
                else { state.detailZone = (ranges.length > 1) ? 'epRanges' : 'servers'; renderDetail(); }
            } else if (code === 40) {
                if (state.detailEpIdx + epCols < activeRange.end) { state.detailEpIdx += epCols; renderDetail(); }
                else if (state.detailSimilar.length > 0) { state.detailZone = 'similar'; state.detailSimilarIdx = 0; renderDetail(); }
            } else if (code === 13) {
                launchDetailPlayback(state.detailServerIdx, state.detailEpIdx, 0);
            }
            return;
        }

        if (state.detailZone === 'similar') {
            if (code === 37 && state.detailSimilarIdx > 0) { state.detailSimilarIdx--; renderDetail(); }
            else if (code === 39 && state.detailSimilarIdx + 1 < state.detailSimilar.length) { state.detailSimilarIdx++; renderDetail(); }
            else if (code === 38) {
                if (eps.length > 0) state.detailZone = 'episodes';
                else if (state.detailServers.length > 0) state.detailZone = 'servers';
                else state.detailZone = 'actions';
                renderDetail();
            } else if (code === 13) {
                var simM = state.detailSimilar[state.detailSimilarIdx];
                if (simM) openDetail(simM.slug, state.detailReturnArea, true);
            }
        }
    }

    // ==================== EXIT MODAL ====================
    function openExitModal() {
        state.exitOpen = true;
        state.exitBtnIdx = 0;
        document.getElementById('exit-modal').className = 'overlay';
        renderExitModal();
    }

    function closeExitModal() {
        state.exitOpen = false;
        document.getElementById('exit-modal').className = 'overlay hidden';
    }

    function renderExitModal() {
        var wrap = document.getElementById('exit-actions');
        if (!wrap) return;
        wrap.innerHTML =
            '<div class="btn' + (state.exitBtnIdx === 0 ? ' btn-primary focused' : '') + '">Ở lại TanTV</div>' +
            '<div class="btn' + (state.exitBtnIdx === 1 ? ' btn-primary focused' : '') + '">Thoát ứng dụng</div>';
    }

    function handleExitKey(code) {
        if (code === 10009 || code === 27 || code === 8) { closeExitModal(); return; }
        if (code === 37 && state.exitBtnIdx > 0) { state.exitBtnIdx = 0; renderExitModal(); }
        else if (code === 39 && state.exitBtnIdx < 1) { state.exitBtnIdx = 1; renderExitModal(); }
        else if (code === 13) {
            if (state.exitBtnIdx === 0) closeExitModal();
            else {
                try {
                    if (window.tizen && tizen.application) tizen.application.getCurrentApplication().exit();
                } catch (e) {}
                closeExitModal();
            }
        }
    }

    // ==================== GLOBAL KEY ROUTER ====================
    function handleKeyCode(code) {
        if (!state.ready) return;

        // Player takes top priority
        if (TPPlayer.isActive()) {
            TPPlayer.handleKey(code);
            return;
        }
        if (state.exitOpen) {
            handleExitKey(code);
            return;
        }
        if (state.detailOpen) {
            handleDetailKey(code);
            return;
        }
        if (state.focusArea === 'sidebar') {
            if (code === 38) {
                state.sidebarFocusIdx = (state.sidebarFocusIdx - 1 + NAV_ITEMS.length) % NAV_ITEMS.length;
                renderSidebar();
            } else if (code === 40) {
                state.sidebarFocusIdx = (state.sidebarFocusIdx + 1) % NAV_ITEMS.length;
                renderSidebar();
            } else if (code === 39 || code === 10009 || code === 27 || code === 8) {
                closeSidebar();
            } else if (code === 13) {
                switchToNav(state.sidebarFocusIdx);
            }
            return;
        }
        if (state.focusArea === 'home') handleHomeKey(code);
        else if (state.focusArea === 'browse') handleBrowseKey(code);
        else if (state.focusArea === 'search') handleSearchKey(code);
        else if (state.focusArea === 'livetv') handleLiveTVKey(code);
        else if (state.focusArea === 'mylist') handleMyListKey(code);
    }

    function registerTizenKeys() {
        var keys = [
            'MediaPlay', 'MediaPause', 'MediaPlayPause', 'MediaStop',
            'MediaFastForward', 'MediaRewind', 'MediaTrackNext', 'MediaTrackPrevious',
            'ChannelUp', 'ChannelDown',
            'ColorF0Red', 'ColorF1Green', 'ColorF2Yellow', 'ColorF3Blue',
            '0', '1', '2', '3', '4', '5', '6', '7', '8', '9'
        ];
        try {
            if (window.tizen && tizen.tvinputdevice) {
                for (var i = 0; i < keys.length; i++) {
                    try { tizen.tvinputdevice.registerKey(keys[i]); } catch (e) {}
                }
            }
        } catch (e2) {}
    }

    // ==================== BOOTSTRAP ====================
    function bootstrap() {
        registerTizenKeys();
        updateClocks();
        setInterval(updateClocks, 15000);

        document.addEventListener('keydown', function (e) {
            var code = e.keyCode || e.which;
            if (code === 37 || code === 38 || code === 39 || code === 40 || code === 13 || code === 10009 || code === 427 || code === 428) {
                e.preventDefault();
            }
            handleKeyCode(code);
        });

        // Preload Live TV catalog quietly in background so Truyền Hình opens instantly!
        setTimeout(function () {
            TPIptv.fetchChannels(function (err, list) {
                if (!err && list && list.length > 0) {
                    state.liveAllChannels = list;
                    state.liveLoaded = true;
                }
            });
        }, 1200);

        TPApi.fetchHomeData(function (data) {
            state.homeData = data;
            TPRecommend.buildRecommendations(data.pool, function (recs) {
                state.homeRows = buildHomeRows(data, recs);
                renderHomeRowsDOM();
                if (data.heroList && data.heroList.length > 0) {
                    renderHero(data.heroList[0], 'TOP 10 ĐIỂM CAO  #1');
                } else if (state.homeRows.length > 0 && state.homeRows[0].items.length > 0) {
                    renderHero(state.homeRows[0].items[0], 'NỔI BẬT HÔM NAY');
                }

                state.ready = true;
                state.focusArea = 'home';
                state.homeZone = 'rows';
                state.homeRowIdx = 0;
                state.homeColIdx = 0;

                document.getElementById('splash').className = 'hidden';
                document.getElementById('app').className = '';
                renderSidebar();
                updateHomeFocus();
            });
        });
    }

    // Expose clean test/debug controller
    window.TanTV = {
        getState: function () {
            return {
                ready: state.ready,
                focusArea: state.focusArea,
                activeNav: NAV_ITEMS[state.activeNavIdx] ? NAV_ITEMS[state.activeNavIdx].id : null,
                homeRowsCount: state.homeRows.length,
                homeRowTitles: state.homeRows.map(function (r) { return r.title + ' (' + r.items.length + ')'; }),
                heroTitle: state.heroMovie ? state.heroMovie.name : null,
                browseCount: state.browseItems.length,
                searchCount: state.searchResults.length,
                liveChannelsCount: state.liveAllChannels.length,
                liveFilteredCount: state.liveFiltered.length,
                detailOpen: state.detailOpen,
                detailTitle: state.detailMovie ? state.detailMovie.name : null,
                detailServers: state.detailServers.map(function (s) { return s.name + ':' + s.episodes.length; }),
                player: TPPlayer.getState()
            };
        },
        switchNavById: function (id) {
            for (var i = 0; i < NAV_ITEMS.length; i++) {
                if (NAV_ITEMS[i].id === id) { switchToNav(i); return true; }
            }
            return false;
        },
        openDetail: function (slug) { openDetail(slug, state.focusArea); },
        closeDetail: closeDetail,
        playFirstLive: function (idx) {
            ensureLiveTVLoaded(function () {
                if (state.liveFiltered.length > 0) {
                    TPPlayer.openLive(state.liveFiltered, idx || 0, function () { renderLiveTV(); });
                }
            });
        },
        search: function (q) {
            state.searchQuery = q;
            runSearchNow(q);
        },
        handleKeyCode: handleKeyCode
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
        bootstrap();
    }
})();
