# MTDEY — Phim chiếu rạp & phim lẻ, phụ đề Việt

Trang xem phim tĩnh (HTML/CSS/JS thuần), không cần backend, không lưu video trên máy chủ.
Toàn bộ dữ liệu lấy từ API của kho phim bên thứ ba, trình duyệt của khách gọi thẳng.

---

## 1. Có gì trong bộ này

```
mtdey-source/
├─ web/                 ← toàn bộ trang đang chạy
│  ├─ index.html        khung trang, player, modal
│  ├─ app.js            toàn bộ logic (dữ liệu, router, player, xem tiếp)
│  ├─ style.css         giao diện tối / vàng cinematic, responsive
│  ├─ hls.min.js        player HLS (để local, không phụ thuộc CDN)
│  ├─ favicon.svg
│  └─ .api-proxy        danh sách nguồn API (file ẩn — nhớ bật hiện file ẩn khi copy)
├─ deploy.sh            script cài nginx + SSL trên VPS Ubuntu
└─ README.md            file này
```

---

## 2. Tính năng chính

| Nhóm | Chi tiết |
|---|---|
| Trang chủ | Hero xoay 5 phim chiếu rạp, 10 dải phim theo thể loại / quốc gia |
| Danh mục | Lọc theo loại (chiếu rạp / lẻ / bộ / hoạt hình / TV shows), quốc gia, năm; tải thêm |
| Tìm kiếm | Theo tên phim, phân trang |
| Chi tiết | Poster, tên gốc, năm, chất lượng, thời lượng, thể loại, quốc gia, mô tả đầy đủ, diễn viên, đạo diễn, phim liên quan |
| Player | Chọn nguồn (Vietsub / thuyết minh), chọn tập, tập trước / tập sau, hls.js, tự nhảy nguồn khi nguồn chết, nút "Đổi nguồn khác", fallback iframe |
| **Xem tiếp** | Nhớ phim / tập / giây đang xem dở, hiện dải "Xem tiếp" ở trang chủ, vào chi tiết bấm là phát đúng chỗ cũ |

---

## 3. "Xem tiếp" hoạt động thế nào

Lưu ở `localStorage`, key `mtdey_continue_v1` — chỉ nằm trên máy người xem, không gửi lên server.

Mỗi mục:

```js
{
  slug, name, poster, year,      // nhận diện phim
  sIdx, eIdx,                    // nguồn số mấy, tập số mấy
  epName, serverName, epTotal,
  time, duration,                // giây đã xem / tổng độ dài
  updated                        // thời điểm cập nhật (mới nhất lên đầu)
}
```

Quy tắc:

1. **Lưu**: khi video đang chạy, cứ 5 giây ghi 1 lần; ghi thêm khi pause, khi đóng player, khi hết tập.
2. **Bỏ qua**: xem dưới 5 giây thì không lưu (bấm nhầm không tính).
3. **Phim lẻ xem > 97%** → coi như xem xong, xoá khỏi lịch sử.
4. **Phim bộ hết tập** → tự ghi sang tập kế (giây 0) để lần sau bấm là vào đúng tập tiếp theo.
5. **Tối đa 30 phim**, phim mới xem đẩy lên đầu.
6. **Phát lại đúng chỗ**: khi mở player, chờ `loadedmetadata` rồi set `video.currentTime = time`, hiện dòng "Đang xem tiếp từ 12:34". Nếu time nằm sát cuối video (cách cuối < 8 giây) thì bỏ qua, phát từ đầu.
7. **Xoá**: nút ✕ trên từng thẻ, hoặc "Xoá lịch sử" ở đầu dải.
8. Chế độ iframe (nguồn không cho nhúng m3u8) không đọc được thời gian bên trong iframe → không ghi tiến độ, chỉ ghi khi player dùng HLS.

Muốn đổi thời gian tự lưu: tìm `now - (PL.lastSave || 0) < 5000` trong `app.js`.

---

## 4. Đổi tên trang

Đã đổi sẵn thành **MTDEY**. Nếu sau này đổi tiếp, sửa 4 chỗ:

- `web/index.html`: `<title>`, `<meta name="description">`, `aria-label` của logo, `<span class="brand-text">`, dòng ghi chú ở footer
- `web/app.js`: `document.title = m.name + ' — MTDEY';`
- `web/style.css`: dòng comment đầu file (không bắt buộc)
- Đổi tên miền / thư mục triển khai nếu muốn

---

## 5. Nguồn dữ liệu

`web/app.js` đầu file:

```js
providers: [
  { id: 'kk', base: 'https://phimapi.com' },        // nguồn chính
  { id: 'ng', base: 'https://phim.nguonc.com' }     // dự phòng
]
```

- Danh sách / tìm kiếm / chi tiết: gọi trực tiếp hai domain trên (chúng mở CORS cho trình duyệt).
- Ảnh bìa: `https://phimimg.com` + đường dẫn tương đối.
- Video `m3u8`: **luôn để trình duyệt khách gọi thẳng**, tuyệt đối không proxy qua server mình:
  băng thông sẽ nổ và IP datacenter thường bị 403 (防盗链), trong khi IP dân dụng của khách thì phát bình thường.
- `.api-proxy`: chỉ dùng khi triển khai bằng script nội bộ có sinh reverse proxy. Nếu tự dựng nginx thuần thì có thể bỏ qua file này, không ảnh hưởng gì.

Đổi nguồn: sửa `providers` là xong, không cần sửa chỗ khác.

---

## 6. Triển khai

### Cách nhanh: VPS Ubuntu có sẵn (nginx + SSL)

```bash
scp -r web/ user@your-vps:/var/www/mtdey/
ssh user@your-vps
sudo bash deploy.sh mtdey.your-domain.com
```

`deploy.sh` sẽ: cài nginx (nếu chưa có) → tạo site trỏ vào `/var/www/mtdey` → bật → xin SSL Let's Encrypt → reload.

### Cách thuần tay

```nginx
server {
    listen 80;
    server_name mtdey.your-domain.com;
    root /var/www/mtdey;
    index index.html;

    location / { try_files $uri $uri/ /index.html; }

    # file tĩnh cache dài, html thì không
    location ~* \.(js|css|svg|jpg|png|webp|woff2)$ {
        expires 30d;
        add_header Cache-Control "public";
    }
    location = /index.html { add_header Cache-Control "no-cache"; }
}
```

Rồi `sudo certbot --nginx -d mtdey.your-domain.com`.

### Hosting tĩnh (Netlify / Vercel / Cloudflare Pages / GitHub Pages)

Kéo cả thư mục `web/` lên là chạy — không cần build, không cần Node.
Lưu ý: phải upload cả file ẩn `.api-proxy` nếu muốn giữ nguyên cấu hình nguồn.

---

## 7. Lỗi thường gặp

| Hiện tượng | Nguyên nhân / cách xử lý |
|---|---|
| Cả lưới phim trắng ảnh | Nguồn ảnh `phimimg.com` đổi đường dẫn. Kiểm tra hàm `img()` — đang ghép `CDN + path` |
| Bấm play màn hình đen | CDN chặn IP máy chủ / mạng của bạn. Thử trên 4G, hoặc bấm "Đổi nguồn khác" |
| Trang trắng, không có phim | API nguồn chính chết → code tự fallback nguồn 2; nếu cả hai chết thì thay domain trong `providers` |
| Đã xem dở mà không thấy "Xem tiếp" | Trình duyệt chặn localStorage (chế độ ẩn danh), hoặc dùng nguồn iframe nên không ghi được tiến độ |
| Sửa code mà không thấy đổi | Đổi `?v=...` ở cuối link `style.css` / `app.js` trong `index.html` để phá cache |
| Tên phim lẫn tiếng Trung | Nguồn không có tên tiếng Việt cho phim đó, không phải lỗi trang |

---

## 8. Giới hạn cần biết

- Trang không lưu video, không có server chứa phim → nguồn chết là phim đó chết theo, phải đổi nguồn.
- Trang không có tài khoản / đăng nhập → lịch sử xem chỉ nằm trên từng máy, đổi máy là mất.
- Bản quyền nội dung thuộc về nguồn phim bên thứ ba.
