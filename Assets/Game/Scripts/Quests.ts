// The quest system: definitions from Story/Quests.json, progress in the save (GameState.data.quests).
// Steps with an objective ({ collect, count } / { defeat, count }) advance by themselves when it is met;
// other steps are moved by the story (ink set_step / finish_quest). Finishing gives the quest's rewards.
import { Sfx } from './Audio';
import type { GameState } from './State';
import type { QuestDef, QuestsFile } from './StorySpec';

export interface QuestEvents {
  toast(html: string): void;
  give(item: string, n: number): void;
  tr(text: string): string;
}

export class QuestBook {
  constructor(private file: QuestsFile, private st: () => GameState, private ev: QuestEvents) {}

  def(id: string): QuestDef | null {
    return this.file.quests[id] ?? null;
  }
  ids() {
    return Object.keys(this.file.quests);
  }
  isFlag(name: string) {
    return name in this.file.flags;
  }

  /** -1 = not started. */
  step(id: string) {
    return this.st().data.quests[id]?.step ?? -1;
  }
  done(id: string) {
    return !!this.st().data.quests[id]?.done;
  }

  start(id: string) {
    const d = this.def(id);
    if (!d || this.st().data.quests[id]) return;
    this.st().data.quests[id] = { step: 0, done: false, n: 0 };
    if (!d.main) {
      this.ev.toast(`New quest: <b>${this.ev.tr(d.title)}</b>`);
      Sfx.play('confirm');
    }
    this.refresh();
  }

  setStep(id: string, step: number) {
    const d = this.def(id);
    if (!d) return;
    this.start(id);
    const q = this.st().data.quests[id];
    if (q.done || step <= q.step) {
      if (step === 0 && d.main) this.announce(id);
      return;
    }
    if (step >= d.steps.length) return this.finish(id);
    q.step = step;
    q.n = 0;
    this.announce(id);
    this.refresh();
  }

  finish(id: string) {
    const d = this.def(id);
    if (!d) return;
    this.start(id);
    const q = this.st().data.quests[id];
    if (q.done) return;
    q.done = true;
    if (!d.main) {
      this.ev.toast(`Quest complete: <b>${this.ev.tr(d.title)}</b>`);
      Sfx.play('levelup');
    }
    const r = d.rewards;
    if (r?.gold) {
      this.st().data.gold += r.gold;
      Sfx.play('coin');
      this.ev.toast(`Received <b>${r.gold} gold</b>`);
    }
    for (const [item, n] of Object.entries(r?.items ?? {})) this.ev.give(item, n);
  }

  /** Count toward the current step's objective. */
  progress(id: string) {
    const d = this.def(id);
    const q = this.st().data.quests[id];
    if (!d || !q || q.done) return 0;
    const o = d.steps[q.step]?.objective;
    if (!o) return 0;
    return o.collect ? this.st().count(o.collect) : q.n ?? 0;
  }

  /** A monster died in battle. */
  onDefeat(enemy: string) {
    for (const [id, q] of Object.entries(this.st().data.quests)) {
      const o = this.def(id)?.steps[q.step]?.objective;
      if (!q.done && o?.defeat === enemy) q.n = (q.n ?? 0) + 1;
    }
    this.refresh();
  }

  /** Advances every step whose objective is met (after loot, purchases, battles). */
  refresh() {
    for (const [id, q] of Object.entries(this.st().data.quests)) {
      const d = this.def(id);
      if (!d || q.done) continue;
      const o = d.steps[q.step]?.objective;
      if (o && this.progress(id) >= o.count && q.step + 1 < d.steps.length) {
        q.step++;
        q.n = 0;
        this.announce(id);
      }
    }
  }

  private announce(id: string) {
    const d = this.def(id)!;
    const text = this.stepText(id);
    if (text) this.ev.toast(`${d.main ? 'New objective' : this.ev.tr(d.title)}: <b>${text}</b>`);
  }

  /** The current step of a quest, translated ('' when not started). */
  stepText(id: string) {
    const d = this.def(id);
    const q = this.st().data.quests[id];
    if (!d || !q) return '';
    if (q.done) return d.doneText ? this.ev.tr(d.doneText) : '';
    return this.ev.tr(d.steps[q.step]?.text ?? '');
  }
}
