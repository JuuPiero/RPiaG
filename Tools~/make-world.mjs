// Generates the world of "Cloudvale" (Thung Lũng Cloudvale): textures, shaders, materials, models, the Terrain Data
// (heights, splat, trees, grass), the walk / region grid read by the game, and the scene with every prop, NPC,
// chest, save shrine, enemy spawn and story trigger.
//   node "Tools~/make-world.mjs" [--quick]
// Deterministic (GUIDs from file paths). Run make-sprites.mjs first (the scene references the sprite sheets).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { writeGLB } from './lib/glb.mjs';
import { fbm, ridged, rng, clamp, mix, smooth } from './lib/noise.mjs';
import { Img } from './lib/textures.mjs';
import * as P from './lib/whpaint.mjs';
import * as WM from './lib/whmodels.mjs';
import * as V from './lib/village.mjs';
import { buildAreas } from './lib/areas.mjs';

const quick = process.argv.includes('--quick');
const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const root = path.join(projectDir, 'Assets/Game');
const guidOf = (rel) => crypto.createHash('md5').update(`cloudvale:${rel}`).digest('hex');
/** A hand-written data file (Data/*.json): its meta gets the generator's GUID. */
const dataFileGuid = (rel) => {
  const g = guidOf(rel);
  fs.writeFileSync(path.join(root, `${rel}.meta`), JSON.stringify({ guid: g, importer: {} }, null, 2) + '\n');
  return g;
};
const writeMeta = (file, guid, importer = {}) => fs.writeFileSync(`${file}.meta`, JSON.stringify({ guid, importer }, null, 2) + '\n');
const put = (rel, data, importer) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  writeMeta(file, guidOf(rel), importer);
  return guidOf(rel);
};
const putJson = (rel, obj) => put(rel, JSON.stringify(obj, null, 2) + '\n');
const putPng = async (rel, img, importer) => {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  await img.png(file);
  writeMeta(file, guidOf(rel), importer);
  return guidOf(rel);
};
const artGuid = (rel) => crypto.createHash('md5').update(`cloudvale:Art/${rel}`).digest('hex');
const t0 = Date.now();
const log = (...a) => console.log(`[${((Date.now() - t0) / 1000).toFixed(1)}s]`, ...a);

// ---------------------------------------------------------------- light
const SUN_PITCH = -42, SUN_YAW = -34;
const sunFrom = (() => {
  const p = (SUN_PITCH * Math.PI) / 180, y = (SUN_YAW * Math.PI) / 180;
  return [-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p)].map((v) => -v);
})();

// ---------------------------------------------------------------- textures
const raw = { sRGB: false, filterMode: 'Bilinear', generateMipMaps: false, wrapMode: 'Clamp' };
const rampGuid = await putPng('World/Textures/SoftRamp.png', P.ramp([[0, 0.18], [0.42, 0.55], [0.62, 1]], 0.16), raw);
const foliageRampGuid = await putPng('World/Textures/FoliageRamp.png', P.ramp([[0, 0.22], [0.45, 0.6], [0.62, 1]], 0.12), raw);
const paintGuid = await putPng('World/Textures/PaintNoise.png', P.paintNoise(), { sRGB: false, wrapMode: 'Repeat' });
const foliageGuid = await putPng('World/Textures/Foliage.png', P.foliageAtlas(), { wrapMode: 'Clamp' });
const barkGuid = await putPng('World/Textures/Bark.png', P.barkPaint(), { wrapMode: 'Repeat' });

/** Cobblestones: rounded stones of varied warm greys in mortar (tileable). */
function cobble(seed = 501, size = 512) {
  const R = rng(seed);
  const img = new Img(size, size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) img.set(x, y, 0.36, 0.33, 0.28, 1);
  const cells = 13;
  for (let j = 0; j < cells; j++)
    for (let i = 0; i < cells; i++) {
      const cx = ((i + 0.5 + (R() - 0.5) * 0.4 + (j % 2) * 0.5) / cells) * size, cy = ((j + 0.5 + (R() - 0.5) * 0.3) / cells) * size;
      const rx = (size / cells) * (0.42 + R() * 0.1), ry = (size / cells) * (0.4 + R() * 0.1);
      const tone = 0.52 + R() * 0.22, warm = R() * 0.06;
      for (let y = Math.floor(cy - ry - 2); y <= cy + ry + 2; y++)
        for (let x = Math.floor(cx - rx - 2); x <= cx + rx + 2; x++) {
          const nx = (x + 0.5 - cx) / rx, ny = (y + 0.5 - cy) / ry;
          const d = nx * nx + ny * ny;
          if (d > 1) continue;
          const lit = 1 + (-nx * 0.3 - ny * 0.35) * 0.35 + (fbm(x / 9, y / 9, { seed: seed + 3, octaves: 3 }) - 0.5) * 0.25;
          const edge = clamp((1 - d) * 4);
          const v = tone * lit;
          img.blend(((x % size) + size) % size, ((y % size) + size) % size, v + warm, v * 0.97 + warm * 0.5, v * 0.9, edge);
        }
    }
  // moss in the cracks
  for (let k = 0; k < 900; k++) img.disc(R() * size, R() * size, 1 + R() * 1.5, 0.3, 0.42, 0.2, 0.25, true);
  return img;
}
const sandGround = () => {
  const img = P.pathGround();
  for (let i = 0; i < img.w * img.h; i++) {
    img.d[i * 4] = img.d[i * 4] * 0.92 + 0.06;
    img.d[i * 4 + 1] = img.d[i * 4 + 1] * 0.9 + 0.06;
    img.d[i * 4 + 2] = img.d[i * 4 + 2] * 0.88 + 0.05;
  }
  return img;
};
const forestFloor = () => {
  const img = P.lushGrass();
  for (let i = 0; i < img.w * img.h; i++) {
    img.d[i * 4] *= 0.82;
    img.d[i * 4 + 1] *= 0.86;
    img.d[i * 4 + 2] *= 0.8;
  }
  return img;
};
const grounds = [
  ['Meadow', P.meadowGrass, [8, 8]],
  ['LushGrass', P.lushGrass, [7, 7]],
  ['Path', P.pathGround, [4.5, 4.5]],
  ['Cliff', P.cliffGround, [9, 9]],
  ['Cobble', cobble, [4, 4]],
  ['Sand', sandGround, [5, 5]],
  ['ForestFloor', forestFloor, [6, 6]],
];
const layerGuids = [];
for (const [name, make, tile] of grounds) {
  const d = await putPng(`World/Textures/${name}.png`, make(), { wrapMode: 'Repeat' });
  layerGuids.push(putJson(`World/Terrain/${name}.asset.json`, { version: 1, type: 'TerrainLayer', data: { diffuseTexture: d, normalScale: 1, tileSize: tile, tileOffset: [0, 0], diffuseRemapMax: [1, 1, 1, 1], metallic: 0, smoothness: 0 } }));
}
const grassTall = await putPng('World/Textures/GrassTall.png', P.grassCard(11, { blades: 26, tall: 1 }));
const grassShort = await putPng('World/Textures/GrassShort.png', P.grassCard(29, { blades: 30, tall: 0.6 }));
const flowersWarm = await putPng('World/Textures/FlowersWarm.png', P.grassCard(37, { blades: 14, tall: 0.75, flowers: [[1, 1, 0.97], [1, 0.84, 0.3], [1, 0.6, 0.3]] }));
const flowersCool = await putPng('World/Textures/FlowersCool.png', P.grassCard(41, { blades: 14, tall: 0.75, flowers: [[0.95, 0.6, 0.78], [0.62, 0.66, 0.98], [1, 0.98, 1]] }));
const reeds = await putPng('World/Textures/Reeds.png', P.reedCard(43));
const skyTex = await putPng('World/Textures/Sky.png', P.skyPanorama(quick ? 1024 : 2048, quick ? 512 : 1024, sunFrom), { wrapMode: 'Repeat', generateMipMaps: false });
/** Soft round blob (shadow under actors). */
const blob = (() => {
  const img = new Img(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const d = Math.hypot(x + 0.5 - 32, y + 0.5 - 32) / 30;
    img.set(x, y, 0, 0, 0, clamp(1 - d * d) * 0.85);
  }
  return img;
})();
const blobGuid = await putPng('World/Textures/Blob.png', blob, { wrapMode: 'Clamp' });
const waterNoiseGuid = await putPng('World/Textures/WaterNoise.png', P.waterNoise(), { sRGB: false, wrapMode: 'Repeat' });

// particle textures (white, tinted by the particle colors): soft glow, 4-point star, ember, leaf, petal, smoke, ring
const fxTex = async (name, size, fn) => {
  const img = new Img(size, size);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size * 2 - 1, v = (y + 0.5) / size * 2 - 1;
      const [r, g, b, a] = fn(u, v);
      img.set(x, y, r, g, b, clamp(a));
    }
  return putPng(`World/Textures/FX/${name}.png`, img, { wrapMode: 'Clamp' });
};
const FXT = {
  // a rain streak: U runs along the direction of travel in stretched particles
  streak: await fxTex('Streak', 32, (u, v) => [1, 1, 1, Math.exp(-v * v * 10) * clamp(1.15 - Math.abs(u)) * 0.95]),
  glow: await fxTex('Glow', 64, (u, v) => { const d = Math.hypot(u, v); return [1, 1, 1, Math.pow(clamp(1 - d), 2.2)]; }),
  star: await fxTex('Star', 64, (u, v) => {
    const d = Math.hypot(u, v);
    const rays = Math.max(Math.exp(-Math.abs(u) * 26) * clamp(1 - Math.abs(v)), Math.exp(-Math.abs(v) * 26) * clamp(1 - Math.abs(u)));
    const diag = Math.max(Math.exp(-Math.abs(u - v) * 30), Math.exp(-Math.abs(u + v) * 30)) * clamp(1 - d * 1.6) * 0.5;
    return [1, 1, 1, Math.max(Math.pow(clamp(1 - d * 2.2), 2), rays, diag)];
  }),
  ember: await fxTex('Ember', 32, (u, v) => { const d = Math.hypot(u, v); return [1, 1, 1, clamp(1 - d * 1.15) ** 1.2 + (d < 0.35 ? 0.4 : 0)]; }),
  leaf: await fxTex('Leaf', 32, (u, v) => {
    const a = Math.atan2(v, u), lu = (u + v) * 0.7071, lv = (v - u) * 0.7071;
    const inside = (lu * lu) / 0.8 + (lv * lv) / 0.18 < 1;
    const vein = Math.abs(lv) < 0.05 ? 0.75 : 1;
    const shade = 0.8 + 0.2 * (1 - Math.abs(lv) * 2);
    return [shade * vein, shade * vein, shade * vein, inside ? 1 : 0, a];
  }),
  petal: await fxTex('Petal', 32, (u, v) => { const e = (u * u) / 0.5 + ((v + 0.15) ** 2) / 0.8; return [1, 1, 1, e < 1 ? 1 - Math.max(0, e - 0.8) * 5 : 0]; }),
  smoke: await fxTex('Smoke', 64, (u, v) => {
    const d = Math.hypot(u, v), n = fbm(u * 2.5 + 4, v * 2.5 + 7, { seed: 61, octaves: 4 });
    return [1, 1, 1, clamp((1 - d) * 1.4) ** 1.5 * clamp(n * 1.6 - 0.2)];
  }),
  ring: await fxTex('Ring', 64, (u, v) => { const d = Math.hypot(u, v); return [1, 1, 1, Math.exp(-((d - 0.78) ** 2) / 0.004)]; }),
};
// heraldic banners: Thornbury (crimson field, gold border, a golden lantern) and the Lamplighters' Order
// (deep blue field, silver border, a silver flame) — painted, with cloth folds
const bannerTex = (seed, field, border, emblem, kind) => {
  const Wb = 128, Hb = 256;
  const img = new Img(Wb, Hb);
  for (let y = 0; y < Hb; y++)
    for (let x = 0; x < Wb; x++) {
      const u = x / Wb, v = y / Hb;
      const fold = 0.88 + 0.12 * Math.sin(u * Math.PI * 6 + fbm(u * 3, v * 2, { seed, octaves: 2 }) * 3);
      const weave = 0.96 + 0.04 * ((x + y) % 2);
      const b = u < 0.08 || u > 0.92 || v < 0.05 || (v > 0.74 && Math.abs(u - 0.5) * 2 > (1 - (v - 0.74) / 0.26) * 1.02 - 0.09);
      let c = b ? border : field;
      // emblem: centre at (0.5, 0.4)
      const ex = (u - 0.5) / 0.3, ey = (v - 0.4) / 0.3;
      let e = false;
      if (kind === 'lantern') {
        e = (Math.abs(ex) < 0.42 && ey > -0.5 && ey < 0.55 && !(Math.abs(ex) < 0.26 && ey > -0.3 && ey < 0.4)) || (Math.abs(ex) < 0.6 && Math.abs(ey + 0.6) < 0.08) || (Math.abs(ex) < 0.12 && ey < -0.66 && ey > -0.85) || Math.hypot(ex, ey * 0.8 - 0.05) < 0.16;
      } else {
        const fy = ey + 0.1, w = 0.5 * (1 - Math.max(0, -fy) / 0.9) * Math.sqrt(clamp(1 - Math.max(0, fy) / 0.55));
        e = fy > -0.9 && fy < 0.55 && Math.abs(ex + Math.sin(fy * 5) * 0.06 * (fy < 0 ? 1 : 0)) < w && !(Math.abs(ex) < w * 0.4 && fy > 0 && fy < 0.35);
        e = e || (Math.abs(ey - 0.68) < 0.06 && Math.abs(ex) < 0.55);
      }
      if (e) c = border;
      img.set(x, y, c[0] * fold * weave, c[1] * fold * weave, c[2] * fold * weave, 1);
    }
  return img;
};
const bannerRedTex = await putPng('World/Textures/Banner Thornbury.png', bannerTex(5, [0.62, 0.1, 0.1], [0.98, 0.76, 0.28], null, 'lantern'));
const bannerBlueTex = await putPng('World/Textures/Banner Lamplighters.png', bannerTex(9, [0.12, 0.2, 0.52], [0.86, 0.88, 0.95], null, 'flame'));
log('textures');

// ---------------------------------------------------------------- shaders
const shader = (rel, src) => put(rel, src);
const toonShader = shader(
  'World/Shaders/Painted.shader',
  `Shader "Cloudvale/Painted" {
  Properties {
    _Color ("Color", Color) = (1, 1, 1, 1)
    _MainTex ("Texture", 2D) = "white" {}
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
    _PaintTex ("Paint Noise", 2D) = "gray" {}
    _PaintScale ("Paint Scale (1/m)", Float) = 0.45
    _PaintAmount ("Paint Amount", Range(0, 0.5)) = 0.14
    _RimColor ("Rim Color", Color) = (1, 0.92, 0.75, 1)
    _Rim ("Rim", Range(0, 1)) = 0.25
    [HDR] _EmissionColor ("Emission", Color) = (0, 0, 0, 1)
  }
  Pipeline 3D
  Lighting Toon
  GLSLPROGRAM
  // Soft cel shading (a wide ramp: almost Lambert), colors broken up by a world-space paint noise, warm rim.
  // Globals of Scripts/Seasons.ts: _Wetness (rain) darkens, adds a cool sky sheen on faces turned up and puddles where
  // the paint noise is low; _Snow (snow cover) whitens faces turned up, its edge broken by the paint noise.
  uniform float _Wetness;
  uniform float _Snow;
  void surf(Input IN, inout SurfaceOutput o) {
    vec4 c = mainTex(IN.uv) * _Color;
    vec3 n = normalize(IN.worldNormal);
    vec3 a = abs(n);
    vec2 p = a.y > max(a.x, a.z) ? IN.worldPos.xz : (a.x > a.z ? IN.worldPos.zy : IN.worldPos.xy);
    float pn = texture2D(_PaintTex, p * _PaintScale).r;
    c.rgb *= 1.0 + (pn - 0.5) * 2.0 * _PaintAmount;
    float up = max(n.y, 0.0);
    float wet = _Wetness * (0.5 + 0.5 * up);
    float puddle = _Wetness * smoothstep(0.36, 0.3, pn) * smoothstep(0.8, 0.95, up);
    c.rgb *= 1.0 - 0.3 * wet - 0.25 * puddle;
    float snow = smoothstep(0.35, 0.7, up + (pn - 0.5) * 0.5) * clamp(_Snow * 1.5 - (1.0 - pn) * 0.5, 0.0, 1.0);
    c.rgb = mix(c.rgb, vec3(0.92, 0.95, 1.0), snow);
    o.Albedo = c.rgb;
    o.Alpha = c.a;
    vec3 l = normalize(_WorldSpaceLightPos0.xyz);
    float rim = pow(1.0 - max(dot(IN.viewDir, n), 0.0), 3.0) * max(dot(n, l), 0.0);
    float fres = pow(1.0 - max(dot(IN.viewDir, n), 0.0), 4.0);
    o.Emission = _RimColor.rgb * c.rgb * rim * _Rim + _EmissionColor.rgb + vec3(0.42, 0.5, 0.62) * (fres * wet * up * 0.35 + puddle * (0.12 + fres * 0.5));
  }
  ENDGLSL
}
`,
);
const thatchShader = shader(
  'World/Shaders/Thatch.shader',
  `Shader "Cloudvale/Thatch" {
  Properties {
    _Color ("Straw", Color) = (0.78, 0.62, 0.36, 1)
    _Dark ("Straw Dark", Color) = (0.48, 0.36, 0.2, 1)
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
    _PaintTex ("Paint Noise", 2D) = "gray" {}
  }
  Pipeline 3D
  Lighting Toon
  GLSLPROGRAM
  // Straw: streaks running down the roof (uv.y = down the slope), rows of bundles, darker under the eaves.
  uniform float _Wetness;
  uniform float _Snow;
  void surf(Input IN, inout SurfaceOutput o) {
    vec2 uv = IN.uv;
    float streak = texture2D(_PaintTex, vec2(uv.x * 3.1, uv.y * 0.35)).r;
    float fine = texture2D(_PaintTex, vec2(uv.x * 11.0, uv.y * 0.9 + 0.3)).r;
    float rows = smoothstep(0.15, 0.6, fract(uv.y * 1.6 + streak * 0.3));
    float k = clamp(streak * 0.55 + fine * 0.45, 0.0, 1.0) * mix(0.7, 1.0, rows);
    vec3 c = mix(_Dark.rgb, _Color.rgb, k);
    c *= mix(0.78, 1.05, smoothstep(0.0, 0.45, IN.uv2.x) * smoothstep(1.0, 0.55, IN.uv2.x) + 0.25);
    // soaked straw (rain): darker and browner; snow lies on the slopes, thinner on the streaks
    c *= mix(vec3(1.0), vec3(0.62, 0.6, 0.56), _Wetness);
    float up = normalize(IN.worldNormal).y;
    float snow = smoothstep(0.15, 0.45, up) * clamp(_Snow * 1.5 - streak * 0.5, 0.0, 1.0);
    c = mix(c, vec3(0.9, 0.93, 0.98), snow);
    o.Albedo = c;
    o.Alpha = 1.0;
  }
  ENDGLSL
}
`,
);
const foliageShader = shader(
  'World/Shaders/Foliage.shader',
  `Shader "Cloudvale/Foliage" {
  Properties {
    _MainTex ("Leaves (atlas)", 2D) = "white" {}
    _Color ("Color", Color) = (1, 1, 1, 1)
    _TopColor ("Top Tint", Color) = (1.12, 1.06, 0.72, 1)
    _BottomColor ("Bottom Tint", Color) = (0.56, 0.7, 0.72, 1)
    _Variation ("Clump Variation", Range(0, 0.5)) = 0.16
    _Cutoff ("Alpha Cutoff", Range(0, 1)) = 0.5
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
    _RimColor ("Rim Color", Color) = (1, 0.92, 0.6, 1)
    _Rim ("Rim", Range(0, 1)) = 0.45
    _Sway ("Wind Sway", Range(0, 0.1)) = 0.018
    _SwayFrom ("Sway Start Height", Float) = 1
    _SwaySpeed ("Sway Speed", Float) = 1.1
  }
  Pipeline 3D
  Lighting Toon
  GLSLPROGRAM
  uniform float _Wetness;
  uniform float _Snow;
  void surf(Input IN, inout SurfaceOutput o) {
    vec4 c = mainTex(IN.uv);
    clip(c.a - _Cutoff);
    vec3 tint = mix(_BottomColor.rgb, _TopColor.rgb, smoothstep(0.0, 1.0, IN.uv2.x));
    tint *= 1.0 + (IN.uv2.y - 0.5) * 2.0 * _Variation;
    o.Albedo = c.rgb * _Color.rgb * tint * (1.0 - 0.18 * _Wetness);
    // snow caps on the upper clumps (uv2.x = height in the crown)
    float cap = smoothstep(0.1, 0.6, normalize(IN.worldNormal).y * 0.6 + IN.uv2.x * 0.7 - 0.25 + (c.g - 0.4) * 0.4);
    o.Albedo = mix(o.Albedo, vec3(0.88, 0.92, 0.98), cap * clamp(_Snow * 1.3, 0.0, 0.9));
    o.Alpha = c.a;
    vec3 n = normalize(IN.worldNormal);
    vec3 l = normalize(_WorldSpaceLightPos0.xyz);
    float rim = pow(1.0 - max(dot(IN.viewDir, n), 0.0), 2.5) * max(dot(n, l), 0.0);
    o.Emission = _RimColor.rgb * o.Albedo * rim * _Rim;
  }
  ENDGLSL
  VERTEXPROGRAM
  vec3 vert(vec3 position, vec3 normal) {
    vec3 o = vec3(0.0);
  #ifdef USE_INSTANCING
    o = instanceMatrix[3].xyz;
  #endif
    float t = _Time.y * _SwaySpeed + o.x * 0.13 + o.z * 0.09;
    float h = max(position.y - _SwayFrom, 0.0);
    float sway = (sin(t) * 0.7 + sin(t * 2.31 + 1.7) * 0.3) * h * _Sway;
    float flutter = sin(_Time.y * 5.3 + dot(position, vec3(2.1, 1.3, 1.7))) * 0.03 * min(h, 1.0);
    return position + vec3(sway + flutter, flutter * 0.5, sway * 0.45 - flutter);
  }
  ENDVERTEX
}
`,
);
const spriteShader = shader(
  'World/Shaders/PixelSprite.shader',
  `Shader "Cloudvale/Pixel Sprite" {
  Properties {
    _MainTex ("Sheet", 2D) = "white" {}
    _Frame ("Frame (u, v, w, h)", Vector) = (0, 0, 1, 1)
    _Color ("Tint", Color) = (1, 1, 1, 1)
    _Flash ("Flash", Range(0, 1)) = 0
    _FlashColor ("Flash Color", Color) = (1, 1, 1, 1)
    _SelfLight ("Self Light", Range(0, 1)) = 0.42
    _Cutoff ("Alpha Cutoff", Range(0, 1)) = 0.5
    _FlipX ("Flip X", Float) = 0
    _Lift ("Pull Toward Camera", Float) = 0.7
  }
  Pipeline 3D
  Lighting Lambert
  Cull Off
  GLSLPROGRAM
  // A pixel-art character on a billboard quad: one frame of the sheet (point filtered), alpha-tested, lit by the
  // sun (receives tree / roof shadows) with a little self light so the sprites stay readable in the shade.
  void surf(Input IN, inout SurfaceOutput o) {
    vec2 uv = IN.uv;
    if (_FlipX > 0.5) uv.x = 1.0 - uv.x;
    vec4 c = texture2D(_MainTex, _Frame.xy + uv * _Frame.zw) * _Color;
    clip(c.a - _Cutoff);
    vec3 base = mix(c.rgb, _FlashColor.rgb, _Flash);
    o.Albedo = base * 0.85;
    o.WorldNormal = normalize(vec3(0.0, 0.55, 0.0) + normalize(IN.viewDir));
    o.Emission = base * _SelfLight + _FlashColor.rgb * _Flash * 0.6;
    o.Alpha = 1.0;
  }
  ENDGLSL
  VERTEXPROGRAM
  // pulled toward the camera (depth only, the projection keeps its place on screen up to perspective): the feet
  // stay above the grass blades and in front of the contact shadow, which is pulled less
  vec3 vert(vec3 position, vec3 normal) {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    w += normalize(cameraPosition - w) * _Lift;
    return (inverse(modelMatrix) * vec4(w, 1.0)).xyz;
  }
  ENDVERTEX
}
`,
);
const blobShader = shader(
  'World/Shaders/BlobShadow.shader',
  `Shader "Cloudvale/Blob Shadow" {
  Properties {
    _MainTex ("Blob", 2D) = "white" {}
    _Color ("Color", Color) = (0.1, 0.08, 0.12, 0.55)
    _Lift ("Pull Toward Camera", Float) = 0.4
  }
  Pipeline 3D
  Blend Alpha
  ZWrite Off
  Queue Transparent-10
  Offset -1, -1
  GLSLPROGRAM
  // Soft contact shadow under a character's feet (the sun shadow comes from the actor's ShadowCaster quad).
  vec4 frag(vec2 uv) { vec4 t = mainTex(uv); return vec4(_Color.rgb, t.a * _Color.a); }
  ENDGLSL
  VERTEXPROGRAM
  // pulled a little toward the camera so the grass blades around the feet don't swallow it
  vec3 vert(vec3 position, vec3 normal) {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    w += normalize(cameraPosition - w) * _Lift;
    return (inverse(modelMatrix) * vec4(w, 1.0)).xyz;
  }
  ENDVERTEX
}
`,
);
const glowShader = shader(
  'World/Shaders/Glow.shader',
  `Shader "Cloudvale/Glow" {
  Properties {
    [HDR] _Color ("Color", Color) = (2.4, 1.6, 0.7, 1)
    _Pulse ("Pulse", Range(0, 1)) = 0.15
  }
  Pipeline 3D
  GLSLPROGRAM
  // Unlit HDR glow (lantern cores, embers): bloom makes the halo.
  vec4 frag(vec2 uv) {
    float p = 1.0 + sin(_Time.y * 2.3 + vWorldPos.x * 0.7) * _Pulse;
    return vec4(_Color.rgb * p, 1.0);
  }
  ENDGLSL
}
`,
);
const tiltShader = shader(
  'World/Shaders/TiltShift.shader',
  `Shader "Cloudvale/Tilt Shift" {
  Properties {
    _MainTex ("Image", 2D) = "white" {}
    _Center ("Focus Center (0..1, from the bottom)", Range(0, 1)) = 0.45
    _Band ("Focus Band", Range(0, 1)) = 0.2
    _Blur ("Blur (px)", Range(0, 8)) = 3.5
    _Warmth ("Warm Glow", Range(0, 1)) = 0.12
  }
  Pipeline 3D
  ZWrite Off
  GLSLPROGRAM
  // The diorama look: the image sharp in a horizontal band around the party, blurred above and below (a
  // golden-angle disc blur growing with the distance from the band); a faint warm lift in the highlights.
  vec4 frag(vec2 uv) {
    vec2 px = 1.0 / _ScreenParams.xy;
    float d = max(abs(uv.y - _Center) - _Band, 0.0) / max(1.0 - _Band, 0.001);
    float r = smoothstep(0.0, 0.8, d) * _Blur;
    vec3 acc = mainTex(uv).rgb;
    float w = 1.0;
    if (r > 0.25) {
      for (int i = 1; i < 20; i++) {
        float fi = float(i);
        float a = fi * 2.39996;
        float rr = sqrt(fi / 19.0) * r;
        acc += mainTex(uv + vec2(cos(a), sin(a)) * rr * px).rgb;
        w += 1.0;
      }
    }
    vec3 c = acc / w;
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c += vec3(1.0, 0.72, 0.42) * smoothstep(0.55, 1.0, l) * _Warmth;
    return vec4(c, 1.0);
  }
  ENDGLSL
}
`,
);
const waterShader = shader(
  'World/Shaders/River.shader',
  `Shader "Cloudvale/River" {
  Properties {
    _ShallowColor ("Shallow Color", Color) = (0.3, 0.62, 0.6, 1)
    _DeepColor ("Deep Color", Color) = (0.1, 0.3, 0.46, 1)
    _DepthRange ("Depth Range (m)", Float) = 1.4
    _SkyColor ("Reflected Sky", Color) = (0.62, 0.78, 0.92, 1)
    _Reflect ("Reflection", Range(0, 1)) = 0.35
    _FoamColor ("Foam Color", Color) = (0.95, 0.97, 0.96, 1)
    _FoamDepth ("Foam Depth (m)", Range(0, 0.5)) = 0.12
    _NoiseTex ("Noise", 2D) = "gray" {}
    _NoiseScale ("Noise Scale (1/m)", Float) = 0.08
    _Flow ("Flow (m/s along x)", Float) = 0.6
    [NoScaleOffset] _Ramp ("Ramp", 2D) = "white" {}
  }
  Pipeline 3D
  Lighting Toon
  Blend Alpha
  ZWrite Off
  Queue Transparent
  GLSLPROGRAM
  // River on a flat strip: uv2.x = water depth at the vertex. Color by depth, drifting streaks along the flow,
  // shore foam, sky reflection at grazing angles; receives the shadows of trees and the bridge.
  void surf(Input IN, inout SurfaceOutput o) {
    float t = _Time.y;
    vec2 p = IN.worldPos.xz * _NoiseScale;
    vec4 a = texture2D(_NoiseTex, p * vec2(0.5, 1.4) + vec2(t * _Flow * _NoiseScale, 0.0));
    vec4 b = texture2D(_NoiseTex, p * vec2(0.8, 1.9) + vec2(t * _Flow * _NoiseScale * 1.6, 0.37));
    float depth = IN.uv2.x;
    float dd = clamp(depth / _DepthRange + (a.r - 0.5) * 0.25, 0.0, 1.0);
    vec3 col = mix(_ShallowColor.rgb, _DeepColor.rgb, smoothstep(0.0, 1.0, dd));
    vec3 v = normalize(IN.viewDir);
    float f = 1.0 - clamp(v.y, 0.0, 1.0);
    col = mix(col, _SkyColor.rgb, smoothstep(0.55, 0.9, f) * _Reflect);
    float g = a.g - b.g;
    float streak = (1.0 - smoothstep(0.01, 0.01 + fwidth(g) * 1.5, abs(g))) * smoothstep(0.45, 0.6, b.r) * 0.8;
    float edge = 1.0 - smoothstep(_FoamDepth - 0.02, _FoamDepth + 0.03, depth + (b.g - 0.5) * 0.1);
    float foam = max(edge, streak);
    o.Albedo = mix(col, _FoamColor.rgb, foam);
    o.Alpha = max(mix(0.55, 0.92, smoothstep(0.0, 0.8, depth)), foam);
  }
  ENDGLSL
}
`,
);
log('shaders');

const bannerShader = shader(
  'World/Shaders/Banner.shader',
  `Shader "Cloudvale/Banner" {
  Properties {
    _MainTex ("Heraldry", 2D) = "white" {}
    _Color ("Color", Color) = (1, 1, 1, 1)
    _Wave ("Wave", Range(0, 0.3)) = 0.12
    _Top ("Crossbar Height (object)", Float) = 4.4
  }
  Pipeline 3D
  Lighting Lambert
  Cull Off
  GLSLPROGRAM
  // Painted cloth: the heraldry texture, a soft sheen on the folds.
  void surf(Input IN, inout SurfaceOutput o) {
    vec4 c = mainTex(IN.uv) * _Color;
    o.Albedo = c.rgb;
    o.Alpha = 1.0;
    o.Emission = c.rgb * 0.12;
  }
  ENDGLSL
  VERTEXPROGRAM
  // the cloth hangs from the crossbar: the lower, the more it waves in the wind
  vec3 vert(vec3 position, vec3 normal) {
    float h = clamp((_Top - position.y) / 2.4, 0.0, 1.0);
    float t = _Time.y * 2.1 + position.y * 1.7 + position.x * 0.8;
    float w = (sin(t) * 0.65 + sin(t * 2.37 + 1.3) * 0.35) * h * h * _Wave;
    return position + vec3(w * 0.25, 0.0, w);
  }
  ENDVERTEX
}
`,
);
const guideShader = shader(
  'World/Shaders/QuestGuide.shader',
  `Shader "Cloudvale/Quest Guide" {
  Properties {
    [HDR] _Color ("Color", Color) = (2.2, 1.35, 0.5, 1)
    [HDR] _CoreColor ("Core", Color) = (3.2, 2.5, 1.4, 1)
    _Speed ("Flow Speed (m/s)", Float) = 2.4
    _Spacing ("Pulse Spacing (m)", Float) = 2.6
    _Lift ("Pull Toward Camera", Float) = 0.55
  }
  Pipeline 3D
  Blend SrcAlpha One
  ZWrite Off
  Cull Off
  Fog Off
  Queue Transparent+20
  GLSLPROGRAM
  // The quest guide trail (QuestGuide.ts): uv.x = metres left to the target, uv.y = 0..1 across the ribbon;
  // uv.y 2..3 = the light pillar on the target (bottom..top). Vertex alpha = fades. Additive HDR: bloom glows.
  float cvHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  vec4 frag(vec2 uv) {
    float a = vertexColor().a;
    if (uv.y > 1.5) {
      float h = clamp(uv.y - 2.0, 0.0, 1.0), x = abs(uv.x - 0.5) * 2.0;
      float shimmer = 0.7 + 0.3 * sin(h * 16.0 - _Time.y * 3.5);
      float k = (exp(-x * x * 10.0) + exp(-x * x * 2.5) * 0.25) * pow(1.0 - h, 1.5) * smoothstep(0.0, 0.06, h) * shimmer;
      return vec4(mix(_Color.rgb, _CoreColor.rgb, exp(-x * x * 30.0)) * k, a);
    }
    float d = uv.y * 2.0 - 1.0;
    float body = exp(-d * d * 4.0) * 0.28;
    float core = exp(-d * d * 55.0) * 0.55;
    // chevrons pointing at the target, flowing toward it (uv.x falls toward the target)
    float c = fract((uv.x + _Time.y * _Speed - abs(d) * 0.55) / _Spacing);
    float pulse = smoothstep(0.0, 0.05, c) * (1.0 - smoothstep(0.05, 0.32, c)) * exp(-d * d * 1.6) * 0.95;
    // a few twinkling motes
    vec2 cell = floor(vec2(uv.x * 5.0, uv.y * 3.0));
    float tw = cvHash(cell + floor(_Time.y * 2.0));
    float mote = step(0.965, tw) * exp(-d * d * 3.0) * (0.5 + 0.5 * sin(_Time.y * 9.0 + tw * 40.0));
    float k = body + core + pulse + mote * 0.6;
    return vec4(mix(_Color.rgb, _CoreColor.rgb, clamp(core * 1.6 + pulse * 0.5, 0.0, 1.0)) * k, a);
  }
  ENDGLSL
  VERTEXPROGRAM
  // pulled toward the camera so the grass doesn't swallow the ribbon
  vec3 vert(vec3 position, vec3 normal) {
    vec3 w = (modelMatrix * vec4(position, 1.0)).xyz;
    w += normalize(cameraPosition - w) * _Lift;
    return (inverse(modelMatrix) * vec4(w, 1.0)).xyz;
  }
  ENDVERTEX
}
`,
);
// ---------------------------------------------------------------- materials
const mat = (name, shaderGuid, properties, extra = {}) => putJson(`World/Materials/${name}.mat.json`, { version: 1, type: 'Material', data: { shader: shaderGuid, properties, ...extra } });
const painted = (name, color, extra = {}) => mat(name, toonShader, { _Color: color, _Ramp: rampGuid, _PaintTex: paintGuid, ...extra });
const mats = {
  plaster: painted('Plaster', [0.93, 0.87, 0.74, 1], { _PaintAmount: 0.1 }),
  plasterB: painted('Plaster Warm', [0.95, 0.82, 0.66, 1], { _PaintAmount: 0.1 }),
  timber: painted('Timber', [0.36, 0.24, 0.16, 1], { _PaintAmount: 0.18, _PaintScale: 1.1 }),
  thatch: mat('Thatch', thatchShader, { _Ramp: rampGuid, _PaintTex: paintGuid }),
  thatchB: mat('Thatch Old', thatchShader, { _Ramp: rampGuid, _PaintTex: paintGuid, _Color: [0.7, 0.58, 0.38, 1], _Dark: [0.38, 0.32, 0.22, 1] }),
  stone: painted('Stone', [0.66, 0.63, 0.58, 1], { _PaintAmount: 0.24, _PaintScale: 0.9 }),
  ruin: painted('Ruin Stone', [0.62, 0.62, 0.6, 1], { _PaintAmount: 0.28, _PaintScale: 0.7, _RimColor: [0.8, 0.9, 1, 1] }),
  moss: painted('Moss', [0.36, 0.5, 0.22, 1], { _PaintAmount: 0.3, _PaintScale: 2 }),
  glass: painted('Window Glow', [1, 0.78, 0.45, 1], { _PaintAmount: 0.02, _EmissionColor: [0.55, 0.32, 0.12, 1] }),
  wood: painted('Wood', [0.58, 0.4, 0.25, 1], { _PaintAmount: 0.18, _PaintScale: 1.2 }),
  woodDark: painted('Wood Dark', [0.36, 0.26, 0.18, 1], { _PaintAmount: 0.18, _PaintScale: 1.2 }),
  iron: painted('Iron', [0.32, 0.31, 0.33, 1], { _PaintAmount: 0.1, _Rim: 0.5 }),
  gold: painted('Gold', [0.92, 0.72, 0.3, 1], { _PaintAmount: 0.08, _Rim: 0.7, _EmissionColor: [0.12, 0.08, 0.02, 1] }),
  sign: painted('Sign', [0.72, 0.52, 0.3, 1], { _PaintAmount: 0.2 }),
  hay: mat('Hay', thatchShader, { _Ramp: rampGuid, _PaintTex: paintGuid, _Color: [0.92, 0.78, 0.42, 1], _Dark: [0.62, 0.48, 0.22, 1] }),
  rock: painted('Rock', [0.58, 0.56, 0.52, 1], { _PaintAmount: 0.3, _PaintScale: 0.8 }),
  bark: painted('Bark', [1, 1, 1, 1], { _MainTex: barkGuid, _PaintAmount: 0.05 }),
  foliage: mat('Foliage', foliageShader, { _MainTex: foliageGuid, _Ramp: foliageRampGuid }),
  foliageDark: mat('Foliage Dark', foliageShader, { _MainTex: foliageGuid, _Ramp: foliageRampGuid, _Color: [0.66, 0.82, 0.74, 1] }),
  foliageAutumn: mat('Foliage Autumn', foliageShader, { _MainTex: foliageGuid, _Ramp: foliageRampGuid, _Color: [1.25, 0.95, 0.55, 1] }),
  foliageForest: mat('Foliage Forest', foliageShader, { _MainTex: foliageGuid, _Ramp: foliageRampGuid, _Color: [0.55, 0.74, 0.62, 1], _TopColor: [1.0, 1.04, 0.8, 1] }),
  glow: mat('Lantern Glow', glowShader, { _Color: [3.2, 2.0, 0.85, 1], _Pulse: 0.12 }),
  glowSacred: mat('Sacred Glow', glowShader, { _Color: [1.2, 0.75, 0.35, 1], _Pulse: 0.25 }),
  glowEmber: mat('Ember Glow', glowShader, { _Color: [4.0, 1.5, 0.45, 1], _Pulse: 0.3 }),
  glowSeal: mat('Seal Glow', glowShader, { _Color: [0.7, 1.6, 3.2, 1], _Pulse: 0.35 }),
  water: mat('River Water', waterShader, { _NoiseTex: waterNoiseGuid, _Ramp: rampGuid }),
  well: mat('Well Water', waterShader, { _NoiseTex: waterNoiseGuid, _Ramp: rampGuid, _Flow: 0.05 }),
  sprite: mat('Pixel Sprite', spriteShader, {}),
  guide: mat('Quest Guide', guideShader, {}),
  blob: mat('Blob Shadow', blobShader, { _MainTex: blobGuid }),
  tilt: mat('Tilt Shift', tiltShader, { _Center: 0.42, _Band: 0.16, _Blur: 3.2, _Warmth: 0.1 }),
  bannerRed: mat('Banner Thornbury', bannerShader, { _MainTex: bannerRedTex, _Top: 4.42 }),
  bannerBlue: mat('Banner Lamplighters', bannerShader, { _MainTex: bannerBlueTex, _Top: 4.42 }),
  castle: painted('Castle Stone', [0.6, 0.57, 0.55, 1], { _PaintAmount: 0.3, _PaintScale: 0.55, _RimColor: [1, 0.85, 0.7, 1] }),
  slate: painted('Slate Roof', [0.3, 0.33, 0.42, 1], { _PaintAmount: 0.22, _PaintScale: 1.4 }),
  torchFlame: mat('Torch Flame', glowShader, { _Color: [6.0, 2.6, 0.7, 1], _Pulse: 0.35 }),
  slit: painted('Arrow Slit', [0.05, 0.04, 0.04, 1], { _PaintAmount: 0 }),
};
const skyMat = mat('Sky', 'builtin:Skybox/Panoramic', { _MainTex: skyTex, _Exposure: 1, _Tint: [0.5, 0.5, 0.5, 0.5] });
// one material per sprite sheet (the scene references them: the build ships their textures)
const sprites = JSON.parse(fs.readFileSync(path.join(root, 'Art/sprites.generated.json'), 'utf8'));
const sheetMats = {};
for (const [id, tex] of [...Object.entries(sprites.characters), ...Object.entries(sprites.monsters)]) sheetMats[id] = mat(`Sprites/Sprite_${id}`, spriteShader, { _MainTex: tex });
log('materials');

// ---------------------------------------------------------------- models
const glb = (rel, name, parts) =>
  put(rel, writeGLB({ name, materials: [{ name: 'Default' }], meshes: Object.entries(parts).filter(([, g]) => g.indices.length).map(([mname, g]) => ({ name: mname, primitives: [g.primitive(0)] })) }));
const models = {};
const model = (name, parts) => (models[name] = { guid: glb(`World/Models/${name}.glb`, name, parts), parts: Object.keys(parts).filter((k) => parts[k].indices.length) });
model('House', V.house({ W: 7, D: 5.5, seed: 1 }));
model('House Small', V.house({ W: 5.5, D: 4.6, H: 2.6, roof: 2.7, seed: 2, chimney: false }));
model('Elder House', V.house({ W: 8.5, D: 6, H: 2.9, roof: 3.4, seed: 3 }));
model('Inn', V.house({ W: 10, D: 7, H: 2.8, roof: 3.6, seed: 4, porch: true, sign: true, two: true }));
model('Shop', V.house({ W: 7.5, D: 5.6, seed: 5, porch: true, sign: true, chimney: false }));
model('Smithy', V.house({ W: 7, D: 6, seed: 6, sign: true }));
model('Well', V.well());
model('Sacred Lantern', V.sacredLantern());
model('Lantern Post', V.lanternPost());
model('Shrine', V.shrine());
model('Barrel', V.barrel());
model('Crate', V.crate());
model('Haystack', V.haystack());
model('Bridge', V.bridge(20, 3.4, 0.8));
model('Chest', V.chest());
model('Signpost', V.signpost());
for (let k = 0; k < 3; k++) model(`Rock ${k}`, V.boulder(4 + k * 7, 1.1 + k * 0.35));
model('Pillar', V.pillar(4.2, 1, true));
model('Pillar Tall', V.pillar(6.5, 2, false));
model('Pillar Short', V.pillar(2.2, 3, true));
model('Arch', V.arch(5.5, 4.2));
model('Steps', V.steps(7, 0.34, 0.75, 7));
model('Brazier', V.brazier());
model('Bench', { wood: WM.bench() });
model('Castle Wall', V.castleWall(10, 5.5, 1.8, 3));
model('Castle Wall Broken', V.castleWall(10, 3.6, 1.8, 7));
model('Tower', V.tower(2.6, 9.5, 1));
model('Tower Ruined', V.tower(2.4, 7, 2));
model('Keep', V.tower(4.2, 15, 1));
model('Banner', V.banner());
model('Torch', V.torch());
model('Campfire', V.campfire());
// a festival stall (Lantern Festival): four posts, a counter and a striped awning sloping to the front (+z)
{
  const wood = new WM.TGeo(), cloth = new WM.TGeo(), plaster = new WM.TGeo();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) wood.aabb([sx * 1.2 - 0.06, 0, sz * 0.7 - 0.06], [0.12, sz > 0 ? 2.15 : 2.6, 0.12]);
  wood.aabb([-1.32, 0.86, 0.42], [2.64, 0.1, 0.5]);
  wood.aabb([-1.26, 0, 0.6], [2.52, 0.86, 0.08]);
  for (let k = 0; k < 6; k++) {
    const x = -1.44 + k * 0.48 + 0.24;
    (k % 2 ? plaster : cloth).beam([x, 2.62, -0.86], [x, 2.16, 0.98], 0.48, 0.05);
  }
  model('Festival Stall', { wood, cloth, plaster });
}
models.quad = glb('World/Models/SpriteQuad.glb', 'SpriteQuad', { SpriteQuad: V.spriteQuad(), GroundQuad: V.groundQuad() });
const quadMesh = `${models.quad}#mesh:SpriteQuad`, groundMesh = `${models.quad}#mesh:GroundQuad`;
const partMat = {
  plaster: mats.plaster, timber: mats.timber, thatch: mats.thatch, stone: mats.stone, glass: mats.glass, wood: mats.wood, sign: mats.sign,
  water: mats.well, core: mats.glow, roof: mats.woodDark, iron: mats.iron, dark: mats.woodDark, hay: mats.hay, metal: mats.gold,
  lidClosed: mats.wood, lidOpen: mats.wood, board: mats.sign, rock: mats.rock, moss: mats.moss, cloth: mats.bannerRed, slit: mats.slit,
};
const treePrefab = (name, m, crownMat) => {
  const parts = {};
  if (m.bark) parts.Trunk = m.bark;
  parts.Crown = m.leaves;
  const g = glb(`World/Models/${name}.glb`, name, parts);
  let pid = 0;
  const o = (n, parent, comps) => ({ id: `tp${name.length}${(pid++).toString(36)}`, name: n, active: true, tag: 'Untagged', layer: 0, parent, components: comps });
  const rootObj = o(name, null, [tr()]);
  const objects = [rootObj];
  if (m.bark) objects.push(o('Trunk', rootObj.id, [tr(), ...meshComps(`${g}#mesh:Trunk`, mats.bark)]));
  objects.push(o('Crown', rootObj.id, [tr(), ...meshComps(`${g}#mesh:Crown`, crownMat)]));
  return putJson(`World/Prefabs/${name}.prefab.json`, { version: 2, name, objects });
};
function tr(position = [0, 0, 0], rotation = [0, 0, 0], scale = [1, 1, 1]) {
  return { type: 'Transform', data: { position, rotation, scale } };
}
function meshComps(mesh, material, cast = true) {
  return [
    { type: 'MeshFilter', enabled: true, data: { mesh } },
    { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [material], castShadows: cast, receiveShadows: true } },
  ];
}
// tree prototypes: 0 round, 1 round dark, 2 tall, 3 bush, 4 forest round (dark), 5 autumn round, 6 big
const TREE_PROTOS = [
  treePrefab('Round Tree', WM.roundTree(11), mats.foliage),
  treePrefab('Round Tree Dark', WM.roundTree(23), mats.foliageDark),
  treePrefab('Tall Tree', WM.tallTree(13), mats.foliageDark),
  treePrefab('Bush', WM.bushModel(17), mats.foliage),
  treePrefab('Forest Tree', WM.roundTree(31), mats.foliageForest),
  treePrefab('Autumn Tree', WM.roundTree(37), mats.foliageAutumn),
  treePrefab('Forest Tall', WM.tallTree(41), mats.foliageForest),
];
const TREE_R = [0.55, 0.55, 0.45, 0.9, 0.6, 0.55, 0.45];
const hero = WM.heroTree(7);
const heroGlb = glb('World/Models/Big Tree.glb', 'Big Tree', { Trunk: hero.bark, Crown: hero.leaves });
log('models');

// ---------------------------------------------------------------- the map (terrain-local metres, 0..SIZE)
const SIZE = [360, 70, 360];
const RES = quick ? 257 : 513, ARES = quick ? 256 : 512, DRES = quick ? 256 : 512;
const OFF = [-SIZE[0] / 2, 0, -SIZE[2] / 2];
const CEN = [180, 185];
const VIL = [180, 272], MEAD = [182, 168], FOR = [94, 124], CLEAR = [80, 100], RUIN = [282, 96], ARENA = [292, 60];
const WL = 9.2; // water level of the river
const riverZ = (x) => 224 + 6.5 * Math.sin(x / 38 + 0.5) + 2.5 * Math.sin(x / 13);
const BRIDGE_X = 180;
const gauss = (x, z, c, s) => Math.exp(-((x - c[0]) ** 2 + (z - c[1]) ** 2) / (2 * s * s));
const catmull = (pts, step = 1) => {
  const out = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
    const n = Math.max(1, Math.ceil(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
    for (let k = 0; k < n; k++) {
      const t = k / n;
      const cr = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
      out.push([cr(p0[0], p1[0], p2[0], p3[0]), cr(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  out.push(pts[pts.length - 1]);
  return out;
};
// paths: [points, half width]
const FORK = [176, 142];
const RAMP0 = [246, 128], RAMP1 = [266, 110];
const PATHS = [
  [catmull([[180, 345], [181, 316], [180, 292], VIL, [180, 250], [BRIDGE_X, riverZ(BRIDGE_X) + 10]]), 2.2],
  [catmull([[BRIDGE_X, riverZ(BRIDGE_X) - 10], [181, 200], MEAD, [178, 155], FORK]), 2.0],
  [catmull([FORK, [150, 140], [126, 134], [106, 126], [90, 112], CLEAR]), 1.8],
  [catmull([FORK, [200, 138], [226, 134], RAMP0, RAMP1, [276, 102], RUIN, [288, 80], ARENA]), 2.0],
  // village lanes
  [catmull([[150, 262], [164, 268], VIL, [198, 268], [214, 262]]), 1.6],
  [catmull([VIL, [174, 290], [160, 300]]), 1.3],
  [catmull([VIL, [192, 292], [214, 300], [236, 300]]), 1.3],
];
const pathPts = [];
for (const [pts, w] of PATHS) for (let i = 0; i < pts.length - 1; i++) pathPts.push([pts[i], pts[i + 1], w]);
const BK = 12, buckets = new Map();
pathPts.forEach(([a, b], i) => {
  for (const p of [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]])
    for (let u = -1; u <= 1; u++)
      for (let v = -1; v <= 1; v++) {
        const k = `${Math.floor(p[0] / BK) + u},${Math.floor(p[1] / BK) + v}`;
        if (!buckets.has(k)) buckets.set(k, new Set());
        buckets.get(k).add(i);
      }
});
/** distance to the nearest path minus its half width (< 0 on the path) */
const pathDist = (x, z) => {
  const list = buckets.get(`${Math.floor(x / BK)},${Math.floor(z / BK)}`);
  if (!list) return 99;
  let best = 99;
  for (const i of list) {
    const [[ax, az], [bx, bz], w] = pathPts[i];
    const dx = bx - ax, dz = bz - az, l2 = dx * dx + dz * dz || 1;
    const t = clamp(((x - ax) * dx + (z - az) * dz) / l2);
    best = Math.min(best, Math.hypot(x - ax - dx * t, z - az - dz * t) - w);
  }
  return best;
};
const plateau = (x, z) => {
  // ruins plateau: two overlapping discs (court + sanctum) with a noisy rim
  const n = (fbm(x / 14, z / 14, { seed: 81, octaves: 3 }) - 0.5) * 5;
  const d1 = Math.hypot(x - RUIN[0], z - RUIN[1]) - 27, d2 = Math.hypot(x - ARENA[0], (z - ARENA[1]) * 1.1) - 19;
  return Math.min(d1, d2) + n;
};
const rampT = (x, z) => {
  const dx = RAMP1[0] - RAMP0[0], dz = RAMP1[1] - RAMP0[1], l2 = dx * dx + dz * dz;
  const t = ((x - RAMP0[0]) * dx + (z - RAMP0[1]) * dz) / l2;
  const px = RAMP0[0] + dx * t, pz = RAMP0[1] + dz * t;
  return { t, side: Math.hypot(x - px, z - pz) };
};
function baseHeight(x, z) {
  let h = 12 + (fbm(x / 110, z / 110, { seed: 3, octaves: 4 }) - 0.5) * 7 + (fbm(x / 36, z / 36, { seed: 5, octaves: 3 }) - 0.5) * 2.2;
  // meadow hills
  h += 3.5 * gauss(x, z, [212, 175], 18) + 2.6 * gauss(x, z, [150, 182], 15) + 2 * gauss(x, z, [230, 205], 14);
  // forest hollow
  h -= 1.5 * gauss(x, z, FOR, 40);
  // the mountain rim (higher to the north)
  const r = Math.hypot((x - CEN[0]) * 1.0, (z - CEN[1]) * (z < CEN[1] ? 1.15 : 1));
  h += smooth(128, 176, r) * (20 + ridged(x / 70, z / 70, { seed: 9, octaves: 4 }) * 28);
  return h;
}
const HV = baseHeight(VIL[0], VIL[1]) + 0.8;
const HR = baseHeight(RAMP0[0], RAMP0[1]) + 7.5;
function heightMeters(x, z) {
  let h = baseHeight(x, z);
  // the village shelf
  const dv = Math.hypot(x - VIL[0], (z - VIL[1]) * 0.9);
  h = mix(h, HV + (fbm(x / 30, z / 30, { seed: 17, octaves: 2 }) - 0.5) * 1.2, smooth(58, 30, dv));
  // the ruins plateau + ramp
  const pd = plateau(x, z);
  const top = HR;
  h = mix(h, top, smooth(4, -2, pd));
  const { t, side } = rampT(x, z);
  if (t > -0.15 && t < 1.15 && side < 7) {
    const hr = mix(baseHeight(RAMP0[0], RAMP0[1]), top, clamp(t));
    h = mix(h, hr, smooth(7, 4, side) * smooth(-0.15, 0.05, t) * smooth(1.15, 0.95, t));
  }
  // the river channel
  const dr = Math.abs(z - riverZ(x));
  if (dr < 16) {
    const bed = WL - 1.5;
    const bank = Math.max(h, WL + 0.7);
    h = dr < 4 ? mix(bed, WL - 0.3, smooth(1, 4, dr)) : dr < 7 ? mix(WL - 0.3, bank, smooth(4, 7, dr)) : mix(bank, h, smooth(7, 16, dr));
  }
  // the paths: gently sunk and smoothed
  const p = pathDist(x, z);
  if (p < 2) h -= 0.12 * smooth(2, 0, p);
  return h;
}
const heights = new Float32Array(RES * RES);
for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) heights[j * RES + i] = clamp(heightMeters((i / (RES - 1)) * SIZE[0], (j / (RES - 1)) * SIZE[2]) / SIZE[1]);
const hAt = (x, z) => {
  const fx = clamp(x / SIZE[0]) * (RES - 1), fz = clamp(z / SIZE[2]) * (RES - 1);
  const i = Math.min(RES - 2, Math.floor(fx)), j = Math.min(RES - 2, Math.floor(fz));
  const tx = fx - i, tz = fz - j;
  const a = heights[j * RES + i], b = heights[j * RES + i + 1], c = heights[(j + 1) * RES + i], d = heights[(j + 1) * RES + i + 1];
  return (tx + tz <= 1 ? a + (b - a) * tx + (c - a) * tz : d + (c - d) * (1 - tx) + (b - d) * (1 - tz)) * SIZE[1];
};
const slopeDeg = (x, z) => {
  const dx = (hAt(x + 0.7, z) - hAt(x - 0.7, z)) / 1.4, dz = (hAt(x, z + 0.7) - hAt(x, z - 0.7)) / 1.4;
  return (Math.atan(Math.hypot(dx, dz)) * 180) / Math.PI;
};
log('heights', `village ${HV.toFixed(1)} m, ruins ${HR.toFixed(1)} m, water ${WL} m`);

// regions: 1 village, 2 riverside, 3 meadow, 4 forest, 5 ruins, 6 sanctum
const regionAt = (x, z) => {
  if (Math.hypot(x - ARENA[0], z - ARENA[1]) < 22) return 6;
  if (plateau(x, z) < 1 || (rampT(x, z).t > 0.25 && rampT(x, z).t < 1.1 && rampT(x, z).side < 8)) return 5;
  if (Math.hypot(x - VIL[0], (z - VIL[1]) * 0.9) < 54) return 1;
  if (Math.abs(z - riverZ(x)) < 16) return 2;
  if (x < 142 && z < 178) return 4;
  return 3;
};

// ---------------------------------------------------------------- props (world placements, local coords)
/** blocked footprints for the walk grid: circles [x, z, r] and boxes [x, z, halfW, halfD, yaw] */
const circles = [], boxes = [], segs = [];
/** places trees keep away from but people walk through (glades, arenas, fishing banks): [x, z, r] */
const treeFree = [];
/** the fishing spots on the village bank (x along the Silvermere, kind) */
const FISHING = [[120.5, 'river'], [146.5, 'river'], [168.5, 'deep'], [193.5, 'deep'], [216.5, 'river'], [252.5, 'river'], [286.5, 'river']];
let nid = 0;
const id = () => `cv${(nid++).toString(36).padStart(4, '0')}`;
const objects = [];
const obj = (name, comps, extra = {}) => {
  const o = { id: id(), name, active: true, tag: 'Untagged', layer: 0, parent: null, components: comps, ...extra };
  objects.push(o);
  return o;
};
const child = (parent, name, comps, extra = {}) => obj(name, comps, { parent: parent.id, ...extra });
const W = (x, z, up = 0) => [x + OFF[0], hAt(x, z) + up, z + OFF[2]];
const group = (name) => obj(name, [tr()]);
const G = {};
for (const n of ['Village', 'Riverside', 'Meadow', 'Forest', 'Ruins', 'Characters', 'Chests', 'Shrines', 'Spawns', 'Triggers']) G[n] = group(n);
/** A model instance: one child per part. */
const place = (parentGroup, name, modelName, x, z, yawDeg = 0, scale = 1, opts = {}) => {
  const m = models[modelName];
  const y = opts.y ?? Math.min(hAt(x, z), opts.minGround ? Infinity : hAt(x, z)) + (opts.up ?? 0);
  const o = obj(name, [tr([x + OFF[0], y, z + OFF[2]], [0, yawDeg, 0], [scale, scale, scale]), ...(opts.comps ?? [])], { parent: parentGroup.id });
  for (const part of m.parts) {
    if (opts.skip?.includes(part)) continue;
    const mm = opts.mats?.[part] ?? partMat[part] ?? mats.wood;
    child(o, part, [tr(), ...meshComps(`${m.guid}#mesh:${part}`, mm, !['water', 'glass'].includes(part))]);
  }
  if (opts.block) {
    const [kind, ...v] = opts.block;
    if (kind === 'c') circles.push([x, z, v[0] * scale]);
    else boxes.push([x, z, v[0] * scale, v[1] * scale, (yawDeg * Math.PI) / 180]);
  }
  return o;
};

// --- village (houses face +z = the camera)
const houseAt = (name, model, x, z, yaw, w, d, extra = {}) => place(G.Village, name, model, x, z, yaw, 1, { y: HV - 0.05 + (extra.dy ?? 0), block: ['b', w / 2 + 0.3, d / 2 + 0.3], mats: extra.mats, ...extra });
houseAt('Elder\'s House', 'Elder House', 158, 252, 8, 8.5, 6);
houseAt('The Golden Goose Inn', 'Inn', 205, 250, -6, 10, 7);
houseAt('General Store', 'Shop', 150, 280, 12, 7.5, 5.6, { mats: { plaster: mats.plasterB } });
houseAt('Smithy', 'Smithy', 210, 284, -14, 7, 6, { mats: { thatch: mats.thatchB } });
houseAt('Cottage', 'House', 186, 303, -4, 7, 5.5, { mats: { plaster: mats.plasterB } });
houseAt('Small Cottage', 'House Small', 164, 306, 10, 5.5, 4.6, { mats: { thatch: mats.thatchB } });
houseAt('Alden\'s Cottage', 'House Small', 132, 262, 18, 5.5, 4.6);
houseAt('Barn', 'House Small', 232, 270, -20, 5.5, 4.6, { mats: { thatch: mats.thatchB, plaster: mats.plasterB } });
place(G.Village, 'Well', 'Well', 170, 274, 20, 1, { y: HV, block: ['c', 1.3] });
place(G.Village, 'Sacred Lantern', 'Sacred Lantern', 188, 266, 0, 1.1, { y: HV, block: ['c', 1.6], mats: { core: mats.glowSacred } });
for (const [x, z] of [[176, 258], [196, 276], [182, 292], [181, 246]]) place(G.Village, 'Lantern Post', 'Lantern Post', x, z, 90, 1, { block: ['c', 0.3] });
for (const [x, z, k] of [[166, 284, 0], [168, 285.4, 1], [200, 262, 0], [216, 291, 0], [218, 292, 1], [147, 286, 1], [222, 255, 0]])
  place(G.Village, k ? 'Crate' : 'Barrel', k ? 'Crate' : 'Barrel', x, z, (x * 37) % 90, 1, { block: ['c', 0.55] });
for (const [x, z, s] of [[240, 292, 1], [246, 298, 0.85], [236, 305, 1.1], [252, 288, 0.9]]) place(G.Village, 'Haystack', 'Haystack', x, z, 0, s, { block: ['c', 1.25] });
place(G.Village, 'Bench', 'Bench', 162, 270, 70, 1, { block: ['b', 1.0, 0.3] });
place(G.Village, 'Signpost', 'Signpost', 184, 244, 0, 1, { block: ['c', 0.3] });
// the Lantern Festival (end of autumn, Data/Calendar.json): stalls, poles and strings of paper lanterns around the
// Sacred Lantern; the GameManager shows the group only during the festival and blocks its stalls / crates / poles
// with runtime blockers then (nothing of it is in the walk grid)
{
  G.Festival = group('Festival');
  place(G.Festival, 'Festival Stall East', 'Festival Stall', 199, 270, -90, 1, { y: HV });
  place(G.Festival, 'Festival Stall North', 'Festival Stall', 184, 281, 180, 1, { y: HV });
  for (const [x, z, k] of [[201.5, 267.5, 0], [201.5, 272.5, 1], [186.5, 283.5, 1], [181.5, 283.5, 0]]) place(G.Festival, k ? 'Festival Crate' : 'Festival Barrel', k ? 'Crate' : 'Barrel', x, z, x * 13, 0.8, { y: HV });
  const rope = new WM.TGeo(), dark = new WM.TGeo(), core = new WM.TGeo();
  const top = [188, 266, HV + 3.3];
  const poles = [[172, 279], [201, 261], [176, 258], [196, 276]];
  for (const [i, [x, z]] of poles.entries()) {
    const h = i < 2 ? 3.1 : 2.75;
    if (i < 2) dark.aabb([x - 0.07 + OFF[0], HV, z - 0.07 + OFF[2]], [0.14, h + 0.1, 0.14]);
    if (i < 2) obj('Festival Pole', [tr(W(x, z))], { parent: G.Festival.id });
    // a sagging string from the Sacred Lantern to the pole, lanterns every metre
    const n = Math.ceil(Math.hypot(x - top[0], z - top[1]) / 0.5);
    let prev = null;
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      const p = [top[0] + (x - top[0]) * t + OFF[0], top[2] + (HV + h - top[2]) * t - Math.sin(t * Math.PI) * 0.7, top[1] + (z - top[1]) * t + OFF[2]];
      if (prev) rope.beam(prev, p, 0.03, 0.03);
      if (k % 2 === 1 && k < n) {
        core.aabb([p[0] - 0.12, p[1] - 0.42, p[2] - 0.12], [0.24, 0.3, 0.24]);
        dark.aabb([p[0] - 0.08, p[1] - 0.14, p[2] - 0.08], [0.16, 0.06, 0.16]);
      }
      prev = p;
    }
  }
  const g = glb('World/Models/Festival Lanterns.glb', 'Festival Lanterns', { Rope: rope, Caps: dark, Lanterns: core });
  const strings = obj('Festival Lantern Strings', [tr()], { parent: G.Festival.id });
  for (const [part, m] of [['Rope', mats.woodDark], ['Caps', mats.woodDark], ['Lanterns', mats.glow]]) child(strings, part, [tr(), { type: 'MeshFilter', enabled: true, data: { mesh: `${g}#mesh:${part}` } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [m], castShadows: part !== 'Lanterns', receiveShadows: true } }]);
}
// the big tree at the village's west edge
{
  const x = 138, z = 290;
  const t = obj('Old Oak', [tr(W(x, z, -0.2), [0, 30, 0], [0.8, 0.8, 0.8])], { parent: G.Village.id });
  child(t, 'Trunk', [tr(), ...meshComps(`${heroGlb}#mesh:Trunk`, mats.bark)]);
  child(t, 'Crown', [tr(), ...meshComps(`${heroGlb}#mesh:Crown`, mats.foliage)]);
  circles.push([x, z, 1.2]);
}
// fences: around the farm field (east) and along the village's south-west edge
const fenceAlong = (name, pts, step = 2.4) => {
  const dense = catmull(pts, step);
  const p3 = dense.map(([x, z]) => [x + OFF[0], hAt(x, z), z + OFF[2]]);
  const g = glb(`World/Models/${name}.glb`, name, { Fence: WM.fence(p3) });
  obj(name, [tr(), ...meshComps(`${g}#mesh:Fence`, mats.wood)], { parent: G.Village.id });
  for (let i = 0; i < dense.length - 1; i++) segs.push([dense[i], dense[i + 1]]);
};
fenceAlong('Field Fence', [[228, 282], [258, 278], [262, 304], [244, 312], [226, 310]]);
fenceAlong('West Fence', [[140, 248], [126, 270], [130, 296], [150, 316]]);
fenceAlong('Riverbank Fence', [[150, 244], [168, 241], [174.5, 240]]);
fenceAlong('East Riverbank Fence', [[186, 240], [196, 241], [214, 240]]);

// --- the river: a water strip + the bridge
{
  const water = new WM.TGeo();
  const STEP = 1, x0 = 20, x1 = 340;
  const rows = [];
  for (let x = x0; x <= x1; x += STEP) {
    const zc = riverZ(x), row = [];
    for (let k = -7; k <= 7; k++) {
      const z = zc + k;
      water.u2 = [Math.max(0, WL - hAt(x, z)), 0];
      row.push(water.vert([x + OFF[0], WL, z + OFF[2]], [0, 1, 0], [x / 4, z / 4]));
    }
    rows.push(row);
  }
  for (let i = 0; i < rows.length - 1; i++)
    for (let k = 0; k < 14; k++) {
      const a = rows[i][k], b = rows[i][k + 1], c = rows[i + 1][k], d = rows[i + 1][k + 1];
      water.indices.push(a, b, c, c, b, d);
    }
  const g = glb('World/Models/River.glb', 'River', { Water: water });
  obj('Silvermere River', [tr(), { type: 'MeshFilter', enabled: true, data: { mesh: `${g}#mesh:Water` } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [mats.water], castShadows: false, receiveShadows: true } }], { parent: G.Riverside.id });
  const bz = riverZ(BRIDGE_X);
  place(G.Riverside, 'Wooden Bridge', 'Bridge', BRIDGE_X, bz, 0, 1, { y: WL + 0.9 });
}
// --- shrines (save points) + lantern posts along the roads
const SHRINES = [
  ['shrine_village', 'Thornbury Shrine', 196, 270, 1],
  ['shrine_meadow', 'Windmere Shrine', 170, 146, 3],
  ['shrine_forest', 'Glimmerwood Shrine', 98, 122, 4],
  ['shrine_ruins', 'Emberhold Shrine', 252, 126, 5],
  ['shrine_sanctum', 'Ashfall Shrine', 280, 82, 5],
];
for (const [sid, name, x, z] of SHRINES) {
  place(G.Shrines, name, 'Shrine', x, z, 0, 1, { block: ['c', 0.8], comps: [{ type: 'SavePoint', enabled: true, data: { shrineId: sid, label: name } }] });
}
// the ways out of the valley (v1.5): TravelPoint = interact to travel (Places.json "travel" destinations)
const CLOUDVALE_DESTS = {};
const travelOut = (g, to, label, x, z, dest, facing, requires, lock, signDx = 1.6) => {
  obj(`Travel ${label}`, [tr(W(x, z)), { type: 'TravelPoint', enabled: true, data: { to, label, requires, lock } }], { parent: g.id });
  place(g, `${label} Sign`, 'Signpost', x + signDx, z - 0.5, 0, 1, { block: ['c', 0.3] });
  CLOUDVALE_DESTS[dest[0]] = { pos: [dest[1] + OFF[0], dest[2] + OFF[2]], facing, area: 'cloudvale' };
};
travelOut(G.Village, 'saltmere_entry', 'Harbour Road', 180, 316, ['cloudvale_south', 180, 310], 'up', 'member:kael', 'The coast road runs south for days. Better to see where the ash mist comes from first.');
travelOut(G.Forest, 'frostpeak_entry', 'Frostpeak Trail', 41, 199, ['cloudvale_north', 46, 199], 'right', 'member:vivienne', 'Snow already lies on the trail to Frostpeak Pass. Not without a mage\'s fire, and not before the lantern mage is found.', 2.2);
travelOut(G.Ruins, 'undercroft_entry', 'Undercroft Stair', 306, 66, ['cloudvale_ruins', 302, 68], 'left', 'flag:seal_broken', 'A stair goes down beneath the castle, but the old seal still bars it.');
for (const [x, z] of [[183, 205], [174, 182], [160, 141], [130, 134], [214, 137], [240, 130]]) place(G.Meadow, 'Lantern Post', 'Lantern Post', x, z, 90, 1, { block: ['c', 0.3] });
place(G.Meadow, 'Crossroads Sign', 'Signpost', FORK[0] + 3, FORK[1] + 2, -20, 1, { block: ['c', 0.3] });
// --- rocks
const RR = rng(919);
for (let k = 0; k < 70; k++) {
  const x = 30 + RR() * 300, z = 30 + RR() * 300;
  if (pathDist(x, z) < 2.5 || Math.abs(z - riverZ(x)) < 6 || slopeDeg(x, z) > 30 || Math.hypot(x - VIL[0], z - VIL[1]) < 45) continue;
  const kind = Math.floor(RR() * 3), s = 0.7 + RR() * 0.8;
  place(regionAt(x, z) === 4 ? G.Forest : regionAt(x, z) >= 5 ? G.Ruins : G.Meadow, 'Rock', `Rock ${kind}`, x, z, RR() * 360, s, { up: -0.25, block: ['c', (1.0 + kind * 0.3) * 0.85] });
}
// --- ruins: pillars around the court, arches at the gate, steps up to the sanctum, the brazier
{
  const ring = (c, r, n, model, skip = []) => {
    for (let k = 0; k < n; k++) {
      if (skip.includes(k)) continue;
      const a = (k / n) * Math.PI * 2;
      const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r;
      place(G.Ruins, 'Stone Pillar', model, x, z, (a * 180) / Math.PI, 1, { y: HR - 0.1, block: ['c', 0.75] });
    }
  };
  ring(RUIN, 21, 12, 'Pillar', [3, 4, 8]);
  ring(ARENA, 15, 10, 'Pillar Tall', [2, 3]);
  for (const [x, z, yaw] of [[262, 113, 42], [300, 106, 70], [270, 80, -20]]) place(G.Ruins, 'Stone Arch', 'Arch', x, z, yaw, 1, { y: HR - 0.1 });
  for (const [x, z] of [[274, 92], [293, 99], [286, 110], [296, 86]]) place(G.Ruins, 'Broken Pillar', 'Pillar Short', x, z, x * 7, 1, { y: HR - 0.1, block: ['c', 0.75] });
  place(G.Ruins, 'Holy Brazier', 'Brazier', ARENA[0], ARENA[1] - 4, 0, 1, { y: HR, block: ['c', 2.3], mats: { core: mats.glowEmber } });
}
// --- particle systems (legacy flat data, upgraded on load to Unity modules + a ParticleSystemRenderer)
const ps = (o) => ({ type: 'ParticleSystem', enabled: true, data: { duration: 1, looping: false, prewarm: false, startDelay: 0, gravityModifier: 0, simulationSpace: 'World', playOnAwake: false, maxParticles: 200, rateOverTime: 0, bursts: [], shape: 'Sphere', radius: 0.3, angle: 20, sizeOverLifetime: [1, 0.2], sizeCurve: 'Linear', drag: 0, blendMode: 'Additive', ...o } });
const fire = (scale = 1) => ps({ looping: true, playOnAwake: true, duration: 2, rateOverTime: 22 * scale, startLifetime: [0.35, 0.7], startSpeed: [0.5, 1.1], startSize: [0.22 * scale, 0.4 * scale], shape: 'Cone', angle: 10, radius: 0.07 * scale, colorStart: [1, 0.86, 0.45, 1], colorEnd: [0.9, 0.18, 0.04, 0], sizeOverLifetime: [1, 0.25], texture: FXT.glow, maxParticles: 60 });
const embers = (scale = 1) => ps({ looping: true, playOnAwake: true, duration: 3, rateOverTime: 5 * scale, startLifetime: [1, 2.2], startSpeed: [0.7, 1.6], startSize: [0.04, 0.08], shape: 'Cone', angle: 25, radius: 0.1 * scale, colorStart: [1, 0.7, 0.3, 1], colorEnd: [1, 0.25, 0.05, 0], sizeOverLifetime: [1, 0.4], velocityOverLifetime: [0.25, 0, 0.1], texture: FXT.ember, maxParticles: 40 });
const torchAt = (g, x, z, light = false, yaw = 0) => {
  const o = place(g, 'Torch', 'Torch', x, z, yaw, 1, { block: ['c', 0.3], mats: { core: mats.torchFlame, iron: mats.iron } });
  child(o, 'Fire', [tr([0, 2.48, 0]), fire()]);
  child(o, 'Embers', [tr([0, 2.6, 0]), embers()]);
  if (light) child(o, 'Torch Light', [tr([0, 2.9, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: [1, 0.62, 0.3, 1], intensity: 2.2, range: 9, shadows: 'No Shadows' } }]);
  return o;
};
// the Campfire Talk fire: GameManager hides it at start, then moves it to the shrine and turns it on
{
  G.Camp = group('Camp');
  const o = place(G.Camp, 'Campfire', 'Campfire', 188, 300, 0, 1, { mats: { core: mats.glowEmber, wood: mats.woodDark } });
  child(o, 'Fire', [tr([0, 0.3, 0]), fire(2.6)]);
  child(o, 'Embers', [tr([0, 0.45, 0]), embers(2)]);
  child(o, 'Campfire Light', [tr([0, 0.9, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: [1, 0.6, 0.3, 1], intensity: 3.2, range: 9, shadows: 'No Shadows' } }]);
}
const bannerAt = (g, x, z, yaw, blue = false, y) => place(g, blue ? 'Banner of the Order' : 'Banner of Thornbury', 'Banner', x, z, yaw, 1, { block: ['c', 0.25], y, mats: { cloth: blue ? mats.bannerBlue : mats.bannerRed, metal: mats.gold } });
// Thornbury: banners around the plaza and at the bridge, torches by the inn and the bridge
for (const [x, z, yaw] of [[183, 261, 0], [193, 261, 0], [174, 271, 12], [202, 271, -12], [176.5, 240, 0], [183.5, 240, 0]]) bannerAt(G.Village, x, z, yaw, false, z > 250 ? HV : undefined);
for (const [x, z, l] of [[200, 256.5, true], [210, 256.8, false], [177, 244, true], [183, 244, false], [212, 290, false]]) torchAt(G.Village, x, z, l);
// Emberhold: curtain walls along the back (north) of the court and the sanctum, towers at the joints, the keep
{
  const ringPiece = (c, r, deg, model, scale = 1) => {
    const a = (deg * Math.PI) / 180;
    const x = c[0] + Math.cos(a) * r, z = c[1] + Math.sin(a) * r;
    // the wall runs along the tangent: its local x axis is the tangent direction
    const yaw = -deg - 90;
    place(G.Ruins, model.startsWith('Castle Wall') ? 'Castle Wall' : model, model, x, z, yaw, scale, { y: HR - 0.2, block: model.startsWith('Castle Wall') ? ['b', 5 * scale, 1.1] : ['c', 3], mats: { stone: mats.castle, roof: mats.slate } });
  };
  for (const deg of [-178, -154, -130, -36, -12, 12]) ringPiece(RUIN, 27.5, deg, deg === -130 || deg === 12 ? 'Castle Wall Broken' : 'Castle Wall');
  for (const deg of [-166, -142, -24, 0, 24]) ringPiece(RUIN, 27.8, deg, deg === -142 || deg === 24 ? 'Tower Ruined' : 'Tower');
  for (const deg of [-150, -120, -60, -30]) ringPiece(ARENA, 21.5, deg, deg === -120 ? 'Castle Wall Broken' : 'Castle Wall');
  for (const deg of [-135, -45]) ringPiece(ARENA, 21.8, deg, 'Tower');
  place(G.Ruins, 'Keep of Emberhold', 'Keep', ARENA[0] + 2, ARENA[1] - 24, 0, 1, { y: Math.max(HR, hAt(ARENA[0] + 2, ARENA[1] - 24)) - 2, block: ['c', 4.6], mats: { stone: mats.castle, roof: mats.slate } });
  // banners of the Order at the gate arch and along the sanctum steps; torches along the court road and the sanctum
  for (const [x, z] of [[258, 117], [266, 117.5]]) bannerAt(G.Ruins, x, z, 0, true, HR - 0.1);
  for (const [x, z] of [[284, 74], [300, 74]]) bannerAt(G.Ruins, x, z, 0, true, HR - 0.1);
  for (const [x, z, l] of [[270, 108, true], [279, 101, false], [286, 88, false], [282, 72, false], [302, 72, false], [278, 58, false], [306, 58, false]]) torchAt(G.Ruins, x, z, l);
}
// the sanctum brazier burns with real fire
{
  const br = objects.find((o) => o.name === 'Holy Brazier');
  child(br, 'Fire', [tr([0, 2.1, 0]), fire(3.2)]);
  child(br, 'Embers', [tr([0, 2.4, 0]), embers(3)]);
  child(br, 'Brazier Light', [tr([0, 3.4, 0]), { type: 'Light', enabled: true, data: { type: 'Point', color: [1, 0.5, 0.22, 1], intensity: 3.5, range: 18, shadows: 'No Shadows' } }]);
  const sl = objects.find((o) => o.name === 'Sacred Lantern');
  child(sl, 'Lantern Motes', [tr([0, 3.0, 0]), ps({ looping: true, playOnAwake: true, duration: 3, rateOverTime: 6, startLifetime: [2, 3.5], startSpeed: [0.15, 0.4], startSize: [0.06, 0.12], shape: 'Sphere', radius: 0.6, gravityModifier: -0.01, colorStart: [1, 0.85, 0.5, 1], colorEnd: [1, 0.6, 0.2, 0], sizeOverLifetime: [1, 0.3], texture: FXT.glow })]);
}
// FX templates (inactive; Fx.ts clones and plays them) and ambient emitters following the party
{
  const fxRoot = obj('FX', [tr()]);
  const tpl = (kind, data) => obj(`FX ${kind}`, [tr(), ps(data)], { parent: fxRoot.id, active: false });
  const burst = (n) => [{ time: 0, count: n, cycles: 1, interval: 0.1 }];
  tpl('sparkle', { bursts: burst(26), startLifetime: [0.5, 1.1], startSpeed: [1, 3.2], startSize: [0.14, 0.34], gravityModifier: -0.04, drag: 2, colorStart: [1, 0.92, 0.55, 1], colorEnd: [1, 0.7, 0.25, 0], angularVelocity: [-180, 180], texture: FXT.star });
  tpl('light', { bursts: burst(44), startLifetime: [0.6, 1.3], startSpeed: [2, 5.5], startSize: [0.25, 0.7], radius: 0.5, drag: 3, colorStart: [1, 0.97, 0.82, 1], colorEnd: [1, 0.78, 0.35, 0], texture: FXT.glow });
  tpl('ash', { bursts: burst(34), startLifetime: [1.4, 2.6], startSpeed: [0.6, 2.2], startSize: [0.6, 1.5], radius: 1, gravityModifier: -0.03, drag: 1, colorStart: [0.34, 0.3, 0.3, 0.75], colorEnd: [0.2, 0.18, 0.18, 0], sizeOverLifetime: [0.6, 1.6], angularVelocity: [-40, 40], blendMode: 'Alpha', texture: FXT.smoke });
  tpl('hit', { bursts: burst(16), startLifetime: [0.14, 0.32], startSpeed: [4, 9], startSize: [0.12, 0.3], radius: 0.1, drag: 6, colorStart: [1, 0.98, 0.85, 1], colorEnd: [1, 0.55, 0.2, 0], texture: FXT.star });
  tpl('fire', { bursts: burst(34), startLifetime: [0.4, 0.9], startSpeed: [1, 3.4], startSize: [0.4, 0.95], radius: 0.45, gravityModifier: -0.08, drag: 2, colorStart: [1, 0.78, 0.35, 1], colorEnd: [0.85, 0.12, 0.03, 0], sizeOverLifetime: [1, 0.3], angularVelocity: [-90, 90], texture: FXT.glow });
  tpl('ice', { bursts: burst(28), startLifetime: [0.5, 1.0], startSpeed: [1.5, 4.5], startSize: [0.14, 0.42], radius: 0.4, gravityModifier: 0.08, drag: 2, colorStart: [0.8, 0.95, 1, 1], colorEnd: [0.4, 0.7, 1, 0], angularVelocity: [-240, 240], texture: FXT.star });
  tpl('heal', { bursts: burst(24), startLifetime: [0.8, 1.5], startSpeed: [0.8, 2], startSize: [0.18, 0.4], shape: 'Box', boxSize: [1.2, 0.1, 1.2], gravityModifier: -0.03, colorStart: [0.7, 1, 0.55, 1], colorEnd: [1, 0.95, 0.5, 0], texture: FXT.glow });
  tpl('dark', { bursts: burst(30), startLifetime: [0.8, 1.6], startSpeed: [0.8, 2.6], startSize: [0.5, 1.2], radius: 0.6, drag: 1.5, colorStart: [0.42, 0.16, 0.55, 0.85], colorEnd: [0.1, 0.02, 0.15, 0], sizeOverLifetime: [0.7, 1.4], blendMode: 'Alpha', texture: FXT.smoke });
  tpl('wind', { bursts: burst(22), startLifetime: [0.5, 1.0], startSpeed: [3, 6.5], startSize: [0.14, 0.3], radius: 0.5, drag: 3, colorStart: [0.75, 1, 0.7, 1], colorEnd: [0.9, 1, 0.85, 0], randomColor: true, startColor2: [1, 0.95, 0.6, 1], angularVelocity: [180, 720], blendMode: 'Alpha', texture: FXT.leaf });
  tpl('levelup', { bursts: [{ time: 0, count: 40, cycles: 3, interval: 0.15 }], startLifetime: [0.8, 1.5], startSpeed: [1.5, 3.6], startSize: [0.14, 0.36], shape: 'Box', boxSize: [1.4, 0.1, 1.4], drag: 1, colorStart: [1, 0.9, 0.45, 1], colorEnd: [1, 1, 0.85, 0], angularVelocity: [-180, 180], texture: FXT.star });
  tpl('poison', { bursts: burst(20), startLifetime: [0.7, 1.4], startSpeed: [0.4, 1.4], startSize: [0.15, 0.35], shape: 'Box', boxSize: [0.8, 0.2, 0.8], gravityModifier: -0.02, colorStart: [0.55, 0.95, 0.3, 0.9], colorEnd: [0.55, 0.2, 0.7, 0], blendMode: 'Alpha', texture: FXT.glow });
  tpl('break', { bursts: burst(32), startLifetime: [0.4, 0.9], startSpeed: [5, 10], startSize: [0.2, 0.46], radius: 0.3, gravityModifier: 0.25, drag: 2, colorStart: [0.85, 0.95, 1, 1], colorEnd: [0.5, 0.7, 1, 0], angularVelocity: [-720, 720], texture: FXT.star });
  tpl('dust', { bursts: burst(12), startLifetime: [0.5, 1.0], startSpeed: [0.5, 1.6], startSize: [0.4, 0.85], radius: 0.4, drag: 2, colorStart: [0.78, 0.7, 0.56, 0.6], colorEnd: [0.7, 0.62, 0.5, 0], sizeOverLifetime: [0.6, 1.4], blendMode: 'Alpha', texture: FXT.smoke });
  const ambients = [
    // golden dust motes drifting in the sunlight
    ['motes', 2, { rateOverTime: 9, startLifetime: [4, 7], startSpeed: [0.04, 0.2], startSize: [0.05, 0.11], shape: 'Box', boxSize: [34, 5, 26], colorStart: [1, 0.9, 0.6, 0.7], colorEnd: [1, 0.85, 0.5, 0], sizeOverLifetime: [1, 0.6], velocityOverLifetime: [0.15, 0.03, 0], texture: FXT.glow, maxParticles: 120 }],
    // leaves blown over the hills
    ['meadow', 9, { rateOverTime: 5, startLifetime: [6, 9], startSpeed: [0, 0.2], startSize: [0.16, 0.3], shape: 'Box', boxSize: [36, 0.5, 28], gravityModifier: 0.02, drag: 0.6, colorStart: [0.95, 0.72, 0.25, 1], colorEnd: [0.75, 0.45, 0.15, 0], randomColor: true, startColor2: [0.55, 0.75, 0.25, 1], sizeOverLifetime: [1, 1], velocityOverLifetime: [1.2, 0, 0.4], angularVelocity: [60, 260], blendMode: 'Alpha', texture: FXT.leaf, maxParticles: 80 }],
    // petals over the village
    ['village', 8, { rateOverTime: 5, startLifetime: [6, 9], startSpeed: [0, 0.2], startSize: [0.1, 0.18], shape: 'Box', boxSize: [34, 0.5, 26], gravityModifier: 0.015, drag: 0.6, colorStart: [1, 0.82, 0.88, 1], colorEnd: [1, 0.95, 0.95, 0], randomColor: true, startColor2: [1, 1, 0.92, 1], sizeOverLifetime: [1, 1], velocityOverLifetime: [0.8, 0, 0.3], angularVelocity: [90, 300], blendMode: 'Alpha', texture: FXT.petal, maxParticles: 80 }],
    // fireflies under the forest canopy
    ['forest', 0.4, { rateOverTime: 12, startLifetime: [3, 6], startSpeed: [0.1, 0.45], startSize: [0.08, 0.16], shape: 'Box', boxSize: [30, 3, 24], colorOverLifetime: { enabled: true, color: { mode: 'Gradient', gradientMax: { mode: 'Blend', colorKeys: [{ color: [0.85, 1, 0.45, 1], time: 0 }, { color: [1, 0.9, 0.4, 1], time: 1 }], alphaKeys: [{ alpha: 0, time: 0 }, { alpha: 1, time: 0.2 }, { alpha: 0.2, time: 0.45 }, { alpha: 1, time: 0.7 }, { alpha: 0, time: 1 }] } } }, sizeOverLifetime: [1, 1], velocityOverLifetime: [0, 0.08, 0], texture: FXT.glow, maxParticles: 90 }],
    // embers and ash drifting over the castle
    ['ruins', 0.2, { rateOverTime: 16, startLifetime: [3, 5], startSpeed: [0.3, 0.9], startSize: [0.04, 0.09], shape: 'Box', boxSize: [32, 1, 26], gravityModifier: -0.01, colorStart: [1, 0.6, 0.25, 1], colorEnd: [0.8, 0.2, 0.05, 0], velocityOverLifetime: [0.3, 0, 0.1], texture: FXT.ember, maxParticles: 110 }],
  ];
  // fireflies over the fields at night (Fx.setNight)
  ambients.push(['night', 0.6, { rateOverTime: 14, startLifetime: [3, 6], startSpeed: [0.1, 0.5], startSize: [0.09, 0.17], shape: 'Box', boxSize: [34, 2.5, 26], colorOverLifetime: { enabled: true, color: { mode: 'Gradient', gradientMax: { mode: 'Blend', colorKeys: [{ color: [0.8, 1, 0.4, 1], time: 0 }, { color: [1, 0.92, 0.4, 1], time: 1 }], alphaKeys: [{ alpha: 0, time: 0 }, { alpha: 1, time: 0.2 }, { alpha: 0.15, time: 0.45 }, { alpha: 1, time: 0.7 }, { alpha: 0, time: 1 }] } } }, sizeOverLifetime: [1, 1], velocityOverLifetime: [0, 0.08, 0], texture: FXT.glow, maxParticles: 110 }]);
  for (const [name, y, data] of ambients) {
    const a = obj(`Ambient ${name}`, [tr()], { parent: fxRoot.id, active: false });
    child(a, 'Emitter', [tr([0, y, 0]), ps({ looping: true, playOnAwake: true, duration: 4, prewarm: true, ...data })]);
  }
}
// rain around the party (Atmosphere.ts sets the rates from Data/Weather.json): falling streaks drawn stretched along
// their velocity, and small splash rings on the ground
{
  const fxRoot = objects.find((o) => o.name === 'FX');
  const rain = obj('Weather rain', [tr()], { parent: fxRoot.id, active: false });
  child(rain, 'Streaks', [tr([0, 16, 0]), ps({ looping: true, playOnAwake: true, duration: 2, prewarm: true, rateOverTime: 400, startLifetime: [0.6, 0.72], startSpeed: [0, 0], startSize: [0.1, 0.15], shape: 'Box', boxSize: [44, 0.5, 34], simulationSpace: 'World', sizeOverLifetime: [1, 1], colorStart: [0.78, 0.84, 0.95, 0.55], colorEnd: [0.78, 0.84, 0.95, 0.4], velocityOverLifetime: [1.5, -25, 0.6], blendMode: 'Alpha', maxParticles: 1200 }), { type: 'ParticleSystemRenderer', enabled: true, data: { sharedMaterial: null, renderMode: 'Stretch', velocityScale: 0.045, lengthScale: 2, texture: FXT.streak, blendMode: 'Alpha', maxParticleSize: 0.5 } }]);
  // snow (Weather.json 'snow', winter): slow drifting flakes, rate = the weather's snow value
  const snow = obj('Weather snow', [tr()], { parent: fxRoot.id, active: false });
  child(snow, 'Flakes', [tr([0, 12, 0]), ps({ looping: true, playOnAwake: true, duration: 4, prewarm: true, rateOverTime: 260, startLifetime: [4.5, 6], startSpeed: [0, 0.2], startSize: [0.14, 0.28], shape: 'Box', boxSize: [46, 0.5, 36], simulationSpace: 'World', sizeOverLifetime: [1, 0.8], colorStart: [1, 1, 1, 0.9], colorEnd: [0.95, 0.97, 1, 0.6], velocityOverLifetime: [0.7, -2.3, 0.35], blendMode: 'Alpha', texture: FXT.glow, maxParticles: 1800 }), { type: 'ParticleSystemRenderer', enabled: true, data: { sharedMaterial: null, renderMode: 'Billboard', texture: FXT.glow, blendMode: 'Alpha', maxParticleSize: 0.5 } }]);
  child(rain, 'Splashes', [tr([0, 0.15, 0]), ps({ looping: true, playOnAwake: true, duration: 2, rateOverTime: 90, startLifetime: [0.22, 0.34], startSpeed: [0, 0.05], startSize: [0.12, 0.3], shape: 'Box', boxSize: [36, 0.1, 28], sizeOverLifetime: [0.3, 1.4], colorStart: [0.85, 0.9, 1, 0.5], colorEnd: [0.85, 0.9, 1, 0], blendMode: 'Alpha', texture: FXT.ring, maxParticles: 200 }), { type: 'ParticleSystemRenderer', enabled: true, data: { sharedMaterial: null, renderMode: 'HorizontalBillboard', texture: FXT.ring, blendMode: 'Alpha' } }]);
}
// the seal at the gate (hidden once Vy breaks it)
const GATE = [262, 113];
log('props');

// ---------------------------------------------------------------- characters, chests, spawns, triggers
const actorComps = (sheet, layout, extra = {}) => [{ type: 'PixelActor', enabled: true, data: { sheet, layout, facing: extra.facing ?? 'down', pixelSize: extra.pixelSize ?? 0.05 } }];
/** An actor = root with PixelActor + a billboard sprite child + a blob shadow child. */
const actor = (parentGroup, name, sheet, x, z, comps = [], opts = {}) => {
  const layout = opts.layout ?? 'character';
  const o = obj(name, [tr(W(x, z)), ...actorComps(sheet, layout, opts), ...comps], { parent: parentGroup.id });
  child(o, 'Sprite', [tr([0, 0, 0], [0, 0, 0], [1.6, 2, 1]), { type: 'MeshFilter', enabled: true, data: { mesh: quadMesh } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [sheetMats[sheet]], castShadows: false, receiveShadows: true } }]);
  child(o, 'Shadow', [tr([0, 0.04, 0], [0, 0, 0], [0.9, 1, 0.55]), { type: 'MeshFilter', enabled: true, data: { mesh: groundMesh } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [mats.blob], castShadows: false, receiveShadows: false } }]);
  return o;
};
const npc = (npcId, sheet, x, z, facing = 'down', wander = 0) => actor(G.Characters, npcId, sheet, x, z, [{ type: 'Npc', enabled: true, data: { npcId, wander } }], { facing });
npc('elder', 'elder', 158, 258.5, 'down');
npc('hilda', 'hilda', 152, 286.5, 'down');
npc('bram', 'bram', 199, 256.5, 'down');
npc('smith', 'smith', 214, 289.5, 'left');
npc('farmer', 'farmer', 244, 296, 'left', 4);
npc('guard', 'guard', 176, 243, 'down');
npc('kid', 'kid', 180, 280, 'down', 6);
npc('girl', 'girl', 176, 282, 'right', 5);
npc('granny', 'granny', 163, 268, 'right');
npc('traveler', 'traveler', 212, 258, 'left');
npc('ranger', 'ranger', 166, 150, 'right');
npc('kael_npc', 'kael', 196, 156, 'left');
npc('vivienne_npc', 'vivienne', CLEAR[0], CLEAR[1] - 4, 'down');
npc('mira_npc', 'mira', 192, 271, 'left');
// the template every runtime actor is cloned from (party followers, field monsters, battle actors)
{
  const t = actor(G.Characters, 'Actor Template', 'alden', 180, 268);
  t.active = false;
  t.parent = null;
}
const chest = (chestId, x, z, yaw = 0, g = G.Chests) => {
  const o = place(g, `Chest ${chestId}`, 'Chest', x, z, yaw, 1, { block: ['c', 0.6], comps: [{ type: 'Chest', enabled: true, data: { chestId } }] });
  for (const c of objects) if (c.parent === o.id && c.name === 'lidOpen') c.active = false;
  return o;
};
chest('c_village', 228, 266, -20);
chest('c_meadow1', 214, 176, 10);
chest('c_meadow2', 146, 190, -15);
chest('c_meadow3', 238, 206, 0);
chest('c_river', 120, riverZ(120) - 9, 0);
chest('c_forest1', 112, 106, 15);
chest('c_forest2', 68, 128, -10);
chest('c_forest3', 98, 86, 0);
chest('c_ruins1', 300, 96, -30);
chest('c_ruins2', 268, 90, 20);
chest('c_ruins3', 306, 64, -10);
// enemy spawns: [region, x, z]
const spawn = (spawnId, region, x, z) => obj(`Spawn ${spawnId}`, [tr(W(x, z)), { type: 'EnemySpawn', enabled: true, data: { spawnId, region } }], { parent: G.Spawns.id });
let sk = 0;
for (const [x, z] of [[160, 200], [205, 190], [222, 160], [150, 165], [196, 135], [232, 182], [140, 210]]) spawn(`m${sk++}`, 'meadow', x, z);
for (const [x, z] of [[120, 122], [96, 140], [76, 118], [106, 100], [70, 134], [128, 150]]) spawn(`f${sk++}`, 'forest', x, z);
for (const [x, z] of [[290, 96], [276, 104], [300, 82], [268, 88]]) spawn(`r${sk++}`, 'ruins', x, z);
for (const [x, z] of [[100, 226], [258, 220]]) spawn(`w${sk++}`, 'riverside', x, z - 12);
// story triggers
const trigger = (eventId, x, z, radius) => obj(`Trigger ${eventId}`, [tr(W(x, z)), { type: 'EventTrigger', enabled: true, data: { eventId, radius } }], { parent: G.Triggers.id });
trigger('bridge_guard', 180, 246, 7);
trigger('meet_kael', 196, 160, 9);
trigger('forest_clearing', CLEAR[0], CLEAR[1] + 8, 10);
trigger('ruins_gate', GATE[0], GATE[1] + 3, 6);
trigger('sanctum', ARENA[0], ARENA[1] + 10, 9);
// Lantern Crests: a standing stone with a brazier beside it where each crest waits (Data.CRESTS, GameManager.visitCrestShrine)
const CREST_STONES = [
  ['bulwark', 121.5, 256.5, 20],
  ['frost', 69.5, 216.5, -10],
  ['dawn', 298.5, 240.5, 35],
  ['gale', 176.5, 69.5, 0],
  ['shade', 137.5, 75.5, -25],
  ['ember', 287.5, 118.5, 15],
];
for (const [crestId, x, z, yaw] of CREST_STONES) {
  place(G.Shrines, `Crest Stone ${crestId}`, 'Pillar Short', x, z, yaw, 0.85, { block: ['c', 0.6], comps: [{ type: 'CrestShrine', enabled: true, data: { crestId } }] });
  treeFree.push([x, z, 3.5]); // a small glade around the stone (trees keep away; walkable)
  const a = (yaw * Math.PI) / 180;
  place(G.Shrines, `Crest Brazier ${crestId}`, 'Brazier', x + Math.cos(a) * 1.4, z - Math.sin(a) * 1.4, 0, 0.7, { block: ['c', 0.35] });
}
// mini-boss lairs (Data.LAIRS): the foe stands here until defeated
const lair = (enemyId, x, z) => {
  obj(`Lair ${enemyId}`, [tr(W(x, z)), { type: 'BossLair', enabled: true, data: { enemyId } }], { parent: G.Spawns.id });
  treeFree.push([x, z, 8]); // the arena: no trees where the fight is framed (walkable)
};
lair('silvergill', 290.5, 216.5);
lair('galecrest', 223.5, 73.5);
lair('weaver', 47.5, 170.5);
lair('hollowhelm', 271.5, 77.5);
// the seal: a glowing barrier at the gate
{
  const seal = obj('Lantern Seal', [tr(W(GATE[0], GATE[1], 0.2), [0, 42, 0]), { type: 'Gate', enabled: true, data: { flag: 'seal_broken', radius: 3.6 } }], { parent: G.Ruins.id });
  const sealG = new WM.TGeo();
  for (let k = 0; k < 7; k++) sealG.aabb([-2.6 + k * 0.85, 0, -0.06], [0.12, 3.6 - Math.abs(k - 3) * 0.25, 0.12]);
  sealG.aabb([-2.7, 3.2, -0.05], [5.4, 0.1, 0.1]);
  const sg = glb('World/Models/Seal.glb', 'Seal', { Seal: sealG });
  child(seal, 'Seal', [tr(), ...meshComps(`${sg}#mesh:Seal`, mats.glowSeal, false)]);
}
log('entities');

// ---------------------------------------------------------------- terrain data: splat, trees, details
// splat: 0 meadow, 1 lush, 2 path, 3 cliff, 4 cobble, 5 sand, 6 forest floor
const L = 7;
const alpha = new Uint8Array(ARES * ARES * L);
for (let j = 0; j < ARES; j++)
  for (let i = 0; i < ARES; i++) {
    const x = (i / (ARES - 1)) * SIZE[0], z = (j / (ARES - 1)) * SIZE[2];
    const reg = regionAt(x, z);
    const pd = pathDist(x, z) + (fbm(x / 4, z / 4, { seed: 31 }) - 0.5) * 1.0;
    const rock = smooth(28, 38, slopeDeg(x, z) + (fbm(x / 9, z / 9, { seed: 29 }) - 0.5) * 10);
    const dr = Math.abs(z - riverZ(x)) + (fbm(x / 5, z / 5, { seed: 37 }) - 0.5) * 1.5;
    const sand = smooth(8, 5, dr) * (1 - rock);
    const plazaD = Math.hypot(x - VIL[0], (z - VIL[1]) * 1.1) + (fbm(x / 3, z / 3, { seed: 41 }) - 0.5) * 2.5;
    const ruinFloor = reg >= 5 ? smooth(1, -3, plateau(x, z)) * smooth(0.25, 0.55, fbm(x / 7, z / 7, { seed: 43 }) + 0.15) : 0;
    const cob = Math.max(smooth(15, 12, plazaD), ruinFloor) * (1 - rock);
    const path = smooth(0.6, -0.4, pd) * (1 - rock) * (1 - cob);
    const forest = reg === 4 ? 1 : 0;
    const lush = clamp(smooth(0.58, 0.72, fbm(x / 34, z / 34, { seed: 33 })) * 0.8 + (reg === 2 ? 0.3 : 0)) * (1 - forest);
    const rest = Math.max(0, 1 - rock - sand - cob - path);
    const w = [rest * (1 - lush) * (1 - forest), rest * lush, path, rock, cob, sand, rest * forest];
    const s = w.reduce((a, b) => a + b, 0) || 1;
    let acc = 0;
    for (let l = 0; l < L; l++) {
      const v = l === L - 1 ? 255 - acc : Math.round((w[l] / s) * 255);
      alpha[(j * ARES + i) * L + l] = Math.max(0, v);
      acc += Math.max(0, v);
    }
  }
log('splat');
const R = rng(77);
const trees = [];
for (const [x] of FISHING) treeFree.push([x, riverZ(x) + 7, 4.5]); // anglers see the water
const clearOfProps = (x, z, r) => !treeFree.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r) && clearOfBlocks(x, z, r);
const clearOfBlocks = (x, z, r) => !circles.some(([cx, cz, cr]) => Math.hypot(x - cx, z - cz) < cr + r) && !boxes.some(([bx, bz, hw, hd]) => Math.abs(x - bx) < hw + r && Math.abs(z - bz) < hd + r);
const addTree = (x, z, proto, h, w = h) => {
  const v = Math.round((0.9 + R() * 0.1) * 255);
  trees.push([x / SIZE[0], hAt(x, z) / SIZE[1], z / SIZE[2], w, h, R() * Math.PI * 2, v * 65536 + v * 256 + v, proto]);
  circles.push([x, z, TREE_R[proto] * w]);
};
const spacing = quick ? 7 : 4.6;
for (let z = 6; z < SIZE[2] - 6; z += spacing)
  for (let x = 6; x < SIZE[0] - 6; x += spacing) {
    const px = x + (R() - 0.5) * spacing * 0.9, pz = z + (R() - 0.5) * spacing * 0.9;
    const reg = regionAt(px, pz);
    const r = Math.hypot(px - CEN[0], (pz - CEN[1]) * 1.05);
    const pd = pathDist(px, pz);
    if (pd < 3 || Math.abs(pz - riverZ(px)) < 7 || slopeDeg(px, pz) > 34 || !clearOfProps(px, pz, 2)) continue;
    let dens = 0, proto = 0;
    const n = fbm(px / 40, pz / 40, { seed: 21, octaves: 3 });
    if (r > 140) (dens = 0.75), (proto = R() < 0.5 ? 2 : R() < 0.5 ? 1 : 4);
    else if (reg === 4) {
      dens = Math.hypot(px - CLEAR[0], pz - CLEAR[1]) < 16 ? 0 : 0.78 * smooth(3, 7, pd);
      proto = R() < 0.55 ? 4 : R() < 0.5 ? 6 : 1;
    } else if (reg === 3) (dens = smooth(0.58, 0.7, n) * 0.6 + 0.02), (proto = R() < 0.6 ? 0 : R() < 0.5 ? 5 : 3);
    else if (reg === 2) (dens = 0.12), (proto = R() < 0.5 ? 3 : 0);
    else if (reg === 1) (dens = Math.hypot(px - VIL[0], pz - VIL[1]) > 38 ? 0.12 : 0), (proto = R() < 0.4 ? 5 : 0);
    else if (reg >= 5) (dens = plateau(px, pz) < -1 ? 0.03 : 0.2), (proto = 2);
    if (R() > dens) continue;
    const s = 0.75 + R() * 0.45;
    addTree(px, pz, proto, s, s * (0.9 + R() * 0.2));
  }
// bushes along the river banks and village fences
for (let k = 0; k < (quick ? 80 : 220); k++) {
  const x = 30 + R() * 300;
  const z = riverZ(x) + (R() < 0.5 ? -1 : 1) * (8 + R() * 5);
  if (pathDist(x, z) < 3 || slopeDeg(x, z) > 30 || !clearOfProps(x, z, 1.2) || Math.abs(x - BRIDGE_X) < 8) continue;
  addTree(x, z, 3, 0.7 + R() * 0.5);
}
log('trees', trees.length);
// details: 0 tall grass, 1 short grass, 2 warm flowers, 3 cool flowers, 4 reeds
const D = 5;
const details = new Uint8Array(DRES * DRES * D);
for (let j = 0; j < DRES; j++)
  for (let i = 0; i < DRES; i++) {
    const x = ((i + 0.5) / DRES) * SIZE[0], z = ((j + 0.5) / DRES) * SIZE[2];
    const o = (Math.round((z / SIZE[2]) * (ARES - 1)) * ARES + Math.round((x / SIZE[0]) * (ARES - 1))) * L;
    const meadow = alpha[o] / 255, lush = alpha[o + 1] / 255, forest = alpha[o + 6] / 255;
    const n = fbm(x / 14, z / 14, { seed: 51 });
    const cell = j * DRES + i;
    const scale = (quick ? 0.6 : 1) * smooth(0.0, 1.6, pathDist(x, z));
    const reg = regionAt(x, z);
    const village = reg === 1 ? 0.55 : 1;
    details[cell] = Math.round((meadow * (1.5 + n * 4.5) + lush * 3 + forest * 1.6) * smooth(0.3, 0.55, n + 0.15) * scale * village);
    details[DRES * DRES + cell] = Math.round((meadow * (2.5 + (1 - n) * 2.5) + lush * 2.5 + forest * 2) * scale);
    const fl = fbm(x / 9, z / 9, { seed: 53 });
    details[2 * DRES * DRES + cell] = (meadow > 0.6 || reg === 1) && fl > 0.58 ? Math.round(R() * 3 * scale) : 0;
    details[3 * DRES * DRES + cell] = meadow > 0.6 && fl < 0.34 ? Math.round(R() * 2.4 * scale) : 0;
    const dr = Math.abs(z - riverZ(x));
    if (dr < 8.5) {
      for (let l = 0; l < 4; l++) details[l * DRES * DRES + cell] = Math.round(details[l * DRES * DRES + cell] * smooth(5.5, 8, dr));
      details[4 * DRES * DRES + cell] = Math.round(smooth(4.2, 5.2, dr) * smooth(7.5, 6, dr) * smooth(0.45, 0.6, fbm(x / 6, z / 6, { seed: 67 })) * (2 + R() * 3));
    }
    if (!clearOfBlocks(x, z, 0.3) && reg === 1) for (let l = 0; l < D; l++) details[l * DRES * DRES + cell] = 0;
  }
// no grass inside house footprints / on the plaza
for (const [bx, bz, hw, hd] of boxes)
  for (let z = bz - hd - 1; z <= bz + hd + 1; z += 0.5)
    for (let x = bx - hw - 1; x <= bx + hw + 1; x += 0.5) {
      const i = Math.floor((x / SIZE[0]) * DRES), j = Math.floor((z / SIZE[2]) * DRES);
      if (i >= 0 && j >= 0 && i < DRES && j < DRES) for (let l = 0; l < D; l++) details[l * DRES * DRES + j * DRES + i] = 0;
    }
log('details');
const b64 = (buf) => Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength).toString('base64');
const u16 = new Uint16Array(RES * RES);
for (let k = 0; k < u16.length; k++) u16[k] = Math.round(heights[k] * 65535);
const treeData = new Float32Array(trees.length * 8);
trees.forEach((t, i) => treeData.set(t, i * 8));
const detail = (tex, minW, maxW, minH, maxH, healthy, dry) => ({ prototypeTexture: tex, prototype: null, usePrototypeMesh: false, minWidth: minW, maxWidth: maxW, minHeight: minH, maxHeight: maxH, noiseSpread: 0.1, healthyColor: healthy, dryColor: dry, renderMode: 'Grass', density: 1 });
const dataGuid = putJson('World/Terrain/Cloudvale Terrain.asset.json', {
  version: 1,
  type: 'TerrainData',
  data: {
    size: SIZE,
    heightmapResolution: RES,
    alphamapResolution: ARES,
    detailResolution: DRES,
    detailResolutionPerPatch: 16,
    terrainLayers: layerGuids,
    treePrototypes: TREE_PROTOS.map((prefab) => ({ prefab, bendFactor: 0 })),
    detailPrototypes: [
      detail(grassTall, 0.8, 1.25, 0.55, 0.95, [0.92, 1, 0.78, 1], [1, 0.92, 0.62, 1]),
      detail(grassShort, 0.8, 1.2, 0.3, 0.5, [0.86, 1, 0.76, 1], [0.98, 0.94, 0.66, 1]),
      detail(flowersWarm, 0.45, 0.7, 0.45, 0.7, [1, 1, 1, 1], [1, 0.96, 0.88, 1]),
      detail(flowersCool, 0.45, 0.7, 0.45, 0.7, [1, 1, 1, 1], [0.96, 0.96, 1, 1]),
      detail(reeds, 0.8, 1.2, 1.1, 1.6, [1, 1, 1, 1], [1, 0.96, 0.84, 1]),
    ],
    wavingGrassSpeed: 0.6,
    wavingGrassStrength: 0.6,
    wavingGrassAmount: 0.5,
    wavingGrassTint: [0.9, 0.9, 0.7, 1],
    heightmapData: `${RES}:${b64(u16)}`,
    alphamapData: `${ARES}:${L}:${b64(alpha)}`,
    treeData: `${trees.length}:${b64(treeData)}`,
    detailData: `${DRES}:${D}:${b64(details)}`,
  },
});
log('terrain data');

// ---------------------------------------------------------------- walk grid (1 m cells): bit 0 walkable, bits 1-3 region
const GW = SIZE[0], GH = SIZE[2];
const grid = new Uint8Array(GW * GH);
const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0], dz = b[1] - a[1], l2 = dx * dx + dz * dz || 1;
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / l2);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};
for (let j = 0; j < GH; j++)
  for (let i = 0; i < GW; i++) {
    const x = i + 0.5, z = j + 0.5;
    const reg = regionAt(x, z);
    let ok = slopeDeg(x, z) < 33;
    const dr = Math.abs(z - riverZ(x));
    const onBridge = Math.abs(x - BRIDGE_X) < 1.6 && dr < 11;
    if (onBridge) ok = true;
    else if (dr < 5.2) ok = false;
    if (Math.hypot(x - CEN[0], (z - CEN[1]) * 1.05) > 168 && reg < 5) ok = false;
    if (ok) for (const [cx, cz, r] of circles) if (Math.abs(x - cx) < r + 0.3 && Math.abs(z - cz) < r + 0.3 && Math.hypot(x - cx, z - cz) < r + 0.25) { ok = false; break; }
    if (ok)
      for (const [bx, bz, hw, hd, yaw] of boxes) {
        const dx = x - bx, dz = z - bz;
        const lx = dx * Math.cos(yaw) - dz * Math.sin(yaw), lz = dx * Math.sin(yaw) + dz * Math.cos(yaw);
        if (Math.abs(lx) < hw && Math.abs(lz) < hd) { ok = false; break; }
      }
    if (ok) for (const [a, b] of segs) if (segDist(x, z, a, b) < 0.45) { ok = false; break; }
    grid[j * GW + i] = (ok ? 1 : 0) | (reg << 1);
  }
// reachability check from the start
{
  const seen = new Uint8Array(GW * GH);
  const sx = 160, sz = 262;
  const q = [sz * GW + sx];
  seen[q[0]] = 1;
  while (q.length) {
    const k = q.pop(), x = k % GW, z = (k / GW) | 0;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= GW || nz >= GH) continue;
      const n = nz * GW + nx;
      if (!seen[n] && grid[n] & 1) { seen[n] = 1; q.push(n); }
    }
  }
  const bridgeOpen = (x, z) => true;
  const ents = {};
  for (const o of objects) { const c = o.components.find((c) => ['Npc', 'Chest', 'SavePoint', 'EnemySpawn', 'EventTrigger', 'TravelPoint'].includes(c.type)); if (c) { const p = o.components[0].data.position; ents[o.name] = [p[0] - OFF[0], p[2] - OFF[2] + (c.type === 'Npc' || c.type === 'EnemySpawn' || c.type === 'EventTrigger' ? 0 : 1.5)]; } }
  for (const [name, [x, z]] of Object.entries({ ...ents, VIL, MEAD, FOR, CLEAR, RUIN, ARENA, FORK, gateFront: [GATE[0] - 4, GATE[1] + 5], bridgeN: [BRIDGE_X, riverZ(BRIDGE_X) - 12] })) {
    let ok = false;
    for (let dz = -3; dz <= 3 && !ok; dz++) for (let dx = -3; dx <= 3 && !ok; dx++) ok = !!seen[(Math.round(z) + dz) * GW + Math.round(x) + dx];
    if (!ok) console.warn('UNREACHABLE', name, x, z);
  }
}
// run-length encode (value, count ≤ 255)
const rle = [];
for (let k = 0; k < grid.length; ) {
  let n = 1;
  while (k + n < grid.length && grid[k + n] === grid[k] && n < 255) n++;
  rle.push(grid[k], n);
  k += n;
}
// fishing spots on the village bank of the Silvermere (FishingSpot, Data.FISH): the marker sits at the water's edge,
// the angler stands on the first walkable cell above it; 'deep' = the pools beside the bridge. Old Wendel fishes there.
{
  const stand = (x) => {
    for (let z = Math.ceil(riverZ(x) + 5); z < riverZ(x) + 10; z++) if (grid[z * GW + Math.floor(x)] & 1 && grid[(z + 1) * GW + Math.floor(x)] & 1) return z + 0.5;
    return riverZ(x) + 7;
  };
  for (const [i, [x, kind]] of FISHING.entries()) {
    obj(`Fishing Spot ${i + 1}`, [tr(W(x, stand(x) - 1.3)), { type: 'FishingSpot', enabled: true, data: { kind } }], { parent: G.Riverside.id });
  }
  npc('angler', 'angler', 200.5, stand(200.5) + 0.5, 'up');
}
const walkGuid = putJson('Data/Walk.json', { width: GW, height: GH, origin: [OFF[0], OFF[2]], cell: 1, rle: Buffer.from(rle).toString('base64') });
log('walk grid', `${rle.length / 2} runs`);

// ---------------------------------------------------------------- the other areas (v1.5): Saltmere, Frostpeak, the Undercroft
const AREAS = await buildAreas({
  quick, log, obj, child, tr, meshComps, models, model, glb, mats, mat, painted, partMat, putJson, putPng, objects,
  sheetMats, quadMesh, groundMesh, layerGuids, detail, TREE_PROTOS, TREE_R, fire, embers, ps, actorComps,
  grass: { grassTall, grassShort, flowersWarm, flowersCool, reeds },
  waterShader, waterNoiseGuid, rampGuid, glowShader,
});

// ---------------------------------------------------------------- volume profile
const ov = (o) => ({ added: true, active: true, overrides: Object.keys(o), ...o });
const profileGuid = putJson('World/Cloudvale Profile.asset.json', {
  version: 1,
  type: 'VolumeProfile',
  data: {
    tonemapping: ov({ mode: 'ACES' }),
    bloom: ov({ threshold: 0.95, intensity: 0.55, scatter: 0.72, tint: [1, 0.9, 0.75, 1], highQualityFiltering: true }),
    colorAdjustments: ov({ postExposure: 0.25, contrast: 10, saturation: 14 }),
    whiteBalance: ov({ temperature: 12, tint: 2 }),
    vignette: ov({ intensity: 0.3, smoothness: 0.45 }),
    shadowsMidtonesHighlights: ov({ shadows: [0.92, 0.95, 1.12, 1], midtones: [1.02, 1, 0.97, 1], highlights: [1.06, 1.0, 0.9, 1] }),
  },
});

// ---------------------------------------------------------------- scene
const start = W(160, 262);
const camPos = [start[0], start[1] + 11, start[2] + 13];
const uiGuid = guidOf('UI/Game.html');
const managerComps = [
  tr(),
  {
    type: 'GameManager',
    enabled: true,
    data: {
      walkData: walkGuid,
      spriteMaterials: Object.values(sheetMats),
      placesData: guidOf('Data/Places.json'),
      glowSacred: mats.glowSacred,
      sealMaterial: mats.glowSeal,
      guideMaterial: mats.guide,
      quadMesh,
      groundMesh,
      shadowMaterial: mats.blob,
      storyInk: dataFileGuid('Story/Story.ink.json'),
      clockData: dataFileGuid('Data/Clock.json'),
      weatherData: dataFileGuid('Data/Weather.json'),
      questsData: dataFileGuid('Story/Quests.json'),
      castData: dataFileGuid('Story/Cast.json'),
      worldData: dataFileGuid('Story/World.json'),
      achievementsData: dataFileGuid('Story/Achievements.json'),
      calendarData: dataFileGuid('Data/Calendar.json'),
      schedulesData: dataFileGuid('Data/Schedules.json'),
      foliageMaterials: [mats.foliage, mats.foliageDark, mats.foliageAutumn, mats.foliageForest],
      areaWalks: AREAS.walks,
      beamMaterial: AREAS.beamMat,
    },
  },
];
objects.unshift(
  { id: 'cvcam', name: 'Main Camera', active: true, tag: 'MainCamera', layer: 0, parent: null, components: [
    tr(camPos, [-38, 0, 0]),
    { type: 'Camera', enabled: true, data: { clearFlags: 'Skybox', fieldOfView: 32, nearClipPlane: 0.5, farClipPlane: 900 } },
    { type: 'AudioListener', enabled: true, data: {} },
    { type: 'UniversalAdditionalCameraData', enabled: true, data: { renderType: 'Base', renderPostProcessing: true, antialiasing: 'FXAA' } },
    { type: 'PostEffect', enabled: true, data: { material: mats.tilt, pass: -1 } },
    { type: 'CameraRig', enabled: true, data: { distance: 19, pitch: 38, yaw: 0, height: 1.0 } },
  ] },
  { id: 'cvsun', name: 'Sun', active: true, tag: 'Untagged', layer: 0, parent: null, components: [tr([0, 80, 0], [SUN_PITCH, SUN_YAW, 0]), { type: 'Light', enabled: true, data: { type: 'Directional', color: [1, 0.9, 0.74, 1], intensity: 2.1, shadows: 'Soft Shadows', shadowStrength: 0.78, shadowBias: 0.05, shadowNormalBias: 0.4 } }] },
  { id: 'cvvol', name: 'Global Volume', active: true, tag: 'Untagged', layer: 0, parent: null, components: [tr(), { type: 'Volume', enabled: true, data: { mode: 'Global', blendDistance: 0, weight: 1, priority: 0, profile: profileGuid } }] },
  { id: 'cvterrain', name: 'Terrain', active: true, tag: 'Untagged', layer: 0, parent: null, components: [
    tr(OFF),
    { type: 'Terrain', enabled: true, data: { terrainData: dataGuid, drawHeightmap: true, heightmapPixelError: 4, castShadows: true, receiveShadows: true, drawTreesAndFoliage: true, detailObjectDistance: quick ? 40 : 55, detailObjectDensity: 1, treeDistance: 400, treeBillboardDistance: 90, treeMaximumFullLODCount: 220, treeCastShadows: true, detailWind: 1 } },
  ] },
  { id: 'cvgame', name: 'Game', active: true, tag: 'Untagged', layer: 0, parent: null, components: managerComps },
  { id: 'cvui', name: 'UI', active: true, tag: 'Untagged', layer: 0, parent: null, components: [tr(), { type: 'UIDocument', enabled: true, data: { sourceAsset: uiGuid, styleSheets: [], sortOrder: 0, visible: true, panelSettings: { scaleMode: 'Scale With Screen Size', scale: 1, referenceResolution: [1280, 720], screenMatchMode: 'Match Width Or Height', match: 0.5 }, dataSource: null } }] },
  { id: 'cvplayer', name: 'Player', active: true, tag: 'Player', layer: 0, parent: null, components: [tr(start), { type: 'PixelActor', enabled: true, data: { sheet: 'alden', layout: 'character', facing: 'down', pixelSize: 0.05 } }, { type: 'PlayerController', enabled: true, data: { walkSpeed: 4.2, runSpeed: 7.2 } }] },
);
child({ id: 'cvplayer' }, 'Sprite', [tr([0, 0, 0], [0, 0, 0], [1.6, 2, 1]), { type: 'MeshFilter', enabled: true, data: { mesh: quadMesh } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [sheetMats.alden], castShadows: false, receiveShadows: true } }]);
child({ id: 'cvplayer' }, 'Shadow', [tr([0, 0.04, 0], [0, 0, 0], [0.9, 1, 0.55]), { type: 'MeshFilter', enabled: true, data: { mesh: groundMesh } }, { type: 'MeshRenderer', enabled: true, data: { sharedMaterials: [mats.blob], castShadows: false, receiveShadows: false } }]);
// Batching Static (Unity's flag): renderers of props nothing moves — no component but Transform / MeshFilter / MeshRenderer
// on the object or any ancestor — are drawn by the engine's static batches (a few draws per material instead of one per prop)
{
  const byId = new Map(objects.map((o) => [o.id, o]));
  const plain = new Set(['Transform', 'MeshFilter', 'MeshRenderer']);
  const still = new Map();
  const isStill = (o) => {
    if (!o) return true;
    let s = still.get(o.id);
    if (s === undefined) {
      s = !o.prefab && (o.components ?? []).every((c) => plain.has(c.type)) && isStill(byId.get(o.parent));
      still.set(o.id, s);
    }
    return s;
  };
  let flagged = 0;
  for (const o of objects) {
    if (!o.components?.some((c) => c.type === 'MeshRenderer') || !isStill(o)) continue;
    o.static = 4; // StaticEditorFlags.BatchingStatic
    flagged++;
  }
  log('static', `${flagged} Batching Static renderers`);
}
putJson('Scenes/Cloudvale.scene.json', {
  version: 2,
  name: 'Cloudvale',
  settings: { pipeline: '3d', skybox: skyMat, ambientIntensity: 1.05, fog: true, fogColor: [0.86, 0.84, 0.78, 1], fogNear: 70, fogFar: 420 },
  objects,
});
// the map data the game reads (region names, spawn of the start, world positions of key places)
putJson('Data/Places.json', {
  start: [start[0], start[2]],
  bridge: { x: BRIDGE_X + OFF[0], z: riverZ(BRIDGE_X) + OFF[2], halfLen: 10, halfW: 1.7, y: WL + 0.9, arch: 0.8 },
  areas: [
    { id: 'cloudvale', name: 'Cloudvale Valley', bounds: [OFF[0], OFF[2], SIZE[0], SIZE[2]], water: WL, decks: [], mood: null, snow: 0, regions: { 1: 'village', 2: 'riverside', 3: 'meadow', 4: 'forest', 5: 'ruins', 6: 'sanctum' } },
    ...AREAS.areas,
  ],
  travel: { ...CLOUDVALE_DESTS, ...AREAS.travel },
  areaPlaces: AREAS.places,
  places: Object.fromEntries(Object.entries({ village: VIL, meadow: MEAD, forest: FOR, clearing: CLEAR, ruins: RUIN, arena: ARENA, gate: GATE, fork: FORK, bridgeN: [BRIDGE_X, riverZ(BRIDGE_X) - 12], bridgeS: [BRIDGE_X, riverZ(BRIDGE_X) + 12], lantern: [188, 266], inn: [205, 258], elder: [158, 259] }).map(([k, [x, z]]) => [k, [x + OFF[0], z + OFF[2]]])),
});
log('scene', `${objects.length} objects, ${trees.length} trees`);
// the UI document (hand-written files): fixed GUIDs so the scene can reference them
for (const rel of ['UI/Game.html', 'UI/Game.css']) if (fs.existsSync(path.join(root, rel))) writeMeta(path.join(root, rel), guidOf(rel));
