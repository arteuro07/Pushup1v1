// Vérifie et nettoie la demande de vidéo avant fabrication.
import { readFileSync, writeFileSync } from "node:fs";
import { THEMES, normalize, totalSeconds } from "../shared/schema.js";

const [input, output] = process.argv.slice(2);
const job = normalize(JSON.parse(readFileSync(input, "utf8")));
if (totalSeconds(job) > 180) throw new Error("Vidéo trop longue : 3 minutes au maximum.");
writeFileSync(output, JSON.stringify({ ...job, colors: THEMES[job.theme] }));
console.log(`${job.scenes.length} scènes, ${totalSeconds(job)} s`);
