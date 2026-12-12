// Cliente da API própria do SWC Central. Imita a parte do supabase-js que o painel usa
// (from/select/insert/update/delete/upsert, filtros, rpc e auth) para as telas não mudarem.

const POST = (url, body) => fetch(url, {
  method: 'POST', credentials: 'same-origin',
  headers: { 'Content-Type': 'application/json', 'X-SWC': '1' },
  body: JSON.stringify(body ?? {})
});

const ouvintes = new Set();
let sessaoAtual = null;
function avisar(evento, sessao) { sessaoAtual = sessao; ouvintes.forEach(cb => { try { cb(evento, sessao); } catch (e) { console.error(e); } }); }

async function chamar(url, body, metodo = 'POST') {
  let r;
  try { r = metodo === 'GET' ? await fetch(url, { credentials: 'same-origin', cache: 'no-store' }) : await POST(url, body); }
  catch { return { data: null, error: { message: 'Sem conexão com o servidor' } }; }
  let j = null;
  try { j = await r.json(); } catch {}
  if (r.status === 401 && sessaoAtual) avisar('SIGNED_OUT', null);
  if (!r.ok) return { data: null, error: { message: j?.error?.message || 'Erro ' + r.status, code: j?.error?.code, status: r.status } };
  return { data: j?.data ?? null, error: null };
}

class Consulta {
  constructor(t) { this.q = { t, op: 'select', f: [], o: [] }; }
  select(cols = '*') { if (this.q.op === 'select') this.q.cols = cols; else { this.q.ret = true; this.q.cols = cols; } return this; }
  insert(v) { this.q.op = 'insert'; this.q.v = v; return this; }
  upsert(v) { this.q.op = 'upsert'; this.q.v = v; return this; }
  update(v) { this.q.op = 'update'; this.q.v = v; return this; }
  delete() { this.q.op = 'delete'; return this; }
  eq(c, v) { this.q.f.push(['eq', c, v]); return this; }
  neq(c, v) { this.q.f.push(['neq', c, v]); return this; }
  gt(c, v) { this.q.f.push(['gt', c, v]); return this; }
  gte(c, v) { this.q.f.push(['gte', c, v]); return this; }
  lt(c, v) { this.q.f.push(['lt', c, v]); return this; }
  lte(c, v) { this.q.f.push(['lte', c, v]); return this; }
  in(c, v) { this.q.f.push(['in', c, v]); return this; }
  is(c, v) { if (v !== null) throw new Error('is() só aceita null'); this.q.f.push(['is', c, null]); return this; }
  not(c, op, v) {
    if (op === 'is' && v === null) this.q.f.push(['notis', c, null]);
    else if (op === 'in') this.q.f.push(['notin', c, Array.isArray(v) ? v : String(v).replace(/^\(|\)$/g, '').split(',').map(s => s.trim().replace(/^"|"$/g, ''))]);
    else if (op === 'eq') this.q.f.push(['neq', c, v]);
    else throw new Error('Filtro not() não suportado: ' + op);
    return this;
  }
  match(o) { Object.entries(o).forEach(([c, v]) => this.eq(c, v)); return this; }
  order(c, opt = {}) { this.q.o.push([c, opt.ascending !== false]); return this; }
  limit(n) { this.q.lim = n; return this; }
  range(a, b) { this.q.rng = [a, b]; return this; }
  single() { this.q.one = 'single'; return this; }
  maybeSingle() { this.q.one = 'maybe'; return this; }
  then(ok, erro) { return chamar('/api/q', this.q).then(ok, erro); }
}

export const sb = {
  from: (t) => new Consulta(t),
  rpc: (nome, args) => chamar('/api/rpc/' + encodeURIComponent(nome), args || {}),
  auth: {
    async getSession() {
      const r = await chamar('/api/auth/sessao', null, 'GET');
      const sessao = r.data?.user ? { user: r.data.user } : null;
      sessaoAtual = sessao;
      return { data: { session: sessao }, error: r.error };
    },
    async signInWithPassword({ email, password }) {
      const r = await chamar('/api/auth/entrar', { email, senha: password });
      if (r.error) return { data: { user: null, session: null }, error: r.error };
      const sessao = { user: r.data.user };
      avisar('SIGNED_IN', sessao);
      return { data: { user: r.data.user, session: sessao }, error: null };
    },
    async signUp({ email, password }) {
      const r = await chamar('/api/auth/criar', { email, senha: password });
      return { data: { user: null, session: null }, error: r.error };
    },
    async resetPasswordForEmail(email) {
      const r = await chamar('/api/auth/esqueci', { email });
      return { data: {}, error: r.error };
    },
    async updateUser({ password }) {
      const r = await chamar('/api/auth/senha', { senha: password });
      return { data: r.data, error: r.error };
    },
    async signOut() {
      await chamar('/api/auth/sair', {});
      avisar('SIGNED_OUT', null);
      return { error: null };
    },
    onAuthStateChange(cb) {
      ouvintes.add(cb);
      return { data: { subscription: { unsubscribe: () => ouvintes.delete(cb) } } };
    }
  }
};

// contador de alterações do banco (substitui o tempo real do Supabase)
export async function lerRevisao() {
  const r = await chamar('/api/rev', null, 'GET');
  if (r.error) throw r.error;
  return r.data?.rev ?? null;
}

// envia um comprovante (foto ou PDF já preparado) e devolve { id, url }
export async function enviarArquivo(nome, tipo, base64) {
  return chamar('/api/arquivos', { nome, tipo, base64 });
}
