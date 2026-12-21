# Cloudvale — thiết kế

## Ý tưởng

Một câu chuyện trung cổ phương Tây ấm áp, hoàn thành được trong 1–2 giờ. Ngọn **Sacred Lantern** của làng
Thornbury mờ dần khi một màn sương tro lan xuống từ lâu đài đổ nát Emberhold. Chàng squire Alden lên đường cùng
Mira (thầy thuốc), Kael (cung thủ lang thang) và Vivienne (pháp sư của Lamplighters' Order). Họ phá phong ấn cổng
lâu đài, hạ Morcant — the Ashen Warden — rồi mang Ember Seed về thắp lại ngọn đèn.

Tham khảo: Octopath Traveler (HD-2D, Break / Boost), Dragon Quest (làng, quán trọ, nhịp phiêu lưu), Sea of Stars
(ngày đêm, cảm giác ấm áp).

## Hình ảnh — HD-2D

- **Thế giới 3D**: Terrain của PiaEngine (heightmap + splat 4 lớp, đường đất, bờ sông), khoảng 1500 cây dạng
  instance, cỏ (detail layers), sông Silvermere có shader nước riêng. Nhà gỗ khung, mái tranh / ngói, lâu đài,
  tường thành, tháp, cờ, đuốc, giếng, rào, cầu: tất cả là model sinh bởi `Tools~/make-world.mjs`.
- **Nhân vật pixel**: sprite sheet 4 hướng × nhiều tư thế (idle, walk, battle, attack, cast, hurt, ko, victory, guard,
  item, kneel) trên quad billboard (`Pixel Sprite.shader`: lấy frame theo `_Frame`, lọc point, alpha test, ánh sáng
  Lambert + chút tự sáng, flash khi trúng đòn, kéo về phía camera `_Lift` để chân không bị cỏ che).
- **Bóng nhân vật** (người chơi, đồng đội, NPC, quái, actor của cutscene, cả trong trận):
  - Bóng theo mặt trời: mỗi `PixelActor` có một quad sinh đôi `ShadowCaster` (Unlit/Cutout, vô hình trong pass
    màu, alpha-test trong pass bóng). Quad này chép frame hiện tại và xoay theo hướng mặt trời, nên bóng đổ có
    đúng hình sprite.
  - Bóng tiếp xúc: một blob mềm dưới chân (`BlobShadow.shader`), nhỏ và mờ đi khi nhân vật nhảy (victory hop).
  - Tầm bóng mặt trời theo Settings ▸ Shadows: High = 60 m, 2 cascade; Low = 35 m, 1 cascade. Camera diorama không
    nhìn xa hơn ~45 m; mức Ultra mặc định của engine (150 m, 4 cascade) chiếm ~80% draw call mỗi khung.
- **Hậu kỳ** (com.pia.urp Volume): bloom, tonemapping ACES, color adjustments, white balance, vignette, tilt-shift
  diorama (tắt được trong Settings).
  - Volume "Time of Day" do script tạo, chồng lên profile gốc theo giờ / thời tiết.
- **FX**: particle mẫu (sparkle, light, ash, hit, fire, ice, heal, dark, wind, levelup, poison, break, dust).
  - Môi trường đi theo nhóm: bụi nắng, lá bay trên đồi, cánh hoa trong làng, đom đóm trong rừng và ban đêm, tàn
    lửa ở lâu đài.
  - Mưa: vệt mưa kéo dài theo vận tốc (Stretch) và vòng nước bắn trên đất.
- **Cảm giác**:
  - Camera đi theo mượt và đóng khung theo cutscene.
  - Hit-stop, rung màn hình, knockback, số sát thương bật lên, "BREAK!".
  - UI chuyển cảnh có easing (hộp thoại, danh sách, chân dung) và banner tên vùng.

## Cơ chế

### Khám phá
- Đi / chạy trên terrain; va chạm theo lưới đi được (`Data/Walk.json`, sinh cùng thế giới).
  - Vận tốc có gia tốc: ~0,1 s đạt tốc độ, trượt nhẹ khi dừng; đâm vào tường thì không tích tốc độ.
  - Hướng sprite có độ trễ: đi chéo không còn đổi hướng liên tục.
  - Nhịp bước theo tốc độ thật (chạy nhanh hơn, chậm dần khi dừng).
  - Camera nhìn trước một chút theo hướng đi (`CameraRig.lookAhead`).
- Đồng đội đi đúng trên đường người dẫn đã đi, cách nhau 1,15 m theo chiều dài đường. Điểm họ nhắm tới trượt liên
  tục theo người dẫn, nên không còn giật từng nấc; người dẫn dừng thì họ dừng.
- **Dải sáng chỉ đường** (`QuestGuide.ts`, `GuidePath.ts`):
  - Một dải ánh đèn vàng trên mặt đất dẫn tới mục tiêu của nhiệm vụ đang theo dõi, có xung sáng chạy về phía mục
    tiêu, và một cột sáng ở mục tiêu khi còn cách dưới 30 m.
  - Mục tiêu là dữ liệu: `target` của từng bước trong `Quests.json` (`npc:`, `chest:`, `trigger:`, `shrine:`,
    `place:`, `monster:`; một danh sách = cái gần nhất còn hợp lệ, rương đã mở bị bỏ qua).
  - Đường đi: A* trên lưới đi được, tránh sát tường, cổng đang đóng chặn đường; rồi kéo thẳng, bo góc và lấy mẫu
    mỗi 0,5 m. Tính lại khi người chơi lệch khỏi đường hoặc mục tiêu di chuyển.
  - Menu ▸ Quests chọn nhiệm vụ được theo dõi (mặc định: nhiệm vụ chính). Settings ▸ Quest Guide bật / tắt.
- Nói chuyện với NPC, mở rương, đền thờ đèn (hồi máu + lưu). Đi tới gần một đền thờ là tìm thấy nó
  (`SaveData.shrines`): từ đó dịch chuyển nhanh được trên bản đồ (đáp xuống trước đền, camera theo ngay).
- **Bản đồ** (`MapView.ts`): ảnh nền 360×360 vẽ một lần từ dữ liệu terrain — màu theo lớp alphamap, đổ bóng theo
  độ dốc, nước dưới mực sông, vùng không đi được tối hơn, chấm cây, vân giấy, viền mờ. Minimap = cắt tròn quanh
  người chơi (mục tiêu ở xa dính vào viền); bản đồ lớn thêm tên vùng ở tâm mỗi vùng. Dấu: người chơi (mũi tên theo
  hướng), mục tiêu (nhấp nháy), đền đã / chưa tìm, quán trọ, cửa hàng, lò rèn.
- **Điều khiển** (`Controls.ts`): một InputActionMap của com.pia.inputsystem (up / down / left / right / ok / back
  / menu / run / map / speed / auto + stick), mỗi hành động có binding nhóm `kb` và `pad`. Đổi phím bằng
  interactive rebinding (bỏ chuột / cảm ứng / thiết bị kia, Esc hủy, 8 s hết giờ), lưu overrides JSON. Thiết bị
  vừa dùng quyết định gợi ý nút hiện trên UI.
- **Auto-save** vào ô 0 ("Auto"): khi sang vùng khác (cách lần trước ≥ 20 s) và khi nghỉ ở đền; không lưu sau đoạn kết.
- EventTrigger cho cutscene. Chướng ngại có điều kiện (cầu chỉ qua được khi Mira đã vào nhóm).
- Quái đi lang thang trên bản đồ (chạm vào là vào trận). Bảng quái theo vùng, có bảng riêng cho ban đêm.

### Chiến đấu (Battle.ts)
- Thứ tự theo tốc độ, hiện trên thanh "Turn" (lượt này + lượt sau).
- Mỗi quái có **khiên** và **điểm yếu** trong 8 loại (Sword, Bow, Staff, Tome, Fire, Ice, Light, Wind):
  - Đánh trúng điểm yếu trừ 1 khiên. Hết khiên thì **Break**: bỏ lượt và nhận ×2 sát thương tới hết lượt sau.
  - Điểm yếu chưa biết hiện "?" và được ghi nhớ sau khi lộ ra.
- **BP** (Lantern Spirit): mỗi lượt +1, tối đa 5. Boost 1–3 BP để đánh thêm đòn hoặc tăng sức mạnh kỹ năng.
- Kỹ năng theo nhân vật, vật phẩm, Guard, Flee (không chạy được khỏi trùm).
- Luật trận nằm trong `BattleCore.ts` (không import engine: `Tools~/battle-sim.mjs` chạy nó trong Node), `Battle.ts`
  chỉ là phần hiển thị.
- **Trạng thái**: độc, ATK / DEF ↑↓, Sleep (mất lượt, tỉnh khi bị đánh), Blind (đòn vật lý hay trượt), Silence (không
  dùng kỹ năng), Burn (mất máu; mưa / giông rút còn 1 lượt), Frost (chậm lượt; giông kéo dài thêm 2 lượt), Stun, Webbed. Trùm miễn Sleep / Stun /
  Webbed.
- **Chiêu gồng**: một số quái báo trước chiêu lớn ("... is gathering ..."), chiêu ra ở lượt sau của nó; Break nó trong
  lượt đó thì chiêu bị hủy.
- **Lantern Crests** (`CRESTS` trong Data.ts): tìm ở cột đá (`CrestShrine`), gắn trong Menu. Crest cho loại vũ khí
  thứ hai, 4 kỹ năng mở theo JP, 1 bị động, chỉ số cộng. JP sau trận = tổng `jp` của quái (mặc định EXP / 3).
- **Bị động** (`PASSIVES`): ô mở ở cấp 1 / 8 / 15 / 22; bị động của crest đang gắn được tính thêm.
- **Lantern Link** (`LINKS`): thanh chung lên mỗi lần Break; đầy thì một nhân vật gọi đòn đôi với một
  đồng đội còn đứng (6 cặp), camera quay riêng cho cặp đó.
- **Hang ổ mini-boss** (`LAIRS`, component `BossLair`): quái đứng sẵn ở chỗ của nó (hiện khi người chơi trong 60 m),
  bấm "Challenge" → lời thoại ink `lair` → đánh. Hạ rồi thì không xuất hiện lại.
- Trận trong rừng: cây đứng trên chiến trường hoặc chắn giữa camera và trận được tạm nhấc khỏi terrain
  (`clearBattleView`), trả lại khi trận xong.
- **Thời tiết** nhân sát thương theo loại cho cả trận (Weather.json `damage`), báo ở đầu trận.
- Trùm Morcant có 2 phase: đổi điểm yếu, gọi tro, Ember Rain.
- **Tốc độ ×2** = `Time.timeScale` trong trận (hit-stop trả về đúng tốc độ trận). **Auto-battle**: hồi sinh trước,
  hồi máu khi một đồng đội dưới 40 % (hồi cả nhóm nếu nhiều người bị thương), giải độc; còn lại chấm điểm mục tiêu
  (đang Break ×3, điểm yếu đã biết ×2), healer giữ 35 % SP; dồn hết BP khi mục tiêu đang Break, BP đầy thì boost 1.
- **Độ khó** (`DIFFICULTY` trong State.ts): Story HP ×0,7 / ATK ×0,75 / EXP ×1,25; Hard HP ×1,35 / ATK ×1,2 /
  EXP ×1,1 / vàng ×1,25. Áp khi bắt đầu trận.
- **Monster Notes**: gặp = flag `seen:<id>`, hạ = `kills:<id>`; trang hiện điểm yếu đã lộ, đồ rơi, vùng sống (từ
  bảng chạm trán). Thưởng ở nửa / đủ số trang (không tính trùm).
- Thắng: EXP, vàng, vật phẩm, lên cấp (kỹ năng mới), hiệu ứng level up. Thua: tỉnh dậy ở đền thờ gần nhất, mất 20% vàng (trận cốt truyện có thể không cho thua).

### Phát triển
- Cấp 1–30, chỉ số tăng theo đường cong riêng của từng nhân vật.
- 3 ô trang bị: vũ khí theo loại, giáp, phụ kiện.
- Cửa hàng: Hilda (đồ dùng, giáp), Gorm (vũ khí).

### Ngày đêm + thời tiết (Sky.ts, Atmosphere.ts)
- **Đồng hồ** (`Data/Clock.json`): 40 giây thực = 1 giờ trong game. Đồng hồ chỉ chạy khi đang khám phá (dừng trong
  hội thoại, menu, trận).
  - Các key ánh sáng trong ngày (bình minh hồng, sáng vàng ấm, trưa, hoàng hôn cam, chạng vạng tím, đêm xanh
    trăng) được trộn smoothstep, có quay vòng qua nửa đêm.
  - Mỗi key quy định: màu / cường độ mặt trời (ban đêm là ánh trăng), ambient, màu sương, exposure, color filter,
    nhiệt độ màu, độ sáng đèn.
- **Đèn**:
  - Đuốc / chậu lửa sáng hơn về đêm.
  - Đèn đường và cửa sổ nhà (point light thêm lúc chạy) bật lên từ chạng vạng.
  - Alden cầm một đèn lồng nhỏ.
- **Âm thanh nền**: chim ban ngày; dế + cú ban đêm; mưa, gió và sấm (Web Audio, chuyển mượt).
- **Thời tiết** (`Data/Weather.json`):
  - Trạng thái: rain (số vệt mưa mỗi giây), clouds, fog, wind, lightning (số giây trung bình giữa hai tia sét), wet, damage, label.
  - Mỗi vùng có bảng trọng số và thời gian giữ (giờ game). Hết thời gian thì random ra trạng thái mới (seed
    lưu được, nên tải game lại thì thời tiết tiếp tục y hệt).
  - Chuyển trạng thái blend trong `blendSeconds`.
  - Mây làm mặt trời yếu, bóng nhạt, ảnh xám / lạnh. Sương / mưa kéo sương mù lại gần. Sấm chớp chớp sáng hai
    nhịp kèm tiếng sấm.
- **Gameplay**:
  - Quái đêm (bảng `<vùng>_night`).
  - Hilda đóng cửa ban đêm.
  - Ngủ trọ (`> sleep`): mờ màn hình, đồng hồ chạy tới `wakeHour`, thời tiết chạy theo số giờ đó.
  - Lời thoại theo giờ / thời tiết qua `hour()`, `is_night()`, `weather()`.
  - Hệ số sát thương theo thời tiết.
- Lưu: `SaveData.hour` + `SaveData.weather` (from, to, t, hold, seed).

### Thế giới sống (Life.ts, Seasons.ts)
- **Lịch** (`Data/Calendar.json`):
  - 4 mùa × 7 ngày; ngày tăng khi đồng hồ qua nửa đêm (cả khi ngủ trọ).
  - Mỗi mùa có trọng số thời tiết riêng (mùa đông có `snow`) và màu cỏ / lá / đất. Các màu trộn mượt theo ngày
    (bước mỗi giờ < 0,06).
- **Seasons.ts** áp mùa lên thế giới:
  - Tint của terrain layer, màu cỏ (đổi theo bước nhỏ: mỗi lần đổi là dựng lại patch cỏ), `_Color` của lá.
  - Hai global `_Wetness` / `_Snow` cho shader Painted / Thatch / Foliage: ướt = tối + bóng + vũng; tuyết = phủ mặt
    hướng lên.
  - Terrain phủ tuyết bằng `diffuseRemapMin` / `diffuseRemapMax` (albedo = tex × (max − min) + min) và cỏ thưa đi.
  - Tuyết dày lên trong ~40 s khi đang rơi; tan trong 36 giờ game (mùa đông) hoặc 4 giờ (mùa khác).
- **Lịch dân làng** (`Data/Schedules.json`):
  - Mỗi NPC có danh sách `{ from, at, wander, rain, hidden }`. Ra khỏi tầm nhìn (> 45 m) thì nhảy thẳng tới chỗ
    mới; trong tầm nhìn thì đi bộ theo đường của `GuidePlanner` (tránh quầy lễ hội), 1,9 m/s, đứng chờ nếu
    người chơi chắn đường.
  - `hidden` = vào nhà ở một cửa `*_door`: NPC ẩn, cửa có lời nhắc Knock.
- **Lantern Sight**:
  - Menu nói chuyện thêm dòng ✦ cho mỗi hành động có knot `sight_<npc>_<verb>` mà người làm được đang trong nhóm.
  - Ask = Alden, Mend = Mira, Barter = Kael (làm lại được), Read = Vivienne.
  - Mỗi knot chạy một lần: flag cùng tên.
- **Campfire Talk**:
  - Lửa trại (object `Campfire` của scene) đặt trước đền, ở chỗ camera nhìn không bị cột đèn / đuốc che.
  - Nhóm ngồi nửa vòng phía sau lửa, chạy knot `campfire` (chọn đoạn chat theo tiến độ, mùa, lễ hội).
- **Rèn / nấu / câu cá** (`Data.ts`: `FORGE_LEVELS`, `FORGE_RECIPES`, `MEALS`, `FISH`; luật ở `Life.ts`):
  - Rèn: temper +1..+5 tốn nguyên liệu + vàng.
  - Món ăn: buff trong N trận (`mealBattle` trừ dần).
  - Câu cá: chờ phao chìm rồi bấm trong vùng vàng (`ui.timing`). Độ khó theo loại cá; cá theo nơi (sông / vực),
    giờ, thời tiết, mùa.
- **Lantern Festival**: chiều tối ngày 5 mùa thu.
  - Nhóm object `Festival` hiện ra; quầy hàng chặn đường đi của NPC.
  - NPC đứng ở chỗ lễ hội của mình, lời thoại `fest_<npc>`.
  - Thả đèn trời: một lần mỗi năm, timing 3 lần trúng, phần thưởng theo kết quả.

## Các vùng đất mới (chương 4)

- **Nhiều khu vực trong một scene**: mỗi khu là một root `Area <name>` (terrain, cây, nước, đồ vật riêng), chỉ
  khu đang đứng được bật. `Data/Places.json`:
  - `areas`: khung, terrain, độ cao nước, vùng (region) của mỗi khu.
  - `travel`: điểm đi lại (cổng làng, bến tàu, phà ra đảo); bước vào điểm hiện lời hỏi, xác nhận thì màn tối
    lại và nhóm sang khu kia.
  - `areaPlaces`: địa điểm của từng khu (cho dải sáng chỉ đường, bản đồ, nhiệm vụ).
  - Lưới đi / độ cao mỗi khu: `Data/Walk*.json` sinh bởi `Tools~/make-world.mjs` (`Tools~/lib/areas.mjs`).
- **Saltmere** (vùng 7–9: bờ biển, cảng, đảo hải đăng):
  - Câu cá biển; phà ra đảo; ngọn hải đăng thắp vào ban đêm (nhiệm vụ Lamplighter).
  - Mini-boss Brinescale (lặn xuống: chỉ trúng khi nổi lên).
- **Frostpeak** (vùng 10–12: đường đèo, hồ băng, đỉnh núi):
  - Thời tiết `blizzard` (tuyết dày, băng mạnh hơn, lửa / cung yếu đi); câu cá trên hồ băng.
  - Mini-boss Rimewyrm (đuôi gió, yếu lửa / cung).
- **Undercroft** (vùng 13–14: hầm mộ dưới đồi):
  - Câu đố **chậu lửa**: thắp đúng thứ tự (gợi ý trong knot `lore_braziers`).
  - Câu đố **gương**: xoay gương để ánh trăng tới cửa (`lore_mirrors`).
  - Cửa đá chặn phòng Moon Keeper và Deep Sanctum cho đến khi giải xong (guide-test kiểm tra).
  - Moon Keeper đổi thế Mặt trời / Mặt trăng (tag thế ở thanh máu).
- **Trùm cuối hậu truyện — The Hollow Season**:
  - Cơ chế `seasons`: mùa đầu theo thời tiết (`SEASON_OF_WEATHER`), cứ 3 hiệp đổi mùa.
  - Mỗi mùa đổi điểm yếu (khiên không hồi lại) và ưu tiên đòn của mùa đó; đánh 2 lần mỗi lượt.
- **Câu chuyện riêng của nhân vật**: mỗi người một nhiệm vụ, xong thì học **tuyệt kỹ** (`learn(hero, skill)`):
  Alden – Sunsunder (Oath), Mira – Tidevow (Vow), Sigrun giao Skypiercer (Hunter), Vivienne – Starfall
  (Lamplighter).
- **12 nhiệm vụ phụ** (nets, bottle, taste, lost, pelts, bells, echoes, letters, sanctum...), có lựa chọn và
  nhiều kết thúc (chai thư: 3 kết thúc; thư của bà: đáp lại hay không).
- **New Journey+** (`GameState.plusFrom`):
  - Có ở màn tiêu đề khi một ô lưu đã xong game.
  - Giữ đồ (trừ key item), vàng, huy hiệu, rèn, cá, điểm yếu đã biết, công thức; thành viên về `bench` và
    trở lại khi gặp lại.
  - Quái mạnh hơn mỗi vòng: máu / công × (1 + 0.3n), XP / vàng × (1 + 0.15n).
- **Cân bằng**: `REGION_SCALE` cho vùng 7–14, kiểm bằng `Tools~/battle-sim.mjs` (trận thường ≤ ~5 hiệp,
  mini-boss 6–8 hiệp, trùm cuối ~15 hiệp, tỉ lệ thắng ≥ 93 %).
  - Vùng 1–6 theo **đúng đường cốt truyện**: đồi Windmere (vùng 3) gặp ngay sau khi Mira vào đội — Alden + Mira
    cấp 1, trận phục kích của Kael cấp 2 — nên hệ số của nó 0,65 (trước đó 5× máu / 3× công, chỉnh cho đội 4 người
    cấp 6, làm phần mở đầu gần như thua chắc). Grimfang gặp trước Vivienne (đội 3 người cấp ~6), Morcant với đội
    4 người cấp ~10. `PROGRESS` / `STORY` / `MINI` của battle-sim ghi đúng đội đó (`--party` để thử đội khác),
    `Tools~/game-bot.mjs` không còn nâng cấp tối thiểu ở 3 bước đầu.

## Phát hành (giai đoạn 5)

- **Nền tảng**: web, desktop (com.pia.desktop: Electron, fullscreen trong Settings, Quit Game ở màn tiêu đề — chỉ hiện
  trên bản desktop / Android, nơi `Application.quit()` có tác dụng) và Android (com.pia.mobile: APK, màn hình luôn sáng).
- **Cảm ứng**: Gamepad ảo "Touch Controls" (com.pia.inputsystem) điều khiển bởi các phần tử DOM của `Touch.ts` — cùng
  cách OnScreenStick / OnScreenButton của package, nên Controls.ts không cần biết tới cảm ứng ngoài tên gợi ý.
  - Cần analog động (vùng 46 % bên trái, bán kính 64 px của panel), ≥ 92 % = chạy (giữ RT).
  - Nút theo chế độ (field / battle / khác; ẩn ở màn tiêu đề); một cú chạm được giữ ít nhất 2 frame game, nếu không
    nhấn và nhả rơi vào cùng một lần cập nhật Input System và mất.
  - UI Toolkit mặc định `pointer-events: none` cho mọi phần tử: dòng danh sách và hộp thoại phải bật lại
    (`pointer-events: auto`) mới chạm / click được.
- **Thành tựu**: `Story/Achievements.json` (id, tên, mô tả, icon, điều kiện `when`, `hidden`); điều kiện cùng ngôn
  ngữ với Quests / Cast cộng `stat:<id>` (`Achievements.ts statOf`). Kiểm mỗi 1.5 s ngoài bản đồ, sau mỗi sự kiện
  và trước credits. Lưu theo máy, không theo ô save.
- **Âm thanh**: nhạc theo vùng (`REGION_MUSIC`), nhạc trùm phase 2 (`Battle.checkPhase2`: trùm dưới 50 % HP, rung
  máy quay), bước chân theo `World.surfaceAt` (lớp terrain mạnh nhất, sàn gỗ, dưới mực nước) + tuyết / mưa của mùa.
- **Máy quay cutscene**: `CameraRig.shot` (smoothstep tới khoảng cách / góc nghiêng / góc xoay, `orbit` quay 360°),
  lệnh ink `> camera`; `follow()` trả máy quay về sau lưng nhóm khi sự kiện xong.
- **Bot toàn game**: chạy build web từ New Journey tới credits theo mục tiêu của dải chỉ đường (dịch chuyển tới mục
  tiêu, Space để nói chuyện / mở / xác nhận, Auto trong trận), rồi làm từng nhiệm vụ phụ; báo lỗi khi một bước
  không tiến triển.

## Dữ liệu cốt truyện

Cốt truyện, nhiệm vụ, lời NPC và cutscene đều là **dữ liệu**. Code chỉ là bộ chạy chung (`StoryRunner.ts`).

- **ink** (`Story/*.ink` → `Story.ink.json`, inkjs 2.4, MIT):
  - Knot `intro`, `npc_<id>`, `trigger_<id>`, `found`, `ending`.
  - Dòng `speaker: text`, dẫn truyện, lệnh `> name args :: text`, lựa chọn `*` / `+`.
  - Biến / điều kiện của ink, hàm EXTERNAL để đọc / đổi trạng thái game.
  - Hàm hỏi được bind lookahead-safe, hàm đổi thì không.
- **StorySpec.ts**: hợp đồng chung giữa game và bộ kiểm tra. Gồm danh sách EXTERNAL (kiểu tham số), lệnh sân
  khấu (kiểu tham số, tùy chọn), tên tư thế / âm thanh / nhạc / FX, cách tách dòng và ngôn ngữ điều kiện của
  Cast / World (`flag:x`, `!member:mira`, `step:main>=3`...).
- **Quests.json**: flag (kèm mô tả), nhiệm vụ.
  - Mỗi nhiệm vụ: tiêu đề, người giao, các bước (chữ, mục tiêu items / defeats), phần thưởng.
  - Journal đọc trực tiếp từ file này.
- **Cast.json**: người nói (tên, chân dung) và điều kiện ẩn / hiện NPC.
- **World.json**: tên vùng, chướng ngại theo điều kiện, credits.
- **Tools~/story.mjs**: biên dịch + kiểm tra mọi tham chiếu và chạy thử mọi knot (xem README).
  - Có test "English only" cho mọi chữ người chơi thấy.

## Kiến trúc code (Assets/Game/Scripts)

| File | Vai trò |
|---|---|
| `GameManager.ts` | Vòng game: tiêu đề, khám phá, NPC / rương / đền / trigger, quái lang thang, chế độ, HUD, lưu / tải |
| `Battle.ts` | Trận theo lượt (BattleHost = GameManager) |
| `StoryRunner.ts` / `StorySpec.ts` / `Quests.ts` | Chạy ink, lệnh sân khấu, nhiệm vụ |
| `Sky.ts` | Logic đồng hồ + thời tiết, không import engine (test được trong Node) |
| `Atmosphere.ts` | Áp đồng hồ / thời tiết lên scene: mặt trời, ambient, sương, Volume, đèn, mưa, sấm, âm nền |
| `PixelActor.ts` | Sprite billboard: frame, hướng, tư thế, flash, tint, bóng (quad sinh đôi + blob) |
| `Fx.ts` | Pool particle FX, môi trường đi theo nhóm (ngày / đêm) |
| `Ui.ts` / `Menus.ts` | UI Toolkit (HTML / CSS trong Shadow DOM): hộp thoại, danh sách, menu, cửa hàng, ô lưu |
| `Audio.ts` | Nhạc + tiếng động sinh bằng Web Audio, âm nền thời tiết |
| `CameraRig.ts` / `PlayerController.ts` / `World.ts` / `Entities.ts` | Camera, điều khiển, lưới đi / độ cao / vùng, component NPC / rương / trigger |
| `State.ts` / `Data.ts` | Trạng thái lưu, dữ liệu nhân vật / kỹ năng / quái / đồ |
| `Controls.ts` | Hành động + binding bàn phím / tay cầm (com.pia.inputsystem), đổi phím, tên phím cho gợi ý UI |
| `Touch.ts` | Điều khiển cảm ứng: cần analog + nút trên một Gamepad ảo |
| `Achievements.ts` | Thành tựu: chỉ số (`statOf`), mở khóa, lưu trong PlayerPrefs |
| `MapView.ts` | Ảnh bản đồ vẽ từ terrain, minimap, bản đồ thế giới + dấu |
| `Life.ts` / `Seasons.ts` | Lịch, mùa, lịch dân làng, câu cá, rèn, món ăn (không import engine, test trong Node) / áp mùa + ướt + tuyết lên terrain, cỏ, lá |
| `QuestGuide.ts` / `GuidePath.ts` | Dải sáng chỉ đường: mesh dải sáng + cột sáng; tìm đường A* (không import engine, test được trong Node) |
