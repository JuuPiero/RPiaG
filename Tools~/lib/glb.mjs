// Minimal glTF 2.0 binary writer: meshes of triangle primitives (POSITION, NORMAL, TEXCOORD_0, optional TEXCOORD_1, indices),
// PBR materials with embedded PNG textures, one node per mesh under a root.

const pad4 = (n) => (n + 3) & ~3;

/**
 * @param {{ name: string, meshes: { name: string, primitives: { positions: number[], normals: number[], uvs: number[], uvs2?: number[], indices: number[], material: number }[] }[],
 *   materials: { name: string, color?: number[], texture?: Buffer, normalTexture?: Buffer, alphaCutoff?: number, doubleSided?: boolean, roughness?: number, metallic?: number }[] }} model
 */
export function writeGLB(model) {
  const chunks = [];
  let byteLength = 0;
  const bufferViews = [], accessors = [];
  const addView = (buf, target) => {
    const offset = byteLength;
    chunks.push(buf);
    const padded = pad4(buf.length);
    if (padded > buf.length) chunks.push(Buffer.alloc(padded - buf.length));
    byteLength += padded;
    bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: buf.length, ...(target ? { target } : {}) });
    return bufferViews.length - 1;
  };
  const addAccessor = (arr, type, componentType, target, minmax) => {
    const buf = Buffer.from(arr.buffer, arr.byteOffset, arr.byteLength);
    const view = addView(buf, target);
    const comps = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 }[type];
    const acc = { bufferView: view, componentType, count: arr.length / comps, type };
    if (minmax) {
      const min = Array(comps).fill(Infinity), max = Array(comps).fill(-Infinity);
      for (let i = 0; i < arr.length; i++) {
        const c = i % comps;
        if (arr[i] < min[c]) min[c] = arr[i];
        if (arr[i] > max[c]) max[c] = arr[i];
      }
      acc.min = min;
      acc.max = max;
    }
    accessors.push(acc);
    return accessors.length - 1;
  };
  const images = [], textures = [];
  const addTexture = (png) => {
    const view = addView(png);
    images.push({ bufferView: view, mimeType: 'image/png' });
    textures.push({ source: images.length - 1, sampler: 0 });
    return textures.length - 1;
  };
  let usesSpecular = false;
  const materials = model.materials.map((m) => {
    const out = {
      name: m.name,
      pbrMetallicRoughness: { baseColorFactor: m.color ?? [1, 1, 1, 1], metallicFactor: m.metallic ?? 0, roughnessFactor: m.roughness ?? 0.85 },
      doubleSided: !!m.doubleSided,
    };
    if (m.texture) out.pbrMetallicRoughness.baseColorTexture = { index: addTexture(m.texture) };
    if (m.normalTexture) out.normalTexture = { index: addTexture(m.normalTexture) };
    if (m.specular !== undefined) {
      out.extensions = { KHR_materials_specular: { specularFactor: m.specular } };
      usesSpecular = true;
    }
    if (m.alphaCutoff !== undefined) {
      out.alphaMode = 'MASK';
      out.alphaCutoff = m.alphaCutoff;
    }
    return out;
  });
  const meshes = model.meshes.map((mesh) => ({
    name: mesh.name,
    primitives: mesh.primitives.map((p) => {
      const n = p.positions.length / 3;
      const attributes = {
        POSITION: addAccessor(new Float32Array(p.positions), 'VEC3', 5126, 34962, true),
        NORMAL: addAccessor(new Float32Array(p.normals), 'VEC3', 5126, 34962),
        TEXCOORD_0: addAccessor(new Float32Array(p.uvs), 'VEC2', 5126, 34962),
      };
      if (p.uvs2) attributes.TEXCOORD_1 = addAccessor(new Float32Array(p.uvs2), 'VEC2', 5126, 34962);
      const idx = n > 65535 ? new Uint32Array(p.indices) : new Uint16Array(p.indices);
      return { attributes, indices: addAccessor(idx, 'SCALAR', n > 65535 ? 5125 : 5123, 34963), material: p.material, mode: 4 };
    }),
  }));
  const nodes = [{ name: model.name, children: meshes.map((_, i) => i + 1) }, ...meshes.map((m, i) => ({ name: m.name, mesh: i }))];
  const json = {
    asset: { version: '2.0', generator: 'pia-forest-gen' },
    ...(usesSpecular ? { extensionsUsed: ['KHR_materials_specular'] } : {}),
    scene: 0,
    scenes: [{ nodes: [0] }],
    nodes,
    meshes,
    materials,
    ...(textures.length ? { textures, images, samplers: [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }] } : {}),
    accessors,
    bufferViews,
    buffers: [{ byteLength }],
  };
  let jsonBuf = Buffer.from(JSON.stringify(json));
  if (jsonBuf.length % 4) jsonBuf = Buffer.concat([jsonBuf, Buffer.alloc(4 - (jsonBuf.length % 4), 0x20)]);
  const bin = Buffer.concat(chunks);
  const total = 12 + 8 + jsonBuf.length + 8 + bin.length;
  const header = Buffer.alloc(12);
  header.writeUInt32LE(0x46546c67, 0);
  header.writeUInt32LE(2, 4);
  header.writeUInt32LE(total, 8);
  const jh = Buffer.alloc(8);
  jh.writeUInt32LE(jsonBuf.length, 0);
  jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8);
  bh.writeUInt32LE(bin.length, 0);
  bh.writeUInt32LE(0x004e4942, 4);
  return Buffer.concat([header, jh, jsonBuf, bh, bin]);
}

/** Geometry builder: quads / cylinders appended to one primitive. */
export class Geo {
  constructor() {
    this.positions = [];
    this.normals = [];
    this.uvs = [];
    this.indices = [];
  }
  vert(p, n, uv) {
    this.positions.push(p[0], p[1], p[2]);
    const l = Math.hypot(n[0], n[1], n[2]) || 1;
    this.normals.push(n[0] / l, n[1] / l, n[2] / l);
    this.uvs.push(uv[0], uv[1]);
    return this.positions.length / 3 - 1;
  }
  /** A card (quad a-b-c-d counter-clockwise seen from its front) drawn from both sides with the same normals. */
  card(a, b, c, d, nA, nB, nC, nD, uvs = [[0, 0], [1, 0], [1, 1], [0, 1]], twoSided = true) {
    const i = [this.vert(a, nA, uvs[0]), this.vert(b, nB, uvs[1]), this.vert(c, nC, uvs[2]), this.vert(d, nD, uvs[3])];
    this.indices.push(i[0], i[1], i[2], i[0], i[2], i[3]);
    if (twoSided) {
      // the back faces share the vertices (same normals: lit like the front)
      const j = i;
      this.indices.push(j[0], j[2], j[1], j[0], j[3], j[2]);
    }
  }
  /** Tapered cylinder from p0 (radius r0) to p1 (radius r1), `seg` sides, `rings` rows; uv u around (× uScale), v along (metres / vScale). */
  cylinder(p0, p1, r0, r1, seg = 8, rings = 4, uScale = 1, vScale = 2) {
    const ax = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const len = Math.hypot(...ax);
    const dir = ax.map((v) => v / len);
    // a frame around the axis
    const ref = Math.abs(dir[1]) < 0.95 ? [0, 1, 0] : [1, 0, 0];
    let t = cross(dir, ref);
    t = norm(t);
    const b = cross(dir, t);
    const base = this.positions.length / 3;
    for (let r = 0; r <= rings; r++) {
      const f = r / rings, rad = r0 + (r1 - r0) * f;
      const c = [p0[0] + ax[0] * f, p0[1] + ax[1] * f, p0[2] + ax[2] * f];
      for (let s = 0; s <= seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        const n = [t[0] * Math.cos(a) + b[0] * Math.sin(a), t[1] * Math.cos(a) + b[1] * Math.sin(a), t[2] * Math.cos(a) + b[2] * Math.sin(a)];
        this.vert([c[0] + n[0] * rad, c[1] + n[1] * rad, c[2] + n[2] * rad], n, [(s / seg) * uScale, (f * len) / vScale]);
      }
    }
    for (let r = 0; r < rings; r++)
      for (let s = 0; s < seg; s++) {
        const a = base + r * (seg + 1) + s, b2 = a + seg + 1;
        this.indices.push(a, a + 1, b2, a + 1, b2 + 1, b2);
      }
  }
  primitive(material) {
    return { positions: this.positions, normals: this.normals, uvs: this.uvs, indices: this.indices, material };
  }
}

export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const norm = (a) => {
  const l = Math.hypot(...a) || 1;
  return a.map((v) => v / l);
};
