// E2 : calculs du plan vers un objectif, cas simulés — node test/plan.mjs
import { computePlan, perWeekLabel } from "../js/core/plan-rules.js";
let fail = 0;
const t = (name, cond) => { console.log(cond ? "✓" : "✗", name); if (!cond) fail++; };
const DAY = 864e5, now = Date.parse("2026-11-28T10:00:00");
const at = (days) => now + days * DAY;

let r = computePlan({ remaining: 0, deadline: at(100), now });
t("Niveau déjà validé → done", r.status === "done");
r = computePlan({ remaining: 10, deadline: at(-1), now });
t("Date dépassée → late", r.status === "late");
r = computePlan({ remaining: 20, deadline: at(70), now, recent14: 0 });
t("Aucune étape récente → rythme à mesurer", r.status === "start" && r.projected === null);
t("Rythme à tenir : 20 étapes en 70 jours = 2 par semaine", Math.abs(r.needWeek - 2) < 1e-9);
r = computePlan({ remaining: 20, deadline: at(70), now, recent14: 6 });   // 3/semaine
t("3 par semaine pour 2 nécessaires → en avance", r.status === "ahead" && r.marginDays > 0);
t("Date projetée cohérente (≈ 47 jours)", Math.round((r.projected - now) / DAY) === 47);
r = computePlan({ remaining: 20, deadline: at(70), now, recent14: 4 });   // 2/semaine
t("Rythme égal → dans les temps", r.status === "ontrack");
r = computePlan({ remaining: 20, deadline: at(70), now, recent14: 2 });   // 1/semaine
t("Moitié du rythme → en retard, marge négative", r.status === "behind" && r.marginDays < 0);
r = computePlan({ remaining: 60, deadline: at(30), now });
t("Objectif du jour conseillé plafonné à 200 XP", r.suggestedGoal === 200);
r = computePlan({ remaining: 2, deadline: at(365), now });
t("Objectif du jour conseillé au moins 20 XP", r.suggestedGoal === 20);
r = computePlan({ remaining: 26, deadline: at(182), now });
t("26 étapes en 6 mois → ≈ 20 XP par jour (multiple de 10)", r.suggestedGoal % 10 === 0 && r.suggestedGoal >= 20 && r.suggestedGoal <= 30);
t("Libellé du rythme arrondi à la demie", perWeekLabel(3.6) === "3,5" && perWeekLabel(0.1) === "0,5" && perWeekLabel(2) === "2");
console.log(fail ? `${fail} échec(s)` : "Tous les tests passent"); process.exit(fail ? 1 : 0);
