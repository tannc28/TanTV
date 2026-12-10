/* TanTV Unified Geometric SVG Icon Library (Netflix / Apple TV+ 10-Foot Craft) — Pure ES5 */
window.TPIcons = (function () {
    'use strict';

    var STROKE_ATTRS = 'fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"';
    var FILL_ATTRS = 'fill="currentColor" stroke="none"';

    var DEFS = {
        /* ==================== NAVIGATION & SIDEBAR ==================== */
        search: {
            mode: 'stroke',
            body: '<circle cx="10.75" cy="10.75" r="6.75"></circle><line x1="15.7" y1="15.7" x2="20.5" y2="20.5"></line>'
        },
        football: {
            mode: 'stroke',
            body: '<circle cx="12" cy="12" r="8.8"></circle><polygon points="12 8.2 15.4 10.6 14.1 14.6 9.9 14.6 8.6 10.6 12 8.2"></polygon><path d="M12 8.2V3.3"></path><path d="M15.4 10.6l4.5-1.6"></path><path d="M14.1 14.6l2.8 3.9"></path><path d="M9.9 14.6l-2.8 3.9"></path><path d="M8.6 10.6L4.1 9"></path>'
        },
        home: {
            mode: 'stroke',
            body: '<path d="M3.5 10.5L12 3.5l8.5 7"></path><path d="M5.5 9.2V19.5a1.5 1.5 0 0 0 1.5 1.5h3.5v-5.5a1.5 1.5 0 0 1 3 0V21H17a1.5 1.5 0 0 0 1.5-1.5V9.2"></path>'
        },
        film: {
            mode: 'stroke',
            body: '<rect x="3" y="4" width="18" height="16" rx="2.5"></rect><line x1="7.5" y1="4" x2="7.5" y2="20"></line><line x1="16.5" y1="4" x2="16.5" y2="20"></line><line x1="3" y1="9.3" x2="7.5" y2="9.3"></line><line x1="3" y1="14.7" x2="7.5" y2="14.7"></line><line x1="16.5" y1="9.3" x2="21" y2="9.3"></line><line x1="16.5" y1="14.7" x2="21" y2="14.7"></line>'
        },
        series: {
            mode: 'stroke',
            body: '<rect x="2.5" y="4.5" width="19" height="13" rx="2.5"></rect><line x1="8" y1="20.5" x2="16" y2="20.5"></line><line x1="12" y1="17.5" x2="12" y2="20.5"></line>'
        },
        tv: {
            mode: 'stroke',
            body: '<rect x="2.5" y="5.5" width="19" height="13" rx="2.5"></rect><polyline points="8.5 2.5 12 5.5 15.5 2.5"></polyline><line x1="8.5" y1="21.5" x2="15.5" y2="21.5"></line>'
        },
        mic: {
            mode: 'stroke',
            body: '<rect x="9" y="2.5" width="6" height="11" rx="3"></rect><path d="M5.5 10.5a6.5 6.5 0 0 0 13 0"></path><line x1="12" y1="17" x2="12" y2="21"></line><line x1="8.5" y1="21" x2="15.5" y2="21"></line>'
        },
        anime: {
            mode: 'stroke',
            body: '<path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2-2.2 6.3-2.2-6.3-6.3-2.2 6.3-2.2L12 2.5z"></path><path d="M19 3.5v3"></path><path d="M17.5 5h3"></path>'
        },
        sparkle: {
            mode: 'stroke',
            body: '<path d="M12 2.5l2.2 6.3 6.3 2.2-6.3 2.2-2.2 6.3-2.2-6.3-6.3-2.2 6.3-2.2L12 2.5z"></path><path d="M19 3.5v3"></path><path d="M17.5 5h3"></path>'
        },
        livetv: {
            mode: 'stroke',
            body: '<path d="M4.8 18.6a9.5 9.5 0 0 1 0-13.2"></path><path d="M7.9 15.6a5.2 5.2 0 0 1 0-7.2"></path><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"></circle><path d="M16.1 8.4a5.2 5.2 0 0 1 0 7.2"></path><path d="M19.2 5.4a9.5 9.5 0 0 1 0 13.2"></path>'
        },
        signal: {
            mode: 'stroke',
            body: '<path d="M4.8 18.6a9.5 9.5 0 0 1 0-13.2"></path><path d="M7.9 15.6a5.2 5.2 0 0 1 0-7.2"></path><circle cx="12" cy="12" r="2" fill="currentColor" stroke="none"></circle><path d="M16.1 8.4a5.2 5.2 0 0 1 0 7.2"></path><path d="M19.2 5.4a9.5 9.5 0 0 1 0 13.2"></path>'
        },
        mylist: {
            mode: 'stroke',
            body: '<path d="M12 20.5l-1.3-1.2C5.6 14.8 2.5 11.9 2.5 8.3A4.8 4.8 0 0 1 7.3 3.5c1.9 0 3.6 1 4.7 2.5 1.1-1.5 2.8-2.5 4.7-2.5a4.8 4.8 0 0 1 4.8 4.8c0 3.6-3.1 6.5-8.2 11L12 20.5z"></path>'
        },
        heart: {
            mode: 'stroke',
            body: '<path d="M12 20.5l-1.3-1.2C5.6 14.8 2.5 11.9 2.5 8.3A4.8 4.8 0 0 1 7.3 3.5c1.9 0 3.6 1 4.7 2.5 1.1-1.5 2.8-2.5 4.7-2.5a4.8 4.8 0 0 1 4.8 4.8c0 3.6-3.1 6.5-8.2 11L12 20.5z"></path>'
        },
        'heart-filled': {
            mode: 'fill',
            body: '<path d="M12 21.1l-1.4-1.3C5.3 15.1 2 12.1 2 8.2A5.2 5.2 0 0 1 7.2 3c2 0 3.8 1 4.8 2.6C13 4 14.8 3 16.8 3A5.2 5.2 0 0 1 22 8.2c0 3.9-3.3 6.9-8.6 11.6L12 21.1z"></path>'
        },
        bookmark: {
            mode: 'stroke',
            body: '<path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.8L6 21V4.5z"></path>'
        },
        'bookmark-filled': {
            mode: 'fill',
            body: '<path d="M6 4.5A1.5 1.5 0 0 1 7.5 3h9A1.5 1.5 0 0 1 18 4.5V21l-6-3.8L6 21V4.5z"></path>'
        },
        settings: {
            mode: 'stroke',
            body: '<circle cx="12" cy="12" r="3.2"></circle><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09a1.65 1.65 0 0 0-1-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09a1.65 1.65 0 0 0 1.51-1 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33h.08a1.65 1.65 0 0 0 .92-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82v.08a1.65 1.65 0 0 0 1.51.92H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"></path>'
        },
        'brand-t': {
            mode: 'fill',
            body: '<path d="M4.5 5.2C4.5 4.54 5.04 4 5.7 4h12.6c.66 0 1.2.54 1.2 1.2v2.4c0 .66-.54 1.2-1.2 1.2h-4.15v10c0 .66-.54 1.2-1.2 1.2h-1.9c-.66 0-1.2-.54-1.2-1.2v-10H5.7c-.66 0-1.2-.54-1.2-1.2V5.2z"></path>'
        },

        /* ==================== VIDEO PLAYER & CINEMA TRANSPORT ==================== */
        play: {
            mode: 'fill',
            body: '<path d="M7.2 4.86C6.45 4.42 5.5 4.96 5.5 5.83v12.34c0 .87.95 1.41 1.7.97l10.65-6.17c.75-.43.75-1.51 0-1.94L7.2 4.86z"></path>'
        },
        pause: {
            mode: 'fill',
            body: '<rect x="5.5" y="4.5" width="4.5" height="15" rx="1.4"></rect><rect x="14" y="4.5" width="4.5" height="15" rx="1.4"></rect>'
        },
        stop: {
            mode: 'fill',
            body: '<rect x="5.5" y="5.5" width="13" height="13" rx="2"></rect>'
        },
        rewind15: {
            mode: 'stroke',
            body: '<path d="M4.3 9.7A8.3 8.3 0 1 0 12 4.8"></path><polyline points="14.5 2.2 11.4 4.8 14.5 7.4"></polyline><path d="M9 11.6l1.2-1v5.6" stroke-width="1.75"></path><path d="M15.8 10.6h-2.5l-.2 2.3c.35-.25.8-.38 1.3-.38 1 0 1.7.7 1.7 1.78 0 1.15-.8 1.9-1.95 1.9-.7 0-1.28-.28-1.65-.75" stroke-width="1.75"></path>'
        },
        forward15: {
            mode: 'stroke',
            body: '<path d="M19.7 9.7A8.3 8.3 0 1 1 12 4.8"></path><polyline points="9.5 2.2 12.6 4.8 9.5 7.4"></polyline><path d="M9 11.6l1.2-1v5.6" stroke-width="1.75"></path><path d="M15.8 10.6h-2.5l-.2 2.3c.35-.25.8-.38 1.3-.38 1 0 1.7.7 1.7 1.78 0 1.15-.8 1.9-1.95 1.9-.7 0-1.28-.28-1.65-.75" stroke-width="1.75"></path>'
        },
        rewind: {
            mode: 'stroke',
            body: '<polygon points="11 18 3.5 12 11 6 11 18"></polygon><polygon points="20.5 18 13 12 20.5 6 20.5 18"></polygon>'
        },
        forward: {
            mode: 'stroke',
            body: '<polygon points="13 18 20.5 12 13 6 13 18"></polygon><polygon points="3.5 18 11 12 3.5 6 3.5 18"></polygon>'
        },
        prev: {
            mode: 'stroke',
            body: '<line x1="5.5" y1="5.5" x2="5.5" y2="18.5"></line><polygon points="18.5 6 9.5 12 18.5 18 18.5 6" fill="currentColor"></polygon>'
        },
        'ch-prev': {
            mode: 'stroke',
            body: '<line x1="5.5" y1="5.5" x2="5.5" y2="18.5"></line><polygon points="18.5 6 9.5 12 18.5 18 18.5 6" fill="currentColor"></polygon>'
        },
        next: {
            mode: 'stroke',
            body: '<polygon points="5.5 6 14.5 12 5.5 18 5.5 6" fill="currentColor"></polygon><line x1="18.5" y1="5.5" x2="18.5" y2="18.5"></line>'
        },
        'ch-next': {
            mode: 'stroke',
            body: '<polygon points="5.5 6 14.5 12 5.5 18 5.5 6" fill="currentColor"></polygon><line x1="18.5" y1="5.5" x2="18.5" y2="18.5"></line>'
        },
        subtitles: {
            mode: 'stroke',
            body: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"></rect><line x1="6.5" y1="12" x2="10.5" y2="12"></line><line x1="13.5" y1="12" x2="17.5" y2="12"></line><line x1="6.5" y1="15.5" x2="13.5" y2="15.5"></line><line x1="16" y1="15.5" x2="17.5" y2="15.5"></line>'
        },
        audio: {
            mode: 'stroke',
            body: '<path d="M4 12a8 8 0 0 1 16 0"></path><rect x="3" y="12.5" width="3.5" height="6.5" rx="1.5"></rect><rect x="17.5" y="12.5" width="3.5" height="6.5" rx="1.5"></rect>'
        },
        language: {
            mode: 'stroke',
            body: '<rect x="2.5" y="5" width="19" height="14" rx="2.5"></rect><line x1="6.5" y1="12" x2="10.5" y2="12"></line><line x1="13.5" y1="12" x2="17.5" y2="12"></line><line x1="6.5" y1="15.5" x2="13.5" y2="15.5"></line><line x1="16" y1="15.5" x2="17.5" y2="15.5"></line>'
        },
        episodes: {
            mode: 'stroke',
            body: '<rect x="3.5" y="8" width="17" height="12" rx="2"></rect><line x1="6" y1="4.5" x2="18" y2="4.5"></line><polygon points="10.2 11.3 15 14 10.2 16.7 10.2 11.3" fill="currentColor" stroke="none"></polygon>'
        },
        channels: {
            mode: 'stroke',
            body: '<line x1="8.5" y1="6.5" x2="20" y2="6.5"></line><line x1="8.5" y1="12" x2="20" y2="12"></line><line x1="8.5" y1="17.5" x2="20" y2="17.5"></line><circle cx="4.5" cy="6.5" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="4.5" cy="12" r="1.2" fill="currentColor" stroke="none"></circle><circle cx="4.5" cy="17.5" r="1.2" fill="currentColor" stroke="none"></circle>'
        },
        'aspect-full': {
            mode: 'stroke',
            body: '<polyline points="4 9 4 5 8 5"></polyline><polyline points="20 9 20 5 16 5"></polyline><polyline points="4 15 4 19 8 19"></polyline><polyline points="20 15 20 19 16 19"></polyline>'
        },
        'aspect-fit': {
            mode: 'stroke',
            body: '<rect x="3" y="5" width="18" height="14" rx="2"></rect><line x1="3" y1="8.2" x2="21" y2="8.2"></line><line x1="3" y1="15.8" x2="21" y2="15.8"></line>'
        },
        aspect: {
            mode: 'stroke',
            body: '<polyline points="4 9 4 5 8 5"></polyline><polyline points="20 9 20 5 16 5"></polyline><polyline points="4 15 4 19 8 19"></polyline><polyline points="20 15 20 19 16 19"></polyline>'
        },
        volume: {
            mode: 'stroke',
            body: '<polygon points="11 5.5 6.5 9 3 9 3 15 6.5 15 11 18.5 11 5.5"></polygon><path d="M15 9.2a4.2 4.2 0 0 1 0 5.6"></path><path d="M18 6.8a7.8 7.8 0 0 1 0 10.4"></path>'
        },
        mute: {
            mode: 'stroke',
            body: '<polygon points="11 5.5 6.5 9 3 9 3 15 6.5 15 11 18.5 11 5.5"></polygon><line x1="21" y1="9.5" x2="16" y2="14.5"></line><line x1="16" y1="9.5" x2="21" y2="14.5"></line>'
        },

        /* ==================== ACTIONS, CONTROLS & METADATA ==================== */
        info: {
            mode: 'stroke',
            body: '<circle cx="12" cy="12" r="9.2"></circle><line x1="12" y1="16" x2="12" y2="11.5"></line><circle cx="12" cy="8.2" r="1.1" fill="currentColor" stroke="none"></circle>'
        },
        plus: {
            mode: 'stroke',
            body: '<line x1="12" y1="5" x2="12" y2="19"></line><line x1="5" y1="12" x2="19" y2="12"></line>'
        },
        check: {
            mode: 'stroke',
            body: '<polyline points="20 6.5 9.5 17 4.5 12"></polyline>'
        },
        close: {
            mode: 'stroke',
            body: '<line x1="18" y1="6" x2="6" y2="18"></line><line x1="6" y1="6" x2="18" y2="18"></line>'
        },
        back: {
            mode: 'stroke',
            body: '<line x1="19" y1="12" x2="5" y2="12"></line><polyline points="11.5 18.5 5 12 11.5 5.5"></polyline>'
        },
        'chevron-left': {
            mode: 'stroke',
            body: '<polyline points="15 18 9 12 15 6"></polyline>'
        },
        'chevron-right': {
            mode: 'stroke',
            body: '<polyline points="9 18 15 12 9 6"></polyline>'
        },
        'chevron-up': {
            mode: 'stroke',
            body: '<polyline points="18 15 12 9 6 15"></polyline>'
        },
        'chevron-down': {
            mode: 'stroke',
            body: '<polyline points="6 9 12 15 18 9"></polyline>'
        },
        refresh: {
            mode: 'stroke',
            body: '<polyline points="21 4.5 21 10 15.5 10"></polyline><path d="M19.8 14.5a8.5 8.5 0 1 1-2.1-8.7L21 10"></path>'
        },
        reload: {
            mode: 'stroke',
            body: '<polyline points="21 4.5 21 10 15.5 10"></polyline><path d="M19.8 14.5a8.5 8.5 0 1 1-2.1-8.7L21 10"></path>'
        },
        trash: {
            mode: 'stroke',
            body: '<polyline points="3.5 6 5.5 6 20.5 6"></polyline><path d="M18.8 6l-.9 13a2 2 0 0 1-2 1.8H8.1a2 2 0 0 1-2-1.8L5.2 6"></path><path d="M9 6V4.2A1.2 1.2 0 0 1 10.2 3h3.6A1.2 1.2 0 0 1 15 4.2V6"></path><line x1="10" y1="10.8" x2="10" y2="16.2"></line><line x1="14" y1="10.8" x2="14" y2="16.2"></line>'
        },
        backspace: {
            mode: 'stroke',
            body: '<path d="M20.5 5.5H9.2a2 2 0 0 0-1.5.7L3 12l4.7 5.8a2 2 0 0 0 1.5.7h11.3a1.5 1.5 0 0 0 1.5-1.5V7a1.5 1.5 0 0 0-1.5-1.5z"></path><line x1="17" y1="9.5" x2="12" y2="14.5"></line><line x1="12" y1="9.5" x2="17" y2="14.5"></line>'
        },
        space: {
            mode: 'stroke',
            body: '<path d="M4 13v2.5A1.5 1.5 0 0 0 5.5 17h13a1.5 1.5 0 0 0 1.5-1.5V13"></path>'
        },
        star: {
            mode: 'stroke',
            body: '<polygon points="12 2.8 14.9 8.7 21.4 9.6 16.7 14.2 17.8 20.7 12 17.6 6.2 20.7 7.3 14.2 2.6 9.6 9.1 8.7 12 2.8"></polygon>'
        },
        'star-filled': {
            mode: 'fill',
            body: '<path d="M12 2.5l2.95 5.98 6.6.96-4.78 4.66 1.13 6.57L12 17.56l-5.9 3.11 1.13-6.57-4.78-4.66 6.6-.96L12 2.5z"></path>'
        },
        clock: {
            mode: 'stroke',
            body: '<circle cx="12" cy="12" r="9"></circle><polyline points="12 7 12 12 15.5 14"></polyline>'
        },
        history: {
            mode: 'stroke',
            body: '<polyline points="3.5 4.5 3.5 10 9 10"></polyline><path d="M4.2 14.5a8.5 8.5 0 1 0 2.1-8.7L3.5 10"></path><polyline points="12 7.5 12 12 15 13.8"></polyline>'
        },
        fire: {
            mode: 'stroke',
            body: '<path d="M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.4-.5-2-1-3-1.1-2.1-.2-4.6 2-6.5.5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 3z"></path>'
        },
        sliders: {
            mode: 'stroke',
            body: '<line x1="4" y1="7" x2="20" y2="7"></line><line x1="4" y1="17" x2="20" y2="17"></line><circle cx="9" cy="7" r="2.2" fill="currentColor"></circle><circle cx="15" cy="17" r="2.2" fill="currentColor"></circle>'
        },
        alert: {
            mode: 'stroke',
            body: '<circle cx="12" cy="12" r="9.2"></circle><line x1="12" y1="8" x2="12" y2="12.8"></line><circle cx="12" cy="16.2" r="1.1" fill="currentColor" stroke="none"></circle>'
        },
        dot: {
            mode: 'fill',
            body: '<circle cx="12" cy="12" r="5"></circle>'
        },
        power: {
            mode: 'stroke',
            body: '<path d="M16.8 6.6a7.5 7.5 0 1 1-9.6 0"></path><line x1="12" y1="3" x2="12" y2="11.5"></line>'
        }
    };

    function svg(name, size, extraClass) {
        var def = DEFS[name];
        if (!def) return '';
        var s = (size && size > 0) ? parseInt(size, 10) : 24;
        var cls = 'tp-ico tp-ico-' + name + (extraClass ? (' ' + extraClass) : '');
        var attrs = (def.mode === 'fill') ? FILL_ATTRS : STROKE_ATTRS;
        return '<svg class="' + cls + '" width="' + s + '" height="' + s + '" viewBox="0 0 24 24" ' + attrs + ' aria-hidden="true" focusable="false">' + def.body + '</svg>';
    }

    function has(name) {
        return !!DEFS[name];
    }

    function names() {
        var out = [];
        for (var k in DEFS) {
            if (DEFS.hasOwnProperty(k)) out.push(k);
        }
        return out;
    }

    return {
        svg: svg,
        has: has,
        names: names
    };
})();
