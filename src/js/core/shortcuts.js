/* =====================================================================
   shortcuts.js — Raccourcis clavier (D4), surtout utiles sur ordinateur
   ⌘K / Ctrl+K ou /   rechercher
   G puis P, E, S, A, M, R   aller au Parcours, Entraînement, Suivi, Amis,
                             Mes mots, Réglages
   ?                  la liste des raccourcis
   Jamais pendant la saisie d'un texte ; pendant un quiz, seul « ? » répond
   (les chiffres et Entrée restent au quiz).
   ===================================================================== */
import { openSheet } from "./ui.js";

const GO = { p: ["parcours", "Parcours"], e: ["entrainement", "Entraînement"], s: ["tableau", "Suivi"], a: ["amis", "Amis"], m: ["carnet", "Mes mots"], r: ["reglages", "Réglages"] };
const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const searchKeys = () => (isMac ? "⌘ K" : "Ctrl K");

const typing = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
const busy = () => document.body.classList.contains("focus-mode") || document.body.classList.contains("onboarding") || document.documentElement.classList.contains("modal-open");

function openSearch() {
  if (location.hash !== "#recherche") location.hash = "recherche";
  // le champ de recherche prend le focus dès qu'il est affiché
  let n = 0; const t = setInterval(() => { const i = document.querySelector("#app input[type=search], #app .gs-input input, #app input"); if (i || ++n > 20) { clearInterval(t); i?.focus(); } }, 50);
}

function help() {
  const k = (...keys) => keys.map((x) => `<kbd>${x}</kbd>`).join(" ");
  openSheet({
    title: "⌨️ Raccourcis clavier", label: "Raccourcis clavier",
    html: `<dl class="kb-list">
      <div><dt>${k(...searchKeys().split(" "))} ou ${k("/")}</dt><dd>Rechercher un mot, une leçon, une fiche</dd></div>
      ${Object.entries(GO).map(([key, [, lab]]) => `<div><dt>${k("G")} puis ${k(key.toUpperCase())}</dt><dd>${lab}</dd></div>`).join("")}
      <div><dt>${k("1")} à ${k("4")}</dt><dd>Choisir une réponse dans un quiz</dd></div>
      <div><dt>${k("Entrée")}</dt><dd>Valider, puis passer à la question suivante</dd></div>
      <div><dt>${k("Échap")}</dt><dd>Fermer une fenêtre ou une feuille</dd></div>
      <div><dt>${k("?")}</dt><dd>Afficher cette liste</dd></div>
    </dl>`,
  });
}

let gAt = 0;
export function initShortcuts() {
  document.addEventListener("keydown", (e) => {
    if (e.defaultPrevented || typing(e.target)) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "k" && !e.altKey && !e.shiftKey) {
      if (document.body.classList.contains("onboarding")) return;
      e.preventDefault(); document.querySelector(".sheet-backdrop")?._close?.(); openSearch(); return;
    }
    if (mod || e.altKey) return;
    if (e.key === "?") { if (!document.querySelector(".sheet-backdrop")) { e.preventDefault(); help(); } return; }
    if (busy()) return;
    if (e.key === "/") { e.preventDefault(); openSearch(); return; }
    const key = e.key.toLowerCase();
    if (key === "g") { gAt = Date.now(); return; }
    if (gAt && Date.now() - gAt < 1200 && GO[key]) { e.preventDefault(); gAt = 0; location.hash = GO[key][0]; return; }
    gAt = 0;
  });
}
