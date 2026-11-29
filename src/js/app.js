/* =====================================================================
   app.js — Point d'entrée : routeur, en-tête et navigation
   ---------------------------------------------------------------------
   Routage par ancre (#parcours, #lecon-a1-numeri, #quiz-…, #examen-A1)
   → fonctionne sans serveur et reste partageable/bookmarkable.
   ===================================================================== */

import { MOVED_KEY } from "./core/migrate.js";
import { startTimeTracking } from "./core/stats.js";
import { state, subscribe } from "./core/storage.js";
import { streakCount, currentLevel, applyStreakFreeze, syncLessonVocab, takeFreezeNotice } from "./core/progress.js";
import { lvlLabel } from "./data/curriculum.js";
import { $, $$, esc, speak, toast, modal, emptyState } from "./core/ui.js";
import { L, LANGS, code, flagSVG, setLang } from "./core/lang.js";
import { renderParcours } from "./views/parcours.js";
import { updateSide } from "./views/side.js";
import { initCloud, onCloud, isConfigured } from "./core/cloud.js";
import { initSocial, onSocial, badgeCount } from "./core/social.js";
import { initPwa } from "./core/pwa.js";
import { initTheme } from "./core/theme.js";
import { maybeShowStreak } from "./views/streak.js";
import { initRewardFx, igniteFlame } from "./core/reward-fx.js";
import { preloadAllCss } from "./core/css.js";
import { initShortcuts, searchKeys } from "./core/shortcuts.js";
import { frameClass, takeNewUnlocks } from "./core/cosmetics.js";
import { hydrateIcons, watchIcons } from "./core/icons.js";
import { unseenNews, initNews, maybeShowWhatsNew } from "./core/news.js";
import { autoReport } from "./core/report.js"; // + écoute des erreurs JS (rapport automatique)

const app = $("#app");

/* Pages chargées à la demande : seul le parcours fait partie du premier
   téléchargement ; le reste arrive au premier clic (puis en arrière-plan). */
let amisMod = null;
const V = {
  lecon: () => import("./views/lecon.js"),
  quiz: () => import("./views/quiz.js"),
  niveau: () => import("./views/niveau.js"),
  epreuve: () => import("./views/epreuve.js"),
  serie: () => import("./views/serie.js"),
  dash: () => import("./views/dashboard.js"),
  carnet: () => import("./views/carnet.js"),
  fiches: () => import("./views/fiches.js"),
  conj: () => import("./views/conjugaison.js"),
  erreurs: () => import("./views/erreurs.js"),
  profil: () => import("./views/profil.js"),
  onboarding: () => import("./views/onboarding.js"),
  compte: () => import("./views/compte.js"),
  reglages: () => import("./views/reglages.js"),
  amis: () => import("./views/amis.js").then((m) => (amisMod = m)),
  entr: () => import("./views/entrainement.js"),
  hist: () => import("./views/histoires.js"),
  pron: () => import("./views/prononciation.js"),
  dict: () => import("./views/dictee.js"),
  dlg: () => import("./views/dialogues.js"),
  nb: () => import("./views/nombres.js"),
  seance: () => import("./views/seance.js"),
  express: () => import("./views/express.js"),
  search: () => import("./views/recherche.js"),
  dc: () => import("./views/decouvrir.js"),
};
let nav = 0;                       // numéro de navigation : ignore un chargement devenu inutile
const STALE = Symbol("stale");
const lazy = (load, fn) => async (a, m) => { const n = nav; const mod = await load(); return n === nav ? fn(mod, a, m) : STALE; };

/** Table de routage : [motif, rendu, onglet actif] */
const ROUTES = [
  [/^parcours$/, (a) => renderParcours(a), "parcours"],
  [/^tableau$/, lazy(V.dash, (M, a) => M.renderDashboard(a)), "tableau"],
  [/^serie$/, lazy(V.serie, (M, a) => M.renderSerie(a)), "tableau"],
  [/^carnet$/, lazy(V.carnet, (M, a) => M.renderCarnet(a)), "entrainement"],
  [/^erreurs$/, lazy(V.erreurs, (M, a) => M.renderErreurs(a)), "entrainement"],
  [/^profil$/, lazy(V.profil, (M, a) => M.renderProfil(a)), "profil"],
  [/^compte$/, lazy(V.compte, (M, a) => M.renderCompte(a)), "reglages"],
  [/^reglages$/, lazy(V.reglages, (M, a) => M.renderReglages(a)), "reglages"],
  [/^reglages-(\w+)$/, lazy(V.reglages, (M, a, m) => M.renderReglages(a, m[1])), "reglages"],
  [/^reviser$/, lazy(V.carnet, (M, a) => { M.openReview(); return M.renderCarnet(a); }), "entrainement"],
  [/^entrainement$/, lazy(V.entr, (M, a) => M.renderEntrainement(a)), "entrainement"],
  [/^ecoute$/, lazy(V.entr, (M, a) => M.renderEcoute(a)), "entrainement"],
  [/^tons$/, lazy(V.entr, (M, a) => M.renderTons(a)), "entrainement"],
  [/^ordre$/, lazy(V.entr, (M, a) => M.renderOrdre(a)), "entrainement"],
  [/^dialogues$/, lazy(V.dlg, (M, a) => M.renderDialogues(a)), "entrainement"],
  [/^dialogue-(.+)$/, lazy(V.dlg, (M, a, m) => M.renderDialogue(a, m[1])), "entrainement"],
  [/^nombres$/, lazy(V.nb, (M, a) => M.renderNombres(a)), "entrainement"],
  [/^repeter$/, lazy(V.pron, (M, a) => M.renderShadowing(a)), "entrainement"],
  [/^histoires$/, lazy(V.hist, (M, a) => M.renderHistoires(a)), "entrainement"],
  [/^histoire-(.+)$/, lazy(V.hist, (M, a, m) => M.renderHistoire(a, m[1])), "entrainement"],
  [/^ecoutes$/, lazy(V.hist, (M, a) => M.renderEcoutes(a)), "entrainement"],
  [/^ecoute-(.+)$/, lazy(V.hist, (M, a, m) => M.renderEcoute(a, m[1])), "entrainement"],
  [/^prononciation$/, lazy(V.pron, (M, a) => M.renderPrononciation(a)), "entrainement"],
  [/^dictee$/, lazy(V.dict, (M, a) => M.renderDictee(a)), "entrainement"],
  [/^seance$/, lazy(V.seance, (M, a) => M.renderSeance(a)), "parcours"],
  [/^express$/, lazy(V.express, (M, a) => M.renderExpress(a)), "parcours"],
  [/^recherche$/, lazy(V.search, (M, a) => M.renderRecherche(a)), "parcours"],
  [/^trace(?:-(.+))?$/, lazy(V.entr, (M, a, m) => M.renderTrace(a, m[1] && decodeURIComponent(m[1]))), "entrainement"],
  [/^ecriture$/, lazy(V.entr, (M, a) => M.renderEcriture(a)), "entrainement"],
  [/^paires$/, lazy(V.entr, (M, a) => M.renderPaires(a)), "entrainement"],
  [/^fiches$/, lazy(V.fiches, (M, a) => M.renderFiches(a)), "entrainement"],
  [/^conjugaison$/, lazy(V.conj, (M, a) => M.renderConjugaison(a)), "entrainement"],
  [/^amis$/, lazy(V.amis, (M, a) => M.renderAmis(a)), "amis"],
  [/^amis-fil$/, lazy(V.amis, (M, a) => M.renderAmis(a, { tab: "fil" })), "amis"],
  [/^amis-defis$/, lazy(V.amis, (M, a) => M.renderAmis(a, { tab: "defis" })), "amis"],
  [/^ami-(.+)$/, lazy(V.amis, (M, a, m) => M.renderAmi(a, m[1])), "amis"],
  [/^chat-(.+)$/, lazy(V.amis, (M, a, m) => M.renderChat(a, m[1])), "amis"],
  [/^messages$/, lazy(V.amis, (M, a) => M.renderInbox(a)), "amis"],
  [/^defi-(.+)$/, lazy(V.amis, (M, a, m) => M.renderDefi(a, m[1])), "amis"],
  [/^decouvrir$/, lazy(V.dc, (M, a) => M.renderDecouvrir(a)), "decouvrir"],
  [/^joueur-(.+)$/, lazy(V.dc, (M, a, m) => M.renderJoueur(a, decodeURIComponent(m[1]))), "decouvrir"],
  [/^revision$/, lazy(V.quiz, (M, a) => M.renderRevision(a)), "entrainement"],
  [/^personnaliser$/, lazy(V.profil, (M, a) => M.renderPersonnaliser(a)), "profil"],
  [/^ajout-(.+)$/, lazy(V.profil, (M, a, m) => M.renderProfil(a, { invite: decodeURIComponent(m[1]) })), "profil"],
  [/^profil-ajout$/, lazy(V.profil, (M, a) => M.renderProfil(a, { add: true })), "profil"],
  [/^lecon-(.+)$/, lazy(V.lecon, (M, a, m) => M.renderLecon(a, m[1])), "parcours"],
  [/^quiz-(.+)$/, lazy(V.quiz, (M, a, m) => M.renderQuiz(a, m[1])), "parcours"],
  [/^examen-(.+)$/, lazy(V.quiz, (M, a, m) => M.renderExamen(a, m[1])), "parcours"],
  [/^blanc-(.+)$/, lazy(V.quiz, (M, a, m) => M.renderBlanc(a, m[1])), "parcours"],
  [/^epreuve$/, lazy(V.epreuve, (M, a) => M.renderEpreuveHub(a)), "entrainement"],
  [/^epreuve-(.+)$/, lazy(V.epreuve, (M, a, m) => M.renderEpreuve(a, m[1])), "entrainement"],
  [/^test-niveau$/, lazy(V.niveau, (M, a) => M.renderTestNiveau(a)), "parcours"],
  [/^mipalier-(.+)$/, lazy(V.quiz, (M, a, m) => M.renderMiPalier(a, m[1])), "parcours"],
];

/** Petite roue d'attente si une page met du temps à arriver (réseau lent) */
function pending(p) {
  // Squelette de page (silhouette grise) plutôt qu'une roue : l'attente paraît plus courte
  const t = setTimeout(() => { app.innerHTML = `<div class="page-skel" aria-label="Chargement" aria-busy="true">
    <span class="skel skel-title"></span><span class="skel ps-hero"></span>
    ${'<div class="skel-row"><span class="skel skel-av"></span><span class="skel-lines"><span class="skel skel-l1"></span><span class="skel skel-l2"></span></span></div>'.repeat(4)}</div>`; }, 140);
  return p.finally(() => clearTimeout(t));
}

/* ---------- Navigation : sens de la transition et position de défilement ---------- */
const TABS = new Set(["parcours", "entrainement", "tableau", "amis", "profil", "decouvrir"]);
const trail = [];                 // pages visitées (pour savoir si l'on revient en arrière)
const scrollMem = new Map();      // position de défilement de chaque page
let curHash = null;
try { history.scrollRestoration = "manual"; } catch {}
function navDirection(hash) {
  if (curHash !== null) scrollMem.set(curHash, window.scrollY);
  let dir = "fwd";
  if (trail.length > 1 && trail[trail.length - 2] === hash) { trail.pop(); dir = "back"; }
  else if (trail[trail.length - 1] !== hash) trail.push(hash);
  if (trail.length > 40) trail.shift();
  if (TABS.has(hash) && TABS.has(curHash || "")) dir = "tab";
  curHash = hash;
  return dir;
}
const offline = (err) => {
  // En ligne et la page ne se charge pas : c'est un vrai bug (fichier manquant…) → signalement automatique
  if (navigator.onLine) autoReport(err || "Page indisponible", "chargement de page");
  app.innerHTML = `<h1 class="sr-only">Page indisponible</h1>${emptyState({ card: true, mood: "sad", title: "Page indisponible hors connexion",
    text: "Cette page n'a pas encore été téléchargée sur cet appareil. Reconnectez-vous à Internet puis réessayez." })}`;
  // (bouton ajouté sans attribut onclick : compatible avec la politique de sécurité du contenu)
  const retry = document.createElement("button");
  retry.className = "btn primary"; retry.type = "button"; retry.textContent = "Réessayer";
  retry.addEventListener("click", () => location.reload());
  app.querySelector(".empty-box")?.append(retry);
};

async function route() {
  const n = ++nav;
  app._cleanup?.(); app._cleanup = null;           // nettoie un quiz en cours
  if (!location.hash.startsWith("#defi-")) amisMod?.leaveLive(); // quitte un duel en direct
  document.body.classList.remove("focus-mode", "chat-mode");

  const raw = decodeURIComponent(location.hash.slice(1));
  try {
    if (!state.profile && raw === "compte") {          // connexion possible avant l'accueil
      document.body.classList.add("onboarding");
      const M = await pending(V.compte()); if (n !== nav) return;
      M.renderCompte(app);
      return;
    }
    if (!state.profile) {                              // premier lancement
      document.body.classList.add("onboarding"); updateSide("");
      const M = await pending(V.onboarding()); if (n !== nav) return;
      M.renderOnboarding(app, (dest = "parcours") => { document.body.classList.remove("onboarding"); location.hash = dest; route(); });
      return;
    }
  } catch (err) { console.error(err); offline(err); return; }
  document.body.classList.remove("onboarding");

  const hash = decodeURIComponent(location.hash.slice(1)) || "parcours";
  const dir = navDirection(hash);
  for (const [re, render, tab] of ROUTES) {
    const m = hash.match(re);
    if (!m) continue;
    setActiveTab(tab);
    let res;
    const useVT = canViewTransition() && attemptVT;
    for (let attempt = 0; ; attempt++) {
      try {
        if (useVT && attempt === 0) res = await withViewTransition(dir, () => render(app, m), hash);
        else { res = render(app, m); if (res instanceof Promise) res = await pending(res); }
        break;
      } catch (err) {
        if (n !== nav) return;
        console.error(err);
        // Safari : un module peut être rendu avant d'avoir fini de s'initialiser → on réessaie une fois
        if (attempt === 0 && err instanceof TypeError && !/import|fetch|load/i.test(err.message)) { await new Promise((r) => setTimeout(r, 150)); if (n !== nav) return; continue; }
        // Mise à jour publiée pendant la visite : les anciens morceaux n'existent plus → on recharge une fois
        if (navigator.onLine && /dynamically imported module|Importing a module script failed|error loading dynamically/i.test(err.message)) {
          let last = 0; try { last = +sessionStorage.getItem("impara.reloadAt") || 0; } catch {}
          if (Date.now() - last > 60000) { try { sessionStorage.setItem("impara.reloadAt", String(Date.now())); } catch {} location.reload(); return; }
        }
        offline(err); return;
      }
    }
    if (res === STALE || n !== nav) return;
    if (res === false) {                             // contenu verrouillé ou introuvable
      toast("🔒 Cette étape n'est pas encore débloquée", "warn");
      location.hash = "parcours";
      return;
    }
    updateSide(hash);                                // panneau « Ma journée » (grand écran)
    if (!useVT) {
      app.classList.remove("page-in", "page-fwd", "page-back", "page-tab"); void app.offsetWidth;
      app.classList.add("page-in", `page-${dir}`); // glisse vers la gauche en avançant, vers la droite en revenant
      restoreScroll(hash, dir);
    }
    app.focus({ preventScroll: true });
    return;
  }
  location.hash = "parcours";                        // route inconnue
}

/* ---------- Transitions entre pages (View Transitions API) ----------
   L'en-tête et la barre d'onglets restent en place ; seul le contenu glisse
   (vers la gauche en avançant, vers la droite en revenant, fondu entre onglets).
   Une leçon s'ouvre en « agrandissant » son nœud du parcours. Repli : l'ancienne
   animation CSS (Firefox, anciens Safari, « réduire les animations »). */
let attemptVT = false;                             // jamais au tout premier affichage
const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.classList.contains("reduce-motion");
const canViewTransition = () => typeof document.startViewTransition === "function" && !reduceMotion() && !document.hidden;
function restoreScroll(hash, dir) {
  // En revenant : on retrouve l'endroit où l'on était ; sinon, haut de page
  // (saut immédiat : le défilement « doux » de la page ne doit pas s'appliquer ici)
  const y = dir === "back" ? scrollMem.get(hash) || 0 : 0;
  const root = document.documentElement, prev = root.style.scrollBehavior;
  const jump = () => { root.style.scrollBehavior = "auto"; window.scrollTo(0, y); root.style.scrollBehavior = prev; };
  jump();
  if (y) requestAnimationFrame(jump);
}
async function withViewTransition(dir, doRender, hash) {
  document.documentElement.dataset.vt = dir;
  let result, settled = false, pend = null;
  const ok = () => settled && result !== false && result !== STALE;
  const t = document.startViewTransition(async () => {
    const r = doRender();
    if (r instanceof Promise) {
      // Page encore à télécharger : on n'immobilise pas l'écran plus de 0,6 s
      pend = pending(r).then((v) => { result = v; settled = true; });
      await Promise.race([pend, new Promise((done) => setTimeout(done, 600))]);
    } else { result = r; settled = true; }
    if (ok()) restoreScroll(hash, dir);
  });
  t.ready.catch(() => {}); t.finished.catch(() => {});
  await t.updateCallbackDone;
  if (!settled && pend) { await pend; if (ok()) restoreScroll(hash, dir); }   // chargement lent : fin sans animation
  return result;
}
// Leçon ouverte depuis la carte : son nœud devient l'icône de la leçon
document.addEventListener("click", (e) => {
  // (le nœud ouvre d'abord sa bulle ; c'est le bouton de la bulle qui mène à la leçon)
  const a = e.target.closest?.('.node-pop a[href^="#lecon-"], a.node[href^="#lecon-"]:not([data-pop-title])');
  if (!a || !canViewTransition()) return;
  document.querySelectorAll(".vt-hero").forEach((x) => x.classList.remove("vt-hero"));
  const node = a.classList.contains("node") ? a : document.querySelector(`a.node[href="${a.getAttribute("href")}"]`);
  node?.querySelector(".node-icon")?.classList.add("vt-hero");
}, true);

function setActiveTab(tab) {
  $$("[data-tab]").forEach((a) => a.classList.toggle("active", a.dataset.tab === tab));
}

/** Met à jour les compteurs de l'en-tête (appelé à chaque sauvegarde) */
let wasLit = null;
function renderHeader() {
  const p = state.profile;
  const streak = streakCount();
  $("#hdr-streak").textContent = streak;
  // Flamme grise tant qu'aucune activité aujourd'hui
  const d = new Date(), today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const lit = state.streak.last === today;
  $("#hdr-streak-pill").classList.toggle("lit", lit);
  // Première activité du jour : la flamme s'allume (pas au chargement)
  if (lit && wasLit === false) igniteFlame();
  wasLit = lit;
  $("#hdr-streak-pill").title = lit ? `Série de ${streak} jour(s) : bravo, objectif du jour lancé !` : streak ? `Série de ${streak} jour(s) : faites un exercice aujourd'hui pour la prolonger` : "Faites un exercice pour démarrer une série";
  $("#hdr-xp").textContent = lvlLabel(currentLevel());
  $$(".hdr-avatar").forEach((el) => { el.textContent = p?.avatar || "👤"; el.style.setProperty("--me", p?.color || ""); el.className = `hdr-avatar ${frameClass(p?.frame)}`; });
  const n = Object.keys(state.errors).length;
  $$(".err-badge:not(.social-badge)").forEach((b) => { b.textContent = n > 99 ? "99+" : n; b.hidden = !n; });
  renderSocialBadge();
}

/** Pastille de l'onglet Amis : demandes, messages non lus, défis à jouer */
function renderSocialBadge() {
  // Pastille « nouveautés » sur la roue des paramètres
  $$(".news-dot").forEach((d) => (d.hidden = !unseenNews()));
  $$("[data-tab=amis]").forEach((a) => (a.hidden = !isConfigured()));
  $$("[data-tab=decouvrir]").forEach((a) => (a.hidden = !isConfigured() || !state.settings.discoverTab));
  const n = badgeCount();
  $$(".social-badge").forEach((b) => { b.textContent = n > 9 ? "9+" : n; b.hidden = !n; });
}

/** Roue ⚙️ des réglages : un petit point signale l'état de la synchronisation */
const SYNC_LABELS = { off: "", guest: "Non connecté", syncing: "Synchronisation…", synced: "Synchronisé", offline: "Hors ligne", error: "Problème de synchronisation" };
function renderCloud(i) {
  const gear = $("#hdr-gear"), dot = gear.querySelector(".sync-dot");
  const label = isConfigured() ? SYNC_LABELS[i.status] || "" : "";
  gear.title = label ? `Réglages · ${label}${i.user ? " · " + i.user.email : ""}` : "Réglages";
  gear.setAttribute("aria-label", gear.title);
  dot.hidden = !isConfigured() || i.status === "synced" || i.status === "off";
  dot.className = `sync-dot dot-${i.status}`;
}

/* ---------------------- Sélecteur de langue ------------------------ */
function initLangSwitch() {
  const btn = $("#lang-btn"), menu = $("#lang-menu");
  $("#brand-flag").innerHTML = flagSVG(code);
  $("#brand-name").textContent = L.label;
  menu.innerHTML = `
    <p class="lang-menu-title">Je veux apprendre…</p>
    ${Object.values(LANGS).map((l) => `
      <button role="menuitemradio" aria-checked="${l.code === code}" class="lang-item ${l.code === code ? "on" : ""}" data-lang="${l.code}">
        <span class="flag">${flagSVG(l.code)}</span>
        <span class="lang-txt"><b>${esc(l.label)}</b><small>${esc(l.native)} · ${esc(l.brand)}</small></span>
        <span class="check">${l.code === code ? "✓" : ""}</span>
      </button>`).join("")}
    <p class="lang-menu-note">Chaque langue garde sa propre progression.</p>`;

  const open = (v) => { menu.hidden = !v; btn.setAttribute("aria-expanded", String(v)); if (v) menu.querySelector(".lang-item.on")?.focus(); };
  btn.onclick = (e) => { e.stopPropagation(); open(menu.hidden); };
  menu.onclick = (e) => {
    const item = e.target.closest("[data-lang]");
    if (!item) return;
    if (item.dataset.lang === code) return open(false);
    setLang(item.dataset.lang);
  };
  document.addEventListener("click", (e) => { if (!menu.hidden && !e.target.closest(".lang-switch")) open(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { open(false); btn.focus(); } });
}

/* -------------------- Délégation d'événements globale -------------- */
document.addEventListener("click", (e) => {
  const sp = e.target.closest("[data-speak]");
  if (sp) { e.preventDefault(); speak(sp.dataset.speak, { slow: "slow" in sp.dataset }); return; }

  const sc = e.target.closest("[data-scroll]");
  if (sc) { e.preventDefault(); document.getElementById(sc.dataset.scroll)?.scrollIntoView({ behavior: "smooth", block: "start" }); return; }

  const link = e.target.closest("a[href^='#']");
  if (link?.getAttribute("aria-disabled") === "true") { e.preventDefault(); toast("🔒 Terminez les étapes précédentes pour débloquer celle-ci", "warn"); return; }
  // Lien vers la page courante (ex. « Réessayer ») : on force le rendu
  if (link && link.getAttribute("href") === location.hash) { e.preventDefault(); route(); }
});

window.addEventListener("hashchange", route);

/* ---------- Appli installée : glisser depuis le bord gauche pour revenir ---------- */
const standalone = matchMedia?.("(display-mode: standalone)").matches || navigator.standalone;
if (standalone) {
  let sx = 0, sy = 0, track = false;
  addEventListener("touchstart", (e) => { const t = e.touches[0]; track = t.clientX < 22 && !document.body.classList.contains("focus-mode") && !document.documentElement.classList.contains("modal-open"); sx = t.clientX; sy = t.clientY; }, { passive: true });
  addEventListener("touchend", (e) => {
    if (!track) return; track = false;
    const t = e.changedTouches[0], dx = t.clientX - sx, dy = Math.abs(t.clientY - sy);
    if (dx > 70 && dy < 60 && trail.length > 1) history.back();
  }, { passive: true });
}

/* ---------- Clavier du téléphone : le bouton du quiz reste visible au-dessus ---------- */
if (window.visualViewport) {
  const kb = () => {
    const v = visualViewport, h = Math.max(0, Math.round(innerHeight - v.height - v.offsetTop));
    document.documentElement.style.setProperty("--kb", `${h > 80 ? h : 0}px`);
  };
  visualViewport.addEventListener("resize", kb); visualViewport.addEventListener("scroll", kb);
}
initLangSwitch();
onCloud((i) => {
  renderCloud(i);
  // Rafraîchit la page « Compte » si elle est affichée
  if (location.hash === "#compte" && !document.querySelector(".auth-form")) V.compte().then((M) => location.hash === "#compte" && M.renderCompte(app)).catch(() => {});
  // Pages sociales ouvertes avant la fin de la connexion (lien, notification) : on les réaffiche
  if (/^#(amis|ami-|chat-|defi-|ajout-|profil)/.test(location.hash) && i.user && !document.body.classList.contains("focus-mode") && !document.body.classList.contains("chat-mode")
      && !document.querySelector(".s-page, .auth-form, .s-defi-intro, .s-defi-res, .pf, .fp") ) route();
  else if (location.hash === "#profil" && !document.querySelector(".modal") && !document.body.classList.contains("focus-mode")) route();
});
// Progression récupérée depuis un autre appareil : on réaffiche (sauf pendant un quiz)
window.addEventListener("impara:remote-update", () => { if (!document.body.classList.contains("focus-mode")) route(); });
hydrateIcons();
// Hauteur de l'en-tête (pour les barres collantes sous l'en-tête)
const setHdr = () => document.documentElement.style.setProperty("--hdr-h", `${document.querySelector(".topbar")?.offsetHeight || 60}px`);
setHdr(); addEventListener("resize", setHdr);
initTheme();
initPwa();
initCloud();
initNews();
setTimeout(() => maybeShowWhatsNew({ modal, esc }), 2500);
watchIcons(document.body); // emojis d'interface → icônes dessinées
initSocial();
onSocial(renderSocialBadge);
subscribe(renderHeader);
// Écran de série : dès qu'on sort d'un quiz / d'une conversation (vérifié régulièrement)
subscribe(() => setTimeout(maybeShowStreak, 900));

/* Cadres et bannières : annonce des nouveautés débloquées */
let unlockTimer = null;
const checkUnlocks = () => {
  clearTimeout(unlockTimer);
  unlockTimer = setTimeout(() => {
    if (!state.profile) return;
    takeNewUnlocks().slice(0, 3).forEach((x, i) => setTimeout(() =>
      toast(`🎁 ${x.kind === "cadre" ? "Nouveau cadre" : x.kind === "avatar" ? `Nouvel avatar ${x.id}` : "Nouveau fond de bannière"} débloqué : ${x.name} ! Touchez pour l'essayer`, "ok", { href: "personnaliser", ms: 4500 }), 600 + i * 1800));
  }, 1500);
};
subscribe(checkUnlocks);
// Gel de série : un seul jour manqué → la série est sauvée automatiquement
try {
  if (localStorage.getItem(MOVED_KEY)) {
    localStorage.removeItem(MOVED_KEY);
    setTimeout(() => toast("🏠 Impara a déménagé : impara-app.github.io. Votre progression a suivi ! Si l'appli était sur l'écran d'accueil, réinstallez-la depuis cette page, et réactivez les notifications dans Paramètres.", "ok", { ms: 12000 }), 1200);
  }
} catch {}
if (state.profile) { const nw = syncLessonVocab(); if (nw) setTimeout(() => toast(`📒 ${nw} nouveau${nw > 1 ? "x" : ""} mot${nw > 1 ? "s" : ""} ajouté${nw > 1 ? "s" : ""} à vos mots depuis vos leçons validées`, "ok", { ms: 4500 }), 2500); }
if (state.profile && applyStreakFreeze()) setTimeout(() => { const n = takeFreezeNotice(); if (n) toast(`🧊 Un gel de série a sauvé vos ${n.count} jours ! Il vous en reste ${n.left}.`, "ok", { ms: 5000 }); }, 1500);
setInterval(maybeShowStreak, 1500);
renderHeader();
initRewardFx();
initShortcuts();
// Le raccourci de recherche, rappelé au survol de la loupe (ordinateur)
document.getElementById("hdr-search")?.setAttribute("title", `Rechercher un mot, une leçon, une fiche (${searchKeys()})`);
route().finally(() => {
  attemptVT = true;
  // Styles des autres écrans : préchargés quand l'appli est au repos (F3)
  (window.requestIdleCallback || ((f) => setTimeout(f, 1500)))(() => preloadAllCss(), { timeout: 4000 });
});
startTimeTracking();
// Une fois l'appli affichée, on télécharge discrètement les autres pages
// (navigation instantanée ensuite, et disponibles hors connexion).
const prefetch = () => Object.values(V).forEach((load, i) => setTimeout(() => load().catch(() => {}), i * 120));
setTimeout(() => ("requestIdleCallback" in window ? requestIdleCallback(prefetch, { timeout: 4000 }) : prefetch()), 2500);
// Écran de lancement : visible au moins ~0,7 s, puis fondu
(() => {
  const sp = document.getElementById("splash");
  if (!sp) return;
  setTimeout(() => { sp.classList.add("out"); setTimeout(() => sp.remove(), 500); }, Math.max(150, 700 - performance.now()));
})();
