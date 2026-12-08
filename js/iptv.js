/* TanTV Vietnam Live TV (IPTV M3U) Parser & Channel Catalog — Pure ES5 */
var TPIptv = (function () {
    'use strict';

    var PLAYLIST_URL = 'https://iptv-org.github.io/iptv/countries/vn.m3u';
    var CACHE_TTL = 10 * 60 * 1000;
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

    var FEATURED_PATTERNS = [
        'vtv', 'htv', 'htvc', 'thvl', 'vinh long', 'antv', 'an ninh', 'qpvn', 'hanoi', 'vtc',
        'axn', 'box hits', 'box movie', 'cinema', 'hollywood', 'sctv',
        'k+', 'vtvcab', 'on sports', 'bong da', 'the thao', 'fashion', 'cartoon', 'animax', 'kid'
    ];

    function extractAttr(line, attrName) {
        var re = new RegExp(attrName + '="([^"]*)"', 'i');
        var m = re.exec(line);
        return m ? m[1] : '';
    }

    function makeInitials(name) {
        var clean = String(name || 'TV')
            .replace(/\b(HD|SD|FHD|4K|TV)\b/gi, ' ')
            .replace(/[^A-Za-z0-9\s]/g, ' ')
            .replace(/\s+/g, ' ')
            .trim();
        var low = String(name || '').toLowerCase();
        var vl = low.match(/vinh\s+long[^\d]*(\d+)/);
        if (vl) return 'THVL' + vl[1];
        var vtv = low.match(/vtv\s*(\d+)/);
        if (vtv) return 'VTV' + vtv[1];
        var htv = low.match(/htv\s*(\d+)/);
        if (htv) return 'HTV' + htv[1];
        var sctv = low.match(/sctv\s*(\d+)/);
        if (sctv) return 'SCTV' + sctv[1];
        if (!clean) return 'TV';
        var parts = clean.split(' ');
        if (parts.length === 1) return parts[0].slice(0, 5).toUpperCase();
        if (parts[0].length <= 4 && parts[1] && /^\d+$/.test(parts[1])) {
            return (parts[0] + parts[1]).slice(0, 5).toUpperCase();
        }
        var out = '';
        for (var i = 0; i < parts.length && out.length < 4; i++) {
            out += parts[i].charAt(0).toUpperCase();
        }
        return out || 'TV';
    }

    function computePriority(name, rawGroup, note, url) {
        var low = String(name || '').toLowerCase();
        var u = String(url || '').toLowerCase();
        var score = 0;
        if (low.indexOf('vtv1') !== -1 || low.indexOf('vtv2') !== -1 || low.indexOf('vtv3') !== -1) score += 125;
        else if (low.indexOf('vtv') !== -1) score += 110;
        else if (low.indexOf('htv7') !== -1 || low.indexOf('htv9') !== -1) score += 102;
        else if (low.indexOf('htv sports') !== -1 || low.indexOf('htvc movies') !== -1) score += 98;
        else if (low.indexOf('htv') !== -1) score += 92;
        else if (low.indexOf('vinh long') !== -1 || low.indexOf('thvl') !== -1) score += 90;
        else if (low.indexOf('an ninh') !== -1 || low.indexOf('antv') !== -1 || low.indexOf('qpvn') !== -1) score += 86;
        else if (low.indexOf('hanoi') !== -1 || low.indexOf('hà nội') !== -1) score += 84;
        else if (low.indexOf('sctv') !== -1 || low.indexOf('vtc') !== -1) score += 80;
        else if (low.indexOf('axn') !== -1 || low.indexOf('box') !== -1 || low.indexOf('cinema') !== -1 || low.indexOf('on sports') !== -1) score += 78;

        var g = String(rawGroup || '').toLowerCase();
        if (g.indexOf('movie') !== -1 || g.indexOf('entertainment') !== -1 || g.indexOf('sport') !== -1) score += 10;
        if (u.indexOf('.m3u8') !== -1) score += 20;
        else if (u.indexOf('/rtp/') !== -1) score -= 15;
        if (note && note.indexOf('Not 24/7') !== -1) score -= 40;
        if (note && note.indexOf('Geo-blocked') !== -1) score -= 35;
        return score;
    }

    function classifyGroup(name, rawGroup) {
        var low = String(name || '').toLowerCase();
        var g = String(rawGroup || '').toLowerCase();

        if (g.indexOf('sport') !== -1 || low.indexOf('sport') !== -1 || low.indexOf('the thao') !== -1 || low.indexOf('thể thao') !== -1 || low.indexOf('bóng đá') !== -1 || low.indexOf('golf') !== -1) {
            return { key: 'sports', label: 'Thể thao' };
        }
        if (g.indexOf('movie') !== -1 || g.indexOf('entertainment') !== -1 || g.indexOf('music') !== -1 || g.indexOf('kids') !== -1 || g.indexOf('animation') !== -1 || g.indexOf('comedy') !== -1 ||
            low.indexOf('phim') !== -1 || low.indexOf('cinema') !== -1 || low.indexOf('movie') !== -1 || low.indexOf('axn') !== -1 || low.indexOf('box') !== -1 || low.indexOf('htvc') !== -1 || low.indexOf('sctv') !== -1 || low.indexOf('music') !== -1 || low.indexOf('nhạc') !== -1) {
            return { key: 'movies', label: 'Phim & Giải trí' };
        }
        if (g.indexOf('news') !== -1 || g.indexOf('general') !== -1 || g.indexOf('documentary') !== -1 || g.indexOf('business') !== -1 || g.indexOf('legislative') !== -1 ||
            low.indexOf('vtv') !== -1 || low.indexOf('antv') !== -1 || low.indexOf('an ninh') !== -1 || low.indexOf('qpvn') !== -1 || low.indexOf('htv') !== -1 || low.indexOf('hanoi') !== -1 || low.indexOf('vtc') !== -1 || low.indexOf('vinh long') !== -1) {
            return { key: 'news', label: 'Tin tức & Tổng hợp' };
        }
        return { key: 'local', label: 'Địa phương' };
    }

    function isFeaturedChannel(name) {
        var low = String(name || '').toLowerCase();
        for (var i = 0; i < FEATURED_PATTERNS.length; i++) {
            if (low.indexOf(FEATURED_PATTERNS[i]) !== -1) return true;
        }
        return false;
    }

    function parseM3U(text) {
        var lines = String(text || '').split(/\r?\n/);
        var list = [];
        var seenUrl = {};
        var pending = null;

        for (var i = 0; i < lines.length; i++) {
            var line = lines[i].trim();
            if (!line) continue;
            if (line.indexOf('#EXTINF:') === 0) {
                var commaIdx = line.lastIndexOf(',');
                var rawTitle = commaIdx !== -1 ? line.slice(commaIdx + 1).trim() : 'Kênh TV';
                var noteMatch = rawTitle.match(/\[([^\]]+)\]/g);
                var note = noteMatch ? noteMatch.join(' ') : '';
                var cleanName = rawTitle.replace(/\s*\[[^\]]+\]\s*/g, ' ').replace(/\s*\(\d+p\)\s*/gi, ' ').replace(/\s+/g, ' ').trim();
                var tvgId = extractAttr(line, 'tvg-id');
                var logo = extractAttr(line, 'tvg-logo');
                var rawGroup = extractAttr(line, 'group-title');
                pending = {
                    tvgId: tvgId,
                    name: cleanName || rawTitle,
                    rawTitle: rawTitle,
                    note: note,
                    logo: logo,
                    rawGroup: rawGroup
                };
            } else if (line.charAt(0) !== '#' && pending) {
                var url = line;
                if ((url.indexOf('http://') === 0 || url.indexOf('https://') === 0) && url.indexOf('bsod999') === -1 && !seenUrl[url]) {
                    seenUrl[url] = true;
                    var grp = classifyGroup(pending.name, pending.rawGroup);
                    var prio = computePriority(pending.name, pending.rawGroup, pending.note, url);
                    list.push({
                        id: pending.tvgId ? (pending.tvgId + '|' + list.length) : ('vnch_' + list.length),
                        name: pending.name,
                        note: pending.note,
                        logo: pending.logo,
                        initials: makeInitials(pending.name),
                        groupKey: grp.key,
                        groupLabel: grp.label,
                        featured: isFeaturedChannel(pending.name) && prio >= 0,
                        priority: prio,
                        url: url
                    });
                }
                pending = null;
            }
        }

        list.sort(function (a, b) {
            if (b.priority !== a.priority) return b.priority - a.priority;
            return a.name.localeCompare(b.name);
        });

        for (var j = 0; j < list.length; j++) {
            list[j].num = j + 1;
        }
        return list;
    }

    function fetchChannels(cb, forceRefresh) {
        var now = Date.now();
        if (!forceRefresh && cachedChannels && cachedChannels.length > 0 && (now - cacheTs < CACHE_TTL)) {
            setTimeout(function () { cb(null, cachedChannels); }, 0);
            return;
        }
        var xhr = new XMLHttpRequest();
        xhr.open('GET', PLAYLIST_URL, true);
        xhr.timeout = 12000;
        xhr.onreadystatechange = function () {
            if (xhr.readyState !== 4) return;
            if (xhr.status >= 200 && xhr.status < 300 && xhr.responseText) {
                var channels = parseM3U(xhr.responseText);
                cachedChannels = channels;
                cacheTs = Date.now();
                cb(null, channels);
            } else {
                cb(new Error('HTTP ' + xhr.status), cachedChannels || []);
            }
        };
        xhr.onerror = function () { cb(new Error('Network error'), cachedChannels || []); };
        xhr.ontimeout = function () { cb(new Error('Timeout'), cachedChannels || []); };
        xhr.send();
    }

    function filterByGroup(channels, groupId) {
        if (!channels) return [];
        if (groupId === 'all') return channels;
        if (groupId === 'fav') {
            var favs = TPStorage.getFavChannels();
            var favMap = {};
            var i;
            for (i = 0; i < favs.length; i++) favMap[favs[i].id] = true;
            var outFav = [];
            for (i = 0; i < channels.length; i++) {
                if (favMap[channels[i].id]) outFav.push(channels[i]);
            }
            // Fallback to stored favs if playlist hasn't matched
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
        filterByGroup: filterByGroup
    };
})();
