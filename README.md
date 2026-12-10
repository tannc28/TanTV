# TanTV — Ứng dụng Phim Việt & Truyền Hình cho Samsung Smart TV (Tizen 3.0+)

**TanTV** là ứng dụng xem phim thuần Tiếng Việt và Truyền hình trực tuyến thiết kế riêng theo phong cách **Apple TV+ / Netflix** cho Samsung Smart TV (tương thích ngược từ **Tizen 3.0 / WebKit 538.1 / Chrome 47**, 1920×1080 Full HD, điều khiển hoàn toàn bằng D-pad remote TV).

---

## Nền tảng, CI/CD & tự cập nhật

| Nền tảng | Gói | Trình phát | Cách cài |
|---|---|---|---|
| Samsung Tizen 3.0+ | `TanTV-<ver>.wgt` | AVPlay (phần cứng) | bấm đúp **`TanTV Deploy.command`** (hoặc `python3 scripts/tantv_deploy.py`) |
| Android TV | `TanTV-<ver>.apk` | WebView + hls.js | cài APK (sideload) |
| Web | Cloudflare Worker | hls.js | https://tantv.tannc28-bot-personal.workers.dev/ |

- **CI** (`.github/workflows/ci.yml`): mỗi push chạy audit ES5, build cả 3 nền tảng. Push lên `main` thì
  deploy web lên Cloudflare (Worker `tantv`, `wrangler.toml`) và tạo GitHub Release (`v1.0.<run>`) kèm `.wgt` + `.apk`.
- **Tự cập nhật (OTA)**: `.wgt`/`.apk` mang sẵn một bản app (chạy được offline). `js/boot.js` đọc
  `version.json` trên Cloudflare; có bản mới thì tải HTML/CSS/JS mới từ đó, không cần cài lại.
  Bản tải về lỗi → tự quay về bản cài sẵn. Chỉ khi đổi phần native (config.xml, Java) mới cần cài lại gói.
- **Nguồn tự đổi**: `config/sources.json` (API phim, CDN ảnh, playlist IPTV, link chặn, link dự phòng,
  thông báo). Sửa + push là mọi máy nhận ở lần mở tiếp theo. Kênh lỗi liên tục tự xuống cuối danh sách.
- **TanTV Deploy** (`TanTV Deploy.command`, Mac): tự tìm TV trên mạng đang dùng, kiểm tra Developer Mode /
  Host PC IP (sai thì chỉ đúng số cần nhập trên TV và chờ), tải `.wgt` mới nhất từ GitHub Releases, cài đè
  (giữ lịch sử) rồi mở app. `--check` chỉ kiểm tra, `--file X.wgt` cài file có sẵn, `--tv <IP>` chỉ định TV.
- **Bóng đá**: lịch thi đấu / kết quả (ESPN, CI cập nhật 3 giờ/lần → `data/football.json`), kênh thể thao
  Việt Nam + kênh thể thao quốc tế miễn phí từ iptv-org (TV/Android tự dò và bỏ kênh chết).
- **Lịch phát sóng**: open-epg.com (CI → `data/epg.json`); thẻ kênh và player hiện "Đang phát / Tiếp theo".
  "Xem lại" dùng thuộc tính catch-up chuẩn m3u (`catchup`, `catchup-source`, `catchup-days`) của playlist.
- **Trang Phim**: hàng "Phim Netflix / Disney+ / HBO Max / Apple TV+ / Prime Video" (CI lấy danh mục công khai
  của từng nền tảng rồi tìm phim tương ứng trên KKPhim theo mã IMDb → `data/catalogs.json`), hàng theo quốc gia
  và thể loại, và thẻ "Xem tất cả" cuối mỗi hàng mở trang lọc (ngôn ngữ / quốc gia / thể loại).
- **Truyền hình trên web**: nhiều nguồn IPTV chặn trình duyệt (không có CORS, hoặc chỉ có `http://` trong khi
  web chạy `https://`). TV / Android không bị. Worker `tantv` có sẵn `/proxy`: bản web trên Cloudflare tự thử
  phát thẳng trước, không được thì đi qua proxy. (Có thể đặt proxy khác bằng `"web": { "streamProxy": ... }`
  trong `config/sources.json`.)
- **Web dùng chuột**: bấm = chọn + OK, bấm thanh tiến độ = tua, lăn chuột = mũi tên, chuột phải = BACK.
- **Build trên máy**: `npm run build:web`, `npm run build:tizen`, `npm run build:android`
  (Android cần thêm `gradle -p android assembleRelease`, JDK 17).
- **Khóa ký** (giữ cố định để cài đè được): Tizen `~/share/.tizen-cert/developer/tantv-author.json`
  (secret `TIZEN_AUTHOR_KEY`), Android `~/.tantv/android-release.p12` (secrets `ANDROID_KEYSTORE_B64`,
  `ANDROID_KEYSTORE_PASSWORD`). Mất khóa = phải gỡ app cũ (mất lịch sử) mới cài được bản mới.

## Kiến trúc mã nguồn

```text
TanTV/
├── config.xml          # Manifest Tizen TV (TanTV00001.TanTV, required_version=3.0)
├── index.html          # Khung giao diện 1920x1080 & <object id="av-player" type="application/avplayer">
├── icon.png            # Icon vuông 512×512
├── icon_16b9.png       # Banner 1280×720
├── package.json        # Lệnh audit, preview, build & ký .wgt
├── css/
│   ├── app.css         # CSS giao diện chính (Flexbox thuần, tương thích Chrome 47)
│   └── player.css      # CSS Player HUD & Drawer rạp phim (Vod + Live TV)
├── js/
│   ├── icons.js        # Thư viện 61 icon SVG hình học đồng bộ (window.TPIcons)
│   ├── storage.js      # Lưu lịch sử xem, phim/kênh yêu thích, hồ sơ gu xem, cài đặt
│   ├── api.js          # Client KKPhim (phimapi.com) + TMDB Trending + Photon CDN poster
│   ├── iptv.js         # Parser M3U Truyền hình VN, sắp xếp chuẩn VTV1..10 -> HTV -> THVL
│   ├── recommend.js    # Thuật toán gợi ý cá nhân hóa (% Phù hợp) & phim tương tự
│   ├── player.js       # Trình phát phần cứng Samsung AVPlay (VOD + Live TV) + HTML5 fallback
│   └── app.js          # Bộ điều khiển giao diện, lazy-load, prefetch & phím remote TV
└── scripts/
    ├── audit.js        # Kiểm tra cú pháp ES5, CSS Chrome 47 & cấm emoji thô (zero deps)
    ├── preview.js      # Server local 127.0.0.1:8787 để test giao diện trên Chrome máy tính
    ├── build_wgt.js    # Đóng gói & ký số đôi Author + Distributor -> dist/TanTV-signed.wgt
    └── tv_ctl.py       # Công cụ đẩy app lên TV, bật debug Chrome DevTools & test tự động (zero deps)
```

---

## Quy tắc bắt buộc khi sửa code (Samsung Tizen 3.0 / Chrome 47)

TV Samsung đời 2017 dùng WebKit tương đương **Chrome 47** nên mọi sửa đổi giao diện/logic **bắt buộc** tuân thủ:

1. **JavaScript (`js/*.js`): Thuần ES5**
   - Chỉ dùng `var`, `function`, `XMLHttpRequest`, `.indexOf(...) !== -1`.
   - **CẤM:** `const`, `let`, arrow function `=>`, template string `` `...` ``, `.includes()`, `Object.assign()`, `?.`, `??`, `async/await`, `fetch()`.
2. **CSS (`css/*.css`): Flexbox thuần**
   - **CẤM:** `display: grid`, `gap:`, `var(--...)`, `backdrop-filter`, `aspect-ratio`, `clamp()`. Dùng `display: -webkit-flex; display: flex` và `margin`.
3. **Hiển thị Video Phần cứng (`AVPlay`):**
   - Thẻ `<object id="av-player" type="application/avplayer">` nằm dưới HUD ở `z-index: 1`.
   - Khi phát video, `js/player.js` gắn class `playing-video` lên **cả `<html>` và `<body>`**: giữ nguyên rule trong suốt `html.playing-video, body.playing-video { background-color: transparent !important; }` và ẩn `#app`, `#detail-overlay`, `#exit-modal`, `#splash` nếu không lớp nền đen sẽ che mất hình phim.
4. **Icon:** Dùng `TPIcons.svg('ten-icon', size)` trong [js/icons.js](js/icons.js), không chèn emoji thô.

---

## Hướng dẫn Cài đặt, Test trên máy tính & Đẩy lên TV Samsung

**Không cần cài Tizen Studio.** Chỉ cần máy tính có:
- **Node.js** (>= 16) + **npm**
- **Python 3** (có sẵn trên macOS/Linux)
- **Google Chrome** (để test UI 1920×1080 hoặc nối DevTools vào TV)

### Bước 1: Cài đặt thư viện build & kiểm tra nhanh trên máy tính

```bash
git clone git@github.com:tannc28/TanTV.git
cd TanTV
npm install
```

Sau mỗi lần sửa code, **luôn test trên máy tính trước** rồi mới đẩy lên TV:

```bash
# 1. Kiểm tra ES5, CSS Chrome 47 và cấu trúc file (bắt buộc PASS)
npm run audit

# 2. Mở preview giao diện trực tiếp trên Chrome máy tính
npm run preview
```
Mở Chrome tới `http://127.0.0.1:8787/` → bấm `F12` → bật **Device Toolbar** (`Cmd+Shift+M` / `Ctrl+Shift+M`) → đặt độ phân giải **`1920 x 1080`** (DPR = `1`). Dùng phím mũi tên, `Enter` và `Backspace`/`Esc` để điều khiển như remote TV.

---

### Bước 2: Đóng gói & Ký số file `.wgt`

```bash
npm run build
```
Lệnh này tự động:
- Tải bộ chứng chỉ Tizen Public về `~/share/.tizen-cert/` (lần đầu cần có mạng).
- Tạo Author Certificate hợp lệ nằm trong hạn Tizen Developers CA (`notAfter` trước `2027-01-01` để không dính lỗi `[118]`) và ký đôi với Distributor Certificate.
- Xuất ra file **`dist/TanTV-signed.wgt`** (chỉ đóng gói đúng các file chạy TV, không kèm `scripts/` hay `node_modules/`).

*(Nếu muốn dùng bộ chứng chỉ `.p12` riêng của Tizen Studio, truyền biến môi trường `AUTHOR_P12`, `AUTHOR_PASS`, `DIST_P12`, `DIST_PASS` khi chạy `npm run build`.)*

---

### Bước 3: Bật Developer Mode trên TV Samsung (chỉ làm 1 lần)

Đảm bảo máy tính và TV Samsung dùng **cùng một mạng Wi-Fi / LAN** (tắt VPN hoặc kiểm tra không bật AP Isolation):

1. Trên TV, mở **Apps** (Ứng dụng).
2. Bấm dãy số **`1` `2` `3` `4` `5`** trên remote để mở bảng **Developer Mode**.
3. Chuyển **Developer mode** sang **ON**, nhập **Host PC IP** là địa chỉ IP máy tính của bạn (ví dụ `192.168.100.121`), bấm **OK**.
4. **Khởi động lại TV hoàn toàn** (giữ nút Nguồn trên remote ~5 giây hoặc rút điện 10 giây rồi bật lại).

Kiểm tra máy tính đã thông tới TV chưa (thay `<TV_IP>` bằng IP của TV):

```bash
python3 scripts/tv_ctl.py check 192.168.100.117
```
Thấy `DeveloperMode: 1` và `SDB Port 26101: OPEN` là sẵn sàng.

---

### Bước 4: Đẩy app lên TV & Test trực tiếp (SDB + Chrome DevTools)

```bash
# 1. Cài bản mới lên TV (tự gỡ bản cũ trước để tránh lệch chứng chỉ [118], đẩy .wgt và cài đặt)
python3 scripts/tv_ctl.py install 192.168.100.117

# 2. Chạy bài test tự động trên TV thật (kiểm tra lỗi JS, poster, AVPlay phát phim + VTV1)
python3 scripts/tv_ctl.py test 192.168.100.117

# 3. Hoặc chỉ mở app ở chế độ Debug để tự soi bằng Chrome DevTools trên máy tính
python3 scripts/tv_ctl.py debug 192.168.100.117
```

Khi chạy `debug`, terminal sẽ in ra `<TV_IP>:<PORT>` (ví dụ `192.168.100.117:34229`):
- Mở Chrome trên máy tính → gõ `chrome://inspect` → bấm **Configure...** → thêm `<TV_IP>:<PORT>` → bấm **inspect** để xem Console, Network, DOM trực tiếp trên TV.
- Hoặc mở `http://<TV_IP>:<PORT>/json` để lấy link debug.

> **Lưu ý khi dùng SDB trên Tizen 3.0:**
> - TV chỉ nhận **1 kết nối SDB tại một thời điểm**, script `tv_ctl.py` đã tự ngắt và đợi giữa các bước.
> - Lệnh shell debug thủ công trên Tizen 3.0 bắt buộc có số `0` ở cuối: `0 debug TanTV00001.TanTV 0`.

---

### Bước 5: Sau khi test xong

Nếu trên TV có cài kèm các app tự cài khác (như TizenTube / Apps2Samsung TV-Store) muốn chạy độc lập không cần máy tính:
1. Vào lại **Apps → bấm `1-2-3-4-5` → giữ Developer Mode `ON` → đổi Host PC IP về `127.0.0.1`**.
2. Giữ nút Nguồn remote ~5 giây để khởi động lại TV.

---

## Phím điều khiển Remote Samsung TV

- **Mũi tên `◀ ▲ ▼ ▶` + `OK`**: Di chuyển, chọn phim/kênh; bấm `◀` ở mép trái để mở menu Sidebar.
- **Trong khi xem phim**: `◀`/`▶` tua ±15 giây, `OK` tạm dừng/phát, `▼` mở thanh điều khiển & đổi **Thuyết Minh / Vietsub / Lồng Tiếng** hoặc chọn tập, `BACK` thoát và tự lưu vị trí đang xem.
- **Trong khi xem Truyền hình**: `CH+`/`CH-` hoặc `▲`/`▼` chuyển kênh nhanh, `OK` mở danh sách kênh / lưu kênh yêu thích, `BACK` quay lại lưới kênh.
- **Ở màn hình Truyền hình**: Bấm phím màu **Vàng** hoặc **Đỏ** trên remote để lưu/bỏ lưu kênh yêu thích nhanh.
