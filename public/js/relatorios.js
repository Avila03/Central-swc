import { $, brl, dataBR, dataHoraBR, erro, esc, hoje, mesAtual, num, sb, state } from './core.js';
import { ehBaixo } from './estoque.js';
import { mesesAte, serieMensal, svgBarras, svgLinha, svgRosca } from './graficos.js';
import { barraMeta, blocoOrcamento, formMetas, formOrcamentos, metaDoMes } from './metas.js';
import { resumoColecoes } from './caixa.js';
import { totalPedido } from './pedidos.js';
import { bindHead, pageHead } from './ui.js';
import { formFechamento } from './fechamento.js';
import { relatorioProdutos } from './produtos.js';
import { carregarCupons, resumo as resumoCupom } from './cupons.js';

export const relState = { mes: null };

export async function viewRelatorios(v) {
  const mesesR = await sb.rpc('central_meses');
  if (mesesR.error) throw mesesR.error;
  const meses = [...new Set([mesAtual(), ...(mesesR.data || []).map(m => typeof m === 'string' ? m : Object.values(m)[0])])].sort().reverse();
  const mes = relState.mes && meses.includes(relState.mes) ? relState.mes : meses[0];
  const nomeMes = (t => t.charAt(0).toUpperCase() + t.slice(1))(new Date(mes + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }));
  const iniMes = mes + '-01', fimMes = new Date(+mes.slice(0, 4), +mes.slice(5, 7), 0).toLocaleDateString('en-CA');
  // só o mês escolhido + resumos calculados no banco
  const [cxR, peds, itens, contas, orcR, metasR, saldoR, serieR, fechR] = await Promise.all([
    sb.from('central_caixa').select('*').gte('data', iniMes).lte('data', fimMes).order('data'),
    sb.from('central_pedidos').select('*, central_pedido_itens(quantidade,preco_unit,descricao,custo_unit)').gte('data', iniMes).lte('data', fimMes).order('numero'),
    sb.from('central_itens').select('quantidade,custo_unitario,categoria,estoque_minimo'),
    sb.from('central_contas').select('*').gte('vencimento', iniMes).lte('vencimento', fimMes).order('vencimento'),
    sb.from('central_orcamentos').select('*'),
    sb.from('central_metas').select('*'),
    sb.rpc('central_saldo', { p_ate: fimMes }),
    sb.rpc('central_serie', { p_ate: mes, p_n: 6 }),
    sb.from('central_fechamentos').select('*').eq('mes', mes),
  ]);
  const fechado = (fechR.data || [])[0] || null;
  for (const r of [cxR, peds, itens, contas, orcR, metasR, saldoR, serieR, fechR]) if (r.error) throw r.error;
  const cxAll = { data: cxR.data };
  // cupons do site no mês
  let cupM = null;
  try {
    const cp = await carregarCupons();
    const rs = cp.cupons.map(c => ({ c, r: resumoCupom(c, cp.usos, cp.pagamentos, mes) })).filter(x => x.r.meus.length);
    const pagoMes = cp.pagamentos.filter(p => String(p.data).startsWith(mes)).reduce((s, p) => s + Number(p.valor), 0);
    if (rs.length || pagoMes) cupM = { rs, pagoMes, usos: rs.reduce((s, x) => s + x.r.pagos.length, 0), vendido: rs.reduce((s, x) => s + x.r.vendido, 0),
      desc: rs.reduce((s, x) => s + x.r.descontos, 0), gerada: rs.reduce((s, x) => s + x.r.gerada, 0) };
  } catch { /* sem cupons */ }
  const cx = cxR.data;
  const ent = cx.filter(l => l.tipo === 'entrada'), sai = cx.filter(l => l.tipo === 'saida');
  const tE = ent.reduce((s, l) => s + Number(l.valor), 0), tS = sai.reduce((s, l) => s + Number(l.valor), 0);
  const saldoFim = Number(saldoR.data) || 0;
  const agrupa = (arr) => Object.entries(arr.reduce((o, l) => (o[l.categoria] = (o[l.categoria] || 0) + Number(l.valor), o), {})).sort((a, b) => b[1] - a[1]);
  const pm = peds.data.filter(p => p.data.startsWith(mes));
  const pmValidos = pm.filter(p => p.status !== 'Cancelado');
  const pecas = pmValidos.reduce((s, p) => s + (p.central_pedido_itens || []).reduce((a, x) => a + Number(x.quantidade), 0), 0);
  const ult6 = serieR.data.map(x => x.mes), serie = { e: serieR.data.map(x => Number(x.entradas)), sx: serieR.data.map(x => Number(x.saidas)), v: serieR.data.map(x => Number(x.vendas)) };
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
  // custo das peças vendidas (gravado em cada item do pedido, vindo da ficha de custo)
  const linhasV = pmValidos.flatMap(p => p.central_pedido_itens || []);
  const comCusto = linhasV.filter(x => x.custo_unit != null);
  const custoV = comCusto.reduce((s, x) => s + Number(x.quantidade) * Number(x.custo_unit), 0);
  const vendaComCusto = comCusto.reduce((s, x) => s + Number(x.quantidade) * Number(x.preco_unit), 0);
  const porCanal = Object.entries(pmValidos.reduce((o, p) => (o[p.canal] = (o[p.canal] || 0) + totalPedido(p), o), {})).sort((a, b) => b[1] - a[1]);
  const contasMes = contas.data.filter(c => c.vencimento.startsWith(mes));
  const valorEstoque = itens.data.reduce((s, i) => s + Math.max(0, Number(i.quantidade)) * (Number(i.custo_unitario) || 0), 0);
  const tabelaCat = (arr, cls) => arr.length ? `<table class="tbl"><tbody>${arr.map(([c, val]) => `<tr style="cursor:default"><td>${esc(c)}</td><td class="r num ${cls}">${brl(val)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum lançamento.</div>';

  v.innerHTML = `
    <div class="no-print">${pageHead('Fechamento do mês, metas e orçamento', 'Relatórios', `<button class="btn ghost" id="r-metas">Metas</button><button class="btn ghost" id="r-orc">Orçamento</button><button class="btn ghost" id="r-col">Por coleção</button><button class="btn ghost" id="r-prod">Produtos</button><button class="btn ghost" id="pdf">Baixar PDF</button>${fechado ? '<button class="btn ghost" id="fechar">✓ Mês fechado</button>' : '<button class="btn primary" id="fechar">Fechar mês</button>'}`)}
      <div class="toolbar"><div class="chips">${meses.map(m => `<button class="chip ${m === mes ? 'on' : ''}" data-m="${m}">${new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '')}</button>`).join('')}</div>
      <span class="count">O PDF sai pela janela de impressão: escolha "Salvar como PDF".</span></div></div>
    <article class="relatorio">
      <header class="rel-head">
        <img src="/assets/swamp-chill-lettering.webp" alt="Swamp Chill" class="rel-let">
        <div><div class="eyebrow">Fechamento mensal · SWC Central</div><h1>${nomeMes}</h1>
        <div class="small mute">${fechado ? `Mês fechado em ${dataHoraBR(fechado.fechado_em)}${fechado.fechado_por_nome ? ' por ' + esc(fechado.fechado_por_nome) : ''} · ` : 'Mês ainda aberto · '}gerado em ${dataHoraBR(new Date())} por ${esc(state.membro.nome)}</div>${fechado && fechado.obs ? `<div class="small" style="margin-top:4px">${esc(fechado.obs)}</div>` : ''}</div>
      </header>
      <section class="kpis k4">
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
      <section class="box"><div class="box-head"><h2>Vendas</h2><span class="small mute">${pmValidos.length} pedido(s) · ${num(pecas)} peça(s) · ${brl(pmValidos.reduce((s, p) => s + totalPedido(p), 0))}${porCanal.length ? ' · ' + porCanal.map(([c, val]) => `${esc(c)} ${brl(val)}`).join(' · ') : ''}${comCusto.length ? ` · custo das peças ${brl(custoV)} · sobra ${brl(vendaComCusto - custoV)}${comCusto.length < linhasV.length ? ` (só peças com custo)` : ''}` : ''}</span></div>
        ${pm.length ? `<table class="tbl"><thead><tr><th>Nº</th><th>Data</th><th>Cliente</th><th>Canal</th><th>Status</th><th class="r">Total</th></tr></thead><tbody>
        ${pm.map(p => `<tr style="cursor:default"><td class="num">#${p.numero}</td><td class="num">${dataBR(p.data)}</td><td>${esc(p.cliente_nome || '—')}</td><td>${esc(p.canal)}</td><td>${esc(p.status)}</td><td class="r num">${brl(totalPedido(p))}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum pedido no mês.</div>'}</section>
      ${cupM ? `<section class="box"><div class="box-head"><h2>Cupons do site</h2><span class="small mute">${cupM.usos} uso(s) pago(s) · vendido ${brl(cupM.vendido)} · descontos ${brl(cupM.desc)} · comissão gerada ${brl(cupM.gerada)} · paga no mês ${brl(cupM.pagoMes)}</span></div>
        ${cupM.rs.length ? `<table class="tbl"><thead><tr><th>Cupom</th><th>Dono</th><th class="r">Usos</th><th class="r">Vendido</th><th class="r">Descontos</th><th class="r">Comissão</th></tr></thead><tbody>
        ${cupM.rs.map(({ c, r }) => `<tr style="cursor:default"><td class="num">${esc(c.codigo)}</td><td>${esc(c.dono || '—')}</td><td class="r num">${r.pagos.length}</td><td class="r num">${brl(r.vendido)}</td><td class="r num">${brl(r.descontos)}</td><td class="r num">${brl(r.gerada)}</td></tr>`).join('')}</tbody></table>` : '<div class="empty">Nenhum uso no mês.</div>'}</section>` : ''}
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
  $('#r-metas').onclick = () => formMetas();
  $('#r-orc').onclick = () => formOrcamentos();
  $('#r-prod').onclick = () => relatorioProdutos(mes);
  $('#r-col').onclick = async () => { const r = await sb.from('central_caixa').select('tipo,valor,categoria,colecao'); if (r.error) return erro(r.error); resumoColecoes(r.data); };
  const baixarPDF = () => $('#pdf').click();
  $('#fechar').onclick = () => formFechamento(mes, fechado, (fechou) => { relState.mes = mes; viewRelatorios(v).then(() => { if (fechou) setTimeout(baixarPDF, 300); }); });
  $('#pdf').onclick = () => {
    const t = document.title; document.title = `SWC - Fechamento ${mes}`;
    document.body.classList.add('imprimindo'); window.print();
    setTimeout(() => { document.title = t; document.body.classList.remove('imprimindo'); }, 500);
  };
}
