import { $, CAT_ENTRADA, CAT_SAIDA, FORMAS, NATUREZAS, RECORRENCIAS, brl, dataBR, erro, esc, fmtIn, hoje, num, sb, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

export const contasState = { filtro: 'Pendentes', tipo: 'Todas' };

export async function viewContas(v) {
  const { data, error } = await sb.from('central_contas').select('*').order('vencimento');
  if (error) throw error;
  const h = hoje(), em7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const pend = data.filter(c => c.status === 'Pendente');
  const vencidas = pend.filter(c => c.vencimento < h);
  const semana = pend.filter(c => c.vencimento >= h && c.vencimento <= em7);
  const soma = (arr, t) => arr.filter(c => c.tipo === t).reduce((s, c) => s + Number(c.valor), 0);
  const { filtro, tipo } = contasState;
  let lista = data.filter(c => tipo === 'Todas' || (tipo === 'A pagar' ? c.tipo === 'pagar' : c.tipo === 'receber'));
  if (filtro === 'Pendentes') lista = lista.filter(c => c.status === 'Pendente');
  if (filtro === 'Vencidas') lista = lista.filter(c => c.status === 'Pendente' && c.vencimento < h);
  if (filtro === 'Pagas') lista = lista.filter(c => c.status === 'Pago').sort((a, b) => (b.pago_em || '').localeCompare(a.pago_em || ''));

  v.innerHTML = `
    ${pageHead('Assinaturas, compras, aluguéis e recebimentos', 'Contas', `<button class="btn ghost" id="nova-r">+ A receber</button><button class="btn primary" id="nova-p">+ A pagar</button>`)}
    <div class="kpis" style="grid-template-columns:repeat(4,1fr)">
      <div class="card kpi"><div class="label">A pagar (pendente)</div><div class="val erro">${brl(soma(pend, 'pagar'))}</div><div class="sub">${pend.filter(c => c.tipo === 'pagar').length} conta(s)</div></div>
      <div class="card kpi"><div class="label">A receber (pendente)</div><div class="val ok">${brl(soma(pend, 'receber'))}</div><div class="sub">${pend.filter(c => c.tipo === 'receber').length} conta(s)</div></div>
      <div class="card kpi"><div class="label">Vencem em 7 dias</div><div class="val">${semana.length}</div><div class="sub">${brl(soma(semana, 'pagar'))} a pagar</div></div>
      <div class="card kpi"><div class="label">Vencidas</div><div class="val ${vencidas.length ? 'erro' : ''}">${vencidas.length}</div><div class="sub">${vencidas.length ? brl(soma(vencidas, 'pagar')) + ' a pagar' : 'nada atrasado'}</div></div>
    </div>
    <div class="toolbar">
      <div class="chips">${['Pendentes', 'Vencidas', 'Pagas', 'Todas'].map(c => `<button class="chip ${c === filtro ? 'on' : ''}" data-f="${c}">${c}</button>`).join('')}</div>
      <div class="chips">${['Todas', 'A pagar', 'A receber'].map(c => `<button class="chip ${c === tipo ? 'on' : ''}" data-t="${c}">${c}</button>`).join('')}</div>
      <span class="count">${lista.length} conta(s)</span>
    </div>
    <div class="box">${lista.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr>
      <th>Vencimento</th><th>Descrição</th><th class="hide-m">Tipo</th><th class="hide-m">Repetição</th><th class="hide-m">Pessoa</th><th>Situação</th><th class="r">Valor</th><th class="hide-m"></th></tr></thead><tbody>
      ${lista.map(c => {
        const venc = c.status === 'Pendente' && c.vencimento < h;
        return `<tr data-conta="${c.id}"><td class="num ${venc ? 'erro' : ''}">${dataBR(c.vencimento)}</td>
          <td><div class="t">${esc(c.descricao)}${c.comprovante_url ? ` <a href="${esc(c.comprovante_url)}" target="_blank" rel="noopener" class="ouro" data-stop>📎</a>` : ''}</div><div class="s">${c.tipo === 'pagar' ? 'A pagar' : 'A receber'}${c.categoria ? ' · ' + esc(c.categoria) : ''}</div></td>
          <td class="hide-m"><span class="pill">${esc(c.natureza)}</span></td><td class="hide-m mute">${esc(c.recorrencia)}</td><td class="hide-m mute">${esc(c.pessoa || '—')}</td>
          <td>${c.status === 'Pago' ? `<span class="pill ok">Pago ${dataBR(c.pago_em).slice(0, 5)}</span>` : venc ? '<span class="pill erro">Vencida</span>' : '<span class="pill">Pendente</span>'}</td>
          <td class="r num ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${c.tipo === 'pagar' ? '−' : '+'}${brl(c.valor)}</td>
          <td class="r hide-m">${c.status === 'Pendente' ? `<button class="btn sm" data-quitar="${c.id}" data-stop>${c.tipo === 'pagar' ? 'Pagar' : 'Recebi'}</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma conta aqui.</div>'}</div>
    <p class="small mute">Ao marcar como paga, o valor entra no Caixa. Se a conta se repete, a próxima já é criada com o novo vencimento.</p>`;
  bindHead(v);
  v.querySelectorAll('[data-f]').forEach(b => b.onclick = () => { contasState.filtro = b.dataset.f; viewContas(v); });
  v.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { contasState.tipo = b.dataset.t; viewContas(v); });
  v.querySelectorAll('[data-quitar]').forEach(b => b.onclick = () => quitarConta(data.find(c => c.id === b.dataset.quitar)));
  v.querySelectorAll('[data-conta]').forEach(r => r.onclick = (e) => { if (e.target.closest('[data-stop]')) return; formConta(data.find(c => c.id === r.dataset.conta)); });
  $('#nova-p').onclick = () => formConta({ tipo: 'pagar' });
  $('#nova-r').onclick = () => formConta({ tipo: 'receber' });
  fab(() => formConta({ tipo: 'pagar' }));
}

export function formConta(c = {}) {
  const editando = !!c.id;
  let tipo = c.tipo || 'pagar';
  openSheet(`${sheetHead(editando ? c.descricao : tipo === 'pagar' ? 'Nova conta a pagar' : 'Nova conta a receber', editando ? (c.status === 'Pago' ? 'Conta paga em ' + dataBR(c.pago_em) : 'Conta pendente') : '')}
    <form id="f">
      <div class="field"><div class="seg"><button type="button" data-t="pagar" class="${tipo === 'pagar' ? 'on' : ''}">A pagar</button><button type="button" data-t="receber" class="${tipo === 'receber' ? 'on' : ''}">A receber</button></div></div>
      <div class="field"><label>Descrição</label><input name="descricao" required value="${esc(c.descricao)}" placeholder="Ex.: Canva, aluguel da prensa, anúncio Instagram"></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div class="field"><label>Tipo de pagamento</label><select name="natureza">${opts(NATUREZAS, c.natureza || 'Compra')}</select></div>
        <div class="field"><label>Valor (R$)</label><input name="valor" inputmode="decimal" required value="${fmtIn(c.valor != null ? Number(c.valor).toFixed(2) : '')}"></div>
        <div class="field"><label>Vencimento</label><input name="vencimento" type="date" required value="${c.vencimento || hoje()}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Repetição</label><select name="recorrencia">${opts(RECORRENCIAS, c.recorrencia || 'Única')}</select></div>
        <div class="field"><label>Categoria no caixa</label><select name="categoria" id="cat"></select></div>
      </div>
      <div class="field"><label>Pessoa / empresa</label><input name="pessoa" value="${esc(c.pessoa)}" list="pessoas2"></div>
      <datalist id="pessoas2"><option>Bruno</option><option>Henrico</option><option>Pedro</option><option>Gubo</option><option>Meta (anúncios)</option></datalist>
      <div class="field"><label>Comprovante / boleto (link do Google Drive)</label><input name="comprovante_url" type="url" value="${esc(c.comprovante_url)}" placeholder="https://drive.google.com/…">
        ${c.comprovante_url ? `<a class="small ouro" href="${esc(c.comprovante_url)}" target="_blank" rel="noopener">Abrir ↗</a>` : ''}</div>
      <div class="field"><label>Observações</label><textarea name="obs">${esc(c.obs)}</textarea></div>
      <div class="actions">${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
      ${editando && c.status === 'Pendente' ? `<button type="button" class="btn ghost block" id="quitar" style="margin-top:10px">${c.tipo === 'pagar' ? 'Marcar como paga' : 'Marcar como recebida'} e lançar no caixa</button>` : ''}
    </form>`, (el) => {
    const setCats = () => { const arr = tipo === 'pagar' ? CAT_SAIDA : CAT_ENTRADA; $('#cat', el).innerHTML = opts(arr, arr.includes(c.categoria) ? c.categoria : (tipo === 'pagar' && c.natureza === 'Assinatura' ? 'Ferramentas / assinaturas' : arr[0])); };
    setCats();
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; el.querySelectorAll('[data-t]').forEach(z => z.classList.toggle('on', z === b)); setCats(); });
    $('#f', el).natureza.onchange = (e) => { if (tipo === 'pagar' && e.target.value === 'Assinatura') { $('#cat', el).value = 'Ferramentas / assinaturas'; if ($('#f', el).recorrencia.value === 'Única') $('#f', el).recorrencia.value = 'Mensal'; } };
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target), valor = toNum(d.valor);
      if (!valor || valor <= 0) return toast('Valor inválido');
      const reg = { tipo, descricao: d.descricao.trim(), natureza: d.natureza, valor, vencimento: d.vencimento, recorrencia: d.recorrencia,
        categoria: d.categoria, pessoa: d.pessoa.trim() || null, comprovante_url: d.comprovante_url.trim() || null, obs: d.obs.trim() || null };
      const r = editando ? await sb.from('central_contas').update(reg).eq('id', c.id) : await sb.from('central_contas').insert(reg);
      if (r.error) return erro(r.error);
      closeSheet(); toast('Conta salva'); renderView();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir a conta "${c.descricao}"?${c.caixa_id ? ' O lançamento no caixa continua; exclua lá se quiser.' : ''} Isso não tem volta.`)) return;
      const { error } = await sb.from('central_contas').delete().eq('id', c.id);
      if (error) return erro(error);
      closeSheet(); toast('Conta excluída'); renderView();
    };
    const q = $('#quitar', el); if (q) q.onclick = () => quitarConta(c);
  }, false, c.id ? 'conta:' + c.id : null);
}

export function quitarConta(c) {
  openSheet(`${sheetHead(c.tipo === 'pagar' ? 'Pagar conta' : 'Receber conta', c.descricao)}
    <div class="card kpi" style="margin-bottom:14px"><div class="label">${esc(c.natureza)} · vence ${dataBR(c.vencimento)}</div><div class="val ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${brl(c.valor)}</div>
      ${c.recorrencia !== 'Única' ? `<div class="sub">${esc(c.recorrencia)}: a próxima será criada automaticamente.</div>` : ''}</div>
    <form id="f">
      <div class="grid2">
        <div class="field"><label>${c.tipo === 'pagar' ? 'Pago em' : 'Recebido em'}</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Forma</label><select name="forma"><option value="">—</option>${opts(FORMAS, '')}</select></div>
      </div>
      <div class="field"><label>Comprovante (link do Google Drive)</label><input name="comp" type="url" value="${esc(c.comprovante_url)}" placeholder="https://drive.google.com/…"></div>
      <div class="actions"><button class="btn" type="submit">Confirmar e lançar no caixa</button></div>
    </form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      const btn = e.target.querySelector('button'); btn.disabled = true;
      const { error } = await sb.rpc('central_quitar_conta', { p_id: c.id, p_data: d.data, p_forma: d.forma || null, p_comprovante: d.comp.trim() || null });
      btn.disabled = false;
      if (error) return erro(error);
      closeSheet(); toast(c.recorrencia !== 'Única' ? 'Lançado no caixa. Próxima conta criada.' : 'Lançado no caixa'); renderView();
    };
  });
}
