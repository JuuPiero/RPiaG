// Pause menu (status, items, skills, equipment, quests, map, monster notes, save, settings + graphics + controls),
// save slots, shops.
import { Screen } from '@pia/core';
import { Sfx } from './Audio';
import { type ActionId, controls } from './Controls';
import { CRESTS, ENEMIES, FISH, FORGE_RECIPES, HEROES, ITEMS, type ItemDef, MAX_FORGE, MEALS, PASSIVES, SHOPS, SKILLS, type StatKey, TYPE_ICONS, TYPE_NAMES, passiveSlots, xpToNext } from './Data';
import { forgeBonus, forgeCost, forgedName, mealKnown } from './Life';
import type { GameManager } from './GameManager';
import { GRAPHICS_PRESETS, presetOf } from './Perf';
import { AUTO_SLOT, type Difficulty, GameState, type MemberState, type Settings, SLOT_COUNT, activePassives, formatTime, jpOf, knownPassives, skillsOf, statsOf } from './State';
import { type ListItem, esc } from './Ui';
import { World } from './World';

const STAT_NAMES: Record<StatKey, string> = { hp: 'HP', sp: 'SP', atk: 'ATK', def: 'DEF', mag: 'MAG', spd: 'SPD' };
const SLOT_NAMES = { weapon: 'Weapon', armor: 'Armor', accessory: 'Trinket' } as const;
type Slot = keyof typeof SLOT_NAMES;

export class Menus {
  constructor(private g: GameManager) {}

  private get st() {
    return this.g.state;
  }
  private get ui() {
    return this.g.ui;
  }

  itemName(id: string) {
    return ITEMS[id] ? forgedName(id, this.st.forgeLevel(id)) : id;
  }

  private memberCard(m: MemberState, extra = '') {
    const s = statsOf(m), h = HEROES[m.id];
    return `<div class="card"><i class="pt pt-${m.id}"></i><div style="flex:1"><div class="card-name">${h.name} <span class="pm-lv">Lv ${m.level}</span></div><div class="card-title">${h.title}</div>
      <div class="bar hp"><i style="width:${(100 * m.hp) / s.hp}%"></i></div><div class="pm-nums"><span>HP ${m.hp}/${s.hp}</span><span>SP ${m.sp}/${s.sp}</span></div>
      <div class="bar xp"><i style="width:${(100 * m.xp) / xpToNext(m.level)}%"></i></div><div class="pm-nums"><span>EXP</span><span>${xpToNext(m.level) - m.xp} to next level</span></div>${extra}</div></div>`;
  }

  private summaryHtml() {
    const p = this.g.player.transform.position;
    return `<h3>Party</h3>${this.st.party.map((m) => this.memberCard(m)).join('')}
      <div class="row" style="margin-top:8px"><span class="gold-line"><span class="coin"></span>${this.st.data.gold} gold</span><span>⌛ ${formatTime(this.st.data.playTime)}</span></div>
      <div class="dim">${esc(this.g.story.regionName(World.region(p.x, p.z)))}</div>`;
  }

  /** Returns true when the player chose to go back to the title screen. */
  async pauseMenu(): Promise<boolean> {
    let index = 0;
    for (;;) {
      const info = this.ui.info(this.summaryHtml(), 300, 70, 520);
      const i = await this.ui.list({
        title: 'Menu', x: 40, y: 70, width: 230, index,
        items: [
          { label: 'Status' }, { label: 'Items' }, { label: 'Skills' }, { label: 'Equipment' }, { label: 'Crests & Passives' }, { label: 'Quests' },
          { label: 'Map' }, { label: 'Monster Notes' }, { label: 'Achievements' }, { label: 'Save Journey' }, { label: 'Settings' }, { label: 'Return to Title' }, { label: 'Close' },
        ],
      });
      info.remove();
      if (i < 0 || i === 12) return false;
      index = i;
      if (i === 0) await this.statusMenu();
      if (i === 1) await this.itemMenu();
      if (i === 2) await this.skillMenu();
      if (i === 3) await this.equipMenu();
      if (i === 4) await this.crestMenu();
      if (i === 5) await this.questMenu();
      if (i === 6 && (await this.g.openMap())) return false;
      if (i === 7) await this.monsterNotes();
      if (i === 8) await this.achievementsMenu();
      if (i === 9) await this.saveMenu();
      if (i === 10) await this.settingsMenu(640, 360);
      if (i === 11) {
        const c = await this.ui.list({ title: 'Return to title?', items: [{ label: 'No' }, { label: 'Yes (unsaved progress is lost)' }], x: 640, y: 360, anchor: 'c', width: 320 });
        if (c === 1) return true;
      }
    }
  }

  private async pickMember(title: string, filter: (m: MemberState) => boolean = () => true, x = 300, y = 70): Promise<MemberState | null> {
    const list = this.st.party;
    const i = await this.ui.list({
      title, x, y, width: 300,
      items: list.map((m) => {
        const s = statsOf(m);
        return { label: HEROES[m.id].name, portrait: m.id, right: `HP ${m.hp}/${s.hp}`, disabled: !filter(m) };
      }),
    });
    return i < 0 ? null : list[i];
  }

  private async statusMenu() {
    let idx = 0;
    for (;;) {
      let info: HTMLElement | null = null;
      const show = (k: number) => {
        info?.remove();
        const m = this.st.party[k];
        const s = statsOf(m);
        const eq = (['weapon', 'armor', 'accessory'] as Slot[]).map((sl) => `<div class="row"><span class="dim">${SLOT_NAMES[sl]}</span><span>${m.equip[sl] ? ITEMS[m.equip[sl]].name : '—'}</span></div>`).join('');
        const stats = (Object.keys(STAT_NAMES) as StatKey[]).map((k2) => `<span>${STAT_NAMES[k2]} <b>${s[k2]}</b></span>`).join('');
        info = this.ui.info(
          `${this.memberCard(m)}<div class="stats">${stats}</div><h3 style="margin-top:12px">Equipment</h3>${eq}
           <h3 style="margin-top:12px">Skills</h3>${skillsOf(m).map((sk) => `<div class="row"><span>${sk.name}</span><span class="dim">${sk.sp} SP</span></div>`).join('')}
           <h3 style="margin-top:12px">Crest · Passives</h3><div class="row"><span class="dim">Crest</span><span>${m.crest ? `${CRESTS[m.crest].name} (${CRESTS[m.crest].job})` : '—'}</span></div>
           ${activePassives(m).map((p) => `<div class="row"><span>${PASSIVES[p].name}</span><span class="dim">${esc(PASSIVES[p].desc)}</span></div>`).join('')}
           <div class="dim" style="margin-top:10px">${esc(HEROES[m.id].bio)}</div>`,
          360, 70, 480,
        );
      };
      const i = await this.ui.list({ title: 'Status', x: 40, y: 70, width: 290, index: idx, items: this.st.party.map((m) => ({ label: HEROES[m.id].name, portrait: m.id })), onMove: show });
      (info as HTMLElement | null)?.remove();
      if (i < 0) return;
      idx = i;
    }
  }

  private useOnMember(m: MemberState, it: ItemDef): boolean {
    const s = statsOf(m);
    let used = false;
    if (it.revive && m.hp <= 0) {
      m.hp = Math.round(s.hp * it.revive);
      used = true;
    }
    if (it.heal && m.hp > 0 && m.hp < s.hp) {
      m.hp = Math.min(s.hp, m.hp + it.heal);
      used = true;
    }
    if (it.sp && m.hp > 0 && m.sp < s.sp) {
      m.sp = Math.min(s.sp, m.sp + it.sp);
      used = true;
    }
    if ((it.cure || it.cureAll) && m.poison) {
      m.poison = 0;
      used = true;
    }
    return used;
  }

  // ---------------------------------------------------------------- crests + passives
  private crestHtml(m: MemberState) {
    const c = m.crest ? CRESTS[m.crest] : null;
    const slots = passiveSlots(m.level);
    const act = activePassives(m);
    let html = `<h3>${HEROES[m.id].name} · Lv ${m.level}</h3>`;
    if (c) {
      const jp = jpOf(m, c.id);
      html += `<div class="crest-head"><i class="crest-dot" style="background:${c.color}"></i><b>${esc(c.name)}</b> — ${esc(c.job)}</div>
        <div class="dim">${esc(c.desc)}</div>
        <div class="row"><span class="dim">Weapon</span><span>${TYPE_ICONS[c.weapon]} ${TYPE_NAMES[c.weapon]}</span></div>
        <div class="row"><span class="dim">Bonus</span><span>${(Object.keys(c.bonus) as StatKey[]).map((k) => `${STAT_NAMES[k]} +${c.bonus[k]}`).join(', ')}</span></div>
        <div class="row"><span class="dim">JP</span><span>${jp} / ${c.masterJp}${jp >= c.masterJp ? ' ★ Mastered' : ''}</span></div>
        <div class="bar xp"><i style="width:${(100 * jp) / c.masterJp}%"></i></div>`;
      html += c.skills.map(([id, need]) => `<div class="row"><span>${jp >= need ? '✓' : '·'} ${SKILLS[id].name}</span><span class="dim">${jp >= need ? `${SKILLS[id].sp} SP` : `${need} JP`}</span></div>`).join('');
      html += `<div class="row"><span>${jp >= c.masterJp ? '✓' : '·'} ${PASSIVES[c.passive].name} (passive)</span><span class="dim">${c.masterJp} JP</span></div>`;
    } else html += '<div class="dim">No crest. Wear one to learn a second job: its skills, a second weapon and a passive when mastered. Battles give JP to the worn crest.</div>';
    html += `<h3 style="margin-top:12px">Passives (${act.length}/${slots} slots)</h3>`;
    html += knownPassives(m).map((p) => `<div class="row"><span>${act.includes(p) ? '◆' : '◇'} ${PASSIVES[p].name}</span><span class="dim">${esc(PASSIVES[p].desc)}</span></div>`).join('');
    html += '<div class="dim" style="margin-top:6px">More slots at levels 8, 15 and 22.</div>';
    return html;
  }

  private async crestMenu() {
    const m = await this.pickMember('Crests & Passives', () => true, 40, 70);
    if (!m) return;
    let idx = 0;
    for (;;) {
      const slots = passiveSlots(m.level);
      const act = activePassives(m);
      const info = this.ui.info(this.crestHtml(m), 640, 70, 520);
      const items: ListItem[] = [
        { label: 'Crest', right: m.crest ? CRESTS[m.crest].job : '—', desc: 'Wear a Lantern Crest found in the shrines of Cloudvale.' },
        ...Array.from({ length: slots }, (_, k) => ({ label: `Passive ${k + 1}`, right: act[k] ? PASSIVES[act[k]].name : '—', desc: act[k] ? PASSIVES[act[k]].desc : 'An empty slot.' })),
      ];
      const i = await this.ui.list({ title: HEROES[m.id].name, x: 330, y: 70, width: 290, index: idx, items, showDesc: true });
      info.remove();
      if (i < 0) return;
      idx = i;
      if (i === 0) {
        const owned = this.st.data.crests ?? [];
        if (!owned.length) {
          this.ui.toast('No crest found yet. Lantern Crests rest in shrines across Cloudvale.');
          continue;
        }
        const opts = ['', ...owned];
        let info2: HTMLElement | null = null;
        const c = await this.ui.list({
          title: 'Wear a crest', x: 330, y: 260, width: 300, showDesc: true,
          items: opts.map((id) => {
            if (!id) return { label: '(None)', desc: 'Take the crest off.' };
            const cr = CRESTS[id];
            const who = this.st.party.find((x) => x.crest === id && x !== m);
            return { label: cr.job, right: who ? HEROES[who.id].name : `${jpOf(m, id)} JP`, desc: `${cr.name}: ${cr.desc}` };
          }),
          onMove: (k) => {
            info2?.remove();
            const copy: MemberState = { ...m, crest: opts[k] || undefined };
            info2 = this.ui.info(this.crestHtml(copy), 640, 70, 520);
          },
        });
        (info2 as HTMLElement | null)?.remove();
        if (c < 0) continue;
        this.st.wearCrest(m, opts[c]);
        Sfx.play('confirm');
        this.ui.invalidateHud();
        continue;
      }
      const slot = i - 1;
      const free = knownPassives(m).filter((p) => !act.includes(p) || act[slot] === p);
      const opts = ['', ...free];
      const p = await this.ui.list({
        title: `Passive ${slot + 1}`, x: 330, y: 260, width: 340, showDesc: true,
        items: opts.map((id) => (id ? { label: PASSIVES[id].name, desc: PASSIVES[id].desc } : { label: '(Empty)', desc: 'Clear this slot.' })),
      });
      if (p < 0) continue;
      const next = [...act];
      if (opts[p]) next[slot] = opts[p];
      else next.splice(slot, 1);
      m.passives = next.filter(Boolean);
      const s = statsOf(m);
      m.hp = Math.min(m.hp, s.hp);
      m.sp = Math.min(m.sp, s.sp);
      Sfx.play('confirm');
      this.ui.invalidateHud();
    }
  }

  private async itemMenu() {
    let idx = 0;
    for (;;) {
      const ids = Object.keys(this.st.data.inventory).sort((a, b) => order(ITEMS[a]) - order(ITEMS[b]));
      if (!ids.length) {
        this.ui.toast('Your satchel is empty.');
        return;
      }
      const i = await this.ui.list({
        title: 'Items', x: 40, y: 70, width: 420, index: idx, showDesc: true, rows: 12,
        items: ids.map((id) => ({ label: this.itemName(id), right: `×${this.st.count(id)}`, desc: ITEMS[id].desc, tag: kindTag(ITEMS[id]) })),
      });
      if (i < 0) return;
      idx = i;
      const it = ITEMS[ids[i]];
      if (it.kind !== 'consumable' || it.escape) {
        if (it.kind !== 'consumable') this.ui.toast(it.kind === 'key' ? 'A key item.' : 'Equip it from the Equipment menu.');
        continue;
      }
      if (it.all) {
        let any = false;
        for (const m of this.st.party) any = this.useOnMember(m, it) || any;
        if (any) {
          this.st.take(it.id);
          Sfx.play('heal');
        } else Sfx.play('buzz');
        continue;
      }
      for (;;) {
        if (!this.st.count(it.id)) break;
        const m = await this.pickMember(`Use ${it.name} on`, () => true, 480, 70);
        if (!m) break;
        if (this.useOnMember(m, it)) {
          this.st.take(it.id);
          Sfx.play('heal');
          this.ui.invalidateHud();
        } else Sfx.play('buzz');
      }
    }
  }

  private async skillMenu() {
    const m = await this.pickMember('Skills of', (x) => x.hp > 0, 40, 70);
    if (!m) return;
    for (;;) {
      const skills = skillsOf(m);
      const i = await this.ui.list({
        title: `${HEROES[m.id].name} · SP ${m.sp}`, x: 360, y: 70, width: 420, showDesc: true,
        items: skills.map((sk) => ({ label: sk.name, right: `${sk.sp} SP`, desc: sk.desc + (sk.heal || sk.revive || sk.cure ? ' (usable outside battle)' : ''), disabled: !(sk.heal || sk.revive || sk.cure) || m.sp < sk.sp })),
      });
      if (i < 0) return;
      const sk = skills[i];
      const targets = sk.target === 'allAllies' ? this.st.party.filter((x) => x.hp > 0) : [];
      if (!targets.length) {
        const t = await this.pickMember(`${sk.name} cho`, () => true, 800, 70);
        if (!t) continue;
        targets.push(t);
      }
      const s = statsOf(m);
      let any = false;
      for (const t of targets) {
        const ts = statsOf(t);
        if (sk.revive && t.hp <= 0) (t.hp = Math.round(ts.hp * sk.revive)), (any = true);
        if (sk.heal && t.hp > 0 && t.hp < ts.hp) (t.hp = Math.min(ts.hp, t.hp + Math.round(s.mag * sk.heal * 2.2 + 10))), (any = true);
        if (sk.cure && t.poison) (t.poison = 0), (any = true);
      }
      if (any) {
        m.sp -= sk.sp;
        Sfx.play('heal');
        this.ui.invalidateHud();
      } else Sfx.play('buzz');
    }
  }

  private async equipMenu() {
    const m = await this.pickMember('Equip', () => true, 40, 70);
    if (!m) return;
    let slotIdx = 0;
    for (;;) {
      const slots: Slot[] = ['weapon', 'armor', 'accessory'];
      const info = this.ui.info(this.statsHtml(m, null, null), 820, 70, 300);
      const si = await this.ui.list({
        title: HEROES[m.id].name, x: 360, y: 70, width: 430, index: slotIdx,
        items: slots.map((sl) => ({ label: SLOT_NAMES[sl], right: m.equip[sl] ? ITEMS[m.equip[sl]].name : '—' })),
      });
      info.remove();
      if (si < 0) return;
      slotIdx = si;
      const slot = slots[si];
      const ids = Object.keys(this.st.data.inventory).filter((id) => ITEMS[id]?.kind === slot && (!ITEMS[id].weaponType || ITEMS[id].weaponType === HEROES[m.id].weapon));
      const options = ['', ...ids];
      let info2: HTMLElement | null = null;
      const pick = await this.ui.list({
        title: SLOT_NAMES[slot], x: 360, y: 230, width: 430, showDesc: true,
        items: options.map((id) => (id ? { label: this.itemName(id), right: `×${this.st.count(id)}`, desc: ITEMS[id].desc } : { label: '(Empty)', desc: 'Remove the equipped item.' })),
        onMove: (k) => {
          info2?.remove();
          info2 = this.ui.info(this.statsHtml(m, slot, options[k]), 820, 70, 300);
        },
      });
      (info2 as HTMLElement | null)?.remove();
      if (pick < 0) continue;
      const id = options[pick];
      if (id === m.equip[slot]) continue;
      this.st.equip(m, slot, id);
      Sfx.play('confirm');
      this.ui.invalidateHud();
    }
  }

  private statsHtml(m: MemberState, slot: Slot | null, id: string | null) {
    const now = statsOf(m);
    let next = now;
    if (slot) {
      const copy: MemberState = { ...m, equip: { ...m.equip, [slot]: id ?? '' } };
      next = statsOf(copy);
    }
    return `<h3>Stats</h3>${(Object.keys(STAT_NAMES) as StatKey[])
      .map((k) => {
        const d = next[k] - now[k];
        return `<div class="row"><span class="dim">${STAT_NAMES[k]}</span><span>${now[k]}${d ? ` → <span class="${d > 0 ? 'up' : 'down'}">${next[k]}</span>` : ''}</span></div>`;
      })
      .join('')}`;
  }

  private async questMenu() {
    const book = this.g.quests;
    const qs = Object.entries(this.st.data.quests)
      .filter(([id]) => book.def(id))
      .sort((a, b) => Number(!!book.def(b[0])!.main) - Number(!!book.def(a[0])!.main) || Number(a[1].done) - Number(b[1].done));
    const html = qs
      .map(([id, q]) => {
        const d = book.def(id)!;
        const o = d.steps[q.step]?.objective;
        const count = !q.done && o ? ` (${Math.min(o.count, book.progress(id))}/${o.count})` : '';
        const steps = q.done ? `<div class="qstep">Completed.</div>` : `<div class="qstep">▸ ${esc(book.stepText(id))}${count}</div>`;
        return `<div class="quest${q.done ? ' done' : ''}"><div class="qname${d.main ? ' main' : ''}">${d.main ? '★ ' : ''}${esc(d.title)}</div>${steps}</div>`;
      })
      .join('');
    const info = this.ui.info(`<h3>Quests</h3>${html || '<div class="dim">No quests yet.</div>'}`, 300, 70, 560);
    // pick the quest the guide trail leads to
    const open = qs.filter(([, q]) => !q.done);
    for (;;) {
      const tracked = this.g.trackedQuest();
      const items: ListItem[] = open.map(([id]) => ({ label: book.def(id)!.title, right: id === tracked ? '◆ Tracked' : '', desc: 'Space: the quest guide leads to this quest.' }));
      items.push({ label: 'Back' });
      const i = await this.ui.list({ title: 'Track Quest', x: 40, y: 70, width: 230, items, showDesc: true, index: Math.max(0, open.findIndex(([id]) => id === tracked)) });
      if (i < 0 || i >= open.length) break;
      this.st.data.tracked = open[i][0];
      Sfx.play('confirm');
    }
    info.remove();
  }

  // ---------------------------------------------------------------- saves
  /** Lists the slots; returns the chosen slot (1-based) or -1. */
  async slotList(title: string, saving: boolean, cleared = false): Promise<number> {
    const items: ListItem[] = [];
    // the Auto slot is listed for loading only
    const first = saving ? 1 : AUTO_SLOT;
    for (let i = first; i <= SLOT_COUNT; i++) {
      const d = GameState.summary(i);
      const name = i === AUTO_SLOT ? 'Auto' : `Slot ${i}`;
      if (!d) items.push({ label: `${name}: (empty)`, disabled: !saving });
      else if (cleared && !(d.flags.ending > 0)) items.push({ label: `${name}: (not cleared)`, disabled: true });
      else {
        const lead = d.party[0];
        const where = this.g.story.regionName(World.region(d.pos[0], d.pos[1]));
        items.push({ label: `${name}: ${HEROES[lead.id].name} Lv ${lead.level} · ${where}${d.ngPlus ? ` · NG+${d.ngPlus}` : ''}`, right: `${formatTime(d.playTime)}`, portrait: lead.id, desc: `${d.party.map((m) => HEROES[m.id].name).join(', ')} · ${d.gold} gold · ${new Date(d.savedAt).toLocaleString('en-GB')}` });
      }
    }
    const i = await this.ui.list({ title, items, x: 640, y: 360, anchor: 'c', width: 560, showDesc: true });
    return i < 0 ? -1 : i + first;
  }

  async saveMenu() {
    const slot = await this.slotList('Save Journey', true);
    if (slot < 0) return;
    if (GameState.summary(slot)) {
      const c = await this.ui.list({ title: 'Overwrite this slot?', items: [{ label: 'Overwrite' }, { label: 'Cancel' }], x: 640, y: 360, anchor: 'c', width: 280 });
      if (c !== 0) return;
    }
    this.g.capturePosition();
    this.st.save(slot);
    Sfx.play('save');
    this.ui.toast(`Saved to <b>slot ${slot}</b>.`);
  }

  // ---------------------------------------------------------------- settings
  /** A list of options changed with ←/→ (or Confirm = next value); `rows` gives the items, `change(i, dir)` edits. */
  private async optionList(title: string, x: number, y: number, rows: () => ListItem[], change: (i: number, dir: number) => boolean | 'open', open?: (i: number) => Promise<void>, width = 500) {
    let idx = 0;
    for (;;) {
      let handle: { setItems(items: ListItem[]): void } | null = null;
      const h = this.ui.listHandle({
        title, x, y, anchor: 'c', width, showDesc: true, items: rows(), index: idx, rows: 14,
        onSide: (i, dir) => {
          const r = change(i, dir);
          if (r === true) {
            Sfx.play('cursor');
            this.g.applySettings();
            handle?.setItems(rows());
          }
          return false;
        },
      });
      handle = h.widget;
      const i = await h.done;
      if (i < 0) break;
      idx = i;
      const r = change(i, 1);
      if (r === false) break;
      if (r === 'open') await open?.(i);
      this.g.applySettings();
    }
    GameState.saveSettings(this.g.settings);
  }

  async settingsMenu(x: number, y: number) {
    const s = this.g.settings;
    const bar = (v: number) => '▰'.repeat(Math.round(v * 10)) + '▱'.repeat(10 - Math.round(v * 10));
    const DIFFS: Difficulty[] = ['Story', 'Normal', 'Hard'];
    const cycle = <T,>(list: T[], v: T, dir: number) => list[(Math.max(0, list.indexOf(v)) + dir + list.length) % list.length];
    const rows = (): ListItem[] => [
      { label: 'Music', right: bar(s.music), desc: '←/→ music volume.' },
      { label: 'Sound Effects', right: bar(s.sfx), desc: '←/→ sound effect volume.' },
      { label: 'Text Speed', right: ['Slow', 'Normal', 'Fast', 'Instant'][[0.6, 1, 1.8, 99].indexOf(s.textSpeed)] ?? 'Normal', desc: '←/→ how fast dialogue text appears.' },
      { label: 'Difficulty', right: s.difficulty, desc: { Story: 'Weaker foes (70% HP, 75% damage) and +25% EXP: for the story.', Normal: 'The intended balance.', Hard: 'Tougher foes (135% HP, 120% damage), +10% EXP and +25% gold.' }[s.difficulty] },
      { label: 'Battle Speed', right: `×${s.battleSpeed}`, desc: `How fast battle animations play. The ${controls().hint('speed')} key switches it during a battle.` },
      { label: 'Field Monsters', right: s.encounterRate >= 1 ? 'Normal' : s.encounterRate > 0 ? 'Fewer chases' : 'Off', desc: 'Off = no random fights (story battles only).' },
      { label: 'Quest Guide', right: s.questGuide ? 'On' : 'Off', desc: 'A trail of lantern light on the ground toward the tracked quest (Menu ▸ Quests picks which).' },
      { label: 'Minimap', right: s.minimap ? 'On' : 'Off', desc: `The round map in the corner. ${controls().hint('map')} opens the world map.` },
      { label: 'Auto-Save', right: s.autoSave ? 'On' : 'Off', desc: 'Saves into the Auto slot when you enter a region, before a boss and after resting at a shrine.' },
      { label: 'Touch Controls', right: s.touch, desc: 'The on-screen stick and buttons. Auto = on phones and tablets.' },
      { label: 'Fullscreen', right: Screen.fullScreen ? 'On' : 'Off', desc: 'Fills the whole screen (F11 in a browser does too).' },
      { label: 'Graphics…', desc: 'Shadows, grass, render scale, post-processing.' },
      { label: 'Controls…', desc: 'Keyboard keys and gamepad buttons.' },
      { label: 'Done' },
    ];
    await this.optionList('Settings', x, y, rows, (i, dir) => {
      if (i === 0) s.music = Math.max(0, Math.min(1, Math.round((s.music + dir * 0.1) * 10) / 10));
      else if (i === 1) s.sfx = Math.max(0, Math.min(1, Math.round((s.sfx + dir * 0.1) * 10) / 10));
      else if (i === 2) s.textSpeed = cycle([0.6, 1, 1.8, 99], s.textSpeed, dir);
      else if (i === 3) s.difficulty = cycle(DIFFS, s.difficulty, dir);
      else if (i === 4) s.battleSpeed = s.battleSpeed > 1 ? 1 : 2;
      else if (i === 5) s.encounterRate = cycle([0, 0.5, 1], s.encounterRate, dir);
      else if (i === 6) s.questGuide = !s.questGuide;
      else if (i === 7) s.minimap = !s.minimap;
      else if (i === 8) s.autoSave = !s.autoSave;
      else if (i === 9) s.touch = cycle<Settings['touch']>(['Auto', 'On', 'Off'], s.touch, dir);
      else if (i === 10) Screen.fullScreen = !Screen.fullScreen;
      else if (i === 11 || i === 12) return 'open';
      else return false;
      return true;
    }, (i) => (i === 11 ? this.graphicsMenu() : this.controlsMenu()));
  }

  /** Settings ▸ Graphics: a preset row + each option. */
  async graphicsMenu() {
    const s = this.g.settings;
    const preset = () => presetOf(s);
    const cycle = <T,>(list: T[], v: T, dir: number) => list[(Math.max(0, list.indexOf(v)) + dir + list.length) % list.length];
    const rows = (): ListItem[] => [
      { label: 'Preset', right: preset(), desc: 'Quality = everything on. Balanced = less grass, 85% render scale. Fast = for weak graphics cards. Lite = for the weakest machines.' },
      { label: 'Shadows', right: s.shadows, desc: 'Low = shorter, simpler sun shadows. Off = none (the fastest).' },
      { label: 'Grass', right: s.grass > 0 ? `${Math.round(s.grass * 100)}%` : 'Off', desc: 'How dense the grass on the ground is (grass costs the most on weak graphics cards).' },
      { label: 'Render Scale', right: `${Math.round(s.renderScale * 100)}%`, desc: 'Draws fewer pixels and sharpens the image back up (FSR). Lower = faster.' },
      { label: 'Post-Processing', right: s.post ? 'On' : 'Off', desc: 'Bloom, color grading and the soft glow of lights.' },
      { label: 'Diorama Blur (tilt-shift)', right: s.tiltShift ? 'On' : 'Off', desc: 'Blurs the foreground / background like a miniature diorama.' },
      { label: 'Auto-Adjust', right: s.autoQuality ? 'On' : 'Off', desc: 'Lowers these settings by itself, one step at a time, while the game runs below 45 fps.' },
      { label: 'Done' },
    ];
    await this.optionList('Graphics', 640, 360, rows, (i, dir) => {
      if (i === 0) {
        const keys = Object.keys(GRAPHICS_PRESETS);
        const cur = preset();
        const k = keys[(Math.max(-1, keys.indexOf(cur)) + dir + keys.length) % keys.length];
        Object.assign(s, GRAPHICS_PRESETS[k]);
      } else if (i === 1) s.shadows = cycle<Settings['shadows']>(['Off', 'Low', 'High'], s.shadows, dir);
      else if (i === 2) s.grass = cycle([0, 0.3, 0.6, 1], s.grass, dir);
      else if (i === 3) s.renderScale = cycle([0.5, 0.67, 0.85, 1], s.renderScale, dir);
      else if (i === 4) s.post = !s.post;
      else if (i === 5) s.tiltShift = !s.tiltShift;
      else if (i === 6) s.autoQuality = !s.autoQuality;
      else return false;
      return true;
    });
  }

  /** Settings ▸ Controls: rebinds the first keyboard key / gamepad button of each action. */
  async controlsMenu() {
    const c = controls();
    let idx = 0;
    for (;;) {
      const defs = c.defs.filter((d) => d.rebind);
      const items: ListItem[] = defs.map((d) => ({ label: d.label, right: `${c.name(d.id, 'Keyboard')}  ·  ${c.name(d.id, 'Gamepad')}`, desc: 'Confirm, then press the new key or button. Esc cancels.' }));
      items.push({ label: 'Reset to Defaults', desc: 'Every key and button back to the default layout.' }, { label: 'Done' });
      const i = await this.ui.list({ title: 'Controls · Keyboard · Gamepad', x: 640, y: 360, anchor: 'c', width: 560, showDesc: true, items, index: idx, rows: 14 });
      if (i < 0 || i === items.length - 1) return;
      idx = i;
      if (i === defs.length) {
        c.resetBindings();
        this.ui.toast('Controls reset to the defaults.');
        continue;
      }
      const d = defs[i];
      const which = await this.ui.list({ title: d.label, x: 640, y: 360, anchor: 'c', width: 300, items: [{ label: `Keyboard key (${c.name(d.id, 'Keyboard')})` }, { label: `Gamepad button (${c.name(d.id, 'Gamepad')})` }] });
      if (which < 0) continue;
      const group = which === 0 ? 'Keyboard' : 'Gamepad';
      const note = this.ui.info(`<h3>${esc(d.label)}</h3>Press a ${group === 'Keyboard' ? 'key' : 'gamepad button'}…<div class="dim">Esc cancels.</div>`, 640 - 160, 300, 320);
      const ok = await c.rebind(d.id as ActionId, group);
      note.remove();
      Sfx.play(ok ? 'confirm' : 'cancel');
      if (ok) this.ui.toast(`${esc(d.label)}: <b>${esc(c.name(d.id, group))}</b>`);
      this.g.refreshHints();
    }
  }

  // ---------------------------------------------------------------- monster notes
  /** Achievements: unlocked ones with their date, hidden ones as ??? until then. */
  async achievementsMenu() {
    const book = this.g.achievements;
    if (!book) return;
    book.check();
    const items: ListItem[] = book.defs.map((a) => {
      const at = book.unlocked[a.id];
      const secret = a.hidden && !at;
      return {
        label: `${secret ? '❔' : a.icon}  ${secret ? '???' : a.name}`,
        right: at ? '✓' : '',
        desc: secret ? 'A secret of the journey.' : `${a.desc}${at ? ` · unlocked ${new Date(at).toLocaleDateString('en-GB')}` : ''}`,
        disabled: !at,
      };
    });
    await this.ui.list({ title: `Achievements · ${book.count}/${book.defs.length}`, x: 640, y: 360, anchor: 'c', width: 560, showDesc: true, items, rows: 12 });
  }

  /** Every foe met: weaknesses found, defeats, where it lives; a reward for full pages. */
  async monsterNotes() {
    const ids = Object.keys(ENEMIES);
    const st = this.st;
    let idx = 0;
    for (;;) {
      let info: HTMLElement | null = null;
      const seen = (id: string) => st.flag(`seen:${id}`) > 0;
      const show = (k: number) => {
        info?.remove();
        const id = ids[k], e = ENEMIES[id];
        if (!seen(id)) {
          info = this.ui.info(`<h3>???</h3><div class="dim">Not met yet.</div>`, 420, 70, 440);
          return;
        }
        const weak = e.weak.map((t) => (st.flag(`weak:${id}:${t}`) > 0 ? `<span class="wk">${TYPE_ICONS[t]} ${TYPE_NAMES[t]}</span>` : '<span class="wk unknown">?</span>')).join(' ');
        const drops = (e.drops ?? []).map(([d, p]) => `${ITEMS[d].name} (${Math.round(p * 100)}%)`).join(', ') || '—';
        const where = this.g.habitats(id);
        const traits: string[] = [];
        if (e.charge) traits.push(`Gathers power for <b>${SKILLS[e.charge.skill].name}</b> — Break it to cancel the blow.`);
        if (e.mech === 'submerge') traits.push('Dives under the water every other turn: only Bow, Ice and Wind reach it then.');
        if (e.mech === 'stance' && e.stances) traits.push(`Changes stance every 3 rounds (Sun by day, Moon by night): weak to ${e.stances.sun.map((t) => TYPE_NAMES[t]).join(' / ')} or ${e.stances.moon.map((t) => TYPE_NAMES[t]).join(' / ')}.`);
        if (e.mech === 'tailwind') traits.push('Acts twice when the wind blows strong (storms) or when wounded.');
        if (e.boss) traits.push('Shrugs off Sleep, Stun and webs.');
        info = this.ui.info(
          `<div class="mon-card"><i class="mon mon-${e.sheet}"></i><div><h3>${esc(e.name)}${e.boss ? ' <span class="boss">BOSS</span>' : ''}</h3>
           <div class="row"><span class="dim">HP</span><span>${e.stats.hp}</span></div><div class="row"><span class="dim">Shields</span><span>🛡 ${e.shields}</span></div>
           <div class="row"><span class="dim">Defeated</span><span>${st.flag(`kills:${id}`)}</span></div></div></div>
           <h3 style="margin-top:10px">Weaknesses</h3><div class="weaks">${weak}</div>
           <h3 style="margin-top:10px">Spoils</h3><div>${esc(drops)} · ${e.xp} EXP · ${e.gold} gold</div>
           <h3 style="margin-top:10px">Habitat</h3><div class="dim">${esc(where || 'Unknown')}</div>${traits.length ? `<h3 style="margin-top:10px">Traits</h3>${traits.map((t) => `<div class="dim">• ${t}</div>`).join('')}` : ''}`,
          420, 70, 460,
        );
      };
      const done = ids.filter((id) => this.complete(id)).length;
      const i = await this.ui.list({
        title: `Monster Notes · ${done}/${ids.length}`, x: 40, y: 70, width: 360, index: idx, rows: 12,
        items: ids.map((id) => ({ label: seen(id) ? ENEMIES[id].name : '???', right: this.complete(id) ? '★' : seen(id) ? '' : '', desc: '' })),
        onMove: show,
      });
      (info as HTMLElement | null)?.remove();
      if (i < 0) break;
      idx = i;
    }
    this.notesRewards();
  }

  /** A page is complete when the foe was defeated and every weakness found. */
  complete(id: string) {
    const e = ENEMIES[id];
    return this.st.flag(`kills:${id}`) > 0 && e.weak.every((t) => this.st.flag(`weak:${id}:${t}`) > 0);
  }

  /** Rewards for complete pages (given once, checked after battles and when the notes close). */
  notesRewards() {
    const ids = Object.keys(ENEMIES).filter((id) => !ENEMIES[id].boss);
    const n = ids.filter((id) => this.complete(id)).length;
    const give = (flag: string, need: number, item: string) => {
      if (n >= need && !this.st.flag(flag)) {
        this.st.setFlag(flag);
        this.g.give(item);
        this.ui.toast(`Monster Notes: ${need} pages complete!`);
      }
    };
    give('notes:half', Math.ceil(ids.length / 2), 'naturalist');
    give('notes:all', ids.length, 'monocle');
  }

  // ---------------------------------------------------------------- forge (Gorm), kitchen (Bram), fishing log
  /** "Slime Gel 1/2 · 80 gold": what a recipe needs, short ones in red. */
  private needsHtml(items: Record<string, number>, gold: number) {
    const parts = Object.entries(items).map(([id, n]) => {
      const have = this.st.count(id);
      return `<span class="${have >= n ? 'up' : 'down'}">${ITEMS[id].name} ${have}/${n}</span>`;
    });
    parts.push(`<span class="${this.st.data.gold >= gold ? 'up' : 'down'}">${gold} gold</span>`);
    return parts.join(' · ');
  }
  private canPay(items: Record<string, number>, gold: number) {
    return this.st.data.gold >= gold && Object.entries(items).every(([id, n]) => this.st.count(id) >= n);
  }
  private pay(items: Record<string, number>, gold: number) {
    this.st.data.gold -= gold;
    for (const [id, n] of Object.entries(items)) this.st.take(id, n);
  }
  private statText(b: Partial<Record<StatKey, number>>) {
    return (Object.keys(b) as StatKey[]).map((k) => `${STAT_NAMES[k]} +${b[k]}`).join(', ');
  }

  async forge(title: string) {
    for (;;) {
      const c = await this.ui.list({ title, items: [{ label: 'Temper a weapon', desc: 'Raise a weapon up to +5 with monster materials.' }, { label: 'Forge new gear', desc: 'Gear only Gorm can make, from what you bring him.' }, { label: 'Leave' }], x: 1090, y: 560, anchor: 'br', width: 260, showDesc: false });
      if (c === 0) await this.forgeUpgrade();
      else if (c === 1) await this.forgeNew();
      else return;
    }
  }

  private async forgeUpgrade() {
    let idx = 0;
    for (;;) {
      const ids = new Set<string>();
      for (const m of this.st.party) if (m.equip.weapon) ids.add(m.equip.weapon);
      for (const k of Object.keys(this.st.data.inventory)) if (ITEMS[k]?.kind === 'weapon') ids.add(k);
      const list = [...ids];
      if (!list.length) return this.ui.toast('You have no weapons to temper.');
      const info = this.ui.info('', 540, 70, 420);
      const i = await this.ui.list({
        title: 'Temper a weapon', x: 40, y: 70, width: 470, index: idx, showDesc: true,
        items: list.map((id) => {
          const lv = this.st.forgeLevel(id), cost = forgeCost(lv);
          return { label: this.itemName(id), right: cost ? `→ +${lv + 1}` : 'Max', disabled: !cost || !this.canPay(cost.items, cost.gold), desc: cost ? `Next: ${this.statText(forgeBonus(id, lv + 1))} in all` : 'Tempered as far as iron goes.' };
        }),
        onMove: (k) => {
          const id = list[k], lv = this.st.forgeLevel(id), cost = forgeCost(lv);
          info.innerHTML = `<h3>${esc(this.itemName(id))}</h3><div class="dim">${esc(ITEMS[id].desc)}</div><div style="margin-top:8px">Now: ${this.statText(forgeBonus(id, lv)) || 'no tempering'}</div>${cost ? `<div style="margin-top:6px">Needs: ${this.needsHtml(cost.items, cost.gold)}</div>` : ''}<div class="dim" style="margin-top:6px">Every copy of the weapon shares its tempering. Max +${MAX_FORGE}.</div>`;
        },
      });
      info.remove();
      if (i < 0) return;
      idx = i;
      const id = list[i], lv = this.st.forgeLevel(id), cost = forgeCost(lv);
      if (!cost || !this.canPay(cost.items, cost.gold)) continue;
      this.pay(cost.items, cost.gold);
      await this.forgeScene();
      this.st.setForgeLevel(id, lv + 1);
      this.ui.toast(`<b>${esc(this.itemName(id))}</b>: ${this.statText(forgeBonus(id, lv + 1))}`);
      this.ui.invalidateHud();
    }
  }

  private async forgeNew() {
    let idx = 0;
    for (;;) {
      const info = this.ui.info('', 540, 70, 420);
      const i = await this.ui.list({
        title: 'Forge new gear', x: 40, y: 70, width: 470, index: idx, showDesc: true,
        items: FORGE_RECIPES.map((r) => ({ label: ITEMS[r.id].name, right: `Owned ${this.st.owned(r.id)}`, disabled: !this.canPay(r.items, r.gold), desc: ITEMS[r.id].desc, tag: kindTag(ITEMS[r.id]) })),
        onMove: (k) => {
          const r = FORGE_RECIPES[k], it = ITEMS[r.id];
          info.innerHTML = `<h3>${esc(it.name)}</h3><div>${this.statText(it.bonus ?? {})}${it.weaponType ? ` · ${TYPE_NAMES[it.weaponType]}` : ''}</div><div style="margin-top:6px">Needs: ${this.needsHtml(r.items, r.gold)}</div>`;
        },
      });
      info.remove();
      if (i < 0) return;
      idx = i;
      const r = FORGE_RECIPES[i];
      if (!this.canPay(r.items, r.gold)) continue;
      this.pay(r.items, r.gold);
      await this.forgeScene();
      this.st.give(r.id);
      this.ui.toast(`Gorm forged <b>${ITEMS[r.id].name}</b>! (Equip it from Menu ▸ Equipment)`);
    }
  }

  /** Hammer blows behind a dimmed screen. */
  private async forgeScene() {
    await this.ui.fade(0.7, 0.25);
    for (const s of ['hit', 'hit', 'crit', 'fire'] as const) {
      Sfx.play(s);
      await this.g.wait(0.28);
    }
    await this.ui.fade(0, 0.3);
    Sfx.play('levelup');
  }

  async cook(title: string) {
    let idx = 0;
    for (;;) {
      const known = Object.values(MEALS).filter((m) => mealKnown(m, (f) => this.st.flag(f), (f) => this.st.caught(f)));
      const meal = this.st.data.meal;
      const now = meal ? `<div class="dim">Eaten: ${esc(MEALS[meal.id]?.name ?? '')} (${meal.battles} battles left)</div>` : '<div class="dim">Nothing eaten yet.</div>';
      const info = this.ui.info('', 540, 70, 420);
      const i = await this.ui.list({
        title: `${title} · Meals`, x: 40, y: 70, width: 470, index: idx, showDesc: true,
        items: known.map((m) => ({ label: m.name, right: `${m.battles} battles`, disabled: !this.canPay(m.items, m.gold), desc: m.desc })),
        onMove: (k) => {
          const m = known[k];
          if (m) info.innerHTML = `<h3>${esc(m.name)}</h3><div>${esc(m.desc)}</div><div style="margin-top:6px">Needs: ${this.needsHtml(m.items, m.gold)}</div><div style="margin-top:8px">${now}</div><div class="dim">One meal at a time: a new one replaces the last. More recipes come from new catches and friends.</div>`;
        },
      });
      info.remove();
      if (i < 0) return;
      idx = i;
      const m = known[i];
      if (!this.canPay(m.items, m.gold)) continue;
      this.pay(m.items, m.gold);
      Sfx.play('heal');
      this.st.eat(m.id);
      for (const p of this.st.party) {
        const s = statsOf(p);
        p.hp = Math.min(s.hp, p.hp + Math.round(s.hp * 0.25));
      }
      this.ui.toast(`The party eats <b>${esc(m.name)}</b>: ${esc(m.desc)}`);
      this.ui.invalidateHud();
      return;
    }
  }

  /** The fish caught so far (Wendel's record board). */
  async fishLog() {
    const all = Object.values(FISH).filter((f) => f.id !== 'oldboot');
    const rows = all.map((f) => {
      const c = this.st.data.fish?.[f.id];
      return c ? `<div class="row"><span>${ITEMS[f.id].name}</span><span>×${c.n} · best ${c.best.toFixed(1)} cm</span></div>` : '<div class="row"><span class="dim">???</span><span class="dim">—</span></div>';
    });
    const caught = all.filter((f) => this.st.caught(f.id) > 0).length;
    const el = this.ui.info(`<h3>Fishing Log · ${caught}/${all.length}</h3>${rows.join('')}`, 640 - 220, 90, 440);
    await this.ui.list({ title: 'Fishing Log', items: [{ label: 'Close' }], x: 640, y: 600, anchor: 'c', width: 200 });
    el.remove();
  }

  // ---------------------------------------------------------------- shops
  async shop(id: string, title: string) {
    for (;;) {
      const c = await this.ui.list({ title, items: [{ label: 'Buy' }, { label: 'Sell' }, { label: 'Leave' }], x: 1090, y: 560, anchor: 'br', width: 220 });
      if (c === 0) await this.buy(id, title);
      else if (c === 1) await this.sell();
      else return;
    }
  }

  private goldInfo() {
    return this.ui.info(`<div class="gold-line"><span class="coin"></span> ${this.st.data.gold} gold</div>`, 1240, 70, 200, 'tr');
  }

  private async buy(id: string, title: string) {
    let idx = 0;
    for (;;) {
      const ids = SHOPS[id];
      let gold = this.goldInfo();
      let stat: HTMLElement | null = null;
      const i = await this.ui.list({
        title: `${title} · Buy`, x: 40, y: 70, width: 480, index: idx, showDesc: true, rows: 12,
        items: ids.map((k) => ({ label: ITEMS[k].name, right: `${ITEMS[k].price} gold`, desc: `${ITEMS[k].desc}  (Owned: ${this.st.owned(k)})`, disabled: ITEMS[k].price > this.st.data.gold, tag: kindTag(ITEMS[k]) })),
        onMove: (k) => {
          stat?.remove();
          stat = null;
          const it = ITEMS[ids[k]];
          if (it.kind === 'weapon' || it.kind === 'armor' || it.kind === 'accessory') {
            const rows = this.st.party
              .map((m) => {
                if (it.weaponType && it.weaponType !== HEROES[m.id].weapon) return `<div class="row"><span>${HEROES[m.id].name}</span><span class="dim">can't equip</span></div>`;
                const now = statsOf(m), next = statsOf({ ...m, equip: { ...m.equip, [it.kind]: it.id } });
                const diff = (Object.keys(STAT_NAMES) as StatKey[]).filter((s) => next[s] !== now[s]).map((s) => `${STAT_NAMES[s]} <span class="${next[s] > now[s] ? 'up' : 'down'}">${next[s] - now[s] > 0 ? '+' : ''}${next[s] - now[s]}</span>`);
                return `<div class="row"><span>${HEROES[m.id].name}</span><span>${diff.join(' ') || '<span class="dim">=</span>'}</span></div>`;
              })
              .join('');
            stat = this.ui.info(`<h3>Compare</h3>${rows}`, 540, 70, 360);
          }
        },
      });
      gold.remove();
      (stat as HTMLElement | null)?.remove();
      if (i < 0) return;
      idx = i;
      const it = ITEMS[ids[i]];
      if (this.st.data.gold < it.price) continue;
      this.st.data.gold -= it.price;
      this.st.give(it.id);
      Sfx.play('coin');
      this.ui.toast(`Bought <b>${it.name}</b>`);
      gold = this.goldInfo();
      gold.remove();
    }
  }

  private async sell() {
    let idx = 0;
    for (;;) {
      const ids = Object.keys(this.st.data.inventory).filter((k) => ITEMS[k] && ITEMS[k].kind !== 'key');
      if (!ids.length) return;
      const gold = this.goldInfo();
      const price = (k: string) => Math.max(5, Math.floor((ITEMS[k].price || 300) / 2));
      const i = await this.ui.list({ title: 'Sell', x: 40, y: 70, width: 480, index: idx, showDesc: true, items: ids.map((k) => ({ label: ITEMS[k].name, right: `×${this.st.count(k)} · ${price(k)} gold`, desc: ITEMS[k].desc })) });
      gold.remove();
      if (i < 0) return;
      idx = Math.min(i, ids.length - 2);
      this.st.take(ids[i]);
      this.st.data.gold += price(ids[i]);
      Sfx.play('coin');
    }
  }
}

function order(it: ItemDef) {
  return { consumable: 0, weapon: 1, armor: 2, accessory: 3, material: 4, key: 5 }[it.kind];
}
function kindTag(it: ItemDef) {
  return { consumable: 'Use', weapon: 'Weapon', armor: 'Armor', accessory: 'Trinket', material: 'Material', key: 'Key' }[it.kind];
}

