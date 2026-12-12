// Cupons do site: cadastro (desconto, dono, comissão) e acompanhamento de cada uso: em que compra, por quem,
// se a pessoa tem conta na loja e quanto o dono do cupom tem a receber. O dono do cupom não vê nada disso.
import { $, brl, dataHoraBR, erro, esc, fmtIn, sb, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { bindHead, closeSheet, confirmar, fab, formData, openSheet, pageHead, sheetHead } from './ui.js';

const TIPOS = { percentual: '% nas peças', valor: 'R$ no pedido', frete: 'Frete grátis' };
const COMISSOES = { nenhuma: 'Sem comissão', percentual: '% das peças vendidas', valor: 'R$ por venda' };
const SITUACAO = { paid: 'Pago', production_pending: 'Pago', in_production: 'Em produção', shipped: 'Enviado', delivered: 'Entregue',
  awaiting_payment: 'Aguardando pagamento', cancelled: 'Recusado', failed: 'Recusado', refunded: 'Reembolsado' };

export const descontoTxt = (c) => c.tipo === 'frete' ? 'Frete grátis' : c.tipo === 'percentual' ? `${Number(c.valor).toLocaleString('pt-BR')}% nas peças` : `${brl(c.valor)} no pedido`;
const comissaoTxt = (c) => c.comissao_tipo === 'percentual' ? `${Number(c.comissao_valor).toLocaleString('pt-BR')}% das peças` : c.comissao_tipo === 'valor' ? `${brl(c.comissao_valor)} por venda` : 'Sem comissão';

// resumo de um cupom a partir dos usos (só pedidos pagos contam como uso)
export function resumo(c, usos) {
  const meus = usos.filter(u => u.cupom_id === c.id);
  const pagos = meus.filter(u => u.pago);
  const pecasLiq = pagos.reduce((s, u) => s + Math.max(0, u.pecas - u.desconto), 0);
  const comissao = c.comissao_tipo === 'percentual' ? pecasLiq * Number(c.comissao_valor || 0) / 100 : c.comissao_tipo === 'valor' ? pagos.length * Number(c.comissao_valor || 0) : 0;
  return {
    meus, pagos, pecasLiq, comissao,
    aguardando: meus.filter(u => u.situacao === 'awaiting_payment').length,
    vendido: pagos.reduce((s, u) => s + u.total, 0),
    descontos: pagos.reduce((s, u) => s + u.desconto + u.desconto_frete, 0),
    clientes: new Set(pagos.map(u => u.email)).size
  };
}

async function carregar() {
  const [c, u] = await Promise.all([sb.from('central_cupons').select('*').order('criado_em', { ascending: false }), sb.rpc('central_cupons_usos')]);
  if (c.error) throw c.error; if (u.error) throw u.error;
  return { cupons: c.data, usos: u.data || [] };
}

export async function viewCupons(v) {
  const { cupons, usos } = await carregar();
  const rs = cupons.map(c => ({ c, r: resumo(c, usos) }));
  const tot = rs.reduce((a, { r }) => ({ usos: a.usos + r.pagos.length, vendido: a.vendido + r.vendido, comissao: a.comissao + r.comissao, desc: a.desc + r.descontos }), { usos: 0, vendido: 0, comissao: 0, desc: 0 });
  v.innerHTML = `
    ${pageHead('Descontos do site e quem vende com eles', 'Cupons', '<button class="btn primary" id="novo">+ Cupom</button>')}
    <div class="kpis k4">
      <div class="card gold kpi"><div class="label">Usos (pedidos pagos)</div><div class="val">${tot.usos}</div><div class="sub">${cupons.filter(c => c.ativo).length} cupom(ns) ativo(s)</div></div>
      <div class="card kpi"><div class="label">Vendido com cupom</div><div class="val">${brl(tot.vendido)}</div><div class="sub">total pago pelos clientes</div></div>
      <div class="card kpi"><div class="label">Descontos dados</div><div class="val">${brl(tot.desc)}</div><div class="sub">peças e frete</div></div>
      <div class="card kpi"><div class="label">Comissões a acertar</div><div class="val">${brl(tot.comissao)}</div><div class="sub">só a equipe vê</div></div>
    </div>
    <div class="box">${rs.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cupom</th><th class="hide-m">Dono</th><th class="r">Usos</th><th class="r hide-m">Vendido</th><th class="r">Comissão</th></tr></thead><tbody>
      ${rs.map(({ c, r }) => `<tr data-cupom="${c.id}" class="${c.ativo ? '' : 'apagada'}">
        <td><div class="t"><span class="ouro num">${esc(c.codigo)}</span>${c.ativo ? '' : ' <span class="pill">pausado</span>'}</div><div class="s">${esc(descontoTxt(c))}${Number(c.um_por_cliente) ? ' · 1 uso por cliente' : ''}</div></td>
        <td class="hide-m"><div class="t">${esc(c.dono || '—')}</div><div class="s">${esc(comissaoTxt(c))}</div></td>
        <td class="r num">${r.pagos.length}${r.aguardando ? `<div class="s">+${r.aguardando} aguardando</div>` : ''}</td>
        <td class="r num hide-m">${brl(r.vendido)}</td><td class="r num">${c.comissao_tipo === 'nenhuma' ? '—' : brl(r.comissao)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="empty">Nenhum cupom ainda. Crie o primeiro e mande o link do site com o cupom para quem vai divulgar.</div>'}</div>
    <p class="small mute">Uso conta quando o pedido é pago. O cliente digita o código no checkout ou entra pelo link <b>swampchill.com.br/?cupom=CÓDIGO</b>, que já deixa o cupom aplicado.</p>`;
  bindHead(v);
  v.querySelectorAll('[data-cupom]').forEach(r => r.onclick = () => { const c = cupons.find(x => x.id === r.dataset.cupom); detalheCupom(c, resumo(c, usos)); });
  $('#novo').onclick = () => formCupom(null);
  fab(() => formCupom(null));
}

function detalheCupom(c, r) {
  const porCliente = new Map();
  for (const u of r.meus) {
    const k = u.email || u.cpf || u.pedido;
    const x = porCliente.get(k) || { nome: u.cliente, email: u.email, cpf: u.cpf, conta: u.tem_conta, pagos: 0, total: 0, ultimo: u.em };
    if (u.pago) { x.pagos++; x.total += u.total; }
    porCliente.set(k, x);
  }
  const clientes = [...porCliente.values()].sort((a, b) => b.pagos - a.pagos || b.total - a.total);
  const link = `https://swampchill.com.br/?cupom=${encodeURIComponent(c.codigo)}`;
  openSheet(`${sheetHead(c.codigo, `${descontoTxt(c)}${c.dono ? ' · ' + c.dono : ''}`)}
    <div class="kpis k3" style="margin-bottom:14px">
      <div class="card gold kpi"><div class="label">Usos pagos</div><div class="val">${r.pagos.length}</div><div class="sub">${r.clientes} cliente(s)${r.aguardando ? ` · ${r.aguardando} aguardando` : ''}</div></div>
      <div class="card kpi"><div class="label">Vendido</div><div class="val">${brl(r.vendido)}</div><div class="sub">peças líquidas ${brl(r.pecasLiq)}</div></div>
      <div class="card kpi"><div class="label">Comissão</div><div class="val">${c.comissao_tipo === 'nenhuma' ? '—' : brl(r.comissao)}</div><div class="sub">${esc(comissaoTxt(c))}</div></div>
    </div>
    <div class="resumo small">Link para divulgar: <b class="num">${esc(link)}</b> <button type="button" class="btn ghost sm" id="copiar">Copiar</button></div>
    <h3 class="sub-h">Contas e clientes que usaram</h3>
    ${clientes.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Cliente</th><th>Conta na loja</th><th class="r">Compras pagas</th><th class="r">Total</th></tr></thead><tbody>
      ${clientes.map(x => `<tr style="cursor:default"><td><div class="t">${esc(x.nome || '—')}</div><div class="s">${esc(x.email || '')}</div></td>
        <td>${x.conta ? '<span class="pill ok">tem conta</span>' : '<span class="pill">sem conta</span>'}</td><td class="r num">${x.pagos}</td><td class="r num">${brl(x.total)}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Ninguém usou ainda.</div>'}
    <h3 class="sub-h">Compras com o cupom</h3>
    ${r.meus.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quando</th><th>Pedido</th><th>Cliente</th><th class="r">Desconto</th><th class="r">Total</th></tr></thead><tbody>
      ${r.meus.map(u => `<tr style="cursor:default"><td class="num"><div class="t">${u.em ? dataHoraBR(u.em) : '—'}</div><div class="s"><span class="pill ${u.pago ? 'ok' : u.situacao === 'awaiting_payment' ? 'ouro' : 'erro'}">${esc(SITUACAO[u.situacao] || u.situacao)}</span></div></td>
        <td class="ouro num">${esc(u.pedido)}</td><td><div class="t">${esc(u.cliente || '—')}</div><div class="s">${esc(u.email || '')}</div></td>
        <td class="r num">${brl(u.desconto + u.desconto_frete)}</td><td class="r num">${brl(u.total)}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Nenhuma compra ainda.</div>'}
    <div class="actions" style="margin-top:16px"><button class="btn" id="editar">Editar cupom</button></div>`, (el) => {
    $('#copiar', el).onclick = async () => { try { await navigator.clipboard.writeText(link); toast('Link copiado'); } catch { toast(link, 5000); } };
    $('#editar', el).onclick = () => formCupom(c, r.meus.length);
  }, true);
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
