// Cupons do site: cadastro (desconto, dono, comissão), cada uso (em que compra, por quem) e as comissões:
// geradas a cada pedido pago, pagas pela Central (saída no caixa) e o que ainda falta pagar. O dono do cupom não vê nada disso.
import { $, FORMAS, brl, dataBR, dataHoraBR, erro, esc, fmtIn, hoje, sb, toNum, toast } from './core.js';
import { campoComprovante } from './comprovante.js';
import { renderView } from './shell.js';
import { bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

const TIPOS = { percentual: '% nas peças', valor: 'R$ no pedido', frete: 'Frete grátis' };
const COMISSOES = { nenhuma: 'Sem comissão', percentual: '% das peças vendidas', valor: 'R$ por venda' };
const SITUACAO = { paid: 'Pago', production_pending: 'Pago', in_production: 'Em produção', shipped: 'Enviado', delivered: 'Entregue',
  awaiting_payment: 'Aguardando pagamento', cancelled: 'Recusado', failed: 'Recusado', refunded: 'Reembolsado' };
export const cupomState = { mes: 'tudo' };

export const descontoTxt = (c) => c.tipo === 'frete' ? 'Frete grátis' : c.tipo === 'percentual' ? `${Number(c.valor).toLocaleString('pt-BR')}% nas peças` : `${brl(c.valor)} no pedido`;
const comissaoTxt = (c) => c.comissao_tipo === 'percentual' ? `${Number(c.comissao_valor).toLocaleString('pt-BR')}% das peças` : c.comissao_tipo === 'valor' ? `${brl(c.comissao_valor)} por venda` : 'Sem comissão';
const r2 = (v) => Math.round(v * 100) / 100;

// comissão de um uso: só pedido pago gera; base = peças depois do desconto, sem frete
export const comissaoDoUso = (c, u) => !u.pago ? 0 : r2(c.comissao_tipo === 'percentual' ? Math.max(0, u.pecas - u.desconto) * Number(c.comissao_valor || 0) / 100
  : c.comissao_tipo === 'valor' ? Number(c.comissao_valor || 0) : 0);

// resumo de um cupom: usos, vendas e a situação das comissões (geral) + usos do período escolhido
export function resumo(c, usos, pagamentos = [], mes = 'tudo') {
  const todos = usos.filter(u => u.cupom_id === c.id);
  const meus = mes === 'tudo' ? todos : todos.filter(u => (u.em || '').slice(0, 7) === mes || (u.em && new Date(u.em).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7) === mes));
  const pagos = meus.filter(u => u.pago);
  const pagas = pagamentos.filter(p => p.cupom_id === c.id);
  const quitado = new Map(); // ref do pedido -> { data, valor } do pagamento
  pagas.forEach(p => (p.pedidos || []).forEach(x => quitado.set(x.ref, { data: p.data, valor: Number(x.valor) })));
  const abertos = todos.filter(u => u.pago && !quitado.has(u.pedido) && comissaoDoUso(c, u) > 0);
  // pedido que teve comissão paga e depois foi reembolsado/cancelado: o valor volta como crédito
  const estornos = todos.filter(u => !u.pago && u.situacao !== 'awaiting_payment' && quitado.has(u.pedido) && quitado.get(u.pedido).valor > 0);
  const aPagar = r2(abertos.reduce((s, u) => s + comissaoDoUso(c, u), 0) - estornos.reduce((s, u) => s + quitado.get(u.pedido).valor, 0));
  return {
    todos, meus, pagos, quitado, abertos, estornos, aPagar, pagamentos: pagas,
    gerada: r2(pagos.reduce((s, u) => s + comissaoDoUso(c, u), 0)),
    paga: r2(pagas.reduce((s, p) => s + Number(p.valor), 0)),
    pecasLiq: pagos.reduce((s, u) => s + Math.max(0, u.pecas - u.desconto), 0),
    aguardando: meus.filter(u => u.situacao === 'awaiting_payment').length,
    vendido: pagos.reduce((s, u) => s + u.total, 0),
    descontos: pagos.reduce((s, u) => s + u.desconto + u.desconto_frete, 0),
    clientes: new Set(pagos.map(u => u.email)).size
  };
}

export async function carregarCupons() {
  const [c, u, p] = await Promise.all([
    sb.from('central_cupons').select('*').order('criado_em', { ascending: false }),
    sb.rpc('central_cupons_usos'),
    sb.from('central_comissoes').select('*').order('data', { ascending: false }),
  ]);
  if (c.error) throw c.error; if (u.error) throw u.error; if (p.error) throw p.error;
  return { cupons: c.data, usos: u.data || [], pagamentos: p.data || [] };
}

const mesesDe = (usos) => [...new Set([hoje().slice(0, 7), ...usos.filter(u => u.em).map(u => new Date(u.em).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }).slice(0, 7))])].sort().reverse().slice(0, 12);
const rotMes = (m) => m === 'tudo' ? 'Tudo' : new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

export async function viewCupons(v) {
  const { cupons, usos, pagamentos } = await carregarCupons();
  const mes = cupomState.mes;
  const rs = cupons.map(c => ({ c, r: resumo(c, usos, pagamentos, mes) }));
  const tot = rs.reduce((a, { r }) => ({ usos: a.usos + r.pagos.length, vendido: a.vendido + r.vendido, gerada: a.gerada + r.gerada, aPagar: a.aPagar + Math.max(0, r.aPagar), desc: a.desc + r.descontos }),
    { usos: 0, vendido: 0, gerada: 0, aPagar: 0, desc: 0 });
  const periodo = mes === 'tudo' ? 'desde o início' : 'em ' + rotMes(mes);
  v.innerHTML = `
    ${pageHead('Descontos do site, usos e comissões de quem divulga', 'Cupons', '<button class="btn primary" id="novo">+ Cupom</button>')}
    <div class="toolbar"><div class="chips">${['tudo', ...mesesDe(usos)].map(m => `<button class="chip ${m === mes ? 'on' : ''}" data-mes="${m}">${rotMes(m)}</button>`).join('')}</div></div>
    <div class="kpis k4">
      <div class="card gold kpi"><div class="label">Usos (pedidos pagos)</div><div class="val">${tot.usos}</div><div class="sub">${periodo} · ${cupons.filter(c => c.ativo).length} ativo(s)</div></div>
      <div class="card kpi"><div class="label">Vendido com cupom</div><div class="val">${brl(tot.vendido)}</div><div class="sub">descontos dados ${brl(tot.desc)}</div></div>
      <div class="card kpi"><div class="label">Comissão gerada</div><div class="val">${brl(tot.gerada)}</div><div class="sub">${periodo}</div></div>
      <div class="card kpi"><div class="label">Comissão a pagar</div><div class="val ${tot.aPagar > 0 ? 'erro' : ''}">${brl(tot.aPagar)}</div><div class="sub">todos os meses · só a equipe vê</div></div>
    </div>
    <div class="box">${rs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cupom</th><th class="hide-m">Dono</th><th class="r">Usos</th><th class="r hide-m">Vendido</th><th class="r hide-m">Comissão gerada</th><th class="r">A pagar</th></tr></thead><tbody>
      ${rs.map(({ c, r }) => `<tr data-cupom="${c.id}" class="${c.ativo ? '' : 'apagada'}">
        <td><div class="t"><span class="ouro num">${esc(c.codigo)}</span>${c.ativo ? '' : ' <span class="pill">pausado</span>'}</div><div class="s">${esc(descontoTxt(c))}${Number(c.um_por_cliente) ? ' · 1 uso por cliente' : ''}</div></td>
        <td class="hide-m"><div class="t">${esc(c.dono || '—')}</div><div class="s">${esc(comissaoTxt(c))}</div></td>
        <td class="r num">${r.pagos.length}${r.aguardando ? `<div class="s">+${r.aguardando} aguardando</div>` : ''}</td>
        <td class="r num hide-m">${brl(r.vendido)}</td><td class="r num hide-m">${c.comissao_tipo === 'nenhuma' ? '—' : brl(r.gerada)}</td>
        <td class="r num ${r.aPagar > 0 ? 'erro' : ''}">${c.comissao_tipo === 'nenhuma' && !r.pagamentos.length ? '—' : brl(r.aPagar)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Nenhum cupom ainda. Crie o primeiro e mande o link do site com o cupom para quem vai divulgar.</div>'}</div>
    <p class="small mute">Cupom é só do site: o cliente digita o código no checkout ou entra pelo link <b>swampchill.com.br/?cupom=CÓDIGO</b>. A comissão nasce quando o pedido é pago (peças depois do desconto, sem frete); se o pedido for reembolsado depois de a comissão ser paga, o valor volta como crédito no próximo pagamento.</p>`;
  bindHead(v);
  v.querySelectorAll('[data-mes]').forEach(b => b.onclick = () => { cupomState.mes = b.dataset.mes; viewCupons(v); });
  v.querySelectorAll('[data-cupom]').forEach(r => r.onclick = () => detalheCupom(cupons.find(x => x.id === r.dataset.cupom)));
  $('#novo').onclick = () => formCupom(null);
  fab(() => formCupom(null));
}

export async function detalheCupom(c) {
  let dados; try { dados = await carregarCupons(); } catch (e) { return erro(e); }
  c = dados.cupons.find(x => x.id === c.id) || c;
  const mes = cupomState.mes, r = resumo(c, dados.usos, dados.pagamentos, mes);
  const porCliente = new Map();
  for (const u of r.meus) {
    const k = u.email || u.cpf || u.pedido;
    const x = porCliente.get(k) || { nome: u.cliente, email: u.email, conta: u.tem_conta, pagos: 0, total: 0 };
    if (u.pago) { x.pagos++; x.total += u.total; }
    porCliente.set(k, x);
  }
  const clientes = [...porCliente.values()].sort((a, b) => b.pagos - a.pagos || b.total - a.total);
  const link = `https://swampchill.com.br/?cupom=${encodeURIComponent(c.codigo)}`;
  const temComissao = c.comissao_tipo !== 'nenhuma' || r.pagamentos.length;
  const situacaoCom = (u) => {
    const q = r.quitado.get(u.pedido);
    if (q && !u.pago && u.situacao !== 'awaiting_payment') return `<span class="pill erro">estornar ${brl(q.valor)}</span>`;
    if (q) return `<span class="pill ok">paga ${dataBR(q.data)}</span>`;
    if (!u.pago) return '<span class="mute">—</span>';
    return comissaoDoUso(c, u) > 0 ? '<span class="pill ouro">a pagar</span>' : '<span class="mute">—</span>';
  };
  openSheet(`${sheetHead(c.codigo, `${descontoTxt(c)}${c.dono ? ' · ' + c.dono : ''}${mes !== 'tudo' ? ' · ' + rotMes(mes) : ''}`)}
    <div class="kpis k4" style="margin-bottom:14px">
      <div class="card gold kpi"><div class="label">Usos pagos</div><div class="val">${r.pagos.length}</div><div class="sub">${r.clientes} cliente(s)${r.aguardando ? ` · ${r.aguardando} aguardando` : ''}</div></div>
      <div class="card kpi"><div class="label">Vendido</div><div class="val">${brl(r.vendido)}</div><div class="sub">peças líquidas ${brl(r.pecasLiq)}</div></div>
      <div class="card kpi"><div class="label">Comissão gerada</div><div class="val">${temComissao ? brl(r.gerada) : '—'}</div><div class="sub">${esc(comissaoTxt(c))}</div></div>
      <div class="card kpi"><div class="label">A pagar agora</div><div class="val ${r.aPagar > 0 ? 'erro' : ''}">${temComissao ? brl(r.aPagar) : '—'}</div><div class="sub">já pago ${brl(r.paga)}</div></div>
    </div>
    ${r.aPagar > 0 ? `<button class="btn block" id="pagar" style="margin-bottom:12px">Pagar comissão de ${brl(r.aPagar)}${c.dono ? ' para ' + esc(c.dono) : ''}</button>` : ''}
    <div class="resumo small">Link para divulgar: <b class="num">${esc(link)}</b> <button type="button" class="btn ghost sm" id="copiar">Copiar</button></div>
    <h3 class="sub-h">Compras com o cupom${mes !== 'tudo' ? ' · ' + rotMes(mes) : ''}</h3>
    ${r.meus.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quando</th><th>Pedido</th><th>Cliente</th><th class="r hide-m">Desconto</th><th class="r">Total</th>${temComissao ? '<th class="r">Comissão</th>' : ''}</tr></thead><tbody>
      ${r.meus.map(u => `<tr style="cursor:default"><td class="num"><div class="t">${u.em ? dataHoraBR(u.em) : '—'}</div><div class="s"><span class="pill ${u.pago ? 'ok' : u.situacao === 'awaiting_payment' ? 'ouro' : 'erro'}">${esc(SITUACAO[u.situacao] || u.situacao)}</span></div></td>
        <td class="ouro num">${esc(u.pedido)}</td><td><div class="t">${esc(u.cliente || '—')}</div><div class="s">${esc(u.email || '')}${u.tem_conta ? ' · tem conta' : ''}</div></td>
        <td class="r num hide-m">${brl(u.desconto + u.desconto_frete)}</td><td class="r num">${brl(u.total)}</td>
        ${temComissao ? `<td class="r num"><div>${u.pago ? brl(comissaoDoUso(c, u)) : '—'}</div><div class="s">${situacaoCom(u)}</div></td>` : ''}</tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Nenhuma compra no período.</div>'}
    ${clientes.length ? `<h3 class="sub-h">Quem usou</h3><div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cliente</th><th>Conta na loja</th><th class="r">Compras pagas</th><th class="r">Total</th></tr></thead><tbody>
      ${clientes.map(x => `<tr style="cursor:default"><td><div class="t">${esc(x.nome || '—')}</div><div class="s">${esc(x.email || '')}</div></td>
        <td>${x.conta ? '<span class="pill ok">tem conta</span>' : '<span class="pill">sem conta</span>'}</td><td class="r num">${x.pagos}</td><td class="r num">${brl(x.total)}</td></tr>`).join('')}
    </tbody></table></div>` : ''}
    ${r.pagamentos.length ? `<h3 class="sub-h">Comissões pagas</h3><div class="tbl-wrap"><table class="tbl"><tbody>
      ${r.pagamentos.map(p => `<tr style="cursor:default"><td class="num">${dataBR(p.data)}</td><td><div class="t">${(p.pedidos || []).length} pedido(s)</div><div class="s">${esc((p.pedidos || []).map(x => x.ref).join(', '))}${p.obs ? ' · ' + esc(p.obs) : ''}</div></td>
        <td class="r num">${brl(p.valor)}${p.comprovante_url ? ` <a class="ouro small" href="${esc(p.comprovante_url)}" target="_blank" rel="noopener">comprovante ↗</a>` : ''}</td>
        <td class="r" style="width:1%"><button class="btn ghost sm" data-desfaz="${p.id}">Desfazer</button></td></tr>`).join('')}
    </tbody></table></div>` : ''}
    <div class="actions" style="margin-top:16px"><button class="btn" id="editar">Editar cupom</button></div>`, (el) => {
    $('#copiar', el).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch { toast(link, 5000); } };
    $('#editar', el).onclick = () => formCupom(c, r.todos.length);
    const pg = $('#pagar', el); if (pg) pg.onclick = () => formPagarComissao(c, r);
    el.querySelectorAll('[data-desfaz]').forEach(b => b.onclick = async () => {
      if (!await confirmar('Desfazer este pagamento de comissão? A saída do caixa também é apagada e os pedidos voltam a ficar "a pagar".', { ok: 'Desfazer', perigo: true })) return;
      const { error } = await sb.rpc('central_excluir_comissao', { p_id: b.dataset.desfaz });
      if (error) return erro(error);
      toast('Pagamento desfeito'); renderView(); detalheCupom(c);
    });
  }, true, null);
}

// escolhe os pedidos que entram no pagamento (todos marcados), com os estornos descontados
function formPagarComissao(c, r) {
  const linhas = [
    ...r.abertos.map(u => ({ ref: u.pedido, txt: `${u.pedido} · ${u.cliente || u.email || ''}`, quando: u.em, valor: comissaoDoUso(c, u) })),
    ...r.estornos.map(u => ({ ref: u.pedido, txt: `${u.pedido} · reembolsado depois de pago`, quando: u.em, valor: -r.quitado.get(u.pedido).valor, estorno: true })),
  ];
  openSheet(`${sheetHead('Pagar comissão', `${c.codigo}${c.dono ? ' · ' + c.dono : ''}`)}
    <form id="f">
      <div class="tbl-wrap box" style="margin-bottom:12px"><table class="tbl"><tbody>
        ${linhas.map((l, k) => `<tr style="cursor:default"><td style="width:1%"><input type="checkbox" data-k="${k}" checked style="accent-color:var(--ouro)"></td>
          <td><div class="t">${esc(l.txt)}</div><div class="s">${l.quando ? dataHoraBR(l.quando) : ''}</div></td><td class="r num ${l.estorno ? 'erro' : ''}">${l.estorno ? '−' + brl(-l.valor) : brl(l.valor)}</td></tr>`).join('')}
      </tbody></table></div>
      <div class="total"><span>Total a pagar</span><span id="tot"></span></div>
      <div class="grid2" style="margin-top:12px">
        <div class="field"><label>Pago em</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Forma</label><select name="forma">${opts(FORMAS, 'Pix')}</select></div>
      </div>
      ${campoComprovante('comp', '')}
      <div class="field"><label>Observação (opcional)</label><input name="obs" placeholder="Ex.: comissão de dezembro"></div>
      <p class="small mute">Entra no caixa como saída em "Comissão / divulgação"${c.dono ? ', em nome de ' + esc(c.dono) : ''}.</p>
      <div class="actions"><button class="btn" type="submit" id="ok">Registrar pagamento</button></div>
    </form>`, (el) => {
    const f = $('#f', el);
    const marcadas = () => linhas.filter((_, k) => f.querySelector(`[data-k="${k}"]`).checked);
    const total = () => r2(marcadas().reduce((s, l) => s + l.valor, 0));
    const pintar = () => { const t = total(); $('#tot', el).textContent = brl(t); $('#ok', el).disabled = !(t > 0); };
    f.querySelectorAll('[data-k]').forEach(cb => cb.onchange = pintar); pintar();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(f), t = total();
      if (!(t > 0)) return toast('O total precisa ser maior que zero');
      const { error } = await sb.rpc('central_pagar_comissao', { p: { cupom_id: c.id, valor: t, data: d.data, forma: d.forma || null, comprovante_url: d.comp || null, obs: d.obs.trim() || null,
        pedidos: marcadas().map(l => ({ ref: l.ref, valor: l.valor })) } });
      if (error) return erro(error);
      toast('Comissão paga e lançada no caixa'); renderView(); detalheCupom(c);
    };
  });
}

function formCupom(c, usado = 0) {
  const editando = !!(c && c.id);
  const x = c || { tipo: 'percentual', comissao_tipo: 'nenhuma', um_por_cliente: 1, ativo: 1 };
  let tipo = x.tipo, ctipo = x.comissao_tipo;
  openSheet(`${sheetHead(editando ? x.codigo : 'Novo cupom', 'Cupons')}
    <form id="f">
      <div class="field"><label>Código</label><input name="codigo" required maxlength="30" value="${esc(x.codigo)}" placeholder="Ex.: BRUNO10" style="text-transform:uppercase" ${editando && usado ? 'readonly' : ''}>
        <small class="mute">Letras, números, - ou _. ${editando && usado ? 'Já foi usado, então o código não muda.' : 'O cliente digita assim no checkout.'}</small></div>
      <div class="field"><label>Desconto</label><div class="seg">${Object.entries(TIPOS).map(([k, t]) => `<button type="button" data-t="${k}" class="${k === tipo ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="field" id="valor-w"><label id="valor-l">Valor</label><input name="valor" inputmode="decimal" value="${fmtIn(x.valor != null ? Number(x.valor) : '')}"></div>
      <div class="grid2">
        <div class="field"><label>Dono do cupom</label><input name="dono" maxlength="120" value="${esc(x.dono)}" placeholder="Quem divulga"></div>
        <div class="field"><label>Contato do dono</label><input name="dono_contato" maxlength="160" value="${esc(x.dono_contato)}" placeholder="@instagram ou WhatsApp"></div>
      </div>
      <div class="field"><label>Comissão do dono</label><div class="seg">${Object.entries(COMISSOES).map(([k, t]) => `<button type="button" data-ct="${k}" class="${k === ctipo ? 'on' : ''}">${t}</button>`).join('')}</div></div>
      <div class="field" id="cval-w"><label id="cval-l">Valor da comissão</label><input name="comissao_valor" inputmode="decimal" value="${fmtIn(x.comissao_valor != null ? Number(x.comissao_valor) : '')}"></div>
      <label class="cupom-check"><input type="checkbox" name="um" ${Number(x.um_por_cliente) ? 'checked' : ''}> 1 uso por cliente (mesmo e-mail, CPF ou conta)</label>
      <label class="cupom-check"><input type="checkbox" name="ativo" ${Number(x.ativo) ? 'checked' : ''}> Ativo (desmarque para pausar)</label>
      <div class="field"><label>Observações</label><textarea name="obs">${esc(x.obs)}</textarea></div>
      <div class="actions">${editando && !usado ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
    </form>`, (el) => {
    const f = $('#f', el);
    const ajustar = () => {
      $('#valor-w', el).hidden = tipo === 'frete';
      $('#valor-l', el).textContent = tipo === 'percentual' ? 'Desconto (%) nas peças' : 'Desconto (R$) no pedido';
      $('#cval-w', el).hidden = ctipo === 'nenhuma';
      $('#cval-l', el).textContent = ctipo === 'percentual' ? 'Comissão (%) sobre as peças pagas' : 'Comissão (R$) por pedido pago';
    };
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; el.querySelectorAll('[data-t]').forEach(z => z.classList.toggle('on', z === b)); ajustar(); });
    el.querySelectorAll('[data-ct]').forEach(b => b.onclick = () => { ctipo = b.dataset.ct; el.querySelectorAll('[data-ct]').forEach(z => z.classList.toggle('on', z === b)); ajustar(); });
    ajustar();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(f);
      const codigo = String(d.codigo || '').trim().toUpperCase();
      if (!/^[A-Z0-9_-]{3,30}$/.test(codigo)) return toast('Código: 3 a 30 letras, números, - ou _');
      const valor = tipo === 'frete' ? null : toNum(d.valor);
      if (tipo !== 'frete' && (!valor || valor <= 0)) return toast('Informe o valor do desconto');
      if (tipo === 'percentual' && valor > 90) return toast('Desconto máximo: 90%');
      const cval = ctipo === 'nenhuma' ? null : toNum(d.comissao_valor);
      if (ctipo !== 'nenhuma' && (!cval || cval <= 0)) return toast('Informe o valor da comissão');
      if (ctipo === 'percentual' && cval > 100) return toast('Comissão máxima: 100%');
      const reg = { codigo, tipo, valor, dono: d.dono.trim() || null, dono_contato: d.dono_contato.trim() || null, comissao_tipo: ctipo, comissao_valor: cval,
        um_por_cliente: f.um.checked ? 1 : 0, ativo: f.ativo.checked ? 1 : 0, obs: d.obs.trim() || null };
      const r = editando ? await sb.from('central_cupons').update(reg).eq('id', x.id) : await sb.from('central_cupons').insert(reg);
      if (r.error) return /Duplicate|duplic|unique/i.test(r.error.message || '') ? toast('Já existe um cupom com esse código') : erro(r.error);
      closeSheet(); toast('Cupom salvo'); renderView();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir o cupom ${x.codigo}? Ele para de funcionar no site na hora.`)) return;
      const { error } = await sb.from('central_cupons').delete().eq('id', x.id);
      if (error) return erro(error);
      closeSheet(); toast('Cupom excluído'); renderView();
    };
  });
}
