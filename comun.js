// Utilidades compartidas + acceso a datos (Supabase o demo local)
function h(tag, props, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (v == null || v === false) continue;
    if (k.startsWith("on")) e.addEventListener(k.slice(2), v);
    else if (k in e && k !== "list" && k !== "style") e[k] = v;
    else e.setAttribute(k, v === true ? "" : v);
  }
  e.append(...kids.flat().filter(k => k != null && k !== false));
  return e;
}
const $ = id => document.getElementById(id);
const plural = (n, a, b) => `${n} ${n === 1 ? a : b}`;
const enlaceSala = code => new URL("index.html?sala=" + code, location.href).href.replace("index.html", location.protocol === "file:" ? "index.html" : "");

function qr(texto) {
  const q = qrcode(0, "M"); q.addData(texto); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  const NS = "http://www.w3.org/2000/svg", s = document.createElementNS(NS, "svg"), p = document.createElementNS(NS, "path");
  s.setAttribute("viewBox", `-3 -3 ${n + 6} ${n + 6}`); s.setAttribute("class", "qr"); s.setAttribute("role", "img");
  s.setAttribute("aria-label", "Código QR de la sala"); s.setAttribute("shape-rendering", "crispEdges");
  p.setAttribute("d", d); s.append(p); return s;
}

function barras(opciones, conteos) {
  const total = conteos.reduce((a, b) => a + b, 0), max = Math.max(...conteos);
  return h("div", { className: "barras" }, opciones.map((o, i) => {
    const pct = total ? Math.round(conteos[i] * 100 / total) : 0;
    return h("div", { className: "barra" + (total && conteos[i] === max ? " gana" : "") },
      h("div", { className: "barra-txt" }, h("span", {}, o), h("b", {}, `${pct}% · ${conteos[i]}`)),
      h("div", { className: "riel" }, h("div", { className: "relleno", style: `width:${pct}%` })));
  }));
}
const contar = (q, rs) => q.options.map((_, i) => rs.filter(r => r.option_idx === i).length);

let _disp;
function dispositivo() {
  if (_disp) return _disp;
  try { _disp = localStorage.getItem("dispositivo"); } catch {}
  if (!_disp) {
    const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = b[6] & 15 | 64; b[8] = b[8] & 63 | 128;
    _disp = [...b].map(x => x.toString(16).padStart(2, "0")).join("").replace(/(.{8})(.{4})(.{4})(.{4})/, "$1-$2-$3-$4-");
    try { localStorage.setItem("dispositivo", _disp); } catch {}
  }
  return _disp;
}

// Repite fn sin solaparse; se detiene mientras la pestaña está oculta. Devuelve "actualizar ya".
function cadaRato(fn, ms, alFallar) {
  let reloj, corriendo = false, otra = false;
  async function tick() {
    clearTimeout(reloj);
    if (corriendo) { otra = true; return; }
    corriendo = true;
    try { await fn(); alFallar?.(null); } catch (e) { console.error(e); alFallar?.(e); }
    corriendo = false;
    if (otra) { otra = false; return tick(); }
    if (!document.hidden) reloj = setTimeout(tick, ms);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden) tick(); });
  tick(); return tick;
}

const ABC = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
const nuevoCodigo = () => [...crypto.getRandomValues(new Uint8Array(6))].map(x => ABC[x % ABC.length]).join("");

const DEMO = !CONFIG.SUPABASE_URL || !CONFIG.SUPABASE_KEY;
const API = DEMO ? apiDemo() : apiSupabase();

function apiSupabase() {
  const sb = supabase.createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_KEY);
  const ok = ({ data, error }) => { if (error) throw error; return data; };
  const COLS = "id,question_id,text,option_idx,status,created_at";
  return {
    usuario: async () => (await sb.auth.getSession()).data.session?.user || null,
    entrar: async (email, password) => ok(await sb.auth.signInWithPassword({ email, password })),
    salir: () => sb.auth.signOut(),
    salas: async () => ok(await sb.from("rooms").select("*").order("created_at", { ascending: false })),
    crearSala: async title => {
      for (let i = 0; ; i++) {
        const r = await sb.from("rooms").insert({ title, code: nuevoCodigo() }).select().single();
        if (r.error?.code === "23505" && i < 5) continue;
        return ok(r);
      }
    },
    sala: async id => ok(await sb.from("rooms").select("*").eq("id", id).maybeSingle()),
    cambiarSala: async (id, c) => ok(await sb.from("rooms").update(c).eq("id", id)),
    borrarSala: async id => ok(await sb.from("rooms").delete().eq("id", id)),
    preguntas: async sala => ok(await sb.from("questions").select("*").eq("room_id", sala).order("created_at")),
    crearPregunta: async q => ok(await sb.from("questions").insert(q).select().single()),
    cambiarPregunta: async (id, c) => ok(await sb.from("questions").update(c).eq("id", id)),
    borrarPregunta: async id => ok(await sb.from("questions").delete().eq("id", id)),
    conteos: async sala => ok(await sb.rpc("room_counts", { p_room: sala })),
    respuestas: async q => ok(await sb.from("answers").select(COLS).eq("question_id", q).order("created_at", { ascending: false }).limit(1000)),
    cambiarRespuestas: async (ids, status) => ok(await sb.from("answers").update({ status }).in("id", ids)),
    aprobarTodas: async q => ok(await sb.from("answers").update({ status: "visible" }).eq("question_id", q).eq("status", "pendiente")),
    vaciar: async q => ok(await sb.from("answers").delete().eq("question_id", q)),
    verSala: async code => ok(await sb.rpc("get_room", { p_code: code, p_device: dispositivo() })),
    responder: async (q, text, opt) => ok(await sb.rpc("submit_answer", { p_question: q, p_device: dispositivo(), p_text: text, p_option: opt }))
  };
}

// Misma interfaz, guardada en este navegador: sirve para probar sin publicar nada
function apiDemo() {
  const lee = () => JSON.parse(localStorage.getItem("demo") || '{"s":[],"q":[],"a":[]}');
  const con = fn => { const d = lee(), r = fn(d); localStorage.setItem("demo", JSON.stringify(d)); return r; };
  const base = () => ({ id: crypto.getRandomValues(new Uint32Array(3)).join("-"), created_at: new Date().toISOString() });
  const quitaQ = (d, f) => { const ids = d.q.filter(f).map(q => q.id); d.q = d.q.filter(q => !ids.includes(q.id)); d.a = d.a.filter(a => !ids.includes(a.question_id)); d.s.forEach(s => { if (ids.includes(s.active_question_id)) s.active_question_id = null; }); };
  return {
    usuario: async () => ({ email: "demo" }), entrar: async () => {}, salir: async () => {},
    salas: async () => lee().s.reverse(),
    crearSala: async title => con(d => { const s = { ...base(), title, code: nuevoCodigo(), moderated: true, active_question_id: null }; d.s.push(s); return s; }),
    sala: async id => lee().s.find(s => s.id === id) || null,
    cambiarSala: async (id, c) => con(d => { Object.assign(d.s.find(s => s.id === id), c); }),
    borrarSala: async id => con(d => { quitaQ(d, q => q.room_id === id); d.s = d.s.filter(s => s.id !== id); }),
    preguntas: async sala => lee().q.filter(q => q.room_id === sala),
    crearPregunta: async q => con(d => { const n = { ...base(), is_open: true, show_results: false, ...q }; d.q.push(n); return n; }),
    cambiarPregunta: async (id, c) => con(d => { Object.assign(d.q.find(q => q.id === id), c); }),
    borrarPregunta: async id => con(d => quitaQ(d, q => q.id === id)),
    conteos: async sala => { const d = lee(); return d.q.filter(q => q.room_id === sala).map(q => { const a = d.a.filter(a => a.question_id === q.id); return { question_id: q.id, total: a.length, pending: a.filter(a => a.status === "pendiente").length }; }); },
    respuestas: async q => lee().a.filter(a => a.question_id === q).reverse(),
    cambiarRespuestas: async (ids, status) => con(d => { d.a.forEach(a => { if (ids.includes(a.id)) a.status = status; }); }),
    aprobarTodas: async q => con(d => { d.a.forEach(a => { if (a.question_id === q && a.status === "pendiente") a.status = "visible"; }); }),
    vaciar: async q => con(d => { d.a = d.a.filter(a => a.question_id !== q); }),
    verSala: async code => {
      const d = lee(), s = d.s.find(s => s.code === code.toUpperCase()); if (!s) return null;
      const q = d.q.find(q => q.id === s.active_question_id); if (!q) return { title: s.title, question: null };
      const a = d.a.filter(a => a.question_id === q.id);
      return { title: s.title, question: { ...q, answered: a.some(a => a.device === dispositivo()), results: !q.show_results ? null : q.type === "opcion" ? contar(q, a) : a.filter(a => a.status === "visible").map(a => a.text).reverse() } };
    },
    responder: async (qid, text, opt) => con(d => {
      const q = d.q.find(q => q.id === qid), s = q && d.s.find(s => s.id === q.room_id);
      if (!q || !q.is_open || s.active_question_id !== qid) return "cerrada";
      if (d.a.some(a => a.question_id === qid && a.device === dispositivo())) return "repetida";
      d.a.push({ ...base(), question_id: qid, device: dispositivo(), text: q.type === "abierta" ? text.trim() : null, option_idx: opt, status: q.type === "abierta" && s.moderated ? "pendiente" : "visible" });
      return "ok";
    })
  };
}
