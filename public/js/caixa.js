import { campoComprovante } from './comprovante.js';
import { $, CAT_ENTRADA, CAT_SAIDA, FORMAS, brl, dataBR, erro, esc, fmtIn, hoje, mesAtual, num, sb, state, toNum, toast } from './core.js';
import { barraOrc, blocoOrcamento, formOrcamentos } from './metas.js';
import { irPara } from './rotas.js';
import { renderView } from './shell.js';
import { formGasto } from './gasto.js';
import { bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

export const caixaPag = { limite: 200 };
export async function viewCaixa(v) {
  const f = state.filtros.caixa;
  const limite = caixaPag.limite;
  // carrega só o mês escolhido; em "Tudo", a tabela vem em páginas e os totais só com valor/categoria
  const fimMes = (m) => { const [y, mm] = m.split('-').map(Number); return new Date(y, mm, 0).toLocaleDateString('en-CA'); };
  let q = sb.from('central_caixa').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false });
  q = f === 'Tudo' ? q.limit(limite) : q.gte('data', f + '-01').lte('data', fimMes(f));
  const [{ data, error }, orcR, saldoR, mesesR, totR] = await Promise.all([
    q, sb.from('central_orcamentos').select('*'), sb.rpc('central_saldo'), sb.rpc('central_meses'),
    f === 'Tudo' ? sb.from('central_caixa').select('tipo,valor,categoria') : Promise.resolve({ data: null }),
  ]);
  for (const r of [orcR, saldoR, mesesR, totR]) if (r.error) throw r.error;
  if (error) throw error;
  const meses = [...new Set([mesAtual(), ...(mesesR.data || []).map(m => typeof m === 'string' ? m : Object.values(m)[0])])].sort().reverse();
  const lista = data;
  const base = totR.data || data;
  const ent = base.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const sai = base.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const saldo = Number(saldoR.data) || 0;
  const temMais = f === 'Tudo' && data.length === limite;
  const porCat = {}; base.filter(l => l.tipo === 'saida').forEach(l => porCat[l.categoria] = (porCat[l.categoria] || 0) + Number(l.valor));
  const cats = Object.entries(porCat).sort((a, b) => b[1] - a[1]);
  const nomeMes = (m) => m === 'Tudo' ? 'Tudo' : new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short', year: '2-digit' }).replace('.', '');

  v.innerHTML = `
    ${pageHead('Tudo que entrou e saiu', 'Caixa', `<button class="btn ghost" id="nova-ent">+ Entrada</button><button class="btn primary" id="novo">+ Gasto</button>`)}
    <div class="kpis k3">
      <div class="card gold kpi"><div class="label">Saldo atual</div><div class="val ${saldo < 0 ? 'erro' : ''}">${brl(saldo)}</div></div>
      <div class="card kpi"><div class="label">Entrou · ${nomeMes(f)}</div><div class="val ok">${brl(ent)}</div></div>
      <div class="card kpi"><div class="label">Saiu · ${nomeMes(f)}</div><div class="val erro">${brl(sai)}</div></div>
    </div>
    <div class="toolbar"><div class="chips">${[...meses, 'Tudo'].map(m => `<button class="chip ${m === f ? 'on' : ''}" data-m="${m}">${nomeMes(m)}</button>`).join('')}</div>
      <span class="count">${f === 'Tudo' ? base.length : lista.length} lançamentos${temMais ? ` · mostrando ${lista.length}` : ''}</span></div>
    <div class="box">${lista.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Descrição</th><th class="r">Valor</th></tr></thead><tbody>
        ${lista.map(l => `<tr data-cx="${l.id}"><td class="num mute" style="width:110px">${dataBR(l.data)}</td>
          <td><div class="t">${esc(l.descricao || l.categoria)}${l.comprovante_url ? ` <a href="${esc(l.comprovante_url)}" target="_blank" rel="noopener" class="ouro" title="Abrir comprovante" data-stop>📎</a>` : ''}</div>
            <div class="s">${[l.categoria, l.pessoa].filter(Boolean).map(esc).join(' · ')}</div></td>
          <td class="r num ${l.tipo === 'entrada' ? 'ok' : 'erro'}">${l.tipo === 'entrada' ? '+' : '−'}${brl(l.valor)}</td></tr>`).join('')}
      </tbody></table></div>${temMais ? '<div style="padding:12px;text-align:center"><button class="btn ghost sm" id="mais-cx">Carregar mais 200</button></div>' : ''}` : '<div class="empty">Nenhum lançamento nesse período.</div>'}</div>
    <p class="small mute">Orçamento por categoria, gráficos e resultado por coleção ficam em <a href="#" id="ir-rel" class="ouro">Relatórios</a>.</p>`;
  bindHead(v);
  v.querySelectorAll('[data-m]').forEach(b => b.onclick = () => { state.filtros.caixa = b.dataset.m; viewCaixa(v); });
  v.querySelectorAll('[data-cx]').forEach(r => r.onclick = (e) => { if (e.target.closest('[data-stop]')) return; formCaixa(data.find(l => l.id === r.dataset.cx)); });
  $('#ir-rel').onclick = (e) => { e.preventDefault(); irPara('relatorios'); };
  const mais = $('#mais-cx'); if (mais) mais.onclick = () => { caixaPag.limite += 200; viewCaixa(v); };
  $('#novo').onclick = () => formGasto();
  $('#nova-ent').onclick = () => formCaixa({ tipo: 'entrada', data: hoje() });
  fab(() => formGasto());
}

export function resumoColecoes(data) {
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

export function formCaixa(l = null) {
  const editando = !!(l && l.id);
  const x = l || { tipo: 'saida', data: hoje() };
  let tipo = x.tipo;
  openSheet(`${sheetHead(editando ? 'Editar lançamento' : 'Novo lançamento')}
    <div id="aviso-fechado"></div>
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
      ${campoComprovante('comprovante_url', x.comprovante_url)}
      <div class="actions">${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
    </form>`, (el) => {
    // aviso quando o lançamento é de um mês já fechado (não trava; a mudança fica no log)
    const checarFechado = async (data) => {
      const box = $('#aviso-fechado', el); if (!box || !data) return;
      const { data: fx } = await sb.from('central_fechamentos').select('mes,fechado_em,fechado_por_nome').eq('mes', data.slice(0, 7));
      const f = fx && fx[0];
      box.innerHTML = f ? `<p class="resumo small"><b>Mês já fechado</b> em ${dataBR(String(f.fechado_em).slice(0, 10))}${f.fechado_por_nome ? ' por ' + esc(f.fechado_por_nome) : ''}. Dá para salvar, mas o fechamento e o PDF não mudam sozinhos; feche o mês de novo em Relatórios se precisar.</p>` : '';
    };
    checarFechado(x.data);
    const campoData = el.querySelector('input[name=data]'); if (campoData) campoData.addEventListener('change', () => checarFechado(campoData.value));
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
