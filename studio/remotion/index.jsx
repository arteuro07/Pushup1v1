// Point d'entrée du rendu Remotion (exécuté sur GitHub).
import React from "react";
import { Composition, continueRender, delayRender, registerRoot, staticFile } from "remotion";
import { FPS, HEIGHT, WIDTH, normalize, totalFrames } from "../shared/schema.js";
import { EXAMPLES } from "../shared/examples.js";
import { loadFonts } from "./fonts.js";
import { Video } from "./Video.jsx";

const handle = delayRender("Chargement de la police");
loadFonts(staticFile).then(() => continueRender(handle));

const Root = () => (
  <Composition id="Video" component={Video} width={WIDTH} height={HEIGHT} fps={FPS} durationInFrames={150}
    defaultProps={{ job: EXAMPLES.erreurs.make() }}
    calculateMetadata={({ props }) => ({ durationInFrames: totalFrames(props.job), props })} />
);
registerRoot(Root);
