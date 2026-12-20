import { Time } from '@pia/core';
import type { Settings } from './State';

/** The graphics part of the settings that presets set. */
export type GraphicsSettings = Pick<Settings, 'shadows' | 'grass' | 'renderScale' | 'post' | 'tiltShift'>;

/** Settings ▸ Graphics presets, best first. */
export const GRAPHICS_PRESETS: Record<string, GraphicsSettings> = {
  Quality: { shadows: 'High', grass: 1, renderScale: 1, post: true, tiltShift: true },
  Balanced: { shadows: 'High', grass: 0.6, renderScale: 0.85, post: true, tiltShift: true },
  Fast: { shadows: 'Low', grass: 0.3, renderScale: 0.67, post: false, tiltShift: false },
  Lite: { shadows: 'Off', grass: 0, renderScale: 0.5, post: false, tiltShift: false },
};

export type PresetName = keyof typeof GRAPHICS_PRESETS;

/** The preset matching the settings, or 'Custom'. */
export function presetOf(s: GraphicsSettings): string {
  for (const [k, p] of Object.entries(GRAPHICS_PRESETS)) {
    if (p.shadows === s.shadows && p.grass === s.grass && p.renderScale === s.renderScale && p.post === s.post && p.tiltShift === s.tiltShift) return k;
  }
  return 'Custom';
}

/**
 * A first guess of the machine's class, for the first run (no saved settings): the GPU's name and the
 * number of CPU cores. Integrated / mobile GPUs and software rendering start on lighter presets; the
 * frame-time watcher (AutoQuality) lowers them further if the game still runs slowly.
 */
export function guessPreset(): PresetName {
  let gpu = '';
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') ?? canvas.getContext('webgl');
    if (gl) {
      const info = gl.getExtension('WEBGL_debug_renderer_info');
      gpu = String(info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch {
    /* no WebGL info: judge by the CPU only */
  }
  const cores = navigator.hardwareConcurrency || 4;
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 8;
  const mobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
  if (/SwiftShader|llvmpipe|Software|Basic Render/i.test(gpu) || cores <= 2 || memory <= 2) return 'Lite';
  const integrated = /Intel|UHD|Iris|HD Graphics|Mali|Adreno|PowerVR|Apple GPU|Vega \d+ Graphics|Radeon\(TM\) Graphics/i.test(gpu);
  if (mobile || cores <= 4 || memory <= 4) return integrated || mobile ? 'Lite' : 'Fast';
  if (integrated) return 'Fast';
  return /GTX 9|GTX 10|GTX 16|MX\d|RX 5[0-9]0\b/i.test(gpu) ? 'Balanced' : 'Quality';
}

/**
 * Watches the frame time while exploring and lowers the graphics one step at a time (render scale,
 * grass, post-processing, shadows) while the game stays below ~45 fps. It never raises them (the
 * player does, in Settings ▸ Graphics), so it can't go back and forth.
 */
export class AutoQuality {
  private times = new Float32Array(240);
  private n = 0;
  private cooldown = 6;

  /** Call once per frame while the field is playing; returns a message when it lowered something. */
  update(s: Settings): string | null {
    const dt = Time.unscaledDeltaTime;
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      this.n = 0;
      return null;
    }
    // a hidden tab / a breakpoint / a loading hitch: not the game's pace
    if (dt > 0.25) return null;
    this.times[this.n++] = dt;
    if (this.n < this.times.length) return null;
    this.n = 0;
    const sorted = Array.from(this.times).sort((a, b) => a - b);
    const median = sorted[sorted.length >> 1];
    if (median < 1 / 45) return null;
    this.cooldown = 4; // let the change settle (shaders, grass patches) before judging again
    return lowerOneStep(s);
  }
}

/** Lowers the most expensive setting that is still above the Lite preset; null when nothing is left. */
export function lowerOneStep(s: Settings): string | null {
  if (s.renderScale > 0.67) {
    s.renderScale = 0.67;
    return 'render scale';
  }
  if (s.grass > 0.3) {
    s.grass = 0.3;
    return 'grass';
  }
  if (s.post || s.tiltShift) {
    s.post = false;
    s.tiltShift = false;
    return 'post-processing';
  }
  if (s.shadows === 'High') {
    s.shadows = 'Low';
    return 'shadows';
  }
  if (s.renderScale > 0.5) {
    s.renderScale = 0.5;
    return 'render scale';
  }
  if (s.grass > 0) {
    s.grass = 0;
    return 'grass';
  }
  if (s.shadows === 'Low') {
    s.shadows = 'Off';
    return 'shadows';
  }
  return null;
}
