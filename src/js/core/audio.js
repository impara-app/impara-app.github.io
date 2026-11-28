/* =====================================================================
   audio.js — Voix naturelle enregistrée
   ---------------------------------------------------------------------
   Les phrases du cours ont été enregistrées une fois avec une voix
   neuronale (tools/audio). Elles sont regroupées dans quelques gros
   fichiers (audio/<langue>/p0.bin…) avec un index : pour jouer une
   phrase, on télécharge seulement ses octets (requête « Range »).
   Si une phrase n'est pas enregistrée (ou en cas de souci), l'appli
   utilise la voix de l'appareil comme avant.
   ===================================================================== */

import { code } from "./lang.js";
import { clipId } from "./speechkey.js";
import { state } from "./storage.js";

/* Voix disponibles par langue : dossier audio/<dossier>/ (la première est la voix par défaut).
   Deux voix par langue : italien Sara / Nicola, mandarin Xiaoxiao / Yunxi. */
export const VOICES = {
  it: [{ id: "f", dir: "it", name: "Sara", sex: "f" }, { id: "m", dir: "it-m", name: "Nicola", sex: "m" }],
  zh: [{ id: "f", dir: "zh", name: "Xiaoxiao", sex: "f" }, { id: "m", dir: "zh-m", name: "Yunxi", sex: "m" }],
};
const list = () => VOICES[code] || [];
const INDEX = {}, failed = {}, loading = {};
/** Mandarin : tons corrigés (par défaut) ou enregistrements d'origine */
export const tonesFixed = () => code !== "zh" || state.settings?.toneFix !== false;
// clé d'index : la voix + la version (« ~0 » = version d'origine)
const kv = (v) => (tonesFixed() ? v : `${v}~0`);

/** Voix choisie dans les réglages (id) */
export const mainVoice = () => { const v = state.settings?.recVoice?.[code]; return list().some((x) => x.id === v) ? v : list()[0]?.id; };
/** L'autre voix (pour un 2e personnage), sinon la même */
export const otherVoice = () => list().find((x) => x.id !== mainVoice())?.id || mainVoice();
/** Voix d'un personnage : f / m (si la voix existe), « alt » = l'autre voix */
export function voiceFor(who) {
  if (who === "alt") return otherVoice();
  if (who === "f" || who === "m") { const v = list().find((x) => x.sex === who); if (v) return v.id; }
  return mainVoice();
}

/** Charge l'index des enregistrements d'une voix (une fois) */
export function loadAudioIndex(v = mainVoice()) {
  const meta = list().find((x) => x.id === v), k = kv(v);
  if (!meta || INDEX[k] || failed[k]) return Promise.resolve(INDEX[k] || null);
  const url = `./audio/${meta.dir}/${tonesFixed() ? "index.json" : "index-v0.json"}`;
  return (loading[k] ||= fetch(url, { cache: "no-cache" })
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null)
    // Hors ligne : l'index gardé avec les paliers téléchargés
    .then((j) => j || (typeof caches !== "undefined" ? caches.open(OFF).then((c) => c.match(`./audio-off/index/${k}`)).then((r) => (r ? r.json() : null)).catch(() => null) : null))
    .then((j) => { if (j?.clips) INDEX[k] = { ...j, base: `./audio/${meta.dir}/` }; else failed[k] = true; return INDEX[k] || null; })
    .catch(() => { failed[k] = true; return null; }));
}
/** Index prêt (ou définitivement indisponible) ? */
export const indexKnown = (v = mainVoice()) => !!INDEX[kv(v)] || !!failed[kv(v)];
/** Attend l'index d'une voix, au plus `ms` millisecondes */
export function whenIndex(v = mainVoice(), ms = 2500) {
  if (indexKnown(v)) return Promise.resolve(true);
  return Promise.race([loadAudioIndex(v).then(() => true), new Promise((r) => setTimeout(() => r(false), ms))]);
}
export const audioInfo = (v = mainVoice()) => (INDEX[kv(v)] ? { voice: INDEX[kv(v)].voice || "", count: Object.keys(INDEX[kv(v)].clips).length } : null);
/** Voix qui a enregistré cette phrase (la voix demandée en priorité), ou null */
export function clipVoice(t, v = mainVoice()) {
  const id = clipId(t);
  if (INDEX[kv(v)]?.clips?.[id]) return v;
  if (!INDEX[kv(v)] && !failed[kv(v)]) loadAudioIndex(v);
  const o = list().find((x) => x.id !== v && INDEX[kv(x.id)]?.clips?.[id]);
  return o ? o.id : null;
}
export const hasClip = (t, v) => !!clipVoice(t, v);

/* ------------------------------ Lecture ------------------------------ */
let el = null;
const player = () => {
  if (!el) { el = new Audio(); el.preload = "auto"; el.preservesPitch = true; el.webkitPreservesPitch = true; }
  return el;
};
// iPhone : le son doit d'abord être « débloqué » par un geste de l'utilisateur
const SILENT = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";
let unlocked = false;
if (typeof document !== "undefined") {
  const unlock = () => {
    if (unlocked) return;
    const a = player();
    // Une phrase est déjà en cours : le son est débloqué, surtout ne pas l'interrompre
    if (!a.paused) { unlocked = true; return; }
    unlocked = true;
    a.src = SILENT;
    a.play().then(() => { if (a.src === SILENT) a.pause(); }).catch(() => { if (a.src === SILENT) unlocked = false; });
  };
  document.addEventListener("click", unlock, { capture: true, passive: true });
  document.addEventListener("touchend", unlock, { capture: true, passive: true });
  document.addEventListener("keydown", unlock, { capture: true });
}

const urls = new Map();     // voix:id → URL du morceau (les 80 derniers)
const packs = new Map();    // voix:n° de paquet → ArrayBuffer (si le serveur ignore « Range »)
async function clipUrl(v, cid) {
  const ix = INDEX[kv(v)], id = cid, key = `${kv(v)}:${cid}`;
  if (urls.has(key)) return urls.get(key);
  // Palier téléchargé pour le hors-ligne : la phrase est déjà sur l'appareil
  const local = await offlineClip(v, cid);
  if (local) { const u = URL.createObjectURL(local); urls.set(key, u); return u; }
  const [p0, off, len] = ix.clips[id], p = `${kv(v)}:${p0}`;
  const file = ix.base + ix.packs[p0];
  let blob;
  if (packs.has(p)) blob = new Blob([packs.get(p).slice(off, off + len)], { type: "audio/mpeg" });
  else {
    const res = await fetch(file, { headers: { Range: `bytes=${off}-${off + len - 1}` } });
    if (!res.ok) throw new Error("audio");
    if (res.status === 206) blob = new Blob([await res.arrayBuffer()], { type: "audio/mpeg" });
    else { const buf = await res.arrayBuffer(); packs.set(p, buf); blob = new Blob([buf.slice(off, off + len)], { type: "audio/mpeg" }); }
  }
  const url = URL.createObjectURL(blob);
  urls.set(key, url);
  if (urls.size > 80) { const [k, u] = urls.entries().next().value; URL.revokeObjectURL(u); urls.delete(k); }
  return url;
}

/** Prépare à l'avance le son d'une phrase (question suivante) : il démarrera sans attendre */
export function prefetchClip(t, voice) {
  const v = clipVoice(t, voice);
  if (!v) return;
  clipUrl(v, clipId(t)).catch(() => {});
}

/* Volume de la voix (Paramètres › Son), de 0 à 1.
   L'iPhone ignore « audio.volume » : on passe alors par un gain Web Audio. */
export const voiceVolume = () => Math.max(0, Math.min(1, (state.settings?.volume ?? 100) / 100));
const IOS = typeof navigator !== "undefined" && (/iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1));
let actx = null, gain = null;
function applyVolume(a) {
  const v = voiceVolume();
  try { a.volume = v; } catch {}
  if (!IOS) return;
  if (!gain && v >= 0.999) return;                      // volume normal : lecture directe, sans Web Audio
  try {
    if (!gain) {
      actx = new (window.AudioContext || window.webkitAudioContext)();
      gain = actx.createGain();
      actx.createMediaElementSource(a).connect(gain).connect(actx.destination);
    }
    if (actx.state !== "running") actx.resume().catch(() => {});   // « suspended » ou « interrupted » (iPhone, retour d'arrière-plan)
    gain.gain.value = v;
  } catch {}
}

/* --------------------- Hors-ligne : paliers téléchargés --------------------- */
const OFF = "impara-offline-audio";
const offKey = (v, cid) => `./audio-off/${kv(v)}/${cid}`;
let offCache = null;
const offOpen = () => (typeof caches === "undefined" ? Promise.resolve(null) : (offCache ||= caches.open(OFF).catch(() => null)));
async function offlineClip(v, cid) {
  try { const c = await offOpen(); const r = c && (await c.match(offKey(v, cid))); return r ? await r.blob() : null; } catch { return null; }
}
/** Identifiants des phrases enregistrées parmi ces textes, pour une voix */
export async function clipsFor(texts, v = mainVoice()) {
  const ix = await loadAudioIndex(v);
  if (!ix) return [];
  const ids = new Set();
  for (const t of texts) { const id = clipId(t); if (ix.clips[id]) ids.add(id); }
  return [...ids];
}
/**
 * Télécharge des phrases sur l'appareil (Cache Storage), par blocs contigus.
 * @returns {Promise<{n:number, bytes:number}>}
 */
export async function downloadClips(ids, v = mainVoice(), onProgress = () => {}) {
  const ix = await loadAudioIndex(v), c = await offOpen();
  if (!ix || !c) throw new Error("indisponible");
  // Index gardé pour le hors-ligne
  await c.put(`./audio-off/index/${kv(v)}`, new Response(JSON.stringify({ clips: ix.clips, packs: ix.packs, voice: ix.voice }), { headers: { "Content-Type": "application/json" } }));
  const have = new Set((await c.keys()).map((r) => r.url));
  const todo = ids.filter((id) => !have.has(new URL(offKey(v, id), location.href).href)).map((id) => ({ id, p: ix.clips[id][0], off: ix.clips[id][1], len: ix.clips[id][2] }))
    .sort((a, b) => a.p - b.p || a.off - b.off);
  // Regroupe les phrases voisines d'un même fichier (moins de requêtes)
  const chunks = [];
  for (const x of todo) {
    const last = chunks[chunks.length - 1];
    if (last && last.p === x.p && x.off - last.end < 48000 && x.off + x.len - last.start < 1500000) { last.items.push(x); last.end = Math.max(last.end, x.off + x.len); }
    else chunks.push({ p: x.p, start: x.off, end: x.off + x.len, items: [x] });
  }
  let done = ids.length - todo.length, bytes = 0;
  onProgress(done, ids.length);
  for (const ch of chunks) {
    const res = await fetch(ix.base + ix.packs[ch.p], { headers: { Range: `bytes=${ch.start}-${ch.end - 1}` } });
    if (!res.ok) throw new Error("réseau");
    const buf = await res.arrayBuffer(), base = res.status === 206 ? ch.start : 0;
    for (const x of ch.items) {
      const part = buf.slice(x.off - base, x.off - base + x.len);
      await c.put(offKey(v, x.id), new Response(part, { headers: { "Content-Type": "audio/mpeg" } }));
      bytes += x.len; done++;
    }
    onProgress(done, ids.length);
  }
  return { n: ids.length, bytes, size: ids.reduce((n, id) => n + (ix.clips[id]?.[2] || 0), 0) };
}
/** Retire des phrases téléchargées */
export async function removeClips(ids, v = mainVoice()) {
  const c = await offOpen(); if (!c) return;
  await Promise.all(ids.map((id) => c.delete(offKey(v, id))));
}

let token = 0;
/**
 * Joue l'enregistrement d'une phrase.
 * Résout true (lu, ou remplacé entre-temps par une autre phrase), "blocked" (l'appareil
 * refuse le son tant qu'on n'a pas touché l'écran), ou false (pas d'enregistrement / panne).
 */
export async function playClip(t, rate = 1, voice) {
  const v = clipVoice(t, voice);
  if (!v) return false;
  const id = clipId(t);
  const my = ++token;
  try {
    const url = await clipUrl(v, id);
    if (my !== token) return true;              // une autre phrase a été demandée entre-temps
    const a = player();
    a.pause();
    a.src = url;
    a.defaultPlaybackRate = a.playbackRate = Math.max(0.5, Math.min(2, rate));
    applyVolume(a);
    await a.play();
    unlocked = true;
    return true;
  } catch (e) {
    // Lecture interrompue par une autre (bouton « Écouter » touché pendant le chargement,
    // question suivante…) : ce n'est pas une panne, surtout pas de relecture avec la voix de l'appareil
    if (my !== token || e?.name === "AbortError") return true;
    if (e?.name === "NotAllowedError") return "blocked";
    return false;
  }
}
export function stopClip() { token++; try { el?.pause(); } catch {} }
/** Promesse résolue quand l'enregistrement en cours se termine (ou est interrompu) */
export function clipEnd(maxMs = 30000) {
  return new Promise((res) => {
    const a = player();
    if (a.paused && a.currentTime === 0) return res();
    let done = false; const fin = () => { if (done) return; done = true; a.removeEventListener("ended", fin); a.removeEventListener("pause", fin); clearTimeout(t); res(); };
    const t = setTimeout(fin, maxMs);
    a.addEventListener("ended", fin); a.addEventListener("pause", fin);
  });
}

// L'index est petit : on le charge dès l'ouverture (une question d'écoute peut être la toute première page)
if (typeof window !== "undefined") {
  // Seulement la voix choisie, et seulement pour un élève déjà inscrit : l'autre voix
  // (2ᵉ personnage des histoires) et celle d'un nouvel élève se chargent à la première écoute
  if (state.profile) loadAudioIndex(mainVoice());
  // Retour dans l'appli : l'iPhone a pu couper le circuit audio pendant l'arrière-plan
  document.addEventListener("visibilitychange", () => { if (!document.hidden && actx && actx.state !== "running") actx.resume().catch(() => {}); });
}
