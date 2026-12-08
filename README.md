# TanTV — Ứng dụng Phim Việt & Truyền Hình cho Samsung Smart TV (Tizen 3.0+)

**TanTV** là ứng dụng xem phim thuần Tiếng Việt và Truyền hình trực tuyến thiết kế riêng theo phong cách **Netflix** cho Samsung Smart TV (tương thích ngược từ **Tizen 3.0 / Chrome 47**, 1920×1080 Full HD, điều khiển hoàn toàn bằng D-pad remote TV).

## Tính năng nổi bật

- **Giao diện Netflix Cinema (1920×1080):** Thanh menu trái thu gọn, Hero Banner động, kệ phim trượt ngang mượt bằng phần cứng (`translate3d`), kệ **Top 10 Điểm Cao** đánh số cỡ lớn.
- **Nhãn ngôn ngữ rõ ràng mọi nơi:** Gắn cờ **Vietsub (`VS`)**, **Thuyết Minh (`TM`)**, **Lồng Tiếng (`LT`)** trên mọi thẻ phim, Hero Banner, trang Chi tiết và thanh phát video. Cho phép **đổi Thuyết Minh / Lồng Tiếng / Vietsub ngay khi đang xem** mà vẫn giữ đúng mốc thời gian.
- **Phát phần cứng `webapis.avplay`:** Phát trực tiếp luồng HLS 1080p từ KKPhim (`phimapi.com`) kèm tự động dự phòng NguonC (`phim.nguonc.com`), tự động lưu tiến độ xem dở (`Đang Xem Tiếp`) và tự chuyển tập kế tiếp.
- **Thuật toán gợi ý thông minh trên TV (`Dành Riêng Cho Bạn`):** Tự học gu xem theo thể loại, quốc gia, ngôn ngữ ưu tiên (Thuyết Minh / Lồng Tiếng / Vietsub) kết hợp điểm TMDB trọng số Bayesian, hiển thị chỉ số `% Phù hợp` và gợi ý **Phim tương tự**.
- **Lọc đa chiều & Tìm kiếm nhanh:** Lọc theo Ngôn ngữ × Quốc gia × Thể loại; bàn phím ảo tìm kiếm có dấu/không dấu cùng chip tìm nhanh.
- **Truyền Hình Trực Tuyến (`Live TV`):** Tích hợp hơn 100 kênh truyền hình Việt Nam (VTV1–10, HTV1–9, HTVC, THVL, ANTV, HanoiTV, SCTV, Thể thao, Phim & Giải trí, Địa phương) hỗ trợ chuyển kênh nhanh bằng `CH+`/`CH-` hoặc `▲`/`▼`, lưu kênh yêu thích và ngăn chọn kênh ngay khi đang xem.

## Kiến trúc mã nguồn (Thuần ES5 — Zero Build Step)

```text
TanTV/
├── config.xml          # Manifest ứng dụng Samsung Tizen TV (TanTV00001.TanTV)
├── index.html          # Khung giao diện Full HD & đối tượng <object type="application/avplayer">
├── icon.png            # Icon vuông 512×512
├── icon_16b9.png       # Banner 1280×720
├── css/
│   └── app.css         # CSS tương thích Chrome 47 (Flexbox, không dùng Grid/gap/var)
└── js/
    ├── storage.js      # Lưu lịch sử xem, phim/kênh yêu thích, hồ sơ gu xem (localStorage)
    ├── api.js          # Client gọi trực tiếp KKPhim + fallback NguonC + Bayesian TMDB score
    ├── iptv.js         # Parser M3U Truyền hình Việt Nam & phân nhóm kênh
    ├── recommend.js    # Thuật toán gợi ý cá nhân hóa & phim tương tự
    ├── player.js       # Trình phát phần cứng Samsung AVPlay (VOD + Live TV) + fallback HTML5
    └── app.js          # Bộ điều khiển giao diện, lazy-load ảnh & phím remote Samsung TV
```

## Phím điều khiển Remote Samsung TV

- **Mũi tên `◀ ▲ ▼ ▶` + `OK`**: Di chuyển, chọn phim/kênh; bấm `◀` ở mép trái để mở menu Sidebar.
- **Trong khi xem phim**: `◀`/`▶` tua ±15 giây, `OK` tạm dừng/phát, `▼` mở thanh điều khiển & đổi Thuyết Minh / chọn tập, `BACK` thoát và tự lưu vị trí đang xem.
- **Trong khi xem Truyền hình**: `CH+`/`CH-` hoặc `▲`/`▼` chuyển kênh nhanh, `OK` mở danh sách kênh / lưu kênh yêu thích, `BACK` quay lại danh sách.
- **Ở màn hình Truyền hình**: Bấm phím màu **Vàng** hoặc **Đỏ** để lưu/bỏ lưu kênh yêu thích nhanh.
