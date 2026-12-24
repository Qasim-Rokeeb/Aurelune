// Scene timing is derived from the REAL length of each narration clip (src/timing.json, written by `npm run voice`),
// so the picture always follows the voice.
import timing from "./timing.json";
import { LINES, type Line } from "./script";
import { FPS } from "./design";

/** Silence before the voice starts in a scene, and after it ends (frames). */
export const LEAD = 12;
export const TAIL = 15;

export interface SceneTiming extends Line {
  /** First frame of the scene on the global timeline. */
  start: number;
  /** Scene length in frames. */
  dur: number;
  /** Narration length in frames. */
  vo: number;
}

let cursor = 0;
export const scenes: SceneTiming[] = LINES.map((line) => {
  const seconds = (timing as Record<string, number>)[line.id];
  const vo = Math.ceil(seconds * FPS);
  const dur = LEAD + vo + TAIL;
  const s = { ...line, start: cursor, dur, vo };
  cursor += dur;
  return s;
});

export const TOTAL_FRAMES = cursor;
export const scene = (id: string): SceneTiming => {
  const s = scenes.find((x) => x.id === id);
  if (!s) throw new Error(`unknown scene ${id}`);
  return s;
};
