/* Nouveautés non vues (pastille sur la roue ⚙️ et dans Paramètres) */
import { state, commit } from "./storage.js";
import { code } from "./lang.js";
import { CHANGELOG } from "../data/changelog.js";

const mine = () => CHANGELOG.filter((e) => !e.lang || e.lang === code);
/** Nombre de nouveautés pas encore vues (0 pour un tout nouvel utilisateur) */
export function unseenNews() {
  const seen = state.settings.newsSeen;
  if (!seen) return 0;
  // Au-delà de 3 semaines, une nouveauté n'est plus « à découvrir » (pas d'arriéré géant au retour)
  const recent = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 16);
  return mine().filter((e) => e.at > seen && e.at > recent).length;
}
/** Pastille : « 9+ » au-delà de 9 */
export const newsBadge = () => { const n = unseenNews(); return n > 9 ? "9+" : String(n); };

/**
 * « Quoi de neuf » : une petite fenêtre au lancement, seulement pour une nouveauté
 * marquée importante (important: true) et pas encore présentée. Jamais pendant un exercice.
 */
export async function maybeShowWhatsNew({ modal, esc }) {
  if (!state.profile || !Object.keys(state.lessons || {}).length) return;            // nouvel élève : rien à rattraper
  if (document.body.classList.contains("focus-mode") || document.body.classList.contains("chat-mode") || document.querySelector(".modal, .sheet-backdrop, .ws-backdrop")) return;
  if (location.hash && location.hash !== "#parcours") return;                        // seulement sur l'accueil
  const shown = state.settings.newsPopup || state.settings.newsSeen || "";
  const e = mine().find((x) => x.important && x.at > shown);
  if (!e) return;
  commit((s) => { s.settings.newsPopup = e.at; }, { touch: false });
  const v = await modal({
    title: `${e.emoji || "✨"} ${esc(e.title)}`,
    body: `<p class="muted small">Nouveau dans l'application</p><ul class="wn-list">${e.items.slice(0, 4).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`,
    actions: [{ label: "Plus tard", value: "" }, { label: "Voir les nouveautés", value: "go", kind: "primary" }],
  });
  if (v === "go") location.hash = "reglages-nouveautes";
}
export function markNewsSeen() {
  const top = CHANGELOG[0]?.at;
  if (top && state.settings.newsSeen !== top) commit((s) => { s.settings.newsSeen = top; }, { touch: false });
}
/** Premier lancement : on part de la dernière nouveauté (pas d'historique à « rattraper ») */
export function initNews() {
  if (!state.settings.newsSeen) {
    // Ceux qui utilisent déjà l'appli voient les nouveautés récentes (depuis le 3 novembre)
    const veteran = Object.keys(state.lessons || {}).length > 0;
    commit((s) => { s.settings.newsSeen = veteran ? "2026-11-03T00:00" : CHANGELOG[0]?.at || ""; }, { touch: false });
  }
}
