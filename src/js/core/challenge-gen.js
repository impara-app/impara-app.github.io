/* =====================================================================
   challenge-gen.js — Questions des défis entre amis
   ---------------------------------------------------------------------
   Les défis ne reprennent PAS les questions du cours : ils sont générés
   à partir des mots que le joueur a réellement appris (son carnet =
   mots des leçons réussies), avec des formulations variées :
   sens d'un mot, mot à partir du sens, écoute, vrai/faux, association,
   écriture, phrase à compléter, et en mandarin pinyin ⇄ caractères.
   Un défi n'est jouable qu'avec assez de mots appris (MIN_WORDS).
   ===================================================================== */

import { pickDistractors } from "./distract.js";
import { state, commit } from "./storage.js";
import { code, L } from "./lang.js";
import { shuffle, tri, splitDialog } from "./ui.js";
import { levelWantsPinyin } from "./pinyin.js";
import { ALL_LESSONS, getQuestion } from "../data/curriculum.js";

export const MIN_WORDS = 12;

/** Mots appris dans la langue active (un par entrée du carnet) */
export function learnedWords() {
  return Object.values(state.vocab).filter((w) => w.zh && w.fr).map((w) => ({ ...w, py: w.py || "" }));
}
/** Mots nécessaires pour un défi de n questions : au moins n (et jamais moins de MIN_WORDS) */
export const wordsNeeded = (n = 10) => Math.max(MIN_WORDS, n);
export const canChallenge = (n = 5) => learnedWords().length >= wordsNeeded(n);
export const missingWords = (n = 5) => Math.max(0, wordsNeeded(n) - learnedWords().length);
export const CHALLENGE_SIZES = [[5, "Éclair", "≈ 1 min"], [10, "Classique", "≈ 2 min"], [15, "Marathon", "≈ 4 min"], [25, "Expert", "≈ 6 min"], [50, "Ultime", "≈ 12 min"], [75, "Endurance", "≈ 18 min"], [100, "Légende", "≈ 25 min"]];

const zh = () => code === "zh";
const pick = (arr, n) => shuffle(arr).slice(0, n);
const strip = (s) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
const cleanFr = (fr) => String(fr).split(" — ")[0];

/** Mauvaises réponses plausibles (même nature, même thème, longueur proche : voir distract.js) */
function distractors(w, pool, n, key, mode = "fr") {
  return pickDistractors(w, pool, n, { key, mode });
}

const mcq = (q, right, wrongs, extra = {}) => {
  const options = shuffle([right, ...wrongs]);
  return { type: "mcq", q, options, answer: options.indexOf(right), ...extra };
};

/* --------------------------- Variantes de tons ----------------------- */
const TONES = { a: "āáǎà", e: "ēéěè", i: "īíǐì", o: "ōóǒò", u: "ūúǔù", "ü": "ǖǘǚǜ" };
/** « nǐ hǎo » → [« ní hǎo », « nǐ hào », …] : même lettres, autres tons */
function toneVariants(py) {
  const chars = [...py];
  const marked = chars.map((c, i) => [c, i]).filter(([c]) => Object.values(TONES).some((t) => t.includes(c)));
  const out = new Set();
  for (const [c, i] of shuffle(marked)) {
    const base = Object.keys(TONES).find((v) => TONES[v].includes(c));
    for (const t of TONES[base]) if (t !== c) { const v = [...chars]; v[i] = t; out.add(v.join("")); }
    if (out.size >= 6) break;
  }
  return [...out];
}

/**
 * Mot dont les tons s'entendent tels qu'ils s'écrivent : 1 ou 2 syllabes, sans
 * ton neutre, sans 一 / 不 (qui changent de ton) ni deux 3e tons de suite
 * (le premier se prononce au 2e ton : 你好 = « ní hǎo »).
 */
function toneFriendly(w) {
  const syl = w.py.trim().split(/\s+/);
  if (syl.length > 2 || /[一不]/.test(w.zh)) return false;
  const t = syl.map((s) => (/[āēīōūǖ]/.test(s) ? 1 : /[áéíóúǘ]/.test(s) ? 2 : /[ǎěǐǒǔǚ]/.test(s) ? 3 : /[àèìòùǜ]/.test(s) ? 4 : 0));
  return !t.includes(0) && !(t[0] === 3 && t[1] === 3);
}

/* --------------------------- Phrases d'exemple ----------------------- */
let VOCAB_ZH = null;
/** Mots connus (vocabulaire des leçons) plus longs qui contiennent ce mot */
function longerWords(zhw) {
  VOCAB_ZH ||= [...new Set(ALL_LESSONS.flatMap((l) => (l.vocab || []).map((v) => tri(v)[0])).filter((x) => x && x.length > 1))];
  return VOCAB_ZH.filter((x) => x.length > zhw.length && x.includes(zhw));
}
/** Exemples des leçons RÉUSSIES contenant le mot (pour « complétez la phrase ») */
function exampleFor(w, extra = []) {
  const done = [...ALL_LESSONS.filter((l) => state.lessons[l.id]?.passed), ...extra];
  const all = done.flatMap((l) => (l.sections || []).flatMap((s) => s.examples || [])).flatMap(splitDialog);
  const it = !zh();
  const has = ([s]) => (it ? new RegExp(`(^|[^\\p{L}])${w.zh.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "iu").test(s) : s.includes(w.zh)) && s !== w.zh;
  // La phrase doit garder du contexte une fois le mot retiré (pas juste « ___ ! »)
  const context = ([s]) => s.replace(it ? new RegExp(w.zh, "i") : w.zh, "").replace(/[\s\p{P}]/gu, "").length >= 2;
  // Mandarin : pas de trou au milieu d'un mot plus long (明 dans 明天 → « ___天 » serait ambigu)
  const longer = it ? [] : longerWords(w.zh);
  const whole = ([s]) => !longer.some((x) => s.includes(x));
  const ex = shuffle(all.filter((e) => has(e) && context(e) && whole(e)))[0];
  if (!ex) return null;
  const [sentence, , fr] = ex;
  const idx = it ? sentence.toLowerCase().indexOf(w.zh.toLowerCase()) : sentence.indexOf(w.zh);
  return { text: sentence.slice(0, idx) + "___" + sentence.slice(idx + w.zh.length), fr };
}

/* ----------------------------- Générateurs --------------------------- */
const word = (w) => w.zh;
const answersFor = (w) => [w.zh, ...(w.py ? [w.py, strip(w.py), w.py.replace(/\s+/g, "")] : [])];

function makers(w, pool, withPy, extra = []) {
  const fr = cleanFr(w.fr);
  const other = (n, key, mode) => distractors(w, pool, n, key, mode || (key === word ? "word" : "fr"));
  const lang = L.label.toLowerCase();
  const list = [
    // 1. Sens du mot
    () => mcq(zh() ? `Que signifie ${w.zh} ?` : `Que signifie « ${w.zh} » ?`, fr, other(3, (x) => cleanFr(x.fr)).map((x) => cleanFr(x.fr))),
    // 2. Le mot à partir du sens
    () => mcq(`Comment dit-on « ${fr} » en ${lang} ?`, w.zh, other(3, word).map(word)),
    // 3. Écoute : quel mot ?
    () => { const o = shuffle([w, ...other(3, word, "sound")]); return { type: "listen", say: w.zh, q: "Quel mot entendez-vous ?", options: o.map(word), answer: o.indexOf(w), reveal: `${w.zh}${w.py ? " (" + w.py + ")" : ""} — ${fr}` }; },
    // 4. Écoute : quel sens ?
    () => { const o = shuffle([w, ...other(3, (x) => cleanFr(x.fr))]); return { type: "listen", say: w.zh, q: "Que veut dire le mot entendu ?", options: o.map((x) => cleanFr(x.fr)), answer: o.indexOf(w), reveal: `${w.zh}${w.py ? " (" + w.py + ")" : ""} — ${fr}` }; },
    // 5. Vrai ou faux
    () => {
      const truth = Math.random() < 0.5, x = truth ? w : other(1, (y) => cleanFr(y.fr))[0] || w;
      return { type: "mcq", q: zh() ? `${w.zh} veut dire « ${cleanFr(x.fr)} » : vrai ou faux ?` : `« ${w.zh} » veut dire « ${cleanFr(x.fr)} » : vrai ou faux ?`,
        options: ["✓ Vrai", "✗ Faux"], keepOrder: true, answer: truth || x === w ? 0 : 1, explain: `${w.zh}${w.py ? " " + w.py : ""} = ${fr}` };
    },
    // 6. Associer 4 mots et leur sens
    () => { const g = [w, ...other(3, (x) => cleanFr(x.fr))]; return { type: "match", q: "Associez chaque mot à son sens", pairs: g.map((x) => [x.py ? `${x.zh}|${x.py}` : x.zh, cleanFr(x.fr)]) }; },
    // 7. Écrire le mot
    () => ({ type: "translate", q: zh() ? `Écrivez « ${fr} » en pinyin (ou en caractères)` : `Écrivez « ${fr} » en ${lang}`, answer: answersFor(w), explain: `${w.zh}${w.py ? " " + w.py : ""}` }),
  ];
  // 8. Phrase à compléter (exemple d'une leçon réussie)
  const ex = exampleFor(w, extra);
  if (ex) list.push(() => ({ type: "fill", q: `${ex.text} (${ex.fr})`, answer: answersFor(w), explain: `${w.zh}${w.py ? " " + w.py : ""} = ${fr}` }));
  // Mandarin : pinyin ⇄ caractères (seulement quand le pinyin n'est pas déjà affiché)
  if (zh() && w.py && !withPy) {
    list.push(() => {
      const wrong = [...new Set([...toneVariants(w.py), ...other(4, (x) => x.py, "sound").map((x) => x.py)])].filter((p) => p && p !== w.py);
      return mcq(`Quel est le pinyin de ${w.zh} ?`, w.py, pick(wrong, 3), { explain: `${w.zh} ${w.py} = ${fr}` });
    });
    list.push(() => mcq(`Quels caractères se lisent « ${w.py} » ?`, w.zh, other(3, word, "sound").map(word), { explain: `${w.zh} ${w.py} = ${fr}` }));
  }
  if (zh() && w.py && withPy && toneFriendly(w)) {
    // Avec pinyin affiché : les tons à l'oreille
    list.push(() => {
      const wrong = [...new Set(toneVariants(w.py))].filter((p) => p !== w.py);
      if (wrong.length < 3) return null;
      const o = shuffle([w.py, ...pick(wrong, 3)]);
      return { type: "listen", say: w.zh, q: "Quels tons entendez-vous ?", options: o, answer: o.indexOf(w.py), reveal: `${w.zh} ${w.py} — ${fr}` };
    });
  }
  return list;
}

/**
 * Construit n questions variées à partir des mots appris.
 * @returns {{ref:string, q:object}[]} vide si pas assez de mots
 */
export function buildChallengeQuestions(n = 10, { words: imposed = null, audio = false } = {}) {
  // Défi « sur son terrain » : les questions portent sur une liste imposée
  // (les points faibles de l'adversaire), le carnet ne sert qu'aux mauvaises réponses
  const target = imposed?.length ? imposed.map(fromWire).filter((w) => w.zh && w.fr) : null;
  let pool = learnedWords();
  if (target) { const seen = new Set(target.map((w) => w.zh)); pool = [...target, ...pool.filter((w) => !seen.has(w.zh))]; }
  if ((target || pool).length < MIN_WORDS) return [];
  const words = [];
  while (words.length < n) words.push(...shuffle(target || pool));
  const used = [];
  return words.slice(0, n).map((w, i) => {
    const withPy = levelWantsPinyin(w.levelId);
    const fns = shuffle(audio ? audioMakers(w, pool) : makers(w, pool, withPy));
    // On évite deux formulations identiques d'affilée
    let q = null, kind = -1;
    for (const [k, f] of fns.entries()) {
      const cand = f();
      if (!cand) continue;
      const sig = cand.type + cand.q.slice(0, 12);
      if (used[used.length - 1] === sig && k < fns.length - 1) continue;
      q = cand; kind = sig; break;
    }
    used.push(kind);
    return { ref: `defi:${i}:${w.zh}`, q: { ...q, _py: withPy } };
  });
}

/* ----------------------- Mode écoute : tout à l'oreille ----------------------- */
function audioMakers(w, pool) {
  const fr = cleanFr(w.fr);
  const other = (n, key, mode) => distractors(w, pool, n, key, mode || (key === word ? "word" : "fr"));
  const reveal = `${w.zh}${w.py ? " (" + w.py + ")" : ""} — ${fr}`;
  const list = [
    // Quel mot ?
    () => { const o = shuffle([w, ...other(3, word, "sound")]); return { type: "listen", say: w.zh, q: "Quel mot entendez-vous ?", options: o.map(word), answer: o.indexOf(w), reveal }; },
    // Quel sens ?
    () => { const o = shuffle([w, ...other(3, (x) => cleanFr(x.fr))]); return { type: "listen", say: w.zh, q: "Que veut dire le mot entendu ?", options: o.map((x) => cleanFr(x.fr)), answer: o.indexOf(w), reveal }; },
    // Dictée : écrire le mot entendu (en pinyin ou en caractères pour le mandarin)
    () => ({ type: "listen", write: true, say: w.zh, q: zh() ? "Écrivez le mot entendu (pinyin ou caractères)" : "Écrivez le mot entendu", answer: answersFor(w), reveal }),
    // Vrai ou faux : le mot entendu veut-il dire… ?
    () => {
      const truth = Math.random() < 0.5, x = truth ? w : other(1, (y) => cleanFr(y.fr))[0] || w;
      return { type: "listen", say: w.zh, q: `Le mot entendu veut dire « ${cleanFr(x.fr)} » : vrai ou faux ?`, options: ["✓ Vrai", "✗ Faux"], keepOrder: true, answer: truth || x === w ? 0 : 1, reveal };
    },
  ];
  // Mandarin : les tons à l'oreille (mots dont les tons s'entendent comme ils s'écrivent)
  if (zh() && w.py && toneFriendly(w)) {
    list.push(() => {
      const wrong = [...new Set(toneVariants(w.py))].filter((p) => p !== w.py);
      if (wrong.length < 3) return null;
      const o = shuffle([w.py, ...pick(wrong, 3)]);
      return { type: "listen", say: w.zh, q: "Quels tons entendez-vous ?", options: o, answer: o.indexOf(w.py), reveal };
    });
  }
  return list;
}

/* ---------------------- Points faibles (« sur ton terrain ») ---------------------- */
const fromWire = (x) => (Array.isArray(x) ? { zh: x[0], py: x[1] || "", fr: x[2], levelId: x[3] || null } : x);
/** Bonne réponse d'une question du cahier d'erreurs, en texte */
function expectedText(q) {
  if (!q) return "";
  if (q.type === "mcq" || q.type === "listen") return String(q.options?.[q.answer] ?? "");
  if (Array.isArray(q.answer)) return q.answer.join(" ");
  if (q.pairs) return q.pairs.flat().join(" ");
  return String(q.answer ?? "");
}
/**
 * Les mots que l'on rate le plus (cahier d'erreurs + révisions ratées du carnet),
 * complétés si besoin par les mots les moins bien connus. Format compact
 * [mot, pinyin, sens, palier] pour être partagé avec ses amis.
 * @returns {{ list: string[][], real: number }}
 */
export function weakWords(max = 20) {
  const vocab = learnedWords();
  if (vocab.length < MIN_WORDS) return { list: [], real: 0 };
  const score = new Map();
  const add = (w, n) => score.set(w, (score.get(w) || 0) + n);
  const it = code !== "zh";
  // 1. Questions ratées : quels mots du carnet sont dans la bonne réponse ?
  const errs = [];
  for (const e of Object.values(state.errors || {})) {
    let txt = "";
    try { txt = expectedText(getQuestion(e.ref)).toLowerCase(); } catch {}
    if (txt) errs.push([txt, e.count || 1]);
  }
  if (errs.length) for (const w of vocab) {
    const z = w.zh.toLowerCase();
    if (z.length < (it ? 3 : 1)) continue;
    const re = it ? new RegExp(`(^|[^\\p{L}])${z.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}([^\\p{L}]|$)`, "u") : null;
    // Un caractère seul (了, 我…) se retrouve partout : on ne le compte que dans une réponse très courte
    for (const [txt, n] of errs) if (re ? re.test(txt) : txt.includes(z) && (z.length > 1 || txt.length <= 3)) add(w, 2 * n);
  }
  // 2. Révisions du carnet : « À revoir » répétés, mots retombés en boîte 0
  for (const w of vocab) {
    const c = state.srs?.[w.zh];
    if (!c) continue;
    if (c.lapses) add(w, 2 * c.lapses);
    if (c.box <= 1 && c.reps) add(w, 1);
  }
  const weak = [...score.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w).slice(0, max);
  const real = weak.length;
  // 3. Pas assez de vraies erreurs : les mots les moins bien connus (boîte basse, puis les plus récents)
  if (weak.length < MIN_WORDS) {
    const have = new Set(weak);
    const rest = vocab.filter((w) => !have.has(w))
      .sort((a, b) => (state.srs?.[a.zh]?.box ?? -1) - (state.srs?.[b.zh]?.box ?? -1) || (b.added || 0) - (a.added || 0));
    weak.push(...rest.slice(0, Math.max(MIN_WORDS, 15) - weak.length));
  }
  return { list: weak.map((w) => [w.zh, w.py || "", cleanFr(w.fr).slice(0, 60), w.levelId || ""]), real };
}

/**
 * Questions générées pour un quiz de leçon : uniquement sur les mots de
 * la leçon, avec le reste du vocabulaire connu pour les mauvaises réponses.
 * @returns {{ref:string, q:object}[]}
 */
export function buildLessonQuestions(lesson, n) {
  const own = lesson.vocab.map(tri).map(([zhw, py, fr]) => ({ zh: zhw, py: py || "", fr, levelId: lesson.levelId, lessonId: lesson.id }));
  const seen = new Set(own.map((w) => w.zh));
  const pool = [...own];
  for (const w of [...learnedWords(), ...ALL_LESSONS.filter((l) => l.levelId === lesson.levelId).flatMap((l) => l.vocab.map(tri).map(([a, b, c]) => ({ zh: a, py: b || "", fr: c, levelId: l.levelId, lessonId: l.id })))]) {
    if (!seen.has(w.zh)) { seen.add(w.zh); pool.push(w); }
  }
  if (own.length < 2 || pool.length < 4) return [];
  const withPy = levelWantsPinyin(lesson.levelId);
  const out = [], used = new Set();
  // Rotation : les mots les moins souvent demandés passent en premier, pour que
  // tous les mots de la leçon reviennent au fil des essais (pas toujours les mêmes)
  const asked = state.wordAsked || {};
  const rot = shuffle(own).sort((a, b) => (asked[a.zh] || 0) - (asked[b.zh] || 0));
  const order = [...rot, ...shuffle(own), ...shuffle(own)]; // un mot peut revenir sous une autre forme
  const usedWords = [];
  for (const w of order) {
    if (out.length >= n) break;
    for (const f of shuffle(makers(w, pool, withPy, [lesson]))) {
      const cand = f();
      if (!cand) continue;
      const sig = cand.type + cand.q.slice(0, 12);
      if (used.has(sig)) continue;
      used.add(sig);
      out.push({ ref: `${lesson.id}:gen:${out.length}`, q: { ...cand, _py: withPy } });
      usedWords.push(w.zh);
      break;
    }
  }
  if (usedWords.length) commit((s) => {
    const a = s.wordAsked ||= {};
    usedWords.forEach((zhw) => { a[zhw] = (a[zhw] || 0) + 1; });
  });
  return out;
}
