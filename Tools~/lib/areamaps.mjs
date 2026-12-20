// The walk grids of every area (Data/Walk.json = Cloudvale, Data/Walk <Area name>.json for the others, as
// World.load reads them) for the Node tests: which area a point is in, its grid, a GuidePlanner per area and where
// the player can arrive in it (Cloudvale: the start; other areas: their travel destinations, Places.json "travel").

export function decodeWalk(walk) {
  const bin = Buffer.from(walk.rle, 'base64').toString('latin1');
  const grid = new Uint8Array(walk.width * walk.height);
  for (let i = 0, k = 0; i < bin.length; i += 2) {
    grid.fill(bin.charCodeAt(i), k, k + bin.charCodeAt(i + 1));
    k += bin.charCodeAt(i + 1);
  }
  return { width: walk.width, height: walk.height, ox: walk.origin[0], oz: walk.origin[1], grid };
}

export function loadAreas(readJson, GuidePlanner) {
  const places = readJson('Data/Places.json');
  const areas = places.areas ?? [{ id: 'cloudvale', name: 'Cloudvale', bounds: [-1e9, -1e9, 2e9, 2e9] }];
  const maps = new Map();
  for (const a of areas) maps.set(a.id, decodeWalk(readJson(a.id === 'cloudvale' ? 'Data/Walk.json' : `Data/Walk ${a.name}.json`)));
  const planners = new Map([...maps].map(([id, m]) => [id, new GuidePlanner(m)]));
  const inside = (a, x, z) => x >= a.bounds[0] && z >= a.bounds[1] && x < a.bounds[0] + a.bounds[2] && z < a.bounds[1] + a.bounds[3];
  const areaAt = (x, z) => (areas.find((a) => a.id !== 'cloudvale' && inside(a, x, z)) ?? areas.find((a) => a.id === 'cloudvale') ?? areas[0]).id;
  const walkable = (x, z) => {
    const m = maps.get(areaAt(x, z));
    const i = Math.floor(x - m.ox), j = Math.floor(z - m.oz);
    return i >= 0 && j >= 0 && i < m.width && j < m.height && (m.grid[j * m.width + i] & 1) === 1;
  };
  const starts = (area) => (area === 'cloudvale' ? [places.start] : Object.values(places.travel ?? {}).filter((d) => d.area === area).map((d) => d.pos));
  return { places, areas, maps, planners, areaAt, walkable, starts, planner: (x, z) => planners.get(areaAt(x, z)) };
}
