/* TanTV Vietnam Live TV (IPTV M3U) Parser & Channel Catalog -- Pure ES5 */
var TPIptv = (function () {
    'use strict';

    // Playlists, blocked URLs and backup streams can be overridden remotely (config/sources.json)
    var R = window.TPRemote || { get: function (k, d) { return d; } };
    var PLAYLIST_URLS = R.get('iptv.playlists', [
        'https://iptv-org.github.io/iptv/countries/vn.m3u',
        'https://iptv-org.github.io/iptv/languages/vie.m3u'
    ]);
    var STORAGE_CACHE_KEY = 'tantv.iptv_cache.v2';
    var CACHE_TTL = 10 * 60 * 1000;
    var STALE_TTL = 24 * 60 * 60 * 1000;
    var cachedChannels = null;
    var cacheTs = 0;

    var GROUPS = [
        { id: 'all', label: 'Tất cả' },
        { id: 'featured', label: 'Nổi bật' },
        { id: 'movies', label: 'Phim & Giải trí' },
        { id: 'sports', label: 'Thể thao' },
        { id: 'news', label: 'Tin tức & Tổng hợp' },
        { id: 'local', label: 'Địa phương' },
        { id: 'fav', label: '★ Kênh yêu thích' }
    ];

    /* Dead, prank, or non-AVPlay-compatible URL substrings to drop */
    var BLOCKED_URL_PATTERNS = [
        'bsod999',
        '.mpd',
        'cohauw9bgpvod.vcdn.cloud/httv1/index.m3u8',
        'live.canthotv.vn/cs3/tv/chunklist.m3u8',
        'laosvtv.stream/playlist.m3u8',
        'youtube.com/',
        'youtu.be/',
        'twitch.tv/',
        'facebook.com/'
    ].concat(R.get('iptv.blockedUrlPatterns', []));

    /* Verified HLS backup URLs by canonical channel id for key national channels */
    var VERIFIED_BACKUPS = R.get('iptv.backups', {
        'vtv2.vn': 'https://dethich.pw/vtv2/index.m3u8'
    });

    /* Minimal verified emergency fallback if both remote M3U endpoints and local cache are unreachable */
    var EMERGENCY_FALLBACK = [
        { tvgId: 'VTV1.vn@HD', name: 'VTV1 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv1/index.m3u8' },
        { tvgId: 'VTV2.vn@HD', name: 'VTV2 HD', rawGroup: 'General', url: 'http://125hvt.ddns.net:21585/vtv2/playlist.m3u8' },
        { tvgId: 'VTV3.vn@HD', name: 'VTV3 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv3/index.m3u8' },
        { tvgId: 'VTV4.vn@HD', name: 'VTV4 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv4/index.m3u8' },
        { tvgId: 'VTV5.vn@HD', name: 'VTV5 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv5/index.m3u8' },
        { tvgId: 'VTV5TayNamBo.vn@HD', name: 'VTV5 Tay Nam Bo HD', rawGroup: 'General', url: 'https://dethich.pw/vtv5tnb/index.m3u8' },
        { tvgId: 'VTV5TayNguyen.vn@HD', name: 'VTV5 Tay Nguyen HD', rawGroup: 'General', url: 'http://dethich.pw/vtv5tn/index.m3u8' },
        { tvgId: 'VTV6.vn@HD', name: 'VTV6', rawGroup: 'Sports', url: 'http://125hvt.ddns.net:21585/vtv6/playlist.m3u8' },
        { tvgId: 'VTV7.vn@HD', name: 'VTV7 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv7/index.m3u8' },
        { tvgId: 'VTV8.vn@HD', name: 'VTV8 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv8/index.m3u8' },
        { tvgId: 'VTV9.vn@HD', name: 'VTV9 HD', rawGroup: 'General', url: 'https://dethich.pw/vtv9/index.m3u8' },
        { tvgId: 'VTV10.vn@HD', name: 'VTV10', rawGroup: 'General', url: 'https://dethich.pw/vtv10/index.m3u8' },
        { tvgId: 'HTV7.vn@SD', name: 'HTV7', rawGroup: 'General', url: 'https://dethich.pw/htv7/index.m3u8' },
        { tvgId: 'HTV9.vn@SD', name: 'HTV9', rawGroup: 'General;News', url: 'https://freem3u.xyz/api/live/play.m3u8?vid=194' },
        { tvgId: 'HTVSports.vn@SD', name: 'HTV Sports', rawGroup: 'Sports', url: 'https://dethich.pw/htvthethao/index.m3u8' },
        { tvgId: 'VinhLongTV1.vn@SD', name: 'Vinh Long TV 1', rawGroup: 'General;News', url: 'https://dethich.pw/thvl1/index.m3u8' },
        { tvgId: 'VinhLongTV2.vn@SD', name: 'Vinh Long TV 2', rawGroup: 'Culture;Entertainment', url: 'https://1011154949.vnns.net/CDN-FPT02/THVL2-HD-1080p/playlist.m3u8' },
        { tvgId: 'AnNinhTV.vn@HD', name: 'An Ninh TV HD', rawGroup: 'News', url: 'https://freem3u.xyz/api/live/play.m3u8?vid=20' },
        { tvgId: 'HanoiTV1.vn@SD', name: 'HanoiTV1', rawGroup: 'General', url: 'https://liveh34.vtvprime.vn/hls/HANOI1TV/index.m3u8' },
        { tvgId: 'QPVN.vn@HD', name: 'QPVN HD', rawGroup: 'General', url: 'https://liveh12.vtvprime.vn/hls/QPTV/index.m3u8' }
    ];

    /* Known Vietnamese provincial stations -> clean Vietnamese display names */
    var LOCAL_NAME_MAP = [
        { re: /^an\s*giang\s*tv\s*(\d+)?$/i, fmt: 'An Giang TV' },
        { re: /^binh\s*thuan\s*tv\s*(\d+)?$/i, fmt: 'Bình Thuận TV' },
        { re: /^ca\s*mau\s*tv\s*(\d+)?$/i, fmt: 'Cà Mau TV' },
        { re: /^can\s*tho\s*tv\s*(\d+)?$/i, fmt: 'Cần Thơ TV' },
        { re: /^cao\s*bang\s*tv\s*(\d+)?$/i, fmt: 'Cao Bằng TV' },
        { re: /^da\s*nang\s*tv\s*(\d+)?$/i, fmt: 'Đà Nẵng TV' },
        { re: /^dien\s*bien\s*tv\s*(\d+)?$/i, fmt: 'Điện Biên TV' },
        { re: /^dong\s*nai\s*tv\s*(\d+)?$/i, fmt: 'Đồng Nai TV' },
        { re: /^dong\s*thap\s*tv\s*(\d+)?$/i, fmt: 'Đồng Tháp TV' },
        { re: /^gia\s*lai\s*tv\s*(\d+)?$/i, fmt: 'Gia Lai TV' },
        { re: /^ha\s*giang\s*tv\s*(\d+)?$/i, fmt: 'Hà Giang TV' },
        { re: /^ha\s*tinh\s*tv\s*(\d+)?$/i, fmt: 'Hà Tĩnh TV' },
        { re: /^hung\s*yen\s*tv\s*(\d+)?$/i, fmt: 'Hưng Yên TV' },
        { re: /^lang\s*son\s*tv\s*(\d+)?$/i, fmt: 'Lạng Sơn TV' },
        { re: /^nghe\s*an\s*tv\s*(\d+)?$/i, fmt: 'Nghệ An TV' },
        { re: /^quang\s*nam\s*tv\s*(\d+)?$/i, fmt: 'Quảng Nam TV' },
        { re: /^tay\s*ninh\s*tv\s*(\d+)?$/i, fmt: 'Tây Ninh TV' },
        { re: /^thai\s*nguyen\s*tv\s*(\d+)?$/i, fmt: 'Thái Nguyên TV' },
        { re: /^tien\s*giang\s*tv\s*(\d+)?$/i, fmt: 'Tiền Giang TV' },
        { re: /^bac\s*giang\s*tv\s*(\d+)?$/i, fmt: 'Bắc Giang TV' },
        { re: /^bac\s*ninh\s*tv\s*(\d+)?$/i, fmt: 'Bắc Ninh TV' },
        { re: /^binh\s*duong\s*tv\s*(\d+)?$/i, fmt: 'Bình Dương TV' },
        { re: /^binh\s*dinh\s*tv\s*(\d+)?$/i, fmt: 'Bình Định TV' },
        { re: /^dak\s*lak\s*tv\s*(\d+)?$/i, fmt: 'Đắk Lắk TV' },
        { re: /^hai\s*phong\s*tv\s*(\d+)?$/i, fmt: 'Hải Phòng TV' },
        { re: /^khanh\s*hoa\s*tv\s*(\d+)?$/i, fmt: 'Khánh Hòa TV' },
        { re: /^kien\s*giang\s*tv\s*(\d+)?$/i, fmt: 'Kiên Giang TV' },
        { re: /^lam\s*dong\s*tv\s*(\d+)?$/i, fmt: 'Lâm Đồng TV' },
        { re: /^long\s*an\s*tv\s*(\d+)?$/i, fmt: 'Long An TV' },
        { re: /^ninh\s*binh\s*tv\s*(\d+)?$/i, fmt: 'Ninh Bình TV' },
        { re: /^phu\s*tho\s*tv\s*(\d+)?$/i, fmt: 'Phú Thọ TV' },
        { re: /^quang\s*ninh\s*tv\s*(\d+)?$/i, fmt: 'Quảng Ninh TV' },
        { re: /^thanh\s*hoa\s*tv\s*(\d+)?$/i, fmt: 'Thanh Hóa TV' },
        { re: /^thua\s*thien\s*hue\s*tv\s*(\d+)?$/i, fmt: 'Huế TV' },
        { re: /^tra\s*vinh\s*tv\s*(\d+)?$/i, fmt: 'Trà Vinh TV' }
    ];

    function extractAttr(line, attrName) {
        var re = new RegExp(attrName + '="([^"]*)"', 'i');
        var m = re.exec(line);
        return m ? m[1] : '';
    }

    /* Strip Vietnamese diacritics to pure ASCII for reliable matching */
    function stripVi(str) {
        var s = String(str || '').toLowerCase();
        s = s.replace(/[áàảãạăắằẳẵặâấầẩẫậ]/g, 'a');
        s = s.replace(/[éèẻẽẹêếềểễệ]/g, 'e');
        s = s.replace(/[íìỉĩị]/g, 'i');
        s = s.replace(/[óòỏõọôốồổỗộơớờởỡợ]/g, 'o');
        s = s.replace(/[úùủũụưứừửữự]/g, 'u');
        s = s.replace(/[ýỳỷỹỵ]/g, 'y');
        s = s.replace(/đ/g, 'd');
        return s;
    }

    /* Vietnamese alphabetical sort key placing Đ right after D, before E (Chrome 47 / Tizen 3.0 safe) */
    function sortKeyVi(str) {
        var s = String(str || '').toLowerCase();
        s = s.replace(/[áàảãạăắằẳẵặâấầẩẫậ]/g, 'a');
        s = s.replace(/[éèẻẽẹêếềểễệ]/g, 'e');
        s = s.replace(/[íìỉĩị]/g, 'i');
        s = s.replace(/[óòỏõọôốồổỗộơớờởỡợ]/g, 'o');
        s = s.replace(/[úùủũụưứừửữự]/g, 'u');
        s = s.replace(/[ýỳỷỹỵ]/g, 'y');
        s = s.replace(/đ/g, 'd~');
        return s;
    }

    /* Pure ES5 natural numeric string comparison (VTV2 < VTV10, SCTV4 < SCTV11) */
    function naturalCompare(a, b) {
        var fa = sortKeyVi(a);
        var fb = sortKeyVi(b);
        var pa = fa.match(/\d+|\D+/g) || [fa];
        var pb = fb.match(/\d+|\D+/g) || [fb];
        var len = Math.min(pa.length, pb.length);
        for (var i = 0; i < len; i++) {
            var ca = pa[i];
            var cb = pb[i];
            if (ca === cb) continue;
            var na = /^\d+$/.test(ca);
            var nb = /^\d+$/.test(cb);
            if (na && nb) {
                var diff = parseInt(ca, 10) - parseInt(cb, 10);
                if (diff !== 0) return diff;
            }
            if (ca < cb) return -1;
            if (ca > cb) return 1;
        }
        if (pa.length !== pb.length) return pa.length - pb.length;
        return 0;
    }

    function isBlockedUrl(url) {
        var u = String(url || '').toLowerCase();
        if (u.indexOf('http://') !== 0 && u.indexOf('https://') !== 0) return true;
        for (var i = 0; i < BLOCKED_URL_PATTERNS.length; i++) {
            if (u.indexOf(BLOCKED_URL_PATTERNS[i]) !== -1) return true;
        }
        return false;
    }

    function isRtpUrl(url) {
        return String(url || '').toLowerCase().indexOf('/rtp/') !== -1;
    }

    function isHlsUrl(url) {
        var u = String(url || '').toLowerCase();
        return u.indexOf('.m3u8') !== -1 || u.indexOf('/tv360') !== -1 || u.indexOf('/hls/') !== -1;
    }

    /* Always render instant zero-network broadcast brand badges (avoids Wikimedia 429, Imgur 403, ibb/github timeouts) */
    function sanitizeLogo() {
        return '';
    }

    function parseResolution(rawTitle) {
        var m = /\((\d{3,4})[pi]\)/i.exec(String(rawTitle || ''));
        return m ? parseInt(m[1], 10) : 0;
    }

    function detectQuality(rawTitle, tvgId, resHeight) {
        var lowTitle = String(rawTitle || '').toLowerCase();
        var lowId = String(tvgId || '').toLowerCase();
        if (lowId.indexOf('@hd') !== -1 || /\b(hd|fhd|4k)\b/.test(lowTitle) || resHeight >= 720) {
            return 'HD';
        }
        if (lowId.indexOf('@sd') !== -1 || /\bsd\b/.test(lowTitle) || (resHeight > 0 && resHeight < 720)) {
            return 'SD';
        }
        return '';
    }

    function formatDisplayName(cleanName, tvgId) {
        var s = String(cleanName || 'Kênh TV').replace(/\s+/g, ' ').trim();
        var low = stripVi(s);

        /* VTV regional diacritics */
        if (/^vtv\s*5\b/.test(low)) {
            if (low.indexOf('tay nam bo') !== -1) return 'VTV5 Tây Nam Bộ HD';
            if (low.indexOf('tay nguyen') !== -1) return 'VTV5 Tây Nguyên HD';
        }

        /* HTVC clean Vietnamese names */
        if (low.indexOf('htvc') === 0) {
            if (low.indexOf('movie') !== -1 || low.indexOf('phim') !== -1) return 'HTVC Phim';
            if (low.indexOf('family') !== -1 || low.indexOf('gia dinh') !== -1) return 'HTVC Gia Đình';
            if (low.indexOf('pure vietnamese') !== -1 || low.indexOf('thuan viet') !== -1) return 'HTVC Thuần Việt';
            if (low.indexOf('women') !== -1 || low.indexOf('phu nu') !== -1) return 'HTVC Phụ Nữ';
            if (low.indexOf('plus') !== -1) return 'HTVC Plus';
            if (low.indexOf('travel') !== -1 || low.indexOf('du lich') !== -1) return 'HTVC Du Lịch';
        }

        /* HTV Sports */
        if (/^htv\s*(sports|the\s*thao)/i.test(low)) {
            return 'HTV Sports';
        }

        /* THVL (Vinh Long 1..5) */
        var vl = /^(?:vinh\s*long(?:\s*tv)?|thvl)\s*(\d+)/i.exec(low);
        if (vl) {
            return 'THVL' + vl[1] + ' (Vĩnh Long ' + vl[1] + ')';
        }

        /* ANTV */
        if (low.indexOf('an ninh') !== -1 || /^antv\b/.test(low)) {
            return 'ANTV (An Ninh TV)';
        }

        /* HanoiTV1 / HanoiTV2 */
        var hn = /^ha\s*noi\s*(?:tv)?\s*(\d+)/i.exec(low);
        if (hn) {
            return 'HanoiTV' + hn[1];
        }

        /* SCTV clean naming (strip redundant SD suffix) */
        var sc = /^sctv\s*(\d+)\b/i.exec(low);
        if (sc) {
            return 'SCTV' + sc[1];
        }

        /* ON / VTVCab clean Vietnamese names */
        if (low === 'on phim viet') return 'ON Phim Việt';
        if (low === 'on vie giai tri') return 'ON Vie Giải Trí';

        /* Local provincial TV stations with Vietnamese diacritics */
        for (var i = 0; i < LOCAL_NAME_MAP.length; i++) {
            var lm = LOCAL_NAME_MAP[i].re.exec(low);
            if (lm) {
                return lm[1] ? (LOCAL_NAME_MAP[i].fmt + ' ' + lm[1]) : LOCAL_NAME_MAP[i].fmt;
            }
        }

        return s;
    }

    function isLocalStationName(name, tvgId) {
        var low = stripVi(name);
        for (var i = 0; i < LOCAL_NAME_MAP.length; i++) {
            if (LOCAL_NAME_MAP[i].re.test(low)) return true;
        }
        var idLow = String(tvgId || '').toLowerCase();
        if (idLow.indexOf('.vn') !== -1 && /tv\d*\.vn/.test(idLow)) {
            if (low.indexOf('vtv') === -1 && low.indexOf('htv') === -1 &&
                low.indexOf('sctv') === -1 && low.indexOf('vtc') === -1 &&
                low.indexOf('thvl') === -1 && low.indexOf('vinh long') === -1 &&
                low.indexOf('antv') === -1 && low.indexOf('an ninh') === -1 &&
                low.indexOf('hanoi') === -1 && low.indexOf('qpvn') === -1 &&
                low.indexOf('on ') !== 0 && low.indexOf('hitv') === -1 &&
                low.indexOf('youtv') === -1 && low.indexOf('teatv') === -1 &&
                low.indexOf('tea tv') === -1 && low.indexOf('lao') === -1) {
                return true;
            }
        }
        return false;
    }

    function makeInitials(name) {
        var low = stripVi(name);

        var vtv = /^vtv\s*(\d+)/.exec(low);
        if (vtv) return 'VTV' + vtv[1];

        if (low.indexOf('htvc') === 0) {
            if (low.indexOf('plus') !== -1) return 'HTV+';
            return 'HTVC';
        }
        if (/^htv\s*sports/.test(low)) return 'HTVS';
        var htv = /^htv\s*(\d+)/.exec(low);
        if (htv) return 'HTV' + htv[1];

        var vl = /^(?:thvl|vinh\s*long[^\d]*)\s*(\d+)/.exec(low);
        if (vl) return 'THVL' + vl[1];

        if (low.indexOf('antv') === 0 || low.indexOf('an ninh') !== -1) return 'ANTV';

        var hn = /^hanoi\s*tv\s*(\d+)/.exec(low);
        if (hn) return 'HN' + hn[1];

        if (low.indexOf('qpvn') === 0) return 'QPVN';

        var vtc = /^vtc\s*(\d+)/.exec(low);
        if (vtc) return 'VTC' + vtc[1];

        var sc = /^sctv\s*(\d+)/.exec(low);
        if (sc) {
            var sn = parseInt(sc[1], 10);
            return sn < 10 ? ('SCTV' + sn) : ('SC' + sn);
        }

        if (low.indexOf('on sports+') === 0) return 'ONS+';
        if (low.indexOf('on sports') === 0) return 'ONSP';
        if (low.indexOf('on movies') === 0) return 'ONMV';
        if (low.indexOf('on cine') === 0) return 'ONCN';
        if (low.indexOf('on phim viet') === 0) return 'ONPV';
        if (low.indexOf('on golf') === 0) return 'ONGF';
        if (low.indexOf('on bibi') === 0) return 'BIBI';
        if (low.indexOf('on kids') === 0) return 'KIDS';
        if (low.indexOf('on music') === 0) return 'ONMS';
        if (low.indexOf('on info') === 0) return 'INFO';
        if (low.indexOf('on e channel') === 0) return 'ONE';
        if (low.indexOf('on life') === 0) return 'LIFE';
        if (low.indexOf('on o2tv') === 0) return 'O2TV';
        if (low.indexOf('on style') === 0) return 'STYL';
        if (low.indexOf('on trending') === 0) return 'TRND';
        if (low.indexOf('on vfamily') === 0) return 'VFAM';
        if (low.indexOf('on vie giai tri') === 0) return 'VIE';
        if (low.indexOf('on vie dramas') === 0) return 'DRAM';

        if (low.indexOf('hbo') === 0) return 'HBO';
        if (low.indexOf('axn') === 0) return 'AXN';
        if (low.indexOf('cinemax') === 0) return 'MAX';
        if (low.indexOf('cinemaworld') === 0) return 'CINE';
        if (low.indexOf('box hits') === 0) return 'BOX';
        if (low.indexOf('tvb') === 0) return 'TVB';
        if (low.indexOf('cartoon network') === 0) return 'CN';
        if (low.indexOf('cbeebies') === 0) return 'CBEE';
        if (low.indexOf('vietnam today') === 0) return 'VNTD';
        if (low.indexOf('asian food') === 0) return 'AFN';
        if (low.indexOf('outdoor') === 0) return 'OUTD';
        if (low.indexOf('da vinci') === 0) return 'DVNC';
        if (low.indexOf('hitv') === 0) return 'HiTV';
        if (low.indexOf('youtv') === 0) return 'YouTV';

        var clean = stripVi(name)
            .replace(/~/g, '')
            .replace(/\b(hd|sd|fhd|4k|tv|asia|vietnam)\b/g, ' ')
            .replace(/[^a-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        if (!clean) return 'TV';
        var parts = clean.split(' ');
        if (parts.length === 1) return parts[0].slice(0, 4).toUpperCase();
        var lastPart = parts[parts.length - 1];
        if (/^\d+$/.test(lastPart) && parts.length >= 2) {
            var ac = '';
            for (var p = 0; p < parts.length - 1 && ac.length < 3; p++) {
                ac += parts[p].charAt(0).toUpperCase();
            }
            return (ac + lastPart).slice(0, 4);
        }
        var out = '';
        for (var i = 0; i < parts.length && out.length < 4; i++) {
            out += parts[i].charAt(0).toUpperCase();
        }
        return out || 'TV';
    }

    function computeBrandStyle(name, groupKey) {
        var low = stripVi(name);
        var c1 = '#334155';
        var c2 = '#1e293b';
        var grp = 'local';

        var vtv = /^vtv\s*(\d+)/.exec(low);
        if (vtv) {
            var vn = parseInt(vtv[1], 10);
            grp = 'vtv';
            if (vn === 1) { c1 = '#e50914'; c2 = '#7f0018'; }
            else if (vn === 2) { c1 = '#16a34a'; c2 = '#14532d'; }
            else if (vn === 3) { c1 = '#2563eb'; c2 = '#1e3a8a'; }
            else if (vn === 4) { c1 = '#0284c7'; c2 = '#0c4a6e'; }
            else if (vn === 5) { c1 = '#0d9488'; c2 = '#134e4a'; }
            else if (vn === 6) { c1 = '#059669'; c2 = '#064e3b'; }
            else if (vn === 7) { c1 = '#ca8a04'; c2 = '#713f12'; }
            else if (vn === 8) { c1 = '#ea580c'; c2 = '#7c2d12'; }
            else if (vn === 9) { c1 = '#e11d48'; c2 = '#881337'; }
            else { c1 = '#dc2626'; c2 = '#7f1d1d'; }
        } else if (low.indexOf('htv sports') === 0) {
            grp = 'sports'; c1 = '#059669'; c2 = '#064e3b';
        } else if (low.indexOf('htvc phim') === 0) {
            grp = 'movies'; c1 = '#d97706'; c2 = '#78350f';
        } else if (low.indexOf('htvc') === 0) {
            grp = 'htv'; c1 = '#0284c7'; c2 = '#0c4a6e';
        } else if (/^htv\s*\d+/.test(low)) {
            grp = 'htv'; c1 = '#1d4ed8'; c2 = '#1e3a8a';
        } else if (/^thvl\d+/.test(low)) {
            grp = 'thvl'; c1 = '#15803d'; c2 = '#14532d';
        } else if (low.indexOf('antv') === 0) {
            grp = 'national'; c1 = '#b91c1c'; c2 = '#7f1d1d';
        } else if (low.indexOf('hanoitv') === 0) {
            grp = 'national'; c1 = '#c2410c'; c2 = '#7c2d12';
        } else if (low.indexOf('qpvn') === 0) {
            grp = 'national'; c1 = '#166534'; c2 = '#052e16';
        } else if (/^vtc\s*\d+/.test(low)) {
            grp = 'national'; c1 = '#0369a1'; c2 = '#0c4a6e';
        } else if (/^sctv\s*\d+/.test(low)) {
            grp = 'sctv'; c1 = '#1e40af'; c2 = '#172554';
        } else if (groupKey === 'sports') {
            grp = 'sports'; c1 = '#059669'; c2 = '#064e3b';
        } else if (low.indexOf('hbo') === 0 || low.indexOf('axn') === 0 || low.indexOf('cinemax') === 0 ||
                   low.indexOf('cinemaworld') === 0 || low.indexOf('box hits') === 0 ||
                   low.indexOf('on movies') === 0 || low.indexOf('on cine') === 0 || low.indexOf('on phim') === 0) {
            grp = 'movies'; c1 = '#d97706'; c2 = '#78350f';
        } else if (low.indexOf('cartoon') === 0 || low.indexOf('cbeebies') === 0 ||
                   low.indexOf('on kids') === 0 || low.indexOf('on bibi') === 0) {
            grp = 'kids'; c1 = '#db2777'; c2 = '#831843';
        } else if (low.indexOf('on ') === 0) {
            grp = 'on'; c1 = '#7c3aed'; c2 = '#4c1d95';
        } else if (groupKey === 'movies') {
            grp = 'movies'; c1 = '#b45309'; c2 = '#78350f';
        } else if (groupKey === 'news') {
            grp = 'national'; c1 = '#be123c'; c2 = '#881337';
        }

        return {
            brandColor: c1,
            brandColorEnd: c2,
            brandGradient: '-webkit-linear-gradient(135deg, ' + c1 + ' 0%, ' + c2 + ' 100%)',
            brandGroup: grp
        };
    }

    function classifyGroup(name, rawGroup, tvgId) {
        var low = stripVi(name);
        var g = String(rawGroup || '').toLowerCase();

        /* Local provincial TV stations belong in Địa phương */
        if (isLocalStationName(name, tvgId)) {
            return { key: 'local', label: 'Địa phương' };
        }

        /* Non-VN shop / overseas channels should not clutter Địa phương */
        if (g.indexOf('shop') !== -1 || low.indexOf('lao') === 0 ||
            low.indexOf('uniquely thai') === 0 || low.indexOf('tea tv') === 0) {
            return { key: 'movies', label: 'Quốc tế' };
        }

        /* Explicit THVL / HTVC entertainment channels before generic group-title keyword check */
        if (/^thvl\s*(3|4)\b/.test(low) || low.indexOf('htvc') === 0) {
            if (low === 'htvc thuan viet') {
                return { key: 'news', label: 'Tin tức & Tổng hợp' };
            }
            return { key: 'movies', label: 'Phim & Giải trí' };
        }

        /* Sports */
        if (low === 'vtv6' || low.indexOf('htv sports') === 0 ||
            low.indexOf('on sports') === 0 || low.indexOf('on golf') === 0 ||
            low.indexOf('outdoor') === 0 || low.indexOf('sport') !== -1 ||
            low.indexOf('the thao') !== -1 || low.indexOf('bong da') !== -1 ||
            low.indexOf('golf') !== -1 || g.indexOf('sport') !== -1) {
            return { key: 'sports', label: 'Thể thao' };
        }

        /* National & Flagship News/General channels */
        if (/^vtv\s*\d+/.test(low) ||
            /^htv\s*(1|4|5|7|9)\b/.test(low) ||
            low === 'htvc thuan viet' ||
            /^thvl\s*(1|2|5)\b/.test(low) ||
            low.indexOf('antv') === 0 ||
            low.indexOf('hanoitv') === 0 ||
            low.indexOf('qpvn') === 0 ||
            /^vtc\s*\d+/.test(low) ||
            low.indexOf('vietnam today') === 0 ||
            low.indexOf('on info') === 0) {
            return { key: 'news', label: 'Tin tức & Tổng hợp' };
        }

        /* Movies, Cable & Entertainment */
        if (/^htv\s*(2|3)\b/.test(low) ||
            low.indexOf('htvc') === 0 ||
            /^thvl\s*(3|4)\b/.test(low) ||
            /^sctv\s*\d+/.test(low) ||
            low.indexOf('on ') === 0 ||
            low.indexOf('axn') === 0 || low.indexOf('hbo') === 0 ||
            low.indexOf('cinema') !== -1 || low.indexOf('box hits') === 0 ||
            low.indexOf('tvb') === 0 || low.indexOf('hitv') === 0 ||
            low.indexOf('youtv') === 0 || low.indexOf('cartoon') === 0 ||
            low.indexOf('cbeebies') === 0 || low.indexOf('music') !== -1 ||
            low.indexOf('asian food') === 0 || low.indexOf('da vinci') === 0 ||
            g.indexOf('movie') !== -1 || g.indexOf('entertainment') !== -1 ||
            g.indexOf('series') !== -1 || g.indexOf('kids') !== -1 ||
            g.indexOf('animation') !== -1 || g.indexOf('music') !== -1 ||
            g.indexOf('lifestyle') !== -1 || g.indexOf('family') !== -1) {
            return { key: 'movies', label: 'Phim & Giải trí' };
        }

        if (g.indexOf('news') !== -1 || g.indexOf('general') !== -1 || g.indexOf('documentary') !== -1) {
            return { key: 'news', label: 'Tin tức & Tổng hợp' };
        }
        return { key: 'local', label: 'Địa phương' };
    }

    /* Deterministic Vietnamese TV tier & sub-order ranking (smaller tier/subOrder = earlier) */
    function computeRank(name, rawGroup, note, url, tvgId) {
        var low = stripVi(name);
        var rtp = isRtpUrl(url);
        var hls = isHlsUrl(url);
        var g = String(rawGroup || '').toLowerCase();
        var hasPenaltyNote = !!(note && (note.indexOf('Not 24/7') !== -1 || note.indexOf('Geo-blocked') !== -1));

        /* Tier 10: VTV1 -> VTV2 -> VTV3 -> VTV4 -> VTV5 -> VTV5 TNB -> VTV5 TN -> VTV6 -> VTV7 -> VTV8 -> VTV9 -> VTV10 */
        var vtv = /^vtv\s*(\d+)(.*)$/.exec(low);
        if (vtv) {
            var vn = parseInt(vtv[1], 10);
            var rest = (vtv[2] || '').trim();
            var suffixRank = 0;
            if (rest.indexOf('tay nam bo') !== -1) suffixRank = 10;
            else if (rest.indexOf('tay nguyen') !== -1) suffixRank = 20;
            else if (rest && rest !== 'hd' && rest !== 'sd') suffixRank = 50;
            return { tier: rtp ? 70 : 10, subOrder: vn * 100 + suffixRank, featured: !rtp };
        }
        if (/^vtv\b/.test(low)) {
            return { tier: rtp ? 70 : 10, subOrder: 9900, featured: !rtp };
        }

        /* Tier 20: HTV1..HTV9 -> HTV Sports -> HTVC Phim -> HTVC Gia Đình -> HTVC Thuần Việt -> HTVC Phụ Nữ -> HTVC Plus -> HTVC Du Lịch */
        var htv = /^htv\s*(\d+)\b/.exec(low);
        if (htv) {
            return { tier: rtp ? 70 : 20, subOrder: parseInt(htv[1], 10) * 100, featured: !rtp };
        }
        if (low.indexOf('htv sports') === 0) {
            return { tier: rtp ? 70 : 20, subOrder: 1000, featured: !rtp };
        }
        if (low.indexOf('htvc') === 0) {
            var hc = 1900;
            if (low.indexOf('phim') !== -1 || low.indexOf('movie') !== -1) hc = 1100;
            else if (low.indexOf('gia dinh') !== -1 || low.indexOf('family') !== -1) hc = 1200;
            else if (low.indexOf('thuan viet') !== -1) hc = 1300;
            else if (low.indexOf('phu nu') !== -1 || low.indexOf('women') !== -1) hc = 1400;
            else if (low.indexOf('plus') !== -1) hc = 1500;
            else if (low.indexOf('du lich') !== -1 || low.indexOf('travel') !== -1) hc = 1600;
            return { tier: rtp ? 70 : 20, subOrder: hc, featured: !rtp };
        }

        /* Tier 30: THVL1..THVL5 */
        var thvl = /^thvl\s*(\d+)\b/.exec(low);
        if (thvl) {
            return { tier: rtp ? 70 : 30, subOrder: parseInt(thvl[1], 10) * 100, featured: !rtp };
        }

        /* Tier 40: ANTV, HanoiTV1/2, QPVN, VTC (numeric), Vietnam Today */
        if (low.indexOf('antv') === 0) {
            return { tier: rtp ? 70 : 40, subOrder: 100, featured: !rtp };
        }
        var hn = /^hanoitv\s*(\d+)/.exec(low);
        if (hn) {
            return { tier: rtp ? 70 : 40, subOrder: 200 + parseInt(hn[1], 10), featured: !rtp };
        }
        if (low.indexOf('qpvn') === 0) {
            return { tier: rtp ? 70 : 40, subOrder: 300, featured: !rtp };
        }
        var vtc = /^vtc\s*(\d+)/.exec(low);
        if (vtc) {
            return { tier: rtp ? 70 : 40, subOrder: 400 + parseInt(vtc[1], 10), featured: !rtp };
        }

        /* Tier 45: SCTV2..SCTV20 (exact numeric order) */
        var sc = /^sctv\s*(\d+)/.exec(low);
        if (sc) {
            return { tier: rtp ? 70 : 45, subOrder: parseInt(sc[1], 10) * 10, featured: !rtp };
        }

        /* Tier 50 (if working HLS) or Tier 75 (if raw /rtp/): International Movies & Sports + VTVCab ON */
        var intlOrder = -1;
        if (low.indexOf('hbo') === 0) intlOrder = 10;
        else if (low.indexOf('axn') === 0) intlOrder = 20;
        else if (low.indexOf('cinemax') === 0) intlOrder = 30;
        else if (low.indexOf('cinemaworld') === 0) intlOrder = 40;
        else if (low.indexOf('box hits') === 0) intlOrder = 50;
        else if (low.indexOf('on sports hd') === 0 || low === 'on sports') intlOrder = 60;
        else if (low.indexOf('on sports+') === 0) intlOrder = 65;
        else if (low.indexOf('on movies') === 0) intlOrder = 100;
        else if (low.indexOf('on cine') === 0) intlOrder = 110;
        else if (low.indexOf('on phim viet') === 0) intlOrder = 120;
        else if (low.indexOf('on vie giai tri') === 0) intlOrder = 130;
        else if (low.indexOf('on vie dramas') === 0) intlOrder = 140;
        else if (low.indexOf('on golf') === 0) intlOrder = 150;
        else if (low.indexOf('tvb') === 0) intlOrder = 160;
        else if (low.indexOf('on e channel') === 0) intlOrder = 170;
        else if (low.indexOf('on music') === 0) intlOrder = 180;
        else if (low.indexOf('on info') === 0) intlOrder = 190;
        else if (low.indexOf('on kids') === 0) intlOrder = 200;
        else if (low.indexOf('on bibi') === 0) intlOrder = 210;
        else if (low.indexOf('on ') === 0) intlOrder = 250;
        else if (low.indexOf('vietnam today') === 0) intlOrder = 255;
        else if (low.indexOf('outdoor') === 0) intlOrder = 260;
        else if (low.indexOf('asian food') === 0) intlOrder = 270;
        else if (low.indexOf('da vinci') === 0) intlOrder = 280;
        else if (low.indexOf('youtv') === 0) intlOrder = 290;
        else if (low.indexOf('hitv') === 0) intlOrder = 295;
        else if (low.indexOf('cartoon network') === 0) intlOrder = 310;
        else if (low.indexOf('cbeebies') === 0) intlOrder = 320;
        else if (low.indexOf('music box') === 0) intlOrder = 330;

        if (intlOrder !== -1) {
            if (rtp) {
                /* Deprioritize raw /rtp/ streams below all working .m3u8 HLS streams */
                return { tier: 75, subOrder: intlOrder, featured: false };
            }
            return { tier: hls ? 50 : 72, subOrder: intlOrder, featured: hls && intlOrder <= 210 };
        }

        /* Tier 90: Non-VN shopping / overseas / religious channels */
        if (g.indexOf('shop') !== -1 || g.indexOf('religious') !== -1 ||
            low.indexOf('lao') === 0 || low.indexOf('uniquely thai') === 0 ||
            low.indexOf('tea tv') === 0 || low.indexOf('vbs tv') === 0 ||
            low.indexOf('hmong') === 0 || low.indexOf('brian tv') === 0 ||
            low.indexOf('geb ') === 0 || low.indexOf('abhp') === 0 ||
            low.indexOf('istv') === 0 || low.indexOf('oh muang') === 0 ||
            low.indexOf('dao lane') === 0) {
            return { tier: 90, subOrder: 100, featured: false };
        }

        /* Tier 60: Vietnamese local provincial stations (working 24/7 HLS first, then Not 24/7 or Geo-blocked) */
        if (isLocalStationName(name, tvgId)) {
            if (rtp) return { tier: 80, subOrder: 100, featured: false };
            return { tier: hasPenaltyNote ? 65 : 60, subOrder: 0, featured: false };
        }

        /* Fallback for any other unknown channel */
        return { tier: rtp ? 82 : (hasPenaltyNote ? 85 : 68), subOrder: 0, featured: false };
    }

    /* Stream quality score used ONLY to pick the best winner when deduplicating identical channels */
    function streamQualityScore(entry) {
        var s = 0;
        if (entry.streamType === 'hls') s += 1000;
        else if (entry.streamType === 'rtp') s -= 500;
        if (entry.quality === 'HD') s += 200;
        else if (entry.quality === 'SD') s -= 50;
        if (entry.resHeight) s += Math.min(180, Math.floor(entry.resHeight / 10));
        if (entry.url.indexOf('https://') === 0) s += 25;
        if (entry.note && entry.note.indexOf('Not 24/7') !== -1) s -= 200;
        if (entry.note && entry.note.indexOf('Geo-blocked') !== -1) s -= 150;
        return s;
    }

    function canonicalChannelKey(displayName, tvgId) {
        if (tvgId) {
            var base = String(tvgId).split('@')[0].trim().toLowerCase();
            if (base) return 'id:' + base;
        }
        var norm = stripVi(displayName)
            .replace(/~/g, '')
            .replace(/\b(hd|sd|fhd|4k)\b/g, '')
            .replace(/[^a-z0-9]/g, '');
        return 'nm:' + norm;
    }

    function buildChannelRecord(item) {
        var cleanName = String(item.rawTitle || item.name || 'Kênh TV')
            .replace(/\s*\[[^\]]+\]\s*/g, ' ')
            .replace(/\s*\(\d+[pi]\)\s*/gi, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        var displayName = formatDisplayName(cleanName || item.name, item.tvgId);
        var resHeight = parseResolution(item.rawTitle || '');
        var quality = detectQuality(item.rawTitle || item.name, item.tvgId, resHeight);
        var rtp = isRtpUrl(item.url);
        var hls = isHlsUrl(item.url);
        var streamType = rtp ? 'rtp' : (hls ? 'hls' : 'other');
        var grp = classifyGroup(displayName, item.rawGroup, item.tvgId);
        var rank = computeRank(displayName, item.rawGroup, item.note, item.url, item.tvgId);
        var brand = computeBrandStyle(displayName, grp.key);
        var canonKey = canonicalChannelKey(displayName, item.tvgId);
        var stableId = item.tvgId ? String(item.tvgId).split('@')[0].trim() : canonKey;

        return {
            id: stableId,
            canonKey: canonKey,
            name: displayName,
            note: item.note || '',
            quality: quality,
            resHeight: resHeight,
            streamType: streamType,
            logo: sanitizeLogo(item.logo),
            initials: makeInitials(displayName),
            brandColor: brand.brandColor,
            brandColorEnd: brand.brandColorEnd,
            brandGradient: brand.brandGradient,
            brandGroup: brand.brandGroup,
            groupKey: grp.key,
            groupLabel: grp.label,
            featured: !!rank.featured,
            tier: rank.tier,
            subOrder: rank.subOrder,
            priority: 10000 - (rank.tier * 100) - Math.min(99, Math.floor(rank.subOrder / 100)),
            url: item.url,
            altUrls: [],
            // Standard m3u catch-up ("xem lại") attributes, when the playlist provides them
            catchup: item.catchup || '',
            catchupSource: item.catchupSource || '',
            catchupDays: item.catchupDays || 0
        };
    }

    function finalizeChannelList(rawItems) {
        var byKey = {};
        var orderedKeys = [];
        var seenUrl = {};
        var i;

        for (i = 0; i < rawItems.length; i++) {
            var raw = rawItems[i];
            if (!raw || !raw.url || isBlockedUrl(raw.url) || seenUrl[raw.url]) continue;
            seenUrl[raw.url] = true;

            var rec = buildChannelRecord(raw);
            var existing = byKey[rec.canonKey];
            if (!existing) {
                byKey[rec.canonKey] = rec;
                orderedKeys.push(rec.canonKey);
            } else {
                /* Deduplicate exact same channel: keep higher-quality HLS/HD stream, save runner-up as altUrl */
                var newScore = streamQualityScore(rec);
                var oldScore = streamQualityScore(existing);
                if (newScore > oldScore) {
                    rec.altUrls = existing.altUrls.slice(0);
                    if (existing.streamType === 'hls' && rec.altUrls.indexOf(existing.url) === -1) {
                        rec.altUrls.push(existing.url);
                    }
                    byKey[rec.canonKey] = rec;
                } else if (rec.streamType === 'hls' && existing.altUrls.indexOf(rec.url) === -1) {
                    existing.altUrls.push(rec.url);
                }
            }
        }

        var list = [];
        for (i = 0; i < orderedKeys.length; i++) {
            var ch = byKey[orderedKeys[i]];
            var backupKey = String(ch.id || '').toLowerCase();
            if (VERIFIED_BACKUPS[backupKey] && ch.url !== VERIFIED_BACKUPS[backupKey] && ch.altUrls.indexOf(VERIFIED_BACKUPS[backupKey]) === -1) {
                ch.altUrls.push(VERIFIED_BACKUPS[backupKey]);
            }
            delete ch.canonKey;
            delete ch.resHeight;
            list.push(ch);
        }

        list.sort(function (a, b) {
            if (a.tier !== b.tier) return a.tier - b.tier;
            if (a.subOrder !== b.subOrder) return a.subOrder - b.subOrder;
            return naturalCompare(a.name, b.name);
        });

        for (var j = 0; j < list.length; j++) {
            list[j].num = j + 1;
        }
        return list;
    }

    function parseM3U(text) {
        var lines = String(text || '').split(/\r?\n/);
        var rawItems = [];
        var pending = null;
        // Playlist-wide catch-up defaults on the #EXTM3U header line
        var header = lines.length && lines[0].indexOf('#EXTM3U') === 0 ? lines[0] : '';
        var globalCatchup = {
            catchup: header ? extractAttr(header, 'catchup') : '',
            source: header ? extractAttr(header, 'catchup-source') : '',
            days: header ? extractAttr(header, 'catchup-days') : ''
        };

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;
            if (line.indexOf('#EXTINF:') === 0) {
                var commaIdx = line.lastIndexOf(',');
                var rawTitle = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Kênh TV';
                var noteMatch = rawTitle.match(/\[([^\]]+)\]/g);
                var note = noteMatch ? noteMatch.join(' ') : '';
                pending = {
                    tvgId: extractAttr(line, 'tvg-id'),
                    rawTitle: rawTitle,
                    note: note,
                    logo: extractAttr(line, 'tvg-logo'),
                    rawGroup: extractAttr(line, 'group-title'),
                    catchup: extractAttr(line, 'catchup') || extractAttr(line, 'catchup-type') || globalCatchup.catchup,
                    catchupSource: extractAttr(line, 'catchup-source') || globalCatchup.source,
                    catchupDays: parseInt(extractAttr(line, 'catchup-days') || globalCatchup.days || '0', 10) || 0
                };
            } else if (line.charAt(0) !== '#' && pending) {
                pending.url = line;
                rawItems.push(pending);
                pending = null;
            }
        }

        return finalizeChannelList(rawItems);
    }

    function readStorageCache() {
        try {
            if (typeof localStorage === 'undefined') return null;
            var raw = localStorage.getItem(STORAGE_CACHE_KEY);
            if (!raw) return null;
            var obj = JSON.parse(raw);
            if (!obj || !Array.isArray(obj.channels) || !obj.channels.length) return null;
            return obj;
        } catch (e) {
            return null;
        }
    }

    function writeStorageCache(channels) {
        try {
            if (typeof localStorage === 'undefined' || !channels || !channels.length) return;
            localStorage.setItem(STORAGE_CACHE_KEY, JSON.stringify({
                ts: Date.now(),
                channels: channels
            }));
        } catch (e) {}
    }

    function fetchPlaylistFromIndex(idx, cb) {
        if (idx >= PLAYLIST_URLS.length) {
            cb(new Error('All playlists failed'), null);
            return;
        }
        var xhr = new XMLHttpRequest();
        xhr.open('GET', PLAYLIST_URLS[idx], true);
        xhr.timeout = 10000;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText && xhr.responseText.indexOf('#EXTINF:') !== -1) {
                var channels = parseM3U(xhr.responseText);
                if (channels.length > 0) {
                    cb(null, channels);
                    return;
                }
            }
            fetchPlaylistFromIndex(idx + 1, cb);
        };
        xhr.onerror = function () { fetchPlaylistFromIndex(idx + 1, cb); };
        xhr.ontimeout = function () { fetchPlaylistFromIndex(idx + 1, cb); };
        xhr.send();
    }

    /* ---------- Channel health: channels whose every URL keeps failing sink to the bottom ---------- */
    var HEALTH_KEY = 'tantv.ch_health.v1';
    var HEALTH_TTL = 24 * 60 * 60 * 1000;
    var DEAD_AFTER_FAILS = 2;

    function healthKey(ch) {
        return String((ch && (ch.id || ch.name)) || '');
    }

    function readHealth() {
        try {
            var h = JSON.parse(localStorage.getItem(HEALTH_KEY) || '{}');
            return (h && typeof h === 'object') ? h : {};
        } catch (e) {
            return {};
        }
    }

    function writeHealth(h) {
        try { localStorage.setItem(HEALTH_KEY, JSON.stringify(h)); } catch (e) {}
    }

    // Called by the player: ok=true when the channel played, false when all its URLs failed
    function reportChannelResult(ch, ok) {
        var key = healthKey(ch);
        if (!key) return;
        var h = readHealth();
        if (ok) {
            if (!h[key]) return;
            delete h[key];
        } else {
            var e = h[key] || { f: 0 };
            e.f++;
            e.t = Date.now();
            h[key] = e;
        }
        writeHealth(h);
    }

    function applyHealth(list) {
        if (!list || !list.length) return list;
        var h = readHealth();
        var now = Date.now();
        var good = [];
        var bad = [];
        for (var i = 0; i < list.length; i++) {
            var ch = list[i];
            var e = h[healthKey(ch)];
            ch.flaky = !!(e && e.f >= DEAD_AFTER_FAILS && now - e.t < HEALTH_TTL);
            (ch.flaky ? bad : good).push(ch);
        }
        if (!bad.length) return list;
        var out = good.concat(bad);
        for (var j = 0; j < out.length; j++) out[j].num = j + 1;
        return out;
    }

    function fetchChannels(cbRaw, forceRefresh) {
        var cb = function (err, list) { cbRaw(err, applyHealth(list)); };
        var now = Date.now();
        if (!forceRefresh && cachedChannels && cachedChannels.length > 0 && (now - cacheTs < CACHE_TTL)) {
            setTimeout(function () { cb(null, cachedChannels); }, 0);
            return;
        }

        var stored = !forceRefresh ? readStorageCache() : null;
        if (stored && (now - (stored.ts || 0) < CACHE_TTL)) {
            cachedChannels = stored.channels;
            cacheTs = stored.ts || now;
            setTimeout(function () { cb(null, cachedChannels); }, 0);
            return;
        }

        fetchPlaylistFromIndex(0, function (err, channels) {
            if (!err && channels && channels.length > 0) {
                cachedChannels = channels;
                cacheTs = Date.now();
                writeStorageCache(channels);
                cb(null, channels);
                return;
            }
            if (cachedChannels && cachedChannels.length > 0) {
                cb(null, cachedChannels);
                return;
            }
            if (stored && (now - (stored.ts || 0) < STALE_TTL)) {
                cachedChannels = stored.channels;
                cacheTs = stored.ts || now;
                cb(null, cachedChannels);
                return;
            }
            var fallback = finalizeChannelList(EMERGENCY_FALLBACK);
            cachedChannels = fallback;
            cacheTs = Date.now();
            cb(null, fallback);
        });
    }

    /* ---------- International sports channels (Bóng đá page) ----------
     * iptv-org's open "sports" category: free, publicly available streams only. Football-related
     * channels come first; geo-blocked entries are skipped. Cached for 12 hours. */
    var SPORTS_KEY = 'tantv.iptv_sports.v1';
    var SPORTS_TTL = 12 * 60 * 60 * 1000;
    var SPORTS_MAX = 120;
    var FOOTBALL_RE = /football|soccer|f[uú]tbol|futebol|calcio|fu(ss|ß)ball|voetbal|liga|premier|uefa|fifa|\bclub\b|\bfc\b|b[oó]ng [dđ][aá]|bein|arena sport|sport ?tv|sportklub|eleven/i;
    var sportsCache = null;
    var PROBE_CONCURRENCY = 6;
    var PROBE_TIMEOUT_MS = 6000;

    /* Background check of each stream (TV / Android only: browsers would hit CORS). Channels whose
     * playlist does not answer with an HLS manifest are dropped from the cached list. */
    function probeSportsChannels(list, done) {
        var B = window.TANTV_BUILD || {};
        if (B.platform !== 'tizen' && B.platform !== 'android') { done(list); return; }
        var alive = [];
        var next = 0;
        var running = 0;
        var finished = 0;
        function launch() {
            while (running < PROBE_CONCURRENCY && next < list.length) {
                probe(list[next++]);
            }
        }
        function probe(ch) {
            running++;
            var settled = false;
            function settle(ok) {
                if (settled) return;
                settled = true;
                running--;
                finished++;
                if (ok) alive.push(ch);
                if (finished === list.length) {
                    alive.sort(function (a, b) { return a.num - b.num; });
                    for (var k = 0; k < alive.length; k++) alive[k].num = k + 1;
                    done(alive);
                } else {
                    launch();
                }
            }
            try {
                var x = new XMLHttpRequest();
                x.open('GET', ch.url, true);
                x.timeout = PROBE_TIMEOUT_MS;
                x.onreadystatechange = function () {
                    if (x.readyState !== 4) return;
                    settle(x.status === 200 && String(x.responseText || '').indexOf('#EXTM3U') !== -1);
                };
                x.onerror = x.ontimeout = function () { settle(false); };
                x.send();
            } catch (e) {
                settle(false);
            }
        }
        if (!list.length) { done(list); return; }
        launch();
    }

    function fetchSportsChannels(cbRaw) {
        var cb = function (err, list) { cbRaw(err, applyHealth(list || [])); };
        var now = Date.now();
        if (sportsCache && now - sportsCache.ts < SPORTS_TTL) { setTimeout(function () { cb(null, sportsCache.channels); }, 0); return; }
        try {
            var stored = JSON.parse(localStorage.getItem(SPORTS_KEY) || 'null');
            if (stored && stored.channels && now - stored.ts < SPORTS_TTL) {
                sportsCache = stored;
                setTimeout(function () { cb(null, stored.channels); }, 0);
                return;
            }
        } catch (e) {}
        var url = R.get('iptv.sportsPlaylist', 'https://iptv-org.github.io/iptv/categories/sports.m3u');
        var xhr = new XMLHttpRequest();
        xhr.open('GET', url, true);
        xhr.timeout = 15000;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status !== 200) { cb(null, sportsCache ? sportsCache.channels : []); return; }
            var text = String(xhr.responseText || '').replace(/^#EXTINF.*\[Geo-blocked\].*\r?\n[^\n]*\n?/gm, '');
            var list = parseM3U(text);
            var foot = [];
            var other = [];
            for (var i = 0; i < list.length; i++) {
                var ch = list[i];
                ch.groupKey = 'sports-intl';
                ch.groupLabel = 'Thể thao quốc tế';
                ch.featured = false;
                (FOOTBALL_RE.test(ch.name) ? foot : other).push(ch);
            }
            var out = foot.concat(other).slice(0, SPORTS_MAX);
            for (var j = 0; j < out.length; j++) out[j].num = j + 1;
            sportsCache = { ts: Date.now(), channels: out };
            cb(null, out);
            // Keep only the streams that answer; the filtered list is used from the next visit
            probeSportsChannels(out, function (alive) {
                sportsCache = { ts: Date.now(), channels: alive.length ? alive : out, probed: alive.length > 0 };
                try { localStorage.setItem(SPORTS_KEY, JSON.stringify(sportsCache)); } catch (e2) {}
            });
        };
        xhr.onerror = xhr.ontimeout = function () { cb(null, sportsCache ? sportsCache.channels : []); };
        xhr.send();
    }

    function filterByGroup(channels, groupId) {
        if (!channels) return [];
        if (groupId === 'all') return channels;
        if (groupId === 'fav') {
            var favs = (typeof TPStorage !== 'undefined' && TPStorage.getFavChannels) ? TPStorage.getFavChannels() : [];
            var favMap = {};
            var favNameMap = {};
            var i;
            for (i = 0; i < favs.length; i++) {
                favMap[favs[i].id] = true;
                if (favs[i].id) favMap[String(favs[i].id).split('|')[0].split('@')[0]] = true;
                if (favs[i].name) favNameMap[stripVi(favs[i].name)] = true;
            }
            var outFav = [];
            for (i = 0; i < channels.length; i++) {
                if (favMap[channels[i].id] || favNameMap[stripVi(channels[i].name)]) {
                    outFav.push(channels[i]);
                }
            }
            return outFav.length > 0 ? outFav : favs;
        }
        var out = [];
        for (var j = 0; j < channels.length; j++) {
            if (groupId === 'featured') {
                if (channels[j].featured) out.push(channels[j]);
            } else if (channels[j].groupKey === groupId) {
                out.push(channels[j]);
            }
        }
        return out;
    }

    return {
        GROUPS: GROUPS,
        fetchChannels: fetchChannels,
        fetchSportsChannels: fetchSportsChannels,
        reportChannelResult: reportChannelResult,
        filterByGroup: filterByGroup,
        parseM3U: parseM3U
    };
})();
