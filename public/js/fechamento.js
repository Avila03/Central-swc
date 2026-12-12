// Fechamento do mês: confere o que ficou pendente, fecha e baixa o PDF. Substitui o ritual do Notion.
import { cobrarAssinatura } from './assinaturas.js';
import { formCaixa } from './caixa.js';
import { formConta } from './contas.js';
import { brl, dataBR, dataHoraBR, erro, esc, sb, state, toast } from './core.js';
import { formPedido } from './pedidos.js';
import { carregarCupons, detalheCupom, resumo as resumoCupom } from './cupons.js';
import { irPara } from './rotas.js';
import { closeSheet, confirmar, openSheet, sheetHead } from './ui.js';

const fimDoMes = (mes) => new Date(Date.UTC(+mes.slice(0, 4), +mes.slice(5, 7), 0)).toISOString().slice(0, 10);
export const nomeDoMes = (mes) => (t => t.charAt(0).toUpperCase() + t.slice(1))(new Date(mes + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));

// cada checagem: título, explicação e itens que ainda pedem atenção no mês
export async function checarMes(mes) {
  const ini = mes + '-01', fim = fimDoMes(mes);
  const [semComp, contas, cobs, ass, peds, socs, avisos] = await Promise.all([
    sb.from('central_caixa').select('*').eq('tipo', 'saida').gte('data', ini).lte('data', fim).is('comprovante_url', null).order('data'),
    sb.from('central_contas').select('*').eq('status', 'Pendente').lte('vencimento', fim).order('vencimento'),
    sb.from('central_cobrancas').select('*').neq('status', 'Confirmada').order('vencimento'),
    sb.from('central_assinaturas').select('*').eq('status', 'Ativa').lte('proxima', fim).order('proxima'),
    sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit), central_caixa(id)').lte('data', fim).neq('status', 'Cancelado').order('numero'),
    sb.from('central_socios').select('id,nome,participacao,user_id'),
    sb.from('central_avisos_site').select('id,situacao'),
  ]);
  for (const r of [semComp, contas, cobs, ass, peds, socs, avisos]) if (r.error) throw r.error;
  let comissoes = [];
  try { const cp = await carregarCupons(); comissoes = cp.cupons.map(c => ({ c, r: resumoCupom(c, cp.usos, cp.pagamentos) })).filter(x => x.r.aPagar > 0); } catch { /* sem cupons */ }
  const nome = Object.fromEntries(socs.data.map(s => [s.id, s.nome]));
  const totalPed = (p) => (p.central_pedido_itens || []).reduce((s, x) => s + Number(x.quantidade) * Number(x.preco_unit), 0) + Number(p.frete || 0) - Number(p.desconto || 0);
  return [
    { k: 'comp', t: 'Saídas sem comprovante', d: 'Anexe a foto ou o PDF de cada gasto do mês.',
      itens: semComp.data.map(l => ({ txt: `${dataBR(l.data)} · ${l.descricao || l.categoria}`, v: brl(l.valor), fn: () => formCaixa(l) })) },
    { k: 'contas', t: 'Contas vencidas e não pagas', d: 'Pague, receba ou ajuste a data.',
      itens: contas.data.map(c => ({ txt: `${dataBR(c.vencimento)} · ${c.descricao}`, v: (c.tipo === 'pagar' ? '−' : '+') + brl(c.valor), fn: () => formConta(c) })) },
    { k: 'socios', t: 'Acertos entre sócios em aberto', d: 'Cobranças vencidas até o fim do mês que ainda não foram confirmadas.',
      itens: cobs.data.filter(c => !c.vencimento || c.vencimento <= fim).map(c => ({ txt: `${nome[c.devedor]} → ${nome[c.credor]}${c.parcelas ? ` (${c.parcela}/${c.parcelas})` : ''}${c.status === 'Paga' ? ' · falta confirmar' : ''}`, v: brl(c.valor), fn: () => { closeSheet(); irPara('socios', true); } })) },
    { k: 'ass', t: 'Assinaturas sem lançamento', d: 'Confirme as cobranças que já caíram.',
      itens: ass.data.map(a => ({ txt: `${dataBR(a.proxima)} · ${a.nome}`, v: brl(a.valor), fn: () => cobrarAssinatura(a, socs.data) })) },
    { k: 'receb', t: 'Vendas sem recebimento no caixa', d: 'Pedidos pagos ou entregues que ainda não entraram no caixa.',
      itens: peds.data.filter(p => p.status !== 'Aberto' && !(p.central_caixa || []).length && p.data >= ini).map(p => ({ txt: `#${p.numero} · ${p.cliente_nome || p.canal}`, v: brl(totalPed(p)), fn: () => formPedido(p.id) })) },
    { k: 'peds', t: 'Pedidos ainda em andamento', d: 'Abertos, pagos, em produção ou enviados.',
      itens: peds.data.filter(p => p.status !== 'Entregue').map(p => ({ txt: `#${p.numero} · ${p.status} · ${p.cliente_nome || p.canal}`, v: brl(totalPed(p)), fn: () => formPedido(p.id) })) },
    { k: 'comissao', t: 'Comissões de cupom a pagar', d: 'Pedidos pagos com cupom cuja comissão ainda não foi paga ao dono.',
      itens: comissoes.map(({ c, r }) => ({ txt: `${c.codigo}${c.dono ? ' · ' + c.dono : ''} · ${r.abertos.length} pedido(s)`, v: brl(r.aPagar), fn: () => detalheCupom(c) })) },
    { k: 'avisos', t: 'Avisos do site sem decisão', d: 'Pedidos do site esperando você em Pedidos.',
      itens: avisos.data.map(a => ({ txt: `Aviso · ${a.situacao || 'Pago'}`, v: '', fn: () => { closeSheet(); irPara('pedidos', true); } })) },
  ];
}

export async function formFechamento(mes, fechado, aoFechar) {
  let checks;
  try { checks = await checarMes(mes); } catch (e) { return erro(e); }
  const pend = checks.reduce((s, c) => s + c.itens.length, 0);
  const fns = [];
  openSheet(`${sheetHead(fechado ? 'Mês fechado' : 'Fechar o mês', nomeDoMes(mes))}
    ${fechado ? `<p class="resumo small">Fechado em ${dataHoraBR(fechado.fechado_em)}${fechado.fechado_por_nome ? ' por ' + esc(fechado.fechado_por_nome) : ''} · entradas ${brl(fechado.entradas)} · saídas ${brl(fechado.saidas)} · saldo final ${brl(fechado.saldo_final)}${fechado.pendencias ? ` · ${fechado.pendencias} pendência(s) na hora` : ''}</p>` : ''}
    <p class="small mute" style="margin-top:-4px">${pend ? `Faltam ${pend} coisa(s). Toque num item para resolver; dá para fechar mesmo assim.` : 'Tudo em dia. Pode fechar.'}</p>
    <div class="checks">${checks.map(c => `<details class="check ${c.itens.length ? 'pend' : 'ok'}" ${c.itens.length && c.itens.length <= 6 ? 'open' : ''}>
      <summary><span class="ic">${c.itens.length ? c.itens.length : '✓'}</span><span><b>${c.t}</b><span class="small mute">${c.itens.length ? c.d : 'Em dia'}</span></span></summary>
      ${c.itens.length ? `<div class="check-itens">${c.itens.slice(0, 30).map(i => { fns.push(i.fn); return `<button type="button" class="check-item" data-fn="${fns.length - 1}"><span>${esc(i.txt)}</span><span class="num">${i.v}</span></button>`; }).join('')}
        ${c.itens.length > 30 ? `<div class="small mute" style="padding:6px 10px">e mais ${c.itens.length - 30}…</div>` : ''}</div>` : ''}</details>`).join('')}</div>
    <div class="field" style="margin-top:12px"><label>Observação do fechamento (opcional)</label><textarea id="obs" placeholder="Ex.: comprovante da Gubo de 12/11 pedido ao fornecedor">${esc(fechado?.obs || '')}</textarea></div>
    <div class="actions">${fechado && state.membro?.papel === 'dono' ? '<button type="button" class="btn danger" id="reabrir">Reabrir</button>' : ''}
      <button type="button" class="btn" id="fechar">${fechado ? 'Fechar de novo e baixar PDF' : pend ? `Fechar mesmo assim (${pend})` : 'Fechar mês e baixar PDF'}</button></div>`, (el) => {
    el.querySelectorAll('[data-fn]').forEach(b => b.onclick = () => fns[+b.dataset.fn]());
    el.querySelector('#fechar').onclick = async () => {
      if (pend && !fechado && !await confirmar(`Fechar ${nomeDoMes(mes)} com ${pend} pendência(s)? Elas continuam aparecendo até serem resolvidas.`, { ok: 'Fechar' })) return;
      const { error } = await sb.rpc('central_fechar_mes', { p_mes: mes, p_pendencias: pend, p_obs: el.querySelector('#obs').value.trim() || null });
      if (error) return erro(error);
      closeSheet(); toast(`${nomeDoMes(mes)} fechado`);
      aoFechar && aoFechar(true);
    };
    const re = el.querySelector('#reabrir');
    if (re) re.onclick = async () => {
      if (!await confirmar(`Reabrir ${nomeDoMes(mes)}? O registro do fechamento some; os lançamentos continuam.`, { ok: 'Reabrir', perigo: true })) return;
      const { error } = await sb.from('central_fechamentos').delete().eq('mes', mes);
      if (error) return erro(error);
      closeSheet(); toast('Mês reaberto'); aoFechar && aoFechar(false);
    };
  });
}
