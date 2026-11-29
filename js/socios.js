import { $, CAT_SAIDA, brl, dataBR, erro, esc, fmtIn, hoje, num, sb, state, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

const MODOS = [
  ['participacao', 'Pela participação', 'Cada um paga a sua % da sociedade'],
  ['igual', 'Partes iguais', 'Divide igualmente entre os sócios marcados'],
  ['personalizado', 'Personalizado', 'Você define quanto cada um paga'],
  ['especial', 'Especial', 'Quem pagou assume tudo, sem cobrar ninguém'],
];
const STATUS_COB = { Pendente: ['', 'Pendente'], Paga: ['ouro', 'Pago, falta confirmar'], Confirmada: ['ok', 'Confirmado'] };

async function carregar() {
  const [s, r, c] = await Promise.all([
    sb.from('central_socios').select('*').order('participacao', { ascending: false }).order('nome'),
    sb.from('central_rateios').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }),
    sb.from('central_cobrancas').select('*').order('criado_em', { ascending: false }),
  ]);
  for (const x of [s, r, c]) if (x.error) throw x.error;
  return { socios: s.data, rateios: r.data, cobrancas: c.data };
}

export function saldosSocios(socios, rateios, cobrancas) {
  return socios.map(s => {
    const pagouBolso = rateios.filter(r => r.pago_por === s.id).reduce((a, r) => a + Number(r.valor_total), 0);
    const recebeu = cobrancas.filter(c => c.credor === s.id && c.status === 'Confirmada').reduce((a, c) => a + Number(c.valor), 0);
    const pagouOutros = cobrancas.filter(c => c.devedor === s.id && c.status === 'Confirmada').reduce((a, c) => a + Number(c.valor), 0);
    const deve = cobrancas.filter(c => c.devedor === s.id && c.status !== 'Confirmada').reduce((a, c) => a + Number(c.valor), 0);
    const aReceber = cobrancas.filter(c => c.credor === s.id && c.status !== 'Confirmada').reduce((a, c) => a + Number(c.valor), 0);
    return { ...s, aporte: pagouBolso - recebeu + pagouOutros, deve, aReceber };
  });
}
export const meuSocio = (socios) => socios.find(s => s.user_id === state.user?.id) || null;

export async function viewSocios(v) {
  const { socios, rateios, cobrancas } = await carregar();
  const nome = Object.fromEntries(socios.map(s => [s.id, s.nome]));
  const saldos = saldosSocios(socios, rateios, cobrancas);
  const eu = meuSocio(socios);
  const abertas = cobrancas.filter(c => c.status !== 'Confirmada');
  const paraEuConfirmar = eu ? abertas.filter(c => c.credor === eu.id) : [];
  const dono = state.membro.papel === 'dono';
  const somaPart = socios.reduce((a, s) => a + Number(s.participacao), 0);

  v.innerHTML = `
    ${pageHead('Compras pagas do próprio bolso e acertos', 'Sócios', `${dono ? '<button class="btn ghost" id="cfg">Sociedade</button>' : ''}<button class="btn primary" id="novo">+ Compra do próprio bolso</button>`)}
    ${Math.abs(somaPart - 100) > 0.01 ? `<p class="resumo">As participações somam ${num(somaPart)}%. Ajuste em <b>Sociedade</b> pra fechar 100%.</p>` : ''}
    <div class="kpis" style="grid-template-columns:repeat(${Math.min(4, saldos.length)},1fr)">
      ${saldos.map(s => `<div class="card kpi ${eu && eu.id === s.id ? 'gold' : ''}">
        <div class="label">${esc(s.nome)} · ${num(s.participacao)}%${eu && eu.id === s.id ? ' · você' : ''}</div>
        <div class="val" style="font-size:24px">${brl(s.aporte)}</div><div class="sub">aportado (já com os acertos)</div>
        <div class="sub" style="margin-top:6px">${s.deve ? `<span class="erro">deve ${brl(s.deve)}</span>` : 'não deve nada'}${s.aReceber ? ` · <span class="ok">a receber ${brl(s.aReceber)}</span>` : ''}</div></div>`).join('')}
    </div>
    ${paraEuConfirmar.length ? `<div class="alerta" style="cursor:default"><span class="badge">${paraEuConfirmar.length}</span><div><b>Você tem ${paraEuConfirmar.length} pagamento(s) pra confirmar</b><div class="small mute">Confirme só depois de ver o dinheiro na sua conta.</div></div></div>` : ''}
    <div class="box"><div class="box-head"><h2>Cobranças em aberto</h2><span class="small mute">${abertas.length} · ${brl(abertas.reduce((a, c) => a + Number(c.valor), 0))}</span></div>
      ${abertas.length ? tabelaCobrancas(abertas, nome, rateios, eu) : '<div class="empty">Nenhuma cobrança em aberto. Tudo acertado.</div>'}</div>
    <div class="box"><div class="box-head"><h2>Compras divididas</h2></div>
      ${rateios.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Data</th><th>Compra</th><th>Pagou</th><th class="hide-m">Divisão</th><th class="hide-m">Situação</th><th class="r">Total</th></tr></thead><tbody>
      ${rateios.map(r => { const cs = cobrancas.filter(c => c.rateio_id === r.id), ok = cs.filter(c => c.status === 'Confirmada').length;
        return `<tr data-rateio="${r.id}"><td class="num">${dataBR(r.data)}</td><td><div class="t">${esc(r.descricao)}${r.comprovante_url ? ` <a href="${esc(r.comprovante_url)}" target="_blank" rel="noopener" class="ouro" data-stop>📎</a>` : ''}</div><div class="s">${esc(r.categoria)}</div></td>
        <td>${esc(nome[r.pago_por] || '—')}</td><td class="hide-m mute">${esc((MODOS.find(m => m[0] === r.modo) || [])[1] || r.modo)}</td>
        <td class="hide-m">${!cs.length ? '<span class="pill">sem cobrança</span>' : ok === cs.length ? '<span class="pill ok">acertado</span>' : `<span class="pill ouro">${ok}/${cs.length} confirmados</span>`}</td>
        <td class="r num">${brl(r.valor_total)}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="empty">Nenhuma compra dividida ainda. Use <b>+ Compra do próprio bolso</b> ou, no Caixa, abra uma saída e toque em <b>Dividir entre sócios</b>.</div>'}</div>
    <p class="small mute">Como funciona: a compra entra no Caixa como saída e o valor pago do bolso entra como aporte de quem pagou. Cada sócio paga a sua parte direto pra quem pagou e marca <b>Paguei</b>. Só quem recebeu pode <b>Confirmar</b>.</p>`;
  bindHead(v);
  bindCobrancas(v, cobrancas, nome, eu);
  v.querySelectorAll('[data-rateio]').forEach(tr => tr.onclick = (e) => { if (e.target.closest('[data-stop]')) return; detalheRateio(rateios.find(r => r.id === tr.dataset.rateio), socios, cobrancas); });
  $('#novo').onclick = () => formRateio(socios);
  const cfg = $('#cfg'); if (cfg) cfg.onclick = () => formSociedade(socios);
  fab(() => formRateio(socios));
}

function tabelaCobrancas(lista, nome, rateios, eu) {
  const rat = Object.fromEntries(rateios.map(r => [r.id, r]));
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quem deve</th><th>Pra quem</th><th class="hide-m">Compra</th><th>Situação</th><th class="r">Valor</th><th></th></tr></thead><tbody>
  ${lista.map(c => { const [cls, txt] = STATUS_COB[c.status]; const souCredor = eu && eu.id === c.credor;
    return `<tr style="cursor:default"><td class="t">${esc(nome[c.devedor])}</td><td>${esc(nome[c.credor])}</td>
      <td class="hide-m s">${esc(rat[c.rateio_id]?.descricao || '')} · ${dataBR(rat[c.rateio_id]?.data)}</td>
      <td><span class="pill ${cls}">${txt}</span>${c.comprovante_url ? ` <a href="${esc(c.comprovante_url)}" target="_blank" rel="noopener" class="ouro small">comprovante ↗</a>` : ''}</td>
      <td class="r num">${brl(c.valor)}</td>
      <td class="r" style="white-space:nowrap">
        ${c.status === 'Pendente' ? `<button class="btn ghost sm" data-paguei="${c.id}">Paguei</button>` : ''}
        ${c.status !== 'Confirmada' && souCredor ? `<button class="btn sm" data-confirmar="${c.id}">Confirmar recebimento</button>` : ''}
        ${c.status === 'Paga' && !souCredor ? `<span class="small mute">aguardando ${esc(nome[c.credor])}</span>` : ''}
        ${c.status === 'Confirmada' && souCredor ? `<button class="btn ghost sm" data-desfazer="${c.id}">Desfazer</button>` : ''}
      </td></tr>`; }).join('')}
  </tbody></table></div>`;
}

function bindCobrancas(raiz, cobrancas, nome, eu) {
  raiz.querySelectorAll('[data-paguei]').forEach(b => b.onclick = () => {
    const c = cobrancas.find(x => x.id === b.dataset.paguei);
    openSheet(`${sheetHead('Registrar pagamento', `${nome[c.devedor]} → ${nome[c.credor]}`)}
      <div class="card kpi" style="margin-bottom:14px"><div class="label">Valor</div><div class="val">${brl(c.valor)}</div></div>
      <form id="f"><div class="field"><label>Pago em</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Comprovante (link do Google Drive)</label><input name="comp" type="url" placeholder="https://drive.google.com/…"></div>
        <p class="small mute">${esc(nome[c.credor])} recebe o aviso e confirma quando o dinheiro entrar.</p>
        <div class="actions"><button class="btn" type="submit">Marcar como pago</button></div></form>`, (el) => {
      $('#f', el).onsubmit = async (e) => {
        e.preventDefault(); const d = formData(e.target);
        const { error } = await sb.from('central_cobrancas').update({ status: 'Paga', pago_em: d.data, comprovante_url: d.comp.trim() || null }).eq('id', c.id);
        if (error) return erro(error);
        closeSheet(); toast('Pagamento registrado. Falta a confirmação de ' + nome[c.credor]); renderView();
      };
    });
  });
  raiz.querySelectorAll('[data-confirmar]').forEach(b => b.onclick = async () => {
    const c = cobrancas.find(x => x.id === b.dataset.confirmar);
    if (!await confirmar(`Confirmar que você recebeu ${brl(c.valor)} de ${nome[c.devedor]}?`, { ok: 'Recebi' })) return;
    const { error } = await sb.from('central_cobrancas').update({ status: 'Confirmada', pago_em: c.pago_em || hoje() }).eq('id', c.id);
    if (error) return erro(error);
    toast('Recebimento confirmado'); renderView();
  });
  raiz.querySelectorAll('[data-desfazer]').forEach(b => b.onclick = async () => {
    const c = cobrancas.find(x => x.id === b.dataset.desfazer);
    if (!await confirmar(`Desfazer a confirmação de ${brl(c.valor)} de ${nome[c.devedor]}? A cobrança volta a ficar em aberto.`, { ok: 'Desfazer', perigo: true })) return;
    const { error } = await sb.from('central_cobrancas').update({ status: c.comprovante_url ? 'Paga' : 'Pendente' }).eq('id', c.id);
    if (error) return erro(error);
    renderView();
  });
}

// divide em centavos; a sobra do arredondamento fica com quem pagou
function dividir(total, socios, modo, pagador, marcados) {
  const cents = Math.round(total * 100);
  let partes = [];
  if (modo === 'especial') partes = socios.map(s => [s.id, s.id === pagador ? cents : 0]);
  else if (modo === 'participacao') { const soma = socios.reduce((a, s) => a + Number(s.participacao), 0) || 1; partes = socios.map(s => [s.id, Math.floor(cents * Number(s.participacao) / soma)]); }
  else if (modo === 'igual') { const quem = socios.filter(s => marcados.has(s.id)); const n = quem.length || 1; partes = socios.map(s => [s.id, marcados.has(s.id) ? Math.floor(cents / n) : 0]); }
  const resto = cents - partes.reduce((a, [, c]) => a + c, 0);
  return partes.map(([id, c]) => [id, (c + (id === pagador ? resto : 0)) / 100]);
}

export function formRateio(socios, lancamento = null) {
  const eu = meuSocio(socios);
  let modo = 'participacao';
  const marcados = new Set(socios.map(s => s.id));
  const l = lancamento;
  openSheet(`${sheetHead(l ? 'Dividir entre sócios' : 'Compra do próprio bolso', l ? `${l.descricao || l.categoria} · ${brl(l.valor)}` : 'A compra entra no Caixa e a divisão vira cobrança')}
    <form id="f">
      ${l ? '' : `<div class="field"><label>O que foi comprado</label><input name="descricao" required placeholder="Ex.: Hostinger, sacos kraft, anúncio"></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div class="field"><label>Valor (R$)</label><input name="valor" inputmode="decimal" required></div>
        <div class="field"><label>Data</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Categoria</label><select name="categoria">${opts(CAT_SAIDA, 'Outro')}</select></div>
      </div>`}
      <div class="field"><label>Quem pagou</label><select name="pago_por">${socios.map(s => `<option value="${s.id}" ${(eu ? eu.id : socios[0]?.id) === s.id ? 'selected' : ''}>${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="field"><label>Como dividir</label><div class="modos">${MODOS.map(([k, t, d]) => `<button type="button" class="modo ${k === modo ? 'on' : ''}" data-modo="${k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div></div>
      <div class="box" style="margin-bottom:12px"><table class="tbl"><thead><tr><th>Sócio</th><th class="r">Parte</th><th class="r">Valor</th></tr></thead><tbody id="partes"></tbody></table></div>
      <div class="small" id="aviso"></div>
      <div class="field" style="margin-top:12px"><label>Comprovante da compra (link do Google Drive)</label><input name="comp" type="url" value="${esc(l?.comprovante_url || '')}" placeholder="https://drive.google.com/…"></div>
      <div class="actions"><button class="btn" type="submit" id="ok">Salvar e gerar cobranças</button></div>
    </form>`, (el) => {
    const f = $('#f', el), tbody = $('#partes', el), aviso = $('#aviso', el);
    const total = () => l ? Number(l.valor) : (toNum(f.valor.value) || 0);
    const pintar = () => {
      const pag = f.pago_por.value, t = total();
      let partes;
      if (modo === 'personalizado') {
        const atual = Object.fromEntries([...tbody.querySelectorAll('[data-pv]')].map(i => [i.dataset.pv, i.value]));
        tbody.innerHTML = socios.map(s => `<tr style="cursor:default"><td class="t">${esc(s.nome)}${s.id === pag ? ' <span class="pill ouro">pagou</span>' : ''}</td><td class="r mute">—</td>
          <td class="r"><input class="gin" style="width:110px" data-pv="${s.id}" inputmode="decimal" value="${esc(atual[s.id] ?? '')}" placeholder="0,00"></td></tr>`).join('');
        tbody.querySelectorAll('[data-pv]').forEach(i => i.oninput = conferir);
        return conferir();
      }
      partes = dividir(t, socios, modo, pag, marcados);
      tbody.innerHTML = partes.map(([id, val]) => { const s = socios.find(x => x.id === id);
        return `<tr style="cursor:default"><td class="t">${modo === 'igual' ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-mk="${id}" ${marcados.has(id) ? 'checked' : ''} style="accent-color:var(--ouro)">` : ''}${esc(s.nome)}${id === pag ? ' <span class="pill ouro">pagou</span>' : ''}${modo === 'igual' ? '</label>' : ''}</td>
          <td class="r mute">${modo === 'participacao' ? num(s.participacao) + '%' : t ? num(val / t * 100) + '%' : '—'}</td><td class="r num">${brl(val)}</td></tr>`; }).join('');
      tbody.querySelectorAll('[data-mk]').forEach(cb => cb.onchange = () => { cb.checked ? marcados.add(cb.dataset.mk) : marcados.delete(cb.dataset.mk); if (!marcados.size) marcados.add(f.pago_por.value); pintar(); });
      const cobrar = partes.filter(([id, v]) => id !== pag && v > 0);
      aviso.innerHTML = cobrar.length ? `Vai gerar ${cobrar.length} cobrança(s): ${cobrar.map(([id, v]) => `${esc(socios.find(s => s.id === id).nome)} ${brl(v)}`).join(' · ')}` : '<span class="mute">Nenhuma cobrança: quem pagou assume tudo.</span>';
      f._partes = partes;
    };
    const conferir = () => {
      const t = total();
      const partes = socios.map(s => [s.id, toNum(tbody.querySelector(`[data-pv="${s.id}"]`).value) || 0]);
      const soma = Math.round(partes.reduce((a, [, v]) => a + v, 0) * 100) / 100;
      aviso.innerHTML = Math.abs(soma - t) < 0.01 ? `<span class="ok">Fechou: ${brl(soma)}</span>` : `<span class="erro">Soma ${brl(soma)} de ${brl(t)} · ${soma < t ? 'faltam ' + brl(t - soma) : 'passou ' + brl(soma - t)}</span>`;
      f._partes = partes;
    };
    el.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { modo = b.dataset.modo; el.querySelectorAll('[data-modo]').forEach(x => x.classList.toggle('on', x === b)); pintar(); });
    f.pago_por.onchange = pintar;
    if (f.valor) f.valor.oninput = () => modo === 'personalizado' ? conferir() : pintar();
    pintar();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const t = total(); if (!t || t <= 0) return toast('Informe o valor');
      const partes = f._partes || [];
      if (Math.abs(partes.reduce((a, [, v]) => a + v, 0) - t) > 0.009) return toast('A divisão precisa fechar com o total');
      const p = { pago_por: f.pago_por.value, modo, comprovante_url: f.comp.value.trim() || null, partes: partes.map(([socio, valor]) => ({ socio, valor })) };
      if (l) p.caixa_saida_id = l.id;
      else Object.assign(p, { descricao: f.descricao.value.trim(), valor_total: t, data: f.data.value, categoria: f.categoria.value });
      $('#ok', el).disabled = true;
      const { error } = await sb.rpc('central_criar_rateio', { p });
      $('#ok', el).disabled = false;
      if (error) return erro(error);
      closeSheet(); toast('Compra dividida. As cobranças já aparecem em Sócios.'); renderView();
    };
  });
}

function detalheRateio(r, socios, cobrancas) {
  const nome = Object.fromEntries(socios.map(s => [s.id, s.nome]));
  const cs = cobrancas.filter(c => c.rateio_id === r.id);
  openSheet(`${sheetHead(r.descricao, `${dataBR(r.data)} · pago por ${nome[r.pago_por]} · ${brl(r.valor_total)}`)}
    <p class="small mute" style="margin-top:-6px">${esc((MODOS.find(m => m[0] === r.modo) || [])[1] || r.modo)} · ${esc(r.categoria)}${r.comprovante_url ? ` · <a class="ouro" href="${esc(r.comprovante_url)}" target="_blank" rel="noopener">comprovante ↗</a>` : ''}</p>
    <div class="box">${cs.length ? tabelaCobrancas(cs, nome, [r], meuSocio(socios)) : '<div class="empty">Sem cobranças: quem pagou assumiu tudo.</div>'}</div>
    <div class="actions"><button class="btn danger" id="del">Excluir divisão</button></div>`, (el) => {
    bindCobrancas(el, cs, nome, meuSocio(socios));
    $('#del', el).onclick = async () => {
      if (!await confirmar(`Excluir a divisão de "${r.descricao}"? As cobranças e o aporte somem. A compra continua no Caixa.`)) return;
      // mantém a saída no caixa: desliga antes de excluir
      const u = await sb.from('central_rateios').update({ caixa_saida_id: null }).eq('id', r.id); if (u.error) return erro(u.error);
      const { error } = await sb.rpc('central_excluir_rateio', { p_id: r.id });
      if (error) return erro(error);
      closeSheet(); toast('Divisão excluída'); renderView();
    };
  }, true);
}

async function formSociedade(socios) {
  const { data: membros, error } = await sb.from('central_membros').select('user_id,nome,email');
  if (error) return erro(error);
  openSheet(`${sheetHead('Sociedade', 'Participação e conta de cada sócio')}
    <p class="small mute" style="margin-top:-6px">A participação é usada na divisão "Pela participação". Ligue cada sócio à conta dele no painel: só assim ele consegue confirmar os pagamentos que recebe.</p>
    <form id="f">${socios.map(s => `<div class="grid2" style="grid-template-columns:1.2fr 110px 1.6fr;align-items:end">
        <div class="field"><label>Sócio</label><input name="nome_${s.id}" value="${esc(s.nome)}" required></div>
        <div class="field"><label>%</label><input name="p_${s.id}" inputmode="decimal" value="${fmtIn(Number(s.participacao))}"></div>
        <div class="field"><label>Conta no painel</label><select name="u_${s.id}"><option value="">— sem conta ainda —</option>${membros.map(m => `<option value="${m.user_id}" ${m.user_id === s.user_id ? 'selected' : ''}>${esc(m.nome)} · ${esc(m.email)}</option>`).join('')}</select></div>
      </div>`).join('')}
      <div class="small" id="soma"></div>
      <div class="actions"><button class="btn" type="submit">Salvar</button></div></form>`, (el) => {
    const f = $('#f', el);
    const soma = () => { const t = socios.reduce((a, s) => a + (toNum(f['p_' + s.id].value) || 0), 0); $('#soma', el).innerHTML = Math.abs(t - 100) < 0.01 ? '<span class="ok">Total: 100%</span>' : `<span class="erro">Total: ${num(t)}% (precisa somar 100%)</span>`; };
    f.oninput = soma; soma();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const usados = socios.map(s => f['u_' + s.id].value).filter(Boolean);
      if (new Set(usados).size !== usados.length) return toast('Cada conta só pode ficar ligada a um sócio');
      for (const s of socios) {
        const upd = { nome: f['nome_' + s.id].value.trim(), participacao: toNum(f['p_' + s.id].value) || 0, user_id: f['u_' + s.id].value || null };
        if (upd.nome !== s.nome || Number(upd.participacao) !== Number(s.participacao) || upd.user_id !== s.user_id) {
          const { error } = await sb.from('central_socios').update(upd).eq('id', s.id); if (error) return erro(error);
        }
      }
      closeSheet(); toast('Sociedade atualizada'); renderView();
    };
  });
}

// usado pelo Caixa: abrir a divisão a partir de um lançamento de saída
export async function dividirLancamento(l) {
  const { data, error } = await sb.from('central_socios').select('*').order('participacao', { ascending: false }).order('nome');
  if (error) return erro(error);
  formRateio(data, l);
}
