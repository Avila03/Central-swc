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

const SEAL = `<svg class="seal" viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="46" fill="none" stroke="#B09732" stroke-width="1.4"/><circle cx="50" cy="50" r="41" fill="none" stroke="#B09732" stroke-width=".6"/><text x="50" y="59" text-anchor="middle" font-family="Bodoni Moda,Georgia,serif" font-size="27" font-weight="600" fill="#B09732" letter-spacing="1">SWC</text></svg>`;

const ICON = {
  inicio: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  pedidos: '<svg viewBox="0 0 24 24"><path d="M6 3h12l1 18H5z"/><path d="M9 7a3 3 0 0 0 6 0"/></svg>',
  estoque: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
  caixa: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="14.5" r="1.4"/></svg>',
  mais: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
};

const CATEGORIAS_ITEM = ['Peça pronta', 'Peça lisa', 'Transfer DTF', 'Embalagem', 'Tag / etiqueta', 'Brinde', 'Material', 'Outro'];
const CANAIS = ['Site', 'Instagram', 'WhatsApp', 'Feira / evento', 'Outro'];
const STATUS = ['Aberto', 'Pago', 'Em produção', 'Enviado', 'Entregue', 'Cancelado'];
const CAT_ENTRADA = ['Venda', 'Aporte de sócio', 'Aporte de investidor', 'Outro'];
const CAT_SAIDA = ['Produção', 'Matéria-prima', 'Frete', 'Embalagem', 'Anúncios', 'Ferramentas / assinaturas', 'Taxas', 'Eventos', 'Retirada de lucro', 'Outro'];
const FORMAS = ['Pix', 'Cartão', 'Dinheiro', 'Mercado Pago', 'Transferência', 'Outro'];

const state = { user: null, membro: null, tab: 'inicio', filtros: { estoque: 'Todos', pedidos: 'Ativos', caixa: mesAtual() }, busca: '' };

// ---------- sheet ----------
function openSheet(html, onMount) {
  $('#sheet-card').innerHTML = html;
  $('#sheet').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  onMount && onMount($('#sheet-card'));
}
function closeSheet() { $('#sheet').classList.add('hidden'); document.body.style.overflow = ''; }
document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

function sheetHead(title) { return `<div class="sheet-head"><h2>${esc(title)}</h2><button class="close" data-close aria-label="Fechar">×</button></div>`; }
const opts = (arr, sel) => arr.map(o => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('');
const formData = (form) => Object.fromEntries(new FormData(form).entries());

async function confirmar(msg) { return window.confirm(msg); }

// ---------- auth ----------
async function iniciar() {
  const { data: { session } } = await sb.auth.getSession();
  sb.auth.onAuthStateChange((_e, s) => { if (!s) { state.user = null; state.membro = null; renderLogin(); } });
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
    render();
  } catch (e) { erro(e); renderSemAcesso(); }
}

function renderLogin(modo = 'entrar') {
  $('#app').innerHTML = `
  <div class="login">
    ${SEAL}
    <h1>SWC Central</h1>
    <div class="tag">Swamp Chill · EST 2026</div>
    <form id="f-login">
      <div class="field"><label>E-mail</label><input name="email" type="email" autocomplete="email" required></div>
      <div class="field"><label>Senha</label><input name="senha" type="password" autocomplete="${modo === 'entrar' ? 'current-password' : 'new-password'}" minlength="6" required></div>
      <button class="btn block" type="submit">${modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
    </form>
    <p class="mute small" style="text-align:center;margin-top:18px">
      ${modo === 'entrar'
        ? 'Primeiro acesso? <a href="#" id="trocar" class="ouro">Criar conta com o e-mail convidado</a>'
        : 'Já tem conta? <a href="#" id="trocar" class="ouro">Entrar</a>'}
    </p>
    <p class="small" style="text-align:center"><a href="#" id="esqueci" class="mute">Esqueci a senha</a></p>
  </div>`;
  $('#trocar').onclick = (e) => { e.preventDefault(); renderLogin(modo === 'entrar' ? 'criar' : 'entrar'); };
  $('#esqueci').onclick = async (e) => {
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
  <div class="login">${SEAL}<h1>Sem acesso</h1>
    <p class="mute" style="text-align:center">A conta <b>${esc(state.user?.email)}</b> ainda não tem convite pro SWC Central. Peça pro Bruno te adicionar em Mais → Equipe e entre de novo.</p>
    <button class="btn ghost block" id="sair" style="margin-top:20px">Sair</button></div>`;
  $('#sair').onclick = () => sb.auth.signOut();
}

// ---------- shell ----------
function render() {
  const tabs = [['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['caixa', 'Caixa'], ['mais', 'Mais']];
  $('#app').innerHTML = `
    <header class="top">
      <div class="brand">${SEAL}<div><h3>SWC Central</h3><small>${esc(state.membro.nome)}</small></div></div>
      <button class="iconbtn" id="recarregar" aria-label="Atualizar">↻</button>
    </header>
    <main id="view"><div class="empty">Carregando…</div></main>
    <nav class="nav">${tabs.map(([k, l]) => `<button data-tab="${k}" class="${state.tab === k ? 'on' : ''}">${ICON[k]}${l}</button>`).join('')}</nav>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { state.tab = b.dataset.tab; state.busca = ''; render(); window.scrollTo(0, 0); });
  $('#recarregar').onclick = () => renderView();
  renderView();
}

async function renderView() {
  const v = $('#view');
  try {
    if (state.tab === 'inicio') await viewInicio(v);
    if (state.tab === 'pedidos') await viewPedidos(v);
    if (state.tab === 'estoque') await viewEstoque(v);
    if (state.tab === 'caixa') await viewCaixa(v);
    if (state.tab === 'mais') await viewMais(v);
  } catch (e) { erro(e); v.innerHTML = `<div class="empty">Não deu pra carregar. Toque em ↻.</div>`; }
}

function fab(onClick) {
  const b = document.createElement('button'); b.className = 'fab'; b.textContent = '+'; b.setAttribute('aria-label', 'Adicionar');
  b.onclick = onClick; $('#view').appendChild(b);
}

// ---------- INÍCIO ----------
async function viewInicio(v) {
  const [cx, peds, itens] = await Promise.all([
    sb.from('central_caixa').select('tipo,valor,data,categoria'),
    sb.from('central_pedidos').select('id,numero,status,cliente_nome,canal,data,frete,desconto,central_pedido_itens(quantidade,preco_unit)').order('numero', { ascending: false }),
    sb.from('central_itens').select('id,nome,cor,tamanho,quantidade,estoque_minimo,unidade,custo_unitario'),
  ]);
  if (cx.error) throw cx.error; if (peds.error) throw peds.error; if (itens.error) throw itens.error;

  const saldo = cx.data.reduce((s, l) => s + (l.tipo === 'entrada' ? 1 : -1) * Number(l.valor), 0);
  const mes = mesAtual();
  const doMes = cx.data.filter(l => l.data.startsWith(mes));
  const entMes = doMes.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const saiMes = doMes.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const abertos = peds.data.filter(p => !['Entregue', 'Cancelado'].includes(p.status));
  const baixo = itens.data.filter(i => Number(i.estoque_minimo) > 0 && Number(i.quantidade) <= Number(i.estoque_minimo));
  const valorEstoque = itens.data.reduce((s, i) => s + Math.max(0, Number(i.quantidade)) * (Number(i.custo_unitario) || 0), 0);
  const vendasMes = peds.data.filter(p => p.status !== 'Cancelado' && p.data.startsWith(mes)).reduce((s, p) => s + totalPedido(p), 0);
  const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' });

  v.innerHTML = `
    <div class="card gold kpi"><div class="label">Saldo em caixa</div><div class="val ${saldo < 0 ? 'erro' : ''}" style="font-size:34px">${brl(saldo)}</div>
      <div class="small mute" style="margin-top:6px">Em ${nomeMes}: <span class="ok">+${brl(entMes)}</span> · <span class="erro">−${brl(saiMes)}</span></div></div>
    <div class="grid2">
      <div class="card kpi"><div class="label">Pedidos em aberto</div><div class="val">${abertos.length}</div></div>
      <div class="card kpi"><div class="label">Vendas no mês</div><div class="val sm">${brl(vendasMes)}</div></div>
      <div class="card kpi"><div class="label">Estoque baixo</div><div class="val ${baixo.length ? 'erro' : ''}">${baixo.length}</div></div>
      <div class="card kpi"><div class="label">Estoque a custo</div><div class="val sm">${brl(valorEstoque)}</div></div>
    </div>
    <div class="sec"><h2>Pedidos em andamento</h2><button class="btn ghost sm" data-go="pedidos">Ver todos</button></div>
    <div class="list">${abertos.slice(0, 6).map(rowPedido).join('') || '<div class="empty">Nenhum pedido em aberto.</div>'}</div>
    ${baixo.length ? `<div class="sec"><h2>Repor estoque</h2><button class="btn ghost sm" data-go="estoque">Estoque</button></div>
    <div class="list">${baixo.slice(0, 8).map(i => `<div class="row" data-item="${i.id}"><div class="grow"><div class="t">${esc(nomeItem(i))}</div><div class="s">Mínimo ${num(i.estoque_minimo)} ${esc(i.unidade)}</div></div><div class="r erro">${num(i.quantidade)}</div></div>`).join('')}</div>` : ''}
    <div class="sec"><h2>Atalhos</h2></div>
    <div class="grid2">
      <button class="btn ghost" id="a-ped">+ Pedido</button>
      <button class="btn ghost" id="a-cx">+ Lançamento</button>
      <button class="btn ghost" id="a-ent">+ Entrada de estoque</button>
      <button class="btn ghost" id="a-item">+ Item</button>
    </div>`;
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { state.tab = b.dataset.go; render(); });
  v.querySelectorAll('[data-pedido]').forEach(r => r.onclick = () => formPedido(r.dataset.pedido));
  v.querySelectorAll('[data-item]').forEach(r => r.onclick = () => detalheItem(r.dataset.item));
  $('#a-ped').onclick = () => formPedido();
  $('#a-cx').onclick = () => formCaixa();
  $('#a-ent').onclick = () => formMovimento(null, 'entrada');
  $('#a-item').onclick = () => formItem();
}

// ---------- ESTOQUE ----------
const nomeItem = (i) => [i.nome, i.cor, i.tamanho].filter(Boolean).join(' · ');

async function viewEstoque(v) {
  const { data, error } = await sb.from('central_itens').select('*').order('categoria').order('nome').order('cor').order('tamanho');
  if (error) throw error;
  const cats = ['Todos', ...CATEGORIAS_ITEM.filter(c => data.some(i => i.categoria === c)), ...(data.some(i => Number(i.estoque_minimo) > 0 && Number(i.quantidade) <= Number(i.estoque_minimo)) ? ['Baixo'] : [])];
  if (!cats.includes(state.filtros.estoque)) state.filtros.estoque = 'Todos';
  const f = state.filtros.estoque, q = state.busca.toLowerCase();
  const lista = data.filter(i =>
    (f === 'Todos' || (f === 'Baixo' ? (Number(i.estoque_minimo) > 0 && Number(i.quantidade) <= Number(i.estoque_minimo)) : i.categoria === f)) &&
    (!q || [i.nome, i.cor, i.tamanho, i.sku, i.colecao].join(' ').toLowerCase().includes(q)));
  const totalUn = lista.reduce((s, i) => s + Number(i.quantidade), 0);

  v.innerHTML = `
    <div class="sec" style="margin-top:6px"><h1>Estoque</h1><button class="btn ghost sm" id="mov">± Movimentar</button></div>
    <input class="search" id="busca" placeholder="Buscar item, cor, tamanho, SKU…" value="${esc(state.busca)}">
    <div class="chips">${cats.map(c => `<button class="chip ${c === f ? 'on' : ''}" data-f="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="small mute" style="margin:0 2px 8px">${lista.length} itens · ${num(totalUn)} unidades</div>
    <div class="list">${lista.map(i => {
      const baixo = Number(i.estoque_minimo) > 0 && Number(i.quantidade) <= Number(i.estoque_minimo);
      return `<div class="row" data-item="${i.id}"><div class="grow"><div class="t">${esc(nomeItem(i))}</div>
        <div class="s">${esc(i.categoria)}${i.colecao ? ' · ' + esc(i.colecao) : ''}${i.preco_venda ? ' · ' + brl(i.preco_venda) : ''}</div></div>
        <div class="r"><div class="serif ${baixo ? 'erro' : ''}" style="font-size:20px">${num(i.quantidade)}</div><div class="s">${esc(i.unidade)}</div></div></div>`;
    }).join('') || '<div class="empty">Nenhum item ainda. Toque em + pra cadastrar.</div>'}</div>`;
  const busca = $('#busca'); busca.oninput = () => { state.busca = busca.value; const pos = busca.selectionStart; viewEstoque(v).then(() => { const b = $('#busca'); b.focus(); b.setSelectionRange(pos, pos); }); };
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.filtros.estoque = b.dataset.f; viewEstoque(v); });
  v.querySelectorAll('[data-item]').forEach(r => r.onclick = () => detalheItem(r.dataset.item));
  $('#mov').onclick = () => formMovimento(null, 'entrada');
  fab(() => formItem());
}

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
      <div class="grid2">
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

async function detalheItem(id) {
  const [{ data: i, error }, { data: movs, error: e2 }] = await Promise.all([
    sb.from('central_itens').select('*').eq('id', id).single(),
    sb.from('central_mov_estoque').select('*, central_pedidos(numero)').eq('item_id', id).order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(50),
  ]);
  if (error || e2) return erro(error || e2);
  openSheet(`${sheetHead(nomeItem(i))}
    <div class="grid2">
      <div class="card kpi"><div class="label">Em estoque</div><div class="val">${num(i.quantidade)} <span class="small mute">${esc(i.unidade)}</span></div></div>
      <div class="card kpi"><div class="label">Valor a custo</div><div class="val sm">${brl(Math.max(0, i.quantidade) * (i.custo_unitario || 0))}</div></div>
    </div>
    <div class="small mute" style="margin-bottom:12px">${esc(i.categoria)}${i.colecao ? ' · ' + esc(i.colecao) : ''}${i.sku ? ' · SKU ' + esc(i.sku) : ''}
      ${i.custo_unitario != null ? '<br>Custo ' + brl(i.custo_unitario) : ''}${i.preco_venda != null ? ' · Venda ' + brl(i.preco_venda) : ''}${i.estoque_minimo ? ' · Mínimo ' + num(i.estoque_minimo) : ''}
      ${i.obs ? '<br>' + esc(i.obs) : ''}</div>
    <div class="grid2" style="margin-bottom:8px">
      <button class="btn" id="ent">+ Entrada</button><button class="btn ghost" id="sai">− Saída</button>
    </div>
    <div class="grid2"><button class="btn ghost sm" id="edit">Editar</button><button class="btn ghost sm" id="dup">Duplicar (outro tamanho/cor)</button></div>
    <div class="sec"><h3>Movimentações</h3></div>
    <div class="list">${movs.map(m => `<div class="row" data-mov="${m.id}"><div class="grow"><div class="t">${esc(m.motivo || (m.tipo === 'entrada' ? 'Entrada' : 'Saída'))}</div>
      <div class="s">${dataBR(m.data)}${m.central_pedidos ? ' · automático' : ''}</div></div>
      <div class="r ${m.tipo === 'entrada' ? 'ok' : 'erro'}">${m.tipo === 'entrada' ? '+' : '−'}${num(m.quantidade)}</div></div>`).join('') || '<div class="empty">Sem movimentações.</div>'}</div>`, (el) => {
    $('#ent', el).onclick = () => formMovimento(i, 'entrada');
    $('#sai', el).onclick = () => formMovimento(i, 'saida');
    $('#edit', el).onclick = () => formItem(i);
    $('#dup', el).onclick = () => formItem(i, true);
    el.querySelectorAll('[data-mov]').forEach(r => r.onclick = async () => {
      const m = movs.find(x => x.id === r.dataset.mov);
      if (m.pedido_id) return toast('Essa saída é do pedido. Edite ou cancele o pedido.');
      if (!await confirmar(`Excluir esta movimentação (${m.tipo === 'entrada' ? '+' : '−'}${num(m.quantidade)})? O saldo do item será corrigido.`)) return;
      const { error } = await sb.from('central_mov_estoque').delete().eq('id', m.id);
      if (error) return erro(error);
      toast('Movimentação excluída'); detalheItem(id); renderView();
    });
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

// ---------- PEDIDOS ----------
const totalPedido = (p) => (p.central_pedido_itens || []).reduce((s, x) => s + Number(x.quantidade) * Number(x.preco_unit), 0) + Number(p.frete || 0) - Number(p.desconto || 0);
const pillStatus = (s) => `<span class="pill ${s === 'Entregue' ? 'ok' : s === 'Cancelado' ? 'erro' : s === 'Aberto' ? '' : 'ouro'}">${esc(s)}</span>`;
const rowPedido = (p) => `<div class="row" data-pedido="${p.id}"><div class="grow"><div class="t">#${p.numero} · ${esc(p.cliente_nome || 'Sem nome')}</div>
  <div class="s">${dataBR(p.data)} · ${esc(p.canal)}</div></div><div class="r"><div>${brl(totalPedido(p))}</div>${pillStatus(p.status)}</div></div>`;

async function viewPedidos(v) {
  const { data, error } = await sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit,descricao)').order('numero', { ascending: false });
  if (error) throw error;
  const filtros = ['Ativos', 'Todos', ...STATUS];
  const f = state.filtros.pedidos, q = state.busca.toLowerCase();
  const lista = data.filter(p => (f === 'Todos' || (f === 'Ativos' ? !['Entregue', 'Cancelado'].includes(p.status) : p.status === f)) &&
    (!q || [p.numero, p.cliente_nome, p.cliente_contato, p.canal, ...(p.central_pedido_itens || []).map(x => x.descricao)].join(' ').toLowerCase().includes(q)));
  v.innerHTML = `
    <div class="sec" style="margin-top:6px"><h1>Pedidos</h1></div>
    <input class="search" id="busca" placeholder="Buscar nº, cliente, peça…" value="${esc(state.busca)}">
    <div class="chips">${filtros.map(c => `<button class="chip ${c === f ? 'on' : ''}" data-f="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <div class="small mute" style="margin:0 2px 8px">${lista.length} pedidos · ${brl(lista.filter(p => p.status !== 'Cancelado').reduce((s, p) => s + totalPedido(p), 0))}</div>
    <div class="list">${lista.map(rowPedido).join('') || '<div class="empty">Nenhum pedido aqui.</div>'}</div>`;
  const busca = $('#busca'); busca.oninput = () => { state.busca = busca.value; const pos = busca.selectionStart; viewPedidos(v).then(() => { const b = $('#busca'); b.focus(); b.setSelectionRange(pos, pos); }); };
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.filtros.pedidos = b.dataset.f; viewPedidos(v); });
  v.querySelectorAll('[data-pedido]').forEach(r => r.onclick = () => formPedido(r.dataset.pedido));
  fab(() => formPedido());
}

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
      <div class="field"><label>Status</label><select name="status">${opts(STATUS, p.status)}</select></div>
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
      const reg = { data: d.data, canal: d.canal, status: d.status, cliente_nome: d.cliente_nome.trim() || null, cliente_contato: d.cliente_contato.trim() || null,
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
  });
}

async function lancarRecebimento(pid) {
  const { data: p, error } = await sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit), central_caixa(id)').eq('id', pid).single();
  if (error) return erro(error);
  if (p.central_caixa?.length && !await confirmar('Esse pedido já tem lançamento no caixa. Lançar outro mesmo assim?')) return;
  formCaixa({ tipo: 'entrada', valor: totalPedido(p), categoria: 'Venda', descricao: `Pedido #${p.numero}${p.cliente_nome ? ' · ' + p.cliente_nome : ''}`, pedido_id: p.id, data: hoje() });
}

// ---------- CAIXA ----------
async function viewCaixa(v) {
  const { data, error } = await sb.from('central_caixa').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false });
  if (error) throw error;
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
    <div class="sec" style="margin-top:6px"><h1>Caixa</h1><button class="btn ghost sm" id="col">Por coleção</button></div>
    <div class="card gold kpi"><div class="label">Saldo atual</div><div class="val ${saldo < 0 ? 'erro' : ''}" style="font-size:32px">${brl(saldo)}</div></div>
    <div class="chips">${[...meses, 'Tudo'].map(m => `<button class="chip ${m === f ? 'on' : ''}" data-m="${m}">${nomeMes(m)}</button>`).join('')}</div>
    <div class="grid2">
      <div class="card kpi"><div class="label">Entradas</div><div class="val sm ok">${brl(ent)}</div></div>
      <div class="card kpi"><div class="label">Saídas</div><div class="val sm erro">${brl(sai)}</div></div>
    </div>
    ${cats.length ? `<div class="card"><h3 style="margin-bottom:8px">Para onde foi</h3>${cats.map(([c, val]) => `<div style="margin-bottom:9px"><div style="display:flex;justify-content:space-between" class="small"><span>${esc(c)}</span><span>${brl(val)}</span></div><div class="bar"><i style="width:${(val / cats[0][1] * 100).toFixed(1)}%"></i></div></div>`).join('')}</div>` : ''}
    <div class="sec"><h2>Lançamentos</h2></div>
    <div class="list">${lista.map(l => `<div class="row" data-cx="${l.id}"><div class="grow"><div class="t">${esc(l.descricao || l.categoria)}</div>
      <div class="s">${dataBR(l.data)} · ${esc(l.categoria)}${l.colecao ? ' · ' + esc(l.colecao) : ''}${l.pessoa ? ' · ' + esc(l.pessoa) : ''}</div></div>
      <div class="r ${l.tipo === 'entrada' ? 'ok' : 'erro'}">${l.tipo === 'entrada' ? '+' : '−'}${brl(l.valor)}</div></div>`).join('') || '<div class="empty">Nenhum lançamento nesse período.</div>'}</div>`;
  v.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { state.filtros.caixa = b.dataset.m; viewCaixa(v); });
  v.querySelectorAll('[data-cx]').forEach(r => r.onclick = () => formCaixa(data.find(l => l.id === r.dataset.cx)));
  $('#col').onclick = () => resumoColecoes(data);
  fab(() => formCaixa());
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
        colecao: d.colecao.trim() || null, pessoa: d.pessoa.trim() || null, pedido_id: x.pedido_id || null };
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
  });
}

// ---------- MAIS ----------
async function viewMais(v) {
  const dono = state.membro.papel === 'dono';
  v.innerHTML = `
    <div class="sec" style="margin-top:6px"><h1>Mais</h1></div>
    <div class="list">
      ${dono ? '<div class="row" id="m-log"><div class="grow"><div class="t">Log de atividades</div><div class="s">Tudo que foi criado, editado ou excluído</div></div><div class="r ouro">›</div></div>' : ''}
      <div class="row" id="m-eq"><div class="grow"><div class="t">Equipe</div><div class="s">${dono ? 'Convidar e gerenciar acessos' : 'Quem tem acesso'}</div></div><div class="r ouro">›</div></div>
      <div class="row" id="m-senha"><div class="grow"><div class="t">Trocar senha</div></div><div class="r ouro">›</div></div>
      <div class="row" id="m-sair"><div class="grow"><div class="t erro">Sair</div><div class="s">${esc(state.user.email)}</div></div></div>
    </div>
    <p class="small mute" style="text-align:center;margin-top:24px">Swamp Chill · Qualidade raiz. Exclusividade real.</p>`;
  if (dono) $('#m-log').onclick = () => viewLog();
  $('#m-eq').onclick = () => viewEquipe();
  $('#m-sair').onclick = () => sb.auth.signOut();
  $('#m-senha').onclick = () => openSheet(`${sheetHead('Trocar senha')}<form id="f"><div class="field"><label>Nova senha</label><input name="s" type="password" minlength="6" required autocomplete="new-password"></div><div class="actions"><button class="btn">Salvar</button></div></form>`, (el) => {
    $('#f', el).onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return erro(error); closeSheet(); toast('Senha alterada'); };
  });
}

async function viewEquipe() {
  const dono = state.membro.papel === 'dono';
  const [m, c] = await Promise.all([
    sb.from('central_membros').select('*').order('criado_em'),
    dono ? sb.from('central_convites').select('*').order('criado_em') : Promise.resolve({ data: [] }),
  ]);
  if (m.error) return erro(m.error);
  openSheet(`${sheetHead('Equipe')}
    <div class="list">${m.data.map(x => `<div class="row" data-m="${x.user_id}"><div class="grow"><div class="t">${esc(x.nome)}</div><div class="s">${esc(x.email)}</div></div><span class="pill ${x.papel === 'dono' ? 'ouro' : ''}">${x.papel === 'dono' ? 'Dono' : 'Sócio'}</span></div>`).join('')}</div>
    ${dono ? `
      ${c.data.length ? `<div class="sec"><h3>Convites pendentes</h3></div><div class="list">${c.data.map(x => `<div class="row" data-c="${esc(x.email)}"><div class="grow"><div class="t">${esc(x.nome)}</div><div class="s">${esc(x.email)}</div></div><span class="pill">Pendente</span></div>`).join('')}</div>` : ''}
      <div class="sec"><h3>Convidar</h3></div>
      <form id="f">
        <div class="grid2"><div class="field"><label>Nome</label><input name="nome" required></div><div class="field"><label>E-mail</label><input name="email" type="email" required></div></div>
        <button class="btn block">Adicionar convite</button>
      </form>
      <p class="small mute">Depois de convidar, a pessoa abre o SWC Central e toca em "Criar conta" com esse e-mail.</p>` : ''}`, (el) => {
    if (!dono) return;
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const { error } = await sb.from('central_convites').insert({ nome: d.nome.trim(), email: d.email.trim().toLowerCase(), papel: 'socio' });
      if (error) return erro(error);
      toast('Convite criado'); viewEquipe();
    };
    el.querySelectorAll('[data-c]').forEach(r => r.onclick = async () => {
      if (!await confirmar(`Cancelar o convite de ${r.dataset.c}?`)) return;
      const { error } = await sb.from('central_convites').delete().eq('email', r.dataset.c); if (error) return erro(error); viewEquipe();
    });
    el.querySelectorAll('[data-m]').forEach(r => r.onclick = async () => {
      const x = m.data.find(y => y.user_id === r.dataset.m);
      if (x.user_id === state.user.id) return;
      if (!await confirmar(`Remover o acesso de ${x.nome}? A conta continua existindo, mas não entra mais no painel.`)) return;
      const { error } = await sb.from('central_membros').delete().eq('user_id', x.user_id); if (error) return erro(error); viewEquipe();
    });
  });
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

async function viewLog(pagina = 0, filtroUser = '') {
  let q = sb.from('central_log').select('*').order('em', { ascending: false }).range(pagina * 50, pagina * 50 + 49);
  if (filtroUser) q = q.eq('usuario_nome', filtroUser);
  const [{ data, error }, mem] = await Promise.all([q, sb.from('central_membros').select('nome')]);
  if (error) return erro(error);
  openSheet(`${sheetHead('Log de atividades')}
    <div class="chips"><button class="chip ${!filtroUser ? 'on' : ''}" data-u="">Todos</button>${(mem.data || []).map(x => `<button class="chip ${filtroUser === x.nome ? 'on' : ''}" data-u="${esc(x.nome)}">${esc(x.nome)}</button>`).join('')}</div>
    <div class="list log">${data.map(l => `<div class="row" data-l="${l.id}" style="display:block">
      <div style="display:flex;justify-content:space-between;gap:8px"><span class="t">${esc(l.usuario_nome)} <span class="${l.acao === 'excluiu' ? 'erro' : l.acao === 'criou' ? 'ok' : 'ouro'}">${l.acao}</span> ${esc(NOMES_TABELA[l.tabela] || l.tabela)}</span><span class="s">${dataHoraBR(l.em)}</span></div>
      <div class="s">${esc(resumoReg(l.tabela, l.depois || l.antes))}</div>
      <div class="diff hidden" id="d${l.id}"></div></div>`).join('') || '<div class="empty">Nada registrado ainda.</div>'}</div>
    <div class="grid2">${pagina > 0 ? '<button class="btn ghost sm" id="prev">‹ Mais recentes</button>' : '<span></span>'}${data.length === 50 ? '<button class="btn ghost sm" id="next">Mais antigos ›</button>' : ''}</div>`, (el) => {
    el.querySelectorAll('[data-u]').forEach(b => b.onclick = () => viewLog(0, b.dataset.u));
    const p = $('#prev', el); if (p) p.onclick = () => viewLog(pagina - 1, filtroUser);
    const n = $('#next', el); if (n) n.onclick = () => viewLog(pagina + 1, filtroUser);
    el.querySelectorAll('[data-l]').forEach(r => r.onclick = () => {
      const l = data.find(x => String(x.id) === r.dataset.l), box = $('#d' + l.id, el);
      if (!box.classList.contains('hidden')) return box.classList.add('hidden');
      const a = l.antes || {}, d = l.depois || {};
      const keys = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter(k => !IGNORAR.includes(k));
      const fmt = (v) => v == null || v === '' ? '—' : esc(v);
      let html = '';
      if (l.acao === 'editou') html = keys.filter(k => JSON.stringify(a[k]) !== JSON.stringify(d[k])).map(k => `<div><span class="mute">${esc(k)}:</span> ${fmt(a[k])} → <b>${fmt(d[k])}</b></div>`).join('');
      else html = keys.map(k => `<div><span class="mute">${esc(k)}:</span> ${fmt((l.acao === 'excluiu' ? a : d)[k])}</div>`).join('');
      box.innerHTML = html || '<div class="mute">Sem mudança visível.</div>'; box.classList.remove('hidden');
    });
  });
}

// ---------- start ----------
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
iniciar();
