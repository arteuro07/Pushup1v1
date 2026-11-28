// Fabrique les images de la vidéo avec Remotion. Usage : node remotion.mjs job.json sortie.mp4
import { cpSync, mkdirSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, renderStill, selectComposition } from "@remotion/renderer";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const [input, output = "video.mp4"] = process.argv.slice(2);
const job = JSON.parse(readFileSync(input, "utf8"));

const publicDir = mkdtempSync(path.join(tmpdir(), "studio-public-"));
mkdirSync(path.join(publicDir, "fonts"));
for (const weight of [400, 500, 600, 700]) {
  cpSync(path.join(root, `node_modules/@fontsource/chakra-petch/files/chakra-petch-latin-${weight}-normal.woff2`), path.join(publicDir, `fonts/chakra-petch-${weight}.woff2`));
}

const serveUrl = await bundle({ entryPoint: path.join(root, "studio/remotion/index.jsx"), publicDir });
const browser = process.env.BROWSER_PATH ? { browserExecutable: process.env.BROWSER_PATH } : {};
const inputProps = { job };
const composition = await selectComposition({ serveUrl, id: "Video", inputProps, ...browser });

// STILLS="30,120" : n'extraire que ces images (utile pour les essais)
if (process.env.STILLS) {
  for (const frame of process.env.STILLS.split(",").map(Number)) {
    await renderStill({ composition, serveUrl, inputProps, frame, output: `${output}-${frame}.png`, ...browser });
  }
} else {
  let shown = -10;
  await renderMedia({
    composition, serveUrl, inputProps, codec: "h264", crf: 20, pixelFormat: "yuv420p", muted: true, outputLocation: output, ...browser,
    onProgress: ({ progress }) => { const p = Math.floor(progress * 100); if (p >= shown + 10) { shown = p; console.log(`Images : ${p} %`); } }
  });
}
console.log("Terminé :", output);
