/* Build info. CI (scripts/build.js) rewrites version/sha/builtAt/platform; these are the dev defaults. */
window.TANTV_BUILD = {
    version: '0.0.0',
    sha: 'dev',
    builtAt: '',
    platform: 'dev',
    // Where the web build, version.json (OTA) and config/sources.json are published
    otaBase: 'https://tannc28.github.io/TanTV/',
    // App files, in load order. version.json on the server carries the same lists for remote updates.
    css: ['css/app.css', 'css/player.css'],
    js: [
        'js/remote.js',
        'js/storage.js',
        'js/icons.js',
        'js/api.js',
        'js/iptv.js',
        'js/guide.js',
        'js/recommend.js',
        'js/player.js',
        'js/app.js'
    ]
};
