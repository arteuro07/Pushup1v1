// Les neuf modèles de scènes. Zone sûre TikTok : x 80 à 960, y 220 à 1330 (les sous-titres sont dessous).
import React from "react";
import { cells, itemTime, lines, number } from "../shared/schema.js";
import { Box, Text, TITLE_FONT, clamp, ease, pop, useTime } from "./kit.jsx";

const X = 80, W = 880, CX = 520;
const font = (size, color, weight = 700) => ({ fontFamily: TITLE_FONT, fontSize: size, fontWeight: weight, color, lineHeight: 1.15 });
const Title = ({ scene, c, y = 240, h = 220 }) => (
  <Box x={X} y={y} w={W} h={h}><Text text={scene.title} width={W} height={h} size={92} color={c.ink} hot={c.accent} at={0.05} /></Box>
);
const Pill = ({ children, fill, color, size = 38, style }) => (
  <div style={{ display: "inline-block", padding: "14px 30px", borderRadius: 60, background: fill, ...font(size, color), ...style }}>{children}</div>
);
const Svg = ({ children }) => <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>{children}</svg>;

function Hook({ scene, c }) {
  const t = useTime(), p = pop(t, 0.05);
  return (
    <>
      <Svg>
        {[300, 400, 500].map((r, i) => (
          <circle key={r} cx={CX} cy={800} r={r * ease(t, i * 0.12, 0.9)} fill="none" stroke={i === 1 ? c.accent2 : c.accent} strokeWidth={4} strokeDasharray={`${30 + i * 30} ${40 + i * 20}`} opacity={0.28} transform={`rotate(${t * (i % 2 ? -14 : 18)} ${CX} 800)`} />
        ))}
        {Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2, d = 250 + 330 * ease(t, 0.1, 0.8);
          return <rect key={i} x={CX + Math.cos(a) * d - 8} y={800 + Math.sin(a) * d - 26} width={16} height={52} rx={8} fill={i % 2 ? c.accent : c.accent2} opacity={1 - ease(t, 0.4, 0.7)} transform={`rotate(${(a * 180) / Math.PI + 90} ${CX + Math.cos(a) * d} ${800 + Math.sin(a) * d})`} />;
        })}
      </Svg>
      {scene.kicker ? <Box x={X} y={330} w={W} h={90} style={{ textAlign: "center", transform: `scale(${p})` }}><Pill fill={c.accent} color={c.onAccent} size={44}>{scene.kicker}</Pill></Box> : null}
      <Box x={X} y={470} w={W} h={660}><Text text={scene.title} width={W} height={660} size={158} color={c.ink} hot={c.accent} at={0.2} step={0.11} lineHeight={1.04} style={{ textShadow: "0 8px 30px rgba(0,0,0,.35)" }} /></Box>
      <Box x={X} y={1180} w={W} h={140}><Text text={scene.sub} width={W} height={140} size={50} weight={500} color={c.soft} hot={c.accent2} at={0.9} step={0.04} /></Box>
    </>
  );
}

function List({ scene, c }) {
  const t = useTime(), items = lines(scene.items, 5), gap = 26;
  const h = Math.min(170, (800 - gap * (items.length - 1)) / Math.max(1, items.length));
  const top = 520 + (800 - (h * items.length + gap * (items.length - 1))) / 2;
  const active = items.reduce((last, _, i) => (t >= itemTime(scene, i) ? i : last), -1);
  return (
    <>
      <Title scene={scene} c={c} />
      {items.map((item, i) => {
        const p = pop(t, itemTime(scene, i)), on = i === active;
        return (
          <Box key={i} x={X} y={top + i * (h + gap)} w={W} h={h} style={{ opacity: clamp(p * 1.5), transform: `translateX(${(1 - p) * 240}px)`, background: c.panel, borderRadius: 34, border: `4px solid ${on ? c.accent : "transparent"}`, boxShadow: on ? `0 0 46px ${c.accent}55` : "0 12px 30px rgba(0,0,0,.18)", boxSizing: "border-box", display: "flex", alignItems: "center", gap: 26, padding: "0 28px" }}>
            <div style={{ flex: "none", width: 88, height: 88, borderRadius: 44, background: on ? c.accent : c.accent2, color: c.onAccent, display: "flex", alignItems: "center", justifyContent: "center", ...font(46, c.onAccent), transform: `rotate(${(1 - p) * -180}deg)` }}>{i + 1}</div>
            <Text text={item} width={W - 180} height={h - 20} size={52} color={c.ink} hot={c.accent} align="left" at={itemTime(scene, i) + 0.1} step={0.035} />
          </Box>
        );
      })}
    </>
  );
}

function Versus({ scene, c }) {
  const t = useTime(), rows = cells(scene.rows, 4);
  const max = Math.max(1, ...rows.flatMap((r) => [number(r[1]), number(r[2])]));
  const step = 640 / Math.max(1, rows.length);
  return (
    <>
      <Title scene={scene} c={c} />
      {[[scene.left, X, c.accent, -1], [scene.right, X + W - 390, c.accent2, 1]].map(([name, x, color, side]) => (
        <Box key={side} x={x} y={500} w={390} h={100} style={{ transform: `translateX(${(1 - pop(t, 0.2)) * side * 400}px)`, background: color, borderRadius: 28, display: "flex", alignItems: "center", justifyContent: "center" }}>
          <Text text={name} width={360} height={84} size={50} color={c.onAccent} hot={c.onAccent} at={0.25} step={0.03} />
        </Box>
      ))}
      <Box x={CX - 55} y={496} w={110} h={110} style={{ borderRadius: 55, background: c.ink, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${pop(t, 0.4)}) rotate(-8deg)`, ...font(44, c.bg) }}>VS</Box>
      {rows.map((row, i) => {
        const at = itemTime(scene, i), grow = ease(t, at, 0.8), a = number(row[1]), b = number(row[2]), y = 650 + i * step;
        const bar = (value, side, color) => {
          const w = (410 * value * grow) / max;
          return <div style={{ position: "absolute", top: 62, height: 54, borderRadius: 27, width: Math.max(0, w), background: color, left: side < 0 ? 430 - w : 450, opacity: (side < 0 ? a >= b : b >= a) ? 1 : 0.45 }} />;
        };
        return (
          <Box key={i} x={X} y={y} w={W} h={step} style={{ opacity: ease(t, at, 0.3) }}>
            <Text text={row[0]} width={W} height={52} size={40} weight={600} color={c.soft} hot={c.accent} at={at} step={0.03} />
            {bar(a, -1, c.accent)}{bar(b, 1, c.accent2)}
            <div style={{ position: "absolute", top: 4, left: 0, ...font(48, c.accent) }}>{Math.round(a * grow * 10) / 10}</div>
            <div style={{ position: "absolute", top: 4, right: 0, ...font(48, c.accent2) }}>{Math.round(b * grow * 10) / 10}</div>
          </Box>
        );
      })}
      {scene.verdict ? <Box x={X} y={1300 - 20} w={W} h={90} style={{ textAlign: "center", transform: `scale(${pop(t, scene.duration - 1.2)})` }}><Pill fill={c.panel} color={c.ink} size={36} style={{ border: `3px solid ${c.accent}`, maxWidth: W - 70 }}>{scene.verdict}</Pill></Box> : null}
    </>
  );
}

function Stat({ scene, c }) {
  const t = useTime(), grow = ease(t, 0.4, Math.min(2, scene.duration * 0.5));
  const value = number(scene.value), max = Math.max(1, number(scene.max, 100)), decimals = Number.isInteger(value) ? 0 : 1;
  const r = 290, length = 2 * Math.PI * r, shown = (value * grow).toFixed(decimals).replace(".", ",") + String(scene.suffix || "");
  const size = Math.min(180, 700 / Math.max(2.4, shown.length * 0.9));
  return (
    <>
      <Title scene={scene} c={c} />
      <Svg>
        <circle cx={CX} cy={810} r={r * pop(t, 0.2)} fill={c.panel} stroke={c.soft} strokeOpacity={0.25} strokeWidth={48} />
        <circle cx={CX} cy={810} r={r} fill="none" stroke={c.accent} strokeWidth={48} strokeLinecap="round" strokeDasharray={length} strokeDashoffset={length * (1 - clamp((value * grow) / max))} transform={`rotate(-90 ${CX} 810)`} opacity={grow > 0.01 ? 1 : 0} style={{ filter: `drop-shadow(0 0 18px ${c.accent})` }} />
        <circle cx={CX} cy={810} r={r + 70} fill="none" stroke={c.accent2} strokeWidth={5} strokeDasharray="6 30" opacity={0.6 * ease(t, 0.5)} transform={`rotate(${t * 20} ${CX} 810)`} />
      </Svg>
      <Box x={CX - 300} y={700} w={600} h={220} style={{ display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${0.7 + 0.3 * pop(t, 0.35)})`, ...font(size, c.ink) }}>{shown}</Box>
      <Box x={X} y={1180} w={W} h={150}><Text text={scene.caption} width={W} height={150} size={52} weight={600} color={c.ink} hot={c.accent} at={1} step={0.05} /></Box>
    </>
  );
}

function Bars({ scene, c }) {
  const t = useTime(), rows = cells(scene.rows, 6);
  const max = Math.max(1e-9, ...rows.map((r) => number(r[1])));
  const step = Math.min(180, 760 / Math.max(1, rows.length)), top = 500 + (760 - step * rows.length) / 2;
  return (
    <>
      <Title scene={scene} c={c} />
      {rows.map((row, i) => {
        const at = itemTime(scene, i), grow = ease(t, at, 0.9), value = number(row[1]), best = value === max;
        const barHeight = Math.min(64, step - 62);
        return (
          <Box key={i} x={X} y={top + i * step} w={W} h={step} style={{ opacity: ease(t, at, 0.3) }}>
            <Text text={row[0]} width={W - 180} height={52} size={44} weight={600} color={c.ink} hot={c.accent} align="left" at={at} step={0.03} />
            <div style={{ position: "absolute", right: 0, top: 4, ...font(46, best ? c.accent : c.accent2) }}>{(value * grow).toFixed(Number.isInteger(value) ? 0 : 1).replace(".", ",")}</div>
            <div style={{ position: "absolute", top: 62, left: 0, width: W, height: barHeight, borderRadius: barHeight / 2, background: c.panel }} />
            <div style={{ position: "absolute", top: 62, left: 0, width: Math.max(barHeight * grow, W * clamp(value / max) * grow), height: barHeight, borderRadius: barHeight / 2, background: best ? c.accent : c.accent2, boxShadow: best ? `0 0 34px ${c.accent}88` : "none" }} />
          </Box>
        );
      })}
      <Box x={X} y={1270} w={W} h={70}><Text text={scene.note} width={W} height={70} size={34} weight={500} color={c.soft} hot={c.accent} at={0.8} step={0.03} /></Box>
    </>
  );
}

function Flow({ scene, c }) {
  const t = useTime(), steps = lines(scene.steps, 5), n = Math.max(1, steps.length);
  const gap = 66, h = Math.min(160, (820 - gap * (n - 1)) / n), top = 500 + (820 - (h * n + gap * (n - 1))) / 2;
  return (
    <>
      <Title scene={scene} c={c} />
      <Svg>
        {steps.slice(1).map((_, i) => {
          const y = top + (i + 1) * (h + gap) - gap, p = ease(t, itemTime(scene, i + 1) - 0.35, 0.35), end = y + 8 + (gap - 16) * p;
          return (
            <g key={i} opacity={p > 0 ? 1 : 0}>
              <line x1={CX} y1={y + 8} x2={CX} y2={end} stroke={c.accent2} strokeWidth={10} strokeLinecap="round" />
              <path d={`M ${CX - 20} ${end - 18} L ${CX} ${end + 2} L ${CX + 20} ${end - 18}`} fill="none" stroke={c.accent2} strokeWidth={10} strokeLinecap="round" strokeLinejoin="round" />
              <circle cx={CX} cy={y + 8 + (gap - 16) * ((t * 1.4) % 1)} r={9} fill={c.accent} opacity={p} />
            </g>
          );
        })}
      </Svg>
      {steps.map((step, i) => {
        const at = itemTime(scene, i), p = pop(t, at), last = i === n - 1;
        return (
          <Box key={i} x={X + 40} y={top + i * (h + gap)} w={W - 80} h={h} style={{ opacity: clamp(p * 1.5), transform: `scale(${0.5 + 0.5 * p})`, background: last ? c.accent : c.panel, border: `4px solid ${last ? c.accent : c.accent2}`, boxSizing: "border-box", borderRadius: 36, display: "flex", alignItems: "center", justifyContent: "center" }}>
            <Text text={step} width={W - 160} height={h - 22} size={52} color={last ? c.onAccent : c.ink} hot={last ? c.onAccent : c.accent} at={at + 0.08} step={0.035} />
          </Box>
        );
      })}
    </>
  );
}

function Zones({ scene, c }) {
  const t = useTime(), rings = cells(scene.rings, 3), cy = 910, colors = [c.accent, c.accent2, c.danger];
  const sweep = (t * 110) % 360;
  return (
    <>
      <Title scene={scene} c={c} />
      <Svg>
        {[2, 1, 0].filter((i) => rings[i]).map((i) => (
          <circle key={i} cx={CX} cy={cy} r={(150 + i * 135) * pop(t, itemTime(scene, i))} fill={colors[i]} fillOpacity={0.1} stroke={colors[i]} strokeWidth={6} />
        ))}
        <g transform={`rotate(${sweep} ${CX} ${cy})`} opacity={0.5 * ease(t, 0.3)}>
          <path d={`M ${CX} ${cy} L ${CX + 420} ${cy} A 420 420 0 0 0 ${CX + 364} ${cy - 210} Z`} fill={c.accent} opacity={0.18} />
          <line x1={CX} y1={cy} x2={CX + 420} y2={cy} stroke={c.accent} strokeWidth={4} />
        </g>
        <circle cx={CX} cy={cy} r={26 + 5 * Math.sin(t * 6)} fill={c.ink} />
        <circle cx={CX} cy={cy} r={12} fill={c.bg} />
      </Svg>
      <Box x={CX - 100} y={cy - 78} w={200} h={40} style={{ textAlign: "center", ...font(30, c.ink) }}>TOI</Box>
      {rings.map((ring, i) => {
        const at = itemTime(scene, i), p = pop(t, at + 0.15), y = cy + [38, 168, 303][i];
        return (
          <Box key={i} x={CX - 340} y={y} w={680} h={96} style={{ opacity: clamp(p * 1.5), transform: `scale(${p})`, display: "flex", justifyContent: "center" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 18, padding: "8px 28px 8px 8px", borderRadius: 60, background: c.panel, border: `4px solid ${colors[i]}`, maxWidth: 680, boxSizing: "border-box", alignSelf: "center" }}>
              <span style={{ ...font(32, c.onAccent), background: colors[i], borderRadius: 40, padding: "12px 20px", whiteSpace: "nowrap" }}>{ring[0]}</span>
              <span style={{ ...font(ring[1]?.length > 20 ? 30 : 40, c.ink, 600) }}>{ring[1]}</span>
            </div>
          </Box>
        );
      })}
    </>
  );
}

const between = (a, b, p) => [a[0] + (b[0] - a[0]) * p, a[1] + (b[1] - a[1]) * p];
const along = (points, p) => {
  const x = clamp(p) * (points.length - 1), i = Math.min(points.length - 2, Math.floor(x));
  return between(points[i], points[i + 1], x - i);
};

function Tactic({ scene, c }) {
  const t = useTime(), captions = lines(scene.captions, 3);
  const move = ease(t, itemTime(scene, 1), Math.max(0.8, (itemTime(scene, 2) - itemTime(scene, 1)) * 0.85));
  const act = t - itemTime(scene, 2);
  const preset = scene.preset;
  const enemy = preset === "flank" ? [CX, 680] : [790, 620];
  const path = preset === "flank" ? [[CX, 1110], [250, 1030], [210, 820], [330, 690]] : preset === "zone" ? [[210, 1100], [350, 960], [500, 880], [570, 830]] : [[290, 700], [270, 860], [330, 1010], [300, 1085]];
  const me = along(path, move);
  const shrink = 1 - 0.55 * ease(t, 0.3, Math.max(1, scene.duration - 0.8));
  const shot = (from, to, color, speed = 1.6) => {
    const p = (t * speed) % 1, head = between(from, to, p), tail = between(from, to, Math.max(0, p - 0.18));
    return <line x1={tail[0]} y1={tail[1]} x2={head[0]} y2={head[1]} stroke={color} strokeWidth={11} strokeLinecap="round" />;
  };
  const current = captions.reduce((last, _, i) => (t >= itemTime(scene, i) ? i : last), 0);
  const covered = preset === "cover" && move > 0.96;
  return (
    <>
      <Title scene={scene} c={c} />
      <Svg>
        <clipPath id="map"><rect x={X} y={500} width={W} height={690} rx={40} /></clipPath>
        <g opacity={ease(t, 0.15)}>
          <rect x={X} y={500} width={W} height={690} rx={40} fill={c.panel} />
          <g clipPath="url(#map)">
            {Array.from({ length: 11 }, (_, i) => <line key={"v" + i} x1={X + i * 88} y1={500} x2={X + i * 88} y2={1190} stroke={c.soft} strokeOpacity={0.14} strokeWidth={2} />)}
            {Array.from({ length: 9 }, (_, i) => <line key={"h" + i} x1={X} y1={500 + i * 86} x2={X + W} y2={500 + i * 86} stroke={c.soft} strokeOpacity={0.14} strokeWidth={2} />)}
            {preset === "zone" ? (
              <>
                <path d={`M ${X} 500 H ${X + W} V 1190 H ${X} Z M ${590} ${820 - 640 * shrink} a ${640 * shrink} ${640 * shrink} 0 1 0 0.1 0 Z`} fill={c.danger} fillOpacity={0.2} fillRule="evenodd" />
                <circle cx={590} cy={820} r={640 * shrink} fill="none" stroke={c.accent2} strokeWidth={9} />
              </>
            ) : null}
            {preset === "cover" ? <rect x={170} y={960} width={290} height={62} rx={14} fill={c.soft} stroke={c.ink} strokeWidth={5} /> : null}
            {preset === "flank" ? <path d={`M ${enemy[0]} ${enemy[1]} L ${CX - 170} 1100 L ${CX + 170} 1100 Z`} fill={c.danger} opacity={act > 0 ? 0.08 : 0.22} /> : null}
          </g>
          <polyline points={path.map((p) => p.join(",")).join(" ")} fill="none" stroke={c.accent} strokeWidth={8} strokeDasharray="4 26" strokeLinecap="round" opacity={ease(t, itemTime(scene, 1) - 0.2) * 0.9} />
        </g>
        {preset === "cover" && t > 0.8 ? shot(enemy, covered ? [405, 960] : me, c.danger) : null}
        {preset !== "zone" && act > 0.15 ? shot(me, enemy, c.accent, 2.4) : null}
        {preset !== "zone" ? (
          <g transform={`translate(${enemy[0]} ${enemy[1]}) scale(${pop(t, 0.35)})`}>
            <path d="M 0 -48 L 46 36 L -46 36 Z" fill={c.danger} stroke={c.ink} strokeWidth={5} strokeLinejoin="round" />
          </g>
        ) : null}
        <g transform={`translate(${me[0]} ${me[1]}) scale(${pop(t, 0.3)})`}>
          <circle r={50 + 12 * ((t * 1.5) % 1)} fill="none" stroke={c.accent} strokeWidth={4} opacity={1 - ((t * 1.5) % 1)} />
          <circle r={40} fill={c.accent} stroke={c.ink} strokeWidth={5} />
        </g>
      </Svg>
      <div style={{ position: "absolute", left: me[0] - 80, top: me[1] - 118, width: 160, textAlign: "center", ...font(34, c.ink), opacity: ease(t, 0.4) }}>TOI</div>
      {preset !== "zone" ? <div style={{ position: "absolute", left: enemy[0] - 110, top: enemy[1] - 118, width: 220, textAlign: "center", ...font(34, c.danger), opacity: ease(t, 0.45) }}>ENNEMI</div> : <div style={{ position: "absolute", left: 590 - 150, top: 720, width: 300, textAlign: "center", ...font(34, c.accent2), opacity: ease(t, 0.5) }}>ZONE SÛRE</div>}
      {captions.length ? (
        <Box x={X} y={1215} w={W} h={120} style={{ borderRadius: 36, background: c.panel, border: `4px solid ${c.accent}`, boxSizing: "border-box", display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${0.85 + 0.15 * pop(t, itemTime(scene, current))})` }}>
          <Text key={current} text={captions[current]} width={W - 60} height={100} size={50} color={c.ink} hot={c.accent} at={itemTime(scene, current)} step={0.035} />
        </Box>
      ) : null}
    </>
  );
}

function Outro({ scene, c }) {
  const t = useTime(), p = pop(t, 0.8), beat = 1 + 0.045 * Math.sin(t * 7);
  return (
    <>
      <Svg>
        {[0, 1, 2].map((i) => {
          const q = (t * 0.6 + i / 3) % 1;
          return <circle key={i} cx={CX} cy={1070} r={150 + 420 * q} fill="none" stroke={i % 2 ? c.accent2 : c.accent} strokeWidth={6} opacity={(1 - q) * 0.35 * ease(t, 0.8)} />;
        })}
      </Svg>
      <Box x={X} y={400} w={W} h={500}><Text text={scene.title} width={W} height={500} size={130} color={c.ink} hot={c.accent} at={0.1} step={0.1} lineHeight={1.06} /></Box>
      {scene.action ? <Box x={X} y={1010} w={W} h={140} style={{ textAlign: "center", transform: `scale(${p * beat})` }}><Pill fill={c.accent} color={c.onAccent} size={scene.action.length > 22 ? 40 : 52} style={{ padding: "30px 48px", boxShadow: `0 0 60px ${c.accent}99`, maxWidth: W - 96 }}>{scene.action}</Pill></Box> : null}
      <Box x={X} y={1200} w={W} h={110}><Text text={scene.sub} width={W} height={110} size={46} weight={600} color={c.soft} hot={c.accent2} at={1.1} step={0.05} /></Box>
    </>
  );
}

export const SCENES = { hook: Hook, list: List, versus: Versus, stat: Stat, bars: Bars, flow: Flow, zones: Zones, tactic: Tactic, outro: Outro };
