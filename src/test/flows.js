// Parcours fonctionnels de bout en bout : node flows.js [it|zh] [largeur]
// Chaque test clique vraiment dans l'appli et vérifie le résultat attendu.
const { browser, newPage, go: go0, URL } = require("./lib");
const go = async (p, h, w) => { await dismiss(p); await go0(p, h, w); };

const lang = process.argv[2] || "it", width = +(process.argv[3] || 390);
const results = [];
async function test(name, fn) {
  try { await fn(); results.push(["✓", name]); } catch (e) {
    results.push(["✗", name, String(e.message || e).split("\n")[0].slice(0, 180)]);
    if (global.__page) await global.__page.screenshot({ path: `${process.env.FAIL_DIR || "/tmp"}/fail-${results.length}.png` }).catch(() => {});
  }
}
const assert = (c, m) => { if (!c) throw new Error(m); };

/** Ferme les écrans de célébration (série du jour, palier…) qui peuvent s'afficher après un exercice */
async function dismiss(p) {
  for (let k = 0; k < 3; k++) {
    const b = await p.$(".ss-go, .lu-go, [data-celebrate-close], .modal [data-value='']");
    if (!b) return;
    await b.click({ force: true }).catch(() => {}); await p.waitForTimeout(700);
  }
}
/** Donne une réponse (pas forcément juste) à la question affichée, quel que soit son type */
async function answerOnce(p) {
  const opt = await p.$(".q-area .option:not([disabled]), .q-area .tone-opt");
  if (opt) return opt.click({ force: true });
  if (await p.$(".q-area .match")) {
    const n = (await p.$$(".q-area [data-side=L]")).length;
    for (let i = 0; i < n; i++) {
      await p.click(`.q-area [data-side=L][data-i="${i}"]`, { force: true }).catch(() => {});
      await p.click(`.q-area [data-side=R][data-i="${i}"]`, { force: true }).catch(() => {});
      await p.waitForTimeout(120);
    }
    return;
  }
  if (await p.$(".q-area .ord-bank")) {
    for (let k = 0; k < 20; k++) { const t = await p.$(".q-area .ord-bank .ord-tile"); if (!t) break; await t.click({ force: true }); await p.waitForTimeout(60); }
    return;
  }
  if (await p.$(".q-area input, .q-area textarea")) return p.fill(".q-area input, .q-area textarea", "x").catch(() => {});
}
/** Répond à toutes les questions d'un quiz (premier choix / texte) jusqu'à l'écran de résultat */
async function finishQuiz(p, max = 60) {
  for (let k = 0; k < max; k++) {
    if (await p.$(".results")) { await p.waitForTimeout(500); await dismiss(p); return true; }
    const area = await p.$(".q-area");
    if (!area) { await p.waitForTimeout(300); continue; }
    await answerOnce(p);
    await p.click(".quiz-action", { timeout: 1500, force: true }).catch(() => {});
    await p.waitForTimeout(200);
    await p.click(".quiz-action", { timeout: 800, force: true }).catch(() => {});
    await p.waitForTimeout(250);
  }
  const ok = !!(await p.$(".results"));
  await p.waitForTimeout(500); await dismiss(p);
  return ok;
}

(async () => {
  const b = await browser();

  await test("Accueil des nouveaux : 3 écrans, essai de 3 questions, profil", async () => {
    const p = await newPage(b, { lang, width, state: "new" });
    await p.goto(URL); await p.waitForTimeout(1500);
    for (let k = 0; k < 2; k++) { await p.click("[data-next]"); await p.waitForTimeout(250); }
    assert((await p.$$(".ob-dots button")).length === 3, "pas 3 écrans de présentation");
    await p.click("[data-try]"); await p.waitForTimeout(300);
    for (let k = 0; k < 3; k++) {
      const opts = await p.$$(".ob-opts .option");
      assert(opts.length === 4, "question d'essai sans 4 choix");
      const txt = await Promise.all(opts.map((o) => o.textContent()));
      assert(new Set(txt).size === 4, "choix en double dans l'essai : " + txt.join(" | "));
      await opts[0].click(); await p.waitForTimeout(200);
      assert(await p.$(".ob-opts .option.correct"), "la bonne réponse n'est pas montrée");
      await p.click("[data-next]"); await p.waitForTimeout(250);
    }
    await p.click("[data-form]"); await p.waitForTimeout(300);
    await p.fill('input[name="pseudo"]', "Essai");
    await p.click('button[type="submit"]'); await p.waitForTimeout(1500);
    assert(/#(parcours|lecon-)/.test(p.url()), "pas arrivé sur la première leçon : " + p.url());
    assert(!p.errors.length, p.errors[0]);
    await p.context().close();
  });

  await test("Inscription directe (« Passer »)", async () => {
    const p = await newPage(b, { lang, width, state: "new" });
    await p.goto(URL); await p.waitForTimeout(1500);
    await p.click("[data-skip]"); await p.waitForTimeout(300);
    await p.fill('input[name="pseudo"]', "Testeur");
    await p.click('button[type="submit"]');
    await p.waitForTimeout(1500);
    assert(/#(parcours|lecon-)/.test(p.url()), "pas arrivé sur le parcours ni la première leçon : " + p.url());
    assert(!p.errors.length, p.errors[0]);
    await p.context().close();
  });

  const p = await newPage(b, { lang, width });
  global.__page = p;
  await p.goto(URL + "#parcours"); await p.waitForTimeout(3200);
  await test("« Quoi de neuf » : présenté une seule fois", async () => {
    assert(await p.$(".modal"), "la fenêtre des nouveautés importantes ne s'affiche pas");
    await dismiss(p);
    assert(!(await p.$(".modal")), "la fenêtre ne se ferme pas");
  });
  const first = lang === "zh" ? "a1-pinyin" : "a1-alfabeto";

  await test("Accueil : action principale, pastilles, progression, carte, feuille des quêtes", async () => {
    await go(p, "parcours");
    assert(await p.$(".level"), "carte absente");
    assert(await p.$(".now-card .now-go[href]"), "pas d'action principale");
    assert(await p.$(".prog-card"), "progression absente");
    assert(await p.$('.hc[href="#express"]'), "pastille 3 min absente");
    if (width >= 1200) {
      // Grand écran : quêtes et coffre dans le panneau « Ma journée »
      assert(await p.isVisible("#side .sd-quests [data-chest]"), "coffre absent du panneau");
      assert((await p.$$("#side .quests li")).length === 3, "pas 3 quêtes dans le panneau");
      assert(!(await p.isVisible('[data-sheet="quests"]')), "pastille des quêtes en double avec le panneau");
    } else {
      await p.click('[data-sheet="quests"]', { force: true }); await p.waitForTimeout(500);
      assert(await p.$(".sheet [data-chest]"), "coffre absent de la feuille des quêtes");
      assert((await p.$$(".sheet .quests li")).length === 3, "pas 3 quêtes");
      await p.keyboard.press("Escape"); await p.waitForTimeout(400);
      assert(!(await p.$(".sheet-backdrop")), "la feuille ne se ferme pas avec Échap");
    }
    await p.click("[data-scroll-current]", { force: true }); await p.waitForTimeout(800);
    assert(await p.evaluate(() => scrollY > 200), "la progression ne mène pas à la leçon en cours");
  });

  await test("Mot du jour : feuille, ajout, « vu » puis pastille masquée", async () => {
    await go(p, "parcours");
    if (width >= 1200) {
      const box = await p.$("#side .sd-wotd"); if (!box) return; // déjà vu aujourd'hui
      assert(await p.$("#side .wotd-w"), "mot absent du panneau");
      await p.click("#side [data-wotd-done]"); await p.waitForTimeout(700);
      assert(!(await p.$("#side .sd-wotd")), "mot du jour encore affiché");
      return;
    }
    const chip = await p.$('[data-sheet="wotd"]');
    if (!chip) return; // déjà vu aujourd'hui
    await chip.click({ force: true }); await p.waitForTimeout(500);
    assert(await p.$(".sheet .wotd-w"), "mot absent de la feuille");
    const add = await p.$(".sheet [data-wotd-add]"); if (add) { await add.click({ force: true }); await p.waitForTimeout(300); assert(await p.$(".sheet .wotd-known"), "ajout non confirmé"); }
    await p.click(".sheet [data-wotd-done]", { force: true }); await p.waitForTimeout(600);
    assert(!(await p.$(".sheet-backdrop")), "feuille encore ouverte");
    assert(!(await p.$('[data-sheet="wotd"]')), "pastille encore là");
  });

  await test("Quiz de leçon complet jusqu'au résultat", async () => {
    await go(p, "quiz-" + first, 1500);
    assert(await finishQuiz(p), "pas d'écran de résultat");
  });

  await test("Quiz interrompu puis repris", async () => {
    await go(p, "parcours", 500);
    await go(p, "quiz-" + first, 1500);
    if (await p.$(".modal [data-value=new]")) { await p.click(".modal [data-value=new]"); await p.waitForTimeout(500); }
    for (let k = 0; k < 6; k++) {
      await answerOnce(p);
      await p.click(".quiz-action", { timeout: 1200, force: true }).catch(() => {}); await p.waitForTimeout(200);
      await p.click(".quiz-action", { timeout: 800, force: true }).catch(() => {}); await p.waitForTimeout(250);
    }
    await go(p, "parcours", 800);
    assert(await p.$(".now-resume"), "l'accueil ne propose pas de reprendre le quiz");
    await go(p, "quiz-" + first, 1200);
    assert(await p.$(".modal [data-value=go]"), "pas de proposition de reprise");
    await p.click(".modal [data-value=go]"); await p.waitForTimeout(700);
    const c = await p.textContent(".quiz-count");
    assert(!/^1 \//.test(c.trim()), "reprend à la question 1 : " + c);
    await p.click(".quiz-quit"); await p.waitForTimeout(500);
  });

  await test("Séance express : 6 questions jusqu'au résultat", async () => {
    await go(p, "express", 1500);
    assert(/\/ 6/.test(await p.textContent(".quiz-count")), "pas 6 questions");
    assert(await finishQuiz(p, 20), "pas d'écran de résultat");
  });

  await test("Recherche globale : un mot puis sa fiche", async () => {
    await go(p, "recherche", 1000);
    await p.fill(".gs-input", lang === "zh" ? "ni" : "casa"); await p.waitForTimeout(500);
    const w = await p.$(".gs-item[data-w]"); assert(w, "aucun mot trouvé");
    await w.click({ force: true }); await p.waitForTimeout(700);
    assert(await p.$(".ws"), "fiche du mot non ouverte");
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
  });

  await test("Mes mots : liste, fiche d'un mot, flashcards et paquets", async () => {
    await go(p, "carnet", 1200);
    const it = await p.$("[data-open]"); assert(it, "liste vide");
    await it.click({ force: true }); await p.waitForTimeout(700);
    assert(await p.$(".ws"), "fiche non ouverte"); await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    await p.click("[data-mode=cards]", { force: true }); await p.waitForTimeout(700);
    assert(await p.$(".flash-pack select"), "sélecteur de paquet absent");
    assert(await p.$(".flashcard.top"), "pas de carte");
    await p.click(".flashcard.top", { force: true }); await p.waitForTimeout(600);
    const g = await p.$("[data-grade=good]"); assert(g, "pas de notation"); await g.click({ force: true }); await p.waitForTimeout(600);
    await p.click("[data-mode=list]", { force: true }).catch(() => {});
  });

  await test("Écoute au démarrage : vraie voix, jamais la voix de l'appareil", async () => {
    const q = await newPage(b, { lang, width, fixedTime: false });
    await q.addInitScript(() => {
      window.__snd = [];
      const op = HTMLMediaElement.prototype.play;
      HTMLMediaElement.prototype.play = function () { if (!this.src.startsWith("data:")) window.__snd.push("clip"); return op.call(this).catch(() => {}); };
      Object.defineProperty(window, "speechSynthesis", { value: { cancel() {}, speak() { window.__snd.push("tts"); }, getVoices() { return []; } }, configurable: true });
    });
    await q.goto(URL + "#ecoute"); await q.waitForTimeout(3000);
    const s = await q.evaluate(() => window.__snd);
    assert(s.length && !s.includes("tts"), "sons : " + JSON.stringify(s));
    await q.context().close();
  });

  await test("Nouveautés : regroupées par semaine", async () => {
    await go(p, "reglages-nouveautes", 900);
    assert((await p.$$(".nw-week")).length >= 2, "pas de semaines");
  });

  await test("Conversation : envoi d'un message", async () => {
    await go(p, "chat-bob", 1800);
    await p.fill(".cf-send textarea", "Ciao Bob !"); await p.waitForTimeout(200);
    await p.click(".cf-go", { force: true }); await p.waitForTimeout(900);
    assert((await p.textContent(".cf-msgs")).includes("Ciao Bob !"), "message non affiché");
    await go(p, "parcours", 500);
  });

  await test("Hors-ligne : téléchargement d'un palier", async () => {
    await go(p, "reglages-horsligne", 1500);
    const bt = await p.$("[data-off-get]"); assert(bt, "pas de bouton");
    await bt.click({ force: true });
    await p.waitForSelector("[data-off-del]", { timeout: 60000 });
    const n = await p.evaluate(async () => (await (await caches.open("impara-offline-audio")).keys()).length);
    assert(n > 10, "cache vide");
    await p.click("[data-off-del]", { force: true }); await p.waitForTimeout(1200);
  });

  await test("Clavier : étape verrouillée, mot de Mes mots, quiz au clavier", async () => {
    await go(p, "parcours", 1200);
    const ok1 = await p.evaluate(() => { const n = document.querySelector(".nodes .node[role=button]"); if (!n) return "aucune"; n.focus(); return document.activeElement === n; });
    if (ok1 !== "aucune") {
      assert(ok1 === true, "étape verrouillée non focalisable");
      await p.keyboard.press("Enter"); await p.waitForTimeout(400);
      assert(await p.$(".node-pop, .node.popped"), "Entrée n'ouvre pas la bulle");
      await p.keyboard.press("Escape");
    }
    await go(p, "carnet", 1200);
    await p.click("[data-mode=list]", { force: true }).catch(() => {}); await p.waitForTimeout(500);
    await p.evaluate(() => document.querySelector(".wl-name")?.focus());
    await p.keyboard.press("Enter");
    assert(await p.waitForSelector(".ws", { timeout: 5000 }).catch(() => null), "Entrée sur un mot n'ouvre pas sa fiche");
    await p.keyboard.press("Escape"); await p.waitForTimeout(300);
    await go(p, "quiz-" + first, 1400);
    if (await p.$(".modal [data-value=new]")) { await p.click(".modal [data-value=new]"); await p.waitForTimeout(400); }
    const hasOpt = await p.$(".q-area .option");
    if (hasOpt) { await p.keyboard.press("1"); await p.waitForTimeout(150); await p.keyboard.press("Enter"); await p.waitForTimeout(500);
      assert(await p.$(".feedback:not([hidden])"), "le quiz ne répond pas au clavier"); }
    await p.click(".quiz-quit", { force: true }).catch(() => {}); await p.waitForTimeout(400);
  });

  await test("Aucune erreur JS pendant les parcours", async () => { assert(!p.errors.length, [...new Set(p.errors)].join(" | ").slice(0, 300)); });

  await b.close();
  const ok = results.filter((r) => r[0] === "✓").length;
  console.log(`== Parcours ${lang} ${width}px : ${ok}/${results.length} réussis`);
  results.forEach((r) => console.log("  ", r[0], r[1], r[2] ? "→ " + r[2] : ""));
  process.exitCode = ok === results.length ? 0 : 1;
})();
