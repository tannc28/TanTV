/* TanTV Smart On-Device Recommendation Engine — Pure ES5 */
var TPRecommend = (function () {
    'use strict';

    var CAT_NAMES = {
        'hanh-dong': 'Hành Động',
        'tinh-cam': 'Tình Cảm',
        'hai-huoc': 'Hài Hước',
        'co-trang': 'Cổ Trang',
        'tam-ly': 'Tâm Lý',
        'hinh-su': 'Hình Sự',
        'kinh-di': 'Kinh Dị',
        'vien-tuong': 'Viễn Tưởng',
        'khoa-hoc': 'Khoa Học',
        'phieu-luu': 'Phiêu Lưu',
        'bi-an': 'Bí Ẩn',
        'chinh-kich': 'Chính Kịch',
        'gia-dinh': 'Gia Đình',
        'vo-thuat': 'Võ Thuật',
        'chien-tranh': 'Chiến Tranh'
    };

    var COUNTRY_NAMES = {
        'han-quoc': 'Hàn Quốc',
        'trung-quoc': 'Trung Quốc',
        'au-my': 'Âu Mỹ',
        'nhat-ban': 'Nhật Bản',
        'viet-nam': 'Việt Nam',
        'thai-lan': 'Thái Lan',
        'hong-kong': 'Hồng Kông',
        'dai-loan': 'Đài Loan'
    };

    function topKeys(map, limit) {
        var pairs = [];
        for (var k in map) {
            if (map.hasOwnProperty(k) && map[k] > 0) {
                pairs.push({ key: k, val: map[k] });
            }
        }
        pairs.sort(function (a, b) { return b.val - a.val; });
        return pairs.slice(0, limit || 3);
    }

    function maxVal(map) {
        var m = 0;
        for (var k in map) {
            if (map.hasOwnProperty(k) && map[k] > m) m = map[k];
        }
        return m || 1;
    }

    function describeTaste() {
        var taste = TPStorage.getTaste();
        if (taste.totalSignals === 0) {
            return 'Xem hoặc lưu vài phim yêu thích để TanTV học gu xem của bạn';
        }
        var cats = topKeys(taste.categories, 2).map(function (x) { return CAT_NAMES[x.key] || x.key; });
        var ctrs = topKeys(taste.countries, 2).map(function (x) { return COUNTRY_NAMES[x.key] || x.key; });
        var langs = topKeys(taste.langs, 1).map(function (x) {
            if (x.key === 'thuyet-minh') return 'Thuyết Minh';
            if (x.key === 'long-tieng') return 'Lồng Tiếng';
            return 'Vietsub';
        });
        var parts = [];
        if (cats.length) parts.push('Thể loại: ' + cats.join(', '));
        if (ctrs.length) parts.push('Quốc gia: ' + ctrs.join(', '));
        if (langs.length) parts.push('Ưu tiên: ' + langs[0]);
        return 'Gu của bạn · ' + parts.join('  •  ');
    }

    // Score a candidate movie against user's learned taste + Bayesian TMDB quality
    function scoreCandidate(movie, taste, maxCat, maxCtr, maxLang, maxType) {
        var qualityNorm = Math.min(1, Math.max(0, (TPApi.bayesianScore(movie) - 5.0) / 3.5));

        if (!taste || taste.totalSignals === 0) {
            // Cold-start smart scoring: favor high TMDB score + dubbed/subtitled + recent year
            var flags = TPApi.parseLangFlags(movie.lang);
            var dubBonus = (flags.hasTM || flags.hasLT) ? 0.14 : 0;
            var yearBonus = (Number(movie.year) >= 2024) ? 0.12 : 0;
            var raw = Math.min(0.98, qualityNorm * 0.72 + dubBonus + yearBonus);
            return { score: raw, matchPct: Math.round(78 + raw * 20) };
        }

        // Category affinity
        var catSum = 0, catHits = 0;
        if (Array.isArray(movie.category)) {
            for (var i = 0; i < movie.category.length; i++) {
                var cs = movie.category[i] && movie.category[i].slug;
                if (cs && taste.categories[cs]) {
                    catSum += taste.categories[cs] / maxCat;
                    catHits++;
                }
            }
        }
        var catScore = catHits > 0 ? Math.min(1, catSum / Math.max(1, catHits * 0.8)) : 0;

        // Country affinity
        var ctrScore = 0;
        if (Array.isArray(movie.country)) {
            for (var j = 0; j < movie.country.length; j++) {
                var ctry = movie.country[j] && movie.country[j].slug;
                if (ctry && taste.countries[ctry]) {
                    ctrScore = Math.max(ctrScore, taste.countries[ctry] / maxCtr);
                }
            }
        }

        // Language preference (Thuyết Minh / Lồng Tiếng / Vietsub)
        var langScore = 0;
        var f = TPApi.parseLangFlags(movie.lang);
        if (f.hasTM && taste.langs['thuyet-minh']) langScore = Math.max(langScore, taste.langs['thuyet-minh'] / maxLang);
        if (f.hasLT && taste.langs['long-tieng']) langScore = Math.max(langScore, taste.langs['long-tieng'] / maxLang);
        if (f.hasVS && taste.langs['vietsub']) langScore = Math.max(langScore, taste.langs['vietsub'] / maxLang);

        // Format affinity
        var typeScore = (movie.type && taste.types[movie.type]) ? (taste.types[movie.type] / maxType) : 0;

        var tasteScore = catScore * 0.45 + ctrScore * 0.25 + langScore * 0.20 + typeScore * 0.10;
        var combined = tasteScore * 0.68 + qualityNorm * 0.32;
        var pct = Math.min(99, Math.max(72, Math.round(70 + combined * 29)));
        return { score: combined, matchPct: pct };
    }

    function buildRecommendations(pool, cb) {
        var taste = TPStorage.getTaste();
        var watched = {};
        var hist = TPStorage.getHistory();
        for (var i = 0; i < hist.length; i++) {
            if (hist[i].pct >= 85) watched[hist[i].slug] = true;
        }

        function finalize(allItems) {
            var seen = {};
            var maxCat = maxVal(taste.categories);
            var maxCtr = maxVal(taste.countries);
            var maxLang = maxVal(taste.langs);
            var maxType = maxVal(taste.types);
            var scored = [];

            for (var j = 0; j < allItems.length; j++) {
                var m = allItems[j];
                if (!m || !m.slug || seen[m.slug] || watched[m.slug]) continue;
                seen[m.slug] = true;
                var sc = scoreCandidate(m, taste, maxCat, maxCtr, maxLang, maxType);
                var copy = {};
                for (var k in m) if (m.hasOwnProperty(k)) copy[k] = m[k];
                copy.matchPct = sc.matchPct;
                copy._recScore = sc.score;
                scored.push(copy);
            }

            scored.sort(function (a, b) { return b._recScore - a._recScore; });
            cb(scored.slice(0, 18));
        }

        // If user has learned taste, also pull extra fresh candidates from their top genre & country!
        var topCat = topKeys(taste.categories, 1)[0];
        var topCtr = topKeys(taste.countries, 1)[0];
        if (taste.totalSignals >= 1 && (topCat || topCtr)) {
            var extra = [];
            var pending = (topCat ? 1 : 0) + (topCtr ? 1 : 0);
            function step(items) {
                if (items && items.length) extra = extra.concat(items);
                pending--;
                if (pending <= 0) finalize(extra.concat(pool || []));
            }
            if (topCat) {
                TPApi.fetchList('/v1/api/the-loai/' + encodeURIComponent(topCat.key), { page: 1, limit: 16 }, function (e, items) { step(items); });
            }
            if (topCtr) {
                TPApi.fetchList('/v1/api/quoc-gia/' + encodeURIComponent(topCtr.key), { page: 1, limit: 16 }, function (e, items) { step(items); });
            }
        } else {
            finalize(pool || []);
        }
    }

    // "Phim tương tự" for Movie Detail screen
    function fetchSimilar(movie, cb) {
        if (!movie) return cb([]);
        var catSlug = (movie.category && movie.category[0] && movie.category[0].slug) ? movie.category[0].slug : '';
        var ctrSlug = (movie.country && movie.country[0] && movie.country[0].slug) ? movie.country[0].slug : '';
        var endpoint = catSlug ? ('/v1/api/the-loai/' + encodeURIComponent(catSlug)) :
                       (ctrSlug ? ('/v1/api/quoc-gia/' + encodeURIComponent(ctrSlug)) : '/danh-sach/phim-moi-cap-nhat-v3');
        var params = { page: 1, limit: 20 };
        if (catSlug && ctrSlug) params.country = ctrSlug;

        TPApi.fetchList(endpoint, params, function (err, items) {
            if (err || !items || !items.length) return cb([]);
            var filtered = items.filter(function (x) { return x.slug !== movie.slug; });
            filtered.sort(function (a, b) { return TPApi.bayesianScore(b) - TPApi.bayesianScore(a); });
            cb(filtered.slice(0, 10));
        });
    }

    return {
        describeTaste: describeTaste,
        buildRecommendations: buildRecommendations,
        fetchSimilar: fetchSimilar
    };
})();
