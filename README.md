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
node scripts/pia.mjs build ../RpgPia                     # → RpgPia/Build/web (mở index.html qua một web server tĩnh)
node scripts/pia.mjs build ../RpgPia --target desktop    # → Build/desktop/Cloudvale-windows-x64/Cloudvale.exe (com.pia.desktop, Electron)
node scripts/pia.mjs build ../RpgPia --target android    # → Build/android/Cloudvale.apk (com.pia.mobile; cần Android SDK + JDK)
```

- **Desktop**: Settings ▸ Fullscreen bật / tắt toàn màn hình, màn hình tiêu đề có **Quit Game**, save và thành tựu
  nằm trong thư mục dữ liệu người dùng của app (PlayerPrefs của Electron).
- **Mobile**: màn hình không tắt khi đang chơi (`Screen.sleepTimeout`), điều khiển cảm ứng bật tự động (xem dưới).

## Điều khiển

| Phím | Tay cầm | Tác dụng |
|---|---|---|
| WASD / mũi tên | Cần trái / D-Pad | Di chuyển (cần trái: nghiêng nhẹ = đi chậm), chọn trong menu |
| Shift | X / RT | Chạy |
| Space / Enter / Z | A | Nói chuyện, mở rương, xác nhận, lướt hội thoại |
| Esc / X / Backspace | B | Quay lại; ngoài bản đồ: mở menu |
| Tab | Start / Y | Menu (Status, Items, Skills, Equipment, Quests, Map, Monster Notes, Save Journey, Settings, Return to Title) |
| M | Select | Bản đồ thế giới + dịch chuyển |
| ← / → (trong trận) | D-Pad | Dùng / trả lại Lantern Spirit (BP) để Boost |
| F (trong trận) | RB | Tốc độ trận ×1 / ×2 |
| R (trong trận) | LB | Auto-battle bật / tắt |

Đổi phím / nút trong Settings ▸ Controls… (lưu vào PlayerPrefs `cloudvale.bindings`); gợi ý phím trên HUD và trong
trận tự đổi theo thiết bị vừa dùng (bàn phím, tay cầm hay cảm ứng). Chuột cũng dùng được trong mọi menu.

**Cảm ứng** (Settings ▸ Touch Controls: Auto / On / Off; Auto = bật trên màn hình cảm ứng không có chuột): nửa trái
màn hình là cần analog (hiện ra chỗ ngón tay đặt xuống, đẩy hết cỡ = chạy), nút **A** / **B** ở góc phải, **☰** (menu)
và **Map** phía trên; trong trận có **Auto**, **»** (tốc độ), **−BP** / **+BP**. Các nút này điều khiển một Gamepad ảo
của com.pia.inputsystem (`Scripts/Touch.ts`), nên mọi hành động gán cho tay cầm dùng được ngay. Danh sách, hội thoại
và lựa chọn chạm thẳng vào được; chữ và dòng trong danh sách to hơn khi bật cảm ứng.

## Nội dung

- **4 nhân vật**: Alden (Squire, kiếm), Mira (Healer Acolyte, gậy), Kael (Wandering Archer, cung), Vivienne
  (Lamplighter Mage, sách phép).
- **4 khu vực, 14 vùng**: thung lũng Cloudvale (Thornbury Village, Silvermere Riverside, Windmere Hills, Glimmerwood,
  Emberhold Castle, Ashfall Sanctum); **Saltmere Harbour** (thị trấn cảng, Gullwing Coast, phà ra Brinewatch Isle có
  hải đăng); **Frostpeak Pass** (Frostpeak Road, hồ băng Mirrorfrost, đỉnh Wyrmcrown — tuyết quanh năm, bão tuyết);
  **Emberhold Undercroft** (hầm dưới lâu đài với 3 cửa câu đố, và Deep Sanctum sau ending). Đi giữa các khu vực bằng
  các lối đi ở rìa thung lũng (Harbour Road cần Kael, Frostpeak Trail cần Vivienne, Undercroft Stair cần phá phong ấn).
- **Cốt truyện chính** 7 bước tới trùm Morcant, the Ashen Warden (2 phase) và đoạn kết + credits.
- **Câu chuyện riêng của 4 nhân vật**, mỗi chuỗi kết bằng kỹ năng tối thượng: The Squire's Oath (Alden, *Sunsunder*),
  The Healer's Vow (Mira, *Vow of the Tide*), The Hunter's Return (Kael, *Skypiercer*), The Last Lamplighter
  (Vivienne thắp lại hải đăng, *Starfall Lantern*).
- **12 nhiệm vụ phụ**: The Lost Hairpin, Stones for the Forge, A Jar of Fireflies, The Trampled Field, Nets in the Fog,
  Message in a Bottle (3 kết thúc), A Taste of Home, Lost on the Pass, Pelts for the Hut, The Night Bells, Echoes of the
  Order, Letters Across the Valley (3 kết thúc).
- **Câu đố ánh sáng** trong Undercroft: Cửa Bình Minh (thắp các lò phía đông), Cửa Hoàng Hôn (xoay gương dẫn tia sáng tới
  pha lê), Cửa Trăng (chỉ mở ban đêm).
- **Post-game**: Deep Sanctum và siêu trùm *The Hollow Season* (20 khiên, đổi mùa mỗi 3 hiệp → đổi điểm yếu).
  **New Game+** (màn hình tiêu đề, cần một save đã qua ending): giữ cấp, trang bị, kỹ năng, vàng, vật phẩm; quái mạnh
  hơn 30 % mỗi vòng.
- **Chiến đấu theo lượt**: thanh lượt, khiên + điểm yếu (8 loại sát thương), Break, BP / Boost, kỹ năng, vật phẩm,
  phòng thủ, bỏ chạy, hit-stop / rung / knockback. Trạng thái: độc, ATK / DEF ↑↓, Sleep, Blind, Silence, Burn,
  Frost, Stun, Webbed (thời tiết tương tác: mưa dập Burn, bão kéo dài Frost). Quái lớn **gồng chiêu** báo trước một
  lượt — Break trong lượt đó thì chiêu bị hủy.
- **Lantern Crests** (nghề phụ): 6 crest ở 6 cột đá ẩn khắp bản đồ (Bulwark, Frost, Dawn, Gale, Shade, Ember). Mỗi
  nhân vật gắn 1 crest: thêm 1 loại vũ khí, 4 kỹ năng mở dần theo JP (nhận sau mỗi trận), 1 kỹ năng bị động và
  chỉ số cộng thêm. JP giữ lại khi tháo crest.
- **Kỹ năng bị động**: 14 loại (Counter, Weakness Hunter, BP Saver, Night Owl, Last Stand...), 1–4 ô mở theo cấp
  (1 / 8 / 15 / 22).
- **Lantern Link**: thanh chung đầy dần mỗi lần Break; tung đòn đôi của 2 nhân vật (6 cặp, mỗi
  cặp một đòn và một cảnh quay riêng).
- **7 mini-boss** trong hang ổ (sông, đồi, rừng, lâu đài, đảo, đỉnh núi, hầm), đứng chờ ở chỗ của mình tới khi bị hạ;
  mỗi con có cơ chế riêng. Tổng cộng 46 loại quái (có biến thể theo đêm / thời tiết).
- **Phát triển**: EXP / cấp, kỹ năng mở theo cấp, trang bị (vũ khí / giáp / phụ kiện), cửa hàng, vàng, rương.
- **Ngày đêm**: đồng hồ trong game (HUD góc phải trên), mặt trời / mặt trăng, màu ánh sáng, sương, grading; đèn
  lồng, cửa sổ, đuốc sáng lên khi trời tối; nhân vật cầm đèn; đom đóm ban đêm, chim hót ban ngày, dế / cú đêm.
  Gameplay: quái ban đêm khác (Shade Bat, Will-o-Wisp...), cửa hàng Hilda đóng cửa ban đêm, ngủ trọ ở quán
  Golden Goose tới sáng (`> sleep`), lời thoại thay đổi theo giờ / thời tiết.
- **Thời tiết** theo vùng, chuyển mượt: Clear, Overcast, Rain, Thunderstorm (sấm chớp), Mist, Ashfall, Snow, Blizzard
  (chỉ ở Frostpeak). Mưa có vệt mưa
  + vòng nước bắn trên đất, trời xám lại, âm thanh mưa / gió. Trong trận, thời tiết đổi sát thương (mưa làm lửa
  yếu đi, băng mạnh hơn; bão làm gió và ánh sáng mạnh hơn...).
- **Lịch + mùa**: 4 mùa × 7 ngày (HUD ghi "Autumn 3"). Màu cỏ / lá / đất và thời tiết đổi theo mùa; mùa đông có
  tuyết rơi, tuyết phủ mái nhà, ngọn cây, mặt đất, cỏ thưa đi; mưa làm đất / đá / gỗ tối màu, bóng loáng, đọng vũng.
- **Lantern Festival**: chiều tối ngày 5 mùa thu ở Thornbury: quầy hàng, đèn lồng, lời thoại riêng của từng NPC
  (`fest_<npc>`), thả đèn trời (mini-game timing, mỗi năm một lần, phần thưởng riêng).
- **Dân làng sinh hoạt**: theo giờ NPC tự đi bộ giữa nhà, chợ, quán trọ, giếng (tự tìm đường); trời mưa và ban đêm
  thì vào nhà (gõ cửa để nói chuyện).
- **Lantern Sight**: hành động riêng của từng thành viên với NPC: Alden *Ask*, Mira *Mend*, Kael *Barter*, Vivienne
  *Read* (mở công thức nấu ăn, tin tức, đồ, bí mật).
- **Campfire Talk**: nghỉ ở đền thờ khi có từ 2 người trở lên → cả nhóm ngồi quanh lửa trại trò chuyện (mở dần theo
  tiến độ).
- **Rèn đồ** ở lò của Gorm (temper +1..+5, rèn đồ mới từ nguyên liệu), **nấu ăn** ở Golden Goose (món ăn = buff
  trong N trận; quán Salted Gull ở Saltmere cũng nấu), **câu cá** ở 7 bến sông, 3 cầu tàu ở Saltmere và 2 lỗ băng trên
  hồ Mirrorfrost (cá theo giờ / thời tiết / mùa, Fishing Log, quà của ông Wendel).
- **Lưu / tải**: 3 ô lưu + ô **Auto** (tự lưu khi sang vùng mới, sau 20 s trở lên, và khi nghỉ ở đền thờ) + Continue.
  Lưu cả giờ và thời tiết.
- **Bản đồ**: minimap tròn góc dưới phải (tắt được), Menu ▸ Map / phím M = bản đồ giấy da vẽ từ terrain (đường, cây,
  sông, tên vùng), đánh dấu mục tiêu nhiệm vụ, đền thờ, quán trọ, cửa hàng.
- **Dịch chuyển nhanh** giữa các đền thờ đã tìm thấy (đi tới gần là tìm thấy), chọn trên bản đồ.
- **Trận nhanh**: tốc độ ×2 và Auto-battle (hồi máu / hồi sinh khi cần, nhắm điểm yếu đã biết, dồn BP vào quái
  đang Break).
- **Monster Notes**: trang mỗi loại quái đã gặp (HP, điểm yếu đã lộ, đồ rơi, vùng sống, số lần hạ); đủ nửa sổ được
  Naturalist's Badge, đủ cả sổ được Hunter's Monocle.
- **Độ khó** Story / Normal / Hard (HP / ATK quái, EXP, vàng), đổi bất cứ lúc nào trong Settings.
- **Đồ họa** (Settings ▸ Graphics…): preset Quality / Balanced / Fast / Lite, bóng (Off / Low / High), mật độ cỏ,
  Render Scale, post-processing, tilt-shift. Lần chạy đầu game tự chọn preset theo máy (GPU, số nhân CPU, RAM,
  điện thoại hay không). **Auto-Adjust** (bật sẵn): nếu trung vị 4 giây dưới 45 fps, game tự hạ từng bước (Render
  Scale → cỏ → post → bóng...) và báo ở góc trên. Đo bản build 1920×1080 trên GTX 1650: Quality ~20 fps,
  Balanced ~28 fps, Fast ~72 fps (trung vị); 1280×720 Lite: 62 draw call / frame.
- **Thành tựu** (Menu ▸ Achievements): 29 thành tựu trong `Story/Achievements.json` (điều kiện viết như điều kiện
  của Quests.json, thêm `stat:<tên> >= n`: kills, kinds, notes, chests, crests, shrines, fish, fish_kinds, level, gold,
  quests, ultimates, lairs, forge, ngplus, days). Mở khóa hiện popup; lưu chung cho mọi ô save (PlayerPrefs
  `cloudvale.achievements`); thành tựu `hidden` hiện ??? tới khi mở.
- **Âm nhạc**: mỗi vùng một bản nhạc (13 bản), trùm đổi sang nhạc phase 2 khi còn dưới nửa HP; tiếng bước chân theo
  mặt đất (cỏ, đất, đá, gỗ, nước, tuyết, băng; mưa thêm tiếng lội).

## Dữ liệu (sửa không cần đụng code)

| File | Nội dung |
|---|---|
| `Assets/Game/Story/Story.ink` (+ `Village.ink`, `Journey.ink`) | Toàn bộ hội thoại, lựa chọn, cutscene |
| `Assets/Game/Story/Quests.json` | Flag, nhiệm vụ (bước, mục tiêu, phần thưởng, `target` = nơi dải sáng chỉ đường dẫn tới: `npc:` `chest:` `trigger:` `shrine:` `place:` `lair:` `monster:` `fishing:`; danh sách = cái gần nhất còn hợp lệ, cùng một loại) |
| `Assets/Game/Story/Cast.json` | Người nói (tên hiển thị, chân dung), NPC ẩn / hiện theo điều kiện |
| `Assets/Game/Story/World.json` | Tên vùng, chướng ngại theo điều kiện, credits |
| `Assets/Game/Data/Clock.json` | Đồng hồ: tốc độ, giờ bắt đầu, khoảng đêm, giờ thức dậy, các key ánh sáng trong ngày |
| `Assets/Game/Data/Weather.json` | Trạng thái thời tiết (mưa, mây, sương, gió, sấm, hệ số sát thương) và bảng theo vùng |
| `Assets/Game/Data/Calendar.json` | Lịch: mùa, số ngày, màu cỏ / lá / đất, trọng số thời tiết theo mùa, ngày lễ hội |
| `Assets/Game/Data/Schedules.json` | Điểm hẹn (`spots`) và lịch theo giờ của từng dân làng (điểm mưa, vào nhà, chỗ đứng lễ hội) |
| `Assets/Game/Scripts/Data.ts` | Nhân vật, kỹ năng, quái, vật phẩm, cửa hàng, bảng chạm trán (cả bảng ban đêm `<vùng>_night`), rèn (`FORGE_*`), món ăn (`MEALS`), cá (`FISH`) |

### Viết cốt truyện (ink)

Game chạy từng knot: `intro`, `npc_<id>` khi nói chuyện với NPC, `trigger_<id>` khi đi vào một EventTrigger,
`found` sau khi mở rương, `ending` sau trùm cuối, `sight_<npc>_<ask|mend|barter|read>` (Lantern Sight), `fest_<npc>` (nói chuyện trong lễ hội), `campfire`, `festival_lantern` / `festival_wish`. Các kiểu dòng:

```ink
elder: Alden, you've come.                 // hội thoại: <id người nói trong Cast.json>: chữ
The wind smells of ash.                    // dẫn truyện
> frame npc:elder 9 28 :: (text tùy chọn)  // lệnh sân khấu cho game; chữ sau :: được hiển thị
* [Stay the night (20 gold)]               // lựa chọn
{is_night(): ...}                          // điều kiện bằng hàm EXTERNAL
~ give("ricecake", 2)                      // thay đổi trạng thái game
```

- **Hàm EXTERNAL** (khai báo đầu `Story.ink`): hỏi — `flag`, `count`, `gold`, `member`, `step`, `done`, `progress`,
  `hour` (0–23), `is_night`, `weather` ("clear", "cloudy", "rain", "storm", "mist", "ashfall", "snow"), `season`, `day`, `year`, `festival`, `caught(item)`, `fish_kinds`, `meal`; đổi — `set_flag`, `give`,
  `give_quiet`, `take`, `give_gold`, `take_gold`, `heal_all`, `start_quest`, `set_step`, `finish_quest`.
- **Lệnh sân khấu** (`> tên tham số`): `wait`, `fade`, `banner`, `face`, `pose`, `play`, `tint`, `spawn`, `despawn`,
  `frame`, `follow`, `shake`, `sfx`, `music`, `fx`, `battle`, `join`, `shop`, `walk`, `world`, `lantern`, `teleport`,
  `toast`, `sleep`, `credits`, `save_prompt`, `title`, `forge`, `cook`, `fishlog`, `camera`. Danh sách đầy đủ kèm kiểu tham số: `Scripts/StorySpec.ts`.
- **Máy quay cutscene**: `> camera <shot> <target> [thời gian] [góc]` — shot `close`, `medium`, `wide`, `low`, `high`,
  `over` (qua vai), `orbit` (quay vòng quanh mục tiêu, mặc định 8 giây), `pan` (giữ khoảng cách, chỉ trượt tới mục
  tiêu); target như `frame` (`npc:elder`, `place:lantern`, `actor:boss`...). Máy quay về sau lưng nhóm khi sự kiện kết thúc.

### Kiểm tra

```sh
node Tools~/story.mjs            # biên dịch Story.ink → Story.ink.json rồi kiểm tra
node Tools~/story.mjs --check    # chỉ kiểm tra (exit 1 nếu có lỗi)
node Tools~/sky-test.mjs         # đồng hồ + thời tiết: quay vòng nửa đêm, blend, seed, lưu / tải
node Tools~/guide-test.mjs       # dải sáng chỉ đường: mọi target của Quests.json có thật, tới được, đường mượt
node Tools~/life-test.mjs        # lịch / mùa / lễ hội, lịch dân làng (mọi tuyến đi được), câu cá, rèn, nấu ăn,
                                 # mọi cột crest / hang ổ / bến câu đi bộ tới được
node Tools~/game-bot.mjs --side  # bot chơi bản Build/web: New Journey → credits, rồi mọi nhiệm vụ phụ (~30 phút)
```

`game-bot.mjs` cần build web trước và Chrome (biến `CHROME` nếu không ở chỗ mặc định của Windows); ảnh chụp khi kẹt
nằm trong `RPG_TMP` (mặc định `%TEMP%/cloudvale-bot`). Bot dịch chuyển tới mục tiêu của dải chỉ đường, nói chuyện /
mở rương / đánh trận (Auto) như người chơi, câu cá, mua đồ khi bước nhiệm vụ ghi "Buy …", và báo lỗi khi một bước
không tiến triển. Chạy trước mỗi bản phát hành.

`story.mjs` kiểm tra: lỗi biên dịch ink, mọi tham chiếu (flag, vật phẩm, nhiệm vụ, nhân vật, người nói, cửa hàng,
địa điểm, trạng thái thời tiết), lệnh sân khấu, knot mà scene cần, chạy thử mọi knot ở 4 trạng thái game (ngày /
đêm / mưa / bão, mọi lựa chọn), và **chỉ tiếng Anh**: báo lỗi nếu bất kỳ chữ nào người chơi thấy được (story, data,
script, UI, scene) chứa ký tự tiếng Việt.

## Sinh lại thế giới

```sh
node "Tools~/make-world.mjs"     # terrain, model, vật liệu, cây / cỏ, NPC, FX, scene (deterministic); các khu vực khác: Tools~/lib/areas.mjs
node "Tools~/make-sprites.mjs"   # sprite sheet + chân dung pixel-art
```

Xem thêm: [DESIGN.md](DESIGN.md) (thiết kế, kiến trúc), [ENGINE_NOTES.md](ENGINE_NOTES.md) (lỗi / thiếu của engine).
