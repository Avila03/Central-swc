import { $, CAT_SAIDA, brl, erro, esc, fmtIn, mesAtual, num, sb, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { closeSheet, formData, openSheet, sheetHead } from './ui.js';

export const barraOrc = (cat, gasto, teto, max = gasto) => {
  const pct = teto ? gasto / teto * 100 : 0;
  const cor = !teto ? '' : pct > 100 ? 'background:var(--erro)' : pct >= 85 ? 'background:#d9a64a' : '';
  return `<div style="margin-bottom:13px"><div style="display:flex;justify-content:space-between;gap:8px" class="small"><span>${esc(cat)}</span>
    <span class="num ${teto && pct > 100 ? 'erro' : ''}">${brl(gasto)}${teto ? ` <span class="mute">de ${brl(teto)}</span>` : ' <span class="mute">sem teto</span>'}</span></div>
    <div class="bar"><i style="width:${teto ? Math.min(100, pct).toFixed(1) : (max ? gasto / max * 100 : 0).toFixed(1)}%;${teto ? cor : 'background:var(--oliva)'}"></i></div>
    ${teto ? `<div class="small ${pct > 100 ? 'erro' : 'mute'}" style="margin-top:3px">${pct > 100 ? 'Passou ' + brl(gasto - teto) : 'Resta ' + brl(teto - gasto)} · ${pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</div>` : ''}</div>`;
};

export function blocoOrcamento(orc, gastosPorCat) {
  const tetos = Object.fromEntries(orc.map(o => [o.categoria, Number(o.valor)]));
  const cats = [...new Set([...orc.map(o => o.categoria), ...Object.keys(gastosPorCat)])]
    .sort((a, b) => ((gastosPorCat[b] || 0) / (tetos[b] || 1e9)) - ((gastosPorCat[a] || 0) / (tetos[a] || 1e9)) || (gastosPorCat[b] || 0) - (gastosPorCat[a] || 0));
  const max = Math.max(0, ...Object.values(gastosPorCat));
  return cats.length ? `<div style="padding:16px 18px">${cats.map(c => barraOrc(c, gastosPorCat[c] || 0, tetos[c], max)).join('')}</div>`
    : '<div class="empty">Sem gastos nem orçamento definidos. Toque em "Definir".</div>';
}

export async function formOrcamentos() {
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

export function metaDoMes(metas, mes, tipo) {
  const m = metas.filter(x => x.tipo === tipo && x.mes <= mes).sort((a, b) => b.mes.localeCompare(a.mes))[0];
  return m ? Number(m.valor) : null;
}

export const barraMeta = (titulo, atual, meta, fmt) => {
  if (!meta) return `<div style="margin-bottom:14px"><div style="display:flex;justify-content:space-between" class="small"><span>${titulo}</span><span class="mute">sem meta</span></div><div class="serif" style="font-size:20px">${fmt(atual)}</div></div>`;
  const pct = atual / meta * 100;
  return `<div style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;gap:8px" class="small"><span>${titulo}</span><span class="num">${pct.toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</span></div>
    <div style="display:flex;align-items:baseline;gap:6px"><span class="serif" style="font-size:22px">${fmt(atual)}</span><span class="small mute">de ${fmt(meta)}</span></div>
    <div class="bar" style="height:8px"><i style="width:${Math.min(100, pct).toFixed(1)}%;${pct >= 100 ? 'background:var(--ok)' : ''}"></i></div>
    <div class="small ${pct >= 100 ? 'ok' : 'mute'}" style="margin-top:3px">${pct >= 100 ? 'Meta batida' : 'Faltam ' + fmt(meta - atual)}</div></div>`;
};

export async function formMetas() {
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
