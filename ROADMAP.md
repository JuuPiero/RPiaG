# Cloudvale — Roadmap

Trạng thái hiện tại (bản 1.0, commit b245dc4): chơi được từ đầu tới credits.

| Mảng | Đang có |
|---|---|
| Nhóm | 4 nhân vật (Alden, Mira, Kael, Vivienne), cấp 1–30, 3 ô trang bị |
| Thế giới | 6 vùng, 14 NPC, 11 rương, 5 đền thờ đèn, 2 cửa hàng, nhà trọ |
| Cốt truyện | 7 bước chính + trùm Morcant 2 phase, 4 nhiệm vụ phụ, 430 dòng ink |
| Chiến đấu | khiên / điểm yếu 8 loại, Break, BP Boost, 5 trạng thái, Guard, Flee, thời tiết nhân sát thương |
| Dữ liệu | 27 kỹ năng, 32 vật phẩm, 9 quái (1 mini-boss Grimfang), 7 bảng chạm trán |
| Không khí | ngày đêm, 6 kiểu thời tiết, quái đêm, đèn bật khi tối, âm thanh nền |
| Tiện ích | 3 ô lưu, dải sáng chỉ đường, theo dõi nhiệm vụ, Settings (âm lượng, chữ, tilt-shift, bóng...) |

Điểm yếu lớn nhất: **ít nội dung** (9 quái, 2 cửa hàng, 4 nhiệm vụ phụ), **chiến đấu còn nông** sau vài giờ (mỗi nhân
vật chỉ một bộ kỹ năng), **thế giới chưa "sống"** (NPC đứng một chỗ), và **chỉ chơi bằng bàn phím** trên máy đủ mạnh.

Ký hiệu cỡ việc: **S** ≈ 1 buổi, **M** ≈ 2–4 buổi, **L** ≈ 1 tuần trở lên.
Nguyên tắc giữ nguyên: nội dung là dữ liệu (ink, `Data/*.json`, `Data.ts`), chữ trong game chỉ tiếng Anh, mỗi tính
năng có test Node (`Tools~/*-test.mjs`) như `guide-test.mjs`.

---

## Giai đoạn 1 — v1.1 "Dễ chơi hơn" (QoL + hiệu năng) — ✅ xong

Đã làm hết 1.1–1.8 (chi tiết trong README / DESIGN). Khác kế hoạch: điều khiển định nghĩa bằng code (`Controls.ts`)
thay vì `.inputactions.json`; Auto-battle tự chọn lệnh theo tình huống thay vì lặp lệnh lượt trước; minimap vẽ từ
dữ liệu terrain lúc chạy (không camera, không ảnh bake). Đo bản build 1920×1080, GTX 1650: Fast ~72 fps (p50),
Balanced ~28, Quality ~20 (Quality / Balanced nghẽn GPU: cỏ + post + bóng).

Làm trước vì rẻ, chạm tới mọi người chơi và mở đường cho bản mobile / desktop.

| # | Việc | Cỡ | Ghi chú |
|---|---|---|---|
| 1.1 | **Tay cầm + đổi phím** | M | com.pia.inputsystem: một `.inputactions.json` (Move, Confirm, Cancel, Menu, Run); Settings ▸ Controls để đổi phím (overrides JSON lưu vào SaveData / PlayerPrefs). Gợi ý nút trên UI đổi theo thiết bị đang dùng. |
| 1.2 | **Bản đồ vùng + bản đồ thế giới** | M | Minimap góc màn hình (render texture camera từ trên xuống, hoặc ảnh bake từ `make-world.mjs`), Menu ▸ Map hiện 6 vùng, đánh dấu mục tiêu nhiệm vụ (dùng lại `resolveTarget`). |
| 1.3 | **Dịch chuyển giữa các đền thờ** | S | Đền thờ đã ghé = điểm đến; chọn trên bản đồ. Chặn khi đang trong cutscene. |
| 1.4 | **Tốc độ trận ×2 + Auto-battle** | S | Nhân thời gian animation / hit-stop; Auto lặp lại lệnh lượt trước. Giảm mỏi tay khi cày. |
| 1.5 | **Auto-save** | S | Khi qua vùng và trước trận trùm, vào một ô riêng "Auto". |
| 1.6 | **Bestiary (Monster Notes)** | S | Đã có bộ nhớ điểm yếu: thêm trang ghi HP, điểm yếu đã lộ, vùng, giờ xuất hiện, đồ rơi. Thưởng nhỏ khi đủ trang. |
| 1.7 | **Độ khó** | S | Story / Normal / Hard = hệ số HP / ATK quái + EXP; đổi được trong Settings. |
| 1.8 | **Tùy chọn đồ họa** | M | Mật độ cỏ, Render Scale / Dynamic Resolution (engine đã có, FSR), tắt post-processing. Mục tiêu: 60 fps ở 1080p trên GPU tầm GTX 1650 (hiện ~29 fps ở 1600×900, nghẽn GPU bởi cỏ + post). |

**Việc phía engine nên làm cùng lúc:** ThreeBackend đang sync lại mọi mesh dùng material asset mỗi frame (~20 % CPU
của game): bỏ qua khi `Material._version` không đổi. ✅ PiaEngine 367378a (−23 % thời gian main thread) + 564182e
(gốc scene three.js không tính lại mọi ma trận thế giới mỗi lần render).

---

## Giai đoạn 2 — v1.2 "Chiến đấu sâu hơn" — ✅ xong

Đã làm hết 2.1–2.7. Khác kế hoạch: crest nằm ở 6 cột đá ngoài trời (không phải đền ẩn) và dữ liệu ở `Data.ts`
(`CRESTS`, `PASSIVES`, `LINKS`, `LAIRS`) thay vì `Crests.json`; lời thoại crest / hang ổ ở `Story/Crests.ink`.
`Tools~/battle-sim.mjs --check`: 77 trận mẫu, 0 trận lệch mục tiêu.
(2026-12-21: vùng 3–6 chỉnh lại theo đội thật của đường cốt truyện — đồi Windmere với Alden + Mira cấp 1 trước
đó thua gần như chắc; xem DESIGN.md ▸ Cân bằng.)

**Hiệu năng máy yếu (làm cùng đợt):** preset Lite + tự chọn preset theo máy + Auto-Adjust (Perf.ts). Phía engine
(PiaEngine 1153f79): cỏ terrain gộp theo ô 40 m (97 → 28 draw call), particle ngoài màn hình tạm dừng (Culling
Mode của Unity), cả frame chỉ tính ma trận thế giới một lần. Còn lại: sync renderer của engine vẫn duyệt từng
GameObject mỗi frame (~35–40 % CPU khi CPU yếu) — sẽ thay bằng hệ thống render dạng dữ liệu phẳng (ECS-style).

| # | Việc | Cỡ | Ghi chú |
|---|---|---|---|
| 2.1 | **Lantern Crests (nghề phụ)** | L | Tìm crest ở các đền thờ ẩn (Shrine of the Bulwark, the Gale, the Ember...). Mỗi nhân vật gắn 1 crest → thêm bộ kỹ năng + loại vũ khí thứ hai + 1 kỹ năng bị động. Đây là thứ làm 4 nhân vật thành hàng chục tổ hợp. Dữ liệu: `Crests.json` (kỹ năng mở theo JP), JP nhận sau trận. |
| 2.2 | **Kỹ năng bị động** | M | 4 ô bị động mở theo cấp / crest (Counter, Weakness Hunter, BP Saver, Night Owl: mạnh hơn ban đêm...). |
| 2.3 | **Thêm trạng thái** | M | Sleep, Blind, Silence, Burn, Frost (chậm lượt), Stun. Icon + tương tác thời tiết (mưa dập Burn, bão kéo dài Frost). |
| 2.4 | **Quái có chiêu báo trước** | M | Quái "gồng" chiêu lớn được báo 1 lượt trước ("The Sentinel is gathering stone..."); Break trong lượt đó hủy chiêu. Tạo lý do để Boost đúng lúc thay vì lúc nào cũng dồn. |
| 2.5 | **Lantern Link (đòn phối hợp)** | M | Thanh chung đầy dần khi Break; dùng để tung đòn đôi của 2 nhân vật (Alden + Mira: Sanctified Blade...). 6 cặp, mỗi cặp 1 đòn, cảnh quay riêng. |
| 2.6 | **+15 quái, 4 mini-boss** | L | Mỗi vùng 1 mini-boss có cơ chế riêng (sông: cá chình lặn để né, rừng: nhện giăng tơ khóa lượt, lâu đài: hiệp sĩ đổi khiên theo giờ). Biến thể màu theo vùng / đêm / thời tiết cho quái cũ (Storm Slime chỉ có lúc giông). |
| 2.7 | **Cân bằng có số liệu** | S | Script Node mô phỏng trận (`Tools~/battle-sim.mjs`): đội cấp N vs bảng chạm trán vùng N → số lượt, % máu mất. Chạy lại mỗi khi đổi `Data.ts`. |

---

## Giai đoạn 3 — v1.3 "Thế giới sống" — ✅ xong

Tận dụng ngày đêm + thời tiết đã làm: bây giờ chúng mới chỉ đổi không khí, cần biến chúng thành gameplay.

Đã làm hết 3.1–3.8. Khác / thêm so với kế hoạch:
- Lịch: `Data/Calendar.json` (4 mùa × 7 ngày, năm 28 ngày; mùa đông có tuyết).
- Lễ hội: Lantern Festival chiều tối ngày 5 mùa thu.
- Sinh hoạt: `Data/Schedules.json`, NPC tự đi đường bằng `GuidePlanner`.
- Lantern Sight là lựa chọn ✦ trong menu nói chuyện, nội dung ở `Story/Life.ink` (`sight_<npc>_<verb>`).
- Lửa trại: Campfire Talk ở đền thờ (knot `campfire`).
- Rèn / nấu ăn / câu cá có bảng ở `Data.ts` (`FORGE_*`, `MEALS`, `FISH`), luật ở `Life.ts`.
- Ông câu cá Wendel phát cần câu và Fishing Log.
- Ướt / tuyết: global shader `_Wetness` / `_Snow` (Painted / Thatch / Foliage).
- Terrain: phủ tuyết qua `TerrainLayer.diffuseRemapMin` (engine thêm trường này của Unity, PiaEngine). Cỏ thưa dần khi tuyết dày.

Sửa lỗi của giai đoạn 2: vòng chặn của 4 hang ổ (r 8 m) và 6 cột crest (r 3,5 m) bị đưa nhầm vào lưới đi bộ nên
không đi bộ tới được. Giờ chúng chỉ đẩy cây ra (`treeFree` trong make-world). `Tools~/life-test.mjs` kiểm tra mọi
CrestShrine / BossLair / FishingSpot đi bộ tới được từ quảng trường.

| # | Việc | Cỡ | Ghi chú |
|---|---|---|---|
| 3.1 | **Lịch sinh hoạt NPC** | M | `Schedules.json`: theo giờ NPC đi giữa các điểm (nhà → chợ → quán trọ → nhà), dùng lại `GuidePlanner` để tìm đường. Trời mưa thì vào trong nhà. Lời thoại ink đã đọc được `hour()` / `weather()`. |
| 3.2 | **Lantern Sight (tương tác NPC)** | M | Hành động riêng của nhóm với NPC: Alden *Ask* (lấy tin / mở nhiệm vụ ẩn), Mira *Mend* (chữa bệnh → phần thưởng), Kael *Barter* (đổi đồ), Vivienne *Read* (đọc kí ức → lộ bí mật / rương). Mỗi NPC có 1–2 kết quả trong ink. |
| 3.3 | **Trò chuyện bên lửa trại** | S | Đền thờ có "Rest": các đoạn chat nhóm mở theo tiến độ (ink knot `camp_<id>`), làm rõ tính cách 4 nhân vật. Rẻ mà tăng gắn bó nhiều. |
| 3.4 | **Rèn đồ ở Gorm** | M | Nguyên liệu rơi từ quái / rương → nâng cấp vũ khí +1..+5 hoặc rèn vũ khí mới. Đồ rơi hiện chỉ có tiền + vài vật phẩm: cần thêm bảng drop. |
| 3.5 | **Nấu ăn ở Golden Goose** | S | Món ăn = buff đầu trận trong N trận (ATK, kháng độc, EXP +10 %). Công thức mua / tìm. |
| 3.6 | **Câu cá ở Silvermere** | M | Mini-game timing; cá theo giờ + thời tiết (có cá chỉ cắn lúc mưa đêm). Bảng cá + phần thưởng ở NPC câu cá. |
| 3.7 | **Mặt đất ướt khi mưa** | M | Cần engine: một global `_Wetness` mà shader terrain / đá / gỗ đọc (tối màu + bóng loáng + vũng nước phản chiếu). Đã ghi trong ENGINE_NOTES §4. |
| 3.8 | **Mùa + lễ hội** | L | Tên game là "...at Season's End": lịch 4 mùa (mỗi mùa N ngày game), màu cỏ / lá / thời tiết theo mùa, lễ hội đèn lồng cuối thu ở Thornbury (sự kiện, quầy hàng, mini-game). Gắn với cốt truyện chính. |

---

## Giai đoạn 4 — v1.5 "Chương mới" (nội dung lớn) — ✅ xong

Đã làm hết 4.1–4.6. Cách làm / khác so với kế hoạch:
- **Nhiều vùng trong một scene**: mỗi vùng là một root `Area <tên>` đặt xa Cloudvale, có Terrain + TerrainData +
  lưới đi bộ riêng (`Data/Walk <tên>.json`). `GameManager.enterArea` bật / tắt các root; `World.setArea` đổi lưới,
  mực nước, sàn cầu tàu. Đi giữa các vùng bằng `TravelPoint` (điều kiện `requires`: Harbour Road cần Kael,
  Frostpeak Trail cần Vivienne, Undercroft Stair cần phá phong ấn). Sinh bởi `Tools~/lib/areas.mjs`.
- **Saltmere Harbour** (vùng 7–9): thị trấn, bến tàu, phà ra Brinewatch Isle, ngọn hải đăng (sáng lên sau nhiệm vụ của
  Vivienne), câu cá biển, cửa hàng Oskar, quán trọ Salted Gull (ngủ + nấu ăn).
- **Frostpeak Pass** (vùng 10–12): tuyết quanh năm (`snow` của vùng), thời tiết mới **Blizzard**, hồ băng có lỗ câu cá,
  Frosthollow Lodge (nghỉ + cửa hàng), vòng đá Wyrmcrown.
- **Emberhold Undercroft** (vùng 13–14): Cửa Bình Minh (4 lò lửa, thắp phía đông), Cửa Hoàng Hôn (tia sáng + 4 gương
  xoay 45°), Cửa Trăng (chỉ mở ban đêm), Moon Keeper, hiệp sĩ ma Sir Caddoc. Tầng sâu (Deep Sanctum) mở sau ending.
- **Câu chuyện riêng** kết bằng kỹ năng tối thượng (ink `learn(hero, skill)`): Alden *Sunsunder*, Mira *Vow of the
  Tide*, Kael *Skypiercer*, Vivienne *Starfall Lantern*.
- **8 nhiệm vụ phụ**: Nets in the Fog, Message in a Bottle (3 kết thúc), A Taste of Home, Lost on the Pass, Pelts for
  the Hut, The Night Bells, Echoes of the Order, Letters Across the Valley (3 kết thúc).
- **Post-game**: siêu trùm *The Hollow Season* (khiên 20, mặc lần lượt 4 mùa: mùa đầu theo thời tiết trận đấu, đổi mùa
  mỗi 3 hiệp → đổi điểm yếu; khiên không hồi). **New Game+** ở màn hình tiêu đề (khi có save đã qua ending): giữ
  cấp / trang bị / kỹ năng / vàng / vật phẩm (trừ đồ chìa khóa); đồng đội chờ ở "bench" và quay lại đúng chỗ cốt truyện;
  quái mạnh hơn 30 % mỗi vòng.
- 3 mini-boss mới (Brinescale, The Rimewyrm, The Moon Keeper), 14 quái thường mới, 9 cá mới + 9 món ăn, đồ mới ở 2 cửa hàng.
- Test: `guide-test` / `life-test` đọc lưới của mọi vùng (`Tools~/lib/areamaps.mjs`), `battle-sim` có vùng 8–14
  (đã cân bằng), `story.mjs` kiểm tra knot của Lore / câu đố và `learn`.

| # | Việc | Cỡ | Ghi chú |
|---|---|---|---|
| 4.1 | **Câu chuyện riêng từng nhân vật** | L | 4 chuỗi nhiệm vụ cá nhân (3–4 bước mỗi chuỗi) mở sau khi vào nhóm; mỗi chuỗi kết bằng kỹ năng tối thượng của nhân vật đó. |
| 4.2 | **Vùng mới: Saltmere Harbour** | L | Làng chài ven biển (nước + đá + gỗ, có thể dùng nước toon của mẫu ToonLagoon), tàu đi ra đảo. Cửa hàng thứ 3, nhà trọ thứ 2. |
| 4.3 | **Vùng mới: Frostpeak Pass** | L | Đèo tuyết (kỹ thuật của mẫu SnowMountain: tuyết theo độ dốc, hồ băng), thời tiết Snow / Blizzard mới, quái băng. |
| 4.4 | **Dungeon có câu đố ánh sáng** | M | Hầm dưới lâu đài: thắp / tắt đèn lồng để mở cửa, cửa chỉ mở ban đêm, gương phản chiếu tia sáng. Dùng lại hệ thống đèn đã có. |
| 4.5 | **+8 nhiệm vụ phụ** | M | Tận dụng `target` của Quests.json (dải sáng chỉ đường tự chạy). Có nhiệm vụ nhiều kết thúc trong ink. |
| 4.6 | **Post-game** | L | Sau credits: Ashfall Sanctum mở tầng sâu, siêu trùm tùy chọn (khiên 20, đổi điểm yếu theo thời tiết), New Game+ giữ cấp / trang bị. |

---

## Giai đoạn 5 — v2.0 "Phát hành" — ✅ xong

Đã làm hết 5.1–5.6. Cách làm / khác so với kế hoạch:
- **Desktop** (`--target desktop`, Electron): Settings ▸ Fullscreen, **Quit Game** ở màn tiêu đề (chỉ desktop / Android),
  save + thành tựu trong thư mục dữ liệu của app. Đã thử bản .exe: fullscreen bật / tắt, Quit thoát app.
- **Mobile** (`--target android` → APK 7.1 MB): không dùng OnScreenStick / OnScreenButton (component của Canvas UGUI,
  còn UI game là UI Toolkit) mà làm `Touch.ts` theo cùng cách: các phần tử HTML điều khiển một Gamepad ảo. Cần analog
  động + nút theo chế độ, chạm thẳng vào danh sách / hội thoại, chữ to hơn, minimap / tên vùng dời chỗ cho nút, màn
  hình luôn sáng. Thử trên Chrome giả lập điện thoại (Pixel, ngang, cảm ứng): đi, chạy, menu, trận Auto (11/11);
  APK chưa chạy trên máy thật / emulator.
  - Lỗi tìm ra khi làm: dòng danh sách và hộp thoại không nhận chuột / chạm (UI Toolkit tắt `pointer-events` mặc
    định); nút **Start / Select** của tay cầm không làm gì (path của Input System là `start` / `select`).
- **Thành tựu**: 29 cái trong `Story/Achievements.json`, popup khi mở khóa, Menu ▸ Achievements, điều kiện `stat:`.
- **Âm thanh**: 9 bản nhạc mới (mỗi vùng một bản, 13 bản), nhạc trùm phase 2, bước chân theo 7 loại mặt đất.
- **Cutscene**: lệnh ink `> camera` (8 kiểu shot) làm bằng chính CameraRig (không cần com.pia.cinemachine); đã đặt
  máy quay cho các cảnh lớn của Journey / Harbour / Frostpeak / Undercroft.
- **Bot toàn game**: `Tools~/game-bot.mjs` (cần Build/web và Chrome) — New Journey → credits → màn tiêu đề, rồi
  Continue và làm từng nhiệm vụ phụ. Lỗi tìm ra: sau ending, màn tiêu đề không có menu (`> title` mở menu rồi
  `runEvent` đóng mọi modal khi sự kiện kết thúc); thành tựu không vào bản build (.meta có GUID khác scene).
  Kết quả: lần đầu 22/24 (36 phút), sau khi sửa **24/24 trong 21 phút** (main quest, credits → màn tiêu đề, 29
  thành tựu, save phá đảo, không thua trên đường chính, 17 nhiệm vụ phụ, không lỗi trang). Lỗi bot tìm thêm: thành
  tựu `vow` sai cú pháp ink (`==`); `bells` trộn mục tiêu nhiều loại; nhiệm vụ không cập nhật sau khi nhặt đồ /
  mua ở shop; mục tiêu quái tối thui; dải dẫn đường của `lost` / `taste` sai chỗ, cắt góc tường (GuidePath);
  gõ cửa nhà có hai người (Granny + Little Nell) luôn gọi Nell → giờ hỏi *"Who do you call for?"*; đứng cạnh nhau
  thì Space luôn nói với người gần hơn → NPC mục tiêu của quest được ưu tiên; trận Hollow Season không bao giờ
  hết khi đội cạn SP (Thaw Bloom hồi 6 % của 36 000 HP mỗi lượt) → Regen của boss còn 2 % (battle-sim: 12,7 round,
  thắng 93 %). Test mới: `story.mjs` kiểm tra lệnh collect, `guide-test` kiểm tra mục tiêu một loại / quái /
  câu cá; bot có `--quests a,b`.
- **Hiệu năng (engine)**: PiaEngine 9c64aca — node three.js phẳng theo world space, instancing chỉ ghi instance
  đổi, material đọc global số (`_Wetness` / `_Snow`) không sync lại mỗi frame. Cloudvale, CPU ×4: script mỗi
  frame 89 → 45 ms (đứng), 97 → 51 ms (đi).

| # | Việc | Cỡ | Ghi chú |
|---|---|---|---|
| 5.1 | **Bản desktop** | S | com.pia.desktop (Electron / Tauri): fullscreen, thoát game, lưu vào thư mục người dùng. |
| 5.2 | **Bản mobile** | L | com.pia.mobile + OnScreenStick / OnScreenButton (com.pia.inputsystem), UI to hơn cho cảm ứng, preset đồ họa Low mặc định, giữ màn hình sáng. Cần giai đoạn 1 xong trước (tay cầm, tùy chọn đồ họa). |
| 5.3 | **Thành tựu** | S | `Achievements.json` + popup; trên desktop / mobile nối với nền tảng sau. |
| 5.4 | **Âm nhạc + âm thanh** | M | Nhạc riêng cho từng vùng (hiện 4 bản cho 6 vùng), nhạc trùm phase 2, âm bước chân theo mặt đất (cỏ / đá / gỗ / nước). |
| 5.5 | **Cutscene có máy quay** | M | Lệnh ink `> camera <shot>` (zoom, pan, cận mặt) dùng com.pia.tween / com.pia.cinemachine. |
| 5.6 | **Kiểm thử tự động toàn game** | M | Một bot chạy cốt truyện chính từ đầu tới credits trong build (dựa `globalThis.__cloudvale` + dải chỉ đường để đi tới mục tiêu), chạy trước mỗi bản phát hành. |

---

## Đề xuất thứ tự

1. **Giai đoạn 1** gần như trọn: 1.1 tay cầm, 1.2 + 1.3 bản đồ / dịch chuyển, 1.4 tốc độ trận, 1.8 tùy chọn đồ họa
   (+ tối ưu material sync của engine). Đây là những thứ người chơi thấy ngay ở phút đầu.
2. **2.1 Lantern Crests + 2.4 chiêu báo trước + 2.6 thêm quái**: biến chiến đấu thành điểm mạnh nhất của game.
3. **3.1 lịch NPC + 3.3 lửa trại + 3.2 Lantern Sight**: rẻ so với cảm giác "thế giới sống" mà chúng đem lại.
4. Sau đó mới mở rộng nội dung lớn (giai đoạn 4) và phát hành (giai đoạn 5).
