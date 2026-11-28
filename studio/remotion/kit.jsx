// Outils d'animation et de mise en page partagés par toutes les scènes.
import React from "react";
import { Easing, interpolate, spring, useCurrentFrame } from "remotion";
import { FPS } from "../shared/schema.js";

export const TITLE_FONT = "'Chakra Petch', sans-serif";
export const useTime = () => useCurrentFrame() / FPS;
export const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
// Progression 0 -> 1 à partir de l'instant « start » (en secondes)
export const ease = (t, start, length = 0.5) => interpolate(t, [start, start + length], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.bezier(0.16, 1, 0.3, 1) });
export const pop = (t, start) => spring({ frame: (t - start) * FPS, fps: FPS, config: { damping: 11, stiffness: 150, mass: 0.7 } });

let context = null;
const measure = (text, size, weight) => {
  context ||= document.createElement("canvas").getContext("2d");
  context.font = `${weight} ${size}px ${TITLE_FONT}`;
  return context.measureText(text).width;
};

// Découpe en mots ; *des mots entre étoiles* passent en couleur
export function words(text) {
  let hot = false;
  return String(text ?? "").split(/\s+/).filter(Boolean).map((raw) => {
    const opens = raw.startsWith("*"), closes = /\*[.,!?:;…]*$/.test(raw);
    if (opens) hot = true;
    const word = { text: raw.replace(/\*/g, ""), hot };
    if (closes) hot = false;
    return word;
  }).filter((w) => w.text);
}

// Plus grande taille de texte qui tient dans la boîte
export function fit(list, width, height, max, weight = 700, lineHeight = 1.12) {
  for (let size = max; size >= 22; size -= 2) {
    const space = measure(" ", size, weight);
    let rows = 1, x = 0, tooWide = false;
    for (const w of list) {
      const wide = measure(w.text, size, weight) * 1.03;
      if (wide > width) tooWide = true;
      if (x > 0 && x + space + wide > width) { rows++; x = wide; } else x += (x > 0 ? space : 0) + wide;
    }
    if (!tooWide && rows * size * lineHeight <= height) return size;
  }
  return 22;
}

// Bloc de texte ajusté, dont les mots apparaissent l'un après l'autre
export function Text({ text, width, height, size = 80, weight = 700, color, hot, align = "center", at = 0, step = 0.07, lineHeight = 1.12, style }) {
  const t = useTime();
  const list = words(text);
  const fontSize = fit(list, width, height, size, weight, lineHeight);
  return (
    <div style={{ width, height, display: "flex", alignItems: "center", justifyContent: align === "center" ? "center" : "flex-start", ...style }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: align === "center" ? "center" : "flex-start", columnGap: fontSize * 0.27, fontFamily: TITLE_FONT, fontWeight: weight, fontSize, lineHeight, color, textAlign: align }}>
        {list.map((w, i) => {
          const p = pop(t, at + i * step);
          return <span key={i} style={{ display: "inline-block", maxWidth: width, overflowWrap: "anywhere", color: w.hot ? hot : color, opacity: clamp(p * 1.6), transform: `translateY(${(1 - p) * 40}px) scale(${0.7 + 0.3 * p})` }}>{w.text}</span>;
        })}
      </div>
    </div>
  );
}

export const Box = ({ x, y, w, h, children, style }) => <div style={{ position: "absolute", left: x, top: y, width: w, height: h, ...style }}>{children}</div>;
