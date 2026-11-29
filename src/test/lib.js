// Outils communs de la suite de tests Impara (Playwright)
// - page dans un état déterministe : date figée, hasard « semé », faux Supabase, état de démo
// - collecte des erreurs JS
const { chromium, webkit, firefox } = require("playwright");
const fs = require("fs");
const path = require("path");

const ROOT = __dirname;
const URL = process.env.IMPARA_URL || "http://localhost:8765/index.html";
const STATES = JSON.parse(fs.readFileSync(path.join(ROOT, "states-adv.json"), "utf8"));
const MOCK = fs.readFileSync(path.join(ROOT, "mock.js"), "utf8");
const FIXED = new Date("2026-11-28T10:00:00");

const ROUTES = {
  common: ["parcours", "entrainement", "tableau", "serie", "carnet", "erreurs", "profil", "amis", "amis-fil", "messages", "chat-bob",
    "reglages", "reglages-preferences", "reglages-notifications", "reglages-nouveautes", "reglages-horsligne", "compte",
    "histoires", "dialogues", "fiches", "epreuve", "recherche", "personnaliser", "decouvrir", "seance"],
  it: ["lecon-a1-alfabeto", "quiz-a1-alfabeto", "histoire-it-amico", "conjugaison"],
  zh: ["lecon-a1-pinyin", "quiz-a1-pinyin", "histoire-zh-pengyou", "tons"],
};
const routesFor = (lang) => [...ROUTES.common, ...ROUTES[lang]];

async function browser(name = "chromium") { return ({ chromium, webkit, firefox })[name].launch(); }

/** Nouvelle page prête : langue, thème, taille, état (« adv » = élève avancé, « new » = nouvel utilisateur) */
async function newPage(b, { lang = "it", scheme = "light", width = 390, height = null, state = "adv", fixedTime = true, motion = "reduce", scale = 1 } = {}) {
  const ctx = await b.newContext({ viewport: { width, height: height || (width < 500 ? 844 : width < 1000 ? 1180 : 820) }, colorScheme: scheme, reducedMotion: motion, deviceScaleFactor: scale });
  const p = await ctx.newPage();
  p.errors = [];
  p.on("pageerror", (e) => p.errors.push("PAGEERR " + e.message));
  p.on("console", (m) => { if (m.type() === "error" && !/fonts|TUNNEL|net::|Failed to load resource/.test(m.text())) p.errors.push("CONSOLE " + m.text()); });
  await p.route(/fonts\.(googleapis|gstatic)\.com|jsdelivr/, (r) => r.abort());
  if (fixedTime) await p.clock.setFixedTime(FIXED);
  await p.addInitScript(() => {
    // hasard reproductible
    let s = 42; Math.random = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    Object.defineProperty(window, "speechSynthesis", { value: { cancel() {}, speak() {}, getVoices() { return []; } }, configurable: true });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; };
  });
  await p.addInitScript(MOCK);
  const st = state === "adv" ? STATES[lang + "_adv"] : null;
  await p.addInitScript(({ s, lang }) => {
    const ME = "00000000-0000-0000-0000-00000000000a";
    if (s) window.__db.profiles.push({ id: ME, username: "thomas", pseudo: "Thomas", avatar: "🦊", color: "#ffe3c7" });
    if (!localStorage.getItem("impara.lang")) localStorage.setItem("impara.lang", lang);
    if (s && !localStorage.getItem(s.key)) { const st = s.state; st.feedInit = true; localStorage.setItem(s.key, JSON.stringify(st)); }
  }, { s: st, lang });
  return p;
}

async function go(p, hash, wait = 1300) { await p.evaluate((h) => { location.hash = h; }, hash); await p.waitForTimeout(wait); }

/** Débordements horizontaux et textes suspects */
async function pageHealth(p) {
  return p.evaluate(() => {
    const out = { hOverflow: document.documentElement.scrollWidth > innerWidth + 1 ? document.documentElement.scrollWidth : 0 };
    const txt = document.body.innerText;
    out.weird = (txt.match(/\bundefined\b|\bNaN\b|\[object Object\]/g) || []).slice(0, 5);
    return out;
  });
}

module.exports = { URL, ROUTES, routesFor, browser, newPage, go, pageHealth, FIXED, STATES };
