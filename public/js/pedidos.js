import { formCaixa } from './caixa.js';
import { $, ATENDIMENTOS, CANAIS, STATUS, brl, dataBR, dataHoraBR, erro, esc, fmtIn, hoje, num, sb, state, toNum, toast, desfazer } from './core.js';
import { nomeItem } from './estoque.js';
import { renderView } from './shell.js';
import { bindAcoes, bindBusca, bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

// cupom usado em cada pedido do site (site_order_id -> { cupom, dono })
export const cuponsSite = new Map();
export async function carregarCuponsSite() {
  const { data } = await sb.rpc('central_cupons_dos_pedidos');
  cuponsSite.clear(); (data || []).forEach(x => cuponsSite.set(x.site_order_id, x));
  return cuponsSite;
}
export const tagCupom = (codigo, dono) => codigo ? `<span class="pill ouro cupom-tag" title="${esc(dono ? 'Cupom de ' + dono : 'Cupom')}">cupom ${esc(codigo)}${dono ? ' · ' + esc(dono) : ''}</span>` : '';
const cupomDe = (p) => cuponsSite.get(p.site_order_id) || (p.cupom ? { cupom: p.cupom } : null);

export async function carregarAvisos() {
  const [{ data, error }] = await Promise.all([sb.from('central_avisos_site').select('*').order('criado_em', { ascending: false }), carregarCuponsSite().catch(() => null)]);
  if (error) throw error;
  atualizarBadge(data.filter(avisoPago).length);
  return data;
}
// aviso antigo (sem situação) era sempre de pedido pago
export const avisoPago = a => !a.situacao || a.situacao === 'Pago';
const pillAviso = s => `<span class="pill ${s === 'Pago' ? 'ok' : s === 'Aguardando pagamento' ? 'ouro' : 'erro'}">${esc(s)}</span>`;

export function atualizarBadge(n) {
  document.querySelectorAll('[data-tab=pedidos]').forEach(b => {
    let el = b.querySelector('.badge');
    if (!n) { el && el.remove(); return; }
    if (!el) { el = document.createElement('span'); el.className = 'badge'; b.appendChild(el); }
    el.textContent = n;
  });
}

export const blocoAvisos = (avisos) => !avisos.length ? '' : `
  <div class="box avisos"><div class="box-head"><h2>Pedidos do site <span class="badge">${avisos.filter(avisoPago).length}</span></h2><span class="small mute">Nada foi registrado ainda. Pedido pago você registra; os outros são só para acompanhar.</span></div>
    <div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quando</th><th>Pedido</th><th>Cliente</th><th class="hide-m">Entrega</th><th class="hide-m">Peças</th><th class="r">Total</th><th></th></tr></thead><tbody>
    ${avisos.map(a => {
      const s = a.situacao || 'Pago', quando = s === 'Pago' && a.pago_em ? a.pago_em : (a.atualizado_em || a.criado_em);
      return `<tr style="cursor:default"><td class="num"><div class="t">${quando ? dataHoraBR(quando) : '—'}</div><div class="s">${pillAviso(s)}</div></td><td class="ouro num">${esc(a.site_ref || '—')}${cuponsSite.get(a.site_order_id) ? `<div>${tagCupom(cuponsSite.get(a.site_order_id).cupom, cuponsSite.get(a.site_order_id).dono)}</div>` : ''}</td>
      <td><div class="t">${esc(a.cliente_nome || '—')}</div><div class="s">${esc(a.cliente_contato || '')}</div><div class="s">${esc(a.cliente_email || '')}</div>${a.cliente_cpf ? `<div class="s">CPF ${esc(a.cliente_cpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4'))}</div>` : ''}</td>
      <td class="hide-m s" style="min-width:220px;max-width:300px">${esc(a.endereco || '—')}${a.frete != null ? `<div>Frete ${brl(a.frete)}</div>` : ''}</td>
      <td class="hide-m s" style="max-width:260px">${esc(a.itens || '')}</td><td class="r num">${brl(a.total)}</td>
      <td class="r" style="white-space:nowrap"><span class="acoes">${avisoPago(a) ? `<button class="btn sm" data-aviso-ok="${a.id}">Registrar pedido</button>` : ''}<button class="btn ghost sm" data-aviso-x="${a.id}">Dispensar</button></span></td></tr>`;
    }).join('')}
    </tbody></table></div></div>`;

export function bindAvisos(v, avisos) {
  bindAcoes(v);
  v.querySelectorAll('[data-aviso-ok]').forEach(b => b.onclick = async () => {
    b.disabled = true;
    const { data: pid, error } = await sb.rpc('central_aviso_para_pedido', { p_aviso: b.dataset.avisoOk });
    if (error) { b.disabled = false; return erro(error); }
    toast('Pedido registrado e recebimento lançado no caixa. Defina o atendimento.', 4000); await renderView(); formPedido(pid);
  });
  v.querySelectorAll('[data-aviso-x]').forEach(b => b.onclick = async () => {
    const a = avisos.find(x => x.id === b.dataset.avisoX);
    if (!await confirmar(`Dispensar o aviso do pedido ${a.site_ref || ''} de ${a.cliente_nome || 'cliente'}? Ele some da Central (o pedido no site não muda).`)) return;
    const { error } = await sb.from('central_avisos_site').delete().eq('id', a.id);
    if (error) return erro(error);
    toast('Aviso dispensado'); renderView();
  });
}

// ---------- envio ----------
export const TRANSPORTADORAS = ['Correios PAC', 'Correios SEDEX', 'Correios Mini Envios', 'Jadlog', 'Loggi', 'J&T', 'Motoboy', 'Retirada em mãos', 'Outra'];
const soDigitos = (t) => String(t || '').replace(/\D/g, '');
// número de WhatsApp a partir do contato do cliente (com DDI 55 quando faltar)
export function whatsDe(contato) {
  const d = soDigitos(contato);
  if (d.length < 10 || d.length > 13) return null;
  return d.length <= 11 ? '55' + d : d;
}
export function mensagemEnvio(p) {
  const nome = (p.cliente_nome || '').split(' ')[0];
  const linhas = [
    `Oi${nome ? ' ' + nome : ''}! Seu pedido #${p.numero} da Swamp Chill já está a caminho.`,
    p.transportadora ? `Envio: ${p.transportadora}` : '',
    p.rastreio ? `Código de rastreio: ${p.rastreio}` : '',
    p.prazo_entrega ? `Previsão de entrega: ${dataBR(p.prazo_entrega)}` : '',
    'Qualquer coisa, é só chamar por aqui.',
  ];
  return linhas.filter(Boolean).join('\n');
}
const blocoEnvioHTML = (p) => `
  <div class="grid2" style="grid-template-columns:1.2fr 1.2fr 1fr">
    <div class="field"><label>Envio</label><select name="transportadora"><option value="">—</option>${opts(TRANSPORTADORAS, p.transportadora)}</select></div>
    <div class="field"><label>Código de rastreio</label><input name="rastreio" value="${esc(p.rastreio || '')}" placeholder="Ex.: AB123456789BR" autocapitalize="characters"></div>
    <div class="field"><label>Previsão de entrega</label><input name="prazo_entrega" type="date" value="${p.prazo_entrega || ''}"></div>
  </div>`;
function bindMensagem(el, pegar) {
  const cp = el.querySelector('[data-msg-copiar]'), wa = el.querySelector('[data-msg-wa]');
  if (cp) cp.onclick = async () => { const t = mensagemEnvio(pegar()); try { await navigator.clipboard.writeText(t); toast('Mensagem copiada'); } catch { toast(t, 8000); } };
  if (wa) wa.onclick = () => { const p = pegar(), n = whatsDe(p.cliente_contato); if (!n) return toast('O contato do cliente não parece um telefone'); window.open(`https://wa.me/${n}?text=${encodeURIComponent(mensagemEnvio(p))}`, '_blank', 'noopener'); };
}

// "Marcar enviado": pede envio e rastreio antes de mudar o status
export function formEnvio(p, aoSalvar) {
  openSheet(`${sheetHead('Marcar enviado', `Pedido #${p.numero}${p.cliente_nome ? ' · ' + p.cliente_nome : ''}`)}
    <form id="f">${blocoEnvioHTML(p)}
      <div class="actions"><button type="button" class="btn ghost" data-msg-copiar>Copiar mensagem</button>${whatsDe(p.cliente_contato) ? '<button type="button" class="btn ghost" data-msg-wa>WhatsApp</button>' : ''}<button class="btn" type="submit">Marcar enviado</button></div>
    </form>`, (el) => {
    const f = $('#f', el);
    const atual = () => ({ ...p, transportadora: f.transportadora.value || null, rastreio: f.rastreio.value.trim().toUpperCase() || null, prazo_entrega: f.prazo_entrega.value || null });
    bindMensagem(el, atual);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const a = atual(), de = p.status;
      const { error } = await sb.from('central_pedidos').update({ status: 'Enviado', transportadora: a.transportadora, rastreio: a.rastreio, prazo_entrega: a.prazo_entrega, enviado_em: p.enviado_em || hoje() }).eq('id', p.id);
      if (error) return erro(error);
      closeSheet(); renderView(); aoSalvar && aoSalvar();
      toast('Pedido marcado como enviado', 0, desfazer(async () => {
        const r = await sb.from('central_pedidos').update({ status: de }).eq('id', p.id); if (r.error) return erro(r.error); toast('Desfeito'); renderView();
      }));
    };
  });
}

// próximo passo do pedido, para mudar direto da lista
const PROXIMO = { Aberto: 'Pago', Pago: 'Em produção', 'Em produção': 'Enviado', Enviado: 'Entregue' };
const ROTULO_PROX = { Pago: 'Marcar pago', 'Em produção': 'Em produção', Enviado: 'Marcar enviado', Entregue: 'Entregue' };
export const tabelaPedidos = (lista) => `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Pedido</th><th>Situação</th><th class="r">Total</th><th></th></tr></thead><tbody>
  ${lista.map(p => `<tr data-pedido="${p.id}">
      <td><div class="t"><span class="ouro num">#${p.numero}</span> · ${esc(p.cliente_nome || 'Sem nome')}</div>
        <div class="s">${dataBR(p.data)} · ${esc(p.canal)}${p.origem === 'site' ? ' · <span class="ouro">site</span>' : ''}${cupomDe(p) ? ' · ' + tagCupom(cupomDe(p).cupom) : ''}${p.atendimento && p.atendimento !== 'A definir' ? ' · ' + esc(p.atendimento) : p.origem === 'site' ? ' · <span class="erro">atendimento a definir</span>' : ''}${p.status === 'Enviado' && p.prazo_entrega ? ` · <span class="${p.prazo_entrega < hoje() ? 'erro' : ''}">chega ${dataBR(p.prazo_entrega)}${p.prazo_entrega < hoje() ? ' (atrasado?)' : ''}</span>` : ''}</div></td>
      <td>${pillStatus(p.status)}</td><td class="r num">${brl(totalPedido(p))}</td>
      <td class="r" style="width:1%;white-space:nowrap">${PROXIMO[p.status] ? `<button class="btn ghost sm" data-prox="${p.id}" data-de="${esc(p.status)}">${ROTULO_PROX[PROXIMO[p.status]]}</button>` : ''}</td></tr>`).join('')}</tbody></table></div>`;

// muda o status direto da lista, com Desfazer
export function bindProximoStatus(raiz) {
  raiz.querySelectorAll('[data-prox]').forEach(b => b.onclick = async (e) => {
    e.stopPropagation();
    const de = b.dataset.de, para = PROXIMO[de];
    if (para === 'Enviado') {
      const { data: p, error: er } = await sb.from('central_pedidos').select('*').eq('id', b.dataset.prox).single();
      if (er) return erro(er);
      return formEnvio(p);
    }
    b.disabled = true;
    const { error } = await sb.from('central_pedidos').update({ status: para }).eq('id', b.dataset.prox);
    if (error) { b.disabled = false; return erro(error); }
    renderView();
    toast(`Pedido marcado como ${para.toLowerCase()}`, 0, desfazer(async () => {
      const r = await sb.from('central_pedidos').update({ status: de }).eq('id', b.dataset.prox);
      if (r.error) return erro(r.error); toast('Desfeito'); renderView();
    }));
  });
}

export const pedidosPag = { limite: 100 };
export async function viewPedidos(v) {
  const f = state.filtros.pedidos, q = state.busca.toLowerCase();
  // filtra no banco; "Ativos" vem completo, os demais em páginas (busca amplia a página)
  let qr = sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit,descricao)').order('numero', { ascending: false });
  if (f === 'Ativos') qr = qr.not('status', 'in', '(Entregue,Cancelado)');
  else if (f !== 'Todos') qr = qr.eq('status', f);
  const limite = q ? 1000 : pedidosPag.limite;
  if (f !== 'Ativos') qr = qr.limit(limite);
  const [{ data, error }, avisos] = await Promise.all([qr, carregarAvisos()]);
  if (error) throw error;
  const temMais = f !== 'Ativos' && data.length === limite;
  const filtros = ['Ativos', 'Todos', ...STATUS];
  const lista = data.filter(p =>
    (!q || [p.numero, p.cliente_nome, p.cliente_contato, p.canal, ...(p.central_pedido_itens || []).map(x => x.descricao)].join(' ').toLowerCase().includes(q)));
  v.innerHTML = `
    ${pageHead('Site, Instagram, WhatsApp e feiras', 'Pedidos', `<button class="btn primary" id="novo">+ Novo pedido</button>`)}
    ${blocoAvisos(avisos)}
    <div class="toolbar">
      <input class="search" id="busca" placeholder="Buscar nº, cliente, peça…" value="${esc(state.busca)}">
      <div class="chips">${filtros.map(c => `<button class="chip ${c === f ? 'on' : ''}" data-f="${esc(c)}">${esc(c)}</button>`).join('')}</div>
      <span class="count">${lista.length} pedidos · ${brl(lista.filter(p => p.status !== 'Cancelado').reduce((s, p) => s + totalPedido(p), 0))}</span>
    </div>
    <div class="box">${lista.length ? tabelaPedidos(lista) : '<div class="empty">Nenhum pedido aqui.</div>'}
      ${temMais ? '<div style="padding:12px;text-align:center"><button class="btn ghost sm" id="mais-ped">Carregar mais 100</button></div>' : ''}</div>`;
  bindHead(v); bindBusca(v, () => viewPedidos(v)); bindAvisos(v, avisos);
  const mais = $('#mais-ped'); if (mais) mais.onclick = () => { pedidosPag.limite += 100; viewPedidos(v); };
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { state.filtros.pedidos = b.dataset.f; viewPedidos(v); });
  v.querySelectorAll('[data-pedido]').forEach(r => r.onclick = () => formPedido(r.dataset.pedido));
  bindProximoStatus(v);
  $('#novo').onclick = () => formPedido();
  fab(() => formPedido());
}

export const totalPedido = (p) => (p.central_pedido_itens || []).reduce((s, x) => s + Number(x.quantidade) * Number(x.preco_unit), 0) + Number(p.frete || 0) - Number(p.desconto || 0);

export const pillStatus = (s) => `<span class="pill ${s === 'Entregue' ? 'ok' : s === 'Cancelado' ? 'erro' : s === 'Aberto' ? '' : 'ouro'}">${esc(s)}</span>`;

export async function formPedido(id = null) {
  const [ri, rp, rt] = await Promise.all([
    sb.from('central_itens').select('id,nome,cor,tamanho,quantidade,preco_venda,custo_unitario,categoria').order('nome').order('cor').order('tamanho'),
    id ? sb.from('central_pedidos').select('*, central_pedido_itens(*)').eq('id', id).single() : Promise.resolve({ data: null }),
    id ? sb.from('central_trocas').select('*').eq('pedido_id', id).order('data') : Promise.resolve({ data: [] }),
  ]);
  if (ri.error) return erro(ri.error); if (rp.error) return erro(rp.error);
  const itens = ri.data, p = rp.data || { canal: 'Instagram', status: 'Aberto', data: hoje(), frete: 0, desconto: 0, central_pedido_itens: [] };
  let linhas = (p.central_pedido_itens || []).map(x => ({ id: x.id, item_id: x.item_id || '', descricao: x.descricao, quantidade: x.quantidade, preco_unit: x.preco_unit, custo_unit: x.custo_unit }));
  const original = Object.fromEntries((p.central_pedido_itens || []).map(x => [x.id, x]));
  // custo da linha: o gravado na venda, se a peça não mudou; senão o custo atual do item (vem da ficha de custo)
  const custoDe = (l) => { const a = l.id && original[l.id]; if (a && (a.item_id || '') === (l.item_id || '') && a.custo_unit != null) return Number(a.custo_unit); const it = itens.find(i => i.id === l.item_id); return it && it.custo_unitario != null ? Number(it.custo_unitario) : null; };
  if (!linhas.length) linhas.push({ item_id: '', descricao: '', quantidade: 1, preco_unit: '' });
  const vendaveis = itens.filter(i => i.categoria === 'Peça pronta').concat(itens.filter(i => i.categoria !== 'Peça pronta'));
  const optItens = (sel) => `<option value="">Item avulso (sem estoque)</option>` + vendaveis.map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(nomeItem(i))} (${num(i.quantidade)})</option>`).join('');

  const linhaHTML = (l, k) => `<div class="oi" data-k="${k}" data-id="${l.id || ''}">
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
      ${p.origem === 'site' ? `<p class="small" style="margin-top:-4px"><span class="pill ouro">Pedido do site</span> <span class="mute">${esc(p.site_ref || '')} · valores vieram do checkout; ajuste se precisar.</span>${cupomDe(p) ? ' ' + tagCupom(cupomDe(p).cupom, cupomDe(p).dono) : ''}</p>` : ''}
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
      <div class="small" id="lucro" style="text-align:right;margin-top:4px"></div>
      <details class="envio-box" ${p.rastreio || p.transportadora || ['Enviado', 'Entregue'].includes(p.status) ? 'open' : ''}><summary>Envio e rastreio${p.rastreio ? ' · ' + esc(p.rastreio) : ''}</summary>
        ${blocoEnvioHTML(p)}
        <div style="display:flex;gap:8px;flex-wrap:wrap"><button type="button" class="btn ghost sm" data-msg-copiar>Copiar mensagem pro cliente</button><button type="button" class="btn ghost sm" data-msg-wa>Mandar no WhatsApp</button></div>
      </details>
      <div class="field" style="margin-top:12px"><label>Observações</label><textarea name="obs">${esc(p.obs)}</textarea></div>
      <p class="small mute">Peças ligadas a um item do estoque dão baixa automática. Cancelar o pedido devolve ao estoque.</p>
      <div class="actions">${id ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
      ${id ? '<button type="button" class="btn ghost block" id="caixa" style="margin-top:10px">Lançar recebimento no caixa</button>' : ''}
      ${id ? `<div class="trocas">${(rt.data || []).map(t => `<div class="troca"><div><b>${esc(t.tipo)}</b> · ${dataBR(t.data)}${t.motivo ? ' · ' + esc(t.motivo) : ''}
          <div class="small mute">${[t.volta_item_id ? `voltou ${t.volta_qtd} peça(s)${Number(t.volta_estoque) ? ' ao estoque' : ' (sem voltar ao estoque)'}` : (t.volta_descricao ? 'voltou: ' + esc(t.volta_descricao) : ''), t.sai_qtd ? `saiu ${t.sai_qtd} peça(s) nova(s)` : '', Number(t.frete_custo) ? 'frete ' + brl(t.frete_custo) : '', Number(t.reembolso) ? 'reembolso ' + brl(t.reembolso) : ''].filter(Boolean).join(' · ')}</div></div>
          <button type="button" class="btn ghost sm" data-troca-x="${t.id}">Desfazer</button></div>`).join('')}
        <button type="button" class="btn ghost block" id="troca" style="margin-top:10px">Troca / devolução</button></div>` : ''}
    </form>`, (el) => {
    const box = $('#linhas', el);
    bindMensagem(el, () => { const f = $('#f', el); return { ...p, numero: p.numero ?? '', cliente_nome: f.cliente_nome.value, cliente_contato: f.cliente_contato.value, transportadora: f.transportadora.value || null, rastreio: f.rastreio.value.trim().toUpperCase() || null, prazo_entrega: f.prazo_entrega.value || null }; });
    const ler = () => { linhas = [...box.querySelectorAll('.oi')].map(r => ({ id: r.dataset.id || null, item_id: r.querySelector('[data-c=item_id]').value, descricao: r.querySelector('[data-c=descricao]').value, quantidade: r.querySelector('[data-c=quantidade]').value, preco_unit: r.querySelector('[data-c=preco_unit]').value })); };
    const calc = () => {
      ler(); const f = $('#f', el);
      const pecas = linhas.reduce((s, l) => s + (toNum(l.quantidade) || 0) * (toNum(l.preco_unit) || 0), 0), desc = toNum(f.desconto.value) || 0;
      const t = pecas + (toNum(f.frete.value) || 0) - desc; $('#tot', el).textContent = brl(t);
      const comPeca = linhas.filter(l => (toNum(l.quantidade) || 0) > 0 && (l.item_id || l.descricao.trim()));
      const semCusto = comPeca.filter(l => custoDe(l) == null).length;
      const custo = comPeca.reduce((s, l) => s + (toNum(l.quantidade) || 0) * (custoDe(l) || 0), 0), sobra = pecas - desc - custo;
      $('#lucro', el).innerHTML = !comPeca.length || semCusto === comPeca.length ? '<span class="mute">Sem custo cadastrado nas peças: monte a ficha de custo do modelo no Estoque.</span>'
        : `<span class="mute">Custo das peças ${brl(custo)} · </span><b class="${sobra < 0 ? 'erro' : 'ok'}">sobra ${brl(sobra)}</b>${pecas - desc > 0 ? ` <span class="mute">(${num(sobra / (pecas - desc) * 100)}%)</span>` : ''}<span class="mute"> · sem frete e taxas${semCusto ? ` · ${semCusto} peça(s) sem custo` : ''}</span>`;
      return t;
    };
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

    const bt = $('#troca', el); if (bt) bt.onclick = () => formTroca(p, itens);
    el.querySelectorAll('[data-troca-x]').forEach(b => b.onclick = async () => {
      if (!await confirmar('Desfazer esta troca/devolução? O que ela lançou no estoque e no caixa é apagado.', { ok: 'Desfazer', perigo: true })) return;
      const { error } = await sb.rpc('central_excluir_troca', { p_id: b.dataset.trocaX }); if (error) return erro(error);
      toast('Troca desfeita'); renderView(); formPedido(id);
    });
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); ler();
      const d = formData(e.target);
      const validas = linhas.map(l => {
        const it = itens.find(i => i.id === l.item_id);
        return { id: l.id || null, item_id: it ? it.id : null, descricao: it ? nomeItem(it) : l.descricao.trim(), quantidade: toNum(l.quantidade), preco_unit: toNum(l.preco_unit) ?? 0, custo_unit: it ? custoDe(l) : null };
      }).filter(l => l.descricao && l.quantidade > 0);
      if (!validas.length) return toast('Adicione pelo menos uma peça');
      const reg = { data: d.data, canal: d.canal, status: d.status, atendimento: d.atendimento, cliente_nome: d.cliente_nome.trim() || null, cliente_contato: d.cliente_contato.trim() || null,
        frete: toNum(d.frete) ?? 0, desconto: toNum(d.desconto) ?? 0, obs: d.obs.trim() || null,
        transportadora: d.transportadora || null, rastreio: d.rastreio.trim().toUpperCase() || null, prazo_entrega: d.prazo_entrega || null,
        enviado_em: d.status === 'Enviado' || d.status === 'Entregue' ? (p.enviado_em || hoje()) : (p.enviado_em || null) };
      const btn = e.target.querySelector('[type=submit]'); btn.disabled = true;
      try {
        let pid = id;
        if (id) {
          // grava só o que mudou: menos registros no log e o estoque ajusta apenas onde precisa
          const mudPed = {};
          for (const [k, v] of Object.entries(reg)) { const a = p[k]; if (['frete', 'desconto'].includes(k) ? Number(a) !== Number(v) : (a ?? null) !== (v ?? null)) mudPed[k] = v; }
          if (Object.keys(mudPed).length) { const { error } = await sb.from('central_pedidos').update(mudPed).eq('id', id); if (error) throw error; }
          const antigos = Object.fromEntries(p.central_pedido_itens.map(x => [x.id, x]));
          const ficam = new Set(validas.filter(v => v.id).map(v => v.id));
          const remover = Object.keys(antigos).filter(k => !ficam.has(k));
          if (remover.length) { const r = await sb.from('central_pedido_itens').delete().in('id', remover); if (r.error) throw r.error; }
          for (const v of validas.filter(v => v.id && antigos[v.id])) {
            const a = antigos[v.id], mud = {};
            if ((a.item_id || null) !== v.item_id) mud.item_id = v.item_id;
            if (a.descricao !== v.descricao) mud.descricao = v.descricao;
            if (Number(a.quantidade) !== Number(v.quantidade)) mud.quantidade = v.quantidade;
            if (Number(a.preco_unit) !== Number(v.preco_unit)) mud.preco_unit = v.preco_unit;
            if ((a.custo_unit == null ? null : Number(a.custo_unit)) !== v.custo_unit) mud.custo_unit = v.custo_unit;
            if (Object.keys(mud).length) { const r = await sb.from('central_pedido_itens').update(mud).eq('id', v.id); if (r.error) throw r.error; }
          }
          const novos = validas.filter(v => !v.id || !antigos[v.id]).map(({ id: _, ...v }) => ({ ...v, pedido_id: id }));
          if (novos.length) { const r = await sb.from('central_pedido_itens').insert(novos); if (r.error) throw r.error; }
        } else {
          const { data: novo, error } = await sb.from('central_pedidos').insert(reg).select().single(); if (error) throw error;
          pid = novo.id;
          const r2 = await sb.from('central_pedido_itens').insert(validas.map(({ id: _, ...v }) => ({ ...v, pedido_id: pid }))); if (r2.error) throw r2.error;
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

export async function lancarRecebimento(pid) {
  const { data: p, error } = await sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit), central_caixa(id)').eq('id', pid).single();
  if (error) return erro(error);
  if (p.central_caixa?.length && !await confirmar('Esse pedido já tem lançamento no caixa. Lançar outro mesmo assim?')) return;
  formCaixa({ tipo: 'entrada', valor: totalPedido(p), categoria: 'Venda', descricao: `Pedido #${p.numero}${p.cliente_nome ? ' · ' + p.cliente_nome : ''}`, pedido_id: p.id, data: hoje() });
}

// troca ou devolução de um pedido
function formTroca(p, itens) {
  const pecas = (p.central_pedido_itens || []);
  const optEst = (sel) => `<option value="">— peça fora do estoque —</option>` + itens.map(i => `<option value="${i.id}" ${i.id === sel ? 'selected' : ''}>${esc(nomeItem(i))} (${num(i.quantidade)})</option>`).join('');
  const primeira = pecas.find(x => x.item_id);
  let tipo = 'Troca';
  openSheet(`${sheetHead('Troca / devolução', `Pedido #${p.numero}${p.cliente_nome ? ' · ' + p.cliente_nome : ''}`)}
    <form id="f">
      <div class="field"><div class="seg"><button type="button" data-tp="Troca" class="on">Troca</button><button type="button" data-tp="Devolução">Devolução</button></div></div>
      <div class="grid2"><div class="field"><label>Data</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Motivo</label><input name="motivo" placeholder="Ex.: tamanho, defeito, desistência"></div></div>
      <div class="field"><label>Peça que volta</label><select name="volta_item_id">${optEst(primeira?.item_id)}</select>
        <input name="volta_descricao" placeholder="Descreva a peça (se não estiver no estoque)" style="margin-top:6px;${primeira ? 'display:none' : ''}" value="${esc(pecas[0]?.descricao || '')}"></div>
      <div class="grid2"><div class="field"><label>Quantidade</label><input name="volta_qtd" inputmode="numeric" value="1"></div>
        <label class="small" style="display:flex;gap:8px;align-items:center;margin-top:22px"><input type="checkbox" name="volta_estoque" checked style="accent-color:var(--ouro)"> Volta para o estoque (dá para vender de novo)</label></div>
      <div id="bloco-sai"><div class="field"><label>Peça nova que sai</label><select name="sai_item_id">${optEst('')}</select></div>
        <div class="field"><label>Quantidade</label><input name="sai_qtd" inputmode="numeric" value="1"></div></div>
      <div class="grid2"><div class="field"><label>Frete extra pago pela marca (R$)</label><input name="frete_custo" inputmode="decimal" placeholder="0,00"></div>
        <div class="field" id="campo-reemb"><label>Reembolso ao cliente (R$)</label><input name="reembolso" inputmode="decimal" placeholder="0,00"></div></div>
      <p class="small mute" id="explica"></p>
      <div class="actions"><button class="btn" type="submit">Registrar</button></div>
    </form>`, (el) => {
    const f = $('#f', el);
    const pintar = () => {
      el.querySelectorAll('[data-tp]').forEach(b => b.classList.toggle('on', b.dataset.tp === tipo));
      $('#bloco-sai', el).style.display = tipo === 'Troca' ? '' : 'none';
      $('#explica', el).textContent = tipo === 'Troca' ? 'A peça que volta entra no estoque e a nova sai. Frete extra entra no caixa como saída.' : 'A peça volta (ao estoque, se marcado) e o reembolso entra no caixa como saída.';
      f.volta_descricao.style.display = f.volta_item_id.value ? 'none' : '';
    };
    el.querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { tipo = b.dataset.tp; pintar(); });
    f.volta_item_id.onchange = pintar; pintar();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.rpc('central_registrar_troca', { p: {
        pedido_id: p.id, tipo, data: f.data.value, motivo: f.motivo.value.trim() || null,
        volta_item_id: f.volta_item_id.value || null, volta_descricao: f.volta_item_id.value ? null : (f.volta_descricao.value.trim() || null),
        volta_qtd: parseInt(f.volta_qtd.value, 10) || 1, volta_estoque: f.volta_estoque.checked,
        sai_item_id: tipo === 'Troca' ? (f.sai_item_id.value || null) : null, sai_qtd: tipo === 'Troca' ? (parseInt(f.sai_qtd.value, 10) || 0) : 0,
        frete_custo: toNum(f.frete_custo.value) || 0, reembolso: toNum(f.reembolso.value) || 0 } });
      if (error) return erro(error);
      toast(tipo + ' registrada'); renderView(); formPedido(p.id);
    };
  });
}
