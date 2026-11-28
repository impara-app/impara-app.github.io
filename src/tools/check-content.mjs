#!/usr/bin/env node
/* =====================================================================
   check-content.mjs — Vérification automatique du contenu (F7)
   node tools/check-content.mjs [--strict]
   Lancé à chaque construction (build.mjs) et dans la mise en ligne.
   - ERREURS (bloquent la construction) : identifiants en double ou mal
     formés, bonne réponse hors des choix, choix en double, question vide,
     texte à trous sans « ___ », association incomplète, histoire ou
     dialogue rattaché à une leçon qui n'existe pas…
   - AVERTISSEMENTS (affichés seulement ; bloquants avec --strict) :
     questions trop faciles — la bonne réponse écrite dans l'énoncé, ou
     beaucoup plus longue que les autres choix — et questions en double.
   ===================================================================== */
import { pathToFileURL } from "node:url";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const DATA = process.env.IMPARA_DATA || join(dirname(fileURLToPath(import.meta.url)), "..", "js", "data");
const load = async (f) => import(pathToFileURL(join(DATA, f + ".js")).href);
const norm = (s) => String(s ?? "").toLowerCase().replace(/<[^>]+>/g, "").replace(/[«»"“”.,!?;:¿¡…。，！？]/g, "").replace(/\s+/g, " ").trim();
const ID = /^[a-z0-9][a-z0-9-]*$/;

export async function checkContent() {
  const errors = [], warnings = [];
  const err = (where, msg) => errors.push(`${where} : ${msg}`);
  const warn = (where, msg) => warnings.push(`${where} : ${msg}`);

  function checkQuestion(q, where) {
    if (!q || typeof q !== "object") return err(where, "question vide");
    if (!String(q.q || "").trim()) err(where, "énoncé vide");
    switch (q.type) {
      case "mcq": {
        const o = q.options || [];
        if (o.length < 2) err(where, `QCM avec ${o.length} choix`);
        if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= o.length) err(where, `bonne réponse n°${q.answer} hors des ${o.length} choix`);
        if (o.some((x) => !String(x).trim())) err(where, "choix vide");
        const n = o.map(norm);
        // (comparaison exacte : « francese » / « Francese » peut être voulu — la majuscule est testée)
        const exact = o.map((x) => String(x).trim().replace(/\s+/g, " "));
        if (new Set(exact).size !== exact.length) err(where, `choix en double : ${o.join(" | ")}`);
        const good = n[q.answer] || "", others = n.filter((_, i) => i !== q.answer);
        const inQ = (x) => x.length >= 3 && new RegExp(`(^|[\\s'’])${x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[\\s'’])`).test(norm(q.q));
        if (inQ(good) && !others.some(inQ)) warn(where, `réponse écrite dans l'énoncé (« ${o[q.answer]} »)`);
        const longest = Math.max(0, ...others.map((x) => x.length));
        if (others.length >= 2 && good.length > 12 && good.length > longest * 1.8) warn(where, `réponse bien plus longue que les autres choix (« ${o[q.answer]} »)`);
        break;
      }
      case "fill":
        if (!String(q.q).includes("___")) err(where, "texte à trous sans « ___ »");
        if (!Array.isArray(q.answer) || !q.answer.length || q.answer.some((a) => !String(a).trim())) err(where, "aucune réponse acceptée");
        break;
      case "translate":
        if (!Array.isArray(q.answer) || !q.answer.length || q.answer.some((a) => !String(a).trim())) err(where, "aucune traduction acceptée");
        break;
      case "match": {
        const p = q.pairs || [];
        if (p.length < 2) err(where, `association de ${p.length} paire(s)`);
        if (p.some((x) => !Array.isArray(x) || x.length !== 2 || !String(x[0]).trim() || !String(x[1]).trim())) err(where, "paire incomplète");
        const L = p.map((x) => norm(x[0])), R = p.map((x) => norm(x[1]));
        if (new Set(L).size !== L.length) err(where, "deux fois le même mot à gauche");
        if (new Set(R).size !== R.length) err(where, "deux fois la même traduction à droite : impossible de les distinguer");
        break;
      }
      default: err(where, `type de question inconnu « ${q.type} »`);
    }
  }

  for (const lang of ["it", "zh"]) {
    const m = await load(lang);
    const ids = new Set();
    m.LEVELS.forEach((lvl) => {
      if (!lvl.lessons?.length) err(`${lang} ${lvl.id}`, "palier sans leçon");
      if (!lvl.exam?.length) err(`${lang} ${lvl.id}`, "palier sans examen");
      (lvl.exam || []).forEach((q, i) => checkQuestion(q, `${lang} exam-${lvl.id}:${i}`));
      const seenExam = new Set();
      (lvl.exam || []).forEach((q, i) => { const k = q.type + norm(q.q) + norm(JSON.stringify(q.options || q.pairs || q.answer)); if (seenExam.has(k)) warn(`${lang} exam-${lvl.id}:${i}`, "question en double dans l'examen"); seenExam.add(k); });
    });
    for (const l of m.ALL_LESSONS) {
      const w = `${lang} ${l.id}`;
      if (!ID.test(l.id || "")) err(w, `identifiant mal formé « ${l.id} »`);
      if (ids.has(l.id)) err(w, "identifiant de leçon en double");
      ids.add(l.id);
      if (!m.MODULES[l.module]) err(w, `module inconnu « ${l.module} »`);
      if (!String(l.title || "").trim()) err(w, "titre vide");
      if (!l.quiz?.length) err(w, "leçon sans quiz");
      (l.vocab || []).forEach((v, i) => { if (!Array.isArray(v) || (v.length !== 2 && v.length !== 3) || v.some((x, k) => k !== 1 && !String(x).trim()) || !String(v[v.length - 1]).trim()) err(`${w} vocab ${i}`, `entrée de vocabulaire mal formée ${JSON.stringify(v)}`); });
      const seen = new Set();
      (l.quiz || []).forEach((q, i) => {
        checkQuestion(q, `${w}:${i}`);
        const k = q.type + norm(q.q) + norm(JSON.stringify(q.options || q.pairs || q.answer));
        if (seen.has(k)) warn(`${w}:${i}`, "question en double dans la leçon");
        seen.add(k);
      });
    }
    // Histoires et dialogues : identifiants uniques, rattachés à une vraie leçon
    for (const f of [`stories-${lang}`, `dialogues-${lang}`]) {
      const list = (await load(f)).default, sid = new Set();
      list.forEach((s, i) => {
        const w = `${f} ${s.id ?? i}`;
        if (!s.id || sid.has(s.id)) err(w, "identifiant manquant ou en double"); sid.add(s.id);
        if (s.after && !ids.has(s.after)) err(w, `rattaché à la leçon « ${s.after} » qui n'existe pas`);
        if (!(s.lines || s.turns)?.length) err(w, "aucune réplique");
      });
    }
  }
  return { errors, warnings };
}

// Lancement direct
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { errors, warnings } = await checkContent();
  const strict = process.argv.includes("--strict");
  warnings.forEach((w) => console.log("  ⚠", w));
  errors.forEach((e) => console.log("  ✗", e));
  console.log(`Contenu : ${errors.length} erreur(s), ${warnings.length} avertissement(s)`);
  process.exit(errors.length || (strict && warnings.length) ? 1 : 0);
}
