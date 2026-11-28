// La vidéo complète : décor, scènes enchaînées, sous-titres, signature.
import React from "react";
import { AbsoluteFill, Sequence, useCurrentFrame } from "remotion";
import { FPS, THEMES, sceneFrames, totalFrames } from "../shared/schema.js";
import { TITLE_FONT, clamp, ease, useTime } from "./kit.jsx";
import { SCENES } from "./scenes.jsx";

function Background({ c, theme }) {
  const t = useTime();
  return (
    <AbsoluteFill style={{ background: `radial-gradient(120% 70% at 50% ${28 + 6 * Math.sin(t * 0.4)}%, ${c.bg2} 0%, ${c.bg} 72%)` }}>
      <svg width={1080} height={1920}>
        {theme === "board" || theme === "neon" ? (
          <g stroke={c.accent2} strokeOpacity={0.09} strokeWidth={2}>
            {Array.from({ length: 12 }, (_, i) => <line key={"v" + i} x1={i * 98} y1={0} x2={i * 98} y2={1920} />)}
            {Array.from({ length: 22 }, (_, i) => <line key={"h" + i} x1={0} y1={((i * 98 + t * 22) % 2156) - 98} x2={1080} y2={((i * 98 + t * 22) % 2156) - 98} />)}
          </g>
        ) : theme === "combat" ? (
          <g fill={c.accent2} fillOpacity={0.07}>
            {Array.from({ length: 16 }, (_, i) => <rect key={i} x={((i * 190 + t * 45) % 3040) - 1500} y={-500} width={70} height={3000} transform="rotate(32 540 960)" />)}
          </g>
        ) : (
          <g>
            <circle cx={990 + 20 * Math.sin(t * 0.7)} cy={230} r={300} fill={c.accent} opacity={0.16} />
            <circle cx={60} cy={1700 + 24 * Math.sin(t * 0.5)} r={380} fill={c.accent2} opacity={0.12} />
          </g>
        )}
        {Array.from({ length: 22 }, (_, i) => {
          const x = (i * 457) % 1080, y = (((i * 811) % 1920) - t * (14 + (i % 5) * 9) + 19200) % 1920;
          return <circle key={i} cx={x} cy={y} r={3 + (i % 3) * 2} fill={i % 2 ? c.accent : c.accent2} opacity={0.28} />;
        })}
      </svg>
    </AbsoluteFill>
  );
}

// Sous-titres par petits groupes de mots, le mot dit est mis en couleur
function Subtitles({ scene, c }) {
  const t = useTime();
  const list = String(scene.narration || "").replace(/\*/g, "").split(/\s+/).filter(Boolean);
  if (!list.length) return null;
  const speech = scene.speech || Math.max(1, scene.duration - 0.6);
  const weights = list.map((w) => w.length + 2 + (/[.!?…:,]$/.test(w) ? 3 : 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  let clock = 0.2;
  const timed = list.map((word, i) => { const start = clock; clock += (weights[i] / sum) * speech; return { word, start }; });
  const groups = [];
  for (const item of timed) {
    const group = groups[groups.length - 1];
    if (!group || group.length >= 4 || group.reduce((n, w) => n + w.word.length + 1, 0) + item.word.length > 22 || /[.!?…]$/.test(group[group.length - 1].word)) groups.push([item]);
    else group.push(item);
  }
  const active = groups.reduce((last, g, i) => (t >= g[0].start ? i : last), 0);
  if (t < 0.15 || t > clock + 0.4) return null;
  return (
    <div style={{ position: "absolute", left: 80, width: 880, top: 1370, height: 170, display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "center", columnGap: 16, padding: "16px 30px", borderRadius: 30, background: "rgba(0,0,0,.72)", fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 54, lineHeight: 1.2, transform: `scale(${0.9 + 0.1 * ease(t, groups[active][0].start, 0.18)})` }}>
        {groups[active].map((item, i) => {
          const next = groups[active][i + 1]?.start ?? groups[active + 1]?.[0].start ?? clock;
          const on = t >= item.start && t < next;
          return <span key={i} style={{ color: on ? "#ffe14d" : "#ffffff", transform: on ? "scale(1.08)" : "none", display: "inline-block", maxWidth: 800, overflowWrap: "anywhere" }}>{item.word}</span>;
        })}
      </div>
    </div>
  );
}

function Scene({ job, scene, c, first }) {
  const t = useTime(), View = SCENES[scene.type];
  const enter = first ? 1 : ease(t, 0, 0.35), leave = 1 - ease(t, scene.duration - 0.18, 0.18);
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ opacity: enter * leave, transform: `scale(${1.06 - 0.06 * enter + 0.02 * (t / scene.duration)})` }}>
        <View scene={scene} c={c} />
      </AbsoluteFill>
      {job.subtitles ? <Subtitles scene={scene} c={c} /> : null}
      {!first && t < 0.4 ? <div style={{ position: "absolute", left: -200, width: 1480, height: 90, top: -120 + 2200 * ease(t, 0, 0.4), background: c.accent, transform: "rotate(-8deg)", opacity: clamp(1 - t / 0.4) }} /> : null}
    </AbsoluteFill>
  );
}

export function Video({ job }) {
  const c = THEMES[job.theme] || THEMES.neon, frame = useCurrentFrame(), total = totalFrames(job);
  let from = 0;
  return (
    <AbsoluteFill style={{ background: c.bg, overflow: "hidden" }}>
      <Background c={c} theme={job.theme} />
      {job.scenes.map((scene, i) => {
        const start = from, length = sceneFrames(scene);
        from += length;
        return <Sequence key={i} from={start} durationInFrames={length}><Scene job={job} scene={scene} c={c} first={i === 0} /></Sequence>;
      })}
      {job.progress ? <div style={{ position: "absolute", left: 80, top: 118, width: 920, height: 12, borderRadius: 6, background: "rgba(127,127,127,.28)" }}><div style={{ width: `${(100 * (frame + 1)) / total}%`, height: 12, borderRadius: 6, background: c.accent }} /></div> : null}
      {job.handle ? <div style={{ position: "absolute", left: 80, top: 158, padding: "6px 20px", borderRadius: 30, background: c.panel, color: c.ink, fontFamily: TITLE_FONT, fontWeight: 700, fontSize: 32 }}>{job.handle}</div> : null}
    </AbsoluteFill>
  );
}
