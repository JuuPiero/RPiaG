# Engine notes (PiaEngine)

Issues found while building Cloudvale. The game never patches the engine: each item says what the game does
instead. Status as of PiaEngine `1aa18ef`.

## 1. Surface-shader `clip()` ignored by the shadow pass — FIXED in 1aa18ef

- **What:** a lit `surf` shader that discards pixels with `clip()` (alpha-tested sprites) cast the shadow of the
  whole quad: every character threw a rectangle on the ground.
- **Repro (before the fix):** a Quad with a `Lighting Lambert` surface shader doing `clip(tex.a - 0.5)`, Cast
  Shadows on, sun at 45°: the shadow is a full rectangle.
- **Fix in the engine:** surface shaders' `clip()` / `discard` and `VERTEXPROGRAM` displacement now apply in the
  shadow pass (like Unity's `addshadow`), for plain meshes, instanced batches and `Graphics.drawMesh`. Not
  covered: unlit `threeProgram` shaders and terrain tree parts.
- **What the game does:** `PixelActor` gives every sprite an invisible twin quad, `ShadowCaster`, that only casts
  shadows. It uses the built-in `Unlit/Cutout` material (alpha 0 in the colour pass, alpha-tested in the shadow
  pass), copies the sprite frame, and is turned to face the sun's yaw each frame.
  - The game keeps this twin on purpose, even now that the sprite could cast its own shadow. The sprite quad
    faces the camera, so its own shadow would be thin whenever the sun is to the side. Its `_Lift` vertex pull
    would also move that shadow.
  - The twin always shows a full-width silhouette.
  - The soft contact blob under the feet (`BlobShadow.shader`) stays too.

## 2. Untyped empty array script fields were not deserialized — FIXED in 1aa18ef

- **What:** a script field declared `spriteIds: string[] = []` without `@field` was saved by the editor but came
  back empty in Play mode / builds. `PixelActor.materials` was empty, so every monster drew the hero sheet.
- **Fix in the engine:** `string[]` / `number[]` / `boolean[]` / `Array<T>` / `readonly T[]` script fields with an
  empty default now serialize everywhere (engine / package code still needs `@field({ type: ['string'] })`).
- **What the game does:** sprite materials are found by name (`Sprite_<sheet>` → sheet id) in
  `GameManager.awake`. That still works, and nothing in the game needs the field any more.

## 3. Console noise (open)

- `GL_INVALID_VALUE: glGetProgramiv` warnings appear in the editor console while the scene's shaders link
  (the async shader compilation of editor views, it seems). They are harmless: nothing is drawn wrong.
- `Texture marked for update but no image data found` appears a few times right after the scene opens. It is
  probably from three.js texture clones per tiling / offset (`loadTexture` cache per (url, st)) made before the
  image arrived. Harmless.

## 4. Limits worked around (open, feature requests)

- **Wet ground in the rain:** there is no global shader keyword or global float that every built-in / surface
  material reads. "Wet" would need a `_Wetness` global in each terrain / prop shader. Instead, the rain dims the
  sun, flattens the shadows, desaturates and cools the grade (Atmosphere.ts), and adds rain streaks + splash rings.
- **Rain particles:** the rain follows the player as one world-space Box emitter (stretched billboards), with
  its rate set every frame through `emission.rateOverTime.constantMax`. This works fine; this is only a note
  that there is no GPU / camera-local weather system.
