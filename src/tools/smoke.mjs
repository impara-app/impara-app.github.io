#!/usr/bin/env node
/* Test de fumée avant publication (GitHub Actions) : node tools/smoke.mjs <url>
   Ouvre le site comme un nouvel élève, s'inscrit, visite les pages principales
   en italien et en mandarin. Échoue s'il y a une erreur JavaScript ou une page vide. */
import { chromium } from "playwright";
const URL = process.argv[2] || "http://localhost:8080/index.html";
const PAGES = ["parcours", "entrainement", "tableau", "carnet", "reglages", "reglages-nouveautes", "recherche", "express"];
const b = await chromium.launch();
let fail = 0;
for (const lang of ["it", "zh"]) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } });
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.route(/supabase\.co/, (r) => r.abort());                 // jamais de vrai compte pendant le test
  await p.addInitScript((l) => localStorage.setItem("impara.lang", l), lang);
  await p.goto(URL); await p.waitForSelector("[data-skip]", { timeout: 15000 }); await p.click("[data-skip]");
  await p.waitForSelector('input[name="pseudo"]', { timeout: 5000 });
  await p.fill('input[name="pseudo"]', "Test"); await p.click('button[type="submit"]'); await p.waitForTimeout(1500);
  for (const r of PAGES) {
    await p.evaluate((h) => { location.hash = h; }, r); await p.waitForTimeout(1000);
    const len = await p.evaluate(() => document.querySelector("#app")?.innerText.trim().length || 0);
    if (len < 20) { errors.push(`page vide : #${r}`); }
  }
  console.log(`${lang} : ${errors.length ? "✗ " + errors.join(" | ") : "✓ " + PAGES.length + " pages sans erreur"}`);
  fail += errors.length;
  await ctx.close();
}
await b.close();
process.exit(fail ? 1 : 0);
