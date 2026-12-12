// Relatório de produtos: o que mais vende, tamanhos e cores, sobra por modelo e peças paradas no estoque.
import { $, brl, erro, esc, hoje, num, sb, somarMeses } from './core.js';
import { openSheet, sheetHead } from './ui.js';

const PERIODOS = [['mes', 'Mês do relatório'], ['90', 'Últimos 90 dias'], ['tudo', 'Desde o início']];
const DIAS_PARADA = 60;

// "Camiseta Raiz · Preto · M" -> { modelo, cor, tam }; com item do estoque, usa os campos dele
function partes(linha, itens) {
  const it = linha.item_id && itens.get(linha.item_id);
  if (it) return { modelo: it.nome, cor: it.cor || '—', tam: it.tamanho || '—' };
  const [modelo, cor, tam] = String(linha.descricao || '').split(' · ');
  return { modelo: modelo || 'Avulso', cor: cor || '—', tam: tam || '—' };
}

export async function relatorioProdutos(mes, periodo = 'mes') {
  const ini = periodo === 'mes' ? mes + '-01' : periodo === '90' ? new Date(Date.now() - 90 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : '2000-01-01';
  const fim = periodo === 'mes' ? somarMeses(mes + '-01', 1) : '2999-12-31';
  const [pR, iR, mR] = await Promise.all([
    sb.from('central_pedidos').select('id,data,status,central_pedido_itens(descricao,quantidade,preco_unit,custo_unit,item_id)').neq('status', 'Cancelado').gte('data', ini).lt('data', fim),
    sb.from('central_itens').select('id,nome,cor,tamanho,colecao,categoria,quantidade,custo_unitario,preco_venda,criado_em'),
    sb.from('central_mov_estoque').select('item_id,tipo,criado_em').eq('tipo', 'saida'),
  ]);
  for (const r of [pR, iR, mR]) if (r.error) return erro(r.error);
  const itens = new Map(iR.data.map(i => [i.id, i]));

  const modelos = new Map(), tams = new Map(), cores = new Map();
  let qtdTotal = 0, fat = 0, custoTot = 0, fatComCusto = 0;
  for (const p of pR.data) for (const l of p.central_pedido_itens || []) {
    const q = Number(l.quantidade) || 0, v = q * Number(l.preco_unit || 0), { modelo, cor, tam } = partes(l, itens);
    const m = modelos.get(modelo) || { modelo, qtd: 0, fat: 0, custo: 0, fatComCusto: 0, pedidos: new Set() };
    m.qtd += q; m.fat += v; m.pedidos.add(p.id);
    if (l.custo_unit != null) { m.custo += q * Number(l.custo_unit); m.fatComCusto += v; custoTot += q * Number(l.custo_unit); fatComCusto += v; }
    modelos.set(modelo, m);
    tams.set(tam, (tams.get(tam) || 0) + q); cores.set(cor, (cores.get(cor) || 0) + q);
    qtdTotal += q; fat += v;
  }
  const ranking = [...modelos.values()].sort((a, b) => b.qtd - a.qtd || b.fat - a.fat);
  const ordTam = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG'];
  const listaTam = [...tams.entries()].sort((a, b) => (ordTam.indexOf(a[0]) + 99) % 99 - (ordTam.indexOf(b[0]) + 99) % 99 || b[1] - a[1]);
  const listaCor = [...cores.entries()].sort((a, b) => b[1] - a[1]);

  // paradas: peça pronta com estoque e sem saída há 60+ dias (ou nunca, se cadastrada há 60+ dias)
  const ultimaSaida = new Map();
  mR.data.forEach(m => { if (!ultimaSaida.has(m.item_id) || m.criado_em > ultimaSaida.get(m.item_id)) ultimaSaida.set(m.item_id, m.criado_em); });
  const limite = new Date(Date.now() - DIAS_PARADA * 864e5).toISOString();
  const paradas = iR.data.filter(i => i.categoria === 'Peça pronta' && Number(i.quantidade) > 0 && (ultimaSaida.get(i.id) || i.criado_em || '') < limite)
    .map(i => ({ ...i, desde: ultimaSaida.get(i.id) || null }))
    .sort((a, b) => Number(b.quantidade) * Number(b.custo_unitario || 0) - Number(a.quantidade) * Number(a.custo_unitario || 0));
  const parado = paradas.reduce((s, i) => s + Number(i.quantidade) * Number(i.custo_unitario || 0), 0);
  const barra = (v, max) => `<span class="barra-h"><i style="width:${max ? Math.max(4, v / max * 100) : 0}%"></i></span>`;
  const maxQ = ranking[0]?.qtd || 0, maxT = Math.max(0, ...listaTam.map(x => x[1])), maxC = Math.max(0, ...listaCor.map(x => x[1]));
  const titulo = PERIODOS.find(x => x[0] === periodo)[1];

  openSheet(`${sheetHead('Produtos', periodo === 'mes' ? new Date(mes + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }) : titulo)}
    <div class="chips" style="margin-bottom:14px">${PERIODOS.map(([k, l]) => `<button class="chip ${k === periodo ? 'on' : ''}" data-per="${k}">${l}</button>`).join('')}</div>
    <div class="kpis k4" style="margin-bottom:14px">
      <div class="card gold kpi"><div class="label">Peças vendidas</div><div class="val">${num(qtdTotal)}</div><div class="sub">${pR.data.length} pedido(s)</div></div>
      <div class="card kpi"><div class="label">Faturado em peças</div><div class="val">${brl(fat)}</div><div class="sub">sem frete</div></div>
      <div class="card kpi"><div class="label">Sobra das peças</div><div class="val ${fatComCusto - custoTot < 0 ? 'erro' : ''}">${fatComCusto ? brl(fatComCusto - custoTot) : '—'}</div><div class="sub">${fatComCusto ? num((fatComCusto - custoTot) / fatComCusto * 100) + '% · só peças com custo' : 'monte as fichas de custo'}</div></div>
      <div class="card kpi"><div class="label">Parado no estoque</div><div class="val">${brl(parado)}</div><div class="sub">${paradas.length} variação(ões) sem venda há ${DIAS_PARADA}+ dias</div></div>
    </div>
    <h3 class="sub-h">Mais vendidos</h3>
    ${ranking.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Modelo</th><th class="r">Peças</th><th class="r hide-m">Faturado</th><th class="r">Sobra</th></tr></thead><tbody>
      ${ranking.map(m => `<tr style="cursor:default"><td><div class="t">${esc(m.modelo)}</div>${barra(m.qtd, maxQ)}</td><td class="r num">${num(m.qtd)}</td><td class="r num hide-m">${brl(m.fat)}</td>
        <td class="r num">${m.fatComCusto ? `<span class="${m.fatComCusto - m.custo < 0 ? 'erro' : 'ok'}">${brl(m.fatComCusto - m.custo)}</span><div class="s">${num((m.fatComCusto - m.custo) / m.fatComCusto * 100)}%</div>` : '<span class="mute">sem custo</span>'}</td></tr>`).join('')}
    </tbody></table></div>` : '<div class="empty">Nenhuma venda no período.</div>'}
    ${qtdTotal ? `<div class="cols" style="margin-top:6px">
      <div><h3 class="sub-h">Tamanhos</h3>${listaTam.map(([t, q]) => `<div class="linha-barra"><span>${esc(t)}</span>${barra(q, maxT)}<b class="num">${num(q)}</b><span class="mute small">${num(q / qtdTotal * 100)}%</span></div>`).join('')}</div>
      <div><h3 class="sub-h">Cores</h3>${listaCor.map(([c, q]) => `<div class="linha-barra"><span>${esc(c)}</span>${barra(q, maxC)}<b class="num">${num(q)}</b><span class="mute small">${num(q / qtdTotal * 100)}%</span></div>`).join('')}</div>
    </div>` : ''}
    <h3 class="sub-h">Peças paradas</h3>
    ${paradas.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Peça</th><th class="r">Em estoque</th><th class="r hide-m">Valor a custo</th><th class="r">Última saída</th></tr></thead><tbody>
      ${paradas.slice(0, 40).map(i => `<tr style="cursor:default"><td><div class="t">${esc([i.nome, i.cor, i.tamanho].filter(Boolean).join(' · '))}</div><div class="s">${esc(i.colecao || '')}</div></td>
        <td class="r num">${num(i.quantidade)}</td><td class="r num hide-m">${i.custo_unitario != null ? brl(Number(i.quantidade) * Number(i.custo_unitario)) : '—'}</td>
        <td class="r num mute">${i.desde ? new Date(i.desde).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }).replace('.', '') : 'nunca'}</td></tr>`).join('')}
    </tbody></table></div>` : `<div class="empty">Nenhuma peça parada há mais de ${DIAS_PARADA} dias.</div>`}
    <p class="small mute">Vendas = pedidos não cancelados. A sobra usa o custo gravado em cada peça do pedido (vem da ficha de custo).</p>`, (el) => {
    el.querySelectorAll('[data-per]').forEach(b => b.onclick = () => relatorioProdutos(mes, b.dataset.per));
  }, true, null);
}
