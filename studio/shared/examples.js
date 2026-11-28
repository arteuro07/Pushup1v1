import { makeScene, normalize, suggestedDuration } from "./schema.js";

// Exemples de départ. Aucun chiffre sur les armes du jeu : à toi de mettre des données vérifiées.
export const EXAMPLES = {
  erreurs: { label: "3 erreurs qui te font perdre", make: () => normalize({ title: "3 erreurs Free Fire", theme: "neon", scenes: [
    makeScene("hook", { narration: "Trois erreurs qui te font perdre en Free Fire. La troisième, presque tout le monde la fait." }),
    makeScene("tactic", { title: "ERREUR 1 : *À DÉCOUVERT*", preset: "cover", captions: "Il te voit en premier\nCours derrière un mur\nTire ensuite", narration: "Erreur numéro un : rester à découvert. Cherche d'abord un mur, ensuite seulement tu tires." }),
    makeScene("tactic", { title: "ERREUR 2 : *LA ZONE*", preset: "zone", captions: "La zone se referme\nPars avant qu'elle arrive\nChoisis ta position", narration: "Erreur numéro deux : attendre la zone. Pars tôt, et tu choisis ta position avant les autres." }),
    makeScene("list", { title: "ERREUR 3 : *LE LOOT*", items: "Tu fouilles trop longtemps\nTu n'écoutes plus les pas\nTu te fais surprendre", narration: "Erreur numéro trois : fouiller trop longtemps. Tu n'écoutes plus les pas, et tu te fais surprendre." }),
    makeScene("outro", { narration: "Et toi, tu fais laquelle ? Réponds en commentaire et sauvegarde la vidéo." })
  ] }) },
  distances: { label: "Quelle arme selon la distance ?", make: () => normalize({ title: "Armes et distances", theme: "board", scenes: [
    makeScene("hook", { kicker: "FREE FIRE", title: "QUELLE *ARME* POUR QUELLE DISTANCE ?", sub: "La règle simple", narration: "Quelle arme choisir selon la distance ? Voici la règle simple." }),
    makeScene("zones", { narration: "De près, le fusil à pompe. À moyenne distance, le fusil d'assaut. De loin, le sniper." }),
    makeScene("flow", { title: "COMMENT *CHOISIR*", steps: "Regarde la distance\nSors la bonne arme\nMets-toi à couvert\nEngage le combat", narration: "Regarde la distance, sors la bonne arme, mets-toi à couvert, puis engage le combat." }),
    makeScene("outro", { title: "TON ARME *PRÉFÉRÉE* ?", action: "ABONNE-TOI", sub: "Dis-le en commentaire", narration: "Et toi, quelle est ton arme préférée ?" })
  ] }) },
  modeles: { label: "Tous les modèles (démo)", make: () => normalize({ title: "Démo des modèles", theme: "combat", scenes: [
    makeScene("hook"), makeScene("list"), makeScene("versus"), makeScene("stat"), makeScene("bars"), makeScene("flow"), makeScene("zones"), makeScene("tactic", { preset: "flank", title: "PASSE PAR LE *CÔTÉ*", captions: "Il regarde devant\nContourne sans bruit\nAttaque de côté" }), makeScene("outro")
  ] }) }
};

// « Texte vers vidéo » : un bloc par scène, séparés par une ligne vide
export function fromText(text) {
  const blocks = String(text).replace(/\r/g, "").split(/\n\s*\n/).map((b) => b.split("\n").map((l) => l.trim()).filter(Boolean)).filter((b) => b.length);
  const scenes = blocks.slice(0, 20).map((block, index) => {
    const bullet = /^([-•*]\s+|\d+[.)]\s+)/;
    const points = block.filter((l) => bullet.test(l)).map((l) => l.replace(bullet, ""));
    const plain = block.filter((l) => !bullet.test(l));
    const title = plain[0] || "";
    const rest = plain.slice(1).join(" ");
    const spoken = (parts) => parts.filter(Boolean).map((p) => p.replace(/\*/g, "").replace(/[.!?…]*$/, ".")).join(" ");
    if (points.length) return makeScene("list", { title, items: points.slice(0, 5).join("\n"), narration: rest || spoken([title, ...points.slice(0, 5)]) });
    if (index === 0) return makeScene("hook", { title, sub: rest, narration: spoken([title, rest]) });
    return makeScene("outro", { title, action: index === blocks.length - 1 ? "SAUVEGARDE LA VIDÉO" : "", sub: rest, narration: spoken([title, rest]) });
  });
  const job = normalize({ title: blocks[0]?.[0]?.replace(/\*/g, "") || "Ma vidéo", scenes });
  for (const scene of job.scenes) scene.duration = suggestedDuration(scene);
  return job;
}
