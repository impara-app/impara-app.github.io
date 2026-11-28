/* =====================================================================
   ui.js — Utilitaires d'interface partagés
   ===================================================================== */

import { state, commit } from "./storage.js";
import { L, LANGS } from "./lang.js";
import { sfx, haptic } from "./fx.js";
import { speechText } from "./speechkey.js";
import { mascot } from "./mascot.js";
import { hasClip, playClip, stopClip, voiceFor, clipEnd, voiceVolume, indexKnown, whenIndex, prefetchClip } from "./audio.js";
/** Prépare le son d'une phrase (même texte que speak()) pour qu'il parte sans délai */
export function prefetchSpeech(text, voice = null) {
  const t = speechText(text, L.speakFilter);
  if (t && state.settings.recordedVoice !== false) prefetchClip(t, voiceFor(voice));
}

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

/** Échappe le texte saisi par l'utilisateur avant injection HTML */
export const esc = (s) =>
  String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Mélange de Fisher-Yates (copie) */
export function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

/* ------------------------- Synthèse vocale ------------------------- */
// Choix de la voix : on classe les voix de l'appareil pour prendre la plus
// naturelle (voix « Natural » d'Edge, « Premium » / « améliorée » d'Apple,
// voix Google…), en écartant le cantonais (zh-HK) pour le mandarin.
// L'utilisateur peut aussi en imposer une dans les réglages.
let voice = null;
const QUALITY = [
  [/natural|neural|wavenet|online/i, 60, "Naturelle"],
  [/premium/i, 55, "Premium"],
  [/enhanced|améliorée|amélioré|verbessert|mejorada|migliorata/i, 50, "Améliorée"],
  [/siri/i, 45, "Siri"],
  [/google/i, 35, "Google"],
];
const NICE = { it: /alice|federica|emma|paola|luca|elsa|isabella|diego|giuseppe/i, zh: /tingting|ting-ting|lili|lilian|yaoyao|xiaoxiao|xiaoyi|yunxi|yunyang|huihui|kangkang|meijia/i };
function voiceInfo(v) {
  const lang = (v.lang || "").toLowerCase().replace("_", "-");
  let score = 0, tag = "Standard";
  for (const [re, pts, label] of QUALITY) if (re.test(v.name)) { score += pts; tag = label; break; }
  if (lang === L.speech.toLowerCase()) score += 20;
  if (NICE[L.code]?.test(v.name)) score += 10;
  if (v.localService === false) score += 5;
  if (/espeak|compact|eloquence/i.test(v.name)) score -= 40;
  if (L.code === "zh") {
    if (/zh-hk|yue|cantonese|粤|粵/i.test(lang + " " + v.name)) score -= 1000; // cantonais : pas du mandarin
    else if (/zh-tw|taiwan/i.test(lang + " " + v.name)) score -= 8;
  }
  return { v, name: v.name, lang: v.lang, score, tag };
}
/** Voix de l'appareil pour la langue apprise, de la plus naturelle à la plus robotique */
export function listVoices() {
  try {
    return speechSynthesis.getVoices()
      .filter((v) => (v.lang || "").toLowerCase().replace("_", "-").startsWith(L.voice))
      .map(voiceInfo).filter((x) => x.score > -500)
      .sort((a, b) => b.score - a.score || a.name.localeCompare(b.name))
      // iPhone : la même voix peut apparaître deux fois (deux identifiants internes)
      .filter((x, i, arr) => arr.findIndex((y) => y.name === x.name && y.lang === x.lang) === i);
  } catch { return []; }
}
const chosenName = () => state.settings?.voiceName?.[L.code] || "";
function pickVoice() {
  const list = listVoices();
  voice = (chosenName() && list.find((x) => x.name === chosenName())?.v) || list[0]?.v || null;
  voiceListeners.forEach((f) => f());
}
const voiceListeners = new Set();
/** Prévenir quand la liste des voix change (elle arrive après le chargement sur Chrome) */
export const onVoices = (f) => { voiceListeners.add(f); return () => voiceListeners.delete(f); };
export const currentVoice = () => voice;
/** Impose une voix ("" = automatique : la meilleure disponible) */
export function setVoice(name) {
  commit((s) => { s.settings.voiceName = { ...(s.settings.voiceName || {}), [L.code]: name || "" }; });
  pickVoice();
}
try { pickVoice(); speechSynthesis.onvoiceschanged = pickVoice; } catch {}

/** Vitesses de lecture proposées (multiplicateur de la vitesse de base de la langue) */
export const VOICE_SPEEDS = [[1, "Normale"], [0.8, "Posée"], [0.65, "Lente"]];
const SLOW_FACTOR = 0.55; // bouton 🐢 : nettement plus lent que la vitesse choisie

/**
 * Prononce un texte dans la langue étudiée (en mandarin, seuls les caractères sont lus).
 * @param {{slow?: boolean, voice?: string}} opts  slow : lecture ralentie (bouton 🐢) ;
 *   voice : « f » / « m » (voix d'un personnage) ou « alt » (l'autre voix enregistrée)
 */
let speakSeq = 0;
/** @returns {Promise<"clip"|"tts"|"blocked"|"none">} */
export async function speak(text, { slow = false, force = false, rate = null, lang = null, factor = 1, device = false, voice = null } = {}) {
  if (!state.settings.tts && !force) return "none"; // les exercices d'écoute jouent toujours le son
  const t = speechText(text, L.speakFilter);
  if (!t) return "none";
  const other = lang && lang !== L.code && LANGS[lang];   // mot d'une autre langue (carte partagée par un ami)
  const my = ++speakSeq;
  stopClip();
  try { speechSynthesis.cancel(); } catch {}
  const v = voiceFor(voice);
  const recorded = !other && !device && state.settings.recordedVoice !== false;
  // Appli qui vient de s'ouvrir : on attend la liste des enregistrements plutôt que de
  // prendre tout de suite la voix de l'appareil (robotique, parfois muette sur iPhone)
  if (recorded && !indexKnown(v)) { await whenIndex(v); if (my !== speakSeq) return "none"; }
  // Voix naturelle enregistrée si la phrase l'est (sinon, voix de l'appareil)
  if (recorded && hasClip(t, v)) {
    const pr = (state.settings.voiceSpeed || 1) * (slow ? SLOW_FACTOR : 1) * (rate ? rate / L.rate : factor);
    const ok = await playClip(t, pr, v);
    if (ok === true) return "clip";
    if (ok === "blocked") return "blocked";
    if (my !== speakSeq) return "none";        // une autre phrase a été demandée : on ne relit pas l'ancienne
  }
  ttsSpeak(t, { slow, rate, other, factor });
  return "tts";
}
/** Lit une phrase et attend la fin de la lecture (écoute longue) */
export async function speakAndWait(text, { voice = null, rate = 1 } = {}) {
  const t = speechText(text, L.speakFilter);
  if (!t) return;
  stopClip(); try { speechSynthesis.cancel(); } catch {}
  const v = voiceFor(voice);
  if (state.settings.recordedVoice !== false && !indexKnown(v)) await whenIndex(v);
  if (state.settings.recordedVoice !== false && hasClip(t, v)) {
    const ok = await playClip(t, (state.settings.voiceSpeed || 1) * rate, v);
    if (ok === "blocked") return;
    if (ok) { await new Promise((r) => setTimeout(r, 60)); await clipEnd(); return; }
  }
  await new Promise((res) => {
    try {
      const u = new SpeechSynthesisUtterance(t);
      u.lang = L.speech; u.rate = L.rate * (state.settings.voiceSpeed || 1) * rate;
      if (voice && typeof voice !== "string") u.voice = voice;
      u.volume = voiceVolume();
      const fin = () => res(); u.onend = fin; u.onerror = fin;
      setTimeout(fin, 4000 + t.length * 180);
      speechSynthesis.speak(u);
    } catch { res(); }
  });
}
/** Arrête toute lecture en cours (enregistrement ou voix de l'appareil) */
export function stopSpeaking() { stopClip(); try { speechSynthesis.cancel(); } catch {} }
function ttsSpeak(t, { slow, rate, other, factor }) {
  try {
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(t);
    u.lang = other ? other.speech : L.speech;
    const base = L.rate * (state.settings.voiceSpeed || 1);
    u.rate = slow ? Math.max(0.35, base * SLOW_FACTOR) : rate || base * factor;
    if (voice && !other) { u.voice = voice; u.lang = voice.lang || u.lang; }
    u.volume = voiceVolume();
    speechSynthesis.speak(u);
  } catch { toast("Audio indisponible sur ce navigateur", "warn"); }
}
export const speakBtn = (text) =>
  `<span class="speak-pair"><button class="speak" data-speak="${esc(text)}" aria-label="Écouter « ${esc(text)} »" title="Écouter">🔊</button>` +
  `<button class="speak slow" data-speak="${esc(text)}" data-slow aria-label="Écouter lentement « ${esc(text)} »" title="Écouter lentement">🐢</button></span>`;

/* ------------------------------ Toasts ----------------------------- */
/** Messages : une file d'attente, un seul affiché à la fois (touchez-le pour le fermer) */
const toastQ = [];
let toastOn = false;
export function toast(msg, type = "info", { href = "", ms = 2600 } = {}) {
  if (toastQ.some((t) => t.msg === msg) || document.querySelector("#toast-root .toast.show")?.dataset.msg === msg) return;
  toastQ.push({ msg, type, href, ms });
  if (toastQ.length > 4) toastQ.splice(1, 1); // pas d'avalanche : on garde les plus récents
  if (!toastOn) nextToast();
}
function nextToast() {
  const t = toastQ.shift();
  if (!t) { toastOn = false; return; }
  toastOn = true;
  const root = $("#toast-root");
  const el = document.createElement("div");
  el.className = `toast toast-${t.type}${t.href ? " toast-link" : ""}`;
  el.dataset.msg = t.msg;
  el.setAttribute("role", t.type === "error" ? "alert" : "status");
  const ico = { ok: "✓", warn: "!", error: "!" }[t.type] || "i";
  const ownIcon = /^\p{Extended_Pictographic}/u.test(t.msg);   // le message commence déjà par une icône
  el.innerHTML = `${ownIcon ? "" : `<span class="t-ico" aria-hidden="true">${ico}</span>`}<span class="t-msg"></span><button type="button" class="t-x" aria-label="Fermer le message">✕</button>`;
  el.querySelector(".t-msg").textContent = t.msg;
  let done = false, timer = 0;
  const hide = () => { if (done) return; done = true; clearTimeout(timer); el.classList.remove("show"); setTimeout(() => { el.remove(); nextToast(); }, 260); };
  el.onclick = (e) => { if (e.target.closest(".t-x")) return hide(); if (t.href) location.hash = t.href; hide(); };
  // Balayer le message (vers le côté) pour le fermer ; il reste affiché tant qu'on le touche
  let x0 = null;
  el.addEventListener("pointerdown", (e) => { x0 = e.clientX; clearTimeout(timer); el.classList.add("drag"); });
  el.addEventListener("pointermove", (e) => { if (x0 == null) return; const dx = e.clientX - x0; el.style.transform = `translateX(${dx}px)`; el.style.opacity = String(Math.max(0, 1 - Math.abs(dx) / 220)); });
  const up = (e) => {
    if (x0 == null) return;
    const dx = e.clientX - x0; x0 = null; el.classList.remove("drag");
    if (Math.abs(dx) > 70) { el.style.transform = `translateX(${dx > 0 ? 420 : -420}px)`; el.style.opacity = "0"; done = true; setTimeout(() => { el.remove(); nextToast(); }, 200); return; }
    el.style.transform = ""; el.style.opacity = ""; timer = setTimeout(hide, 2500);
  };
  el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  root.appendChild(el);
  requestAnimationFrame(() => el.classList.add("show"));
  timer = setTimeout(hide, t.ms + Math.min(2000, t.msg.length * 15));
}

/** Tirer une fenêtre vers le bas pour la fermer (téléphone) */
export function dragClose(panel, close) {
  let y0 = null, dy = 0;
  panel.addEventListener("touchstart", (e) => { if (panel.scrollTop > 0 || e.target.closest("input, textarea, .ws-tenses")) { y0 = null; return; } y0 = e.touches[0].clientY; dy = 0; panel.style.transition = "none"; }, { passive: true });
  panel.addEventListener("touchmove", (e) => {
    if (y0 == null) return;
    dy = e.touches[0].clientY - y0;
    if (dy > 0) panel.style.transform = `translateY(${dy}px)`;
  }, { passive: true });
  panel.addEventListener("touchend", () => {
    if (y0 == null) return; y0 = null;
    panel.style.transition = "transform .2s"; 
    if (dy > 90) { panel.style.transform = "translateY(100%)"; setTimeout(close, 160); }
    else panel.style.transform = "";
  }, { passive: true });
}

/* ------------------------------ Modale ----------------------------- */
/**
 * Boîte de dialogue intégrée (remplace confirm/alert, bloqués dans certains contextes).
 * @returns {Promise<string|null>} valeur du bouton cliqué
 */
export function modal({ title, body = "", actions = [{ label: "OK", value: "ok", kind: "primary" }], dismissable = true, onOpen = null }) {
  return new Promise((resolve) => {
    const root = $("#modal-root");
    root.innerHTML = `
      <div class="modal-backdrop" data-close>
        <div class="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
          <h2 id="modal-title">${title}</h2>
          <div class="modal-body">${body}</div>
          <div class="modal-actions">
            ${actions.map((a) => `<button class="btn ${a.kind || "ghost"}" data-value="${a.value}">${a.label}</button>`).join("")}
          </div>
        </div>
      </div>`;
    document.documentElement.classList.add("modal-open"); // la page derrière ne défile plus
    const close = (v) => { root.innerHTML = ""; document.documentElement.classList.remove("modal-open"); resolve(v); };
    root.querySelectorAll("[data-value]").forEach((b) => (b.onclick = () => close(b.dataset.value)));
    if (dismissable) root.querySelector("[data-close]").onclick = (e) => { if (e.target.dataset.close !== undefined) close(null); };
    root.querySelector(".modal .btn.primary, .modal .btn")?.focus();
    if (dismissable) dragClose(root.querySelector(".modal"), () => close(null));
    onOpen?.(root);
  });
}

/* ------------------------- Feuille (sheet) ------------------------- */
/**
 * Panneau qui monte du bas sur téléphone (fenêtre centrée sur grand écran).
 * Se ferme : ✕, toucher le fond, Échap, glisser vers le bas, changement de page.
 * @returns {{ el: HTMLElement, close: () => void }}
 */
export function openSheet({ title, html, label = title, onOpen = null, onClose = null }) {
  document.querySelector(".sheet-backdrop")?._close?.();
  const root = document.createElement("div");
  root.className = "sheet-backdrop";
  root.innerHTML = `<div class="sheet" role="dialog" aria-modal="true" aria-label="${esc(label)}">
      <span class="sheet-grip" aria-hidden="true"></span>
      <header class="sheet-head"><h2 class="h3">${title}</h2><button type="button" class="sheet-x" aria-label="Fermer">✕</button></header>
      <div class="sheet-body">${html}</div></div>`;
  document.body.appendChild(root);
  document.documentElement.classList.add("modal-open");
  const prevFocus = document.activeElement;
  const panel = root.querySelector(".sheet");
  let closed = false;
  const close = () => {
    if (closed) return; closed = true;
    root.classList.remove("show");
    removeEventListener("hashchange", close); removeEventListener("keydown", key);
    setTimeout(() => { root.remove(); if (!document.querySelector(".sheet-backdrop, .ws-backdrop, .modal-backdrop")) document.documentElement.classList.remove("modal-open"); }, 260);
    prevFocus?.focus?.({ preventScroll: true });
    onClose?.();
  };
  const key = (e) => {
    if (e.key === "Escape") close();
    if (e.key === "Tab") {           // le focus reste dans le panneau
      const f = [...panel.querySelectorAll("button:not([disabled]), a[href], input, [tabindex='0']")];
      if (!f.length) return;
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  };
  root._close = close;
  addEventListener("hashchange", close); addEventListener("keydown", key);
  root.addEventListener("click", (e) => { if (e.target === root || e.target.closest(".sheet-x")) close(); });
  dragClose(panel, close);
  requestAnimationFrame(() => { root.classList.add("show"); panel.querySelector(".sheet-x")?.focus({ preventScroll: true }); });
  onOpen?.(panel.querySelector(".sheet-body"), close);
  return { el: panel, close };
}

/* --------------------------- Confettis ----------------------------- */
export function celebrate({ sound = "win" } = {}) {
  if (sound) sfx(sound);
  haptic([30, 50, 30, 50, 80]);
  const colors = L.confetti;
  const box = document.createElement("div");
  box.className = "confetti";
  for (let i = 0; i < 60; i++) {
    const p = document.createElement("i");
    p.style.left = Math.random() * 100 + "%";
    p.style.background = colors[i % colors.length];
    p.style.animationDelay = Math.random() * 0.4 + "s";
    p.style.transform = `rotate(${Math.random() * 360}deg)`;
    box.appendChild(p);
  }
  document.body.appendChild(box);
  setTimeout(() => box.remove(), 2600);
}

/** Anneau de progression SVG */
export function ring(pct, size = 120, stroke = 10, label = `${pct}%`) {
  const r = (size - stroke) / 2, c = 2 * Math.PI * r;
  return `<svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="${pct} %">
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-bg"/>
    <circle cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" class="ring-fg"
      stroke-dasharray="${c}" stroke-dashoffset="${c * (1 - pct / 100)}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
    <text x="50%" y="50%" dominant-baseline="central" text-anchor="middle" class="ring-label">${label}</text>
  </svg>`;
}

export const AVATARS = L.avatars;

/** Uniformise exemples et vocabulaire : [mot, fr] → [mot, "", fr] ; [mot, pinyin, fr] inchangé */
export const tri = (x) => (x.length === 3 ? x : [x[0], "", x[1]]);
/**
 * Exemple de leçon → répliques séparées. « Di dove sei? — Sono francese. » devient deux phrases,
 * chacune avec SA traduction (avant, la phrase entière gardait la traduction de la 1re réplique
 * seulement : impossible de deviner « francese »). Le tiret peut être collé (« 他是谁？— … »).
 */
export function splitDialog(ex) {
  const [t, py, fr] = tri(ex), sep = /\s*—+\s*/;
  const ts = String(t).split(sep), ps = String(py || "").split(sep), fs = String(fr).split(sep);
  // une réplique se termine par une ponctuation (sinon c'est une expression du type 竹篮打水——一场空)
  const turns = ts.slice(0, -1).every((x) => /[.!?…。！？]$/.test(x.trim()));
  if (ts.length > 1 && turns && ts.length === fs.length) return ts.map((x, i) => [x.trim(), (ps.length === ts.length ? ps[i] : "").trim(), fs[i].trim()]);
  return [[t, py, fr]];
}

/** Affiche "汉字|pinyin" en deux lignes (caractères + pinyin) */
export const pair = (s) => {
  const [a, b] = String(s).split("|");
  return b ? `<span class="zh">${esc(a)}</span><small class="py">${esc(b)}</small>` : esc(a);
};
/** Version texte brut de "汉字|pinyin" */
export const plain = (s) => String(s).replace("|", " ");

/* ------------------------ États vides (C4) ------------------------ */
/**
 * Bloc « rien ici » commun à toutes les pages : la mascotte (humeur selon
 * le contexte), un titre, une phrase et éventuellement un bouton.
 * small : version compacte (dans une liste, un résultat de recherche).
 */
export function emptyState({ mood = "think", title = "", text = "", cta = null, small = false, card = false } = {}) {
  const tag = card ? "section" : "div";
  return `<${tag} class="empty-box${small ? " small" : ""}${card ? " card" : ""}" role="status">
    <span class="eb-mascot" aria-hidden="true">${mascot(mood, { size: small ? 56 : 96 })}</span>
    ${title ? `<${small ? "p" : "h2"} class="eb-title">${title}</${small ? "p" : "h2"}>` : ""}
    ${text ? `<p class="eb-text">${text}</p>` : ""}
    ${cta ? `<a class="btn primary${small ? " small" : ""}" href="${cta.href}">${cta.label}</a>` : ""}
  </${tag}>`;
}
