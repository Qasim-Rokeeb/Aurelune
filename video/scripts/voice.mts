// Generates the narration with a LOCAL neural voice (Kokoro-82M, ONNX, runs on this machine; no text is sent anywhere).
// The model files (about 90 MB) are downloaded once from Hugging Face and cached.
//
//   npm run voice
//
// Output: public/vo/<id>.wav and src/timing.json (the real length of each clip, used to time the scenes).
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { KokoroTTS } from "kokoro-js";
import { LINES } from "../src/script";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
mkdirSync(join(root, "public/vo"), { recursive: true });

const tts = await KokoroTTS.from_pretrained("onnx-community/Kokoro-82M-v1.0-ONNX", { dtype: "q8", device: "cpu" });

const timing: Record<string, number> = {};
for (const line of LINES) {
  const audio = await tts.generate(line.text, { voice: "af_heart", speed: 1.0 });
  // Normalize to a consistent loudness (peak 0.9) so every line plays at the same level.
  let peak = 0;
  for (const v of audio.audio) peak = Math.max(peak, Math.abs(v));
  if (peak > 0) for (let i = 0; i < audio.audio.length; i++) audio.audio[i] *= 0.9 / peak;
  audio.save(join(root, `public/vo/${line.id}.wav`));
  const seconds = audio.audio.length / audio.sampling_rate;
  timing[line.id] = Math.round(seconds * 1000) / 1000;
  console.log(`${line.id.padEnd(9)} ${seconds.toFixed(2)}s  ${line.text}`);
}
writeFileSync(join(root, "src/timing.json"), JSON.stringify(timing, null, 2) + "\n");
console.log(`total narration ${Object.values(timing).reduce((a, b) => a + b, 0).toFixed(1)}s`);
