"""Rendu « tableau » avec Manim. La vidéo est décrite par le même JSON que Remotion.

JOB=job.json manim render --disable_caching -o silent.mp4 studio/manim/scene.py Explainer
"""
import json
import math
import os
import re
from functools import lru_cache
from html import escape

import numpy as np
from manim import (DOWN, LEFT, ORIGIN, RIGHT, TAU, UP, AnimationGroup, Arrow, Circle, Create, DashedVMobject,
                   Difference, FadeIn, FadeOut, GrowArrow, GrowFromCenter, GrowFromEdge, LaggedStart, Line, MarkupText,
                   MoveAlongPath, Rectangle, RoundedRectangle, Scene, Square, Text, Triangle, VGroup, VMobject, Write, config,
                   linear, rate_functions)

FPS = 30
PX = 135.0  # pixels par unité Manim (1080 x 1920 -> 8 x 14,22)
config.pixel_width, config.pixel_height, config.frame_rate = 1080, 1920, FPS
config.frame_width, config.frame_height = 8.0, 1920 / PX

with open(os.environ["JOB"], encoding="utf-8") as handle:
    JOB = json.load(handle)
C = JOB["colors"]
config.background_color = C["bg"]
FONT = "DejaVu Sans"
X, W, CX = 80, 880, 520


def P(x, y):
    """Point donné en pixels (même repère que Remotion)."""
    return np.array([(x - 540) / PX, (960 - y) / PX, 0.0])


def U(px):
    return px / PX


def lines(text, limit):
    return [l.strip() for l in str(text or "").split("\n") if l.strip()][:limit]


def cells(text, limit):
    return [[c.strip() for c in l.split("|")] + ["", ""] for l in lines(text, limit)]


def number(value, fallback=0.0):
    try:
        result = float(str(value).replace(",", "."))
        return result if math.isfinite(result) else fallback
    except ValueError:
        return fallback


def shown(value):
    return str(int(value)) if float(value).is_integer() else f"{value:.1f}".replace(".", ",")


def item_time(scene, index, count):
    return 0.55 + index * max(0.5, scene["duration"] - 1.6) / max(1, count)


def words(text):
    hot, result = False, []
    for raw in str(text or "").split():
        if raw.startswith("*"):
            hot = True
        closes = re.search(r"\*[.,!?:;…]*$", raw) is not None
        word = raw.replace("*", "")
        if word:
            result.append((word, hot))
        if closes:
            hot = False
    return result


@lru_cache(maxsize=None)
def reference_height():
    return Text("Hg", font=FONT, font_size=96, weight="BOLD").height


def scale_for(size):
    return U(size * 0.93) / reference_height()


@lru_cache(maxsize=None)
def word_width(word):
    """Largeur d'un mot, en unités, pour une taille de 96."""
    return Text(word, font=FONT, font_size=96, weight="BOLD").width


def wrap(items, size, width):
    factor, space = scale_for(size), U(size * 0.34)
    rows, row, used = [], [], 0.0
    for word, hot in items:
        wide = word_width(word) * factor
        if row and used + space + wide > U(width):
            rows.append(row)
            row, used = [], 0.0
        used += (space if row else 0) + wide
        row.append((word, hot))
    if row:
        rows.append(row)
    return rows


def label(text, size, color=None, width=W, height=200, hot=None, at=(CX, 960), align="center"):
    """Texte ajusté à sa boîte, centré (ou aligné à gauche) sur le point donné en pixels."""
    color, hot = color or C["ink"], hot or C["accent"]
    items = words(text)
    if not items:
        return VGroup()
    while size > 24:
        rows = wrap(items, size, width)
        if len(rows) * size * 1.18 <= height and max(word_width(w) * scale_for(size) for w, _ in items) <= U(width):
            break
        size -= 3
    rows = wrap(items, size, width)
    group = VGroup()
    for i, row in enumerate(rows):
        markup = " ".join(f'<span foreground="{hot if is_hot else color}">{escape(word)}</span>' for word, is_hot in row)
        line = MarkupText(markup, font=FONT, font_size=96, weight="BOLD").scale(scale_for(size))
        if line.width > U(width):
            line.scale_to_fit_width(U(width))
        y = at[1] + (i - (len(rows) - 1) / 2) * size * 1.18
        line.move_to(P(at[0], y))
        if align == "left":
            line.shift(RIGHT * (P(at[0] - width / 2, y)[0] - line.get_left()[0]))
        group.add(line)
    return group


def box(x, y, w, h, stroke=None, fill=None, radius=30, width=5, opacity=1.0):
    shape = RoundedRectangle(width=U(w), height=U(h), corner_radius=U(min(radius, h / 2 - 1, w / 2 - 1)))
    shape.set_stroke(stroke or fill or C["accent"], width=width if stroke else 0)
    shape.set_fill(fill or C["panel"], opacity=opacity)
    return shape.move_to(P(x + w / 2, y + h / 2))


class Explainer(Scene):
    def construct(self):
        self.grid()
        self.chrome()
        end = 0.0
        for scene in JOB["scenes"]:
            self.start = end
            end += round(scene["duration"] * FPS) / FPS
            before = set(self.mobjects)
            self.subtitles(scene)
            getattr(self, f"draw_{scene['type']}")(scene)
            self.at(scene["duration"] - 0.35)
            added = [m for m in self.mobjects if m not in before]
            for mob in added:
                mob.clear_updaters()
            if added and end < self.total() - 0.01:
                self.play(*[FadeOut(m) for m in added], run_time=0.3)
            self.at(scene["duration"])
            if end < self.total() - 0.01:
                self.remove(*added)

    # --- temps ---
    def total(self):
        return sum(round(s["duration"] * FPS) / FPS for s in JOB["scenes"])

    def now(self):
        return self.renderer.time - self.start

    def at(self, moment):
        frames = round((moment - self.now()) * FPS)
        if frames > 0:
            self.wait((frames + 0.001) / FPS)

    def run(self, *animations, time=0.6):
        animations = [a for a in animations if a is not None]
        if animations:
            self.play(*animations, run_time=time)

    def appear(self, mob, shift=UP * 0.3):
        return FadeIn(mob, shift=shift) if len(mob.family_members_with_points()) else None

    def write(self, mob):
        return Write(mob) if len(mob.family_members_with_points()) else None

    # --- décor ---
    def grid(self):
        grid = VGroup(*[Line(P(x, 0), P(x, 1920)) for x in range(0, 1081, 98)],
                      *[Line(P(0, y), P(1080, y)) for y in range(0, 1921, 98)])
        grid.set_stroke(C["accent2"], width=1.5, opacity=0.1)
        self.add(grid)

    def chrome(self):
        if JOB.get("progress"):
            back = box(80, 118, 920, 12, fill=C["soft"], radius=6, opacity=0.25)
            bar = VMobject()
            total, state = self.total(), {"t": 0.0}

            def grow(mob, dt):
                state["t"] += dt
                share = min(1.0, max(0.012, state["t"] / total))
                mob.become(box(80, 118, 920 * share, 12, fill=C["accent"], radius=6))
            grow(bar, 0)
            bar.add_updater(grow)
            self.add(back, bar)
        if JOB.get("handle"):
            name = label(JOB["handle"], 32, width=500, height=50, at=(330, 182), align="left")
            self.add(name)

    def subtitles(self, scene):
        text = str(scene.get("narration", "")).replace("*", "").split()
        if not JOB.get("subtitles") or not text:
            return
        speech = scene.get("speech") or max(1, scene["duration"] - 0.6)
        weights = [len(w) + 2 + (3 if re.search(r"[.!?…:,]$", w) else 0) for w in text]
        clock, groups = 0.2, []
        for word, weight in zip(text, weights):
            group = groups[-1] if groups else None
            if (not group or len(group["words"]) >= 4 or sum(len(w) + 1 for w in group["words"]) + len(word) > 22
                    or re.search(r"[.!?…]$", group["words"][-1])):
                groups.append({"start": clock, "words": [word]})
            else:
                group["words"].append(word)
            clock += weight / sum(weights) * speech
        views = []
        for group in groups:
            body = label(" ".join(group["words"]), 52, color="#ffe14d", width=820, height=140, at=(520, 1455))
            back = box(0, 0, body.width * PX + 60, body.height * PX + 40, fill="#000000", radius=28, opacity=0.75).move_to(body)
            views.append(VGroup(back, body))
        # tous les groupes restent dans l'image ; on ne change que leur opacité
        def show(view, visible):
            view[0].set_fill(opacity=0.75 if visible else 0)
            view[1].set_fill(opacity=1 if visible else 0)
        for view in views:
            show(view, False)
        holder, state = VGroup(*views), {"t": 0.0, "shown": None}

        def update(mob, dt):
            state["t"] += dt
            index = None
            if 0.15 <= state["t"] <= clock + 0.4:
                index = max((i for i, g in enumerate(groups) if state["t"] >= g["start"]), default=0)
            if index != state["shown"]:
                state["shown"] = index
                for i, view in enumerate(views):
                    show(view, i == index)
        holder.add_updater(update)
        holder.set_z_index(10)
        self.add(holder)

    def title(self, scene, y=350):
        title = label(scene.get("title"), 92, width=W, height=220, at=(CX, y))
        self.at(0.05)
        self.run(self.write(title), time=0.7)
        return title

    # --- les neuf modèles ---
    def draw_hook(self, s):
        rings = VGroup(*[DashedVMobject(Circle(radius=U(r)).set_stroke(C["accent2" if i == 1 else "accent"], 3, 0.35),
                                        num_dashes=24 + i * 10).move_to(P(CX, 800)) for i, r in enumerate((310, 410, 500))])
        self.at(0.05)
        self.run(LaggedStart(*[Create(r) for r in rings], lag_ratio=0.2), time=0.8)
        if s.get("kicker"):
            text = label(s["kicker"], 44, color=C["onAccent"], hot=C["onAccent"], width=700, height=70, at=(CX, 375))
            pill = box(0, 0, text.width * PX + 70, 90, fill=C["accent"], radius=45).move_to(text)
            self.run(GrowFromCenter(VGroup(pill, text)), time=0.35)
        self.run(self.write(label(s.get("title"), 150, width=W, height=660, at=(CX, 800))), time=1.1)
        self.run(self.appear(label(s.get("sub"), 50, color=C["soft"], width=W, height=140, at=(CX, 1245))), time=0.5)

    def draw_list(self, s):
        self.title(s)
        items = lines(s.get("items"), 5)
        gap = 26
        h = min(170, (790 - gap * (len(items) - 1)) / max(1, len(items)))
        top = 515 + (790 - (h * len(items) + gap * (len(items) - 1))) / 2
        previous = None
        for i, item in enumerate(items):
            y = top + i * (h + gap)
            card = box(X, y, W, h, stroke=C["accent"], radius=34)
            dot = Circle(radius=U(44)).set_fill(C["accent2"], 1).set_stroke(width=0).move_to(P(X + 78, y + h / 2))
            digit = label(str(i + 1), 46, color=C["onAccent"], hot=C["onAccent"], width=70, height=70, at=(X + 78, y + h / 2))
            text = label(item, 52, width=W - 190, height=h - 24, at=(X + 150 + (W - 180) / 2, y + h / 2), align="left")
            self.at(item_time(s, i, len(items)))
            dim = previous.animate.set_stroke(opacity=0.15) if previous is not None else None
            self.run(Create(card), GrowFromCenter(VGroup(dot, digit)), self.write(text), dim, time=0.6)
            previous = card

    def draw_versus(self, s):
        self.title(s)
        heads = VGroup()
        for name, x, color in ((s.get("left"), X, C["accent"]), (s.get("right"), X + W - 390, C["accent2"])):
            heads.add(VGroup(box(x, 500, 390, 100, fill=color, radius=28),
                             label(name, 48, color=C["onAccent"], hot=C["onAccent"], width=360, height=84, at=(x + 195, 550))))
        middle = VGroup(Circle(radius=U(55)).set_fill(C["ink"], 1).set_stroke(width=0).move_to(P(CX, 550)),
                        label("VS", 44, color=C["bg"], hot=C["bg"], width=90, height=60, at=(CX, 550)))
        self.run(FadeIn(heads[0], shift=RIGHT), FadeIn(heads[1], shift=LEFT), GrowFromCenter(middle), time=0.45)
        rows = cells(s.get("rows"), 4)
        top = max([1.0] + [number(r[k]) for r in rows for k in (1, 2)])
        step = 620 / max(1, len(rows))
        for i, row in enumerate(rows):
            y, a, b = 650 + i * step, number(row[1]), number(row[2])
            parts = [self.appear(label(row[0], 40, color=C["soft"], width=500, height=52, at=(CX, y + 26)))]
            for value, side, color, best in ((a, -1, C["accent"], a >= b), (b, 1, C["accent2"], b >= a)):
                w = max(12, 410 * value / top)
                bar = box(CX - 10 - w if side < 0 else CX + 10, y + 62, w, 54, fill=color, radius=27, opacity=1 if best else 0.45)
                parts.append(GrowFromEdge(bar, RIGHT if side < 0 else LEFT))
                parts.append(self.appear(label(shown(value), 48, color=color, width=150, height=56,
                                               at=(X + 40 if side < 0 else X + W - 40, y + 28))))
            self.at(item_time(s, i, len(rows)))
            self.run(*parts, time=0.7)
        if s.get("verdict"):
            text = label(s["verdict"], 36, width=W - 100, height=70, at=(CX, 1305))
            pill = box(0, 0, text.width * PX + 60, 84, stroke=C["accent"], radius=42).move_to(text)
            self.at(s["duration"] - 1.2)
            self.run(GrowFromCenter(VGroup(pill, text)), time=0.4)

    def draw_stat(self, s):
        self.title(s)
        value, top = number(s.get("value")), max(1.0, number(s.get("max"), 100))
        track = Circle(radius=U(290)).set_stroke(C["soft"], 40, 0.2).move_to(P(CX, 810))
        share = min(1.0, max(0.0, value / top))
        arc = Circle(radius=U(290)).set_stroke(C["accent"], 40).rotate(TAU / 4).flip(UP).move_to(P(CX, 810))
        arc.pointwise_become_partial(arc.copy(), 0, max(0.002, share))
        self.run(Create(track), time=0.4)
        text = label(shown(value) + str(s.get("suffix", "")), 175, width=500, height=220, at=(CX, 810))
        self.run(Create(arc), GrowFromCenter(text), time=min(1.8, s["duration"] * 0.4))
        self.run(self.write(label(s.get("caption"), 52, width=W, height=160, at=(CX, 1245))), time=0.8)

    def draw_bars(self, s):
        self.title(s)
        rows = cells(s.get("rows"), 6)
        top = max([1e-9] + [number(r[1]) for r in rows])
        step = min(180, 740 / max(1, len(rows)))
        first = 500 + (740 - step * len(rows)) / 2
        for i, row in enumerate(rows):
            y, value, h = first + i * step, number(row[1]), min(64, step - 64)
            color = C["accent"] if value == top else C["accent2"]
            name = label(row[0], 44, width=W - 190, height=52, at=(X + (W - 190) / 2, y + 26), align="left")
            amount = label(shown(value), 46, color=color, width=170, height=52, at=(X + W - 80, y + 26))
            back = box(X, y + 62, W, h, fill=C["panel"], radius=h / 2)
            bar = box(X, y + 62, max(h, W * max(0, value) / top), h, fill=color, radius=h / 2)
            self.at(item_time(s, i, len(rows)))
            self.run(self.appear(name), self.appear(amount), FadeIn(back), GrowFromEdge(bar, LEFT), time=0.7)
        self.run(self.appear(label(s.get("note"), 34, color=C["soft"], width=W, height=70, at=(CX, 1300))), time=0.4)

    def draw_flow(self, s):
        self.title(s)
        steps = lines(s.get("steps"), 5)
        n, gap = max(1, len(steps)), 70
        h = min(160, (800 - gap * (n - 1)) / n)
        top = 505 + (800 - (h * n + gap * (n - 1))) / 2
        for i, step in enumerate(steps):
            y, last = top + i * (h + gap), i == n - 1
            card = box(X + 40, y, W - 80, h, stroke=C["accent" if last else "accent2"], fill=C["accent" if last else "panel"], radius=36)
            ink = C["onAccent"] if last else C["ink"]
            text = label(step, 52, color=ink, hot=ink if last else C["accent"], width=W - 160, height=h - 24, at=(CX, y + h / 2))
            self.at(item_time(s, i, n) - (0.3 if i else 0))
            if i:
                arrow = Arrow(P(CX, y - gap + 4), P(CX, y - 4), buff=0, stroke_width=9, color=C["accent2"],
                              max_tip_length_to_length_ratio=0.45, max_stroke_width_to_length_ratio=30)
                self.run(GrowArrow(arrow), time=0.3)
            self.run(Create(card), self.write(text), time=0.55)

    def draw_zones(self, s):
        self.title(s)
        rings = cells(s.get("rings"), 3)
        cy, colors = 910, [C["accent"], C["accent2"], C["danger"]]
        me = VGroup(Circle(radius=U(26)).set_fill(C["ink"], 1).set_stroke(width=0).move_to(P(CX, cy)),
                    label("TOI", 30, width=150, height=40, at=(CX, cy - 55)))
        self.run(GrowFromCenter(me), time=0.35)
        for i, ring in enumerate(rings):
            circle = Circle(radius=U(150 + i * 135)).set_stroke(colors[i], 6).set_fill(colors[i], 0.07).move_to(P(CX, cy))
            circle.set_z_index(-1)
            y = cy + [90, 220, 355][i]
            text = label(f"{ring[0]} : {ring[1]}", 38, hot=colors[i], width=620, height=60, at=(CX, y))
            tag = box(0, 0, text.width * PX + 50, 84, stroke=colors[i], radius=42).move_to(text)
            tag.set_z_index(2)
            text.set_z_index(3)
            self.at(item_time(s, i, len(rings)))
            self.run(Create(circle), GrowFromCenter(tag), self.write(text), time=0.7)

    def draw_tactic(self, s):
        self.title(s)
        captions = lines(s.get("captions"), 3)
        times = [item_time(s, i, len(captions)) for i in range(len(captions))] + [0.55] * 3
        preset = s.get("preset", "cover")
        enemy_at = (CX, 680) if preset == "flank" else (790, 620)
        path = {"flank": [(CX, 1110), (250, 1030), (210, 820), (330, 690)],
                "zone": [(210, 1100), (350, 960), (500, 880), (570, 830)],
                }.get(preset, [(290, 700), (270, 860), (330, 1010), (300, 1085)])
        board = box(X, 500, W, 690, stroke=C["soft"], radius=40, width=3)
        self.run(Create(board), time=0.4)
        extras = []
        if preset == "cover":
            extras.append(Create(box(170, 960, 290, 62, stroke=C["ink"], fill=C["soft"], radius=14)))
        if preset == "flank":
            cone = VMobject().set_points_as_corners([P(*enemy_at), P(CX - 170, 1100), P(CX + 170, 1100), P(*enemy_at)])
            extras.append(FadeIn(cone.set_fill(C["danger"], 0.2).set_stroke(width=0)))
        if preset == "zone":
            zone = Circle(radius=U(330)).set_stroke(C["accent2"], 9).move_to(P(590, 840))
            danger = Difference(box(X + 4, 504, W - 8, 682, radius=36), zone).set_fill(C["danger"], 0.22).set_stroke(width=0)
            extras += [FadeIn(danger), Create(zone),
                       FadeIn(label("ZONE SÛRE", 34, color=C["accent2"], width=300, height=44, at=(590, 720)))]
        me = Circle(radius=U(40)).set_fill(C["accent"], 1).set_stroke(C["ink"], 5).move_to(P(*path[0]))
        name = label("TOI", 34, width=160, height=44, at=(path[0][0], path[0][1] - 80))
        offset = name.get_center() - me.get_center()
        name.add_updater(lambda m: m.move_to(me.get_center() + offset))
        extras += [GrowFromCenter(me), FadeIn(name)]
        if preset != "zone":
            enemy = Triangle().set_fill(C["danger"], 1).set_stroke(C["ink"], 5).scale_to_fit_width(U(92)).move_to(P(*enemy_at))
            extras += [GrowFromCenter(enemy),
                       FadeIn(label("ENNEMI", 34, color=C["danger"], width=220, height=44, at=(enemy_at[0], enemy_at[1] - 90)))]
        self.run(*extras, time=0.5)

        def caption(i):
            if i >= len(captions):
                return None
            group = VGroup(box(X, 1210, W, 120, stroke=C["accent"], radius=36),
                           label(captions[i], 50, width=W - 60, height=100, at=(CX, 1270)))
            return group

        def shot(a, b, color):
            return Line(P(*a), P(*b), color=color, stroke_width=11).set_z_index(1)

        first = caption(0)
        self.at(times[0])
        self.run(FadeIn(first) if first else None, time=0.35)
        if preset == "cover":
            line = shot(enemy_at, path[0], C["danger"])
            self.run(Create(line), time=0.35)
            self.run(FadeOut(line), time=0.2)
        route = VMobject().set_points_as_corners([P(*p) for p in path])
        trail = DashedVMobject(route.copy().set_stroke(C["accent"], 7), num_dashes=26)
        second = caption(1)
        self.at(times[1])
        self.run(FadeOut(first) if first else None, FadeIn(second) if second else None, Create(trail), time=0.5)
        span = max(0.9, (times[2] - times[1]) * 0.8 - 0.5)
        self.play(MoveAlongPath(me, route, rate_func=rate_functions.ease_in_out_sine), run_time=span)
        third = caption(2)
        self.at(times[2])
        self.run(FadeOut(second) if second else None, FadeIn(third) if third else None, time=0.35)
        end = (me.get_center()[0] * PX + 540, 960 - me.get_center()[1] * PX)
        if preset != "zone":
            if preset == "cover":
                blocked = shot(enemy_at, (405, 960), C["danger"])
                self.run(Create(blocked), time=0.3)
                self.run(FadeOut(blocked), time=0.2)
            for _ in range(2):
                bullet = shot(end, enemy_at, C["accent"])
                self.run(Create(bullet), time=0.25)
                self.run(FadeOut(bullet), time=0.15)

    def draw_outro(self, s):
        self.at(0.1)
        self.run(self.write(label(s.get("title"), 130, width=W, height=500, at=(CX, 660))), time=1.0)
        if s.get("action"):
            text = label(s["action"], 50, color=C["onAccent"], hot=C["onAccent"], width=W - 110, height=90, at=(CX, 1075))
            pill = box(0, 0, text.width * PX + 90, 140, fill=C["accent"], radius=70).move_to(text)
            button = VGroup(pill, text)
            self.run(GrowFromCenter(button), time=0.5)
            waves = VGroup(*[RoundedRectangle(width=pill.width, height=pill.height, corner_radius=pill.height / 2.05)
                             .set_stroke(C["accent2"], 5).move_to(pill) for _ in range(2)])
            self.run(LaggedStart(*[FadeOut(w, scale=1.7) for w in waves], lag_ratio=0.4), time=0.9)
        self.run(self.appear(label(s.get("sub"), 46, color=C["soft"], width=W, height=110, at=(CX, 1255))), time=0.5)
