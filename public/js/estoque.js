import { lerCalc } from './calculadora.js';
import { importarCatalogo } from './catalogo.js';
import { $, CATEGORIAS_ITEM, brl, dataBR, erro, esc, fmtIn, hoje, num, sb, state, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { bindBusca, bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

export const nomeItem = (i) => [i.nome, i.cor, i.tamanho].filter(Boolean).join(' · ');

export const ehBaixo = (i) => Number(i.estoque_minimo) > 0 && Number(i.quantidade) <= Number(i.estoque_minimo);

export const ORDEM_TAM = ['PP', 'P', 'M', 'G', 'GG', 'XG', 'XGG', 'Único'];

export const ordTam = (a, b) => { const ia = ORDEM_TAM.indexOf(a), ib = ORDEM_TAM.indexOf(b); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || String(a).localeCompare(String(b)); };

export const TIPO_COLECAO = { 'Espécimes': 'Drop', 'Fixa': 'Coleção fixa' };

export const SEM_COLECAO = 'Peças sem coleção', MATERIAIS = 'Materiais e insumos';

export function grupoDoItem(i) {
  if (i.categoria !== 'Peça pronta') return MATERIAIS;
  return i.colecao || SEM_COLECAO;
}

export function agruparModelos(itens) {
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

export const COR_HEX = { 'preto': '#141414', 'branco': '#f4f1ea', 'verde musgo': '#4b5a2e', 'cinza': '#8b8d8a', 'off-white': '#ece4d0', 'marrom': '#5d4030' };

export const swatch = (c) => `<span class="sw" title="${esc(c)}" style="background:${COR_HEX[String(c).toLowerCase()] || 'var(--oliva)'}"></span>`;

export async function viewEstoque(v) {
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

export async function detalheModelo(chave) {
  const { data, error } = await sb.from('central_itens').select('*').order('nome');
  if (error) return erro(error);
  const m = agruparModelos(data).find(x => x.chave === chave);
  if (!m) { closeSheet(); return renderView(); }
  const { data: fichas } = await sb.from('central_fichas').select('*').eq('chave', chave);
  const ficha = fichas && fichas[0];
  const precos = [...new Set(m.itens.map(i => i.preco_venda).filter(v => v != null).map(Number))];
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
    ${m.categoria === 'Peça pronta' ? blocoFicha(ficha, precos) : ''}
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
    const bf = $('#ficha', el); if (bf) bf.onclick = () => formFicha(m, ficha);
  }, true, 'modelo:' + chave);
}

// ---------- ficha de custo do modelo ----------
const SUGESTAO_FICHA = ['Peça lisa (Gubo ou fornecedor)', 'Estampa (DTF / serigrafia)', 'Aplicação / prensa', 'Embalagem', 'Tag / etiqueta'];

function blocoFicha(ficha, precos) {
  if (!ficha) return `<div class="box ficha vazia"><div class="box-head"><h2>Ficha de custo</h2><button class="btn sm" id="ficha">Montar ficha</button></div>
    <div class="empty" style="padding:14px 18px">Liste o que entra em cada peça (camiseta, estampa, embalagem…). O total vira o custo do modelo e aparece no lucro de cada pedido.</div></div>`;
  const comp = Array.isArray(ficha.componentes) ? ficha.componentes : [];
  const preco = precos.length === 1 ? precos[0] : null, sobra = preco != null ? preco - Number(ficha.total) : null;
  return `<div class="box ficha"><div class="box-head"><h2>Ficha de custo</h2><button class="btn ghost sm" id="ficha">Editar</button></div>
    <div class="tbl-wrap"><table class="tbl"><tbody>${comp.map(c => `<tr style="cursor:default"><td>${esc(c.d)}</td><td class="r num">${brl(c.v)}</td></tr>`).join('')}
      <tr style="cursor:default"><td><b>Custo por peça</b></td><td class="r num"><b class="ouro">${brl(ficha.total)}</b></td></tr>
      ${sobra != null ? `<tr style="cursor:default"><td class="mute">Vendendo a ${brl(preco)}, sobra</td><td class="r num ${sobra < 0 ? 'erro' : 'ok'}">${brl(sobra)} · ${num(preco ? sobra / preco * 100 : 0)}%</td></tr>` : ''}
      ${simulacao(Number(ficha.total), preco)}
    </tbody></table></div></div>`;
}

// simulação de preço com as taxas salvas na Calculadora (Mercado Pago e Gubo) e a margem desejada
function simulacao(custo, preco) {
  const c = lerCalc(), mp = (toNum(c.mp) || 0) / 100, g = (toNum(c.gubo) || 0) / 100, m = (toNum(c.margem) || 0) / 100;
  const linhas = [];
  if (preco != null && (mp || g)) {
    const liq = preco - custo - preco * (mp + g);
    linhas.push(`<tr style="cursor:default"><td class="mute">Depois das taxas (${num((mp + g) * 100)}%)</td><td class="r num ${liq < 0 ? 'erro' : 'ok'}">${brl(liq)} · ${num(preco ? liq / preco * 100 : 0)}%</td></tr>`);
  }
  const div = 1 - mp - g - m;
  if (div > 0 && custo > 0) linhas.push(`<tr style="cursor:default"><td class="mute">Preço para ${num(m * 100)}% de margem${mp || g ? ' com taxas' : ''}</td><td class="r num">${brl(Math.ceil(custo / div) - 0.1)}</td></tr>`);
  return linhas.join('') + (linhas.length ? '' : '') + `<tr style="cursor:default"><td colspan="2" class="small mute">Taxas e margem vêm da Calculadora.</td></tr>`;
}

async function formFicha(m, ficha) {
  const { data: outras } = await sb.from('central_fichas').select('chave,nome,colecao,componentes,total').order('nome');
  let comp = ficha && Array.isArray(ficha.componentes) && ficha.componentes.length ? ficha.componentes.map(c => ({ ...c })) : SUGESTAO_FICHA.map(d => ({ d, v: '' }));
  const copiaveis = (outras || []).filter(f => f.chave !== m.chave);
  const linha = (c, k) => `<div class="fi" data-k="${k}"><input data-c="d" value="${esc(c.d)}" placeholder="Ex.: Estampa DTF costas"><input data-c="v" inputmode="decimal" value="${c.v === '' || c.v == null ? '' : fmtIn(Number(c.v).toFixed(2))}" placeholder="R$"><button type="button" data-rm="${k}" aria-label="Remover">×</button></div>`;
  openSheet(`${sheetHead('Ficha de custo', m.nome)}
    <form id="f">
      ${copiaveis.length ? `<div class="field"><label>Copiar de outro modelo</label><select id="copiar"><option value="">—</option>${copiaveis.map(f => `<option value="${esc(f.chave)}">${esc(f.nome)}${f.colecao ? ' · ' + esc(f.colecao) : ''} (${brl(f.total)})</option>`).join('')}</select></div>` : ''}
      <div class="field"><label>O que entra em cada peça</label><div id="fis">${comp.map(linha).join('')}</div>
        <button type="button" class="btn ghost sm" id="add">+ Linha</button></div>
      <div class="total"><span>Custo por peça</span><span id="tot">R$ 0,00</span></div>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin-top:10px"><input type="checkbox" id="aplicar" checked style="accent-color:var(--ouro)"> Usar esse total como custo das ${m.itens.length} variações do modelo</label>
      <div class="actions">${ficha ? '<button type="button" class="btn danger" id="del">Apagar ficha</button>' : ''}<button class="btn" type="submit">Salvar ficha</button></div>
    </form>`, (el) => {
    const box = $('#fis', el);
    const ler = () => { comp = [...box.querySelectorAll('.fi')].map(r => ({ d: r.querySelector('[data-c=d]').value, v: r.querySelector('[data-c=v]').value })); };
    const tot = () => { ler(); const t = comp.reduce((s, c) => s + (toNum(c.v) || 0), 0); $('#tot', el).textContent = brl(t); return Math.round(t * 100) / 100; };
    const pintar = () => { box.innerHTML = comp.map(linha).join(''); box.querySelectorAll('input').forEach(i => i.oninput = tot); box.querySelectorAll('[data-rm]').forEach(b => b.onclick = () => { ler(); comp.splice(+b.dataset.rm, 1); pintar(); }); tot(); };
    pintar();
    $('#add', el).onclick = () => { ler(); comp.push({ d: '', v: '' }); pintar(); box.querySelector('.fi:last-child input').focus(); };
    const cp = $('#copiar', el);
    if (cp) cp.onchange = () => { const f = copiaveis.find(x => x.chave === cp.value); if (f) { comp = f.componentes.map(c => ({ ...c })); pintar(); } };
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const total = tot();
      const componentes = comp.filter(c => c.d.trim() && toNum(c.v) != null).map(c => ({ d: c.d.trim(), v: toNum(c.v) }));
      if (!componentes.length) return toast('Preencha pelo menos uma linha com valor');
      const reg = { chave: m.chave, nome: m.nome, colecao: m.itens[0].colecao || null, componentes, total };
      const r = ficha ? await sb.from('central_fichas').update(reg).eq('id', ficha.id) : await sb.from('central_fichas').insert(reg);
      if (r.error) return erro(r.error);
      if ($('#aplicar', el).checked) {
        const muda = m.itens.filter(i => Number(i.custo_unitario) !== total).map(i => i.id);
        if (muda.length) { const u = await sb.from('central_itens').update({ custo_unitario: total }).in('id', muda); if (u.error) return erro(u.error); }
      }
      toast('Ficha salva'); renderView(); detalheModelo(m.chave);
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Apagar a ficha de custo de "${m.nome}"? O custo das variações continua como está.`)) return;
      const { error } = await sb.from('central_fichas').delete().eq('id', ficha.id);
      if (error) return erro(error);
      toast('Ficha apagada'); detalheModelo(m.chave);
    };
  });
}

export function formGrade(m, tipo) {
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

export function formModelo(m) {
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
      if (upd.nome) await sb.from('central_fichas').update({ chave: m.grupo + '|' + upd.nome, nome: upd.nome }).eq('chave', m.chave);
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

export async function detalheItem(id) {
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

export function formItem(item = null, copiar = false) {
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

export async function formMovimento(item, tipo) {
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
