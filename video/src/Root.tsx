import { Composition } from "remotion";
import { Explainer } from "./Explainer";
import { TOTAL_FRAMES } from "./timeline";
import { FPS, H, W } from "./design";

export const Root: React.FC = () => (
  <Composition id="Explainer" component={Explainer} durationInFrames={TOTAL_FRAMES} fps={FPS} width={W} height={H} />
);
