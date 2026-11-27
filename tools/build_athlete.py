#!/usr/bin/env python3
"""Fabrique public/models/athlete.bin à partir des fichiers CC0 de MakeHuman.
Usage : python3 -I tools/build_athlete.py <dossier avec base.obj, default.mhskel, default_weights.mhw, *.target>"""
import json, math, struct, sys, pathlib
src = pathlib.Path(sys.argv[1]); out = pathlib.Path(__file__).resolve().parent.parent / "public/models/athlete.bin"
SCALE = 0.1  # décimètres -> mètres

verts, faces, group = [], [], None
for line in (src / "base.obj").read_text().splitlines():
    p = line.split()
    if not p: continue
    if p[0] == "v": verts.append([float(x) for x in p[1:4]])
    elif p[0] == "g": group = p[1]
    elif p[0] == "f": faces.append((group, [int(c.split("/")[0]) - 1 for c in p[1:]]))
# Morphologie : homme athlétique
for name, amount in (("african-male-young", 1.0), ("universal-male-young-maxmuscle-averageweight", 0.85)):
    for line in (src / (name + ".target")).read_text().splitlines():
        p = line.split()
        if len(p) == 4 and not line.startswith("#"):
            for k in range(3): verts[int(p[0])][k] += amount * float(p[k + 1])

skel = json.loads((src / "default.mhskel").read_text())
weights = json.loads((src / "default_weights.mhw").read_text())["weights"]
joint = lambda n: [sum(verts[i][k] for i in skel["joints"][n]) / len(skel["joints"][n]) for k in range(3)]
head = lambda b: joint(skel["bones"][b]["head"]); tail = lambda b: joint(skel["bones"][b]["tail"])

BONES = ["hips", "spine", "chest", "neck", "head"] + [n + s for s in ("L", "R") for n in ("upperarm", "forearm", "twist", "hand", "thigh", "shin", "foot")]
KEEP = {"root": "hips", "spine05": "hips", "spine04": "spine", "spine03": "spine", "spine02": "chest", "spine01": "chest",
        "neck01": "neck", "neck02": "neck", "neck03": "neck", "head": "head"}
for s in "LR":
    for old, new in (("upperarm01", "upperarm"), ("upperarm02", "upperarm"), ("lowerarm01", "forearm"), ("lowerarm02", "twist"), ("wrist", "hand"),
                     ("upperleg01", "thigh"), ("upperleg02", "thigh"), ("lowerleg01", "shin"), ("lowerleg02", "shin"), ("foot", "foot")):
        KEEP[old + "." + s] = new + s
    KEEP["shoulder01." + s] = KEEP["clavicle." + s] = KEEP["breast." + s] = "chest"
    KEEP["pelvis." + s] = "hips"
def reduced(b):
    while b not in KEEP: b = skel["bones"][b]["parent"]
    return KEEP[b]
skin = [dict() for _ in verts]
for bone, pairs in weights.items():
    target = BONES.index(reduced(bone))
    for i, w in pairs: skin[i][target] = skin[i].get(target, 0) + w

P = lambda v: [c * SCALE for c in v]
points = {"neck": P(head("neck01")), "headBase": P(head("head")), "chest": P(head("spine02")), "spine": P(head("spine04")), "hips": P(head("spine05"))}
for s in "LR":
    points.update({"shoulder" + s: P(head("upperarm01." + s)), "elbow" + s: P(head("lowerarm01." + s)), "wrist" + s: P(head("wrist." + s)),
                   "middle" + s: P(head("finger3-1." + s)), "index" + s: P(head("finger2-1." + s)), "pinky" + s: P(head("finger5-1." + s)),
                   "hip" + s: P(head("upperleg01." + s)), "knee" + s: P(head("lowerleg01." + s)), "ankle" + s: P(head("foot." + s))})

body = [f for g, f in faces if g == "body"]
eyes = [f for g, f in faces if g in ("helper-l-eye", "helper-r-eye")]
used = sorted({i for f in body for i in f})
floor = min(verts[i][1] for i in used) * SCALE; top = max(verts[i][1] for i in used) * SCALE

# Normales lisses du corps
normal = [[0.0, 0.0, 0.0] for _ in verts]
sub = lambda a, b: [a[k] - b[k] for k in range(3)]
dot = lambda a, b: sum(a[k] * b[k] for k in range(3))
cross = lambda a, b: [a[1]*b[2]-a[2]*b[1], a[2]*b[0]-a[0]*b[2], a[0]*b[1]-a[1]*b[0]]
unit = lambda a: [c / (math.sqrt(dot(a, a)) or 1) for c in a]
for f in body:
    n = cross(sub(verts[f[2]], verts[f[0]]), sub(verts[f[3 % len(f)]], verts[f[1]]))
    for i in f:
        for k in range(3): normal[i][k] += n[k]
normal = [unit(n) for n in normal]

# Habillage : chaque face reçoit une matière selon sa position et son os principal
def along(c, a, b):
    d = sub(b, a); return dot(sub(c, a), d) / dot(d, d)
waist = points["spine"][1] - 0.035
def material(f):
    c = P([sum(verts[i][k] for i in f) / len(f) for k in range(3)])
    total = {}
    for i in f:
        for b, w in skin[i].items(): total[b] = total.get(b, 0) + w
    bone = BONES[max(total, key=total.get)]; s = bone[-1]
    if bone.startswith("foot") or (bone.startswith("shin") and c[1] < points["ankle" + s][1] + 0.035): return "shoes"
    if bone.startswith("thigh"): return "shorts" if along(c, points["hip" + s], points["knee" + s]) < 0.72 else "skin"
    if bone.startswith("upperarm"): return "shirt" if along(c, points["shoulder" + s], points["elbow" + s]) < 0.42 else "skin"
    if bone in ("hips", "spine", "chest", "neck"):
        if c[1] < waist: return "shorts"
        neckline = points["neck"][1] + 0.012 - max(0.0, c[2] - points["neck"][2]) * 0.45
        return "shirt" if c[1] < neckline else "skin"
    if bone == "head":
        h = points["headBase"]; height = top - h[1]
        # coupe courte : sommet et arrière du crâne
        if c[1] > h[1] + height * 0.76 - min(0.0, c[2] - h[2] - 0.03) * -0.55: return "hair"
    return "skin"

MATERIALS = ["skin", "shirt", "shorts", "shoes", "hair", "eyes"]
THICK = {"skin": 0.0, "shirt": 0.006, "shorts": 0.011, "shoes": 0.012, "hair": 0.004, "eyes": 0.0}
grouped = {m: [] for m in MATERIALS}
for f in body: grouped[material(f)].append(f)
grouped["eyes"] = eyes

# Chaussures : on lisse les orteils
shoe = {i for f in grouped["shoes"] for i in f}
near = {i: set() for i in shoe}
for f in grouped["shoes"]:
    for k, i in enumerate(f): near[i].update((f[k - 1], f[(k + 1) % len(f)]))
rim = {i for f in grouped["skin"] for i in f}
smooth = {i: verts[i][:] for i in shoe}
for _ in range(14):
    smooth = {i: (verts[i] if i in rim or not near[i] else [sum(smooth.get(j, verts[j])[k] for j in near[i]) / len(near[i]) * 0.75 + smooth[i][k] * 0.25 for k in range(3)]) for i in shoe}

positions, joints_, weights_, indices, groups = [], [], [], [], []
for name in MATERIALS:
    remap, start = {}, len(indices)
    for f in grouped[name]:
        ids = []
        for i in f:
            if i not in remap:
                remap[i] = len(positions)
                base = smooth[i] if name == "shoes" else verts[i]
                p = P(base)
                if THICK[name]: p = [p[k] + normal[i][k] * THICK[name] for k in range(3)]
                positions.append([p[0], p[1] - floor, p[2]])
                if name == "eyes": top4 = [(BONES.index("head"), 1.0)]
                else: top4 = sorted(skin[i].items(), key=lambda x: -x[1])[:4] or [(0, 1.0)]
                total = sum(w for _, w in top4)
                ws = [round(w / total * 255) for _, w in top4]; ws[0] += 255 - sum(ws)
                joints_.append([b for b, _ in top4] + [0] * (4 - len(top4))); weights_.append(ws + [0] * (4 - len(ws)))
            ids.append(remap[i])
        for k in range(1, len(ids) - 1): indices += [ids[0], ids[k], ids[k + 1]]
    groups.append({"name": name, "start": start, "count": len(indices) - start})
for p in points.values(): p[1] -= floor
assert len(positions) < 65536
header = json.dumps({"bones": BONES, "points": {k: [round(c, 5) for c in v] for k, v in points.items()}, "groups": groups, "vertices": len(positions), "indices": len(indices)}).encode()
header += b" " * (-(4 + len(header)) % 4)
blob = struct.pack("<I", len(header)) + header
blob += struct.pack("<%df" % (len(positions) * 3), *[c for p in positions for c in p])
blob += bytes(c for j in joints_ for c in j) + bytes(c for w in weights_ for c in w)
blob += struct.pack("<%dH" % len(indices), *indices)
out.write_bytes(blob)
print(out, len(blob), "octets,", len(positions), "sommets,", len(indices) // 3, "triangles", {g["name"]: g["count"] // 3 for g in groups}, "taille", round(top - floor, 2), "m")
