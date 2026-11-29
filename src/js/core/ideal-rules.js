/* =====================================================================
   ideal-rules.js — Moment idéal et rappel à la bonne heure (E4)
   Le moment idéal = la tranche de la journée où l'on réussit le mieux
   (au moins 15 réponses dans la tranche, 30 en tout). Le rappel de série
   s'y cale tout seul, sauf si l'on a choisi une heure à la main.
   (calculs purs, testés : test/ideal.mjs ; ideal.js les branche sur l'état)
   ===================================================================== */

export const SLOTS = [["🌅 Matin", 5, 12, "le matin"], ["☀️ Midi", 12, 14, "à midi"], ["🌤️ Après-midi", 14, 18, "l'après-midi"], ["🌆 Soir", 18, 22, "le soir"], ["🌙 Nuit", 22, 29, "la nuit"]];
export const AUTO_MIN = 8, AUTO_MAX = 22;   // jamais de rappel automatique en pleine nuit

/** Tranches de la journée (réussite, nombre de réponses, heure la plus fréquente) et la meilleure */
export function moment(H = {}) {
  const slots = SLOTS.map(([lab, a, b, when]) => {
    let ok = 0, t = 0; const byH = [];
    for (let h = a; h < b; h++) { const v = H[h % 24] || [0, 0]; ok += v[0]; t += v[1]; byH.push([h % 24, v[1]]); }
    return { lab, when, ok, t, acc: t ? ok / t : 0, hour: byH.sort((x, y) => y[1] - x[1])[0][0] };
  });
  const total = slots.reduce((n, s) => n + s.t, 0);
  const best = total < 30 ? null : slots.filter((s) => s.t >= 15).sort((a, b) => b.acc - a.acc)[0] || null;
  return { slots, total, best };
}

/** Rappel automatique ? (oui par défaut ; une heure choisie à la main avant cette option est respectée) */
export const remindAuto = (s = {}) => (s.remindAuto ?? s.remindHour == null);

/** Heure du moment idéal, ramenée entre 8 h et 22 h (null si pas encore assez de données) */
export function idealHour(H) {
  const b = moment(H).best;
  return b ? Math.min(AUTO_MAX, Math.max(AUTO_MIN, b.hour)) : null;
}

/** Heure réelle du rappel de série */
export function remindHour(s = {}, H = {}) {
  if (!remindAuto(s)) return s.remindHour || 20;
  return idealHour(H) ?? (s.remindHour || 20);
}
