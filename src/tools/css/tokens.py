"""
Migration de style.css vers le système de design (A1).
- Couleurs : chaque couleur de l'interface devient une « primitive » nommée (--c-<teinte>-<clarté>) ;
  les couleurs presque identiques (écart ΔE < 2,5, invisible à l'œil) sont fusionnées.
  Les couleurs d'illustration utilisées une seule fois restent écrites telles quelles.
- Tailles de texte : alignées sur une échelle de 12 tailles (écart ≤ 5 %).
- Arrondis : alignés sur une échelle de 6 rayons (8, 12, 14, 18, 24 px, pilule) (sauf les tout petits, décoratifs).
Usage : python3 tokens.py style.css > rapport.txt (réécrit le fichier).
"""
import re, sys, math, collections, colorsys

path = sys.argv[1]
s = open(path, encoding="utf-8").read()

def hex2rgb(h):
    h = h.lstrip("#").lower()
    if len(h) == 3: h = "".join(c * 2 for c in h)
    return tuple(int(h[i:i+2], 16) for i in (0, 2, 4))

def lab(rgb):
    def f(c):
        c /= 255
        return ((c + 0.055) / 1.055) ** 2.4 if c > 0.04045 else c / 12.92
    r, g, b = map(f, rgb)
    x = (r * .4124 + g * .3576 + b * .1805) / .95047
    y = (r * .2126 + g * .7152 + b * .0722)
    z = (r * .0193 + g * .1192 + b * .9505) / 1.08883
    t = lambda v: v ** (1 / 3) if v > .008856 else 7.787 * v + 16 / 116
    return (116 * t(y) - 16, 500 * (t(x) - t(y)), 200 * (t(y) - t(z)))

def de(a, b):
    return math.dist(lab(hex2rgb(a)), lab(hex2rgb(b)))

# ---- séparer définitions de variables et règles ----
VARDEF = re.compile(r"(--[\w-]+\s*:\s*)([^;}]+)")
HEX = re.compile(r"#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b")

uses = collections.Counter()
for m in re.finditer(r"[^;{}]+:[^;{}]+", s):
    decl = m.group(0)
    if decl.strip().startswith("--"): continue
    for h in HEX.findall(decl):
        h = h.lower()
        if len(h) == 4: h = "#" + "".join(c * 2 for c in h[1:])
        uses[h] += 1

# ---- primitives : couleurs utilisées au moins 2 fois, regroupées si ΔE < 2.5 ----
cands = sorted([h for h, n in uses.items() if n >= 2], key=lambda h: -uses[h])
groups = []  # [représentant, [membres]]
for h in cands:
    for g in groups:
        if de(g[0], h) < 2.5: g[1].append(h); break
    else: groups.append([h, [h]])

def family(h):
    r, g, b = [v / 255 for v in hex2rgb(h)]
    hh, ll, ss = colorsys.rgb_to_hls(r, g, b)
    if ss < .12 or (max(r, g, b) - min(r, g, b)) < .06: fam = "neutral"
    else:
        d = hh * 360
        fam = ("red" if d < 15 or d >= 345 else "orange" if d < 38 else "gold" if d < 55 else "lime" if d < 90 else "green" if d < 165
               else "teal" if d < 195 else "blue" if d < 250 else "violet" if d < 290 else "pink")
    step = int(round((1 - lab(hex2rgb(h))[0] / 100) * 10)) * 100
    return fam, max(0, min(1000, step))

names, used = {}, set()
for rep, members in groups:
    if rep in ("#ffffff",): n = "--c-white"
    elif rep in ("#000000",): n = "--c-black"
    else:
        fam, step = family(rep); n = f"--c-{fam}-{step}"; k = 2
        while n in used: n = f"--c-{fam}-{step}-{k}"; k += 1
    used.add(n)
    for m in members: names[m] = (n, rep)

# couleurs uniques très proches d'une primitive : fusionnées aussi
singles = [h for h, n in uses.items() if n == 1]
merged_single = 0
for h in singles:
    best = min(groups, key=lambda g: de(g[0], h))
    if de(best[0], h) < 2.5: names[h] = (names[best[0]][0], best[0]); merged_single += 1

def repl_hex(m):
    h = m.group(0).lower()
    full = h if len(h) == 7 else "#" + "".join(c * 2 for c in h[1:])
    return f"var({names[full][0]})" if full in names else m.group(0)

# ---- tailles de texte ----
FS = [.7, .78, .85, .92, 1, 1.05, 1.15, 1.3, 1.45, 1.6, 2, 2.5]
FS_NAME = {.7: "2xs", .78: "xs", .85: "sm", .92: "base-s", 1: "base", 1.05: "md", 1.15: "lg", 1.3: "xl", 1.45: "2xl", 1.6: "3xl", 2: "4xl", 2.5: "5xl"}
fs_changes = collections.Counter()
def repl_fs(m):
    v = float(m.group(1)); best = min(FS, key=lambda x: abs(x - v))
    if abs(best - v) / v <= .05:
        if best != v: fs_changes[f"{v}→{best}"] += 1
        return f"font-size: var(--fs-{FS_NAME[best]})"
    return m.group(0)

# ---- arrondis ----
RAD = {"8px": [7, 8, 9], "12px": [10, 11, 12, 13], "14px": [14, 15], "18px": [16, 17, 18, 19, 20], "24px": [22, 24, 26], "pill": [99, 100, 999, 9999]}
RAD_NAME = {"8px": "xs", "12px": "sm", "14px": "md", "18px": "lg", "24px": "xl", "pill": "pill"}
rad_changes = collections.Counter()
def repl_rad(m):
    v = m.group(1).strip()
    mm = re.fullmatch(r"(\d+)px", v)
    if not mm: return m.group(0)
    px = int(mm.group(1))
    for k, lst in RAD.items():
        if px in lst:
            if k != "pill" and f"{px}px" != k: rad_changes[f"{px}→{k}"] += 1
            return f"border-radius: var(--r-{RAD_NAME[k]})"
    return m.group(0)

# ---- application, règle par règle, hors définitions de variables ----
out, pos = [], 0
for m in re.finditer(r"([^;{}]+?:[^;{}]+)", s):
    out.append(s[pos:m.start()]); decl = m.group(0)
    if not decl.strip().startswith("--") and ":" in decl and not re.match(r"\s*(@|[\w.#\[\]*,>+~\s-]+\{)", decl):
        decl = HEX.sub(repl_hex, decl)
        decl = re.sub(r"font-size:\s*([\d.]+)rem(?![\w(])", repl_fs, decl)
        decl = re.sub(r"border-radius:\s*([^;}!]+?)(?=\s*(;|}|!|$))", repl_rad, decl)
    out.append(decl); pos = m.end()
out.append(s[pos:]); s = "".join(out)

# ---- bloc des primitives (constantes, identiques en clair et en sombre) ----
prim = sorted({v for v in names.values()}, key=lambda x: x[0])
block = "/* 1a. PRIMITIVES — couleurs de base (constantes). Les composants utilisent de préférence\n   les rôles du bloc 1b (--ink, --paper, --verde…), qui changent avec le thème. */\n:root {\n"
block += "".join(f"  {n}: {h};\n" for n, h in prim)
block += "}\n\n"
i = s.index(":root {")
s = s[:i] + block + s[i:]
open(path, "w", encoding="utf-8").write(s)

print(f"couleurs distinctes utilisées : {len(uses)} → primitives : {len(prim)} (+ {len(uses) - len(names)} couleurs d'illustration uniques laissées telles quelles)")
print("fusions (ΔE<2,5) :", sum(len(g[1]) - 1 for g in groups) + merged_single)
print("tailles de texte ajustées :", sum(fs_changes.values()), dict(fs_changes))
print("arrondis ajustés :", sum(rad_changes.values()), dict(rad_changes))
