/* =====================================================================
   Vue « Histoires » — courts dialogues à lire et à écouter
   - #histoires        : liste (débloquées après une leçon)
   - #histoire-<id>    : l'histoire, ligne par ligne, avec questions
   ===================================================================== */

import { state, commit } from "../core/storage.js";
import { code } from "../core/lang.js";
import { esc, speak, celebrate, ring, speakAndWait, stopSpeaking, emptyState } from "../core/ui.js";
import * as P from "../core/progress.js";
import { getLesson, lvlLabel } from "../data/curriculum.js";
import { levelWantsPinyin } from "../core/pinyin.js";
import { STORIES } from "../data/stories.js";
import { wordsHtml } from "../core/words.js";
import { reportButton, setReportContext } from "../core/report.js";
import { needCss } from "../core/css.js";
await needCss("histoires"); // styles propres à ces écrans, chargés avant l'affichage

const MALE = new Set(["王明", "张伟", "老板", "爸爸", "哥哥", "弟弟", "爷爷", "Marco", "Luca", "Paolo", "Giorgio", "Signor Rossi", "Cameriere", "Barista", "Impiegato", "Selezionatore"]);
const FEMALE = new Set(["Léa", "张伟的妈妈", "小美", "姐姐", "妹妹", "妈妈", "奶奶", "服务员", "Giulia", "Sofia", "Anna", "Dottoressa", "Commessa", "Signora", "Direttrice"]);

const list = () => STORIES[code] || [];
const unlocked = (s) => P.isLessonDone(s.after);
const COLORS = ["#3b82c4", "#c2410c", "#7c3aed", "#0f766e", "#be185d"];

export const storyCount = () => ({ total: list().length, open: list().filter(unlocked).length, done: list().filter((s) => state.stories?.[s.id]?.done).length });

/* =============================== Liste ============================== */
export function renderHistoires(app) {
  app.innerHTML = `
  <a class="back-link" href="#entrainement">← Entraînement</a>
  <header class="page-head"><p class="eyebrow">Lire et écouter</p><h1>📖 Histoires</h1>
    <p class="muted">De courts dialogues avec les mots de vos leçons. Touchez une phrase pour voir sa traduction.</p></header>
  <div class="story-list">
    ${list().map((s) => {
      const ok = unlocked(s), rec = state.stories?.[s.id];
      const lesson = getLesson(s.after);
      return `<a class="story-item ${ok ? "" : "locked"}" ${ok ? `href="#histoire-${s.id}"` : `aria-disabled="true"`}>
        <span class="story-emoji">${ok ? s.emoji : "🔒"}</span>
        <span class="story-txt"><b class="${code === "zh" ? "zh" : ""}">${esc(s.title)} <em class="story-lvl">${esc(lvlLabel(s.level || "A1"))}</em></b>
          ${s.titlePy ? `<small class="py">${esc(s.titlePy)}</small>` : ""}
          <small>${ok ? esc(s.intro) : `Se débloque après la leçon « ${esc(lesson?.title || s.after)} »`}</small></span>
        ${rec?.done ? `<span class="story-done" title="Terminée">${rec.best}/${rec.total} ✓${P.practiceReadyAt(`story:${s.id}`) ? `<small>XP dans ${P.waitLabel(P.practiceReadyAt(`story:${s.id}`))}</small>` : ""}</span>` : ""}
      </a>`;
    }).join("")}
  </div>`;
  return true;
}

/* ============================== Histoire ============================ */
export function renderHistoire(app, id) {
  const story = list().find((s) => s.id === id);
  if (!story || !unlocked(story)) return false;
  const showPy = code === "zh" && levelWantsPinyin(story.level || "A1");
  const people = [...new Set(story.lines.map((l) => l.who).filter(Boolean))];
  const color = (who) => COLORS[people.indexOf(who) % COLORS.length];
  // Voix des personnages (mandarin : Xiaoxiao / Yunxi) ; le narrateur garde la voix choisie
  const voiceOf = (who) => (!who ? null : MALE.has(who) ? "m" : FEMALE.has(who) ? "f" : people.indexOf(who) % 2 ? "alt" : null);
  const totalQ = story.lines.filter((l) => l.q).length;
  let step = 0, score = 0, waiting = false;

  document.body.classList.add("focus-mode");
  app.innerHTML = `
  <section class="story">
    <div class="story-top">
      <button class="btn ghost small" data-quit aria-label="Quitter">✕</button>
      <div class="progress"><span class="story-bar"></span></div>
      ${reportButton()}
    </div>
    <header class="story-head"><span class="story-big">${story.emoji}</span>
      <h1 class="${code === "zh" ? "zh" : ""}">${esc(story.title)}</h1>${story.titlePy ? `<p class="py">${esc(story.titlePy)}</p>` : ""}
      <p class="muted small">${esc(story.intro)}</p></header>
    <div class="story-lines" aria-live="polite"></div>
    <div class="story-foot"><button class="btn primary big" data-next>Commencer</button></div>
  </section>`;

  const box = app.querySelector(".story-lines"), next = app.querySelector("[data-next]");
  const bar = app.querySelector(".story-bar");
  const quit = () => { document.body.classList.remove("focus-mode"); location.hash = "histoires"; };
  app.querySelector("[data-quit]").onclick = quit;

  function lineHtml(l) {
    const zh = code === "zh";
    const body = `<p class="sl-t ${zh ? "zh" : ""}">${wordsHtml(l.t)}</p>
      ${l.py ? `<p class="sl-py ${showPy ? "" : "hidden"}">${esc(l.py)}</p>` : ""}
      <p class="sl-fr hidden">${esc(l.fr)}</p>`;
    if (!l.who) return `<div class="sl narr" tabindex="0"><div class="sl-body">${body}</div><button class="speak" data-say aria-label="Réécouter">🔊</button></div>`;
    return `<div class="sl talk" tabindex="0" style="--who:${color(l.who)}">
      <span class="sl-who">${esc(l.who)}</span>
      <div class="sl-bubble">${body}</div><button class="speak" data-say aria-label="Réécouter">🔊</button></div>`;
  }

  let shown = null;
  setReportContext(() => ({ place: `Histoire · ${story.title}`, audio: shown?.t || "", question: shown?.q ? `${shown.q} — ${(shown.options || []).join(" / ")}` : shown?.fr || "", expected: shown?.q ? shown.options?.[shown.answer] : [shown?.t, shown?.py].filter(Boolean).join(" · ") }));
  function addLine(l) {
    shown = l;
    const div = document.createElement("div");
    div.innerHTML = lineHtml(l);
    const el = div.firstElementChild;
    box.appendChild(el);
    const voice = voiceOf(l.who);
    el.querySelector("[data-say]").onclick = (e) => { e.stopPropagation(); speak(l.t, { force: true, voice }); };
    el.onclick = () => { el.querySelector(".sl-fr").classList.toggle("hidden"); el.querySelector(".sl-py")?.classList.remove("hidden"); };
    speak(l.t, { force: true, voice });
    el.scrollIntoView({ behavior: "smooth", block: "end" });
  }

  function addQuestion(l) {
    shown = l;
    waiting = true;
    next.disabled = true; next.textContent = "Choisissez une réponse";
    const order = l.options.map((_, i) => i).sort(() => Math.random() - 0.5);
    const div = document.createElement("div");
    div.className = "sl-q card";
    div.innerHTML = `<p class="eyebrow">Question</p><p class="sl-qt">${esc(l.q)}</p>
      <div class="options">${order.map((i) => `<button class="option" data-i="${i}"><span>${esc(l.options[i])}</span></button>`).join("")}</div>`;
    box.appendChild(div);
    div.scrollIntoView({ behavior: "smooth", block: "end" });
    div.querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
      const i = +b.dataset.i, ok = i === l.answer;
      if (ok) score++;
      div.querySelectorAll("[data-i]").forEach((x) => {
        x.disabled = true;
        if (+x.dataset.i === l.answer) x.classList.add("correct");
        else if (x === b) x.classList.add("wrong");
      });
      div.insertAdjacentHTML("beforeend", `<p class="sl-res ${ok ? "ok" : "ko"}">${ok ? "✓ Bonne réponse !" : "✗ Pas tout à fait."}</p>`);
      waiting = false;
      next.disabled = false; next.textContent = "Continuer";
      next.focus();
    }));
  }

  function finish() {
    const rec = state.stories?.[story.id];
    const first = !rec?.done;
    const r = P.recordPractice({ label: `Histoire · ${story.title}`, score, total: totalQ, xpPer: 10, key: `story:${story.id}` });
    let bonus = 0;
    if (first) { bonus = 20; P.recordPractice({ label: "", score: 1, total: 0, xpPer: bonus }); }
    commit((s) => { s.stories = { ...(s.stories || {}), [story.id]: { done: true, best: Math.max(rec?.best || 0, score), total: totalQ, date: Date.now() } }; });
    document.body.classList.remove("focus-mode");
    const pct = totalQ ? Math.round((score / totalQ) * 100) : 100;
    const nextStory = list().find((s) => unlocked(s) && !state.stories?.[s.id]?.done);
    app.innerHTML = `
    <section class="results ${pct >= 60 ? "ok" : "ko"}">
      ${ring(pct, 150, 12)}
      <h1>${pct === 100 ? "Tout compris ! 🎉" : pct >= 60 ? "Histoire terminée !" : "Histoire terminée"}</h1>
      <p class="lead">${score} / ${totalQ} questions de compréhension</p>
      <div class="result-chips">${r.capped && !bonus ? `<span class="chip muted-chip">⏳ XP déjà gagnés aujourd'hui</span>` : `<span class="chip" data-xp="${r.xpGained + bonus}">⚡ +${r.xpGained + bonus} XP</span>`}${bonus ? `<span class="chip">📖 Nouvelle histoire lue</span>` : ""}</div>
      <div class="result-actions">
        ${nextStory ? `<a class="btn primary big" href="#histoire-${nextStory.id}">Histoire suivante →</a>` : `<a class="btn primary big" href="#histoires">Toutes les histoires</a>`}
        <a class="btn ghost" href="#histoire-${story.id}" data-reload>Relire</a>
      </div>
    </section>`;
    if (pct === 100) celebrate();
  }

  next.onclick = () => {
    if (waiting) return;
    if (step >= story.lines.length) return finish();
    const l = story.lines[step++];
    bar.style.width = `${Math.round((step / story.lines.length) * 100)}%`;
    if (l.q) addQuestion(l);
    else { addLine(l); next.textContent = step >= story.lines.length ? "Terminer" : "Continuer"; }
  };
  return true;
}

/* ============================ Écoute longue ===========================
   #ecoutes            : les histoires débloquées, à écouter sans le texte
   #ecoute-<id>        : l'histoire entière lue d'une traite (deux voix),
                         puis les questions de compréhension à la fin. */
const listenLines = (s) => s.lines.filter((l) => l.t && !l.q);
const minutes = (s) => Math.max(1, Math.round(listenLines(s).reduce((n, l) => n + l.t.length, 0) / (code === "zh" ? 260 : 900)));

export function renderEcoutes(app) {
  const open = list().filter(unlocked);
  app.innerHTML = `
  <a class="back-link" href="#entrainement">← Entraînement</a>
  <header class="page-head"><p class="eyebrow">Écoute longue</p><h1>🎧 Comprendre à l'oral</h1>
    <p class="muted">Une histoire entière, sans le texte, puis des questions. Mettez des écouteurs et concentrez-vous sur le sens.</p></header>
  ${open.length ? `<div class="story-list">${open.map((s) => {
    const rec = state.listens?.[s.id];
    return `<a class="story-item" href="#ecoute-${s.id}"><span class="story-emoji">${s.emoji}</span>
      <span class="story-txt"><b class="${code === "zh" ? "zh" : ""}">${esc(s.title)} <em class="story-lvl">${esc(lvlLabel(s.level || "A1"))}</em></b>
      <small>≈ ${minutes(s)} min · ${s.lines.filter((l) => l.q).length} questions</small></span>
      ${rec ? `<span class="story-done">${rec.best}/${rec.total} ✓</span>` : ""}</a>`;
  }).join("")}</div>` : emptyState({ mood: "think", title: "Pas encore d'écoute", text: "Les écoutes se débloquent avec les histoires, au fil des leçons.", cta: { href: "#parcours", label: "Continuer le parcours" } })}`;
  return true;
}

export function renderEcoute(app, id) {
  const story = list().find((s) => s.id === id);
  if (!story || !unlocked(story)) return false;
  const people = [...new Set(story.lines.map((l) => l.who).filter(Boolean))];
  const color = (who) => COLORS[people.indexOf(who) % COLORS.length];
  const voiceOf = (who) => (!who ? null : MALE.has(who) ? "m" : FEMALE.has(who) ? "f" : people.indexOf(who) % 2 ? "alt" : null);
  const lines = listenLines(story), qs = story.lines.filter((l) => l.q);
  let playing = false, stop = false, idx = 0, plays = 0;

  document.body.classList.add("focus-mode");
  app.innerHTML = `
  <section class="story listen">
    <div class="story-top"><button class="btn ghost small" data-quit aria-label="Quitter">✕</button><div class="progress"><span class="story-bar"></span></div>${reportButton()}</div>
    <header class="story-head"><span class="story-big">${story.emoji}</span><h1 class="${code === "zh" ? "zh" : ""}">${esc(story.title)}</h1>
      <p class="muted small">${esc(story.intro)}</p></header>
    <div class="ls-stage">
      <div class="ls-wave" aria-hidden="true">${Array.from({ length: 9 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</div>
      <p class="ls-who" aria-live="polite">Prêt ?</p>
      <p class="ls-hint muted small">Pas de texte : écoutez jusqu'au bout, les questions arrivent à la fin.</p>
    </div>
    <div class="story-foot ls-foot">
      <button class="btn primary big" data-play>▶ Écouter l'histoire</button>
      <button class="btn ghost" data-questions hidden>Répondre aux questions →</button>
    </div>
  </section>`;
  const $ = (s) => app.querySelector(s);
  setReportContext(() => ({ place: `Écoute · ${story.title}`, audio: lines[Math.max(0, idx - 1)]?.t || "", question: "", expected: "" }));
  const quit = () => { stop = true; document.body.classList.remove("focus-mode"); location.hash = "ecoutes"; };
  $("[data-quit]").onclick = quit;
  window.addEventListener("hashchange", () => { stop = true; }, { once: true });

  async function play() {
    if (playing) { stop = true; return; }
    playing = true; stop = false; plays++;
    $(".ls-stage").classList.add("on");
    $("[data-play]").textContent = "⏸ Pause";
    for (; idx < lines.length && !stop; idx++) {
      const l = lines[idx];
      $(".ls-who").innerHTML = l.who ? `<span class="ls-chip" style="--who:${color(l.who)}">${esc(l.who)}</span>` : `<span class="ls-chip narr">Narrateur</span>`;
      $(".story-bar").style.width = `${Math.round(((idx + 1) / lines.length) * 100)}%`;
      await speakAndWait(l.t, { voice: voiceOf(l.who) });
      if (!stop) await new Promise((r) => setTimeout(r, 450));
    }
    playing = false;
    $(".ls-stage").classList.remove("on");
    if (idx >= lines.length) {
      idx = 0;
      $(".ls-who").textContent = "Fin de l'histoire";
      $("[data-play]").textContent = "↺ Réécouter";
      $("[data-play]").className = "btn ghost";
      $("[data-questions]").hidden = false; $("[data-questions]").className = "btn primary big";
    } else { $("[data-play]").textContent = "▶ Reprendre"; $(".ls-who").textContent = "En pause"; }
  }
  $("[data-play]").onclick = () => play();
  $("[data-questions]").onclick = () => { stop = true; stopSpeaking(); askAll(); };

  function askAll() {
    let k = 0, score = 0;
    const ask = () => {
      if (k >= qs.length) return done(score);
      const l = qs[k];
      const order = l.options.map((_, i) => i).sort(() => Math.random() - 0.5);
      $(".story-bar").style.width = `${Math.round((k / qs.length) * 100)}%`;
      $(".ls-stage").innerHTML = `<div class="sl-q card"><p class="eyebrow">Question ${k + 1} / ${qs.length}</p><p class="sl-qt">${esc(l.q)}</p>
        <div class="options">${order.map((i) => `<button class="option" data-i="${i}"><span>${esc(l.options[i])}</span></button>`).join("")}</div></div>`;
      $(".ls-foot").innerHTML = `<button class="btn primary big" data-nextq disabled>Continuer</button>`;
      $(".ls-stage").querySelectorAll("[data-i]").forEach((b) => (b.onclick = () => {
        const ok = +b.dataset.i === l.answer; if (ok) score++;
        $(".ls-stage").querySelectorAll("[data-i]").forEach((x) => { x.disabled = true; if (+x.dataset.i === l.answer) x.classList.add("correct"); else if (x === b) x.classList.add("wrong"); });
        $("[data-nextq]").disabled = false; $("[data-nextq]").focus();
      }));
      $("[data-nextq]").onclick = () => { k++; ask(); };
    };
    ask();
  }
  function done(score) {
    document.body.classList.remove("focus-mode");
    const total = qs.length, prev = state.listens?.[story.id];
    const r = P.recordPractice({ label: `Écoute · ${story.title}`, score, total, xpPer: 12, key: `listen:${story.id}` });
    commit((s) => { s.listens = { ...(s.listens || {}), [story.id]: { best: Math.max(prev?.best || 0, score), total, date: Date.now() } }; });
    const pct = total ? Math.round((score / total) * 100) : 100;
    app.innerHTML = `
    <section class="results ${pct >= 60 ? "ok" : "ko"}">
      ${ring(pct, 150, 12)}
      <h1>${pct === 100 ? "Tout compris à l'oral ! 🎉" : pct >= 60 ? "Bonne écoute !" : "L'oreille s'entraîne"}</h1>
      <p class="lead">${score} / ${total} questions · ${plays > 1 ? `écoutée ${plays} fois` : "une seule écoute"}</p>
      <div class="result-chips">${r.capped ? `<span class="chip muted-chip">⏳ XP déjà gagnés aujourd'hui</span>` : `<span class="chip" data-xp="${r.xpGained}">⚡ +${r.xpGained} XP</span>`}</div>
      <div class="result-actions">
        <a class="btn primary big" href="#histoire-${story.id}">Lire l'histoire avec le texte</a>
        <a class="btn ghost" href="#ecoutes">Autres écoutes</a>
      </div>
    </section>`;
    if (pct === 100) celebrate();
  }
  return true;
}
