// Faux Supabase en mémoire pour tester l'interface
(() => {
  const ME = "00000000-0000-0000-0000-00000000000a", BOB = "00000000-0000-0000-0000-00000000000b", EVE = "00000000-0000-0000-0000-00000000000e";
  const now = () => new Date().toISOString();
  const db = window.__db = {
    progress: [], profiles: [
      { id: BOB, username: "bob", pseudo: "Bob", avatar: "🐼" },
      { id: EVE, username: "eve", pseudo: "Ève", avatar: "🦉" },
    ],
    friendships: [{ id: 1, requester: BOB, addressee: ME, status: "accepted", created_at: "2026-10-01T10:00:00Z" },
                  { id: 2, requester: EVE, addressee: ME, status: "pending", created_at: now() }],
    user_stats: [{ user_id: BOB, lang: "zh", summary: { xp: 340, streak: 4, level: "HSK 2", levelName: "Élémentaire", pct: 21, done: 6, total: 28, lessons: 5, words: 48 }, updated_at: now() },
                 { user_id: BOB, lang: "it", summary: { xp: 60, streak: 1, level: "A1", levelName: "Débutant", pct: 4, done: 1, total: 28, lessons: 1, words: 12 }, updated_at: now() }],
    weekly_xp: [{ user_id: BOB, week: '2026-W44', lang: 'zh', xp: 80 }, { user_id: ME, week: '2026-W44', lang: 'it', xp: 30 }, { user_id: EVE, week: '2026-W43', lang: 'it', xp: 40 }, { user_id: ME, week: '2026-W43', lang: 'it', xp: 120 }],
    messages: [{ id: 1, sender: BOB, recipient: ME, body: "Salut ! Prêt pour un défi ? 😄", created_at: "2026-11-01T18:00:00Z", read_at: null }],
    activities: [{ id: 1, user_id: BOB, kind: "exam", lang: "zh", data: { level: "HSK 1" }, created_at: "2026-11-01T20:00:00Z" },
                 { id: 2, user_id: BOB, kind: "streak", lang: "zh", data: { n: 7 }, created_at: "2026-11-02T08:00:00Z" }],
    challenge_recaps: [],
    activity_reactions: [{ id: 1, activity_id: 1, user_id: EVE, emoji: "👏", created_at: now() }],
    challenges: [{ id: "c1", challenger: BOB, opponent: ME, status: "pending", n: 5, created_at: now(), updated_at: now() },
                 { id: "c2", challenger: ME, opponent: BOB, status: "accepted", n: 5, challenger_score: 4, challenger_total: 5, challenger_ms: 41000, challenger_lang: "it", opponent_score: 3, opponent_total: 5, opponent_ms: 39000, opponent_lang: "zh", created_at: "2026-10-30T10:00:00Z", updated_at: now() }],
  };
  let seq = 100;
  const listeners = [];
  // Simule l'adversaire dans un duel : présence et diffusion
  window.__opp = (name, meta) => { const ch = window.__chans?.[name]; if (!ch) return false; if (meta) ch.presence[BOB] = [meta]; else delete ch.presence[BOB]; ch.psync.forEach((f) => f()); return true; };
  window.__oppSend = (name, event, payload) => { const ch = window.__chans?.[name]; (ch?.bc[event] || []).forEach((f) => f({ payload })); };
  window.__fire = (table, row) => listeners.forEach((l) => l.table === table && l.cb({ new: row }));
  class Q {
    constructor(t) { this.t = t; this.f = []; this.op = "select"; this.one = null; this.lim = null; this.ord = null; }
    select() { if (this.op === "select") this.op = "select"; else this.ret = true; return this; }
    eq(k, v) { this.f.push((r) => r[k] === v); return this; }
    neq(k, v) { this.f.push((r) => r[k] !== v); return this; }
    in(k, v) { this.f.push((r) => v.includes(r[k])); return this; }
    lt(k, v) { this.f.push((r) => r[k] < v); return this; }
    is(k, v) { this.f.push((r) => r[k] == v); return this; }
    or(s) { const ids = [...s.matchAll(/eq\.([0-9a-f-]{36})/g)].map((m) => m[1]); const [a, b] = ids;
      if (!s.includes("and(")) { this.f.push((r) => r.sender === a || r.recipient === a); return this; } this.f.push((r) => (r.sender === a && r.recipient === b) || (r.sender === b && r.recipient === a)); return this; }
    order(k, { ascending = true } = {}) { this.ord = [k, ascending]; return this; }
    limit(n) { this.lim = n; return this; }
    maybeSingle() { this.one = "maybe"; return this; }
    single() { this.one = "single"; return this; }
    insert(o) { this.op = "insert"; this.row = o; return this; }
    upsert(o) { this.op = "upsert"; this.row = o; return this; }
    update(o) { this.op = "update"; this.row = o; return this; }
    delete() { this.op = "delete"; return this; }
    then(res, rej) { return new Promise((ok) => ok(this.run())).then(res, rej); }
    run() {
      const T = db[this.t];
      if (this.op === "insert") {
        if (this.t === "profiles" && T.some((r) => r.username === this.row.username)) return { data: null, error: { message: "duplicate key value violates unique constraint" } };
        const row = { id: ++seq, created_at: now(), read_at: null, ...this.row }; T.push(row);
        return { data: this.one ? row : [row], error: null };
      }
      if (this.op === "upsert") {
        const key = this.t === "progress" || this.t === "user_stats" ? (r) => r.user_id === this.row.user_id && r.lang === this.row.lang : (r) => r.id === this.row.id;
        const i = T.findIndex(key); if (i >= 0) T[i] = { ...T[i], ...this.row }; else T.push({ ...this.row });
        return { data: null, error: null };
      }
      let rows = T.filter((r) => this.f.every((f) => f(r)));
      if (this.op === "update") { rows.forEach((r) => Object.assign(r, this.row)); return { data: null, error: null }; }
      if (this.op === "delete") { db[this.t] = T.filter((r) => !rows.includes(r)); return { data: null, error: null }; }
      if (this.ord) { const [k, asc] = this.ord; rows = [...rows].sort((a, b) => (a[k] > b[k] ? 1 : -1) * (asc ? 1 : -1)); }
      if (this.lim) rows = rows.slice(0, this.lim);
      rows = rows.map((r) => ({ ...r }));
      if (this.one) return { data: rows[0] || null, error: null };
      return { data: rows, error: null };
    }
  }
  const rpcs = {
    send_friend_request: ({ p_username }) => {
      const t = db.profiles.find((p) => p.username === p_username); if (!t) return "not_found";
      db.friendships.push({ id: ++seq, requester: ME, addressee: t.id, status: "pending", created_at: now() }); return "sent";
    },
    accept_friend_request: ({ p_id }) => { db.friendships.find((f) => f.id === p_id).status = "accepted"; },
    react_message: ({ p_id, p_emoji }) => { const m = db.messages.find((x) => x.id === p_id); if (!m) return null; m.reactions = { ...(m.reactions || {}) }; if (p_emoji) m.reactions[ME] = p_emoji; else delete m.reactions[ME]; return m.reactions; },
    mark_messages_read: ({ p_friend }) => { db.messages.forEach((m) => { if (m.sender === p_friend && m.recipient === ME) m.read_at = now(); }); },
    create_challenge: ({ p_opponent, p_n, p_mode, p_live, p_words, p_rematch }) => { const id = "c" + ++seq; (window.__created ||= []).push({ p_opponent, p_n, p_mode, p_live, p_words, p_rematch }); db.challenges.unshift({ id, challenger: ME, opponent: p_opponent, status: "pending", n: p_mode === "survival" ? 50 : p_n, mode: p_mode, live: !!p_live, words: p_words || null, rematch_of: p_rematch || null, created_at: now(), updated_at: now() }); return id; },
    respond_challenge: ({ p_id, p_accept }) => { db.challenges.find((c) => c.id === p_id).status = p_accept ? "accepted" : "declined"; },
    discover_overview: ({ p_lang, p_week }) => {
      const st = db.user_stats.filter((r) => r.lang === p_lang), xp = (id) => +(st.find((r) => r.user_id === id)?.summary?.xp || 0);
      const meP = db.profiles.find((p) => p.id === ME);
      const pub = db.profiles.filter((p) => (p.discover || p.id === ME) && st.some((r) => r.user_id === p.id)).map((p) => { const s = st.find((r) => r.user_id === p.id).summary; return { ...p, xp: +s.xp || 0, streak: s.streak || 0, level: s.level, words: s.words || 0 }; });
      return { players: db.profiles.length, learners: st.length, active: st.length, xp: st.reduce((n, r) => n + (+r.summary.xp || 0), 0), visible: db.profiles.filter((p) => p.discover).length,
        me_visible: !!meP?.discover, my_rank: 1 + st.filter((r) => +r.summary.xp > xp(ME)).length,
        top: pub.filter((p) => p.id !== ME || meP?.discover).sort((a, b) => b.xp - a.xp), week: pub.filter((p) => p.discover).map((p) => ({ ...p, xp: Math.round(p.xp / 7) })).sort((a, b) => b.xp - a.xp) };
    },
    discover_profile: ({ p_username }) => {
      const p = db.profiles.find((x) => x.username === p_username); if (!p) return null;
      const fr = db.friendships.find((f) => (f.requester === p.id && f.addressee === ME) || (f.addressee === p.id && f.requester === ME));
      if (!p.discover && p.id !== ME && fr?.status !== "accepted") return { hidden: true };
      const rel = p.id === ME ? "me" : fr?.status === "accepted" ? "friend" : fr ? (fr.requester === ME ? "sent" : "received") : "none";
      const stats = {}; db.user_stats.filter((r) => r.user_id === p.id).forEach((r) => (stats[r.lang] = { ...r.summary, updated_at: r.updated_at }));
      return { ...p, since: p.created_at || now(), rel, stats };
    },
    cancel_challenge: ({ p_id }) => { db.challenges.find((c) => c.id === p_id).status = "cancelled"; },
    submit_challenge: ({ p_id, p_lang, p_score, p_total, p_ms, p_recap }) => {
      const c = db.challenges.find((c) => c.id === p_id); const s = c.challenger === ME ? "challenger" : "opponent";
      if (p_recap) db.challenge_recaps.push({ challenge_id: p_id, user_id: ME, recap: p_recap });
      Object.assign(c, { [s + "_score"]: p_score, [s + "_total"]: p_total, [s + "_ms"]: p_ms, [s + "_lang"]: p_lang });
    },
  };
  const session = { user: { id: ME, email: "moi@example.com" } };
  window.__IMPARA_SUPABASE_MOCK__ = {
    auth: { getSession: async () => ({ data: { session } }), onAuthStateChange: () => {}, signOut: async () => {} },
    from: (t) => new Q(t),
    rpc: async (n, a) => { try { return { data: rpcs[n](a) ?? null, error: null }; } catch (e) { return { data: null, error: e }; } },
    channel: (name, opts) => {
      const ch = { name, presence: {}, bc: {}, psync: [],
        on: (type, o, cb) => {
          if (type === "postgres_changes") listeners.push({ table: o.table, cb });
          else if (type === "presence") ch.psync.push(cb);
          else if (type === "broadcast") (ch.bc[o.event] ||= []).push(cb);
          return ch;
        },
        subscribe: (cb) => { (window.__chans ||= {})[name] = ch; setTimeout(() => cb?.("SUBSCRIBED"), 20); return ch; },
        track: (meta) => { ch.presence[opts?.config?.presence?.key || ME] = [meta]; ch.psync.forEach((f) => f()); window.__sent?.push({ name, ev: "track", meta }); return Promise.resolve(); },
        untrack: () => {},
        presenceState: () => ch.presence,
        send: ({ event, payload }) => { (window.__sent ||= []).push({ name, ev: event, payload }); return Promise.resolve(); },
      };
      return ch;
    },
    removeChannel: () => {},
  };
})();
