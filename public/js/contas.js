import { $, CAT_ENTRADA, CAT_SAIDA, FORMAS, NATUREZAS, PARCELAS, RECORRENCIAS, brl, dataBR, erro, esc, fmtIn, hoje, num, partesIguais, sb, somarMeses, toNum, toast } from './core.js';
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
    ${pageHead('Boletos, parcelas e valores a receber', 'Contas', `<button class="btn ghost" id="nova-r">+ A receber</button><button class="btn primary" id="nova-p">+ A pagar</button>`)}
    <div class="kpis k3">
      <div class="card kpi"><div class="label">A pagar</div><div class="val erro">${brl(soma(pend, 'pagar'))}</div><div class="sub">${pend.filter(c => c.tipo === 'pagar').length} conta(s) pendente(s)</div></div>
      <div class="card kpi"><div class="label">A receber</div><div class="val ok">${brl(soma(pend, 'receber'))}</div><div class="sub">${pend.filter(c => c.tipo === 'receber').length} conta(s)</div></div>
      <div class="card kpi"><div class="label">Atrasadas</div><div class="val ${vencidas.length ? 'erro' : ''}">${vencidas.length}</div><div class="sub">${vencidas.length ? brl(soma(vencidas, 'pagar')) + ' a pagar' : 'nada atrasado'}</div></div>
    </div>
    <div class="toolbar">
      <div class="chips">${['Pendentes', 'Vencidas', 'Pagas', 'Todas'].map(c => `<button class="chip ${c === filtro ? 'on' : ''}" data-f="${c}">${c}</button>`).join('')}</div>
      <div class="chips">${['Todas', 'A pagar', 'A receber'].map(c => `<button class="chip ${c === tipo ? 'on' : ''}" data-t="${c}">${c}</button>`).join('')}</div>
      <span class="count">${lista.length} conta(s)</span>
    </div>
    <div class="box">${lista.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Vence</th><th>Conta</th><th class="r">Valor</th><th></th></tr></thead><tbody>
      ${lista.map(c => {
        const venc = c.status === 'Pendente' && c.vencimento < h;
        return `<tr data-conta="${c.id}"><td class="num ${venc ? 'erro' : 'mute'}" style="width:110px">${dataBR(c.vencimento)}</td>
          <td><div class="t">${esc(c.descricao)}${c.comprovante_url ? ` <a href="${esc(c.comprovante_url)}" target="_blank" rel="noopener" class="ouro" data-stop>📎</a>` : ''}</div>
            <div class="s">${esc(c.natureza)}${c.recorrencia !== 'Única' ? ' · ' + esc(c.recorrencia).toLowerCase() : ''}${c.status === 'Pago' ? ' · <span class="ok">pago ' + dataBR(c.pago_em).slice(0, 5) + '</span>' : venc ? ' · <span class="erro">atrasada</span>' : ''}</div></td>
          <td class="r num ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${c.tipo === 'pagar' ? '−' : '+'}${brl(c.valor)}</td>
          <td class="r" style="width:1%">${c.status === 'Pendente' ? `<button class="btn sm" data-quitar="${c.id}" data-stop>${c.tipo === 'pagar' ? 'Pagar' : 'Recebi'}</button>` : ''}</td></tr>`;
      }).join('')}</tbody></table></div>` : '<div class="empty">Nenhuma conta aqui.</div>'}</div>
    <p class="small mute">Ao marcar como paga, o valor entra no Caixa. Se a conta se repete, a próxima já é criada com o novo vencimento. Assinaturas têm aba própria.</p>`;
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
        <div class="field"><label>${editando ? 'Valor (R$)' : 'Valor total (R$)'}</label><input name="valor" inputmode="decimal" required value="${fmtIn(c.valor != null ? Number(c.valor).toFixed(2) : '')}"></div>
        <div class="field"><label>${editando ? 'Vencimento' : 'Vencimento (1ª)'}</label><input name="vencimento" type="date" required value="${c.vencimento || hoje()}"></div>
      </div>
      ${editando ? (c.parcelas ? `<p class="small mute" style="margin-top:-4px">Parcela ${c.parcela} de ${c.parcelas}.</p>` : '') : `<div class="field"><label>Parcelas</label><select name="parcelas">${PARCELAS.map(n => `<option value="${n}">${n === 1 ? 'À vista (1 conta)' : n + 'x · uma conta por mês'}</option>`).join('')}</select></div>
      <div class="resumo small" id="prev-parc" style="display:none"></div>`}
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
      ${editando && c.grupo_id ? '<button type="button" class="btn ghost block" id="del-grupo" style="margin-top:10px">Excluir esta e as próximas parcelas pendentes</button>' : ''}
      ${editando && c.status === 'Pendente' ? `<button type="button" class="btn ghost block" id="quitar" style="margin-top:10px">${c.tipo === 'pagar' ? 'Marcar como paga' : 'Marcar como recebida'} e lançar no caixa</button>` : ''}
    </form>`, (el) => {
    const setCats = () => { const arr = tipo === 'pagar' ? CAT_SAIDA : CAT_ENTRADA; $('#cat', el).innerHTML = opts(arr, arr.includes(c.categoria) ? c.categoria : (tipo === 'pagar' && c.natureza === 'Assinatura' ? 'Ferramentas / assinaturas' : arr[0])); };
    setCats();
    el.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { tipo = b.dataset.t; el.querySelectorAll('[data-t]').forEach(z => z.classList.toggle('on', z === b)); setCats(); });
    $('#f', el).natureza.onchange = (e) => { if (tipo === 'pagar' && e.target.value === 'Assinatura') { $('#cat', el).value = 'Ferramentas / assinaturas'; if ($('#f', el).recorrencia.value === 'Única') $('#f', el).recorrencia.value = 'Mensal'; } };
    const fm = $('#f', el), prevP = $('#prev-parc', el);
    const prev = () => {
      if (!prevP) return;
      const n = +fm.parcelas.value, v = toNum(fm.valor.value) || 0;
      prevP.style.display = n > 1 ? '' : 'none';
      if (n > 1) { prevP.innerHTML = `${n} contas de ${brl(partesIguais(v, n)[0])}, de ${dataBR(fm.vencimento.value)} a ${dataBR(somarMeses(fm.vencimento.value, n - 1))}.`; fm.recorrencia.value = 'Única'; fm.recorrencia.disabled = true; }
      else fm.recorrencia.disabled = false;
    };
    if (prevP) { fm.parcelas.onchange = prev; fm.valor.addEventListener('input', prev); fm.vencimento.addEventListener('change', prev); }
    fm.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target), valor = toNum(d.valor);
      if (!valor || valor <= 0) return toast('Valor inválido');
      const n = editando ? 1 : (parseInt(d.parcelas, 10) || 1);
      const reg = { tipo, descricao: d.descricao.trim(), natureza: d.natureza, valor, vencimento: d.vencimento, recorrencia: d.recorrencia || 'Única',
        categoria: d.categoria, pessoa: d.pessoa.trim() || null, comprovante_url: d.comprovante_url.trim() || null, obs: d.obs.trim() || null };
      let r;
      if (editando) r = await sb.from('central_contas').update(reg).eq('id', c.id);
      else if (n === 1) r = await sb.from('central_contas').insert(reg);
      else {
        const grupo = crypto.randomUUID();
        r = await sb.from('central_contas').insert(partesIguais(valor, n).map((v, i) => ({ ...reg, recorrencia: 'Única', valor: v,
          descricao: `${reg.descricao} (${i + 1}/${n})`, vencimento: somarMeses(d.vencimento, i), grupo_id: grupo, parcela: i + 1, parcelas: n })));
      }
      if (r.error) return erro(r.error);
      closeSheet(); toast(n > 1 ? `${n} parcelas criadas` : 'Conta salva'); renderView();
    };
    const dg = $('#del-grupo', el);
    if (dg) dg.onclick = async () => {
      const { data: grupo, error: e1 } = await sb.from('central_contas').select('id,parcela,status').eq('grupo_id', c.grupo_id);
      if (e1) return erro(e1);
      const alvo = grupo.filter(x => x.status === 'Pendente' && x.parcela >= c.parcela);
      if (!await confirmar(`Excluir ${alvo.length} parcela(s) pendente(s) de "${c.descricao.replace(/ \(\d+\/\d+\)$/, '')}"? As já pagas continuam. Isso não tem volta.`)) return;
      const { error } = await sb.from('central_contas').delete().in('id', alvo.map(x => x.id));
      if (error) return erro(error);
      closeSheet(); toast('Parcelas excluídas'); renderView();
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
