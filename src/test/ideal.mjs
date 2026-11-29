// E4 : moment idéal et heure du rappel, cas simulés — node test/ideal.mjs
import { moment, idealHour, remindHour, remindAuto } from "../js/core/ideal-rules.js";
let fail = 0;
const t = (name, cond) => { console.log(cond ? "✓" : "✗", name); if (!cond) fail++; };
const H = (o) => Object.fromEntries(Object.entries(o).map(([h, [ok, n]]) => [h, [ok, n]]));
t("Pas assez de réponses : pas de moment idéal", moment(H({ 9: [10, 12] })).best === null && idealHour(H({ 9: [10, 12] })) === null);
const soir = H({ 9: [10, 20], 10: [6, 10], 19: [18, 20], 20: [9, 10] });
t("Meilleure réussite le soir → soir, vers 19 h", moment(soir).best.when === "le soir" && idealHour(soir) === 19);
t("Une tranche à moins de 15 réponses n'est pas retenue", moment(H({ 9: [10, 20], 10: [5, 10], 13: [10, 10] })).best.when === "le matin");
const nuit = H({ 23: [19, 20], 0: [10, 10], 9: [5, 20] });
t("Moment idéal la nuit → rappel ramené à 22 h", idealHour(nuit) === 22);
const aube = H({ 6: [19, 20], 7: [10, 10], 19: [5, 20] });
t("Moment idéal à l'aube → rappel ramené à 8 h", idealHour(aube) === 8);
t("Nouveau réglage : automatique par défaut", remindAuto({}) === true && remindHour({}, soir) === 19);
t("Automatique sans données : 20 h", remindHour({}, {}) === 20);
t("Heure choisie à la main avant l'option : respectée", remindAuto({ remindHour: 21 }) === false && remindHour({ remindHour: 21 }, soir) === 21);
t("Automatique choisi explicitement : suit le moment idéal", remindHour({ remindHour: 21, remindAuto: true }, soir) === 19);
t("Manuel explicite : l'heure choisie", remindHour({ remindHour: 18, remindAuto: false }, soir) === 18);
console.log(fail ? `${fail} échec(s)` : "Tous les tests passent"); process.exit(fail ? 1 : 0);
