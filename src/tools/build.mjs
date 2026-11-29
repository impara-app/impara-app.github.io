#!/usr/bin/env node
/* =====================================================================
   build.mjs — Construction du site (local et GitHub Actions)
   node tools/build.mjs --out <dossier>
   - contenu vérifié d'abord (tools/check-content.mjs)
   - JS découpé en morceaux chargés à la demande (noms uniques par version)
   - CSS minifiée dans un fichier à nom unique (gardé en cache longtemps)
   - index.html : préchargement des morceaux communs (+ ceux de la langue
     choisie, ajoutés au lancement)
   - fichiers statiques copiés (service worker, manifeste, icônes, polices…)
   Le dossier audio/ n'est jamais touché (il est copié à part).
   ===================================================================== */
import * as esbuild from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync, readdirSync, rmSync, mkdirSync, cpSync, existsSync, statSync } from "node:fs";
import { join, basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { checkContent } from "./check-content.mjs";
import { splitCss } from "./css-split.mjs";

const SRC = join(dirname(fileURLToPath(import.meta.url)), "..");
const arg = (k, d) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : d; };
const OUT = arg("--out", join(SRC, "..", "dist"));
const STATIC = ["sw.js", "manifest.json", "favicon.png", "apple-touch-icon.png", "icon-192.png", "icon-512.png", "icon-maskable-512.png", "og-image.jpg", "fonts", "screenshots"];

// Contenu vérifié avant toute construction : une erreur arrête tout (F7)
{
  const { errors, warnings } = await checkContent();
  warnings.forEach((w) => console.warn("  ⚠", w));
  if (errors.length) { errors.forEach((e) => console.error("  ✗", e)); console.error(`Contenu : ${errors.length} erreur(s), construction arrêtée`); process.exit(1); }
}

mkdirSync(OUT, { recursive: true });
// Anciennes versions : on ne garde que ce qui sera produit maintenant
for (const f of readdirSync(OUT)) if (/^(app-|c-|s-)[A-Za-z0-9-]+\.(js|css)$/.test(f) || f === "meta.json") rmSync(join(OUT, f));

const res = await esbuild.build({
  absWorkingDir: SRC, entryPoints: ["js/app.js"], bundle: true, splitting: true, format: "esm",
  external: ["https://*"], minify: true, outdir: OUT,
  entryNames: "app-[hash]", chunkNames: "c-[hash]", assetNames: "a-[hash]",
  metafile: true, logLevel: "warning",
});
// CSS : feuille principale + petits fichiers par groupe d'écrans, chargés à la demande (F3)
const minCss = async (t) => (await esbuild.transform(t, { loader: "css", minify: true, logLevel: "warning" })).code;
const cssSplit = splitCss(SRC, readFileSync(join(SRC, "css/style.css"), "utf8"));
const css = await minCss(cssSplit.main);
const cssMap = {};
for (const [g, t] of Object.entries(cssSplit.parts)) {
  const code = await minCss(t);
  const file = `s-${g}-${createHash("sha1").update(code).digest("hex").slice(0, 8).toUpperCase()}.css`;
  writeFileSync(join(OUT, file), code); cssMap[g] = file;
}

const outs = res.metafile.outputs;
const name = (p) => basename(p);
const entry = Object.keys(outs).find((k) => outs[k].entryPoint === "js/app.js");
function staticDeps(k, seen = new Set()) {
  for (const imp of outs[k].imports || []) if (imp.kind === "import-statement" && !seen.has(imp.path)) { seen.add(imp.path); staticDeps(imp.path, seen); }
  return seen;
}
const byEntry = Object.fromEntries(Object.entries(outs).filter(([, v]) => v.entryPoint).map(([k, v]) => [v.entryPoint, k]));
const bundle = (eps) => { const s = new Set(); for (const e of eps) { const k = byEntry[e]; if (k) { s.add(k); staticDeps(k).forEach((x) => s.add(x)); } } return s; };
const base = staticDeps(entry);
const minus = (a, ...bs) => new Set([...a].filter((x) => !bs.some((b) => b.has(x))));
const lang = {
  it: minus(bundle(["js/data/it.js", "js/data/stories-it.js"]), base, new Set([entry])),
  zh: minus(bundle(["js/data/zh.js", "js/data/stories-zh.js", "js/data/zh-pinyin.js"]), base, new Set([entry])),
};

const cssName = "s-" + createHash("sha1").update(css).digest("hex").slice(0, 8).toUpperCase() + ".css";
writeFileSync(join(OUT, cssName), css);

const pre = [...base].sort().map((p) => `<link rel="modulepreload" href="${name(p)}">`).join("");
const langJs = JSON.stringify(Object.fromEntries(Object.entries(lang).map(([l, v]) => [l, [...v].map(name).sort()])));
let html = readFileSync(join(SRC, "index.html"), "utf8");
const swap = (a, b) => { if (!html.includes(a)) throw new Error("index.html : repère introuvable : " + a); html = html.replace(a, b); };
swap('<link rel="stylesheet" href="css/style.css">', `<link rel="stylesheet" href="${cssName}">`);
swap('<script type="module" src="js/app.js"></script>', `<script>window.__CSS=${JSON.stringify(cssMap)};</script>\n<script type="module" src="js/app.js"></script>`);
swap('<script type="module" src="js/app.js"></script>',
  `<script>(function(){var m=${langJs},l=document.documentElement.getAttribute("data-lang")||"it";(m[l]||[]).forEach(function(f){var k=document.createElement("link");k.rel="modulepreload";k.href=f;document.head.appendChild(k);});})();</script>\n`
  + pre + `\n<script type="module" src="${name(entry)}"></script>`);
// Politique de sécurité du contenu (G4) : seuls nos propres fichiers, Supabase,
// le CDN des modules chinois et les polices Google sont autorisés. Les petits
// scripts intégrés à la page sont autorisés par leur empreinte (et eux seuls).
const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => `'sha256-${createHash("sha256").update(m[1]).digest("base64")}'`);
const CSP = [
  "default-src 'self'",
  `script-src 'self' ${inline.join(" ")} https://cdn.jsdelivr.net`,
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://*.supabase.co wss://*.supabase.co https://cdn.jsdelivr.net",
  "worker-src 'self'", "manifest-src 'self'", "object-src 'none'", "base-uri 'self'", "form-action 'self'",
].join("; ");
swap('<meta charset="utf-8">', `<meta charset="utf-8">\n  <meta http-equiv="Content-Security-Policy" content="${CSP}">`);
writeFileSync(join(OUT, "index.html"), html);

for (const f of STATIC) if (existsSync(join(SRC, f))) cpSync(join(SRC, f), join(OUT, f), { recursive: true });

// Vérification : chaque fichier référencé existe bien
const missing = [];
for (const k of Object.keys(outs)) if (k.endsWith(".js")) for (const imp of outs[k].imports || []) if (!imp.external && !existsSync(join(SRC, imp.path)) && !existsSync(imp.path)) missing.push(imp.path);
if (!existsSync(join(OUT, cssName))) missing.push(cssName);
for (const f of Object.values(cssMap)) if (!existsSync(join(OUT, f))) missing.push(f);
if (missing.length) { console.error("Fichiers manquants :", missing); process.exit(1); }

const tot = (ks) => [...ks].reduce((n, k) => n + outs[k].bytes, 0);
const jsKeys = Object.keys(outs).filter((k) => k.endsWith(".js"));
console.log(`index.html ${statSync(join(OUT, "index.html")).size} | entrée+commun ${tot(new Set([...base, entry]))} | it ${tot(lang.it)} | zh ${tot(lang.zh)} | total js ${tot(jsKeys)} | fichiers ${jsKeys.length} | css ${css.length} + ${Object.keys(cssMap).length} fichiers à la demande (${Object.values(cssMap).reduce((n, f) => n + statSync(join(OUT, f)).size, 0)}, ${cssSplit.moved} règles)`);
