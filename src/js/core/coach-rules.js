/* =====================================================================
   coach-rules.js — Règles du coach (fonctions pures, sans état global)
   Entrée : un résumé chiffré de l'activité (voir coach.js › snapshot()).
   Sortie : les conseils possibles, du plus utile au moins utile. Aucun
   conseil tant que les données ne suffisent pas : le coach ne devine pas.
   Testé avec des profils simulés : test/suite/coach.mjs
   ===================================================================== */

/** [clé, nom, « votre … », « … » après « travaillé », lien de l'exercice] */
export const COACH_SKILLS = {
  ecoute: ["Écoute", "votre écoute", "l'écoute", "#ecoute"],
  lecture: ["Lecture", "votre lecture", "la lecture", "#histoires"],
  ecriture: ["Écriture", "votre écriture", "l'écriture", "#dictee"],
  oral: ["Oral", "votre oral", "l'oral", "#prononciation"],
  vocab: ["Vocabulaire", "votre vocabulaire", "le vocabulaire", "#reviser"],
  gram: ["Grammaire", "votre grammaire", "la grammaire", "#revision"],
};

// Seuils : assez de réponses pour que le pourcentage veuille dire quelque chose
export const MIN_TOTAL = 40;     // réponses sur 4 semaines avant tout conseil de compétence
export const MIN_SKILL = 15;     // réponses dans la compétence pour la juger
export const WEAK_BELOW = 0.7;   // en dessous de 70 %…
export const WEAK_GAP = 0.12;    // …et 12 points sous la moyenne
export const MIN_ERRORS = 10;
export const MIN_DUE = 25;
export const NEGLECT_LESSONS = 5;
export const NEGLECT_TOTAL = 60;

const pct = (x) => Math.round(x * 100);
const NB = "\u00a0"; // espace insécable avant « % »

/**
 * @param {object} d
 * @param {Record<string,[number,number]>} d.skills  [bonnes, total] par compétence, 4 dernières semaines
 * @param {Record<string,number>} d.recent           total par compétence, 3 dernières semaines
 * @param {number} d.errors   questions dans le carnet d'erreurs
 * @param {number} d.due      mots à réviser aujourd'hui
 * @param {number} d.lessons  leçons réussies
 * @param {{status:string,label:string,date:string,needWeek:number,paceWeek:number}|null} [d.plan]  objectif de niveau
 * @returns {{id:string, icon:string, short:string, text:string, href:string, cta:string}[]}
 */
export function coachTips(d) {
  const out = [];
  const S = d.skills || {};
  const total = Object.values(S).reduce((n, [, t]) => n + t, 0);
  const ok = Object.values(S).reduce((n, [o]) => n + o, 0);
  const avg = total ? ok / total : 0;

  // 1. Une compétence nettement en retrait
  if (total >= MIN_TOTAL) {
    const weak = Object.entries(S)
      .filter(([k, [, t]]) => COACH_SKILLS[k] && t >= MIN_SKILL)
      .map(([k, [o, t]]) => [k, o / t])
      .filter(([, r]) => r < WEAK_BELOW && r <= avg - WEAK_GAP)
      .sort((a, b) => a[1] - b[1])[0];
    if (weak) {
      const [k, r] = weak, [name, your, , href] = COACH_SKILLS[k];
      out.push({ id: "weak:" + k, icon: "target", short: `${name} : ${pct(r)}${NB}%`, href, cta: `S'entraîner : ${name.toLowerCase()}`,
        text: `Ces 4 dernières semaines, ${your} est à ${pct(r)}${NB}% de bonnes réponses, contre ${pct(avg)}${NB}% en moyenne. Une séance ciblée aujourd'hui la fera remonter.` });
    }
  }
  // 1 bis. En retard sur son objectif de niveau (plan)
  if (d.plan && d.plan.status === "behind") {
    const { label, date, needWeek, paceWeek } = d.plan;
    const r = (x) => String(Math.max(0.5, Math.round(x * 2) / 2)).replace(".", ",");
    out.push({ id: "plan", icon: "flag", short: `Objectif ${label}`, href: "#parcours", cta: "Faire une leçon",
      text: `Pour atteindre le ${label} avant le ${date}, il faut environ ${r(needWeek)} étapes par semaine ; vous en faites ${r(paceWeek)} en ce moment. Une leçon aujourd'hui vous remet dans le rythme.` });
  }
  // 2. Le carnet d'erreurs déborde
  if ((d.errors || 0) >= MIN_ERRORS) {
    out.push({ id: "errors", icon: "repeat", short: `${d.errors} erreurs à revoir`, href: "#erreurs", cta: "Revoir mes erreurs",
      text: `${d.errors} questions ratées vous attendent. Les refaire tant qu'elles sont fraîches est le moyen le plus rapide de ne plus les rater.` });
  }
  // 3. Beaucoup de mots à réviser
  if ((d.due || 0) >= MIN_DUE) {
    out.push({ id: "due", icon: "layers", short: `${d.due} mots en attente`, href: "#reviser", cta: "Réviser mes mots",
      text: `${d.due} mots sont à réviser. Cinq minutes de flashcards aujourd'hui suffisent à les garder en mémoire ; demain, il y en aura plus.` });
  }
  // 4. Une compétence délaissée (les quatre qui ont leur propre exercice)
  if ((d.lessons || 0) >= NEGLECT_LESSONS && total >= NEGLECT_TOTAL) {
    const k = ["oral", "ecoute", "ecriture", "lecture"].find((x) => !(d.recent?.[x] > 0));
    if (k) {
      const [name, , the, href] = COACH_SKILLS[k];
      out.push({ id: "neglect:" + k, icon: "compass", short: `${name} à reprendre`, href, cta: `S'entraîner : ${name.toLowerCase()}`,
        text: `Vous n'avez pas travaillé ${the} depuis 3 semaines. Quelques minutes suffisent pour ne pas perdre le fil.` });
    }
  }
  return out;
}

/**
 * Un conseil par jour : celui choisi plus tôt dans la journée s'il est toujours
 * valable, sinon rien (il a été suivi) ; sinon le plus utile, en évitant de
 * répéter celui de la veille.
 * @param {ReturnType<typeof coachTips>} tips
 * @param {{day?:string, id?:string, hidden?:string}|undefined} memo  mémoire du jour
 * @param {string} today
 * @returns {{tip: object|null, memo: object|null}}  memo : à enregistrer si non nul
 */
export function pickTip(tips, memo, today) {
  if (memo?.hidden === today) return { tip: null, memo: null };
  if (memo?.day === today) {
    const same = tips.find((t) => t.id === memo.id);
    return { tip: same || null, memo: null };
  }
  // Pas deux jours de suite le même conseil quand il y en a un autre
  const tip = (memo?.id && tips[0]?.id === memo.id && tips[1]) || tips[0] || null;
  return { tip, memo: tip ? { day: today, id: tip.id } : null };
}
