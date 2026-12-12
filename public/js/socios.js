import { campoComprovante } from './comprovante.js';
import { $, PARCELAS, brl, desfazer, dataBR, erro, esc, fmtIn, hoje, num, partesIguais, sb, state, toNum, toast } from './core.js';
import { NOME_MODO, formGasto } from './gasto.js';
import { renderView } from './shell.js';
import { bindAcoes, bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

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
    // dívida avulsa (sem compra) não é aporte na marca: entra só em "deve" / "a receber"
    const recebeu = cobrancas.filter(c => c.rateio_id && c.credor === s.id && c.status === 'Confirmada').reduce((a, c) => a + Number(c.valor), 0);
    const pagouOutros = cobrancas.filter(c => c.rateio_id && c.devedor === s.id && c.status === 'Confirmada').reduce((a, c) => a + Number(c.valor), 0);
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
  const abertas = cobrancas.filter(c => c.status !== 'Confirmada').sort((a, b) => (a.vencimento || '').localeCompare(b.vencimento || ''));
  const em7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const agora = abertas.filter(c => !c.vencimento || c.vencimento <= em7 || c.status === 'Paga');
  const futuras = abertas.filter(c => !agora.includes(c));
  const paraEuConfirmar = eu ? abertas.filter(c => c.credor === eu.id && c.status === 'Paga') : [];
  const dono = state.membro.papel === 'dono';
  const somaPart = socios.reduce((a, s) => a + Number(s.participacao), 0);

  v.innerHTML = `
    ${pageHead('Quem pagou do próprio bolso e quem deve quanto', 'Entre sócios', `${eu ? '<button class="btn ghost" id="divida">+ Dívida</button>' : ''}<button class="btn primary" id="novo">+ Paguei do bolso</button>`)}
    ${Math.abs(somaPart - 100) > 0.01 ? `<p class="resumo">As participações somam ${num(somaPart)}%. Ajuste em <b>Sociedade</b> pra fechar 100%.</p>` : ''}
    <div class="kpis ${saldos.length === 3 ? 'k3' : saldos.length === 4 ? 'k4' : ''}">
      ${saldos.map(s => `<div class="card kpi ${eu && eu.id === s.id ? 'gold' : ''}">
        <div class="label">${esc(s.nome)} · ${num(s.participacao)}%${eu && eu.id === s.id ? ' · você' : ''}</div>
        <div class="val" style="font-size:24px">${brl(s.aporte)}</div><div class="sub">aportado (já com os acertos)</div>
        <div class="sub" style="margin-top:6px">${s.deve ? `<span class="erro">deve ${brl(s.deve)}</span>` : 'não deve nada'}${s.aReceber ? ` · <span class="ok">a receber ${brl(s.aReceber)}</span>` : ''}</div></div>`).join('')}
    </div>
    ${paraEuConfirmar.length ? `<div class="alerta" style="cursor:default"><span class="badge">${paraEuConfirmar.length}</span><div><b>Você tem ${paraEuConfirmar.length} pagamento(s) pra confirmar</b><div class="small mute">Confirme só depois de ver o dinheiro na sua conta.</div></div></div>` : ''}
    <div class="box"><div class="box-head"><h2>Pra acertar agora</h2><span class="small mute">${agora.length} · ${brl(agora.reduce((a, c) => a + Number(c.valor), 0))}</span></div>
      ${agora.length ? tabelaCobrancas(agora, nome, rateios, eu) : `<div class="empty">Nada pra acertar agora.${futuras.length ? ' Só parcelas futuras, abaixo.' : ' Tudo acertado.'}</div>`}</div>
    ${futuras.length ? `<details class="box dobra"><summary class="box-head"><h2>Próximas parcelas</h2><span class="small mute">${futuras.length} · ${brl(futuras.reduce((a, c) => a + Number(c.valor), 0))}</span></summary>
      ${tabelaCobrancas(futuras, nome, rateios, eu)}</details>` : ''}
    <div class="box"><div class="box-head"><h2>Compras divididas</h2></div>
      ${rateios.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Compra</th><th>Situação</th><th class="r">Total</th></tr></thead><tbody>
      ${rateios.map(r => { const cs = cobrancas.filter(c => c.rateio_id === r.id), ok = cs.filter(c => c.status === 'Confirmada').length;
        return `<tr data-rateio="${r.id}"><td><div class="t">${esc(r.descricao)}${r.comprovante_url ? ` <a href="${esc(r.comprovante_url)}" target="_blank" rel="noopener" class="ouro" data-stop>📎</a>` : ''}</div><div class="s">${dataBR(r.data)} · pagou ${esc(nome[r.pago_por] || '—')} · ${esc(NOME_MODO[r.modo] || r.modo)}${r.parcelas > 1 ? ` · ${r.parcelas}x` : ''}</div></td>
        <td>${!cs.length ? '<span class="pill">sem cobrança</span>' : ok === cs.length ? '<span class="pill ok">acertado</span>' : `<span class="pill ouro">${ok}/${cs.length} confirmados</span>`}</td>
        <td class="r num">${brl(r.valor_total)}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="empty">Nenhuma compra dividida ainda. Use <b>+ Paguei do bolso</b>.</div>'}</div>
    <p class="dica-texto">A compra entra no Caixa como saída e o valor pago do bolso entra como aporte de quem pagou. Cada sócio paga a sua parte direto pra quem pagou e marca <b>Paguei</b>. Só quem recebe pode <b>Confirmar</b> e <b>Parcelar</b>.</p>`;
  bindHead(v);
  bindCobrancas(v, cobrancas, nome, eu);
  v.querySelectorAll('[data-rateio]').forEach(tr => tr.onclick = (e) => { if (e.target.closest('[data-stop]')) return; detalheRateio(rateios.find(r => r.id === tr.dataset.rateio), socios, cobrancas); });
  $('#novo').onclick = () => formGasto({ pagador: eu ? eu.id : socios[0]?.id });
  const dv = $('#divida'); if (dv) dv.onclick = () => formDivida(socios, eu);
  fab(() => formGasto({ pagador: eu ? eu.id : socios[0]?.id }));
}

function tabelaCobrancas(lista, nome, rateios, eu) {
  const rat = Object.fromEntries(rateios.map(r => [r.id, r]));
  return `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Quem paga quem</th><th>Situação</th><th class="r">Valor</th><th></th></tr></thead><tbody>
  ${lista.map(c => { const [cls, txt] = STATUS_COB[c.status]; const souCredor = eu && eu.id === c.credor;
    return `<tr style="cursor:default"><td><div class="t">${esc(nome[c.devedor])} → ${esc(nome[c.credor])}</div><div class="s">${esc(rat[c.rateio_id]?.descricao || c.descricao || '')}${c.parcelas ? ` · parcela ${c.parcela}/${c.parcelas}` : ''} · ${c.vencimento ? `<span class="${c.vencimento < hoje() && c.status === 'Pendente' ? 'erro' : ''}">vence ${dataBR(c.vencimento)}</span>` : dataBR(rat[c.rateio_id]?.data || (c.criado_em || '').slice(0, 10))}</div></td>
      <td><span class="pill ${cls}">${txt}</span>${c.comprovante_url ? ` <a href="${esc(c.comprovante_url)}" target="_blank" rel="noopener" class="ouro small">comprovante ↗</a>` : ''}</td>
      <td class="r num">${brl(c.valor)}</td>
      <td class="r" style="white-space:nowrap">${c.status === 'Paga' && !souCredor ? `<span class="small mute">aguardando ${esc(nome[c.credor])}</span>` : ''}<span class="acoes">${[
        // a ação principal vem primeiro (no celular as outras vão para o "⋯")
        c.status !== 'Confirmada' && souCredor ? `<button class="btn sm" data-confirmar="${c.id}">Confirmar recebimento</button>` : '',
        c.status === 'Pendente' ? `<button class="btn ghost sm" data-paguei="${c.id}">Paguei</button>` : '',
        c.status === 'Pendente' && souCredor && !c.parcelas ? `<button class="btn ghost sm" data-parcelar="${c.id}">Parcelar</button>` : '',
        c.status === 'Confirmada' && souCredor ? `<button class="btn ghost sm" data-desfazer="${c.id}">Desfazer</button>` : '',
      ].join('')}</span></td></tr>`; }).join('')}
  </tbody></table></div>`;
}

function bindCobrancas(raiz, cobrancas, nome, eu) {
  bindAcoes(raiz);
  raiz.querySelectorAll('[data-parcelar]').forEach(b => b.onclick = () => formParcelar(cobrancas.find(x => x.id === b.dataset.parcelar), nome));
  raiz.querySelectorAll('[data-paguei]').forEach(b => b.onclick = () => {
    const c = cobrancas.find(x => x.id === b.dataset.paguei);
    openSheet(`${sheetHead('Registrar pagamento', `${nome[c.devedor]} → ${nome[c.credor]}`)}
      <div class="card kpi" style="margin-bottom:14px"><div class="label">Valor</div><div class="val">${brl(c.valor)}</div></div>
      <form id="f"><div class="field"><label>Pago em</label><input name="data" type="date" value="${hoje()}" required></div>
        ${campoComprovante('comp', '')}
        <p class="small mute">${esc(nome[c.credor])} recebe o aviso e confirma quando o dinheiro entrar.</p>
        <div class="actions"><button class="btn" type="submit">Marcar como pago</button></div></form>`, (el) => {
      $('#f', el).onsubmit = async (e) => {
        e.preventDefault(); const d = formData(e.target);
        const { error } = await sb.from('central_cobrancas').update({ status: 'Paga', pago_em: d.data, comprovante_url: d.comp.trim() || null }).eq('id', c.id);
        if (error) return erro(error);
        closeSheet(); renderView();
        toast('Pagamento registrado. Falta a confirmação de ' + nome[c.credor], 0, desfazer(async () => {
          const r = await sb.from('central_cobrancas').update({ status: 'Pendente', pago_em: null, comprovante_url: null }).eq('id', c.id);
          if (r.error) return erro(r.error); toast('Desfeito'); renderView();
        }));
      };
    });
  });
  raiz.querySelectorAll('[data-confirmar]').forEach(b => b.onclick = async () => {
    const c = cobrancas.find(x => x.id === b.dataset.confirmar);
    const { error } = await sb.from('central_cobrancas').update({ status: 'Confirmada', pago_em: c.pago_em || hoje() }).eq('id', c.id);
    if (error) return erro(error);
    renderView();
    toast(`Recebimento de ${brl(c.valor)} confirmado`, 0, desfazer(async () => {
      const r = await sb.from('central_cobrancas').update({ status: 'Paga' }).eq('id', c.id);
      if (r.error) return erro(r.error); toast('Desfeito'); renderView();
    }));
  });
  raiz.querySelectorAll('[data-desfazer]').forEach(b => b.onclick = async () => {
    const c = cobrancas.find(x => x.id === b.dataset.desfazer);
    if (!await confirmar(`Desfazer a confirmação de ${brl(c.valor)} de ${nome[c.devedor]}? A cobrança volta a ficar em aberto.`, { ok: 'Desfazer', perigo: true })) return;
    const { error } = await sb.from('central_cobrancas').update({ status: c.comprovante_url ? 'Paga' : 'Pendente' }).eq('id', c.id);
    if (error) return erro(error);
    renderView();
  });
}

function detalheRateio(r, socios, cobrancas) {
  const nome = Object.fromEntries(socios.map(s => [s.id, s.nome]));
  const cs = cobrancas.filter(c => c.rateio_id === r.id);
  openSheet(`${sheetHead(r.descricao, `${dataBR(r.data)} · pago por ${nome[r.pago_por]} · ${brl(r.valor_total)}`)}
    <p class="small mute" style="margin-top:-6px">${esc(NOME_MODO[r.modo] || r.modo)}${r.parcelas > 1 ? ` · ${r.parcelas}x` : ''} · ${esc(r.categoria)}${r.comprovante_url ? ` · <a class="ouro" href="${esc(r.comprovante_url)}" target="_blank" rel="noopener">comprovante ↗</a>` : ''}</p>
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

export async function formSociedade(socios) {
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

// quem recebe divide uma cobrança em aberto em parcelas mensais
function formParcelar(c, nome) {
  openSheet(`${sheetHead('Parcelar cobrança', `${nome[c.devedor]} → ${nome[c.credor]}`)}
    <div class="card kpi" style="margin-bottom:14px"><div class="label">Valor em aberto</div><div class="val">${brl(c.valor)}</div></div>
    <form id="f"><div class="grid2">
      <div class="field"><label>Parcelas</label><select name="n">${PARCELAS.filter(n => n > 1).map(n => `<option value="${n}">${n}x</option>`).join('')}</select></div>
      <div class="field"><label>1ª parcela em</label><input name="primeira" type="date" value="${hoje()}" required></div></div>
      <div class="resumo small" id="prev"></div>
      <div class="actions"><button class="btn" type="submit">Parcelar</button></div></form>`, (el) => {
    const f = $('#f', el);
    const prev = () => { const n = +f.n.value, v = partesIguais(c.valor, n); $('#prev', el).innerHTML = `${n}× de ${brl(v[0])}${v[n - 1] !== v[0] ? ` (última ${brl(v[n - 1])})` : ''}, uma por mês a partir de ${dataBR(f.primeira.value)}.`; };
    f.n.onchange = prev; f.primeira.onchange = prev; prev();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const { error } = await sb.rpc('central_parcelar_cobranca', { p_id: c.id, p_parcelas: +f.n.value, p_primeira: f.primeira.value });
      if (error) return erro(error);
      closeSheet(); toast('Cobrança parcelada'); renderView();
    };
  });
}

// dívida entre sócios que não vem de uma compra; quem registra é quem vai receber
function formDivida(socios, eu) {
  const outros = socios.filter(s => s.id !== eu.id);
  openSheet(`${sheetHead('Nova dívida entre sócios', `${eu.nome} vai receber`)}
    <p class="small mute" style="margin-top:-6px">Para valores que não são compra da marca, como um empréstimo entre vocês. Compras pagas do bolso vão em <b>+ Paguei do bolso</b>.</p>
    <form id="f">
      <div class="field"><label>Quem deve pra você</label><select name="devedor">${outros.map(s => `<option value="${s.id}">${esc(s.nome)}</option>`).join('')}</select></div>
      <div class="field"><label>Do que é</label><input name="descricao" required placeholder="Ex.: empréstimo pra passagem"></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div class="field"><label>Valor (R$)</label><input name="valor" inputmode="decimal" required></div>
        <div class="field"><label>Pagamento</label><select name="n">${PARCELAS.map(n => `<option value="${n}">${n === 1 ? 'À vista' : n + 'x'}</option>`).join('')}</select></div>
        <div class="field"><label>Vence em</label><input name="primeira" type="date" value="${hoje()}" required></div>
      </div>
      <div class="resumo small" id="prev"></div>
      <div class="actions"><button class="btn" type="submit">Registrar dívida</button></div></form>`, (el) => {
    const f = $('#f', el);
    const prev = () => { const v = toNum(f.valor.value) || 0, n = +f.n.value; $('#prev', el).innerHTML = !v ? '' : n === 1 ? `${brl(v)} até ${dataBR(f.primeira.value)}.` : `${n}× de ${brl(partesIguais(v, n)[0])}, a 1ª em ${dataBR(f.primeira.value)}.`; };
    f.oninput = prev; f.onchange = prev;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const valor = toNum(f.valor.value); if (!valor || valor <= 0) return toast('Valor inválido');
      const { error } = await sb.rpc('central_nova_divida', { p: { devedor: f.devedor.value, descricao: f.descricao.value.trim(), valor, parcelas: +f.n.value, primeira: f.primeira.value } });
      if (error) return erro(error);
      closeSheet(); toast('Dívida registrada'); renderView();
    };
  });
}
