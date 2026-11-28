import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

const sb = createClient(window.SWC_CONFIG.url, window.SWC_CONFIG.key, {
  auth: { persistSession: true, autoRefreshToken: true }
});

// ---------- utilidades ----------
const $ = (s, el = document) => el.querySelector(s);
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));
const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
const num = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });
const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
const dataBR = (d) => d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';
const dataHoraBR = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });
const mesAtual = () => hoje().slice(0, 7);
const toNum = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(n) ? null : n; };
const fmtIn = (n) => n == null ? '' : String(n).replace('.', ',');

function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
function erro(e) { console.error(e); toast('Erro: ' + (e?.message || e), 4000); }

const ICON = {
  inicio: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  pedidos: '<svg viewBox="0 0 24 24"><path d="M6 3h12l1 18H5z"/><path d="M9 7a3 3 0 0 0 6 0"/></svg>',
  estoque: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
  caixa: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="14.5" r="1.4"/></svg>',
  mais: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  equipe: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.8.3 5 2.6 5 5.8"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h7"/></svg>',
  contas: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="M9 15l2 2 4-4"/></svg>',
  calculadora: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01M8.5 19h.01M12 19h.01"/></svg>',
  relatorios: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  conta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>',
};

const CATEGORIAS_ITEM = ['Peça pronta', 'Peça lisa', 'Transfer DTF', 'Embalagem', 'Tag / etiqueta', 'Brinde', 'Material', 'Outro'];
const CANAIS = ['Site', 'Instagram', 'WhatsApp', 'Feira / evento', 'Outro'];
const NATUREZAS = ['Assinatura', 'Compra', 'Aluguel', 'Serviço', 'Parcela', 'Imposto / taxa', 'Venda', 'Outro'];
const RECORRENCIAS = ['Única', 'Mensal', 'Trimestral', 'Anual'];
const ATENDIMENTOS = ['A definir', 'Gubo', 'Estoque próprio'];
const STATUS = ['Aberto', 'Pago', 'Em produção', 'Enviado', 'Entregue', 'Cancelado'];
const CAT_ENTRADA = ['Venda', 'Aporte de sócio', 'Aporte de investidor', 'Outro'];
const CAT_SAIDA = ['Produção', 'Matéria-prima', 'Frete', 'Embalagem', 'Anúncios', 'Ferramentas / assinaturas', 'Taxas', 'Eventos', 'Retirada de lucro', 'Outro'];
const FORMAS = ['Pix', 'Cartão', 'Dinheiro', 'Mercado Pago', 'Transferência', 'Outro'];

const state = { user: null, membro: null, tab: 'inicio', filtros: { estoque: 'Todos', pedidos: 'Ativos', caixa: mesAtual() }, busca: '' };

// ---------- rotas (cada tela tem endereço; F5 volta pro mesmo lugar) ----------
const ROTAS = { inicio: '/', pedidos: '/pedidos', estoque: '/estoque', caixa: '/caixa', contas: '/contas', calculadora: '/calculadora',
  relatorios: '/relatorios', equipe: '/equipe', log: '/log', conta: '/conta', mais: '/mais' };
const TAB_DA_ROTA = Object.fromEntries(Object.entries(ROTAS).map(([k, v]) => [v, k]));
const rotaState = { abrir: null, carregando: true };
function lerRota() {
  const path = decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/';
  state.tab = TAB_DA_ROTA[path] || 'inicio';
  const q = new URLSearchParams(location.search);
  state.busca = q.get('q') || '';
  if (q.get('aba')) state.filtros.estoque = q.get('aba');
  if (q.get('filtro')) state.filtros.pedidos = q.get('filtro');
  if (q.get('mes') && state.tab === 'caixa') state.filtros.caixa = q.get('mes');
  if (q.get('mes') && state.tab === 'relatorios') relState.mes = q.get('mes');
  if (state.tab === 'contas') { if (q.get('filtro')) contasState.filtro = q.get('filtro'); if (q.get('tipo')) contasState.tipo = q.get('tipo'); }
  if (state.tab === 'log') { logState.user = q.get('quem') || ''; logState.tabela = q.get('tabela') || ''; }
  rotaState.abrir = q.get('abrir');
}
function urlAtual() {
  const q = new URLSearchParams();
  const t = state.tab;
  if (state.busca) q.set('q', state.busca);
  if (t === 'estoque' && state.filtros.estoque) q.set('aba', state.filtros.estoque);
  if (t === 'pedidos' && state.filtros.pedidos !== 'Ativos') q.set('filtro', state.filtros.pedidos);
  if (t === 'caixa' && state.filtros.caixa !== mesAtual()) q.set('mes', state.filtros.caixa);
  if (t === 'relatorios' && relState.mes) q.set('mes', relState.mes);
  if (t === 'contas') { if (contasState.filtro !== 'Pendentes') q.set('filtro', contasState.filtro); if (contasState.tipo !== 'Todas') q.set('tipo', contasState.tipo); }
  if (t === 'log') { if (logState.user) q.set('quem', logState.user); if (logState.tabela) q.set('tabela', logState.tabela); }
  if (rotaState.abrir) q.set('abrir', rotaState.abrir);
  const qs = q.toString();
  return (ROTAS[t] || '/') + (qs ? '?' + qs : '');
}
function gravarRota(novaEntrada = false) {
  const u = urlAtual();
  if (u === location.pathname + location.search) return;
  history[novaEntrada ? 'pushState' : 'replaceState']({}, '', u);
}
function irPara(tab) { state.tab = tab; state.busca = ''; rotaState.abrir = null; closeSheet(true); gravarRota(true); render(); window.scrollTo(0, 0); }
window.addEventListener('popstate', () => { if (!state.membro) return; closeSheet(true); lerRota(); render(); });
function marcarAberto(chave) { rotaState.abrir = chave; gravarRota(); }
async function reabrirDaRota() {
  const a = rotaState.abrir; if (!a) return;
  const i = a.indexOf(':'), tipo = a.slice(0, i), id = a.slice(i + 1);
  try {
    if (tipo === 'modelo') await detalheModelo(id);
    else if (tipo === 'item') await detalheItem(id);
    else if (tipo === 'pedido') await formPedido(id);
    else if (tipo === 'conta') { const { data } = await sb.from('central_contas').select('*').eq('id', id).maybeSingle(); data ? formConta(data) : marcarAberto(null); }
    else if (tipo === 'caixa') { const { data } = await sb.from('central_caixa').select('*').eq('id', id).maybeSingle(); data ? formCaixa(data) : marcarAberto(null); }
  } catch { marcarAberto(null); }
}

const EMB = (cls = 'emb') => `<img class="${cls}" src="/assets/swc-emblema-160.webp" alt="SWC">`;
const LET = (cls = 'let') => `<img class="${cls}" src="/assets/swamp-chill-lettering.webp" alt="Swamp Chill">`;

// ---------- sheet / drawer ----------
function openSheet(html, onMount, wide = false, chave = null) {
  if (rotaState.abrir !== chave) marcarAberto(chave);
  const card = $('#sheet-card');
  card.className = 'sheet-card' + (wide ? ' wide' : '');
  card.innerHTML = html;
  $('#sheet').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  onMount && onMount(card);
  const first = card.querySelector('input:not([disabled]):not([type=date]),select,textarea');
  if (first && window.matchMedia('(min-width:900px)').matches) setTimeout(() => first.focus(), 60);
}
function closeSheet(semRota = false) { $('#sheet').classList.add('hidden'); document.body.style.overflow = ''; if (!semRota && rotaState.abrir) marcarAberto(null); }
document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) closeSheet(); });
function sheetHead(title, sub = '') { return `<div class="sheet-head"><div>${sub ? `<div class="eyebrow">${esc(sub)}</div>` : ''}<h2>${esc(title)}</h2></div><button class="close" data-close aria-label="Fechar (Esc)">×</button></div>`; }

const opts = (arr, sel) => arr.map(o => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('');
const formData = (form) => Object.fromEntries(new FormData(form).entries());

async function confirmar(msg) { return window.confirm(msg); }

// ---------- auth ----------
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((_e, s) => { if (!s) { pararTempoReal(); state.user = null; state.membro = null; renderLogin(); } });
  if (!session) return renderLogin();
  state.user = session.user;
  await carregarMembro();
}

async function carregarMembro() {
  try {
    await sb.rpc('central_aceitar_convite');
    const { data, error } = await sb.from('central_membros').select('*').eq('user_id', state.user.id).maybeSingle();
    if (error) throw error;
    if (!data) return renderSemAcesso();
    state.membro = data;
    lerRota();
    render();
  } catch (e) { erro(e); renderSemAcesso(); }
}

function loginArte() {
  return `<div class="arte">${LET()}<div class="frase">Qualidade raiz. Exclusividade real.</div><img class="raiz" src="/assets/swc-raiz.png" alt=""></div>`;
}

function renderLogin(modo = 'entrar') {
  $('#app').innerHTML = `
  <div class="login">${loginArte()}
    <div class="form">
      <div class="eyebrow">Swamp Chill · EST 2026</div>
      <h1>${modo === 'entrar' ? 'SWC Central' : 'Criar conta'}</h1>
      <div class="sub">${modo === 'entrar' ? 'Pedidos, estoque e caixa da marca.' : 'Use o e-mail que recebeu o convite.'}</div>
      <form id="f-login">
        <div class="field"><label>E-mail</label><input name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label>Senha</label><input name="senha" type="password" autocomplete="${modo === 'entrar' ? 'current-password' : 'new-password'}" minlength="6" required></div>
        <button class="btn block" type="submit" style="padding:12px">${modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
      </form>
      <p class="mute small" style="margin-top:20px">
        ${modo === 'entrar' ? 'Primeiro acesso? <a href="#" id="trocar" class="ouro">Criar conta com o e-mail convidado</a>' : 'Já tem conta? <a href="#" id="trocar" class="ouro">Entrar</a>'}
        ${modo === 'entrar' ? '<br><a href="#" id="esqueci" class="mute">Esqueci a senha</a>' : ''}
      </p>
    </div>
  </div>`;
  $('#trocar').onclick = (e) => { e.preventDefault(); renderLogin(modo === 'entrar' ? 'criar' : 'entrar'); };
  const esq = $('#esqueci');
  if (esq) esq.onclick = async (e) => {
    e.preventDefault();
    const email = $('#f-login').email.value.trim();
    if (!email) return toast('Digite seu e-mail primeiro');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
    error ? erro(error) : toast('Enviamos um link de redefinição pro seu e-mail', 4000);
  };
  $('#f-login').onsubmit = async (e) => {
    e.preventDefault();
    const { email, senha } = formData(e.target);
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      if (modo === 'entrar') {
        const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) throw error;
        state.user = data.user; await carregarMembro();
      } else {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password: senha, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) { toast('Conta criada. Confirme pelo link no seu e-mail e depois entre.', 6000); renderLogin('entrar'); return; }
        state.user = data.user; await carregarMembro();
      }
    } catch (err) {
      const m = err.message || '';
      toast(m.includes('Invalid login') ? 'E-mail ou senha incorretos' : m.includes('not confirmed') ? 'Confirme seu e-mail pelo link enviado' : 'Erro: ' + m, 4500);
    } finally { btn.disabled = false; }
  };
}

function renderSemAcesso() {
  $('#app').innerHTML = `
  <div class="login">${loginArte()}
    <div class="form"><div class="eyebrow">Acesso</div><h1>Sem convite</h1>
      <p class="mute">A conta <b>${esc(state.user?.email)}</b> ainda não tem convite pro SWC Central. Peça pro Bruno te adicionar em Equipe e entre de novo.</p>
      <button class="btn ghost" id="sair" style="margin-top:14px">Sair</button></div></div>`;
  $('#sair').onclick = () => sb.auth.signOut();
}

// ---------- tempo real ----------
const TABELAS_AO_VIVO = ['central_itens', 'central_mov_estoque', 'central_pedidos', 'central_pedido_itens', 'central_caixa', 'central_contas',
  'central_avisos_site', 'central_orcamentos', 'central_metas', 'central_membros', 'central_convites', 'central_log'];
const aoVivo = { canal: null, timer: null, pendente: false, status: 'conectando' };
function iniciarTempoReal() {
  if (aoVivo.canal) return;
  let ch = sb.channel('swc-central');
  TABELAS_AO_VIVO.forEach(t => { ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => mudouNoBanco(p)); });
  aoVivo.canal = ch.subscribe((st) => { aoVivo.status = st === 'SUBSCRIBED' ? 'ok' : st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED' ? 'off' : 'conectando'; pintarStatus(); });
}
function pararTempoReal() { if (aoVivo.canal) { sb.removeChannel(aoVivo.canal); aoVivo.canal = null; } }
function pintarStatus() {
  document.querySelectorAll('.aovivo').forEach(el => { el.dataset.st = aoVivo.status; el.title = aoVivo.status === 'ok' ? 'Atualizando em tempo real' : aoVivo.status === 'off' ? 'Sem conexão ao vivo. Reconectando…' : 'Conectando…'; el.querySelector('span').textContent = aoVivo.status === 'ok' ? 'ao vivo' : aoVivo.status === 'off' ? 'offline' : 'conectando'; });
}
function mudouNoBanco(p) {
  if (p.table === 'central_membros' && (p.old?.user_id === state.user?.id) && p.eventType === 'DELETE') { toast('Seu acesso foi removido.', 5000); return setTimeout(() => sb.auth.signOut(), 1500); }
  clearTimeout(aoVivo.timer);
  aoVivo.timer = setTimeout(atualizarAoVivo, 450);
}
function atualizarAoVivo() {
  if (!state.membro) return;
  const ativo = document.activeElement;
  // não atrapalha quem está digitando na busca/formulário da página: atualiza quando sair do campo
  if (ativo && $('#view')?.contains(ativo) && /INPUT|TEXTAREA|SELECT/.test(ativo.tagName)) {
    if (!aoVivo.pendente) { aoVivo.pendente = true; ativo.addEventListener('blur', () => { aoVivo.pendente = false; atualizarAoVivo(); }, { once: true }); }
    return;
  }
  const y = window.scrollY;
  renderView().then(() => window.scrollTo(0, y));
  if (!['inicio', 'pedidos'].includes(state.tab)) carregarAvisos().catch(() => {});
}
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.membro) { if (!aoVivo.canal) iniciarTempoReal(); atualizarAoVivo(); } });

// ---------- shell ----------
const TABS = () => [
  ['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['caixa', 'Caixa'], ['contas', 'Contas'],
  ['sep'], ['calculadora', 'Calculadora'], ['relatorios', 'Relatórios'],
  ['sep'], ['equipe', 'Equipe'], ...(state.membro.papel === 'dono' ? [['log', 'Log de atividades']] : []), ['conta', 'Minha conta'],
];
const MOBILE_TABS = [['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['caixa', 'Caixa'], ['mais', 'Mais']];

function render() {
  const tab = state.tab;
  const ativoMobile = ['equipe', 'log', 'conta', 'mais', 'contas', 'calculadora', 'relatorios'].includes(tab) ? 'mais' : tab;
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="side">
      <div class="marca">${LET()}<div class="eyebrow">Central · EST 2026</div><div class="aovivo" data-st="${aoVivo.status}"><i></i><span>conectando</span></div></div>
      <nav class="menu">${TABS().map(([k, l]) => k === 'sep' ? '<div class="sep"></div>' :
        `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${ICON[k] || ''}${l}</button>`).join('')}</nav>
      <div class="quem"><div class="n">${esc(state.membro.nome)} <span class="pill ${state.membro.papel === 'dono' ? 'ouro' : ''}" style="margin-left:4px">${state.membro.papel === 'dono' ? 'Dono' : 'Sócio'}</span></div>
        <div class="e">${esc(state.user.email)}</div></div>
    </aside>
    <div>
      <header class="mtop"><div class="b">${LET()}</div><button class="iconbtn" id="recarregar-m" aria-label="Atualizar">↻</button></header>
      <main class="main"><div class="wrap" id="view"><div class="empty">Carregando…</div></div></main>
    </div>
  </div>
  <nav class="mnav">${MOBILE_TABS.map(([k, l]) => `<button data-tab="${k}" class="${ativoMobile === k ? 'on' : ''}">${ICON[k]}${l}</button>`).join('')}</nav>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => irPara(b.dataset.tab));
  $('#recarregar-m').onclick = () => renderView();
  iniciarTempoReal(); pintarStatus();
  renderView();
  if (!['inicio', 'pedidos'].includes(tab)) carregarAvisos().catch(() => {});
}

async function renderView() {
  const v = $('#view');
  const views = { inicio: viewInicio, pedidos: viewPedidos, estoque: viewEstoque, caixa: viewCaixa, equipe: viewEquipe, log: viewLog, contas: viewContas, calculadora: viewCalculadora, relatorios: viewRelatorios, conta: viewConta, mais: viewMais };
  try {
    await (views[state.tab] || viewInicio)(v);
    gravarRota();
    if (rotaState.carregando) { rotaState.carregando = false; reabrirDaRota(); }
  }
  catch (e) { erro(e); v.innerHTML = `<div class="empty">Não deu pra carregar. <button class="btn ghost sm" onclick="location.reload()">Tentar de novo</button></div>`; }
}

function pageHead(eyebrow, title, actions = '') {
  return `<div class="pagehead"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1></div><div class="acts">${actions}<button class="iconbtn hide-m" data-reload title="Atualizar">↻</button></div></div>`;
}
function bindHead(v) { v.querySelectorAll('[data-reload]').forEach(b => b.onclick = () => renderView()); gravarRota(); }

function fab(onClick) {
  const b = document.createElement('button'); b.className = 'fab'; b.textContent = '+'; b.setAttribute('aria-label', 'Adicionar');
  b.onclick = onClick; $('#view').appendChild(b);
}

function bindBusca(v, rerender) {
  const busca = $('#busca', v); if (!busca) return;
  busca.oninput = () => { state.busca = busca.value; const pos = busca.selectionStart; rerender().then(() => { const b = $('#busca'); b.focus(); b.setSelectionRange(pos, pos); }); };
}

// ---------- INÍCIO ----------
async function viewInicio(v) {
  const em7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const [orcR, metasR, avisos, contas, cx, peds, itens] = await Promise.all([
    sb.from('central_orcamentos').select('*'),
    sb.from('central_metas').select('*'),
    carregarAvisos(),
    sb.from('central_contas').select('*').eq('status', 'Pendente').lte('vencimento', em7).order('vencimento').then(r => r).catch(e => ({ error: e })),
    sb.from('central_caixa').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }),
    sb.from('central_pedidos').select('id,numero,status,cliente_nome,canal,data,frete,desconto,origem,atendimento,central_pedido_itens(quantidade,preco_unit,descricao)').order('numero', { ascending: false }),
    sb.from('central_itens').select('id,nome,cor,tamanho,quantidade,estoque_minimo,unidade,custo_unitario,categoria'),
  ]);
  if (cx.error) throw cx.error; if (peds.error) throw peds.error; if (itens.error) throw itens.error; if (contas.error) throw contas.error; if (orcR.error) throw orcR.error; if (metasR.error) throw metasR.error;

  const saldo = cx.data.reduce((s, l) => s + (l.tipo === 'entrada' ? 1 : -1) * Number(l.valor), 0);
  const mes = mesAtual();
  const doMes = cx.data.filter(l => l.data.startsWith(mes));
  const entMes = doMes.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const saiMes = doMes.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const abertos = peds.data.filter(p => !['Entregue', 'Cancelado'].includes(p.status));
  const baixo = itens.data.filter(ehBaixo);
  const valorEstoque = itens.data.reduce((s, i) => s + Math.max(0, Number(i.quantidade)) * (Number(i.custo_unitario) || 0), 0);
  const pecasProntas = itens.data.filter(i => i.categoria === 'Peça pronta').reduce((s, i) => s + Math.max(0, Number(i.quantidade)), 0);
  const vendasMesPeds = peds.data.filter(p => p.status !== 'Cancelado' && p.data.startsWith(mes));
  const vendasMes = vendasMesPeds.reduce((s, p) => s + totalPedido(p), 0);
  const pecasMes = vendasMesPeds.reduce((s, p) => s + (p.central_pedido_itens || []).reduce((a, x) => a + Number(x.quantidade), 0), 0);
  const metaV = metaDoMes(metasR.data, mes, 'vendas'), metaP = metaDoMes(metasR.data, mes, 'pecas');
  const gastosMes = {}; doMes.filter(l => l.tipo === 'saida').forEach(l => gastosMes[l.categoria] = (gastosMes[l.categoria] || 0) + Number(l.valor));
  const estourados = orcR.data.filter(o => (gastosMes[o.categoria] || 0) > Number(o.valor));
  const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' });
  const h = +new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' });
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';

  v.innerHTML = `
    ${pageHead(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }), `${saud}, ${state.membro.nome}`,
      `<button class="btn ghost" id="a-cx">+ Lançamento</button><button class="btn primary" id="a-ped">+ Pedido</button>`)}
    ${avisos.length ? `<div class="alerta" data-go="pedidos"><span class="badge">${avisos.length}</span><div><b>${avisos.length === 1 ? 'Novo pedido pago no site' : avisos.length + ' pedidos pagos no site'}</b><div class="small mute">${esc(avisos.map(a => a.cliente_nome || a.site_ref).join(', '))} · abra Pedidos pra decidir o que fazer</div></div><span class="ouro">›</span></div>` : ''}
    <div class="kpis">
      <div class="card gold kpi"><div class="label">Saldo em caixa</div><div class="val ${saldo < 0 ? 'erro' : ''}" style="font-size:34px">${brl(saldo)}</div>
        <div class="sub">Em ${nomeMes}: <span class="ok">+${brl(entMes)}</span> · <span class="erro">−${brl(saiMes)}</span></div></div>
      <div class="card kpi"><div class="label">Vendas no mês</div><div class="val">${brl(vendasMes)}</div><div class="sub">${metaV ? `${(vendasMes / metaV * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% da meta de ${brl(metaV)}` : vendasMesPeds.length + ' pedido(s)'}</div>${metaV ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, vendasMes / metaV * 100).toFixed(1)}%"></i></div>` : ''}</div>
      <div class="card kpi"><div class="label">Pedidos em aberto</div><div class="val">${abertos.length}</div><div class="sub">${brl(abertos.reduce((s, p) => s + totalPedido(p), 0))} a concluir</div></div>
      <div class="card kpi"><div class="label">Peças prontas</div><div class="val">${num(pecasProntas)}</div><div class="sub">${brl(valorEstoque)} em estoque a custo</div></div>
      <div class="card kpi"><div class="label">Estoque baixo</div><div class="val ${baixo.length ? 'erro' : ''}">${baixo.length}</div><div class="sub">${baixo.length ? 'itens pra repor' : 'tudo em dia'}</div></div>
    </div>
    <div class="cols">
      <div>
        <div class="box">
          <div class="box-head"><h2>Pedidos em andamento</h2><button class="btn ghost sm" data-go="pedidos">Ver todos</button></div>
          ${abertos.length ? tabelaPedidos(abertos.slice(0, 8)) : '<div class="empty">Nenhum pedido em aberto.</div>'}
        </div>
        <div class="box">
          <div class="box-head"><h2>Evolução · 6 meses</h2><button class="btn ghost sm" data-go="relatorios">Relatórios</button></div>
          <div class="cols2" style="gap:0">${(() => { const ms = mesesAte(mes, 6), sr = serieMensal(ms, cx.data, peds.data);
            return `<div style="padding:14px 16px 10px;border-right:1px solid var(--linha-2)"><div class="small mute" style="margin-bottom:4px">Entradas × saídas</div>${svgBarras(ms, sr.e, sr.sx)}</div>
              <div style="padding:14px 16px 10px"><div class="small mute" style="margin-bottom:4px">Vendas</div>${svgLinha(ms, sr.v, metaV)}</div>`; })()}</div>
        </div>
        <div class="box">
          <div class="box-head"><h2>Últimos lançamentos</h2><button class="btn ghost sm" data-go="caixa">Caixa</button></div>
          ${cx.data.length ? `<div class="list-mini">${cx.data.slice(0, 6).map(l => `<div class="lm" data-cx="${l.id}"><div><div>${esc(l.descricao || l.categoria)}</div><div class="small mute">${dataBR(l.data)} · ${esc(l.categoria)}</div></div><div class="num ${l.tipo === 'entrada' ? 'ok' : 'erro'}">${l.tipo === 'entrada' ? '+' : '−'}${brl(l.valor)}</div></div>`).join('')}</div>` : '<div class="empty">Nenhum lançamento ainda.</div>'}
        </div>
      </div>
      <div>
        <div class="box">
          <div class="box-head"><h2>Contas até ${dataBR(em7).slice(0, 5)}</h2><button class="btn ghost sm" data-go="contas">Contas</button></div>
          ${contas.data.length ? `<div class="list-mini">${contas.data.map(c => `<div class="lm" data-conta="${c.id}"><div><div>${esc(c.descricao)}</div><div class="small ${c.vencimento < hoje() ? 'erro' : 'mute'}">${c.vencimento < hoje() ? 'Venceu' : 'Vence'} ${dataBR(c.vencimento)} · ${esc(c.natureza)}</div></div><div class="num ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${c.tipo === 'pagar' ? '−' : '+'}${brl(c.valor)}</div></div>`).join('')}</div>` : '<div class="empty">Nada vencendo nos próximos 7 dias.</div>'}
        </div>
        <div class="box">
          <div class="box-head"><h2>Metas de ${nomeMes}</h2><button class="btn ghost sm" id="a-metas">Definir</button></div>
          <div style="padding:16px 18px 4px">${barraMeta('Vendas', vendasMes, metaV, brl)}${barraMeta('Peças vendidas', pecasMes, metaP, num)}</div>
        </div>
        <div class="box">
          <div class="box-head"><h2>Orçamento de ${nomeMes}</h2><button class="btn ghost sm" id="a-orc">Definir</button></div>
          ${estourados.length ? `<div class="small erro" style="padding:10px 18px 0">Passou do teto: ${estourados.map(o => esc(o.categoria)).join(', ')}</div>` : ''}
          ${blocoOrcamento(orcR.data, gastosMes)}
        </div>
        <div class="box">
          <div class="box-head"><h2>Atalhos</h2></div>
          <div class="atalhos">
            <button class="btn ghost" id="a-ent">+ Entrada de estoque</button>
            <button class="btn ghost" id="a-item">+ Novo item</button>
            <button class="btn ghost" id="a-ped2">+ Pedido</button>
            <button class="btn ghost" id="a-cx2">+ Lançamento</button>
          </div>
        </div>
        <div class="box">
          <div class="box-head"><h2>Repor estoque</h2><button class="btn ghost sm" data-go="estoque">Estoque</button></div>
          ${baixo.length ? `<div class="list-mini">${baixo.slice(0, 10).map(i => `<div class="lm" data-item="${i.id}"><div><div>${esc(nomeItem(i))}</div><div class="small mute">Mínimo ${num(i.estoque_minimo)} ${esc(i.unidade)}</div></div><div class="num erro serif" style="font-size:18px">${num(i.quantidade)}</div></div>`).join('')}</div>` : '<div class="empty">Nada abaixo do mínimo.</div>'}
        </div>
      </div>
    </div>`;
  bindHead(v);
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => irPara(b.dataset.go));
  v.querySelectorAll('[data-pedido]').forEach(r => r.onclick = () => formPedido(r.dataset.pedido));
  v.querySelectorAll('[data-item]').forEach(r => r.onclick = () => detalheItem(r.dataset.item));
  v.querySelectorAll('[data-cx]').forEach(r => r.onclick = () => formCaixa(cx.data.find(l => l.id === r.dataset.cx)));
  v.querySelectorAll('[data-conta]').forEach(r => r.onclick = () => formConta(contas.data.find(c => c.id === r.dataset.conta)));
  $('#a-ped').onclick = $('#a-ped2').onclick = () => formPedido();
  $('#a-cx').onclick = $('#a-cx2').onclick = () => formCaixa();
  $('#a-ent').onclick = () => formMovimento(null, 'entrada');
  $('#a-metas').onclick = () => formMetas();
  $('#a-orc').onclick = () => formOrcamentos();
  $('#a-item').onclick = () => formItem();
  fab(() => formPedido());
}

// ---------- ESTOQUE ----------
const nomeItem = (i) => [i.nome, i.cor, i.tamanho].filter(Boolean).join(' · ');
const ehBaixo = (i) => Number(i.estoque_minimo) > 0 && Number(i.quantidade) <= Number(i.estoque_minimo);

const ORDEM_TAM = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'Único'];
const ordTam = (a, b) => { const ia = ORDEM_TAM.indexOf(a), ib = ORDEM_TAM.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a).localeCompare(String(b)); };
const TIPO_COLECAO = { 'Espécimes': 'Drop', 'Fixa': 'Coleção fixa' };
const SEM_COLECAO = 'Peças sem coleção', MATERIAIS = 'Materiais e insumos';

function grupoDoItem(i) {
  if (i.categoria !== 'Peça pronta') return MATERIAIS;
  return i.colecao || SEM_COLECAO;
}
function agruparModelos(itens) {
  const mods = {};
  itens.forEach(i => {
    const g = grupoDoItem(i), k = g + '|' + i.nome;
    const m = mods[k] ??= { chave: k, grupo: g, nome: i.nome, categoria: i.categoria, itens: [] };
    m.itens.push(i);
  });
  return Object.values(mods).map(m => {
    m.total = m.itens.reduce((s, i) => s + Number(i.quantidade), 0);
    m.cores = [...new Set(m.itens.map(i => i.cor || '—'))];
    m.tams = [...new Set(m.itens.map(i => i.tamanho || '—'))].sort(ordTam);
    m.baixo = m.itens.filter(ehBaixo).length;
    const precos = [...new Set(m.itens.map(i => i.preco_venda).filter(v => v != null).map(Number))];
    m.preco = precos.length === 1 ? brl(precos[0]) : precos.length ? `${brl(Math.min(...precos))}–${brl(Math.max(...precos))}` : null;
    m.custo = m.itens.reduce((s, i) => s + Math.max(0, Number(i.quantidade)) * (Number(i.custo_unitario) || 0), 0);
    return m;
  }).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
}
const COR_HEX = { 'preto': '#141414', 'branco': '#f4f1ea', 'verde musgo': '#4b5a2e', 'cinza': '#8b8d8a', 'off-white': '#ece4d0', 'marrom': '#5d4030' };
const swatch = (c) => `<span class="sw" title="${esc(c)}" style="background:${COR_HEX[String(c).toLowerCase()] || 'var(--oliva)'}"></span>`;

async function viewEstoque(v) {
  const { data, error } = await sb.from('central_itens').select('*').order('nome');
  if (error) throw error;
  state.estoqueCache = data;
  const modelos = agruparModelos(data);
  const grupos = [...new Set(modelos.map(m => m.grupo))].sort((a, b) => {
    const peso = (g) => g === MATERIAIS ? 3 : g === SEM_COLECAO ? 2 : TIPO_COLECAO[g] === 'Drop' ? 0 : 1;
    return peso(a) - peso(b) || a.localeCompare(b, 'pt-BR');
  });
  const abas = ['Tudo', ...grupos, ...(data.some(ehBaixo) ? ['Baixo'] : [])];
  if (!abas.includes(state.filtros.estoque)) state.filtros.estoque = grupos[0] || 'Tudo';
  const f = state.filtros.estoque, q = state.busca.toLowerCase();
  const lista = modelos.filter(m => (f === 'Tudo' || (f === 'Baixo' ? m.baixo : m.grupo === f)) &&
    (!q || [m.nome, m.grupo, m.categoria, ...m.itens.flatMap(i => [i.cor, i.tamanho, i.sku])].join(' ').toLowerCase().includes(q)));
  const totalUn = lista.reduce((s, m) => s + m.total, 0), totalCusto = lista.reduce((s, m) => s + m.custo, 0);
  const rotulo = (g) => g === 'Tudo' || g === 'Baixo' ? (g === 'Baixo' ? 'Estoque baixo' : 'Tudo') : `${esc(g)}${TIPO_COLECAO[g] ? ` <span class="tipo">${TIPO_COLECAO[g]}</span>` : ''}`;
  const porGrupo = f === 'Tudo' || f === 'Baixo' ? [...new Set(lista.map(m => m.grupo))].sort((a, b) => grupos.indexOf(a) - grupos.indexOf(b)) : [f];

  v.innerHTML = `
    ${pageHead('Peças por modelo, materiais e insumos', 'Estoque', `<button class="btn ghost" id="imp-cat">Importar do site</button><button class="btn ghost" id="mov">± Movimentar</button><button class="btn primary" id="novo">+ Novo item</button>`)}
    <div class="abas">${abas.map(a => `<button class="aba ${a === f ? 'on' : ''}" data-f="${esc(a)}">${rotulo(a)}</button>`).join('')}</div>
    <div class="toolbar">
      <input class="search" id="busca" placeholder="Buscar modelo, cor, tamanho, SKU…" value="${esc(state.busca)}">
      <span class="count">${lista.length} modelo(s) · ${num(totalUn)} un. · ${brl(totalCusto)} a custo</span>
    </div>
    ${lista.length ? porGrupo.map(g => {
      const ms = lista.filter(m => m.grupo === g);
      return `${porGrupo.length > 1 ? `<div class="grupo-tit"><h2>${esc(g)}</h2>${TIPO_COLECAO[g] ? `<span class="tipo">${TIPO_COLECAO[g]}</span>` : ''}<span class="small mute">${ms.length} modelo(s)</span></div>` : ''}
      <div class="modelos">${ms.map(m => `
        <button class="modelo" data-mod="${esc(m.chave)}">
          <div class="m-top"><span class="m-nome">${esc(m.nome)}</span>${m.baixo ? `<span class="pill erro">${m.baixo} baixo</span>` : ''}</div>
          <div class="m-qtd"><span class="serif">${num(m.total)}</span> <span class="small mute">${m.grupo === MATERIAIS ? esc(m.itens[0].unidade) : 'peças'}</span></div>
          <div class="m-info">
            ${m.grupo === MATERIAIS ? `<span class="small mute">${esc(m.categoria)}</span>` : `<span class="sws">${m.cores.filter(c => c !== '—').map(swatch).join('')}</span><span class="small mute">${m.tams.filter(t => t !== '—').join(' · ')}</span>`}
          </div>
          <div class="m-rod small mute"><span>${m.itens.length} variação(ões)</span><span>${m.preco || ''}</span></div>
        </button>`).join('')}</div>`;
    }).join('') : '<div class="box"><div class="empty">Nenhum modelo aqui. Use <b>Importar do site</b> ou <b>+ Novo item</b>.</div></div>'}`;
  bindHead(v); bindBusca(v, () => viewEstoque(v));
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.filtros.estoque = b.dataset.f; viewEstoque(v); });
  v.querySelectorAll('[data-mod]').forEach(b => b.onclick = () => detalheModelo(b.dataset.mod));
  $('#mov').onclick = () => formMovimento(null, 'entrada');
  $('#imp-cat').onclick = () => importarCatalogo();
  $('#novo').onclick = () => formItem();
  fab(() => formItem());
}

async function detalheModelo(chave) {
  const { data, error } = await sb.from('central_itens').select('*').order('nome');
  if (error) return erro(error);
  const m = agruparModelos(data).find(x => x.chave === chave);
  if (!m) { closeSheet(); return renderView(); }
  const cel = (cor, tam) => m.itens.find(i => (i.cor || '—') === cor && (i.tamanho || '—') === tam);
  const totCor = (cor) => m.itens.filter(i => (i.cor || '—') === cor).reduce((s, i) => s + Number(i.quantidade), 0);
  const totTam = (tam) => m.itens.filter(i => (i.tamanho || '—') === tam).reduce((s, i) => s + Number(i.quantidade), 0);
  const it0 = m.itens[0];
  openSheet(`${sheetHead(m.nome, m.grupo + (TIPO_COLECAO[m.grupo] ? ' · ' + TIPO_COLECAO[m.grupo] : ''))}
    <div class="cols3" style="margin-bottom:14px">
      <div class="card kpi"><div class="label">Em estoque</div><div class="val">${num(m.total)}</div><div class="sub">${m.itens.length} variação(ões)</div></div>
      <div class="card kpi"><div class="label">Preço de venda</div><div class="val" style="font-size:20px">${m.preco || '—'}</div></div>
      <div class="card kpi"><div class="label">Valor a custo</div><div class="val" style="font-size:20px">${brl(m.custo)}</div></div>
    </div>
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:16px">
      <button class="btn" id="g-ent">+ Entrada em grade</button><button class="btn ghost" id="g-sai">− Saída em grade</button>
      <button class="btn ghost" id="g-var">+ Nova cor/tamanho</button><button class="btn ghost" id="g-edit">Editar preço/custo do modelo</button>
    </div>
    <div class="box"><div class="box-head"><h2>Cores × tamanhos</h2><span class="small mute">clique numa célula pra ver o histórico</span></div>
      <div class="tbl-wrap"><table class="tbl grade"><thead><tr><th>Cor</th>${m.tams.map(t => `<th class="c">${esc(t)}</th>`).join('')}<th class="c">Total</th></tr></thead><tbody>
      ${m.cores.map(cor => `<tr style="cursor:default"><td class="t">${cor !== '—' ? swatch(cor) : ''} ${esc(cor)}</td>
        ${m.tams.map(t => { const i = cel(cor, t); return i ? `<td class="c"><button class="cel ${ehBaixo(i) ? 'baixo' : Number(i.quantidade) <= 0 ? 'zero' : ''}" data-item="${i.id}">${num(i.quantidade)}</button></td>` : '<td class="c mute">—</td>'; }).join('')}
        <td class="c num"><b>${num(totCor(cor))}</b></td></tr>`).join('')}
      <tr style="cursor:default"><td class="mute">Total</td>${m.tams.map(t => `<td class="c num mute">${num(totTam(t))}</td>`).join('')}<td class="c num"><b class="ouro">${num(m.total)}</b></td></tr>
      </tbody></table></div></div>
    ${it0.sku ? `<p class="small mute">SKUs no padrão do site (${esc(it0.sku)} …).</p>` : ''}`, (el) => {
    el.querySelectorAll('[data-item]').forEach(b => b.onclick = () => detalheItem(b.dataset.item));
    $('#g-ent', el).onclick = () => formGrade(m, 'entrada');
    $('#g-sai', el).onclick = () => formGrade(m, 'saida');
    $('#g-var', el).onclick = () => formItem({ ...it0, id: undefined, quantidade: 0, sku: null }, true);
    $('#g-edit', el).onclick = () => formModelo(m);
  }, true, 'modelo:' + chave);
}

function formGrade(m, tipo) {
  openSheet(`${sheetHead(tipo === 'entrada' ? 'Entrada em grade' : 'Saída em grade', m.nome)}
    <form id="f">
      <p class="small mute" style="margin-top:-6px">Preencha só as células que mudam. ${tipo === 'entrada' ? 'Ex.: chegou um lote da Gubo.' : 'Ex.: brinde, defeito, peça usada em foto.'}</p>
      <div class="tbl-wrap box"><table class="tbl grade"><thead><tr><th>Cor</th>${m.tams.map(t => `<th class="c">${esc(t)}</th>`).join('')}</tr></thead><tbody>
        ${m.cores.map(cor => `<tr style="cursor:default"><td class="t">${cor !== '—' ? swatch(cor) : ''} ${esc(cor)}</td>${m.tams.map(t => {
          const i = m.itens.find(x => (x.cor || '—') === cor && (x.tamanho || '—') === t);
          return i ? `<td class="c"><input class="gin" name="${i.id}" inputmode="numeric" placeholder="${num(i.quantidade)}" title="Hoje: ${num(i.quantidade)}"></td>` : '<td class="c mute">—</td>';
        }).join('')}</tr>`).join('')}
      </tbody></table></div>
      <div class="grid2">
        <div class="field"><label>Data</label><input name="__data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Motivo</label><input name="__motivo" list="motivos-g" placeholder="${tipo === 'entrada' ? 'Lote Gubo' : 'Brinde / divulgação'}"></div>
      </div>
      <datalist id="motivos-g"><option>Lote Gubo</option><option>Ajuste de contagem</option><option>Devolução</option><option>Brinde / divulgação</option><option>Defeito / perda</option><option>Venda avulsa</option></datalist>
      <div class="actions"><button class="btn" type="submit" id="ok">Lançar</button></div>
    </form>`, (el) => {
    const f = $('#f', el), ok = $('#ok', el);
    const somar = () => { const t = [...f.querySelectorAll('.gin')].reduce((s, i) => s + (toNum(i.value) || 0), 0); ok.textContent = t ? `Lançar ${tipo === 'entrada' ? '+' : '−'}${num(t)} peça(s)` : 'Lançar'; };
    f.oninput = somar;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const movs = [...f.querySelectorAll('.gin')].map(i => ({ item_id: i.name, q: toNum(i.value) })).filter(x => x.q && x.q > 0)
        .map(x => ({ item_id: x.item_id, tipo, quantidade: x.q, data: f.__data.value, motivo: f.__motivo.value.trim() || null }));
      if (!movs.length) return toast('Preencha pelo menos uma célula');
      ok.disabled = true;
      const { error } = await sb.from('central_mov_estoque').insert(movs);
      ok.disabled = false;
      if (error) return erro(error);
      toast('Estoque atualizado'); renderView(); detalheModelo(m.chave);
    };
  });
}

function formModelo(m) {
  const custos = [...new Set(m.itens.map(i => i.custo_unitario).filter(v => v != null).map(Number))];
  const precos = [...new Set(m.itens.map(i => i.preco_venda).filter(v => v != null).map(Number))];
  const minimos = [...new Set(m.itens.map(i => Number(i.estoque_minimo)))];
  openSheet(`${sheetHead('Editar modelo', m.nome)}
    <p class="small mute" style="margin-top:-6px">Aplica a todas as ${m.itens.length} variações. Deixe em branco pra não mudar.</p>
    <form id="f">
      <div class="field"><label>Nome do modelo</label><input name="nome" value="${esc(m.nome)}" required></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div class="field"><label>Custo unitário (R$)</label><input name="custo" inputmode="decimal" placeholder="${custos.length === 1 ? fmtIn(custos[0].toFixed(2)) : custos.length ? 'vários' : '—'}"></div>
        <div class="field"><label>Preço de venda (R$)</label><input name="preco" inputmode="decimal" placeholder="${precos.length === 1 ? fmtIn(precos[0].toFixed(2)) : precos.length ? 'vários' : '—'}"></div>
        <div class="field"><label>Estoque mínimo</label><input name="minimo" inputmode="decimal" placeholder="${minimos.length === 1 ? num(minimos[0]) : 'vários'}"></div>
      </div>
      <div class="actions"><button type="button" class="btn danger" id="del">Excluir modelo</button><button class="btn" type="submit">Salvar</button></div>
    </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const upd = {};
      if (d.nome.trim() && d.nome.trim() !== m.nome) upd.nome = d.nome.trim();
      if (toNum(d.custo) != null) upd.custo_unitario = toNum(d.custo);
      if (toNum(d.preco) != null) upd.preco_venda = toNum(d.preco);
      if (toNum(d.minimo) != null) upd.estoque_minimo = toNum(d.minimo);
      if (!Object.keys(upd).length) return closeSheet();
      const { error } = await sb.from('central_itens').update(upd).in('id', m.itens.map(i => i.id));
      if (error) return erro(error);
      toast('Modelo atualizado'); renderView(); detalheModelo(m.grupo + '|' + (upd.nome || m.nome));
    };
    $('#del', el).onclick = async () => {
      if (!await confirmar(`Excluir o modelo "${m.nome}" com as ${m.itens.length} variações e todo o histórico de movimentações? Isso não tem volta.`)) return;
      const { error } = await sb.from('central_itens').delete().in('id', m.itens.map(i => i.id));
      if (error) return erro(error);
      closeSheet(); toast('Modelo excluído'); renderView();
    };
  });
}


async function detalheItem(id) {
  const [{ data: i, error }, { data: movs, error: e2 }] = await Promise.all([
    sb.from('central_itens').select('*').eq('id', id).single(),
    sb.from('central_mov_estoque').select('*').eq('item_id', id).order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(100),
  ]);
  if (error || e2) return erro(error || e2);
  openSheet(`${sheetHead(nomeItem(i), i.categoria + (i.colecao ? ' · ' + i.colecao : ''))}
    <div class="cols3" style="margin-bottom:14px">
      <div class="card kpi"><div class="label">Em estoque</div><div class="val ${ehBaixo(i) ? 'erro' : ''}">${num(i.quantidade)} <span class="small mute">${esc(i.unidade)}</span></div>${Number(i.estoque_minimo) ? `<div class="sub">mínimo ${num(i.estoque_minimo)}</div>` : ''}</div>
      <div class="card kpi"><div class="label">Custo / venda</div><div class="val" style="font-size:19px">${i.custo_unitario != null ? brl(i.custo_unitario) : '—'} <span class="mute">/</span> ${i.preco_venda != null ? brl(i.preco_venda) : '—'}</div></div>
      <div class="card kpi"><div class="label">Valor a custo</div><div class="val" style="font-size:22px">${brl(Math.max(0, i.quantidade) * (i.custo_unitario || 0))}</div></div>
    </div>
    ${i.sku || i.obs ? `<p class="small mute">${i.sku ? 'SKU ' + esc(i.sku) : ''}${i.sku && i.obs ? ' · ' : ''}${esc(i.obs || '')}</p>` : ''}
    <div style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:18px">
      <button class="btn" id="ent">+ Entrada</button><button class="btn ghost" id="sai">− Saída</button>
      <button class="btn ghost" id="edit">Editar</button><button class="btn ghost" id="dup">Duplicar (outro tamanho/cor)</button>
    </div>
    <div class="box"><div class="box-head"><h2>Movimentações</h2><span class="small mute">clique numa linha manual pra excluir</span></div>
    ${movs.length ? `<table class="tbl"><thead><tr><th>Data</th><th>Motivo</th><th class="r">Qtd.</th></tr></thead><tbody>
      ${movs.map(m => `<tr data-mov="${m.id}"><td class="num">${dataBR(m.data)}</td><td>${esc(m.motivo || (m.tipo === 'entrada' ? 'Entrada' : 'Saída'))}${m.pedido_id ? ' <span class="pill">automático</span>' : ''}</td>
        <td class="r num ${m.tipo === 'entrada' ? 'ok' : 'erro'}">${m.tipo === 'entrada' ? '+' : '−'}${num(m.quantidade)}</td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">Sem movimentações.</div>'}</div>`, (el) => {
    $('#ent', el).onclick = () => formMovimento(i, 'entrada');
    $('#sai', el).onclick = () => formMovimento(i, 'saida');
    $('#edit', el).onclick = () => formItem(i);
    $('#dup', el).onclick = () => formItem(i, true);
    el.querySelectorAll('[data-mov]').forEach(r => r.onclick = async () => {
      const m = movs.find(x => x.id === r.dataset.mov);
      if (m.pedido_id) return toast('Essa saída é de um pedido. Edite ou cancele o pedido.');
      if (!await confirmar(`Excluir esta movimentação (${m.tipo === 'entrada' ? '+' : '−'}${num(m.quantidade)})? O saldo do item será corrigido.`)) return;
      const { error } = await sb.from('central_mov_estoque').delete().eq('id', m.id);
      if (error) return erro(error);
      toast('Movimentação excluída'); detalheItem(id); renderView();
    });
  }, true, 'item:' + id);
}

// ---------- AVISOS DO SITE ----------
async function carregarAvisos() {
  const { data, error } = await sb.from('central_avisos_site').select('*').order('pago_em');
  if (error) throw error;
  atualizarBadge(data.length);
  return data;
}
function atualizarBadge(n) {
  document.querySelectorAll('[data-tab=pedidos]').forEach(b => {
    let el = b.querySelector('.badge');
    if (!n) { el && el.remove(); return; }
    if (!el) { el = document.createElement('span'); el.className = 'badge'; b.appendChild(el); }
    el.textContent = n;
  });
}
const blocoAvisos = (avisos) => !avisos.length ? '' : `
  <div class="box avisos"><div class="box-head"><h2>Pedidos do site aguardando você <span class="badge">${avisos.length}</span></h2><span class="small mute">Nada foi registrado ainda. Você decide o que fazer.</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pago em</th><th>Pedido</th><th>Cliente</th><th class="hide-m">Peças</th><th class="r">Total</th><th></th></tr></thead><tbody>
    ${avisos.map(a => `<tr style="cursor:default"><td class="num">${a.pago_em ? dataHoraBR(a.pago_em) : '—'}</td><td class="ouro num">${esc(a.site_ref || '—')}</td>
      <td><div class="t">${esc(a.cliente_nome || '—')}</div><div class="s">${esc(a.cliente_contato || '')}</div></td>
      <td class="hide-m s" style="max-width:320px">${esc(a.itens || '')}</td><td class="r num">${brl(a.total)}</td>
      <td class="r" style="white-space:nowrap"><button class="btn sm" data-aviso-ok="${a.id}">Registrar pedido</button> <button class="btn ghost sm" data-aviso-x="${a.id}">Dispensar</button></td></tr>`).join('')}
    </tbody></table></div></div>`;
function bindAvisos(v, avisos) {
  v.querySelectorAll('[data-aviso-ok]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { data: pid, error } = await sb.rpc('central_aviso_para_pedido', { p_aviso: b.dataset.avisoOk });
    if (error) { b.disabled = false; return erro(error); }
    toast('Pedido registrado. Defina o atendimento.'); await renderView(); formPedido(pid);
  });
  v.querySelectorAll('[data-aviso-x]').forEach(b => b.onclick = async () => {
    const a = avisos.find(x => x.id === b.dataset.avisoX);
    if (!await confirmar(`Dispensar o aviso do pedido ${a.site_ref || ''} de ${a.cliente_nome || 'cliente'}? Ele some da Central (o pedido no site não muda).`)) return;
    const { error } = await sb.from('central_avisos_site').delete().eq('id', a.id);
    if (error) return erro(error);
    toast('Aviso dispensado'); renderView();
  });
}

// ---------- PEDIDOS ----------
const tabelaPedidos = (lista) => `<div class="tbl-wrap"><table class="tbl"><thead><tr>
  <th>Nº</th><th>Cliente</th><th class="hide-m">Data</th><th class="hide-m">Canal</th><th class="hide-m">Peças</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>
  ${lista.map(p => {
    const pecas = (p.central_pedido_itens || []).map(x => `${num(x.quantidade)}× ${x.descricao}`).join(', ');
    return `<tr data-pedido="${p.id}"><td class="num ouro">#${p.numero}</td>
      <td><div class="t">${esc(p.cliente_nome || 'Sem nome')}${p.origem === 'site' ? ' <span class="pill ouro">site</span>' : ''}${p.atendimento && p.atendimento !== 'A definir' ? ` <span class="pill">${esc(p.atendimento)}</span>` : p.origem === 'site' ? ' <span class="pill erro">atendimento a definir</span>' : ''}</div><div class="s hide-d">${dataBR(p.data)} · ${esc(p.canal)}</div></td>
      <td class="hide-m num">${dataBR(p.data)}</td><td class="hide-m">${esc(p.canal)}</td>
      <td class="hide-m s" style="max-width:280px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${esc(pecas)}">${esc(pecas)}</td>
      <td>${pillStatus(p.status)}</td><td class="r num">${brl(totalPedido(p))}</td></tr>`;
  }).join('')}</tbody></table></div>`;

async function viewPedidos(v) {
  const [{ data, error }, avisos] = await Promise.all([
    sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit,descricao)').order('numero', { ascending: false }),
    carregarAvisos(),
  ]);
  if (error) throw error;
  const filtros = ['Ativos', 'Todos', ...STATUS];
  const f = state.filtros.pedidos, q = state.busca.toLowerCase();
  const lista = data.filter(p => (f === 'Todos' || (f === 'Ativos' ? !['Entregue', 'Cancelado'].includes(p.status) : p.status === f)) &&
    (!q || [p.numero, p.cliente_nome, p.cliente_contato, p.canal, ...(p.central_pedido_itens || []).map(x => x.descricao)].join(' ').toLowerCase().includes(q)));
  v.innerHTML = `
    ${pageHead('Site, Instagram, WhatsApp e feiras', 'Pedidos', `<button class="btn primary" id="novo">+ Novo pedido</button>`)}
    ${blocoAvisos(avisos)}
    <div class="toolbar">
      <input class="search" id="busca" placeholder="Buscar nº, cliente, peça…" value="${esc(state.busca)}">
      <div class="chips">${filtros.map(c => `<button class="chip ${c === f ? 'on' : ''}" data-f="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <span class="count">${lista.length} pedidos · ${brl(lista.filter(p => p.status !== 'Cancelado').reduce((s, p) => s + totalPedido(p), 0))}</span>
    </div>
    <div class="box">${lista.length ? tabelaPedidos(lista) : '<div class="empty">Nenhum pedido aqui.</div>'}</div>`;
  bindHead(v); bindBusca(v, () => viewPedidos(v)); bindAvisos(v, avisos);
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.filtros.pedidos = b.dataset.f; viewPedidos(v); });
  v.querySelectorAll('[data-pedido]').forEach(r => r.onclick = () => formPedido(r.dataset.pedido));
  $('#novo').onclick = () => formPedido();
  fab(() => formPedido());
}

// ---------- CAIXA ----------
async function viewCaixa(v) {
  const [{ data, error }, orcR] = await Promise.all([
    sb.from('central_caixa').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }),
    sb.from('central_orcamentos').select('*'),
  ]);
  if (error) throw error; if (orcR.error) throw orcR.error;
  const meses = [...new Set([mesAtual(), ...data.map(l => l.data.slice(0, 7))])].sort().reverse();
  const f = state.filtros.caixa;
  const lista = f === 'Tudo' ? data : data.filter(l => l.data.startsWith(f));
  const ent = lista.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const sai = lista.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const saldo = data.reduce((s, l) => s + (l.tipo === 'entrada' ? 1 : -1) * Number(l.valor), 0);
  const porCat = {}; lista.filter(l => l.tipo === 'saida').forEach(l => porCat[l.categoria] = (porCat[l.categoria] || 0) + Number(l.valor));
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const nomeMes = (m) => m === 'Tudo' ? 'Tudo' : new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

  v.innerHTML = `
    ${pageHead('Entradas, saídas e aportes', 'Caixa', `<button class="btn ghost" id="col">Resultado por coleção</button><button class="btn primary" id="novo">+ Lançamento</button>`)}
    <div class="kpis" style="grid-template-columns:1.4fr 1fr 1fr 1fr">
      <div class="card gold kpi"><div class="label">Saldo atual</div><div class="val ${saldo < 0 ? 'erro' : ''}" style="font-size:34px">${brl(saldo)}</div><div class="sub">todos os lançamentos</div></div>
      <div class="card kpi"><div class="label">Entradas · ${nomeMes(f)}</div><div class="val ok">${brl(ent)}</div></div>
      <div class="card kpi"><div class="label">Saídas · ${nomeMes(f)}</div><div class="val erro">${brl(sai)}</div></div>
      <div class="card kpi"><div class="label">Resultado · ${nomeMes(f)}</div><div class="val ${ent - sai < 0 ? 'erro' : ''}">${brl(ent - sai)}</div></div>
    </div>
    <div class="toolbar"><div class="chips">${[...meses, 'Tudo'].map(m => `<button class="chip ${m === f ? 'on' : ''}" data-m="${m}">${nomeMes(m)}</button>`).join('')}</div>
      <span class="count">${lista.length} lançamentos</span></div>
    <div class="cols">
      <div class="box">${lista.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>
          <th>Data</th><th>Descrição</th><th class="hide-m">Categoria</th><th class="hide-m">Coleção</th><th class="hide-m">Pessoa</th><th class="hide-m">Forma</th><th class="r">Valor</th></tr></thead><tbody>
        ${lista.map(l => `<tr data-cx="${l.id}"><td class="num">${dataBR(l.data)}</td>
          <td><div class="t">${esc(l.descricao || l.categoria)}${l.comprovante_url ? ` <a href="${esc(l.comprovante_url)}" target="_blank" rel="noopener" class="ouro" title="Abrir comprovante" data-stop>📎</a>` : ''}</div><div class="s hide-d">${esc(l.categoria)}</div></td>
          <td class="hide-m"><span class="pill">${esc(l.categoria)}</span></td><td class="hide-m mute">${esc(l.colecao || '—')}</td>
          <td class="hide-m mute">${esc(l.pessoa || '—')}</td><td class="hide-m mute">${esc(l.forma_pagamento || '—')}</td>
          <td class="r num ${l.tipo === 'entrada' ? 'ok' : 'erro'}">${l.tipo === 'entrada' ? '+' : '−'}${brl(l.valor)}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="empty">Nenhum lançamento nesse período.</div>'}</div>
      <div class="box"><div class="box-head"><h2>${f === 'Tudo' ? 'Para onde foi' : 'Orçamento · ' + nomeMes(f)}</h2><button class="btn ghost sm" id="orc">Definir orçamento</button></div>
        ${f === 'Tudo' ? (cats.length ? `<div style="padding:16px 18px">${cats.map(([c, val]) => barraOrc(c, val, null, cats[0][1])).join('')}</div>` : '<div class="empty">Sem saídas.</div>') : blocoOrcamento(orcR.data, porCat)}
      </div>
    </div>`;
  bindHead(v);
  v.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { state.filtros.caixa = b.dataset.m; viewCaixa(v); });
  v.querySelectorAll('[data-cx]').forEach(r => r.onclick = (e) => { if (e.target.closest('[data-stop]')) return; formCaixa(data.find(l => l.id === r.dataset.cx)); });
  $('#col').onclick = () => resumoColecoes(data);
  $('#orc').onclick = () => formOrcamentos();
  $('#novo').onclick = () => formCaixa();
  fab(() => formCaixa());
}

// ---------- MAIS (mobile) / EQUIPE / LOG / CONTA ----------
async function viewMais(v) {
  const dono = state.membro.papel === 'dono';
  v.innerHTML = `${pageHead('Swamp Chill', 'Mais')}
    <div class="box list-mini">
      <div class="lm" data-go="contas"><div>Contas<div class="small mute">A pagar e a receber</div></div><span class="ouro">›</span></div>
      <div class="lm" data-go="calculadora"><div>Calculadora<div class="small mute">Preço, taxas e margem</div></div><span class="ouro">›</span></div>
      <div class="lm" data-go="relatorios"><div>Relatórios<div class="small mute">Fechamento do mês em PDF</div></div><span class="ouro">›</span></div>
      <div class="lm" data-go="equipe"><div>Equipe<div class="small mute">${dono ? 'Convidar e gerenciar acessos' : 'Quem tem acesso'}</div></div><span class="ouro">›</span></div>
      ${dono ? '<div class="lm" data-go="log"><div>Log de atividades<div class="small mute">Tudo que foi criado, editado ou excluído</div></div><span class="ouro">›</span></div>' : ''}
      <div class="lm" data-go="conta"><div>Minha conta<div class="small mute">Senha e sair</div></div><span class="ouro">›</span></div>
    </div>`;
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => irPara(b.dataset.go));
}

async function viewConta(v) {
  v.innerHTML = `${pageHead('Acesso', 'Minha conta')}
    <div class="cols"><div class="box"><div class="box-head"><h2>Trocar senha</h2></div><div style="padding:18px">
      <form id="f"><div class="field"><label>Nova senha</label><input name="s" type="password" minlength="6" required autocomplete="new-password"></div><button class="btn">Salvar nova senha</button></form></div></div>
      <div class="box"><div class="box-head"><h2>Sessão</h2></div><div style="padding:18px"><p class="mute" style="margin-top:0">${esc(state.user.email)}</p><button class="btn danger" id="sair">Sair</button></div></div></div>`;
  bindHead(v);
  $('#f').onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return erro(error); e.target.reset(); toast('Senha alterada'); };
  $('#sair').onclick = () => sb.auth.signOut();
}

async function viewEquipe(v) {
  const dono = state.membro.papel === 'dono';
  const [m, c] = await Promise.all([
    sb.from('central_membros').select('*').order('criado_em'),
    dono ? sb.from('central_convites').select('*').order('criado_em') : Promise.resolve({ data: [] }),
  ]);
  if (m.error) throw m.error;
  v.innerHTML = `${pageHead('Acessos ao painel', 'Equipe')}
    <div class="cols">
      <div>
        <div class="box"><div class="box-head"><h2>Membros</h2></div>
          <table class="tbl"><thead><tr><th>Nome</th><th class="hide-m">E-mail</th><th>Papel</th>${dono ? '<th></th>' : ''}</tr></thead><tbody>
          ${m.data.map(x => `<tr style="cursor:default"><td class="t">${esc(x.nome)}<div class="s hide-d">${esc(x.email)}</div></td><td class="hide-m mute">${esc(x.email)}</td>
            <td><span class="pill ${x.papel === 'dono' ? 'ouro' : ''}">${x.papel === 'dono' ? 'Dono' : 'Sócio'}</span></td>
            ${dono ? `<td class="r">${x.user_id !== state.user.id ? `<button class="btn danger sm" data-rm="${x.user_id}">Remover acesso</button>` : ''}</td>` : ''}</tr>`).join('')}
          </tbody></table></div>
        ${dono && c.data.length ? `<div class="box"><div class="box-head"><h2>Convites pendentes</h2></div>
          <table class="tbl"><tbody>${c.data.map(x => `<tr style="cursor:default"><td class="t">${esc(x.nome)}</td><td class="mute">${esc(x.email)}</td><td class="r"><button class="btn ghost sm" data-cc="${esc(x.email)}">Cancelar</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      </div>
      ${dono ? `<div class="box"><div class="box-head"><h2>Convidar sócio</h2></div><div style="padding:18px">
        <form id="f"><div class="field"><label>Nome</label><input name="nome" required></div><div class="field"><label>E-mail</label><input name="email" type="email" required></div>
        <button class="btn block">Adicionar convite</button></form>
        <p class="small mute">Depois do convite, a pessoa abre o SWC Central e toca em "Criar conta" com esse e-mail. Sócios podem criar, editar e excluir tudo, mas não veem o log.</p></div></div>` : ''}
    </div>`;
  bindHead(v);
  if (!dono) return;
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    const { error } = await sb.from('central_convites').insert({ nome: d.nome.trim(), email: d.email.trim().toLowerCase(), papel: 'socio' });
    if (error) return erro(error);
    toast('Convite criado'); viewEquipe(v);
  };
  v.querySelectorAll('[data-cc]').forEach(b => b.onclick = async () => {
    if (!await confirmar(`Cancelar o convite de ${b.dataset.cc}?`)) return;
    const { error } = await sb.from('central_convites').delete().eq('email', b.dataset.cc); if (error) return erro(error); viewEquipe(v);
  });
  v.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
    const x = m.data.find(y => y.user_id === b.dataset.rm);
    if (!await confirmar(`Remover o acesso de ${x.nome}? A conta continua existindo, mas não entra mais no painel.`)) return;
    const { error } = await sb.from('central_membros').delete().eq('user_id', x.user_id); if (error) return erro(error); viewEquipe(v);
  });
}

const logState = { pagina: 0, user: '', tabela: '' };
async function viewLog(v) {
  if (state.membro.papel !== 'dono') { state.tab = 'inicio'; return render(); }
  const { pagina, user, tabela } = logState;
  let q = sb.from('central_log').select('*').order('em', { ascending: false }).range(pagina * 50, pagina * 50 + 49);
  if (user) q = q.eq('usuario_nome', user);
  if (tabela) q = q.eq('tabela', tabela);
  const [{ data, error }, mem] = await Promise.all([q, sb.from('central_membros').select('nome')]);
  if (error) throw error;
  v.innerHTML = `${pageHead('Visível só pra você', 'Log de atividades')}
    <div class="toolbar">
      <div class="chips"><button class="chip ${!user ? 'on' : ''}" data-u="">Todos</button>${(mem.data || []).map(x => `<button class="chip ${user === x.nome ? 'on' : ''}" data-u="${esc(x.nome)}">${esc(x.nome)}</button>`).join('')}</div>
      <div class="chips"><button class="chip ${!tabela ? 'on' : ''}" data-tb="">Tudo</button>${['pedidos', 'itens', 'mov_estoque', 'caixa', 'membros', 'convites'].map(t => `<button class="chip ${tabela === t ? 'on' : ''}" data-tb="${t}">${NOMES_TABELA[t]}</button>`).join('')}</div>
    </div>
    <div class="box">${data.length ? `<table class="tbl"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>O quê</th></tr></thead><tbody>
      ${data.map(l => `<tr data-l="${l.id}"><td class="num mute">${dataHoraBR(l.em)}</td><td class="t">${esc(l.usuario_nome)}</td>
        <td><span class="pill ${l.acao === 'excluiu' ? 'erro' : l.acao === 'criou' ? 'ok' : 'ouro'}">${l.acao}</span> <span class="s">${esc(NOMES_TABELA[l.tabela] || l.tabela)}</span></td>
        <td>${esc(resumoReg(l.tabela, l.depois || l.antes))}<div class="diff hidden" id="d${l.id}" style="margin-top:6px"></div></td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">Nada registrado com esse filtro.</div>'}</div>
    <div style="display:flex;justify-content:space-between">${pagina > 0 ? '<button class="btn ghost sm" id="prev">‹ Mais recentes</button>' : '<span></span>'}${data.length === 50 ? '<button class="btn ghost sm" id="next">Mais antigos ›</button>' : ''}</div>`;
  bindHead(v);
  v.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { logState.user = b.dataset.u; logState.pagina = 0; viewLog(v); });
  v.querySelectorAll('[data-tb]').forEach(b => b.onclick = () => { logState.tabela = b.dataset.tb; logState.pagina = 0; viewLog(v); });
  const p = $('#prev'); if (p) p.onclick = () => { logState.pagina--; viewLog(v); };
  const n = $('#next'); if (n) n.onclick = () => { logState.pagina++; viewLog(v); };
  v.querySelectorAll('[data-l]').forEach(r => r.onclick = () => {
    const l = data.find(x => String(x.id) === r.dataset.l), box = $('#d' + l.id);
    if (!box.classList.contains('hidden')) return box.classList.add('hidden');
    const a = l.antes || {}, d = l.depois || {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter(k => !IGNORAR.includes(k));
    const fmt = (x) => x == null || x === '' ? '—' : esc(x);
    let html = '';
    if (l.acao === 'editou') html = keys.filter(k => JSON.stringify(a[k]) !== JSON.stringify(d[k])).map(k => `<div><span class="mute">${esc(k)}:</span> ${fmt(a[k])} → <b>${fmt(d[k])}</b></div>`).join('');
    else html = keys.map(k => `<div><span class="mute">${esc(k)}:</span> ${fmt((l.acao === 'excluiu' ? a : d)[k])}</div>`).join('');
    box.innerHTML = html || '<div class="mute">Sem mudança visível.</div>'; box.classList.remove('hidden');
  });
}

// ---------- ORÇAMENTOS ----------
const barraOrc = (cat, gasto, teto, max = gasto) => {
  const pct = teto ? gasto / teto * 100 : 0;
  const cor = !teto ? '' : pct > 100 ? 'background:var(--erro)' : pct >= 85 ? 'background:#d9a64a' : '';
  return `<div style="margin-bottom:13px"><div style="display:flex;justify-content:space-between;gap:8px" class="small"><span>${esc(cat)}</span>
    <span class="num ${teto && pct > 100 ? 'erro' : ''}">${brl(gasto)}${teto ? ` <span class="mute">de ${brl(teto)}</span>` : ' <span class="mute">sem teto</span>'}</span></div>
    <div class="bar"><i style="width:${teto ? Math.min(100, pct).toFixed(1) : (max ? gasto / max * 100 : 0).toFixed(1)}%;${teto ? cor : 'background:var(--oliva)'}"></i></div>
    ${teto ? `<div class="small ${pct > 100 ? 'erro' : 'mute'}" style="margin-top:3px">${pct > 100 ? 'Passou ' + brl(gasto - teto) : 'Resta ' + brl(teto - gasto)} · ${pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</div>` : ''}</div>`;
};
function blocoOrcamento(orc, gastosPorCat) {
  const tetos = Object.fromEntries(orc.map(o => [o.categoria, Number(o.valor)]));
  const cats = [...new Set([...orc.map(o => o.categoria), ...Object.keys(gastosPorCat)])]
    .sort((a, b) => ((gastosPorCat[b] || 0) / (tetos[b] || 1e9)) - ((gastosPorCat[a] || 0) / (tetos[a] || 1e9)) || (gastosPorCat[b] || 0) - (gastosPorCat[a] || 0));
  const max = Math.max(0, ...Object.values(gastosPorCat));
  return cats.length ? `<div style="padding:16px 18px">${cats.map(c => barraOrc(c, gastosPorCat[c] || 0, tetos[c], max)).join('')}</div>`
    : '<div class="empty">Sem gastos nem orçamento definidos. Toque em "Definir".</div>';
}
async function formOrcamentos() {
  const { data, error } = await sb.from('central_orcamentos').select('*');
  if (error) return erro(error);
  const tetos = Object.fromEntries(data.map(o => [o.categoria, o.valor]));
  openSheet(`${sheetHead('Orçamento mensal', 'Teto de gasto por categoria')}
    <p class="small mute" style="margin-top:-6px">Vale todo mês. Deixe em branco a categoria sem teto.</p>
    <form id="f">${CAT_SAIDA.map(c => `<div class="field" style="display:grid;grid-template-columns:1fr 150px;gap:12px;align-items:center;margin-bottom:8px">
      <label style="margin:0;text-transform:none;letter-spacing:0;font-size:14px;color:var(--ivory)">${esc(c)}</label>
      <input name="${esc(c)}" inputmode="decimal" placeholder="R$ —" value="${fmtIn(tetos[c] != null ? Number(tetos[c]).toFixed(2) : '')}"></div>`).join('')}
      <div class="actions"><button class="btn" type="submit">Salvar orçamento</button></div></form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const salvar = [], apagar = [];
      for (const c of CAT_SAIDA) { const v = toNum(d[c]); if (v && v > 0) { if (Number(tetos[c]) !== v) salvar.push({ categoria: c, valor: v }); } else if (tetos[c] != null) apagar.push(c); }
      if (salvar.length) { const r = await sb.from('central_orcamentos').upsert(salvar); if (r.error) return erro(r.error); }
      if (apagar.length) { const r = await sb.from('central_orcamentos').delete().in('categoria', apagar); if (r.error) return erro(r.error); }
      closeSheet(); toast('Orçamento salvo'); renderView();
    };
  });
}

// ---------- METAS ----------
function metaDoMes(metas, mes, tipo) {
  const m = metas.filter(x => x.tipo === tipo && x.mes <= mes).sort((a, b) => b.mes.localeCompare(a.mes))[0];
  return m ? Number(m.valor) : null;
}
const barraMeta = (titulo, atual, meta, fmt) => {
  if (!meta) return `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between" class="small"><span>${titulo}</span><span class="mute">sem meta</span></div><div class="serif" style="font-size:20px">${fmt(atual)}</div></div>`;
  const pct = atual / meta * 100;
  return `<div style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;gap:8px" class="small"><span>${titulo}</span><span class="num">${pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</span></div>
    <div style="display:flex;align-items:baseline;gap:6px"><span class="serif" style="font-size:22px">${fmt(atual)}</span><span class="small mute">de ${fmt(meta)}</span></div>
    <div class="bar" style="height:8px"><i style="width:${Math.min(100, pct).toFixed(1)}%;${pct >= 100 ? 'background:var(--ok)' : ''}"></i></div>
    <div class="small ${pct >= 100 ? 'ok' : 'mute'}" style="margin-top:3px">${pct >= 100 ? 'Meta batida' : 'Faltam ' + fmt(meta - atual)}</div></div>`;
};
async function formMetas() {
  const { data, error } = await sb.from('central_metas').select('*');
  if (error) return erro(error);
  const mes = mesAtual(), nome = new Date(mes + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
  const mv = metaDoMes(data, mes, 'vendas'), mp = metaDoMes(data, mes, 'pecas');
  openSheet(`${sheetHead('Metas do mês', nome)}
    <p class="small mute" style="margin-top:-6px">Valem deste mês em diante, até você trocar.</p>
    <form id="f"><div class="grid2">
      <div class="field"><label>Vendas (R$)</label><input name="vendas" inputmode="decimal" value="${fmtIn(mv != null ? mv.toFixed(2) : '')}" placeholder="Ex.: 3.000,00"></div>
      <div class="field"><label>Peças vendidas</label><input name="pecas" inputmode="numeric" value="${mp != null ? num(mp) : ''}" placeholder="Ex.: 25"></div>
    </div><div class="actions"><button class="btn" type="submit">Salvar metas</button></div></form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      for (const tipo of ['vendas', 'pecas']) {
        const v = toNum(d[tipo]); const atual = data.find(x => x.mes === mes && x.tipo === tipo);
        if (v && v > 0) { const r = await sb.from('central_metas').upsert({ mes, tipo, valor: v }); if (r.error) return erro(r.error); }
        else if (atual) { const r = await sb.from('central_metas').delete().eq('mes', mes).eq('tipo', tipo); if (r.error) return erro(r.error); }
      }
      closeSheet(); toast('Metas salvas'); renderView();
    };
  });
}

// ---------- IMPORTAR DO CATÁLOGO DO SITE ----------
async function importarCatalogo() {
  let cat;
  try { const r = await fetch('/site-api/catalog', { cache: 'no-store' }); if (!r.ok) throw new Error('HTTP ' + r.status); cat = await r.json(); }
  catch (e) { return erro('Não consegui ler o catálogo do site (' + e.message + ')'); }
  const { data: itens, error } = await sb.from('central_itens').select('sku').not('sku', 'is', null);
  if (error) return erro(error);
  const existentes = new Set(itens.map(i => i.sku));
  const colNome = Object.fromEntries((cat.collections || []).map(c => [c.id, c.name]));
  const prods = cat.products || [];
  const grupos = {}; prods.forEach(p => (grupos[colNome[p.collection] || 'Sem coleção'] ??= []).push(p));
  openSheet(`${sheetHead('Importar do catálogo do site', 'Cria os itens no estoque com quantidade 0')}
    <p class="small mute" style="margin-top:-6px">Escolha as peças, cores e tamanhos. O que já existe no estoque (mesmo SKU) fica marcado como <b>já no estoque</b> e é ignorado.</p>
    <form id="f">
      ${Object.entries(grupos).map(([g, ps]) => `<div class="eyebrow" style="margin:16px 0 8px">${esc(g)}</div>
        ${ps.map(p => {
          const novos = p.variants.filter(v => !existentes.has(v.sku)).length;
          return `<details class="cat-prod"><summary><label onclick="event.stopPropagation()"><input type="checkbox" data-prod="${esc(p.id)}" ${novos ? '' : 'disabled'}></label>
            <span class="t">${esc(p.name)}</span><span class="s">${brl(p.priceCents / 100)} · ${p.variants.length} variações${novos < p.variants.length ? ` · ${p.variants.length - novos} já no estoque` : ''}</span></summary>
            <div class="cat-vars">${p.variants.map(v => `<label class="${existentes.has(v.sku) ? 'ja' : ''}"><input type="checkbox" name="v" value="${esc(v.sku)}" data-p="${esc(p.id)}" ${existentes.has(v.sku) ? 'disabled' : ''}> ${esc(v.color)} · ${esc(v.size)}${existentes.has(v.sku) ? ' <span class="s">já no estoque</span>' : ''}</label>`).join('')}</div></details>`;
        }).join('')}`).join('')}
      <div class="grid2" style="margin-top:16px">
        <div class="field"><label>Custo unitário (opcional, R$)</label><input name="custo" inputmode="decimal" placeholder="aplica a todos"></div>
        <div class="field"><label>Estoque mínimo (opcional)</label><input name="minimo" inputmode="decimal" placeholder="0"></div>
      </div>
      <div class="actions"><button class="btn" type="submit" id="imp">Importar selecionados</button></div>
    </form>`, (el) => {
    const f = $('#f', el), btn = $('#imp', el);
    const conta = () => { const n = f.querySelectorAll('input[name=v]:checked').length; btn.textContent = n ? `Importar ${n} item(ns)` : 'Importar selecionados'; };
    el.querySelectorAll('[data-prod]').forEach(cb => cb.onchange = () => { el.querySelectorAll(`input[name=v][data-p="${CSS.escape(cb.dataset.prod)}"]:not(:disabled)`).forEach(v => v.checked = cb.checked); conta(); });
    f.onchange = conta;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const skus = [...f.querySelectorAll('input[name=v]:checked')].map(i => i.value);
      if (!skus.length) return toast('Marque pelo menos uma variação');
      const custo = toNum(f.custo.value), minimo = toNum(f.minimo.value) ?? 0;
      const linhas = [];
      prods.forEach(p => p.variants.forEach(v => { if (skus.includes(v.sku)) linhas.push({ nome: p.name, categoria: 'Peça pronta', colecao: colNome[p.collection] || null,
        cor: v.color, tamanho: v.size, sku: v.sku, unidade: 'un', quantidade: 0, estoque_minimo: minimo, custo_unitario: custo, preco_venda: p.priceCents / 100 }); }));
      btn.disabled = true;
      const { error } = await sb.from('central_itens').insert(linhas);
      btn.disabled = false;
      if (error) return erro(error);
      closeSheet(); toast(`${linhas.length} item(ns) importados. Lance as quantidades em "± Movimentar".`, 4500); renderView();
    };
  }, true);
}

// ---------- CONTAS A PAGAR / RECEBER ----------
const contasState = { filtro: 'Pendentes', tipo: 'Todas' };
async function viewContas(v) {
  const { data, error } = await sb.from('central_contas').select('*').order('vencimento');
  if (error) throw error;
  const h = hoje(), em7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const pend = data.filter(c => c.status === 'Pendente');
  const vencidas = pend.filter(c => c.vencimento < h);
  const semana = pend.filter(c => c.vencimento >= h && c.vencimento <= em7);
  const soma = (arr, t) => arr.filter(c => c.tipo === t).reduce((s, c) => s + Number(c.valor), 0);
  const { filtro, tipo } = contasState;
  let lista = data.filter(c => tipo === 'Todas' || (tipo === 'A pagar' ? c.tipo === 'pagar' : c.tipo === 'receber'));
  if (filtro === 'Pendentes') lista = lista.filter(c => c.status === 'Pendente');
  if (filtro === 'Vencidas') lista = lista.filter(c => c.status === 'Pendente' && c.vencimento < h);
  if (filtro === 'Pagas') lista = lista.filter(c => c.status === 'Pago').sort((a, b) => (b.pago_em || '').localeCompare(a.pago_em || ''));

  v.innerHTML = `
    ${pageHead('Assinaturas, compras, aluguéis e recebimentos', 'Contas', `<button class="btn ghost" id="nova-r">+ A receber</button><button class="btn primary" id="nova-p">+ A pagar</button>`)}
    <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
      <div class="card kpi"><div class="label">A pagar (pendente)</div><div class="val erro">${brl(soma(pend, 'pagar'))}</div><div class="sub">${pend.filter(c => c.tipo === 'pagar').length} conta(s)</div></div>
      <div class="card kpi"><div class="label">A receber (pendente)</div><div class="val ok">${brl(soma(pend, 'receber'))}</div><div class="sub">${pend.filter(c => c.tipo === 'receber').length} conta(s)</div></div>
      <div class="card kpi"><div class="label">Vencem em 7 dias</div><div class="val">${semana.length}</div><div class="sub">${brl(soma(semana, 'pagar'))} a pagar</div></div>
      <div class="card kpi"><div class="label">Vencidas</div><div class="val ${vencidas.length ? 'erro' : ''}">${vencidas.length}</div><div class="sub">${vencidas.length ? brl(soma(vencidas, 'pagar')) + ' a pagar' : 'nada atrasado'}</div></div>
    </div>
    <div class="toolbar">
      <div class="chips">${['Pendentes', 'Vencidas', 'Pagas', 'Todas'].map(c => `<button class="chip ${c === filtro ? 'on' : ''}" data-f="${c}">${c}</button>`).join('')}</div>
      <div class="chips">${['Todas', 'A pagar', 'A receber'].map(c => `<button class="chip ${c === tipo ? 'on' : ''}" data-t="${c}">${c}</button>`).join('')}</div>
      <span class="count">${lista.length} conta(s)</span>
    </div>
    <div class="box">${lista.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th>Vencimento</th><th>Descrição</th><th class="hide-m">Tipo</th><th class="hide-m">Repetição</th><th class="hide-m">Pessoa</th><th>Situação</th><th class="r">Valor</th><th class="hide-m"></th></tr></thead><tbody>
      ${lista.map(c => {
        const venc = c.status === 'Pendente' && c.vencimento < h;
        return `<tr data-conta="${c.id}"><td class="num ${venc ? 'erro' : ''}">${dataBR(c.vencimento)}</td>
          <td><div class="t">${esc(c.descricao)}${c.comprovante_url ? ` <a href="${esc(c.comprovante_url)}" target="_blank" rel="noopener" class="ouro" data-stop>📎</a>` : ''}</div><div class="s">${c.tipo === 'pagar' ? 'A pagar' : 'A receber'}${c.categoria ? ' · ' + esc(c.categoria) : ''}</div></td>
          <td class="hide-m"><span class="pill">${esc(c.natureza)}</span></td><td class="hide-m mute">${esc(c.recorrencia)}</td><td class="hide-m mute">${esc(c.pessoa || '—')}</td>
          <td>${c.status === 'Pago' ? `<span class="pill ok">Pago ${dataBR(c.pago_em).slice(0, 5)}</span>` : venc ? '<span class="pill erro">Vencida</span>' : '<span class="pill">Pendente</span>'}</td>
          <td class="r num ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${c.tipo === 'pagar' ? '−' : '+'}${brl(c.valor)}</td>
          <td class="r hide-m">${c.status === 'Pendente' ? `<button class="btn sm" data-quitar="${c.id}" data-stop>${c.tipo === 'pagar' ? 'Pagar' : 'Recebi'}</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma conta aqui.</div>'}</div>
    <p class="small mute">Ao marcar como paga, o valor entra no Caixa. Se a conta se repete, a próxima já é criada com o novo vencimento.</p>`;
  bindHead(v);
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { contasState.filtro = b.dataset.f; viewContas(v); });
  v.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { contasState.tipo = b.dataset.t; viewContas(v); });
  v.querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => quitarConta(data.find(c => c.id === b.dataset.quitar)));
  v.querySelectorAll('[data-conta]').forEach(r => r.onclick = (e) => { if (e.target.closest('[data-stop]')) return; formConta(data.find(c => c.id === r.dataset.conta)); });
  $('#nova-p').onclick = () => formConta({ tipo: 'pagar' });
  $('#nova-r').onclick = () => formConta({ tipo: 'receber' });
  fab(() => formConta({ tipo: 'pagar' }));
}

function formConta(c = {}) {
  const editando = !!c.id;
  let tipo = c.tipo || 'pagar';
  openSheet(`${sheetHead(editando ? c.descricao : tipo === 'pagar' ? 'Nova conta a pagar' : 'Nova conta a receber', editando ? (c.status === 'Pago' ? 'Conta paga em ' + dataBR(c.pago_em) : 'Conta pendente') : '')}
    <form id="f">
      <div class="field"><div class="seg"><button type="button" data-t="pagar" class="${tipo === 'pagar' ? 'on' : ''}">A pagar</button><button type="button" data-t="receber" class="${tipo === 'receber' ? 'on' : ''}">A receber</button></div></div>
      <div class="field"><label>Descrição</label><input name="descricao" required value="${esc(c.descricao)}" placeholder="Ex.: Canva, aluguel da prensa, anúncio Instagram"></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div class="field"><label>Tipo de pagamento</label><select name="natureza">${opts(NATUREZAS, c.natureza || 'Compra')}</select></div>
        <div class="field"><label>Valor (R$)</label><input name="valor" inputmode="decimal" required value="${fmtIn(c.valor != null ? Number(c.valor).toFixed(2) : '')}"></div>
        <div class="field"><label>Vencimento</label><input name="vencimento" type="date" required value="${c.vencimento || hoje()}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Repetição</label><select name="recorrencia">${opts(RECORRENCIAS, c.recorrencia || 'Única')}</select></div>
        <div class="field"><label>Categoria no caixa</label><select name="categoria" id="cat"></select></div>
      </div>
      <div class="field"><label>Pessoa / empresa</label><input name="pessoa" value="${esc(c.pessoa)}" list="pessoas2"></div>
      <datalist id="pessoas2"><option>Bruno</option><option>Henrico</option><option>Pedro</option><option>Gubo</option><option>Meta (anúncios)</option></datalist>
      <div class="field"><label>Comprovante / boleto (link do Google Drive)</label><input name="comprovante_url" type="url" value="${esc(c.comprovante_url)}" placeholder="https://drive.google.com/…">
        ${c.comprovante_url ? `<a class="small ouro" href="${esc(c.comprovante_url)}" target="_blank" rel="noopener">Abrir ↗</a>` : ''}</div>
      <div class="field"><label>Observações</label><textarea name="obs">${esc(c.obs)}</textarea></div>
      <div class="actions">${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
      ${editando && c.status === 'Pendente' ? `<button type="button" class="btn ghost block" id="quitar" style="margin-top:10px">${c.tipo === 'pagar' ? 'Marcar como paga' : 'Marcar como recebida'} e lançar no caixa</button>` : ''}
    </form>`, (el) => {
    const setCats = () => { const arr = tipo === 'pagar' ? CAT_SAIDA : CAT_ENTRADA; $('#cat', el).innerHTML = opts(arr, arr.includes(c.categoria) ? c.categoria : (tipo === 'pagar' && c.natureza === 'Assinatura' ? 'Ferramentas / assinaturas' : arr[0])); };
    setCats();
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; el.querySelectorAll('[data-t]').forEach(z => z.classList.toggle('on', z === b)); setCats(); });
    $('#f', el).natureza.onchange = (e) => { if (tipo === 'pagar' && e.target.value === 'Assinatura') { $('#cat', el).value = 'Ferramentas / assinaturas'; if ($('#f', el).recorrencia.value === 'Única') $('#f', el).recorrencia.value = 'Mensal'; } };
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target), valor = toNum(d.valor);
      if (!valor || valor <= 0) return toast('Valor inválido');
      const reg = { tipo, descricao: d.descricao.trim(), natureza: d.natureza, valor, vencimento: d.vencimento, recorrencia: d.recorrencia,
        categoria: d.categoria, pessoa: d.pessoa.trim() || null, comprovante_url: d.comprovante_url.trim() || null, obs: d.obs.trim() || null };
      const r = editando ? await sb.from('central_contas').update(reg).eq('id', c.id) : await sb.from('central_contas').insert(reg);
      if (r.error) return erro(r.error);
      closeSheet(); toast('Conta salva'); renderView();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir a conta "${c.descricao}"?${c.caixa_id ? ' O lançamento no caixa continua; exclua lá se quiser.' : ''} Isso não tem volta.`)) return;
      const { error } = await sb.from('central_contas').delete().eq('id', c.id);
      if (error) return erro(error);
      closeSheet(); toast('Conta excluída'); renderView();
    };
    const q = $('#quitar', el); if (q) q.onclick = () => quitarConta(c);
  }, false, c.id ? 'conta:' + c.id : null);
}

function quitarConta(c) {
  openSheet(`${sheetHead(c.tipo === 'pagar' ? 'Pagar conta' : 'Receber conta', c.descricao)}
    <div class="card kpi" style="margin-bottom:14px"><div class="label">${esc(c.natureza)} · vence ${dataBR(c.vencimento)}</div><div class="val ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${brl(c.valor)}</div>
      ${c.recorrencia !== 'Única' ? `<div class="sub">${esc(c.recorrencia)}: a próxima será criada automaticamente.</div>` : ''}</div>
    <form id="f">
      <div class="grid2">
        <div class="field"><label>${c.tipo === 'pagar' ? 'Pago em' : 'Recebido em'}</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Forma</label><select name="forma"><option value="">—</option>${opts(FORMAS, '')}</select></div>
      </div>
      <div class="field"><label>Comprovante (link do Google Drive)</label><input name="comp" type="url" value="${esc(c.comprovante_url)}" placeholder="https://drive.google.com/…"></div>
      <div class="actions"><button class="btn" type="submit">Confirmar e lançar no caixa</button></div>
    </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const btn = e.target.querySelector('button'); btn.disabled = true;
      const { error } = await sb.rpc('central_quitar_conta', { p_id: c.id, p_data: d.data, p_forma: d.forma || null, p_comprovante: d.comp.trim() || null });
      btn.disabled = false;
      if (error) return erro(error);
      closeSheet(); toast(c.recorrencia !== 'Única' ? 'Lançado no caixa. Próxima conta criada.' : 'Lançado no caixa'); renderView();
    };
  });
}

// ---------- CALCULADORA ----------
const CALC_PADRAO = { custo: '', gubo: '', mp: '', margem: '30', preco: '' };
function lerCalc() { try { return { ...CALC_PADRAO, ...JSON.parse(localStorage.getItem('swc-calc') || '{}') }; } catch { return { ...CALC_PADRAO }; } }
function salvarCalc(c) { try { localStorage.setItem('swc-calc', JSON.stringify(c)); } catch {} }

async function viewCalculadora(v) {
  const c = lerCalc();
  v.innerHTML = `
    ${pageHead('Preço, taxas e margem', 'Calculadora')}
    <div class="cols">
      <div class="box"><div class="box-head"><h2>Valores</h2><button class="btn ghost sm" id="limpar">Limpar</button></div>
        <form id="fc" style="padding:18px" autocomplete="off">
          <div class="grid2">
            <div class="field"><label>Produto da Gubo (R$)</label><input name="custo" inputmode="decimal" value="${esc(c.custo)}" placeholder="0,00"></div>
            <div class="field"><label>Taxa da Gubo (%)</label><input name="gubo" inputmode="decimal" value="${esc(c.gubo)}" placeholder="0"></div>
            <div class="field"><label>Taxa do Mercado Pago (%)</label><input name="mp" inputmode="decimal" value="${esc(c.mp)}" placeholder="0"></div>
            <div class="field"><label>Margem de lucro (%)</label><input name="margem" inputmode="decimal" value="${esc(c.margem)}" placeholder="30"></div>
          </div>
          <div class="field" style="margin-top:6px"><label>Ou teste um preço de venda (R$)</label><input name="preco" inputmode="decimal" value="${esc(c.preco)}" placeholder="Ex.: 149,90 — mostra a margem real"></div>
          <p class="small mute" style="margin:0">As taxas e a margem são calculadas sobre o preço de venda.</p>
        </form>
      </div>
      <div>
        <div class="card gold kpi" style="margin-bottom:14px"><div class="label" id="r-titulo">Preço de venda sugerido</div><div class="val" id="r-preco" style="font-size:38px">—</div><div class="sub" id="r-sub"></div></div>
        <div class="box"><div class="box-head"><h2>Para onde vai cada venda</h2></div><div id="r-quebra" style="padding:16px 18px"></div></div>
      </div>
    </div>`;
  bindHead(v);
  const f = $('#fc');
  const calc = () => {
    const d = formData(f); salvarCalc(d);
    const custo = toNum(d.custo) || 0, g = (toNum(d.gubo) || 0) / 100, mp = (toNum(d.mp) || 0) / 100, m = (toNum(d.margem) || 0) / 100, precoTeste = toNum(d.preco);
    let preco, margemReal, titulo, sub = '';
    if (precoTeste) {
      preco = precoTeste; titulo = 'Com o preço testado';
      const lucro = preco - custo - preco * g - preco * mp; margemReal = preco ? lucro / preco : 0;
      sub = `Margem real: <b class="${margemReal < 0 ? 'erro' : 'ok'}">${(margemReal * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</b>`;
    } else {
      const div = 1 - g - mp - m; titulo = 'Preço de venda sugerido';
      if (div <= 0) { $('#r-titulo').textContent = titulo; $('#r-preco').textContent = '—'; $('#r-sub').innerHTML = '<span class="erro">Taxas + margem passam de 100%.</span>'; $('#r-quebra').innerHTML = ''; return; }
      preco = custo / div; margemReal = m;
      const arred = Math.ceil(preco) - 0.1;
      sub = preco ? `Arredondado pra vitrine: <b>${brl(arred < preco ? arred + 1 : arred)}</b>` : '';
    }
    const linhas = [['Produto da Gubo', custo], ['Taxa da Gubo', preco * g], ['Taxa do Mercado Pago', preco * mp], ['Lucro', preco - custo - preco * g - preco * mp]];
    $('#r-titulo').textContent = titulo;
    $('#r-preco').textContent = custo || precoTeste ? brl(preco) : '—';
    $('#r-sub').innerHTML = sub;
    $('#r-quebra').innerHTML = preco ? linhas.map(([n, val]) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between"><span>${n}</span><span class="num ${n === 'Lucro' ? (val < 0 ? 'erro' : 'ok') : ''}">${brl(val)} <span class="small mute">${(val / preco * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span></span></div><div class="bar"><i style="width:${Math.max(0, Math.min(100, val / preco * 100)).toFixed(1)}%;${n === 'Lucro' ? 'background:var(--ok)' : ''}"></i></div></div>`).join('') : '<div class="mute">Preencha o produto da Gubo pra começar.</div>';
  };
  f.oninput = calc; calc();
  $('#limpar').onclick = () => { salvarCalc(CALC_PADRAO); viewCalculadora(v); };
}

// ---------- GRÁFICOS (SVG) ----------
const CORES = { ent: '#6fa35a', sai: '#c4655a', ouro: '#B09732', pizza: ['#B09732', '#77753C', '#6fa35a', '#c9b86a', '#8fa88a', '#c4655a', '#5b7d6a', '#d8c98a', '#a7865a', '#4f6b55'] };
const mesesAte = (mes, n) => { const [y, m] = mes.split('-').map(Number); return Array.from({ length: n }, (_, i) => { const d = new Date(y, m - 1 - (n - 1 - i), 15); return d.toLocaleDateString('en-CA').slice(0, 7); }); };
const rotMes = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');
const kfmt = (v) => v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : String(Math.round(v));
function escala(max) { if (max <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

function svgBarras(meses, e, sx) {
  const W = 560, H = 210, L = 40, B = 26, T = 10, top = escala(Math.max(...e, ...sx, 1)), ch = H - B - T, gw = (W - L - 10) / meses.length, bw = Math.min(24, gw / 3);
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = top * k / 4, y = H - B - ch * k / 4; g += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${y + 3}" text-anchor="end" class="ax">${kfmt(v)}</text>`; }
  meses.forEach((m, i) => {
    const cx = L + gw * i + gw / 2, he = ch * e[i] / top, hs = ch * sx[i] / top;
    g += `<rect x="${cx - bw - 2}" y="${H - B - he}" width="${bw}" height="${he}" rx="2" fill="${CORES.ent}"><title>Entradas ${rotMes(m)}: ${brl(e[i])}</title></rect>`;
    g += `<rect x="${cx + 2}" y="${H - B - hs}" width="${bw}" height="${hs}" rx="2" fill="${CORES.sai}"><title>Saídas ${rotMes(m)}: ${brl(sx[i])}</title></rect>`;
    g += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${rotMes(m)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas por mês">${g}</svg>
    <div class="leg"><span><i style="background:${CORES.ent}"></i>Entradas</span><span><i style="background:${CORES.sai}"></i>Saídas</span></div>`;
}
function svgLinha(meses, v, meta) {
  const W = 560, H = 210, L = 40, B = 26, T = 16, top = escala(Math.max(...v, meta || 0, 1)), ch = H - B - T, gw = (W - L - 30) / Math.max(1, meses.length - 1);
  const pts = v.map((x, i) => [L + 10 + gw * i, H - B - ch * x / top]);
  let g = '';
  for (let k = 0; k <= 4; k++) { const y = H - B - ch * k / 4; g += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${y + 3}" text-anchor="end" class="ax">${kfmt(top * k / 4)}</text>`; }
  if (meta) { const y = H - B - ch * meta / top; g += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" stroke="${CORES.ent}" stroke-dasharray="4 4"/><text x="${W - 8}" y="${y - 4}" text-anchor="end" class="ax" style="fill:${CORES.ent}">meta ${kfmt(meta)}</text>`; }
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  g += `<path d="${d} L${pts.at(-1)[0].toFixed(1)},${H - B} L${pts[0][0].toFixed(1)},${H - B} Z" fill="${CORES.ouro}" opacity=".16"/><path d="${d}" fill="none" stroke="${CORES.ouro}" stroke-width="2.5" stroke-linejoin="round"/>`;
  pts.forEach((p, i) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${CORES.ouro}"><title>${rotMes(meses[i])}: ${brl(v[i])}</title></circle><text x="${p[0]}" y="${H - 8}" text-anchor="middle" class="ax">${rotMes(meses[i])}</text>`; });
  const ul = pts.at(-1); g += `<text x="${ul[0] - 6}" y="${ul[1] - 9}" text-anchor="end" class="ax forte">${brl(v.at(-1))}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vendas por mês">${g}</svg>`;
}
function svgRosca(pares) {
  const tot = pares.reduce((s, [, v]) => s + v, 0);
  if (!tot) return '<div class="empty">Sem saídas no mês.</div>';
  let a0 = -Math.PI / 2, g = '';
  pares.forEach(([c, v], i) => {
    const a1 = a0 + 2 * Math.PI * v / tot, big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a) => `${(80 + 58 * Math.cos(a)).toFixed(2)},${(80 + 58 * Math.sin(a)).toFixed(2)}`;
    g += pares.length === 1 ? `<circle cx="80" cy="80" r="58" fill="none" stroke="${CORES.pizza[0]}" stroke-width="26"/>`
      : `<path d="M${p(a0)} A58,58 0 ${big},1 ${p(a1 - 0.002)}" fill="none" stroke="${CORES.pizza[i % 10]}" stroke-width="26"><title>${esc(c)}: ${brl(v)}</title></path>`;
    a0 = a1;
  });
  g += `<text x="80" y="76" text-anchor="middle" class="ax">saídas</text><text x="80" y="94" text-anchor="middle" class="ax forte" style="font-size:13px">${brl(tot)}</text>`;
  return `<div class="rosca"><svg class="chart" viewBox="0 0 160 160" width="160" height="160">${g}</svg><div class="rosca-leg">${pares.map(([c, v], i) =>
    `<div><i style="background:${CORES.pizza[i % 10]}"></i><span>${esc(c)}</span><b class="num">${(v / tot * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</b></div>`).join('')}</div></div>`;
}
function serieMensal(meses, cxAll, peds) {
  const e = meses.map(m => cxAll.filter(l => l.tipo === 'entrada' && l.data.startsWith(m)).reduce((s, l) => s + Number(l.valor), 0));
  const sx = meses.map(m => cxAll.filter(l => l.tipo === 'saida' && l.data.startsWith(m)).reduce((s, l) => s + Number(l.valor), 0));
  const v = meses.map(m => peds.filter(p => p.status !== 'Cancelado' && p.data.startsWith(m)).reduce((s, p) => s + totalPedido(p), 0));
  return { e, sx, v };
}

// ---------- RELATÓRIOS (PDF) ----------
const relState = { mes: null };
async function viewRelatorios(v) {
  const [cxAll, peds, itens, contas, orcR, metasR] = await Promise.all([
    sb.from('central_caixa').select('*').order('data'),
    sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit,descricao)').order('numero'),
    sb.from('central_itens').select('*').order('categoria').order('nome'),
    sb.from('central_contas').select('*').order('vencimento'),
    sb.from('central_orcamentos').select('*'),
    sb.from('central_metas').select('*'),
  ]);
  for (const r of [cxAll, peds, itens, contas, orcR, metasR]) if (r.error) throw r.error;
  const meses = [...new Set([mesAtual(), ...cxAll.data.map(l => l.data.slice(0, 7)), ...peds.data.map(p => p.data.slice(0, 7))])].sort().reverse();
  const mes = relState.mes && meses.includes(relState.mes) ? relState.mes : meses[0];
  const nomeMes = (t => t.charAt(0).toUpperCase() + t.slice(1))(new Date(mes + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
  const fimMes = new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).toLocaleDateString('en-CA');
  const cx = cxAll.data.filter(l => l.data.startsWith(mes));
  const ent = cx.filter(l => l.tipo === 'entrada'), sai = cx.filter(l => l.tipo === 'saida');
  const tE = ent.reduce((s, l) => s + Number(l.valor), 0), tS = sai.reduce((s, l) => s + Number(l.valor), 0);
  const saldoFim = cxAll.data.filter(l => l.data <= fimMes).reduce((s, l) => s + (l.tipo === 'entrada' ? 1 : -1) * Number(l.valor), 0);
  const agrupa = (arr) => Object.entries(arr.reduce((o, l) => (o[l.categoria] = (o[l.categoria] || 0) + Number(l.valor), o), {})).sort((a, b) => b[1] - a[1]);
  const pm = peds.data.filter(p => p.data.startsWith(mes));
  const pmValidos = pm.filter(p => p.status !== 'Cancelado');
  const pecas = pmValidos.reduce((s, p) => s + (p.central_pedido_itens || []).reduce((a, x) => a + Number(x.quantidade), 0), 0);
  const ult6 = mesesAte(mes, 6), serie = serieMensal(ult6, cxAll.data, peds.data);
  const vendasM = serie.v.at(-1), vendasAnt = serie.v.at(-2);
  const metaV = metaDoMes(metasR.data, mes, 'vendas');
  const gastosM = {}; cxAll.data.filter(l => l.tipo === 'saida' && l.data.startsWith(mes)).forEach(l => gastosM[l.categoria] = (gastosM[l.categoria] || 0) + Number(l.valor));
  const estour = orcR.data.filter(o => (gastosM[o.categoria] || 0) > Number(o.valor)).map(o => `${o.categoria} passou do teto em ${brl(gastosM[o.categoria] - Number(o.valor))}`);
  const frases = [];
  if (cxAll.data.some(l => l.data.startsWith(mes))) frases.push(`${nomeMes.split(' ')[0]} fechou com resultado de ${brl(cxAll.data.filter(l => l.data.startsWith(mes)).reduce((s, l) => s + (l.tipo === 'entrada' ? 1 : -1) * Number(l.valor), 0))}`);
  if (vendasAnt > 0) { const d = (vendasM / vendasAnt - 1) * 100; frases.push(`vendas ${Math.abs(d).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% ${d >= 0 ? 'acima' : 'abaixo'} do mês anterior`); }
  else if (vendasM > 0) frases.push(`vendas de ${brl(vendasM)}`);
  if (metaV) frases.push(vendasM >= metaV ? 'meta de vendas batida' : `faltaram ${brl(metaV - vendasM)} pra meta de vendas`);
  const resumo = [frases.join(', '), ...estour].filter(Boolean).map(f => f.charAt(0).toUpperCase() + f.slice(1)).join('. ') + (frases.length || estour.length ? '.' : '');
  const porCanal = Object.entries(pmValidos.reduce((o, p) => (o[p.canal] = (o[p.canal] || 0) + totalPedido(p), o), {})).sort((a, b) => b[1] - a[1]);
  const contasMes = contas.data.filter(c => c.vencimento.startsWith(mes));
  const valorEstoque = itens.data.reduce((s, i) => s + Math.max(0, Number(i.quantidade)) * (Number(i.custo_unitario) || 0), 0);
  const tabelaCat = (arr, cls) => arr.length ? `<table class="tbl"><tbody>${arr.map(([c, val]) => `<tr style="cursor:default"><td>${esc(c)}</td><td class="r num ${cls}">${brl(val)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum lançamento.</div>';

  v.innerHTML = `
    <div class="no-print">${pageHead('Fechamento do mês', 'Relatórios', `<button class="btn primary" id="pdf">Baixar PDF</button>`)}
      <div class="toolbar"><div class="chips">${meses.map(m => `<button class="chip ${m === mes ? 'on' : ''}" data-m="${m}">${new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '')}</button>`).join('')}</div>
      <span class="count">O PDF sai pela janela de impressão: escolha "Salvar como PDF".</span></div></div>
    <article class="relatorio">
      <header class="rel-head">
        <img src="/assets/swamp-chill-lettering.webp" alt="Swamp Chill" class="rel-let">
        <div><div class="eyebrow">Fechamento mensal · SWC Central</div><h1>${nomeMes}</h1>
        <div class="small mute">Gerado em ${dataHoraBR(new Date())} por ${esc(state.membro.nome)}</div></div>
      </header>
      <section class="kpis" style="grid-template-columns:repeat(4,1fr)">
        <div class="card kpi"><div class="label">Entradas</div><div class="val ok">${brl(tE)}</div><div class="sub">${ent.length} lançamento(s)</div></div>
        <div class="card kpi"><div class="label">Saídas</div><div class="val erro">${brl(tS)}</div><div class="sub">${sai.length} lançamento(s)</div></div>
        <div class="card kpi"><div class="label">Resultado do mês</div><div class="val ${tE - tS < 0 ? 'erro' : ''}">${brl(tE - tS)}</div></div>
        <div class="card kpi"><div class="label">Saldo no fim do mês</div><div class="val">${brl(saldoFim)}</div></div>
      </section>
      ${resumo ? `<p class="resumo"><b>Resumo:</b> ${resumo}</p>` : ''}
      <div class="cols2">
        <section class="box"><div class="box-head"><h2>Entradas × saídas · 6 meses</h2></div><div style="padding:14px 16px 10px">${svgBarras(ult6, serie.e, serie.sx)}</div></section>
        <section class="box"><div class="box-head"><h2>Vendas mês a mês</h2></div><div style="padding:14px 16px 10px">${svgLinha(ult6, serie.v, metaV)}</div></section>
      </div>
      <div class="cols2">
        <section class="box"><div class="box-head"><h2>Metas</h2></div><div style="padding:16px 18px 4px">
          ${barraMeta('Vendas', vendasM, metaV, brl)}${barraMeta('Peças vendidas', pecas, metaDoMes(metasR.data, mes, 'pecas'), num)}</div></section>
        <section class="box"><div class="box-head"><h2>Orçamento</h2></div>${blocoOrcamento(orcR.data, Object.fromEntries(agrupa(sai)))}</section>
      </div>
      <div class="cols2">
        <section class="box"><div class="box-head"><h2>Para onde foram as saídas</h2></div>${svgRosca(agrupa(sai))}</section>
        <section class="box"><div class="box-head"><h2>Entradas por categoria</h2></div>${tabelaCat(agrupa(ent), 'ok')}</section>
      </div>
      <section class="box"><div class="box-head"><h2>Vendas</h2><span class="small mute">${pmValidos.length} pedido(s) · ${num(pecas)} peça(s) · ${brl(pmValidos.reduce((s, p) => s + totalPedido(p), 0))}${porCanal.length ? ' · ' + porCanal.map(([c, val]) => `${esc(c)} ${brl(val)}`).join(' · ') : ''}</span></div>
        ${pm.length ? `<table class="tbl"><thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Canal</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>
        ${pm.map(p => `<tr style="cursor:default"><td class="num">#${p.numero}</td><td class="num">${dataBR(p.data)}</td><td>${esc(p.cliente_nome || '—')}</td><td>${esc(p.canal)}</td><td>${esc(p.status)}</td><td class="r num">${brl(totalPedido(p))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum pedido no mês.</div>'}</section>
      <section class="box"><div class="box-head"><h2>Lançamentos do caixa</h2></div>
        ${cx.length ? `<table class="tbl"><thead><tr><th>Data</th><th>Descrição</th><th>Categoria</th><th>Pessoa</th><th class="r">Valor</th></tr></thead><tbody>
        ${cx.map(l => `<tr style="cursor:default"><td class="num">${dataBR(l.data)}</td><td>${esc(l.descricao || '—')}</td><td>${esc(l.categoria)}</td><td>${esc(l.pessoa || '—')}</td><td class="r num ${l.tipo === 'entrada' ? 'ok' : 'erro'}">${l.tipo === 'entrada' ? '+' : '−'}${brl(l.valor)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum lançamento no mês.</div>'}</section>
      <div class="cols2">
        <section class="box"><div class="box-head"><h2>Contas do mês</h2></div>
          ${contasMes.length ? `<table class="tbl"><tbody>${contasMes.map(c => `<tr style="cursor:default"><td class="num">${dataBR(c.vencimento)}</td><td>${esc(c.descricao)} <span class="s">${esc(c.natureza)}</span></td><td>${c.status === 'Pago' ? 'Pago' : c.vencimento < hoje() ? 'Vencida' : 'Pendente'}</td><td class="r num ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${c.tipo === 'pagar' ? '−' : '+'}${brl(c.valor)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhuma conta com vencimento no mês.</div>'}</section>
        <section class="box"><div class="box-head"><h2>Estoque (posição atual)</h2></div>
          <div style="padding:14px 18px"><div class="small mute">Valor a custo</div><div class="serif" style="font-size:24px">${brl(valorEstoque)}</div>
          <div class="small mute" style="margin-top:8px">${itens.data.length} item(ns) cadastrados · ${num(itens.data.filter(i => i.categoria === 'Peça pronta').reduce((s, i) => s + Math.max(0, Number(i.quantidade)), 0))} peça(s) prontas · ${itens.data.filter(ehBaixo).length} abaixo do mínimo</div></div></section>
      </div>
      <footer class="rel-foot small mute">Swamp Chill · Qualidade raiz. Exclusividade real.</footer>
    </article>`;
  bindHead(v);
  v.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { relState.mes = b.dataset.m; viewRelatorios(v); });
  $('#pdf').onclick = () => {
    const t = document.title; document.title = `SWC - Fechamento ${mes}`;
    document.body.classList.add('imprimindo'); window.print();
    setTimeout(() => { document.title = t; document.body.classList.remove('imprimindo'); }, 500);
  };
}

// ---------- formulários ----------
function formItem(item = null, copiar = false) {
  const i = item || {};
  const editando = item && !copiar;
  openSheet(`${sheetHead(editando ? 'Editar item' : copiar ? 'Novo item (cópia)' : 'Novo item')}
    <form id="f">
      <div class="field"><label>Nome</label><input name="nome" required value="${esc(i.nome)}" placeholder="Ex.: Oversized Espécime 01"></div>
      <div class="field"><label>Categoria</label><select name="categoria">${opts(CATEGORIAS_ITEM, i.categoria || 'Peça pronta')}</select></div>
      <div class="grid2">
        <div class="field"><label>Cor</label><input name="cor" value="${esc(i.cor)}" placeholder="Preto"></div>
        <div class="field"><label>Tamanho</label><input name="tamanho" value="${esc(copiar ? '' : i.tamanho)}" placeholder="P, M, G…" list="tams"></div>
      </div>
      <datalist id="tams"><option>P</option><option>M</option><option>G</option><option>GG</option><option>Único</option></datalist>
      <div class="grid2">
        <div class="field"><label>Coleção</label><input name="colecao" value="${esc(i.colecao)}" placeholder="Espécimes"></div>
        <div class="field"><label>SKU / código</label><input name="sku" value="${esc(copiar ? '' : i.sku)}"></div>
      </div>
      <div class="grid2" style="grid-template-columns:repeat(${editando ? 2 : 3},1fr)">
        ${editando ? '' : `<div class="field"><label>Qtd. inicial</label><input name="qtd_inicial" inputmode="decimal" placeholder="0"></div>`}
        <div class="field"><label>Unidade</label><input name="unidade" value="${esc(i.unidade || 'un')}"></div>
        <div class="field"><label>Estoque mínimo</label><input name="estoque_minimo" inputmode="decimal" value="${fmtIn(i.estoque_minimo ?? '')}" placeholder="0"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Custo unitário (R$)</label><input name="custo_unitario" inputmode="decimal" value="${fmtIn(i.custo_unitario)}"></div>
        <div class="field"><label>Preço de venda (R$)</label><input name="preco_venda" inputmode="decimal" value="${fmtIn(i.preco_venda)}"></div>
      </div>
      <div class="field"><label>Observações</label><textarea name="obs">${esc(i.obs)}</textarea></div>
      <div class="actions">${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
    </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target);
      const reg = { nome: d.nome.trim(), categoria: d.categoria, cor: d.cor.trim() || null, tamanho: d.tamanho.trim() || null, colecao: d.colecao.trim() || null,
        sku: d.sku.trim() || null, unidade: d.unidade.trim() || 'un', estoque_minimo: toNum(d.estoque_minimo) ?? 0,
        custo_unitario: toNum(d.custo_unitario), preco_venda: toNum(d.preco_venda), obs: d.obs.trim() || null };
      try {
        if (editando) {
          const { error } = await sb.from('central_itens').update(reg).eq('id', item.id); if (error) throw error;
        } else {
          const { data: novo, error } = await sb.from('central_itens').insert(reg).select().single(); if (error) throw error;
          const q = toNum(d.qtd_inicial);
          if (q && q > 0) { const r = await sb.from('central_mov_estoque').insert({ item_id: novo.id, tipo: 'entrada', quantidade: q, motivo: 'Estoque inicial' }); if (r.error) throw r.error; }
        }
        closeSheet(); toast('Item salvo'); renderView();
      } catch (err) { erro(err); }
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir "${nomeItem(item)}" e todo o histórico de movimentações dele? Isso não tem volta.`)) return;
      const { error } = await sb.from('central_itens').delete().eq('id', item.id);
      if (error) return erro(error);
      closeSheet(); toast('Item excluído'); renderView();
    };
  });
}

async function formMovimento(item, tipo) {
  let itens = [];
  if (!item) { const r = await sb.from('central_itens').select('id,nome,cor,tamanho,quantidade,unidade').order('nome'); if (r.error) return erro(r.error); itens = r.data; if (!itens.length) return toast('Cadastre um item primeiro'); }
  openSheet(`${sheetHead(tipo === 'entrada' ? 'Entrada de estoque' : 'Saída de estoque')}
    <form id="f">
      <div class="field"><label>Tipo</label><div class="seg"><button type="button" data-t="entrada" class="${tipo === 'entrada' ? 'on' : ''}">Entrada</button><button type="button" data-t="saida" class="${tipo === 'saida' ? 'on' : ''}">Saída</button></div></div>
      ${item ? `<div class="field"><label>Item</label><input disabled value="${esc(nomeItem(item))} (${num(item.quantidade)} ${esc(item.unidade)})"></div>`
        : `<div class="field"><label>Item</label><select name="item_id" required>${itens.map(i => `<option value="${i.id}">${esc(nomeItem(i))} (${num(i.quantidade)})</option>`).join('')}</select></div>`}
      <div class="grid2">
        <div class="field"><label>Quantidade</label><input name="quantidade" inputmode="decimal" required></div>
        <div class="field"><label>Data</label><input name="data" type="date" value="${hoje()}" required></div>
      </div>
      <div class="field"><label>Motivo</label><input name="motivo" list="motivos" placeholder="${tipo === 'entrada' ? 'Lote Gubo, compra…' : 'Brinde, defeito, uso…'}"></div>
      <datalist id="motivos"><option>Lote Gubo</option><option>Compra de material</option><option>Devolução</option><option>Ajuste de contagem</option><option>Brinde / divulgação</option><option>Defeito / perda</option><option>Uso na produção</option></datalist>
      <div class="actions"><button class="btn" type="submit">Salvar</button></div>
    </form>`, (el) => {
    let t = tipo;
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { t = b.dataset.t; el.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); });
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target); const q = toNum(d.quantidade);
      if (!q || q <= 0) return toast('Quantidade inválida');
      const { error } = await sb.from('central_mov_estoque').insert({ item_id: item ? item.id : d.item_id, tipo: t, quantidade: q, data: d.data, motivo: d.motivo.trim() || null });
      if (error) return erro(error);
      closeSheet(); toast('Estoque atualizado'); renderView();
    };
  });
}

const totalPedido = (p) => (p.central_pedido_itens || []).reduce((s, x) => s + Number(x.quantidade) * Number(x.preco_unit), 0) + Number(p.frete || 0) - Number(p.desconto || 0);
const pillStatus = (s) => `<span class="pill ${s === 'Entregue' ? 'ok' : s === 'Cancelado' ? 'erro' : s === 'Aberto' ? '' : 'ouro'}">${esc(s)}</span>`;

async function formPedido(id = null) {
  const [ri, rp] = await Promise.all([
    sb.from('central_itens').select('id,nome,cor,tamanho,quantidade,preco_venda,categoria').order('nome').order('cor').order('tamanho'),
    id ? sb.from('central_pedidos').select('*, central_pedido_itens(*)').eq('id', id).single() : Promise.resolve({ data: null }),
  ]);
  if (ri.error) return erro(ri.error); if (rp.error) return erro(rp.error);
  const itens = ri.data, p = rp.data || { canal: 'Instagram', status: 'Aberto', data: hoje(), frete: 0, desconto: 0, central_pedido_itens: [] };
  let linhas = (p.central_pedido_itens || []).map(x => ({ item_id: x.item_id || '', descricao: x.descricao, quantidade: x.quantidade, preco_unit: x.preco_unit }));
  if (!linhas.length) linhas.push({ item_id: '', descricao: '', quantidade: 1, preco_unit: '' });
  const vendaveis = itens.filter(i => i.categoria === 'Peça pronta').concat(itens.filter(i => i.categoria !== 'Peça pronta'));
  const optItens = (sel) => `<option value="">Item avulso (sem estoque)</option>` + vendaveis.map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(nomeItem(i))} (${num(i.quantidade)})</option>`).join('');

  const linhaHTML = (l, k) => `<div class="oi" data-k="${k}">
      <div><select data-c="item_id">${optItens(l.item_id)}</select>
      <input data-c="descricao" placeholder="Descrição" value="${esc(l.descricao)}" style="margin-top:4px;${l.item_id ? 'display:none' : ''}"></div>
      <input data-c="quantidade" inputmode="decimal" value="${fmtIn(l.quantidade)}" placeholder="Qtd">
      <input data-c="preco_unit" inputmode="decimal" value="${fmtIn(l.preco_unit)}" placeholder="R$ un.">
      <button type="button" data-rm="${k}" aria-label="Remover">×</button></div>`;

  openSheet(`${sheetHead(id ? `Pedido #${p.numero}` : 'Novo pedido')}
    <form id="f">
      <div class="grid2">
        <div class="field"><label>Data</label><input name="data" type="date" value="${p.data}" required></div>
        <div class="field"><label>Canal</label><select name="canal">${opts(CANAIS, p.canal)}</select></div>
      </div>
      ${p.origem === 'site' ? `<p class="small" style="margin-top:-4px"><span class="pill ouro">Pedido do site</span> <span class="mute">${esc(p.site_ref || '')} · valores vieram do checkout; ajuste se precisar.</span></p>` : ''}
      <div class="grid2">
        <div class="field"><label>Status</label><select name="status">${opts(STATUS, p.status)}</select></div>
        <div class="field"><label>Atendimento</label><select name="atendimento">${opts(ATENDIMENTOS, p.atendimento || 'A definir')}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Cliente (opcional)</label><input name="cliente_nome" value="${esc(p.cliente_nome)}"></div>
        <div class="field"><label>Contato (opcional)</label><input name="cliente_contato" value="${esc(p.cliente_contato)}" placeholder="@ ou telefone"></div>
      </div>
      <div class="field"><label>Peças</label>
        <div class="oi small mute" style="margin-bottom:2px"><span>Item</span><span>Qtd</span><span>R$ un.</span><span></span></div>
        <div id="linhas">${linhas.map(linhaHTML).join('')}</div>
        <button type="button" class="btn ghost sm" id="add">+ Peça</button>
      </div>
      <div class="grid2">
        <div class="field"><label>Frete (R$)</label><input name="frete" inputmode="decimal" value="${fmtIn(p.frete)}"></div>
        <div class="field"><label>Desconto (R$)</label><input name="desconto" inputmode="decimal" value="${fmtIn(p.desconto)}"></div>
      </div>
      <div class="total"><span>Total</span><span id="tot">R$ 0,00</span></div>
      <div class="field" style="margin-top:12px"><label>Observações</label><textarea name="obs">${esc(p.obs)}</textarea></div>
      <p class="small mute">Peças ligadas a um item do estoque dão baixa automática. Cancelar o pedido devolve ao estoque.</p>
      <div class="actions">${id ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
      ${id ? '<button type="button" class="btn ghost block" id="caixa" style="margin-top:10px">Lançar recebimento no caixa</button>' : ''}
    </form>`, (el) => {
    const box = $('#linhas', el);
    const ler = () => { linhas = [...box.querySelectorAll('.oi')].map(r => ({ item_id: r.querySelector('[data-c=item_id]').value, descricao: r.querySelector('[data-c=descricao]').value, quantidade: r.querySelector('[data-c=quantidade]').value, preco_unit: r.querySelector('[data-c=preco_unit]').value })); };
    const calc = () => { ler(); const f = $('#f', el); const t = linhas.reduce((s, l) => s + (toNum(l.quantidade) || 0) * (toNum(l.preco_unit) || 0), 0) + (toNum(f.frete.value) || 0) - (toNum(f.desconto.value) || 0); $('#tot', el).textContent = brl(t); return t; };
    const bind = () => {
      box.querySelectorAll('.oi').forEach(r => {
        const sel = r.querySelector('[data-c=item_id]');
        sel.onchange = () => {
          const it = itens.find(i => i.id === sel.value);
          r.querySelector('[data-c=descricao]').style.display = it ? 'none' : '';
          if (it && it.preco_venda != null && !r.querySelector('[data-c=preco_unit]').value) r.querySelector('[data-c=preco_unit]').value = fmtIn(it.preco_venda);
          calc();
        };
      });
      box.querySelectorAll('input').forEach(i => i.oninput = calc);
      box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { ler(); linhas.splice(+b.dataset.rm, 1); box.innerHTML = linhas.map(linhaHTML).join(''); bind(); calc(); });
    };
    bind(); calc();
    $('#f', el).frete.oninput = calc; $('#f', el).desconto.oninput = calc;
    $('#add', el).onclick = () => { ler(); linhas.push({ item_id: '', descricao: '', quantidade: 1, preco_unit: '' }); box.innerHTML = linhas.map(linhaHTML).join(''); bind(); };

    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); ler();
      const d = formData(e.target);
      const validas = linhas.map(l => {
        const it = itens.find(i => i.id === l.item_id);
        return { item_id: it ? it.id : null, descricao: it ? nomeItem(it) : l.descricao.trim(), quantidade: toNum(l.quantidade), preco_unit: toNum(l.preco_unit) ?? 0 };
      }).filter(l => l.descricao && l.quantidade > 0);
      if (!validas.length) return toast('Adicione pelo menos uma peça');
      const reg = { data: d.data, canal: d.canal, status: d.status, atendimento: d.atendimento, cliente_nome: d.cliente_nome.trim() || null, cliente_contato: d.cliente_contato.trim() || null,
        frete: toNum(d.frete) ?? 0, desconto: toNum(d.desconto) ?? 0, obs: d.obs.trim() || null };
      const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
      try {
        let pid = id;
        if (id) {
          const antigos = p.central_pedido_itens.map(x => ({ item_id: x.item_id, descricao: x.descricao, quantidade: Number(x.quantidade), preco_unit: Number(x.preco_unit) }));
          const mudouItens = JSON.stringify(antigos) !== JSON.stringify(validas.map(v => ({ ...v, quantidade: Number(v.quantidade), preco_unit: Number(v.preco_unit) })));
          const { error } = await sb.from('central_pedidos').update(reg).eq('id', id); if (error) throw error;
          if (mudouItens) {
            const r1 = await sb.from('central_pedido_itens').delete().eq('pedido_id', id); if (r1.error) throw r1.error;
            const r2 = await sb.from('central_pedido_itens').insert(validas.map(v => ({ ...v, pedido_id: id }))); if (r2.error) throw r2.error;
          }
        } else {
          const { data: novo, error } = await sb.from('central_pedidos').insert(reg).select().single(); if (error) throw error;
          pid = novo.id;
          const r2 = await sb.from('central_pedido_itens').insert(validas.map(v => ({ ...v, pedido_id: pid }))); if (r2.error) throw r2.error;
        }
        closeSheet(); toast('Pedido salvo'); renderView();
        if (!id && reg.status === 'Pago' && await confirmar('Pedido pago. Lançar o recebimento no caixa agora?')) lancarRecebimento(pid);
      } catch (err) { erro(err); } finally { btn.disabled = false; }
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir o pedido #${p.numero}? As peças voltam pro estoque e isso não tem volta.`)) return;
      const { error } = await sb.from('central_pedidos').delete().eq('id', id);
      if (error) return erro(error);
      closeSheet(); toast('Pedido excluído'); renderView();
    };
    const cx = $('#caixa', el); if (cx) cx.onclick = () => lancarRecebimento(id);
  }, false, id ? 'pedido:' + id : null);
}

async function lancarRecebimento(pid) {
  const { data: p, error } = await sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit), central_caixa(id)').eq('id', pid).single();
  if (error) return erro(error);
  if (p.central_caixa?.length && !await confirmar('Esse pedido já tem lançamento no caixa. Lançar outro mesmo assim?')) return;
  formCaixa({ tipo: 'entrada', valor: totalPedido(p), categoria: 'Venda', descricao: `Pedido #${p.numero}${p.cliente_nome ? ' · ' + p.cliente_nome : ''}`, pedido_id: p.id, data: hoje() });
}

function resumoColecoes(data) {
  const grupos = {};
  data.forEach(l => { const k = l.colecao || 'Sem coleção'; grupos[k] ??= { ent: 0, sai: 0, aportes: 0 };
    if (l.tipo === 'entrada') { if (l.categoria.startsWith('Aporte')) grupos[k].aportes += Number(l.valor); else grupos[k].ent += Number(l.valor); } else grupos[k].sai += Number(l.valor); });
  openSheet(`${sheetHead('Resultado por coleção')}
    <p class="small mute">Lucro = receitas − saídas. Aportes aparecem à parte e não contam como lucro.</p>
    ${Object.entries(grupos).map(([k, g]) => `<div class="card"><h3>${esc(k)}</h3>
      <div class="small" style="margin-top:8px;display:grid;grid-template-columns:1fr auto;gap:4px 10px">
        <span class="mute">Receitas</span><span class="ok">${brl(g.ent)}</span>
        <span class="mute">Saídas</span><span class="erro">−${brl(g.sai)}</span>
        <span class="mute">Aportes recebidos</span><span>${brl(g.aportes)}</span>
        <span><b>Lucro</b></span><span class="serif ${g.ent - g.sai < 0 ? 'erro' : 'ouro'}" style="font-size:18px">${brl(g.ent - g.sai)}</span>
      </div></div>`).join('') || '<div class="empty">Sem lançamentos.</div>'}`);
}

function formCaixa(l = null) {
  const editando = !!(l && l.id);
  const x = l || { tipo: 'saida', data: hoje() };
  let tipo = x.tipo;
  openSheet(`${sheetHead(editando ? 'Editar lançamento' : 'Novo lançamento')}
    <form id="f">
      <div class="field"><div class="seg"><button type="button" data-t="entrada" class="${tipo === 'entrada' ? 'on' : ''}">Entrada</button><button type="button" data-t="saida" class="${tipo === 'saida' ? 'on' : ''}">Saída</button></div></div>
      <div class="grid2">
        <div class="field"><label>Valor (R$)</label><input name="valor" inputmode="decimal" required value="${fmtIn(x.valor != null ? Number(x.valor).toFixed(2) : '')}"></div>
        <div class="field"><label>Data</label><input name="data" type="date" required value="${x.data}"></div>
      </div>
      <div class="field"><label>Categoria</label><select name="categoria" id="cat"></select></div>
      <div class="field"><label>Descrição</label><input name="descricao" value="${esc(x.descricao)}" placeholder="Ex.: Lote de 20 oversized Gubo"></div>
      <div class="grid2">
        <div class="field"><label>Forma de pagamento</label><select name="forma_pagamento"><option value="">—</option>${opts(FORMAS, x.forma_pagamento)}</select></div>
        <div class="field"><label>Coleção / Drop</label><input name="colecao" value="${esc(x.colecao)}" list="cols" placeholder="Espécimes"></div>
      </div>
      <datalist id="cols"><option>Espécimes</option></datalist>
      <div class="field"><label>Pessoa (sócio, fornecedor…)</label><input name="pessoa" value="${esc(x.pessoa)}" list="pessoas"></div>
      <datalist id="pessoas"><option>Bruno</option><option>Henrico</option><option>Pedro</option><option>Gubo</option></datalist>
      <div class="field"><label>Comprovante (link do Google Drive)</label><input name="comprovante_url" type="url" value="${esc(x.comprovante_url)}" placeholder="https://drive.google.com/…">
        ${x.comprovante_url ? `<a class="small ouro" href="${esc(x.comprovante_url)}" target="_blank" rel="noopener">Abrir comprovante ↗</a>` : ''}</div>
      <div class="actions">${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
    </form>`, (el) => {
    const setCats = () => { const arr = tipo === 'entrada' ? CAT_ENTRADA : CAT_SAIDA; $('#cat', el).innerHTML = opts(arr, arr.includes(x.categoria) ? x.categoria : arr[0]); };
    setCats();
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; el.querySelectorAll('[data-t]').forEach(z => z.classList.toggle('on', z === b)); setCats(); });
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target); const valor = toNum(d.valor);
      if (!valor || valor <= 0) return toast('Valor inválido');
      const reg = { tipo, valor, data: d.data, categoria: d.categoria, descricao: d.descricao.trim() || null, forma_pagamento: d.forma_pagamento || null,
        colecao: d.colecao.trim() || null, pessoa: d.pessoa.trim() || null, pedido_id: x.pedido_id || null, comprovante_url: d.comprovante_url.trim() || null };
      const r = editando ? await sb.from('central_caixa').update(reg).eq('id', x.id) : await sb.from('central_caixa').insert(reg);
      if (r.error) return erro(r.error);
      closeSheet(); toast('Lançamento salvo'); renderView();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir este lançamento de ${brl(x.valor)}? Isso não tem volta.`)) return;
      const { error } = await sb.from('central_caixa').delete().eq('id', x.id);
      if (error) return erro(error);
      closeSheet(); toast('Lançamento excluído'); renderView();
    };
  }, false, l && l.id ? 'caixa:' + l.id : null);
}

const NOMES_TABELA = { itens: 'Item de estoque', pedidos: 'Pedido', mov_estoque: 'Movimentação', pedido_itens: 'Peça de pedido', caixa: 'Caixa', membros: 'Equipe', convites: 'Convite' };
const IGNORAR = ['id', 'criado_em', 'atualizado_em', 'item_id', 'pedido_id', 'mov_id', 'user_id'];
function resumoReg(tabela, r) {
  if (!r) return '';
  if (tabela === 'itens') return nomeItem(r);
  if (tabela === 'pedidos') return `#${r.numero} · ${r.cliente_nome || 'Sem nome'} · ${r.status}`;
  if (tabela === 'mov_estoque') return `${r.tipo === 'entrada' ? '+' : '−'}${num(r.quantidade)} · ${r.motivo || ''}`;
  if (tabela === 'pedido_itens') return `${num(r.quantidade)}× ${r.descricao}`;
  if (tabela === 'caixa') return `${r.tipo === 'entrada' ? '+' : '−'}${brl(r.valor)} · ${r.descricao || r.categoria}`;
  return r.nome || r.email || '';
}

// ---------- nova versão do painel ----------
const VERSAO = (document.querySelector('script[src*="app.js"]')?.src.match(/v=(\d+)/) || [])[1];
async function checarVersao() {
  try {
    const html = await (await fetch('/index.html', { cache: 'no-store' })).text();
    const nova = (html.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!nova || !VERSAO || nova === VERSAO) return;
    const ocupado = !$('#sheet').classList.contains('hidden') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (!ocupado) return location.reload();
    toast('Nova versão do painel disponível. Ela entra quando você fechar o que está editando.', 5000);
    setTimeout(checarVersao, 60000);
  } catch {}
}
setInterval(checarVersao, 5 * 60000);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checarVersao(); });

// ---------- start ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
iniciar();
