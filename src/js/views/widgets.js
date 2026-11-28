/* =====================================================================
   widgets.js — Blocs du « jour » partagés par l'accueil (feuilles) et le
   panneau latéral sur grand écran : série, quêtes + coffre, mot du jour.
   ===================================================================== */
import { state, commit } from "../core/storage.js";
import * as P from "../core/progress.js";
import { esc, toast, speakBtn, celebrate, openSheet } from "../core/ui.js";
import { L } from "../core/lang.js";
import { wordOfDay } from "../core/wotd.js";
import { questsOfDay, chestOpened, openChest } from "../core/quests.js";
import { openChestFx, flyXp } from "../core/reward-fx.js";
import { coachTip, hideCoach } from "../core/coach.js";
import { icon } from "../core/icons.js";

/** Sous le bonjour : où en est la série (l'info qui motive le plus) */
export function streakLine() {
  const n = P.streakCount(), d = new Date();
  const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const lit = state.streak?.last === today;
  if (!n) return "Un exercice aujourd'hui allume votre série 🔥";
  return `🔥 Série de ${n} jour${n > 1 ? "s" : ""} · ${lit ? "prolongée aujourd'hui ✓" : "à prolonger aujourd'hui"}`;
}


/** Contenu de la feuille « Quêtes du jour » (+ coffre) */
export function questsBody() {
  const qs = questsOfDay(), done = qs.filter((q) => q.done).length, opened = chestOpened();
  return `<div class="quests qs-sheet"><p class="muted small">${done}/3 réussies · de nouvelles quêtes chaque jour</p>
    <ul>${qs.map((q) => `<li class="${q.done ? "ok" : ""}"><a href="${q.href}"><span class="qe">${q.done ? "✓" : q.emoji}</span><span class="qt">${esc(q.text)}<i class="sv-bar"><i style="width:${Math.round((q.v / q.n) * 100)}%"></i></i></span><small>${q.v}/${q.n}</small></a></li>`).join("")}</ul>
    <button type="button" class="chest ${opened ? "opened" : done === 3 ? "ready" : ""}" data-chest ${done === 3 && !opened ? "" : "disabled"}>
      <span class="ch-ico" aria-hidden="true">${opened ? "🎉" : "🎁"}</span>
      <span>${opened ? `Coffre ouvert : +${state.quests.xp} XP${state.quests.freeze ? " et un gel 🧊" : ""}` : done === 3 ? "<b>Ouvrir le coffre !</b>" : "Réussissez les 3 quêtes pour ouvrir le coffre"}</span>
    </button></div>`;
}


/** Contenu de la feuille « Mot du jour » */
export function wotdBody() {
  const x = wordOfDay();
  if (!x) return "";
  return `<div class="wotd">
    <div class="wotd-main">${speakBtn(x.w)}<div><b class="wotd-w ${L.wordClass}">${esc(x.w)}</b>${x.py ? `<span class="wotd-py">${esc(x.py)}</span>` : ""}<span class="wotd-fr">${esc(x.fr)}</span></div></div>
    ${x.ex ? `<p class="wotd-ex"><button class="speak mini" data-speak="${esc(x.ex.t)}" aria-label="Écouter l'exemple">🔊</button><span><span class="${L.wordClass}">${esc(x.ex.t)}</span>${x.ex.py ? `<small class="py">${esc(x.ex.py)}</small>` : ""}<small>${esc(x.ex.fr)}</small></span></p>` : ""}
    <div class="wotd-acts">${x.known ? `<p class="wotd-known small muted">✓ Déjà dans vos mots</p>` : `<button class="btn ghost small" data-wotd-add>＋ Ajouter à mes mots</button>`}
      <button type="button" class="btn small" data-wotd-done="${x.day}">✓ Vu, à demain</button></div>
  </div>`;
}


/** Coffre : ouverture (dans la feuille ou le panneau) */
export function bindQuests(body, onChange = () => {}) {
  body.querySelector("[data-chest]")?.addEventListener("click", (e) => {
    const r = openChest(); if (!r) return;
    const b = e.currentTarget; b.disabled = true;
    openChestFx(b, r.xp, () => {
      celebrate();
      flyXp(b.querySelector(".ch-ico") || b, r.xp);
      setTimeout(() => { if (b.isConnected) b.outerHTML = `<button type="button" class="chest opened" disabled><span class="ch-ico" aria-hidden="true">🎉</span><span>Coffre ouvert : +${r.xp} XP${r.freeze ? " et un gel 🧊" : ""}</span></button>`; onChange(); }, 450);
      toast(`🎁 +${r.xp} XP${r.freeze ? " et un gel de série 🧊" : ""}`, "ok");
    });
  });
}
/** Mot du jour : « vu » et ajout à mes mots */
export function bindWotd(body, close = () => {}, onChange = () => {}) {
  body.querySelector("[data-wotd-done]")?.addEventListener("click", (e) => {
    const day = e.currentTarget.dataset.wotdDone;
    commit((s) => { s.wotdDone = day; });
    close(); onChange();
    toast("✓ Mot du jour vu : le prochain arrive demain", "ok");
  });
  body.querySelector("[data-wotd-add]")?.addEventListener("click", (e) => {
    const x = wordOfDay();
    commit((s) => { if (!s.vocab[x.w]) s.vocab[x.w] = { zh: x.w, py: x.py, fr: x.fr, levelId: x.levelId, lessonId: x.lessonId, added: Date.now(), from: "mot du jour" }; });
    e.currentTarget.outerHTML = `<p class="wotd-known small muted">✓ Ajouté à mes mots</p>`;
    toast("Mot ajouté à mes mots ✓", "ok");
  });
}
export const openQuestsSheet = (onChange) => openSheet({ title: "🎯 Quêtes du jour", label: "Quêtes du jour", html: questsBody(), onOpen: (b) => bindQuests(b, onChange) });
export const openWotdSheet = (onChange) => openSheet({ title: "✨ Mot du jour", label: "Mot du jour", html: wotdBody(), onOpen: (b, close) => bindWotd(b, close, onChange) });

/** Conseil du jour (coach) : texte, bouton vers l'exercice, « masquer » */
export function coachBody(tip = coachTip()) {
  if (!tip) return "";
  return `<div class="coach"><p class="coach-t">${esc(tip.text)}</p>
    <div class="coach-act"><a class="btn primary small" href="${tip.href}">${esc(tip.cta)}<span aria-hidden="true"> →</span></a>
    <button type="button" class="btn ghost small" data-coach-hide>Masquer pour aujourd'hui</button></div></div>`;
}
export function bindCoach(body, close = () => {}, onChange = () => {}) {
  body.querySelector("[data-coach-hide]")?.addEventListener("click", () => { hideCoach(); close(); onChange(); toast("Conseil masqué : un nouveau demain", "info"); });
}
export const openCoachSheet = (onChange) => openSheet({ title: "💡 Conseil du jour", label: "Conseil du jour", html: coachBody(), onOpen: (b, close) => bindCoach(b, close, onChange) });
export const coachIcon = () => icon("bulb", { size: 18, stroke: 2.4 });
