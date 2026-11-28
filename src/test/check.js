// Contrôle santé + accessibilité de toutes les pages : node check.js <lang> <clair|sombre> [largeur] [--axe]
// Signale : erreurs JS, débordement horizontal, textes « undefined/NaN », violations axe graves/critiques.
const fs = require("fs");
const path = require("path");
const { browser, newPage, go, routesFor, pageHealth, URL } = require("./lib");
const AXE = fs.readFileSync(require.resolve("axe-core/axe.min.js"), "utf8");

(async () => {
  const args = process.argv.slice(2);
  const [lang, scheme, width = "390"] = args.filter((x) => !x.startsWith("--"));
  const withAxe = args.includes("--axe");
  const b = await browser();
  const p = await newPage(b, { lang, scheme, width: +width });
  await p.goto(URL + "#parcours"); await p.waitForTimeout(1800);
  const bad = [], axe = {};
  for (const r of routesFor(lang)) {
    await go(p, r, 1300);
    const h = await pageHealth(p);
    if (h.hOverflow || h.weird.length) bad.push(`${r} → ${JSON.stringify(h)}`);
    if (withAxe) {
      await p.evaluate(AXE);
      const v = await p.evaluate(async () => (await axe.run(document, { runOnly: ["wcag2a", "wcag2aa"] })).violations
        .filter((x) => x.impact === "serious" || x.impact === "critical").map((x) => [x.id, x.impact, x.nodes.length, x.nodes[0]?.target.join(" ")]));
      v.forEach(([id, imp, n, ex]) => { axe[id] ??= { imp, n: 0, pages: [], ex }; axe[id].n += n; axe[id].pages.push(r); });
    }
  }
  console.log(`== ${lang} ${scheme} ${width}px : ${bad.length} page(s) à revoir, ${p.errors.length} erreur(s) JS`);
  bad.forEach((x) => console.log("   ", x));
  [...new Set(p.errors)].slice(0, 8).forEach((e) => console.log("   JS:", e.slice(0, 200)));
  if (withAxe) {
    const ks = Object.keys(axe);
    console.log(`   axe : ${ks.length ? ks.map((k) => `${k} (${axe[k].n} nœuds, ${axe[k].pages.length} pages)`).join(" · ") : "0 violation grave"}`);
    ks.forEach((k) => console.log(`     ${k}: ex. ${axe[k].ex} — ${axe[k].pages.slice(0, 6).join(",")}`));
  }
  process.exitCode = bad.length || p.errors.length || (withAxe && Object.keys(axe).length) ? 1 : 0;
  await b.close();
})();
