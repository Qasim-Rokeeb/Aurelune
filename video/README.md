# Aurelune explainer video

A 56-second, 1920x1080, 30 fps pitch video built with [Remotion](https://www.remotion.dev). Structure: hook, problem, solution, how it works (deposit, draw, withdraw), opportunity (with the testnet caveat), call to action. Narration is AI-generated locally and captioned on screen.

## Render

```bash
cd video
npm install
npx remotion render src/index.ts Explainer out/aurelune-explainer.mp4 --concurrency=2
```

Preview and edit live with `npm run studio`.

## Change the words or the voice

1. Edit `src/script.ts` (narration text, one entry per scene).
2. `npm run voice` generates `public/vo/*.wav` with the Kokoro-82M model (voice `af_heart`) and writes the real clip lengths to `src/timing.json`. The model downloads once from Hugging Face.
3. Scene lengths and captions follow `timing.json` automatically (`src/timeline.ts`).
4. Render again.

## Notes

- Colours, fonts and copy are taken from the app (`web/src/app/globals.css`, the hero and the deposit panel). The pot, winner and odds figures are real values from the testnet app or its odds calculator example.
- The wallet confirmation popup is a **rebuilt, generic imitation** (`src/Panel.tsx`), not a recording of a real wallet. The fee shown is illustrative.
- `npm audit` reports advisories in `sharp` and `tar`. Both come only from `kokoro-js` (the voice generator, run locally on your own script text). They are not used when rendering the video.
- Output goes to `out/` (git-ignored).
