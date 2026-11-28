/* =====================================================================
   side.js — Panneau « Ma journée » (grand écran, ≥ 1200 px)
   À droite du contenu, sur l'accueil et l'entraînement : série de la
   semaine, objectif du jour, quêtes + coffre, mot du jour. Le contenu
   principal reste sur une seule colonne ; sur téléphone et tablette, ces
   blocs restent dans les pastilles de l'accueil.
   ===================================================================== */
import { state, subscribe } from "../core/storage.js";
import * as P from "../core/progress.js";
import { esc, ring } from "../core/ui.js";
import { icon } from "../core/icons.js";
import { wordOfDay } from "../core/wotd.js";
import { questsBody, wotdBody, coachBody, bindQuests, bindWotd, bindCoach } from "./widgets.js";
import { coachTip } from "../core/coach.js";

const PAGES = new Set(["parcours", "entrainement"]);
const wide = window.matchMedia("(min-width: 1200px)");
const DAYS = ["L", "M", "M", "J", "V", "S", "D"];
let aside = null, timer = 0, page = "";

function weekDots() {
  const now = new Date(), monday = new Date(now);
  monday.setDate(now.getDate() - ((now.getDay() + 6) % 7));
  const today = P.dayKey();
  return DAYS.map((d, k) => {
    const x = new Date(monday); x.setDate(monday.getDate() + k);
    const key = P.dayKey(x), on = (state.dayLog?.[key] || 0) > 0, frozen = (state.frozenDays || []).includes(key);
    return `<span class="sd-day ${on ? "on" : frozen ? "frozen" : ""} ${key === today ? "today" : ""} ${key > today ? "future" : ""}"><small>${d}</small><i aria-hidden="true">${on ? "✓" : frozen ? "🧊" : ""}</i></span>`;
  }).join("");
}

function html() {
  const n = P.streakCount(), lit = state.streak?.last === P.dayKey();
  const goal = state.profile?.dailyGoal || 50, xp = P.dailyXp(), pct = Math.min(100, Math.round((xp / goal) * 100));
  const x = wordOfDay(), showWotd = x && state.wotdDone !== x.day, tip = coachTip();
  return `
    <h2 class="sr-only">Ma journée</h2>
    <a class="sd-card sd-streak ${lit ? "lit" : ""}" href="#serie" aria-label="Série de ${n} jour${n > 1 ? "s" : ""}${lit ? ", prolongée aujourd'hui" : ""} : voir ma série">
      <span class="sd-flame" aria-hidden="true">${icon("flame", { size: 30, stroke: 2.2 })}</span>
      <span class="sd-st"><b>${n} jour${n > 1 ? "s" : ""} de série</b><small>${lit ? "Prolongée aujourd'hui ✓" : n ? "Un exercice pour la garder" : "Un exercice pour l'allumer"}</small></span>
      <span class="sd-week">${weekDots()}</span>
    </a>
    <a class="sd-card sd-goal" href="#tableau" aria-label="Objectif du jour : ${xp} sur ${goal} XP">
      ${ring(pct, 64, 7, `${pct}%`)}
      <span><small>Objectif du jour</small><b>${xp} / ${goal} XP</b><small>${pct >= 100 ? "Atteint 🎉" : `Encore ${goal - xp} XP`}</small></span>
    </a>
    ${tip ? `<section class="sd-card sd-coach"><h3 class="sd-h">${icon("bulb", { size: 18, stroke: 2.4 })} Conseil du jour</h3>${coachBody(tip)}</section>` : ""}
    ${Object.keys(state.lessons || {}).length ? `<section class="sd-card sd-quests"><h3 class="sd-h">${icon("target", { size: 18, stroke: 2.4 })} Quêtes du jour</h3>${questsBody()}</section>` : ""}
    ${showWotd ? `<section class="sd-card sd-wotd"><h3 class="sd-h">${icon("sparkles", { size: 18, stroke: 2.4 })} Mot du jour</h3>${wotdBody()}</section>` : ""}`;
}

function paint() {
  if (!aside) return;
  const y = aside.scrollTop;
  aside.innerHTML = html();
  aside.scrollTop = y;
  bindQuests(aside, paint);
  bindWotd(aside, () => {}, paint);
  bindCoach(aside, () => {}, paint);
}

/** À appeler après chaque changement de page */
export function updateSide(hash) {
  page = hash;
  const show = wide.matches && !!state.profile && PAGES.has(hash) && !document.body.classList.contains("focus-mode");
  document.body.classList.toggle("has-side", show);
  if (!show) { if (aside) aside.hidden = true; return; }
  if (!aside) {
    aside = document.createElement("aside");
    aside.id = "side"; aside.setAttribute("aria-label", "Ma journée");
    document.querySelector("main#app").after(aside);
  }
  aside.hidden = false;
  paint();
}

wide.addEventListener?.("change", () => updateSide(page));
// Progression, quêtes, XP : le panneau suit chaque sauvegarde (regroupé)
subscribe(() => { if (!aside || aside.hidden) return; clearTimeout(timer); timer = setTimeout(paint, 250); });
