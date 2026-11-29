/* =====================================================================
   reward-fx.js — Récompenses animées
   - XP gagnés : des étincelles ⚡ s'envolent du résultat vers la flamme
     de l'en-tête, qui rebondit (repère : [data-xp="N"] dans un résultat)
   - Flamme qui s'allume à la première activité du jour (igniteFlame)
   - Ouverture du coffre des quêtes (openChestFx)
   - Étoiles autour d'un nouveau record (repère : .fx-record)
   Tout est purement décoratif (aria-hidden) et désactivé quand
   l'utilisateur réduit les animations (réglage ou système).
   ===================================================================== */
import { getReduceMotion } from "./theme.js";
import { hasStreakCelebration } from "./progress.js";
import { mascot } from "./mascot.js";

const calm = () => getReduceMotion() || matchMedia("(prefers-reduced-motion: reduce)").matches;
const visible = (el) => !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== "hidden";
const flame = () => document.getElementById("hdr-streak-pill");

/** Attend qu'aucun écran plein (série, fenêtre, exercice en cours) ne recouvre la page */
const covered = () => hasStreakCelebration() || !!document.querySelector(".streak-screen, .modal, .sheet-backdrop") || document.body.classList.contains("focus-mode");
function whenClear(fn, tries = 120) {
  if (!covered()) return fn();
  if (tries > 0) setTimeout(() => whenClear(fn, tries - 1), 250);
}

let layer = null;
function fxLayer() {
  if (!layer || !layer.isConnected) {
    layer = document.createElement("div");
    layer.className = "fx-layer"; layer.setAttribute("aria-hidden", "true");
    document.body.appendChild(layer);
  }
  return layer;
}

/** Petit rebond d'un élément (classe CSS rejouée) */
const timers = new WeakMap();
function bump(el, cls, ms) {
  if (!el) return;
  clearTimeout(timers.get(el)?.[cls]);
  el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls);
  // (minuteur plutôt qu'animationend : les animations des enfants remontent aussi)
  timers.set(el, { ...timers.get(el), [cls]: setTimeout(() => el.classList.remove(cls), ms) });
}

/** XP : étincelles du point de départ jusqu'à la flamme de l'en-tête */
export function flyXp(from, xp) {
  const to = flame();
  if (calm() || !xp || !visible(from) || !visible(to)) return;
  const a = from.getBoundingClientRect(), b = to.getBoundingClientRect();
  const x0 = a.left + a.width / 2, y0 = a.top + a.height / 2, x1 = b.left + b.width / 2, y1 = b.top + b.height / 2;
  const n = Math.max(3, Math.min(7, Math.round(xp / 10) + 2)), L = fxLayer();
  // « +N XP » qui monte au-dessus du résultat
  const tag = document.createElement("span");
  tag.className = "fx-xp-tag"; tag.textContent = `+${xp} XP`;
  tag.style.left = x0 + "px"; tag.style.top = a.top + "px";
  L.appendChild(tag); setTimeout(() => tag.remove(), 1100);
  let landed = 0;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i");
    s.className = "fx-spark"; s.textContent = "⚡";
    s.style.left = x0 + "px"; s.style.top = y0 + "px";
    L.appendChild(s);
    // Trajectoire courbe : un point intermédiaire décalé sur le côté
    const spread = (i - (n - 1) / 2) * 26, mx = (x0 + x1) / 2 + spread * 2.4, my = Math.min(y0, y1) + (y0 - y1) * 0.35 - 40;
    const anim = s.animate([
      { transform: "translate(-50%,-50%) scale(.4)", opacity: 0 },
      { transform: `translate(calc(-50% + ${spread}px), calc(-50% - 30px)) scale(1.15)`, opacity: 1, offset: 0.18 },
      { transform: `translate(calc(-50% + ${mx - x0}px), calc(-50% + ${my - y0}px)) scale(1)`, opacity: 1, offset: 0.6 },
      { transform: `translate(calc(-50% + ${x1 - x0}px), calc(-50% + ${y1 - y0}px)) scale(.5)`, opacity: 0.2 },
    ], { duration: 900 + i * 70, delay: i * 55, easing: "cubic-bezier(.5,0,.3,1)", fill: "forwards" });
    anim.onfinish = () => { s.remove(); if (++landed === 1) { if (igniteQueued) playIgnite(); else bump(to, "fx-gain", 600); } };
  }
}

/** Flamme de l'en-tête qui s'allume (première activité du jour). Jouée quand
 *  l'en-tête redevient visible (fin de l'exercice, écran de série fermé) ;
 *  si des XP s'envolent vers elle, c'est leur arrivée qui l'allume. */
let igniteQueued = false;
function playIgnite() { igniteQueued = false; const el = flame(); if (!calm() && visible(el)) bump(el, "fx-ignite", 1400); cheerMascots(); }

/** Les mascottes visibles se réjouissent un instant (série allumée, record) — A5 */
export function cheerMascots() {
  document.querySelectorAll(".hero-mascot, .res-mascot, .sr-mascot").forEach((box) => {
    const svg = box.querySelector("svg.mascot");
    if (!svg || !visible(box) || box.dataset.reacting) return;
    const before = svg.outerHTML, size = +svg.getAttribute("width") || 64;
    box.dataset.reacting = "1";
    svg.outerHTML = mascot("cheer", { size });
    box.classList.add("mascot-react");
    setTimeout(() => {
      box.classList.remove("mascot-react");
      const now = box.querySelector("svg.mascot"); if (now) now.outerHTML = before;
      delete box.dataset.reacting;
    }, 2600);
  });
}
export function igniteFlame() {
  igniteQueued = true;
  whenClear(() => setTimeout(() => { if (igniteQueued) playIgnite(); }, 1900));
}

/** Ouverture du coffre : secousse, éclat, pièces, puis les XP s'envolent */
export function openChestFx(btn, xp, done) {
  if (calm()) { done(); return; }
  btn.classList.add("opening");
  setTimeout(() => {
    btn.classList.remove("opening"); btn.classList.add("burst");
    const r = btn.querySelector(".ch-ico")?.getBoundingClientRect() || btn.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2, L = fxLayer();
    for (let i = 0; i < 12; i++) {
      const c = document.createElement("i");
      c.className = "fx-coin"; c.textContent = i % 3 ? "✦" : "🪙";
      c.style.left = cx + "px"; c.style.top = cy + "px";
      L.appendChild(c);
      const ang = (i / 12) * Math.PI * 2 - Math.PI / 2, d = 46 + (i % 3) * 18;
      c.animate([
        { transform: "translate(-50%,-50%) scale(.3)", opacity: 1 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * d}px), calc(-50% + ${Math.sin(ang) * d - 10}px)) scale(1)`, opacity: 1, offset: 0.55 },
        { transform: `translate(calc(-50% + ${Math.cos(ang) * d * 1.2}px), calc(-50% + ${Math.sin(ang) * d + 24}px)) scale(.8)`, opacity: 0 },
      ], { duration: 760, easing: "cubic-bezier(.2,.8,.3,1)", fill: "forwards" }).onfinish = () => c.remove();
    }
    setTimeout(() => { done(); }, 380);
  }, 520);
}

/** Étoiles scintillantes autour d'un élément (nouveau record) */
export function sparkle(el) {
  cheerMascots();
  if (calm() || !visible(el)) return;
  if (getComputedStyle(el).position === "static") el.style.position = "relative";
  const box = document.createElement("span");
  box.className = "fx-stars"; box.setAttribute("aria-hidden", "true");
  const spots = [[4, 12], [92, 8], [18, 88], [80, 92], [50, -6], [98, 50], [-2, 52], [64, 20]];
  box.innerHTML = spots.map(([x, y], k) => `<i style="left:${x}%;top:${y}%;--d:${k * 0.13}s">✦</i>`).join("");
  el.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}

/* Repères posés par les écrans : traités dès leur apparition */
function scan(root) {
  root.querySelectorAll?.("[data-xp]:not(.fx-seen)").forEach((el) => {
    el.classList.add("fx-seen");
    const xp = +el.dataset.xp;
    if (xp > 0) setTimeout(() => whenClear(() => flyXp(el, xp)), 700);
  });
  root.querySelectorAll?.(".fx-record:not(.fx-seen)").forEach((el) => {
    el.classList.add("fx-seen");
    setTimeout(() => whenClear(() => sparkle(el)), 500);
  });
}
export function initRewardFx() {
  new MutationObserver((ms) => {
    for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1) { if (n.matches?.("[data-xp], .fx-record")) scan(n.parentNode || n); else scan(n); }
  }).observe(document.body, { childList: true, subtree: true });
}
