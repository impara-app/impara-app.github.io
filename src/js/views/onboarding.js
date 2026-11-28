/* =====================================================================
   onboarding.js — Accueil des nouveaux (D3)
   1. Trois écrans de présentation (langue, comment ça marche, à plusieurs)
   2. Un mini-quiz d'essai de 3 questions, sans compte ni progression
   3. Le formulaire : pseudo, avatar, objectif, niveau
   On peut passer directement au formulaire à tout moment. L'étape en cours
   est gardée le temps de la session (changer de langue recharge la page).
   ===================================================================== */
import { commit } from "../core/storage.js";
import { esc, AVATARS, toast, shuffle } from "../core/ui.js";
import { L, LANGS, code, flagSVG, setLang } from "../core/lang.js";
import { isConfigured } from "../core/cloud.js";
import { mascot } from "../core/mascot.js";
import { icon } from "../core/icons.js";
import { sfx, haptic } from "../core/fx.js";
import { GOALS } from "../core/progress.js";
import { LEVELS } from "../data/curriculum.js";

const KEY = "impara.onboard";
const load = () => { try { return JSON.parse(sessionStorage.getItem(KEY)) || {}; } catch { return {}; } };
const save = (o) => { try { sessionStorage.setItem(KEY, JSON.stringify(o)); } catch {} };

/** Les trois écrans de présentation */
function slides() {
  const app = code === "zh" ? "Xuéxí" : "Impara";
  const row = (ico, title, text) => `<li><span class="ob-ico" aria-hidden="true">${icon(ico, { size: 22, stroke: 2.3 })}</span><span><b>${title}</b><small>${text}</small></span></li>`;
  return [
    { mood: "happy", html: `
      <p class="eyebrow">${L.onboardEyebrow}</p>
      <h1>${L.onboardTitle}<br><em>de zéro à la maîtrise.</em></h1>
      <p class="lead">${L.onboardLead}</p>
      <div class="lang-pick" role="group" aria-label="Langue à apprendre">
        ${Object.values(LANGS).map((l) => `<button type="button" class="lang-chip ${l.code === code ? "on" : ""}" data-lang="${l.code}" aria-pressed="${l.code === code}">
          <span class="flag">${flagSVG(l.code)}</span>${l.label}</button>`).join("")}
      </div>` },
    { mood: "think", html: `
      <h2>Comment ça marche</h2>
      <ul class="ob-list">
        ${row("book", "Des leçons de 5 minutes", "Une règle claire, des exemples, puis un quiz corrigé tout de suite.")}
        ${row("volume", "Une vraie voix", code === "zh" ? "Chaque mot et chaque phrase prononcés, avec les tons." : "Chaque mot et chaque phrase prononcés par une voix italienne.")}
        ${row("layers", "Des révisions au bon moment", "Vos mots reviennent juste avant d'être oubliés.")}
      </ul>` },
    { mood: "cheer", html: `
      <h2>Plus motivant à plusieurs</h2>
      <ul class="ob-list">
        ${row("flame", "Une série à garder", "Un exercice par jour suffit pour la prolonger.")}
        ${row("target", "Des quêtes et un coffre", "Trois petits objectifs chaque jour, avec une récompense.")}
        ${row("trophy", "Des défis entre amis", "Un classement de la semaine et des duels en direct.")}
      </ul>
      <p class="muted small">${app} est gratuit, sans publicité.</p>` },
  ];
}

/** Trois questions d'essai : le sens de mots de la 2e leçon (salutations) */
function trialQuestions() {
  const lesson = LEVELS[0].lessons[1] || LEVELS[0].lessons[0];
  const vocab = (lesson.vocab || []).map((v) => (v.length === 3 ? v : [v[0], "", v[1]]));
  return [0, 3, 2].filter((i) => vocab[i]).slice(0, 3).map((i) => {
    const [w, py, fr] = vocab[i];
    // Pas de faux choix qui veuille dire presque la même chose (« bonjour » / « bonjour (neutre) »)
    const words = (t) => t.toLowerCase().replace(/\([^)]*\)/g, " ").split(/[^\p{L}']+/u).filter((x) => x.length > 2);
    const mine = new Set(words(fr));
    const others = shuffle(vocab.filter((v, k) => k !== i && !words(v[2]).some((x) => mine.has(x)))).slice(0, 3).map((v) => v[2]);
    const options = shuffle([fr, ...others]);
    return { w, py, fr, options, answer: options.indexOf(fr) };
  });
}

export function renderOnboarding(app, onDone) {
  const st = load();
  let step = st.step || "intro", slide = Math.min(st.slide || 0, 2);
  let trial = null, qi = 0, score = 0;
  const go = (s, extra = {}) => { step = s; Object.assign(st, { step: s, ...extra }); save(st); paint(); };

  function paint() {
    if (step === "form") return paintForm();
    if (step === "try") return paintTry();
    const S = slides(), s = S[slide], last = slide === S.length - 1;
    app.innerHTML = `
    <section class="onboard ob" aria-roledescription="présentation">
      <div class="ob-top">
        ${slide ? `<button type="button" class="ob-back" data-prev aria-label="Écran précédent">${icon("back", { size: 22 })}</button>` : "<span></span>"}
        <button type="button" class="ob-skip" data-skip>Passer</button>
      </div>
      <div class="ob-slide" data-k="${slide}" aria-live="polite">
        <span class="ob-mascot" aria-hidden="true">${mascot(s.mood, { size: 120 })}</span>
        ${s.html}
      </div>
      <div class="ob-dots" role="tablist" aria-label="Écrans de présentation">${S.map((_, k) => `<button type="button" role="tab" aria-selected="${k === slide}" aria-label="Écran ${k + 1} sur ${S.length}" class="${k === slide ? "on" : ""}" data-dot="${k}"></button>`).join("")}</div>
      <div class="ob-actions">
        ${last ? `<button type="button" class="btn primary big" data-try>Essayer 3 questions</button>
          <button type="button" class="btn ghost" data-skip>Créer mon profil directement</button>`
        : `<button type="button" class="btn primary big" data-next>Suivant</button>`}
        ${slide === 0 && isConfigured() ? `<p class="small center">Déjà un compte ? <a href="#compte">Se connecter</a></p>` : ""}
      </div>
    </section>`;
    const move = (k) => { if (k < 0 || k > 2 || k === slide) return; slide = k; st.slide = k; save(st); paint(); app.querySelector("[data-next], [data-try]")?.focus({ preventScroll: true }); };
    app.querySelectorAll("[data-lang]").forEach((b) => b.addEventListener("click", () => { if (b.dataset.lang !== code) { st.slide = 0; save(st); setLang(b.dataset.lang); } }));
    app.querySelector("[data-next]")?.addEventListener("click", () => move(slide + 1));
    app.querySelector("[data-prev]")?.addEventListener("click", () => move(slide - 1));
    app.querySelectorAll("[data-dot]").forEach((b) => b.addEventListener("click", () => move(+b.dataset.dot)));
    app.querySelectorAll("[data-skip]").forEach((b) => b.addEventListener("click", () => go("form")));
    app.querySelector("[data-try]")?.addEventListener("click", () => { trial = trialQuestions(); qi = 0; score = 0; go("try"); });
    // Balayage gauche / droite sur téléphone, flèches au clavier
    const box = app.querySelector(".ob-slide");
    let x0 = null;
    box.addEventListener("pointerdown", (e) => { x0 = e.clientX; });
    box.addEventListener("pointerup", (e) => { if (x0 == null) return; const dx = e.clientX - x0; x0 = null; if (Math.abs(dx) > 50) move(slide + (dx < 0 ? 1 : -1)); });
    app.querySelector(".ob").addEventListener("keydown", (e) => {
      if (e.target.closest("input")) return;
      if (e.key === "ArrowRight") move(slide + 1); else if (e.key === "ArrowLeft") move(slide - 1);
    });
  }

  function paintTry() {
    if (!trial) { trial = trialQuestions(); qi = 0; score = 0; }
    if (qi >= trial.length) {
      const all = score === trial.length;
      app.innerHTML = `
      <section class="onboard ob">
        <div class="ob-slide">
          <span class="ob-mascot" aria-hidden="true">${mascot(all ? "cheer" : "happy", { size: 120 })}</span>
          <h2>${all ? "Sans faute !" : score ? `${score} sur ${trial.length}, bien joué !` : "C'est un début !"}</h2>
          <p class="lead">${all ? "Vous avez l'oreille. " : ""}C'est exactement comme ça que ça se passe : de courtes questions, corrigées tout de suite. Créez votre profil pour garder vos progrès.</p>
        </div>
        <div class="ob-actions"><button type="button" class="btn primary big" data-form>Créer mon profil</button></div>
      </section>`;
      sfx(all ? "win" : "good");
      app.querySelector("[data-form]").addEventListener("click", () => go("form", { trialScore: score }));
      app.querySelector("[data-form]").focus({ preventScroll: true });
      return;
    }
    const q = trial[qi];
    app.innerHTML = `
    <section class="onboard ob ob-try">
      <div class="ob-top"><span class="ob-count">Question ${qi + 1} sur ${trial.length}</span><button type="button" class="ob-skip" data-skip>Passer</button></div>
      <div class="ob-bar" aria-hidden="true"><span style="width:${(qi / trial.length) * 100}%"></span></div>
      <h2 class="ob-q">Que veut dire…</h2>
      <p class="ob-word"><b class="${L.wordClass}" lang="${code === "zh" ? "zh-CN" : "it"}">${esc(q.w)}</b>${q.py ? `<small class="py">${esc(q.py)}</small>` : ""}</p>
      <div class="ob-opts" role="group" aria-label="Réponses">${q.options.map((o, k) => `<button type="button" class="option" data-k="${k}">${esc(o)}</button>`).join("")}</div>
      <p class="ob-fb" role="status" aria-live="polite"></p>
      <div class="ob-actions"><button type="button" class="btn primary big" data-next hidden>${qi === trial.length - 1 ? "Voir mon résultat" : "Question suivante"}</button></div>
    </section>`;
    app.querySelector("[data-skip]").addEventListener("click", () => go("form"));
    const next = app.querySelector("[data-next]");
    app.querySelectorAll("[data-k]").forEach((b) => b.addEventListener("click", () => {
      const ok = +b.dataset.k === q.answer;
      if (ok) score++;
      app.querySelectorAll("[data-k]").forEach((x) => { x.disabled = true; if (+x.dataset.k === q.answer) x.classList.add("correct"); });
      if (!ok) b.classList.add("wrong");
      sfx(ok ? "good" : "bad"); haptic(ok ? 20 : [30, 40, 30]);
      app.querySelector(".ob-fb").innerHTML = ok ? `<b class="ok">Bravo !</b> « ${esc(q.w)} » = ${esc(q.fr)}` : `<b class="ko">Presque.</b> « ${esc(q.w)} » veut dire <b>${esc(q.fr)}</b>.`;
      next.hidden = false; next.focus({ preventScroll: true });
    }));
    next.addEventListener("click", () => { qi++; paintTry(); });
  }

  function paintForm() {
    let avatar = AVATARS[0], goal = 50, lvl = "zero";
    app.innerHTML = `
    <section class="onboard">
      <span class="ob-mascot small" aria-hidden="true">${mascot("happy", { size: 84 })}</span>
      <h1 class="ob-form-title">Votre profil</h1>
      <p class="lead">Quelques secondes, et c'est parti pour votre première leçon.</p>
      <form class="card onboard-form">
        <label class="field"><span>Votre pseudo</span>
          <input name="pseudo" required maxlength="20" placeholder="${L.namePh}" autocomplete="nickname"></label>
        <fieldset class="field"><legend>Choisissez un avatar</legend>
          <div class="avatar-grid">${AVATARS.map((a, i) => `<button type="button" class="avatar-opt ${i === 0 ? "on" : ""}" data-a="${a}" aria-label="Avatar ${a}" aria-pressed="${i === 0}">${a}</button>`).join("")}</div>
        </fieldset>
        <fieldset class="field"><legend>Objectif quotidien</legend>
          <div class="seg wide">${GOALS.map(([v, l]) => `<button type="button" data-g="${v}" class="${v === goal ? "on" : ""}" aria-pressed="${v === goal}">${l}<small>${v} XP/jour</small></button>`).join("")}</div>
        </fieldset>
        <fieldset class="field"><legend>Votre niveau en ${L.label.toLowerCase()}</legend>
          <div class="seg wide">
            <button type="button" data-lvl="zero" class="on" aria-pressed="true">Je débute<small>on commence au début</small></button>
            <button type="button" data-lvl="test" aria-pressed="false">J'ai des bases<small>test de niveau · 5 min</small></button>
          </div>
        </fieldset>
        <button class="btn primary big" type="submit">${L.start}</button>
        <p class="small center ob-links"><button type="button" class="linklike" data-intro>Revoir la présentation</button>${isConfigured() ? ` · Déjà un compte ? <a href="#compte">Se connecter</a>` : ""}</p>
      </form>
    </section>`;
    const form = app.querySelector("form");
    const pick = (sel, b) => form.querySelectorAll(sel).forEach((x) => { x.classList.toggle("on", x === b); x.setAttribute("aria-pressed", String(x === b)); });
    form.querySelectorAll("[data-a]").forEach((b) => b.addEventListener("click", () => {
      if (b.dataset.lock) return toast(`🔒 ${b.dataset.lock}`, "warn");
      avatar = b.dataset.a; pick("[data-a]", b);
    }));
    form.querySelectorAll("[data-g]").forEach((b) => b.addEventListener("click", () => { goal = +b.dataset.g; pick("[data-g]", b); }));
    form.querySelectorAll("[data-lvl]").forEach((b) => b.addEventListener("click", () => { lvl = b.dataset.lvl; pick("[data-lvl]", b); }));
    form.querySelector("[data-intro]").addEventListener("click", () => { slide = 0; go("intro", { slide: 0 }); });
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const pseudo = form.pseudo.value.trim();
      if (!pseudo) return form.pseudo.focus();
      commit((s) => { s.profile = { pseudo, avatar, dailyGoal: goal, createdAt: Date.now() }; });
      try { sessionStorage.removeItem(KEY); } catch {}
      onDone(lvl === "test" ? "test-niveau" : `lecon-${LEVELS[0].lessons[0].id}`); // on enchaîne directement sur la 1re leçon
    });
    setTimeout(() => form.pseudo.focus({ preventScroll: true }), 50);
  }

  paint();
}
