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

    // ==================== INLINE SVG ICONS (Crisp on Tizen 3.0 WebKit) ====================
    var ICONS = {
        search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="11" cy="11" r="7"></circle><line x1="20" y1="20" x2="16.2" y2="16.2"></line></svg>',
        home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 10.5L12 3l9 7.5"></path><path d="M5 9.5V20a1 1 0 0 0 1 1h4v-6h4v6h4a1 1 0 0 0 1-1V9.5"></path></svg>',
        film: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="3" width="20" height="18" rx="2.5"></rect><line x1="7" y1="3" x2="7" y2="21"></line><line x1="17" y1="3" x2="17" y2="21"></line><line x1="2" y1="9" x2="7" y2="9"></line><line x1="2" y1="15" x2="7" y2="15"></line><line x1="17" y1="9" x2="22" y2="9"></line><line x1="17" y1="15" x2="22" y2="15"></line></svg>',
        series: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="14" rx="2.5"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="18" x2="12" y2="21"></line></svg>',
        mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="2" width="6" height="12" rx="3"></rect><path d="M5 10a7 7 0 0 0 14 0"></path><line x1="12" y1="17" x2="12" y2="21"></line><line x1="8" y1="21" x2="16" y2="21"></line></svg>',
        anime: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.1 8.3 22 9.3 17 14.1 18.2 21 12 17.7 5.8 21 7 14.1 2 9.3 8.9 8.3 12 2"></polygon></svg>',
        livetv: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M4.9 19.1C1 15.2 1 8.8 4.9 4.9"></path><path d="M7.8 16.2c-2.3-2.3-2.3-6.1 0-8.5"></path><circle cx="12" cy="12" r="2.2" fill="currentColor"></circle><path d="M16.2 7.8c2.3 2.3 2.3 6.1 0 8.5"></path><path d="M19.1 4.9C23 8.8 23 15.2 19.1 19.1"></path></svg>',
        mylist: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21.2l7.8-7.7 1-1.1a5.5 5.5 0 0 0 0-7.8z"></path></svg>',
        play: '<svg viewBox="0 0 24 24" fill="currentColor"><polygon points="6,4 20,12 6,20"></polygon></svg>',
        info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"></circle><line x1="12" y1="16" x2="12" y2="12"></line><line x1="12" y1="8" x2="12.01" y2="8"></line></svg>',
        plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line></svg>',
        check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"></polyline></svg>',
        back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><line x1="19" y1="12" x2="5" y2="12"></line><polyline points="12 19 5 12 12 5"></polyline></svg>',
        refresh: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><polyline points="23 4 23 10 17 10"></polyline><path d="M20.5 15a9 9 0 1 1-2.1-9.4L23 10"></path></svg>',
        trash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v6"></path><path d="M14 11v6"></path></svg>'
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

    function hashString(str) {
        var s = String(str || '');
        var h = 0;
        for (var i = 0; i < s.length; i++) {
            h = ((h << 5) - h) + s.charCodeAt(i);
            h = h & h;
        }
        return Math.abs(h);
    }

    function getBestPosterUrl(movie) {
        if (!movie) return '';
        return movie.fastPosterUrl || movie.poster_url || movie.thumb_url || movie.poster_fallback || '';
    }

    function getFallbackPosterUrl(movie, primary) {
        if (!movie) return '';
        if (movie.poster_fallback && movie.poster_fallback !== primary) return movie.poster_fallback;
        if (movie.thumb_fallback && movie.thumb_fallback !== primary) return movie.thumb_fallback;
        if (movie.poster_url && movie.poster_url !== primary) return movie.poster_url;
        if (movie.thumb_url && movie.thumb_url !== primary) return movie.thumb_url;
        return '';
    }

    function getBestBackdropUrl(movie) {
        if (!movie) return '';
        return movie.fastBackdropUrl || movie.backdrop_url || movie.thumb_url || movie.poster_url || movie.thumb_fallback || '';
    }

    function getFallbackBackdropUrl(movie, primary) {
        if (!movie) return '';
        if (movie.thumb_fallback && movie.thumb_fallback !== primary) return movie.thumb_fallback;
        if (movie.poster_fallback && movie.poster_fallback !== primary) return movie.poster_fallback;
        if (movie.thumb_url && movie.thumb_url !== primary) return movie.thumb_url;
        if (movie.poster_url && movie.poster_url !== primary) return movie.poster_url;
        return '';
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
        if (!dsrc) {
            if (img.complete && img.naturalWidth > 0 && img.className.indexOf('loaded') === -1) {
                img.className += ' loaded';
            }
            return;
        }
        img.removeAttribute('data-src');
        img.onload = function () {
            if (this.naturalWidth > 0 && this.className.indexOf('loaded') === -1) {
                this.className += ' loaded';
            }
        };
        img.onerror = function () {
            var fb = this.getAttribute('data-fallback');
            if (fb && this.src !== fb) {
                this.removeAttribute('data-fallback');
                this.src = fb;
            }
        };
        img.src = dsrc;
        if (img.complete && img.naturalWidth > 0 && img.className.indexOf('loaded') === -1) {
            img.className += ' loaded';
        }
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

    function getMovieGenreTag(movie) {
        if (movie && Array.isArray(movie.category) && movie.category.length > 0 && movie.category[0].name) {
            return movie.category[0].name;
        }
        if (movie && Array.isArray(movie.country) && movie.country.length > 0 && movie.country[0].name) {
            return movie.country[0].name;
        }
        if (movie && movie.type === 'hoathinh') return 'Hoạt Hình';
        if (movie && movie.type === 'series') return 'Phim Bộ';
        return 'TanTV Cinema';
    }

    function buildMovieCardHtml(movie, opts) {
        opts = opts || {};
        var score = TPApi.getTmdbScore(movie);
        var ratingHtml = '';
        if (movie.matchPct) {
            ratingHtml = '<span class="mini-rating mini-match">' + movie.matchPct + '%</span>';
        } else if (score > 0) {
            ratingHtml = '<span class="mini-rating">★ ' + score.toFixed(1) + '</span>';
        }

        var epLine = movie.epName || movie.episode_current || (movie.year ? String(movie.year) : '');
        var progHtml = '';
        if (opts.showProgress && movie.pct > 0) {
            progHtml = '<div class="card-progress-bg"><div class="card-progress-fill" style="width:' + Math.min(100, Math.max(4, movie.pct)) + '%"></div></div>';
        }

        var imgSrc = getBestPosterUrl(movie);
        var fbSrc = getFallbackPosterUrl(movie, imgSrc);
        var imgAttr = opts.eager ?
            ('src="' + esc(imgSrc) + '"' + (fbSrc ? (' data-fallback="' + esc(fbSrc) + '"') : '') + ' onload="if(this.naturalWidth>0&&this.className.indexOf(\'loaded\')===-1)this.className+=\' loaded\'" onerror="var fb=this.getAttribute(\'data-fallback\');if(fb&&this.src!==fb){this.removeAttribute(\'data-fallback\');this.src=fb;}"') :
            ('data-src="' + esc(imgSrc) + '"' + (fbSrc ? (' data-fallback="' + esc(fbSrc) + '"') : ''));

        var palIdx = hashString(movie.slug || movie.name) % 6;
        var genreTag = getMovieGenreTag(movie);

        var cardInner =
            '<div class="card' + (opts.focused ? ' focused' : '') + '" data-slug="' + esc(movie.slug) + '">' +
                '<div class="card-placeholder pal-' + palIdx + '">' +
                    '<div class="card-ph-glow"></div>' +
                    '<div class="card-ph-genre">' + esc(genreTag) + '</div>' +
                    '<div class="card-ph-title">' + esc(movie.name) + '</div>' +
                    (movie.year ? ('<div class="card-ph-year">' + esc(movie.year) + '</div>') : '') +
                '</div>' +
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
            var numCls = 'top10-num' + (opts.top10Rank >= 10 ? ' top10-num-10' : '');
            return '<div class="card-top10-wrap' + (opts.focused ? ' top10-focused' : '') + '">' +
                '<div class="' + numCls + '">' + opts.top10Rank + '</div>' +
                cardInner +
            '</div>';
        }
        return cardInner;
    }

    // Broadcast-Grade Channel Brand Theme Resolver (honors ch.brandColor if provided by iptv-engineer)
    function resolveChannelBrand(ch) {
        var nameLow = String((ch && ch.name) || '').toLowerCase();
        var grpLow = String((ch && ch.groupKey) || (ch && ch.groupLabel) || '').toLowerCase();
        var isVtv = nameLow.indexOf('vtv') !== -1 && nameLow.indexOf('vtvcab') === -1;

        var brandCls = 'brand-local';
        var accent = '#0284c7';
        if (isVtv) {
            brandCls = 'brand-vtv';
            accent = '#e11d2a';
        } else if (grpLow.indexOf('sport') !== -1 || nameLow.indexOf('sport') !== -1 || nameLow.indexOf('thể thao') !== -1 || nameLow.indexOf('bóng đá') !== -1) {
            brandCls = 'brand-sports';
            accent = '#10b981';
        } else if (nameLow.indexOf('htvc phim') !== -1 || nameLow.indexOf('htvc movie') !== -1 || nameLow.indexOf('cinema') !== -1 || nameLow.indexOf('axn') !== -1 || nameLow.indexOf('box ') !== -1 || nameLow.indexOf('hbo') !== -1) {
            brandCls = 'brand-movies';
            accent = '#f59e0b';
        } else if (nameLow.indexOf('htv') !== -1) {
            brandCls = 'brand-htv';
            accent = '#2563eb';
        } else if (nameLow.indexOf('thvl') !== -1 || nameLow.indexOf('vĩnh long') !== -1 || nameLow.indexOf('vinh long') !== -1) {
            brandCls = 'brand-thvl';
            accent = '#16a34a';
        } else if (nameLow.indexOf('sctv') !== -1) {
            brandCls = 'brand-sctv';
            accent = '#8b5cf6';
        } else if (nameLow.indexOf('antv') !== -1 || nameLow.indexOf('an ninh') !== -1 || nameLow.indexOf('qpvn') !== -1 || nameLow.indexOf('hanoi') !== -1 || nameLow.indexOf('hà nội') !== -1 || nameLow.indexOf('vtc') !== -1) {
            brandCls = 'brand-news';
            accent = '#dc2626';
        } else if (grpLow.indexOf('movie') !== -1 || grpLow.indexOf('phim') !== -1) {
            brandCls = 'brand-movies';
            accent = '#f59e0b';
        }

        var customBoxStyle = '';
        if (ch && ch.brandGradient) {
            var grad = String(ch.brandGradient).trim();
            var solidBg = (ch.brandColor && String(ch.brandColor).indexOf('#') === 0) ? ch.brandColor : accent;
            accent = solidBg;
            customBoxStyle = ' style="background:' + esc(solidBg) + ';background:' + esc(grad) + ';"';
        } else if (ch && ch.brandColor) {
            var bc = String(ch.brandColor).trim();
            if (bc.indexOf('#') === 0 || bc.indexOf('rgb') === 0) {
                accent = bc;
                var endC = (ch.brandColorEnd && String(ch.brandColorEnd).indexOf('#') === 0) ? ch.brandColorEnd : '#11131d';
                customBoxStyle = ' style="background:' + esc(bc) + ';background:-webkit-linear-gradient(135deg, ' + esc(bc) + ' 0%, ' + esc(endC) + ' 100%);"';
            } else if (bc.indexOf('gradient') !== -1) {
                customBoxStyle = ' style="background:' + esc(bc) + ';"';
            }
        }
        if (ch && ch.brandGroup === 'vtv') isVtv = true;
        return {
            brandCls: brandCls,
            accent: accent,
            customBoxStyle: customBoxStyle,
            isVtv: isVtv
        };
    }

    function buildChannelCardHtml(ch, focused) {
        var isFav = TPStorage.isFavChannel(ch.id);
        var isActiveCh = (state.lastChannelId && ch.id === state.lastChannelId);
        var brand = resolveChannelBrand(ch);
        var qStr = String(ch.quality || '').toUpperCase();
        var hasHD = (qStr === 'HD' || qStr === 'FHD' || qStr === '4K') || /\b(fhd|hd|4k)\b/i.test(String(ch.name || '')) || !!ch.isHD;
        var hdText = (qStr === 'FHD' || /\bfhd\b/i.test(String(ch.name || ''))) ? 'FHD' : ((qStr === '4K' || /\b4k\b/i.test(String(ch.name || ''))) ? '4K' : 'HD');
        var logoImgHtml = ch.logo ? ('<img class="channel-logo-img" data-src="' + esc(ch.logo) + '" alt="">') : '';
        var tricolorHtml = brand.isVtv ? '<div class="vtv-tricolor"><span class="vtv-c-r"></span><span class="vtv-c-g"></span><span class="vtv-c-b"></span></div>' : '';

        return '<div class="channel-card' + (isActiveCh ? ' active-ch' : '') + (focused ? ' focused' : '') + '">' +
            '<div class="channel-accent-bar" style="background:' + esc(brand.accent) + ';"></div>' +
            (isFav ? '<div class="channel-fav-star">★</div>' : '') +
            '<div class="channel-logo-box ' + brand.brandCls + '"' + brand.customBoxStyle + '>' +
                '<div class="channel-logo-fallback">' + esc(ch.initials || 'TV') + '</div>' +
                logoImgHtml +
                tricolorHtml +
            '</div>' +
            '<div class="channel-info">' +
                '<div class="channel-top-row">' +
                    '<span class="channel-num">#' + (ch.num || '') + '</span>' +
                    '<span class="live-dot-badge">● LIVE</span>' +
                    (hasHD ? ('<span class="channel-hd-badge">' + hdText + '</span>') : '') +
                    (isActiveCh ? '<span class="channel-active-pill">VỪA XEM</span>' : '') +
                '</div>' +
                '<div class="channel-name">' + esc(ch.name) + '</div>' +
                '<div class="channel-group">' + esc(ch.groupLabel || 'Truyền hình VN') + '</div>' +
            '</div>' +
        '</div>';
    }

    // ==================== CONFIG & CONSTANTS ====================
    var NAV_ITEMS = [
        { id: 'search', iconKey: 'search', label: 'Tìm kiếm', view: 'search' },
        { id: 'home', iconKey: 'home', label: 'Trang chủ', view: 'home' },
        { id: 'phim-le', iconKey: 'film', label: 'Phim lẻ', view: 'browse', typeSlug: 'phim-le', title: 'Phim Lẻ Tuyển Chọn' },
        { id: 'phim-bo', iconKey: 'series', label: 'Phim bộ', view: 'browse', typeSlug: 'phim-bo', title: 'Phim Bộ Hot' },
        { id: 'thuyet-minh', iconKey: 'mic', label: 'Thuyết minh', view: 'browse', typeSlug: 'phim-le', defaultLang: 'thuyet-minh', title: 'Phim Thuyết Minh & Lồng Tiếng' },
        { id: 'hoat-hinh', iconKey: 'anime', label: 'Hoạt hình', view: 'browse', typeSlug: 'hoat-hinh', title: 'Hoạt Hình & Anime' },
        { id: 'livetv', iconKey: 'livetv', label: 'Truyền hình', view: 'livetv' },
        { id: 'mylist', iconKey: 'mylist', label: 'Của tôi', view: 'mylist' }
    ];

    var LANG_FILTERS = [
        { val: '', label: 'Tất cả ngôn ngữ' },
        { val: 'thuyet-minh', label: 'Thuyết Minh' },
        { val: 'long-tieng', label: 'Lồng Tiếng' },
        { val: 'vietsub', label: 'Vietsub' }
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
            { key: 'SEARCH', label: 'Tìm ngay', wide: true, action: true }
        ]
    ];

    var DEFAULT_QUICK_SEARCHES = ['Thuyết Minh', 'Hàn Quốc', 'Cổ Trang', 'Hành Động', 'Marvel', 'Anime', 'Kinh Dị', 'Việt Nam'];

    var MYLIST_TABS = [
        { id: 'favs', label: 'Phim yêu thích' },
        { id: 'history', label: 'Đang xem / Lịch sử' },
        { id: 'channels', label: 'Kênh TV yêu thích' },
        { id: 'settings', label: 'Cài đặt' }
    ];

    var SETTINGS_ITEMS = [
        {
            id: 'startInLiveTV',
            type: 'toggle',
            iconKey: 'livetv',
            iconCls: '',
            title: 'Mở thẳng Truyền hình khi khởi động TanTV',
            desc: 'Tự vào Truyền hình trực tuyến và phát ngay kênh vừa xem (hoặc VTV1). Kết hợp tính năng "Tự chạy ứng dụng cuối" (Autorun Last App) của TV Samsung để mở TV là xem kênh ngay.'
        },
        {
            id: 'refreshHome',
            type: 'action',
            iconKey: 'refresh',
            iconCls: 'ico-blue',
            actionLabel: 'Làm mới ngay',
            title: 'Làm mới danh mục Trang chủ',
            desc: 'Cập nhật ngay danh sách Top Tuần, Phim Chiếu Rạp và Phim Mới nhất từ máy chủ thay vì dùng bộ nhớ đệm.'
        },
        {
            id: 'clearHistory',
            type: 'action',
            iconKey: 'trash',
            iconCls: 'ico-amber',
            actionLabel: 'Xóa lịch sử',
            title: 'Xóa lịch sử xem & tiến trình đang xem',
            desc: 'Dọn sạch mục "Đang Xem Tiếp" và lịch sử xem phim trên thiết bị này.'
        }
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
        heroActiveLayer: 'a',
        heroBgToken: 0,
        heroCurrentBgUrl: '',
        prefetchTimer: null,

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
        liveGroupIdx: 0,
        liveFiltered: [],
        liveZone: 'grid', // 'groups' | 'grid'
        liveGridIdx: 0,
        lastChannelId: TPStorage.getLastChannelId(),

        // My List & Settings
        myListTabIdx: 0,
        myListZone: 'tabs', // 'tabs' | 'grid'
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
        detailBgToken: 0,

        // Exit Modal
        exitOpen: false,
        exitBtnIdx: 0
    };

    // ==================== DETAIL PREFETCH (500ms hover/focus) ====================
    function schedulePrefetchDetail(movie) {
        clearTimeout(state.prefetchTimer);
        if (!movie || !movie.slug) return;
        if (!window.TPApi || typeof TPApi.prefetchDetail !== 'function') return;
        var slug = movie.slug;
        state.prefetchTimer = setTimeout(function () {
            try { TPApi.prefetchDetail(slug); } catch (e) {}
        }, 500);
    }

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
                '<span class="nav-icon">' + (ICONS[item.iconKey] || '') + '</span>' +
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

        var views = ['home', 'browse', 'search', 'mylist', 'livetv'];
        for (var i = 0; i < views.length; i++) {
            var el = document.getElementById('view-' + views[i]);
            if (el) el.className = (views[i] === nav.view) ? 'view active' : 'view';
        }

        state.focusArea = nav.view;
        renderSidebar();

        if (nav.view === 'home') {
            if (!state.homeData) {
                loadHomeFresh(true);
            } else {
                refreshHomeDynamicRows();
                updateHomeFocus();
            }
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
        var top10Foc = document.querySelectorAll('#main-stage .top10-focused');
        for (var j = 0; j < top10Foc.length; j++) {
            top10Foc[j].className = top10Foc[j].className.replace(/\btop10-focused\b/g, '').trim();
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

        // Real Top 10 Weekly / Trending Vietnam (prioritizes data.topWeek or data.top10)
        var top10List = (data.topWeek && data.topWeek.length > 0) ? data.topWeek : (data.top10 || []);
        if (top10List.length > 0) {
            rows.push({
                id: 'top10',
                title: data.top10Title || 'Top 10 Thịnh Hành Tuần',
                badge: data.top10Badge || 'Xếp hạng nổi bật',
                badgeHot: true,
                items: top10List.slice(0, 10),
                top10: true
            });
        }

        if (recs && recs.length > 0) {
            rows.push({ id: 'recommend', title: 'Dành Riêng Cho Bạn', badge: 'Gợi ý theo gu xem', items: recs });
        }

        if (data.chieuRap && data.chieuRap.length > 0) {
            rows.push({ id: 'chieurap', title: 'Phim Chiếu Rạp Bom Tấn', badge: 'Rạp Việt & Quốc tế', badgeHot: true, items: data.chieuRap });
        }
        if (data.dubbed && data.dubbed.length > 0) {
            rows.push({ id: 'dubbed', title: 'Thuyết Minh & Lồng Tiếng Chọn Lọc', badge: 'Nghe trực tiếp Tiếng Việt', items: data.dubbed });
        }
        if (data.moiCapNhat && data.moiCapNhat.length > 0) {
            rows.push({ id: 'moi', title: 'Phim Mới Cập Nhật', items: data.moiCapNhat });
        }
        if (data.phimLe && data.phimLe.length > 0) {
            rows.push({ id: 'le', title: 'Phim Lẻ Tuyển Chọn', items: data.phimLe });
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
            var badgeCls = 'row-badge' + (row.badgeHot ? ' badge-hot' : '');
            html += '<div class="movie-row" id="home-row-' + r + '">' +
                '<div class="row-header">' +
                    '<div class="row-accent-bar"></div>' +
                    '<div class="row-title">' + esc(row.title) + '</div>' +
                    (row.badge ? ('<div class="' + badgeCls + '">' + esc(row.badge) + '</div>') : '') +
                '</div>' +
                '<div class="row-cards-viewport">' +
                    '<div class="row-cards-track" id="home-row-track-' + r + '">' + cardsHtml + '</div>' +
                '</div>' +
            '</div>';
        }
        track.innerHTML = html;
    }

    // Smooth Dual-Layer Crossfade Hero Backdrop (zero blank flash!)
    function crossfadeHeroBackground(primaryUrl, fallbackUrl) {
        if (!primaryUrl && !fallbackUrl) return;
        var targetUrl = primaryUrl || fallbackUrl;
        if (targetUrl === state.heroCurrentBgUrl) return;

        var myToken = ++state.heroBgToken;
        var applied = false;
        function applyLoaded() {
            if (applied || myToken !== state.heroBgToken) return;
            applied = true;
            var nextKey = (state.heroActiveLayer === 'a') ? 'b' : 'a';
            var nextEl = document.getElementById('hero-bg-' + nextKey);
            var prevEl = document.getElementById('hero-bg-' + state.heroActiveLayer);
            if (nextEl) {
                nextEl.style.backgroundImage = 'url("' + targetUrl.replace(/"/g, '%22') + '")';
                nextEl.className = 'hero-bg-layer visible';
            }
            if (prevEl) {
                prevEl.className = 'hero-bg-layer';
            }
            state.heroActiveLayer = nextKey;
            state.heroCurrentBgUrl = targetUrl;
        }
        var preloader = new Image();
        preloader.onload = applyLoaded;
        preloader.onerror = function () {
            if (myToken !== state.heroBgToken) return;
            if (fallbackUrl && fallbackUrl !== targetUrl) {
                crossfadeHeroBackground(fallbackUrl, '');
            }
        };
        preloader.src = targetUrl;
        if (preloader.complete && preloader.naturalWidth > 0) {
            applyLoaded();
        }
    }

    function renderHero(movie, tagText) {
        if (!movie) return;
        state.heroMovie = movie;
        if (tagText) state.heroTag = tagText;

        var bgUrl = getBestBackdropUrl(movie);
        var fbUrl = getFallbackBackdropUrl(movie, bgUrl);
        crossfadeHeroBackground(bgUrl, fbUrl);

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
        var playLabel = (prog && prog.timeMs > 10000) ? ('Tiếp tục' + (prog.epName ? (' · ' + prog.epName) : '')) : 'Xem ngay';
        var isFav = TPStorage.isFavorite(state.heroMovie.slug);
        var btns = [
            { label: playLabel, ico: 'play', primary: true },
            { label: 'Chi tiết', ico: 'info', primary: false },
            { label: isFav ? 'Đã lưu' : 'Danh sách', ico: isFav ? 'check' : 'plus', primary: false }
        ];
        var html = '';
        for (var i = 0; i < btns.length; i++) {
            var isFoc = (state.focusArea === 'home' && state.homeZone === 'hero' && state.homeHeroBtnIdx === i);
            html += '<div class="btn' + (btns[i].primary ? ' btn-primary' : '') + (isFoc ? ' focused' : '') + '">' +
                '<span class="btn-ico">' + ICONS[btns[i].ico] + '</span>' +
                '<span>' + esc(btns[i].label) + '</span>' +
            '</div>';
        }
        wrap.innerHTML = html;
    }

    function updateHomeFocus() {
        var prev = document.querySelectorAll('#view-home .focused');
        for (var i = 0; i < prev.length; i++) {
            prev[i].className = prev[i].className.replace(/\bfocused\b/g, '').trim();
        }
        var prevTop = document.querySelectorAll('#view-home .top10-focused');
        for (var t = 0; t < prevTop.length; t++) {
            prevTop[t].className = prevTop[t].className.replace(/\btop10-focused\b/g, '').trim();
        }
        renderHeroButtons();

        if (state.focusArea !== 'home' || state.homeRows.length === 0) return;

        if (state.homeRowIdx >= state.homeRows.length) state.homeRowIdx = state.homeRows.length - 1;
        if (state.homeRowIdx < 0) state.homeRowIdx = 0;

        var rowsTrack = document.getElementById('home-rows-track');
        if (state.homeZone === 'hero') {
            setTranslate(rowsTrack, 0, 0);
            activateHomeVisibleImages(0, 0);
            schedulePrefetchDetail(state.heroMovie);
            return;
        }

        var row = state.homeRows[state.homeRowIdx];
        if (!row || !row.items.length) return;
        if (state.homeColIdx >= row.items.length) state.homeColIdx = row.items.length - 1;
        if (state.homeColIdx < 0) state.homeColIdx = 0;

        // Vertical scroll: 396px row height + 12px margin = 408px
        var rowY = -(state.homeRowIdx * 408);
        setTranslate(rowsTrack, 0, rowY);

        var cardTrack = document.getElementById('home-row-track-' + state.homeRowIdx);
        if (cardTrack) {
            var cards = cardTrack.querySelectorAll('.card');
            if (cards[state.homeColIdx]) {
                cards[state.homeColIdx].className += ' focused';
                if (row.top10 && cards[state.homeColIdx].parentNode) {
                    cards[state.homeColIdx].parentNode.className += ' top10-focused';
                }
            }
            var stride = row.top10 ? 314 : 236;
            var visibleCols = row.top10 ? 5 : 7;
            var maxOffset = Math.max(0, (row.items.length - visibleCols) * stride);
            var targetX = Math.max(0, (state.homeColIdx - 1) * stride);
            if (targetX > maxOffset) targetX = maxOffset;
            setTranslate(cardTrack, -targetX, 0);
        }

        activateHomeVisibleImages(state.homeRowIdx, state.homeColIdx);

        // Debounced hero crossfade update + 500ms detail prefetch
        var focusedMovie = row.items[state.homeColIdx];
        var tag = row.top10 ? (row.title.toUpperCase() + '  #' + (state.homeColIdx + 1)) : row.title.toUpperCase();
        clearTimeout(state.heroDebounce);
        state.heroDebounce = setTimeout(function () {
            renderHero(focusedMovie, tag);
        }, 140);
        schedulePrefetchDetail(focusedMovie);
    }

    var lazyNextRowTimer = null;
    function activateHomeVisibleImages(rowIdx, colIdx) {
        // Priority 1: Focused row visible cards load immediately
        var curTrack = document.getElementById('home-row-track-' + rowIdx);
        if (curTrack) {
            var cStart = Math.max(0, colIdx - 1);
            activateLazyRange(curTrack, 'img.card-poster', cStart, cStart + 8);
        }
        // Priority 2: Peeking next row loads shortly after so Hero + active row get bandwidth first
        clearTimeout(lazyNextRowTimer);
        lazyNextRowTimer = setTimeout(function () {
            var nextTrack = document.getElementById('home-row-track-' + (rowIdx + 1));
            if (nextTrack) {
                activateLazyRange(nextTrack, 'img.card-poster', 0, 8);
            }
        }, 280);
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
                else if (state.homeHeroBtnIdx === 1) openDetail(state.heroMovie.slug, 'home', false, state.heroMovie);
                else if (state.homeHeroBtnIdx === 2) {
                    var added = TPStorage.toggleFavorite(state.heroMovie);
                    TPToast(added ? 'Đã thêm vào Danh sách của tôi' : 'Đã xóa khỏi Danh sách của tôi');
                    renderHeroButtons();
                }
            }
            return;
        }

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
            if (m) openDetail(m.slug, 'home', false, m);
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

        var cols = 7;
        var row = Math.floor(state.browseGridIdx / cols);
        var scrollRow = (state.browseZone === 'loadmore') ? Math.max(0, Math.ceil(state.browseItems.length / cols) - 2) : Math.max(0, row);
        if (state.browseZone === 'lang' || state.browseZone === 'country' || state.browseZone === 'cat') scrollRow = 0;
        setTranslate(grid, 0, -(scrollRow * 354));
        if (lm) setTranslate(lm, 0, -(scrollRow * 354));
        activateLazyRange(grid, 'img.card-poster', scrollRow * cols, (scrollRow + 3) * cols);

        if (isActive && state.browseZone === 'grid' && state.browseItems[state.browseGridIdx]) {
            schedulePrefetchDetail(state.browseItems[state.browseGridIdx]);
        }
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
            if (item) openDetail(item.slug, 'browse', false, item);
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

        state.searchChips = getQuickChips();
        var chipEl = document.getElementById('search-quick-chips');
        var cHtml = '';
        for (var k = 0; k < state.searchChips.length; k++) {
            var cFoc = isActive && state.searchZone === 'chips' && state.searchChipIdx === k;
            cHtml += '<div class="chip' + (cFoc ? ' focused' : '') + '">' + esc(state.searchChips[k]) + '</div>';
        }
        if (chipEl) chipEl.innerHTML = cHtml;

        var grid = document.getElementById('search-results-grid');
        var cards = grid ? grid.querySelectorAll('.card') : [];
        for (var m = 0; m < cards.length; m++) {
            cards[m].className = 'card' + (isActive && state.searchZone === 'results' && state.searchResultIdx === m ? ' focused' : '');
        }
        var resRow = Math.floor(state.searchResultIdx / 4);
        var scrollRow = (state.searchZone === 'results' && resRow >= 2) ? (resRow - 1) : 0;
        setTranslate(grid, 0, -(scrollRow * 368));
        activateLazyRange(grid, 'img.card-poster', scrollRow * 4, (scrollRow + 3) * 4);

        if (isActive && state.searchZone === 'results' && state.searchResults[state.searchResultIdx]) {
            schedulePrefetchDetail(state.searchResults[state.searchResultIdx]);
        }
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
            if (item) openDetail(item.slug, 'search', false, item);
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
                sub.textContent = state.liveFiltered.length + ' kênh · Nhóm: ' + grp.label + ' · OK xem ngay · Phím Đỏ/Vàng lưu kênh ★';
            } else {
                sub.textContent = 'Không tải được danh sách kênh truyền hình';
            }
        }
    }

    function renderLiveTVGridDOM() {
        var grid = document.getElementById('livetv-grid');
        if (!grid) return;
        if (state.liveLoading) {
            grid.innerHTML = '<div class="empty-state">Đang tải danh sách kênh Truyền hình Việt Nam...</div>';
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
            var isActCh = state.liveFiltered[k] && state.lastChannelId && state.liveFiltered[k].id === state.lastChannelId;
            cards[k].className = 'channel-card' +
                (isActCh ? ' active-ch' : '') +
                (isActive && state.liveZone === 'grid' && k === state.liveGridIdx ? ' focused' : '');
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

    function openLiveChannelAt(list, idx, onAfterClose) {
        if (!list || !list.length) return;
        var safeIdx = Math.max(0, Math.min(list.length - 1, idx || 0));
        var ch = list[safeIdx];
        if (ch && ch.id) {
            state.lastChannelId = ch.id;
            TPStorage.setLastChannelId(ch.id);
        }
        TPPlayer.openLive(list, safeIdx, function () {
            if (onAfterClose) onAfterClose();
        });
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
            } else if ((code === 40 || code === 13) && state.liveFiltered.length > 0) {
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
            openLiveChannelAt(state.liveFiltered, state.liveGridIdx, function () {
                applyLiveGroupFilter();
                renderLiveTVGridDOM();
                updateLiveTVFocus();
            });
        }
    }

    // ==================== VIEW 5: MY LIST & SETTINGS ====================
    function renderSettingsPanelHtml(isActive) {
        var settings = TPStorage.getSettings();
        var html = '<div class="settings-panel">';
        for (var i = 0; i < SETTINGS_ITEMS.length; i++) {
            var item = SETTINGS_ITEMS[i];
            var foc = isActive && state.myListZone === 'grid' && state.myListGridIdx === i;
            var rightHtml = '';
            if (item.type === 'toggle') {
                var isOn = !!settings[item.id];
                rightHtml =
                    '<div class="setting-right">' +
                        '<span class="toggle-label' + (isOn ? ' on' : '') + '">' + (isOn ? 'ĐANG BẬT' : 'TẮT') + '</span>' +
                        '<div class="toggle-pill' + (isOn ? ' on' : '') + '"><div class="toggle-knob"></div></div>' +
                    '</div>';
            } else {
                rightHtml =
                    '<div class="setting-right">' +
                        '<div class="setting-action-pill">' + esc(item.actionLabel || 'Thực hiện') + '</div>' +
                    '</div>';
            }
            html += '<div class="setting-card' + (foc ? ' focused' : '') + '">' +
                '<div class="setting-left">' +
                    '<div class="setting-icon-box ' + (item.iconCls || '') + '">' + (ICONS[item.iconKey] || '') + '</div>' +
                    '<div>' +
                        '<div class="setting-title">' + esc(item.title) + '</div>' +
                        '<div class="setting-desc">' + esc(item.desc) + '</div>' +
                    '</div>' +
                '</div>' +
                rightHtml +
            '</div>';
        }
        html += '</div>';
        return html;
    }

    function executeSettingItem(idx) {
        var item = SETTINGS_ITEMS[idx];
        if (!item) return;
        if (item.id === 'startInLiveTV') {
            var cur = !!TPStorage.getSetting('startInLiveTV', false);
            var next = !cur;
            TPStorage.setSetting('startInLiveTV', next);
            TPToast(next ? 'Đã BẬT: Mở TanTV sẽ vào thẳng Truyền hình' : 'Đã TẮT: Mở TanTV sẽ vào Trang chủ phim');
            renderMyList();
        } else if (item.id === 'refreshHome') {
            TPStorage.clearHomeCache();
            TPToast('Đang làm mới dữ liệu Trang chủ...');
            loadHomeFresh(false, function () {
                TPToast('Đã cập nhật danh mục phim mới nhất');
            });
        } else if (item.id === 'clearHistory') {
            TPStorage.clearHistory();
            refreshHomeDynamicRows();
            TPToast('Đã xóa lịch sử xem phim');
            renderMyList();
        }
    }

    function renderMyList() {
        var isActive = (state.focusArea === 'mylist');
        var sumEl = document.getElementById('mylist-taste-summary');
        if (sumEl) {
            var bootMode = TPStorage.getSetting('startInLiveTV', false) ? 'Khởi động: Truyền hình' : 'Khởi động: Trang chủ';
            sumEl.textContent = bootMode + '  •  ' + TPRecommend.describeTaste();
        }

        var tabsEl = document.getElementById('mylist-tabs');
        var tHtml = '';
        for (var i = 0; i < MYLIST_TABS.length; i++) {
            var cls = 'chip' + (i === state.myListTabIdx ? ' selected' : '') + (isActive && state.myListZone === 'tabs' && i === state.myListTabIdx ? ' focused' : '');
            tHtml += '<div class="' + cls + '">' + esc(MYLIST_TABS[i].label) + '</div>';
        }
        if (tabsEl) tabsEl.innerHTML = tHtml;

        var tab = MYLIST_TABS[state.myListTabIdx];
        var grid = document.getElementById('mylist-grid');
        if (!grid) return;

        if (tab.id === 'settings') {
            state.myListItems = SETTINGS_ITEMS;
            if (state.myListGridIdx >= SETTINGS_ITEMS.length) state.myListGridIdx = 0;
            grid.innerHTML = renderSettingsPanelHtml(isActive);
            setTranslate(grid, 0, 0);
            return;
        }

        if (tab.id === 'favs') state.myListItems = TPStorage.getFavorites();
        else if (tab.id === 'history') state.myListItems = TPStorage.getHistory();
        else state.myListItems = TPStorage.getFavChannels();

        if (state.myListGridIdx >= state.myListItems.length) state.myListGridIdx = Math.max(0, state.myListItems.length - 1);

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

        if (isActive && state.myListZone === 'grid' && !isChannels && state.myListItems[state.myListGridIdx]) {
            schedulePrefetchDetail(state.myListItems[state.myListGridIdx]);
        }
    }

    function handleMyListKey(code) {
        if (code === 10009 || code === 27 || code === 8) {
            openSidebar();
            return;
        }
        var tab = MYLIST_TABS[state.myListTabIdx];
        var isSettings = (tab.id === 'settings');
        var isChannels = (tab.id === 'channels');
        var cols = isSettings ? 1 : (isChannels ? 5 : 7);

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

        if (isSettings) {
            if (code === 37) { openSidebar(); return; }
            if (code === 38) {
                if (state.myListGridIdx > 0) { state.myListGridIdx--; renderMyList(); }
                else { state.myListZone = 'tabs'; renderMyList(); }
            } else if (code === 40) {
                if (state.myListGridIdx + 1 < SETTINGS_ITEMS.length) { state.myListGridIdx++; renderMyList(); }
            } else if (code === 13 || code === 39) {
                executeSettingItem(state.myListGridIdx);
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
                openLiveChannelAt(state.myListItems, state.myListGridIdx, function () {
                    renderMyList();
                });
            } else {
                var item = state.myListItems[state.myListGridIdx];
                if (item) openDetail(item.slug, 'mylist', false, item);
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

    function loadDetailBackdrop(url, fallback) {
        var bgEl = document.getElementById('detail-bg');
        if (!bgEl) return;
        var target = url || fallback || '';
        if (!target) {
            bgEl.className = '';
            bgEl.removeAttribute('data-cur-bg');
            return;
        }
        if (bgEl.getAttribute('data-cur-bg') === target && bgEl.className.indexOf('visible') !== -1) {
            return;
        }
        var myToken = ++state.detailBgToken;
        var applied = false;
        function applyBg() {
            if (applied || myToken !== state.detailBgToken) return;
            applied = true;
            bgEl.style.backgroundImage = 'url("' + target.replace(/"/g, '%22') + '")';
            bgEl.setAttribute('data-cur-bg', target);
            bgEl.className = 'visible';
        }
        var img = new Image();
        img.onload = applyBg;
        img.onerror = function () {
            if (myToken !== state.detailBgToken) return;
            if (fallback && fallback !== target) loadDetailBackdrop(fallback, '');
        };
        img.src = target;
        if (img.complete && img.naturalWidth > 0) applyBg();
    }

    function loadDetailPoster(movie) {
        var pEl = document.getElementById('detail-poster');
        var phTitle = document.getElementById('detail-ph-title');
        if (phTitle) phTitle.textContent = (movie && movie.name) ? movie.name : '';
        if (!pEl) return;
        var primary = getBestPosterUrl(movie);
        var fb = getFallbackPosterUrl(movie, primary);
        if (!primary) {
            pEl.className = '';
            pEl.removeAttribute('src');
            pEl.removeAttribute('data-cur-src');
            return;
        }
        if (pEl.getAttribute('data-cur-src') === primary && pEl.complete && pEl.naturalWidth > 0) {
            pEl.className = 'loaded';
            return;
        }
        pEl.className = '';
        pEl.setAttribute('data-cur-src', primary);
        pEl.onload = function () {
            if (this.naturalWidth > 0) this.className = 'loaded';
        };
        pEl.onerror = function () {
            if (fb && this.src !== fb) {
                var nextFb = fb;
                fb = '';
                this.setAttribute('data-cur-src', nextFb);
                this.src = nextFb;
            }
        };
        pEl.src = primary;
        if (pEl.complete && pEl.naturalWidth > 0) {
            pEl.className = 'loaded';
        }
    }

    function openDetail(slug, returnArea, pushStack, previewMovie) {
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
        document.getElementById('detail-bg').className = '';
        document.getElementById('detail-title').textContent = (previewMovie && previewMovie.name) ? previewMovie.name : 'Đang tải thông tin phim...';
        document.getElementById('detail-origin').textContent = (previewMovie && previewMovie.origin_name) ? previewMovie.origin_name : '';
        document.getElementById('detail-status-badge').textContent = (previewMovie && previewMovie.episode_current) ? previewMovie.episode_current : '';
        document.getElementById('detail-meta').innerHTML = '';
        document.getElementById('detail-flags').innerHTML = previewMovie ? renderFullFlagsHtml(previewMovie.lang) : '';
        document.getElementById('detail-desc').textContent = 'Đang tải chi tiết và danh sách tập...';
        document.getElementById('detail-cast').textContent = '';
        document.getElementById('detail-actions').innerHTML = '';
        document.getElementById('detail-servers-section').className = 'detail-section hidden';
        document.getElementById('detail-episodes-section').className = 'detail-section hidden';
        document.getElementById('detail-similar-section').className = 'detail-section hidden';
        setTranslate(document.getElementById('detail-inner'), 0, 0);

        if (previewMovie) {
            loadDetailPoster(previewMovie);
            loadDetailBackdrop(getBestBackdropUrl(previewMovie), getFallbackBackdropUrl(previewMovie, getBestBackdropUrl(previewMovie)));
        } else {
            loadDetailPoster(null);
        }

        TPApi.fetchDetail(slug, function (err, res) {
            if (!state.detailOpen) return;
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

            loadDetailPoster(res.movie);
            loadDetailBackdrop(getBestBackdropUrl(res.movie), getFallbackBackdropUrl(res.movie, getBestBackdropUrl(res.movie)));
            TPStorage.recordTaste(res.movie, 0.5);
            renderDetail();

            TPRecommend.fetchSimilar(res.movie, function (sim) {
                if (!state.detailOpen || !state.detailMovie || state.detailMovie.slug !== res.movie.slug) return;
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

        var prog = TPStorage.getProgress(m.slug);
        var playLbl = (prog && prog.timeMs > 10000) ?
            ('Tiếp tục' + (prog.epName ? (' ' + prog.epName) : '') + ' (' + fmtShortTime(prog.timeMs) + ')') :
            'Xem ngay';
        var isFav = TPStorage.isFavorite(m.slug);
        var actions = [
            { label: playLbl, ico: 'play', primary: true },
            { label: isFav ? 'Đã lưu danh sách' : 'Danh sách của tôi', ico: isFav ? 'check' : 'plus', primary: false },
            { label: 'Quay lại', ico: 'back', primary: false }
        ];
        var actHtml = '';
        for (var a = 0; a < actions.length; a++) {
            var aFoc = (state.detailZone === 'actions' && state.detailActionIdx === a);
            actHtml += '<div class="btn' + (actions[a].primary ? ' btn-primary' : '') + (aFoc ? ' focused' : '') + '">' +
                '<span class="btn-ico">' + ICONS[actions[a].ico] + '</span>' +
                '<span>' + esc(actions[a].label) + '</span>' +
            '</div>';
        }
        document.getElementById('detail-actions').innerHTML = actHtml;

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
                if (simM) openDetail(simM.slug, state.detailReturnArea, true, simM);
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

    // ==================== HOME SWR LOADER & BOOTSTRAP ====================
    function showAppShell() {
        document.getElementById('splash').className = 'hidden';
        document.getElementById('app').className = '';
        state.ready = true;
    }

    function applyHomeData(data, isInitialReveal) {
        if (!data) return;
        state.homeData = data;
        TPRecommend.buildRecommendations(data.pool || [], function (recs) {
            state.homeRows = buildHomeRows(data, recs);
            renderHomeRowsDOM();

            if (isInitialReveal || !state.heroMovie) {
                var heroFirst = (data.heroList && data.heroList.length > 0) ? data.heroList[0] :
                                (state.homeRows.length > 0 && state.homeRows[0].items.length > 0 ? state.homeRows[0].items[0] : null);
                var heroFirstTag = (data.top10Title ? (data.top10Title.toUpperCase() + '  #1') : 'TOP 10 THỊNH HÀNH  #1');
                if (heroFirst) renderHero(heroFirst, heroFirstTag);
            }

            if (isInitialReveal) {
                state.focusArea = 'home';
                state.homeZone = 'rows';
                state.homeRowIdx = 0;
                state.homeColIdx = 0;
                showAppShell();
                renderSidebar();
                updateHomeFocus();
            } else if (state.focusArea === 'home' && !state.detailOpen && !TPPlayer.isActive()) {
                updateHomeFocus();
            }
        });
    }

    function loadHomeFresh(revealOnDone, onDone) {
        var revealed = !revealOnDone;
        TPApi.fetchHomeData(function (data) {
            if (data) {
                TPStorage.saveHomeCache(data);
                applyHomeData(data, !revealed);
                revealed = true;
            } else if (!revealed && !state.ready) {
                showAppShell();
                renderSidebar();
                revealed = true;
            }
            if (onDone) onDone(data);
        }, function (freshData) {
            if (freshData) {
                TPStorage.saveHomeCache(freshData);
                applyHomeData(freshData, !revealed);
                revealed = true;
            }
        });
    }

    function findNavIndexById(id) {
        for (var i = 0; i < NAV_ITEMS.length; i++) {
            if (NAV_ITEMS[i].id === id) return i;
        }
        return 1;
    }

    function bootIntoLiveTV() {
        var liveNavIdx = findNavIndexById('livetv');
        state.activeNavIdx = liveNavIdx;
        state.sidebarFocusIdx = liveNavIdx;

        var views = ['home', 'browse', 'search', 'mylist', 'livetv'];
        for (var i = 0; i < views.length; i++) {
            var el = document.getElementById('view-' + views[i]);
            if (el) el.className = (views[i] === 'livetv') ? 'view active' : 'view';
        }

        state.focusArea = 'livetv';
        state.liveZone = 'grid';
        showAppShell();
        renderSidebar();

        ensureLiveTVLoaded(function () {
            if (state.liveFiltered.length > 0) {
                var targetIdx = 0;
                if (state.lastChannelId) {
                    for (var j = 0; j < state.liveFiltered.length; j++) {
                        if (state.liveFiltered[j].id === state.lastChannelId) {
                            targetIdx = j;
                            break;
                        }
                    }
                }
                state.liveGridIdx = targetIdx;
                updateLiveTVFocus();
                openLiveChannelAt(state.liveFiltered, targetIdx, function () {
                    applyLiveGroupFilter();
                    renderLiveTVGridDOM();
                    updateLiveTVFocus();
                });
            }
        });

        // Quietly warm Home data in background so switching back to Trang chủ is instant
        setTimeout(function () {
            var cached = TPStorage.getHomeCache();
            if (cached && cached.data) applyHomeData(cached.data, false);
            loadHomeFresh(false);
        }, 1500);
    }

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

        // Optional setting: boot directly into Live TV (default OFF -> Home)
        if (TPStorage.getSetting('startInLiveTV', false)) {
            bootIntoLiveTV();
            return;
        }

        // Preload Live TV catalog quietly in background so Truyền Hình opens instantly
        setTimeout(function () {
            TPIptv.fetchChannels(function (err, list) {
                if (!err && list && list.length > 0) {
                    state.liveAllChannels = list;
                    state.liveLoaded = true;
                }
            });
        }, 1200);

        // Stale-While-Revalidate Home Cache: render immediately if cached, then refresh in background
        var cachedHome = TPStorage.getHomeCache();
        if (cachedHome && cachedHome.data) {
            applyHomeData(cachedHome.data, true);
            setTimeout(function () {
                loadHomeFresh(false);
            }, 350);
        } else {
            loadHomeFresh(true);
        }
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
                settings: TPStorage.getSettings(),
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
                    openLiveChannelAt(state.liveFiltered, idx || 0, function () { renderLiveTV(); });
                }
            });
        },
        search: function (q) {
            state.searchQuery = q;
            runSearchNow(q);
        },
        setMyListTab: function (tabId) {
            for (var i = 0; i < MYLIST_TABS.length; i++) {
                if (MYLIST_TABS[i].id === tabId) {
                    state.myListTabIdx = i;
                    state.myListZone = 'grid';
                    state.myListGridIdx = 0;
                    renderMyList();
                    return true;
                }
            }
            return false;
        },
        handleKeyCode: handleKeyCode
    };

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', bootstrap);
    } else {
        bootstrap();
    }
})();
