/* =====================================================================
   plan-rules.js — Plan vers un objectif (E2) : calculs purs, testables
   « Je veux le B1 avant le 1er juin » : étapes restantes, rythme
   nécessaire, rythme actuel, avance ou retard, objectif du jour conseillé.
   Testé avec des cas simulés : test/plan.mjs
   ===================================================================== */
const DAY = 864e5;
export const XP_PER_STEP = 100;   // ≈ XP d'une leçon (questions + bonus de réussite)
export const MIN_GOAL = 20, MAX_GOAL = 200;

/**
 * @param {object} p
 * @param {number} p.remaining   étapes restantes (leçons, tests de mi-palier, examens) jusqu'au niveau visé inclus
 * @param {number} p.deadline    date limite (ms)
 * @param {number} p.now         maintenant (ms)
 * @param {number} p.recent14    étapes réussies ces 14 derniers jours
 * @param {number} [p.xpPerStep] XP moyens gagnés par étape
 */
export function computePlan({ remaining, deadline, now, recent14 = 0, xpPerStep = XP_PER_STEP }) {
  const daysLeft = Math.max(0, Math.ceil((deadline - now) / DAY));
  const paceDay = recent14 / 14;
  const out = { remaining, daysLeft, paceWeek: paceDay * 7, needWeek: 0, status: "ontrack", projected: null, marginDays: 0, suggestedGoal: MIN_GOAL };
  if (remaining <= 0) return { ...out, status: "done" };
  if (daysLeft <= 0) return { ...out, status: "late", needWeek: remaining };
  const needDay = remaining / daysLeft;
  out.needWeek = needDay * 7;
  // Objectif du jour conseillé : de quoi tenir le rythme, plus un peu de marge pour les révisions
  out.suggestedGoal = Math.max(MIN_GOAL, Math.min(MAX_GOAL, Math.round((needDay * xpPerStep * 1.15) / 10) * 10));
  if (paceDay > 0) {
    out.projected = now + Math.ceil(remaining / paceDay) * DAY;
    out.marginDays = Math.round((deadline - out.projected) / DAY);
  }
  // Avance / dans les temps / retard, d'après le rythme des 14 derniers jours
  if (!paceDay) out.status = "start";
  else if (paceDay >= needDay * 1.15) out.status = "ahead";
  else if (paceDay >= needDay * 0.9) out.status = "ontrack";
  else out.status = "behind";
  return out;
}

/** « 3,5 » leçons par semaine (arrondi à la demie, au moins 0,5) */
export const perWeekLabel = (x) => {
  const r = Math.max(0.5, Math.round(x * 2) / 2);
  return String(r).replace(".", ",");
};
