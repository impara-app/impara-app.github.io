/* =====================================================================
   css-split.mjs — Découpe de la feuille de style par écran (F3)
   Une règle part dans le fichier d'un groupe d'écrans seulement si CHACUN
   de ses sélecteurs contient une classe qui n'apparaît QUE dans les
   modules de ce groupe (et nulle part ailleurs : autres modules, index.html).
   Une telle règle ne peut donc toucher qu'un élément dessiné par ces
   modules, qui attendent leur fichier avant de s'afficher
   (await needCss("<groupe>") en tête de module, vérifié ici).
   Les @media / @supports qui entourent une règle sont recopiés autour d'elle.
   ===================================================================== */
import postcss from "postcss";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";

/** Groupe → modules qui dessinent ses écrans */
// (l'accueil des nouveaux reste dans la feuille principale : c'est leur tout premier écran)
export const CSS_GROUPS = {
  amis: ["js/views/amis.js"],
  suivi: ["js/views/suivi.js", "js/views/dashboard.js"],
  mots: ["js/views/carnet.js", "js/views/word-sheet.js"],
  reglages: ["js/views/reglages.js"],
  profil: ["js/views/profil.js"],
  histoires: ["js/views/histoires.js", "js/views/dialogues.js"],
  serie: ["js/views/serie.js"],
  oral: ["js/views/prononciation.js"],
  dictee: ["js/views/dictee.js"],
  epreuve: ["js/views/epreuve.js"],
  decouvrir: ["js/views/decouvrir.js"],
  compte: ["js/views/compte.js"],
};

function jsFiles(dir, base = dir, out = []) {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) jsFiles(p, base, out); else if (f.endsWith(".js")) out.push(relative(base, p).split("\\").join("/"));
  }
  return out;
}

export function splitCss(SRC, cssText) {
  if (process.env.IMPARA_NO_SPLIT) return { main: cssText, parts: {}, moved: 0 };   // (comparaison avant/après)
  const files = jsFiles(join(SRC, "js"), SRC).map((f) => [f, readFileSync(join(SRC, f), "utf8")]);
  const html = readFileSync(join(SRC, "index.html"), "utf8");
  // Chaque module d'un groupe doit attendre ses styles
  for (const [g, own] of Object.entries(CSS_GROUPS)) for (const f of own) {
    const t = files.find(([n]) => n === f)?.[1];
    if (!t) throw new Error(`css-split : module introuvable ${f}`);
    if (!t.includes(`await needCss("${g}")`)) throw new Error(`css-split : ${f} doit commencer par await needCss("${g}")`);
  }
  const has = (txt, c) => new RegExp(`(?<![\\w-])${c.replace(/-/g, "\\-")}(?![\\w-])`).test(txt);
  const cache = new Map();
  const ownerOf = (c) => {
    if (cache.has(c)) return cache.get(c);
    let g = null;
    if (!has(html, c)) {
      const where = files.filter(([, t]) => has(t, c)).map(([f]) => f);
      if (where.length) for (const [name, own] of Object.entries(CSS_GROUPS)) if (where.every((f) => own.includes(f))) g = name;
    }
    cache.set(c, g); return g;
  };

  const root = postcss.parse(cssText);
  // 1. Inventaire des règles, dans l'ordre de la feuille
  const rules = [];
  root.walkRules((r) => {
    for (let p = r.parent; p && p.type !== "root"; p = p.parent) if (p.type === "atrule" && /keyframes/i.test(p.name)) return;
    const props = new Set(); r.each((d) => { if (d.type === "decl") props.add(d.prop); });
    rules.push({ r, props, sels: r.selectors.map((sel) => ({
      sel, spec: specificity(sel), subject: subjectClasses(sel), complex: /:(is|where|not|has)\(/.test(sel),
      group: [...sel.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => ownerOf(m[1])).find(Boolean) || null,
    })) });
  });
  // 2. Ordre des règles (la cascade) : un sélecteur déplacé passe APRÈS toute la feuille
  //    principale. On ne le déplace pas si une règle restée dans la feuille principale,
  //    placée après lui, de même spécificité, qui touche une même propriété, peut viser
  //    le même élément (sinon l'ordre s'inverserait et l'affichage changerait).
  // Classes qui se trouvent ensemble sur un même élément (attributs class="…" des modules)
  const together = new Map();
  for (const [, t] of files) for (const m of t.matchAll(/class(?:Name)?\s*=\s*["'`]([^"'`]*)["'`]/g)) {
    const cls = m[1].replace(/\$\{[^}]*\}/g, " ").split(/\s+/).filter((c) => /^[a-zA-Z_][\w-]*$/.test(c));
    for (const c of cls) { if (!together.has(c)) together.set(c, new Set()); cls.forEach((x) => together.get(c).add(x)); }
  }
  // b (restée dans la feuille principale) peut-elle viser l'élément visé par a ?
  const mayHit = (sa, sb) => {
    if (sb.complex || sa.complex) return true;
    if (!sb.subject.length) return false;                       // sans classe : spécificité forcément plus faible
    const pool = new Set(sa.subject); sa.subject.forEach((c) => together.get(c)?.forEach((x) => pool.add(x)));
    return sb.subject.every((c) => pool.has(c));
  };
  let changed = true;
  while (changed) {
    changed = false;
    rules.forEach((a, i) => a.sels.forEach((sa) => {
      if (!sa.group) return;
      for (let j = i + 1; j < rules.length && sa.group; j++) {
        const b = rules[j];
        if (![...a.props].some((p) => b.props.has(p))) continue;
        for (const sb of b.sels) if (!sb.group && sb.spec === sa.spec && mayHit(sa, sb)) { sa.group = null; changed = true; break; }
      }
    }));
  }
  const parts = {};
  let moved = 0;
  for (const { r, sels } of rules) {
    const byGroup = {};
    sels.forEach((x) => { if (x.group) (byGroup[x.group] ||= []).push(x.sel); });
    if (!Object.keys(byGroup).length) continue;
    for (const [g, list] of Object.entries(byGroup)) {
      let node = r.clone({ selectors: list });
      for (let p = r.parent; p && p.type === "atrule"; p = p.parent) { const a = p.clone({ nodes: [] }); a.append(node); node = a; }
      (parts[g] ||= postcss.root()).append(node);
      moved++;
    }
    const keep = sels.filter((x) => !x.group).map((x) => x.sel);
    if (keep.length) r.selectors = keep; else r.remove();
  }
  // Enveloppes @media devenues vides
  let again = true;
  while (again) { again = false; root.walkAtRules((a) => { if (a.nodes && !a.nodes.length) { a.remove(); again = true; } }); }
  return { main: root.toString(), parts: Object.fromEntries(Object.entries(parts).map(([g, r]) => [g, r.toString()])), moved };
}

/* Spécificité [id, classes, éléments] ramenée à un nombre comparable */
function specificity(sel) {
  const t = sel.replace(/::?[a-z-]+\([^)]*\)/gi, (m) => (/^:(not|is|has)/i.test(m) ? " .x " : /^:where/i.test(m) ? " " : " .x ")).replace(/::[a-z-]+/gi, " e ");
  const ids = (t.match(/#[\w-]+/g) || []).length;
  const cls = (t.match(/\.[\w-]+|\[[^\]]*\]|:[a-z-]+/gi) || []).length;
  const els = (t.replace(/[#.][\w-]+|\[[^\]]*\]|:[a-z-]+/gi, " ").match(/(^|[\s>+~])[a-z][\w-]*/gi) || []).length;
  return ids * 10000 + cls * 100 + els;
}
/* Classes du dernier élément du sélecteur (celui qui reçoit les déclarations) */
function subjectClasses(sel) {
  const last = sel.replace(/::?[a-z-]+(\([^)]*\))?$/i, "").split(/[\s>+~]+/).filter(Boolean).pop() || "";
  return [...last.matchAll(/\.([a-zA-Z_][\w-]*)/g)].map((m) => m[1]);
}
