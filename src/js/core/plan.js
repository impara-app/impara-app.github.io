/* =====================================================================
   plan.js — Plan vers un objectif (E2) : lit la progression et applique
   les calculs de plan-rules.js. Le plan est gardé dans state.plan :
   { levelId, deadline: "AAAA-MM-JJ", created }
   ===================================================================== */
import { state } from "./storage.js";
import * as P from "./progress.js";
import { LEVELS, lvlLabel } from "../data/curriculum.js";
import { computePlan, XP_PER_STEP } from "./plan-rules.js";

/** Étapes restantes jusqu'au niveau visé inclus (leçons, test de mi-palier, examen) */
export function remainingSteps(levelIdx) {
  let n = 0;
  for (let i = 0; i <= levelIdx; i++) {
    const l = LEVELS[i];
    if (P.isExamPassed(l.id)) continue;
    n += l.lessons.filter((x) => !P.isLessonDone(x.id)).length + (P.isCheckpointPassed(l) ? 0 : 1) + 1;
  }
  return n;
}

/** Étapes réussies sur les 14 derniers jours (leçons, hors test de niveau) */
export function recentSteps(now = Date.now()) {
  const since = now - 14 * 864e5;
  const lessons = Object.values(state.lessons || {}).filter((l) => l.passed && !l.placed && Date.parse(l.date) > since).length;
  const exams = Object.values(state.exams || {}).filter((e) => e.passed && Date.parse(e.date) > since).length;
  return lessons + exams;
}

/** XP moyens par étape, d'après l'historique (borné pour rester réaliste) */
function xpPerStep() {
  const done = Object.values(state.lessons || {}).filter((l) => l.passed && !l.placed).length;
  return done >= 5 ? Math.max(50, Math.min(160, Math.round((state.xp || 0) / done))) : XP_PER_STEP;
}

const deadlineMs = (d) => new Date(d + "T23:59:00").getTime();

/** Tous les chiffres du plan en cours (ou d'un plan envisagé) */
export function planInfo(plan = state.plan, now = Date.now()) {
  if (!plan) return null;
  const idx = LEVELS.findIndex((l) => l.id === plan.levelId);
  if (idx < 0) return null;
  const level = LEVELS[idx];
  const r = computePlan({ remaining: remainingSteps(idx), deadline: deadlineMs(plan.deadline), now, recent14: recentSteps(now), xpPerStep: xpPerStep() });
  return { ...r, plan, level, label: lvlLabel(level), deadlineDate: new Date(deadlineMs(plan.deadline)) };
}

/** Niveaux qu'on peut viser : du palier en cours au dernier */
export function targetLevels() {
  const cur = LEVELS.indexOf(P.currentLevel());
  return LEVELS.slice(Math.max(0, cur)).filter((l) => !P.isExamPassed(l.id));
}
