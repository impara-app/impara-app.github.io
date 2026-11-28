"""
Supprime, sans rien changer au rendu, les déclarations écrasées plus loin par le même sélecteur.
Règle sûre : si le même sélecteur (même contexte @media/@supports) déclare plus loin la même
propriété, la déclaration précédente ne sert jamais (même spécificité, la dernière gagne).
Exceptions conservées : déclarations !important écrasées par une déclaration normale.
"""
import re, sys
path = sys.argv[1]
s = open(path, encoding="utf-8").read()

# --- découpage en blocs (sélecteur, corps, contexte) ---
i, n = 0, len(s)
rules = []   # dicts: start,end (indices du corps), sel, ctx
stack = []   # contextes at-rule ouverts
def skip_comment(i):
    return s.index("*/", i) + 2
buf_start = 0
while i < n:
    if s.startswith("/*", i): i = skip_comment(i); continue
    c = s[i]
    if c == "{":
        head = s[buf_start:i]
        head = re.sub(r"/\*.*?\*/", "", head, flags=re.S).strip()
        if head.startswith("@media") or head.startswith("@supports") or head.startswith("@layer") or head.startswith("@container"):
            stack.append(head); i += 1; buf_start = i; continue
        # règle normale ou @font-face/@keyframes : trouver la fin (pas d'imbrication sauf keyframes)
        if head.startswith("@keyframes"):
            depth, j = 1, i + 1
            while depth:
                if s[j] == "{": depth += 1
                elif s[j] == "}": depth -= 1
                j += 1
            i = j; buf_start = i; continue
        j = s.index("}", i)
        rules.append({"sel": " ".join(head.split()), "ctx": " | ".join(stack), "a": i + 1, "b": j})
        i = j + 1; buf_start = i; continue
    if c == "}":
        if stack: stack.pop()
        i += 1; buf_start = i; continue
    i += 1

def decls(body):
    out = []
    for d in re.split(r";(?![^(]*\))", body):
        if ":" in d and d.strip():
            k, v = d.split(":", 1); out.append((k.strip().lower(), v.strip()))
    return out

from collections import defaultdict
groups = defaultdict(list)
for r in rules:
    if r["sel"].startswith("@") or r["sel"].startswith(":root"): continue
    groups[(r["ctx"], r["sel"])].append(r)

edits = {}  # index de règle -> nouveau corps
removed = 0
for (ctx, sel), lst in groups.items():
    if len(lst) < 2: continue
    later_props = set()
    for r in reversed(lst):
        body = s[r["a"]:r["b"]]
        ds = decls(body)
        keep = []
        for k, v in ds:
            if k in later_props and "!important" not in v: removed += 1; continue
            keep.append((k, v))
        later_props |= {k for k, _ in ds}
        if len(keep) != len(ds): edits[id(r)] = (r, keep)

# réécriture de la fin vers le début (indices stables)
for r, keep in sorted(edits.values(), key=lambda x: -x[0]["a"]):
    body = s[r["a"]:r["b"]]
    nl = "\n" in body
    if keep:
        new = (" " if not nl else "\n  ") + ("; " if not nl else ";\n  ").join(f"{k}: {v}" for k, v in keep) + (" " if not nl else ";\n")
        if not nl: new = " " + "; ".join(f"{k}: {v}" for k, v in keep) + "; "
        s = s[:r["a"]] + new + s[r["b"]:]
    else:
        # règle vide : on retire aussi le sélecteur
        start = s.rfind("}", 0, r["a"] - 1)
        start2 = s.rfind("*/", 0, r["a"] - 1)
        cut = max(start, start2) + (1 if start > start2 else 2)
        s = s[:cut] + "\n" + s[r["b"] + 1:]
open(path, "w", encoding="utf-8").write(s)
print(f"{sum(1 for g in groups.values() if len(g) > 1)} sélecteurs définis plusieurs fois ; {removed} déclarations écrasées supprimées ; {sum(1 for r,k in edits.values() if not k)} règles devenues vides retirées")
