/* =====================================================================
   coach.js — Le conseil du jour, tiré de vos vraies données
   Rassemble les chiffres (compétences, erreurs, mots à réviser, leçons)
   et applique les règles de coach-rules.js. Affiché en pastille sur
   l'accueil (feuille) et dans le panneau « Ma journée » sur grand écran.
   ===================================================================== */
import { state, commit } from "./storage.js";
import { dayKey, weekStart } from "./stats.js";
import { srsStats } from "./srs.js";
import { coachTips, pickTip } from "./coach-rules.js";
import { planInfo } from "./plan.js";

const weeksSince = (days) => weekStart(new Date(Date.now() - days * 864e5));

/** Résumé chiffré de l'activité (entrée des règles) */
export function snapshot() {
  const W = state.stats?.w || {}, from4 = weeksSince(21), from3 = weeksSince(14);
  const skills = {}, recent = {};
  for (const [wk, per] of Object.entries(W)) {
    if (wk < from4) continue;
    for (const [k, [o, t]] of Object.entries(per)) {
      const S = (skills[k] ||= [0, 0]); S[0] += o; S[1] += t;
      if (wk >= from3) recent[k] = (recent[k] || 0) + t;
    }
  }
  return {
    skills, recent,
    errors: Object.keys(state.errors || {}).length,
    due: srsStats(Object.values(state.vocab || {})).todo,
    lessons: Object.values(state.lessons || {}).filter((l) => l.passed).length,
    plan: (() => { const i = planInfo(); return i && { status: i.status, label: i.label, date: i.deadlineDate.toLocaleDateString("fr-FR", { day: "numeric", month: "long" }), needWeek: i.needWeek, paceWeek: i.paceWeek }; })(),
  };
}

let saving = false;
/** Le conseil du jour (ou null : pas assez de données, déjà suivi ou masqué) */
export function coachTip() {
  if (!state.profile) return null;
  const today = dayKey();
  const { tip, memo } = pickTip(coachTips(snapshot()), state.coach, today);
  // Mémorise le choix du jour (après l'affichage, une seule fois)
  if (memo && !saving) { saving = true; setTimeout(() => { commit((s) => { s.coach = memo; }); saving = false; }, 0); }
  return tip;
}

/** « Masquer pour aujourd'hui » */
export function hideCoach() { commit((s) => { s.coach = { ...(s.coach || {}), hidden: dayKey() }; }); }
