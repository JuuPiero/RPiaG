// Particle bursts (hits, magic, chests, level-ups...) from the inactive templates under "FX" in the scene,
// pooled; plus the ambient emitters that follow the party (motes by day, fireflies in the forest, ash in the
// castle) switched by region.
import { GameObject, ParticleSystem, Time, Transform, Vector3, instantiate } from '@pia/core';

export type FxKind = 'sparkle' | 'light' | 'ash' | 'hit' | 'fire' | 'ice' | 'heal' | 'dark' | 'wind' | 'levelup' | 'poison' | 'break' | 'dust';

interface Live { go: GameObject; until: number; kind: FxKind }

export class Fx {
  private templates = new Map<string, GameObject>();
  private pool = new Map<string, GameObject[]>();
  private live: Live[] = [];
  private ambient = new Map<string, GameObject>();
  private follow: Transform | null = null;

  constructor() {
    const root = GameObject.find('FX');
    if (!root) return;
    for (const t of root.transform.children) {
      const name = t.gameObject.name;
      if (name.startsWith('FX ')) this.templates.set(name.slice(3), t.gameObject);
      if (name.startsWith('Ambient ')) this.ambient.set(name.slice(8), t.gameObject);
    }
  }

  /** One burst of `kind` at `p`. */
  burst(p: Vector3, kind: FxKind) {
    const tpl = this.templates.get(kind);
    if (!tpl) return;
    let go = this.pool.get(kind)?.pop();
    if (!go) {
      go = instantiate(tpl);
      go.name = `fx ${kind}`;
    }
    go.transform.position = p;
    go.setActive(true);
    const ps = go.getComponent(ParticleSystem);
    if (ps) {
      ps.clear();
      ps.play();
    }
    this.live.push({ go, until: Time.unscaledTime + 3, kind });
  }

  /** Ambient emitters follow `t`; `which` = the set for the region ('meadow', 'forest', 'ruins', 'none'). */
  setAmbient(t: Transform | null, which: string) {
    this.follow = t;
    for (const [name, go] of this.ambient) {
      const on = !!t && (name === which || (name === 'motes' && which !== 'none' && which !== 'ruins'));
      if (go.activeSelf !== on) go.setActive(on);
    }
  }

  update() {
    const now = Time.unscaledTime;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const l = this.live[i];
      if (now < l.until) continue;
      l.go.setActive(false);
      let list = this.pool.get(l.kind);
      if (!list) this.pool.set(l.kind, (list = []));
      list.push(l.go);
      this.live.splice(i, 1);
    }
    if (this.follow) {
      const p = this.follow.position;
      for (const go of this.ambient.values()) if (go.activeSelf) go.transform.position = p;
    }
  }
}
