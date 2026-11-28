// E1 : règles du coach testées sur des profils simulés — node coach.mjs
import { coachTips, pickTip } from "../js/core/coach-rules.js";
let fail = 0;
const t = (name, cond) => { console.log(cond ? "✓" : "✗", name); if (!cond) fail++; };
const sk = (o) => Object.fromEntries(Object.entries(o).map(([k, [a, b]]) => [k, [a, b]]));
const all = { ecoute: 1, lecture: 1, ecriture: 1, oral: 1 };

t("Nouveau venu : aucun conseil", coachTips({ skills: {}, recent: {}, errors: 0, due: 0, lessons: 0 }).length === 0);
t("Peu de réponses : pas de jugement de compétence", !coachTips({ skills: sk({ ecoute: [2, 10], vocab: [18, 20] }), recent: all, lessons: 1 }).some((x) => x.id.startsWith("weak")));
const w = coachTips({ skills: sk({ ecoute: [11, 20], vocab: [45, 50], gram: [40, 50] }), recent: all, lessons: 3 });
t("Écoute faible (55 % vs moy.) → conseil écoute", w[0]?.id === "weak:ecoute" && w[0].href === "#ecoute" && /55\s%/.test(w[0].text));
t("Compétence moyenne partout : pas de « faible »", !coachTips({ skills: sk({ ecoute: [13, 20], vocab: [14, 20], gram: [26, 40] }), recent: all }).some((x) => x.id.startsWith("weak")));
t("Sous 70 % mais proche de la moyenne : rien", !coachTips({ skills: sk({ ecoute: [12, 20], vocab: [26, 40] }), recent: all }).some((x) => x.id.startsWith("weak")));
t("Carnet d'erreurs ≥ 10 → revoir mes erreurs", coachTips({ skills: {}, errors: 12 })[0]?.href === "#erreurs");
t("9 erreurs : rien", coachTips({ skills: {}, errors: 9 }).length === 0);
t("30 mots à réviser → flashcards", coachTips({ skills: {}, due: 30 })[0]?.href === "#reviser");
const n = coachTips({ skills: sk({ vocab: [60, 70], gram: [20, 25] }), recent: { ecoute: 5, lecture: 3, ecriture: 4 }, lessons: 8 });
t("Oral jamais travaillé depuis 3 sem. → prononciation", n.some((x) => x.id === "neglect:oral" && x.href === "#prononciation"));
t("Délaissement ignoré pour un débutant (< 5 leçons)", !coachTips({ skills: sk({ vocab: [60, 70] }), recent: {}, lessons: 2 }).some((x) => x.id.startsWith("neglect")));
const many = coachTips({ skills: sk({ ecoute: [8, 20], vocab: [55, 60] }), recent: all, errors: 15, due: 40, lessons: 9 });
t("Ordre : faiblesse > erreurs > mots", many.map((x) => x.id).join() === "weak:ecoute,errors,due");

const pl = coachTips({ skills: {}, plan: { status: "behind", label: "B1", date: "1 juin", needWeek: 3.6, paceWeek: 1.1 } });
t("Objectif en retard → conseil « plan »", pl[0]?.id === "plan" && /B1/.test(pl[0].text) && /3,5 étapes/.test(pl[0].text) && /1 en ce moment/.test(pl[0].text));
t("Objectif dans les temps : pas de conseil", !coachTips({ skills: {}, plan: { status: "ontrack", label: "B1", date: "1 juin", needWeek: 2, paceWeek: 2 } }).length);
t("Ordre : faiblesse > plan > erreurs", coachTips({ skills: sk({ ecoute: [8, 20], vocab: [55, 60] }), recent: all, errors: 15, plan: { status: "behind", label: "B1", date: "1 juin", needWeek: 3, paceWeek: 1 } }).map((x) => x.id).slice(0, 3).join() === "weak:ecoute,plan,errors");

// Un conseil par jour
const D = "2026-11-28";
let r = pickTip(many, undefined, D);
t("Premier affichage : le plus utile, mémorisé", r.tip.id === "weak:ecoute" && r.memo.id === "weak:ecoute" && r.memo.day === D);
r = pickTip(many, { day: D, id: "errors" }, D);
t("Même jour : le même conseil", r.tip.id === "errors" && r.memo === null);
r = pickTip(many.filter((x) => x.id !== "errors"), { day: D, id: "errors" }, D);
t("Conseil suivi dans la journée : plus rien aujourd'hui", r.tip === null);
r = pickTip(many, { day: D, hidden: D, id: "errors" }, D);
t("Masqué pour aujourd'hui", r.tip === null);
r = pickTip(many, { day: "2026-11-27", id: "weak:ecoute" }, D);
t("Lendemain : pas deux fois de suite le même", r.tip.id === "errors");
r = pickTip(many.slice(0, 1), { day: "2026-11-27", id: "weak:ecoute" }, D);
t("Lendemain, seul conseil possible : il revient", r.tip.id === "weak:ecoute");
t("Textes sans « undefined »/NaN", many.concat(n).every((x) => !/undefined|NaN/.test(x.text + x.short + x.cta)));
console.log(fail ? `${fail} échec(s)` : "Tous les tests passent"); process.exit(fail ? 1 : 0);
