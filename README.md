# Cloudvale — The Lantern at Season's End

Game RPG 2.5D kiểu "HD-2D" làm trên **PiaEngine**: thế giới 3D (Terrain, cây, cỏ, nhà cửa, lâu đài, sông), nhân vật
và quái vật pixel-art trên billboard có bóng đổ theo mặt trời, chiến đấu theo lượt có **Break / Boost**, cốt truyện
viết bằng **ink** (dữ liệu, tách khỏi code), ngày đêm + thời tiết. Toàn bộ chữ trong game là **tiếng Anh**.

Mọi tài nguyên (model, texture, sprite, nhạc / tiếng động) đều được sinh bằng code — không dùng asset bên ngoài.

## Mở trong editor

```sh
# từ thư mục PiaEngine (cạnh thư mục này)
node scripts/pia.mjs editor ../RpgPia
```

Mở scene `Assets/Game/Scenes/Cloudvale.scene.json`, bấm Play. Game bắt đầu ở màn hình tiêu đề
(New Journey / Continue / Load Game / Settings).

## Build

```sh
node scripts/pia.mjs build ../RpgPia            # → RpgPia/Build/web (mở index.html qua một web server tĩnh)
```

## Điều khiển

| Phím | Tác dụng |
|---|---|
| WASD / mũi tên | Di chuyển, chọn trong menu |
| Shift | Chạy |
| Space / Enter | Nói chuyện, mở rương, xác nhận, lướt hội thoại |
| Esc | Menu (Status, Items, Skills, Equipment, Quests, Save Journey, Settings, Return to Title) / quay lại |
| ← / → (trong trận) | Dùng / trả lại Lantern Spirit (BP) để Boost |

Chuột cũng dùng được trong mọi menu.

## Nội dung

- **4 nhân vật**: Alden (Squire, kiếm), Mira (Healer Acolyte, gậy), Kael (Wandering Archer, cung), Vivienne
  (Lamplighter Mage, sách phép).
- **6 vùng**: Thornbury Village, Silvermere Riverside, Windmere Hills, Glimmerwood, Emberhold Castle, Ashfall Sanctum.
- **Cốt truyện chính** 7 bước tới trùm Morcant, the Ashen Warden (2 phase) và đoạn kết + credits.
- **4 nhiệm vụ phụ**: The Lost Hairpin, Stones for the Forge, A Jar of Fireflies, The Trampled Field.
- **Chiến đấu theo lượt** (kiểu Octopath Traveler): thanh lượt, khiên + điểm yếu (8 loại sát thương), Break, BP / Boost,
  kỹ năng, trạng thái (độc, tăng / giảm công thủ), vật phẩm, phòng thủ, bỏ chạy, hit-stop / rung / knockback.
- **Phát triển**: EXP / cấp, kỹ năng mở theo cấp, trang bị (vũ khí / giáp / phụ kiện), cửa hàng, vàng, rương.
- **Ngày đêm**: đồng hồ trong game (HUD góc phải trên), mặt trời / mặt trăng, màu ánh sáng, sương, grading; đèn
  lồng, cửa sổ, đuốc sáng lên khi trời tối; nhân vật cầm đèn; đom đóm ban đêm, chim hót ban ngày, dế / cú đêm.
  Gameplay: quái ban đêm khác (Shade Bat, Will-o-Wisp...), cửa hàng Hilda đóng cửa ban đêm, ngủ trọ ở quán
  Golden Goose tới sáng (`> sleep`), lời thoại thay đổi theo giờ / thời tiết.
- **Thời tiết** theo vùng, chuyển mượt: Clear, Overcast, Rain, Thunderstorm (sấm chớp), Mist, Ashfall. Mưa có vệt mưa
  + vòng nước bắn trên đất, trời xám lại, âm thanh mưa / gió. Trong trận, thời tiết đổi sát thương (mưa làm lửa
  yếu đi, băng mạnh hơn; bão làm gió và ánh sáng mạnh hơn...).
- **Lưu / tải**: 3 ô lưu + Continue. Lưu cả giờ và thời tiết.

## Dữ liệu (sửa không cần đụng code)

| File | Nội dung |
|---|---|
| `Assets/Game/Story/Story.ink` (+ `Village.ink`, `Journey.ink`) | Toàn bộ hội thoại, lựa chọn, cutscene |
| `Assets/Game/Story/Quests.json` | Flag, nhiệm vụ (bước, mục tiêu, phần thưởng, `target` = nơi dải sáng chỉ đường dẫn tới) |
| `Assets/Game/Story/Cast.json` | Người nói (tên hiển thị, chân dung), NPC ẩn / hiện theo điều kiện |
| `Assets/Game/Story/World.json` | Tên vùng, chướng ngại theo điều kiện, credits |
| `Assets/Game/Data/Clock.json` | Đồng hồ: tốc độ, giờ bắt đầu, khoảng đêm, giờ thức dậy, các key ánh sáng trong ngày |
| `Assets/Game/Data/Weather.json` | Trạng thái thời tiết (mưa, mây, sương, gió, sấm, hệ số sát thương) và bảng theo vùng |
| `Assets/Game/Scripts/Data.ts` | Nhân vật, kỹ năng, quái, vật phẩm, cửa hàng, bảng chạm trán (cả bảng ban đêm `<vùng>_night`) |

### Viết cốt truyện (ink)

Game chạy từng knot: `intro`, `npc_<id>` khi nói chuyện với NPC, `trigger_<id>` khi đi vào một EventTrigger,
`found` sau khi mở rương, `ending` sau trùm cuối. Các kiểu dòng:

```ink
elder: Alden, you've come.                 // hội thoại: <id người nói trong Cast.json>: chữ
The wind smells of ash.                    // dẫn truyện
> frame npc:elder 9 28 :: (text tùy chọn)  // lệnh sân khấu cho game; chữ sau :: được hiển thị
* [Stay the night (20 gold)]               // lựa chọn
{is_night(): ...}                          // điều kiện bằng hàm EXTERNAL
~ give("ricecake", 2)                      // thay đổi trạng thái game
```

- **Hàm EXTERNAL** (khai báo đầu `Story.ink`): hỏi — `flag`, `count`, `gold`, `member`, `step`, `done`, `progress`,
  `hour` (0–23), `is_night`, `weather` ("clear", "cloudy", "rain", "storm", "mist", "ashfall"); đổi — `set_flag`, `give`,
  `give_quiet`, `take`, `give_gold`, `take_gold`, `heal_all`, `start_quest`, `set_step`, `finish_quest`.
- **Lệnh sân khấu** (`> tên tham số`): `wait`, `fade`, `banner`, `face`, `pose`, `play`, `tint`, `spawn`, `despawn`,
  `frame`, `follow`, `shake`, `sfx`, `music`, `fx`, `battle`, `join`, `shop`, `walk`, `world`, `lantern`, `teleport`,
  `toast`, `sleep`, `credits`, `save_prompt`, `title`. Danh sách đầy đủ kèm kiểu tham số: `Scripts/StorySpec.ts`.

### Kiểm tra

```sh
node Tools~/story.mjs            # biên dịch Story.ink → Story.ink.json rồi kiểm tra
node Tools~/story.mjs --check    # chỉ kiểm tra (exit 1 nếu có lỗi)
node Tools~/sky-test.mjs         # đồng hồ + thời tiết: quay vòng nửa đêm, blend, seed, lưu / tải
node Tools~/guide-test.mjs       # dải sáng chỉ đường: mọi target của Quests.json có thật, tới được, đường mượt
```

`story.mjs` kiểm tra: lỗi biên dịch ink, mọi tham chiếu (flag, vật phẩm, nhiệm vụ, nhân vật, người nói, cửa hàng,
địa điểm, trạng thái thời tiết), lệnh sân khấu, knot mà scene cần, chạy thử mọi knot ở 4 trạng thái game (ngày /
đêm / mưa / bão, mọi lựa chọn), và **chỉ tiếng Anh**: báo lỗi nếu bất kỳ chữ nào người chơi thấy được (story, data,
script, UI, scene) chứa ký tự tiếng Việt.

## Sinh lại thế giới

```sh
node "Tools~/make-world.mjs"     # terrain, model, vật liệu, cây / cỏ, NPC, FX, scene (deterministic)
node "Tools~/make-sprites.mjs"   # sprite sheet + chân dung pixel-art
```

Xem thêm: [DESIGN.md](DESIGN.md) (thiết kế, kiến trúc), [ENGINE_NOTES.md](ENGINE_NOTES.md) (lỗi / thiếu của engine).
