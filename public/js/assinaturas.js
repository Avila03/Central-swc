import { campoComprovante } from './comprovante.js';
// Assinaturas: cada serviço com seu ciclo e dia de cobrança. "Cobrou" lança no caixa
// (ou vira compra do bolso dividida, se for no cartão de um sócio) e passa para a próxima data.
import { $, CAT_SAIDA, FORMAS, brl, desfazer, dataBR, erro, esc, fmtIn, hoje, sb, somarMeses, toNum, toast } from './core.js';
import { irPara } from './rotas.js';
import { renderView } from './shell.js';
import { bindHead, closeSheet, confirmar, fab, formData, openSheet, opts, pageHead, sheetHead } from './ui.js';

export const CICLOS = ['Mensal', 'Anual'];
const passo = (a) => (a.ciclo === 'Anual' ? 12 : 1);
const diaMais = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

// datas de cobrança de uma assinatura ativa entre de e ate (inclusive), a partir da próxima
export function ocorrencias(a, de, ate) {
  if (a.status !== 'Ativa' || !a.proxima) return [];
  const out = [];
  for (let i = 0, d = a.proxima; d <= ate && i < 400; i++, d = somarMeses(a.proxima, i * passo(a))) if (d >= de) out.push(d);
  return out;
}
export const custoMensal = (a) => (a.status !== 'Ativa' ? 0 : a.ciclo === 'Anual' ? Number(a.valor) / 12 : Number(a.valor));

export async function carregarAssinaturas() {
  const [a, s] = await Promise.all([
    sb.from('central_assinaturas').select('*').order('proxima'),
    sb.from('central_socios').select('id,nome,participacao,user_id').order('participacao', { ascending: false }).order('nome'),
  ]);
  if (a.error) throw a.error; if (s.error) throw s.error;
  return { assinaturas: a.data, socios: s.data };
}

const quemPaga = (a, socios) => (a.pago_por ? 'cartão de ' + (socios.find(s => s.id === a.pago_por)?.nome || 'sócio') : 'caixa da marca');
const quando = (a) => (a.ciclo === 'Anual' ? `todo ano em ${dataBR(a.proxima).replace(/ \d{4}$/, '')}` : `todo dia ${Number(a.proxima.slice(8))}`);

export async function viewAssinaturas(v) {
  const { assinaturas, socios } = await carregarAssinaturas();
  const { data: velhas } = await sb.from('central_contas').select('id').eq('natureza', 'Assinatura').eq('status', 'Pendente');
  const h = hoje(), em3 = diaMais(3), em30 = diaMais(30);
  const ativas = assinaturas.filter(a => a.status === 'Ativa');
  const mes = ativas.reduce((s, a) => s + custoMensal(a), 0);
  const prox30 = ativas.flatMap(a => ocorrencias(a, '0000-01-01', em30).map(d => ({ a, d })));
  const proximas = ativas.flatMap(a => ocorrencias(a, '0000-01-01', somarMeses(h, 12)).map(d => ({ a, d }))).sort((x, y) => x.d.localeCompare(y.d)).slice(0, 10);
  const ordem = { Ativa: 0, Pausada: 1, Cancelada: 2 };
  const lista = [...assinaturas].sort((a, b) => ordem[a.status] - ordem[b.status] || a.proxima.localeCompare(b.proxima));

  v.innerHTML = `
    ${pageHead('Serviços que cobram todo mês ou todo ano', 'Assinaturas', '<button class="btn ghost" id="ir-cal">Calendário</button><button class="btn primary" id="nova">+ Assinatura</button>')}
    <div class="kpis k3">
      <div class="card gold kpi"><div class="label">Custo por mês</div><div class="val">${brl(mes)}</div><div class="sub">${ativas.length} ativa(s) · anuais divididas por 12</div></div>
      <div class="card kpi"><div class="label">Custo por ano</div><div class="val">${brl(mes * 12)}</div><div class="sub">se nada mudar</div></div>
      <div class="card kpi"><div class="label">Próximos 30 dias</div><div class="val ${prox30.length ? 'erro' : ''}">${brl(prox30.reduce((s, x) => s + Number(x.a.valor), 0))}</div><div class="sub">${prox30.length} cobrança(s)</div></div>
    </div>
    ${velhas && velhas.length ? `<p class="resumo">Há ${velhas.length} assinatura(s) cadastrada(s) em <a href="#" class="ouro" id="ir-contas">Contas</a> do jeito antigo. Cadastre aqui e exclua de lá para não contar duas vezes.</p>` : ''}
    <div class="box">${lista.length ? `<div class="tbl-wrap"><table class="tbl"><thead><tr><th>Assinatura</th><th>Próxima</th><th class="r">Valor</th><th></th></tr></thead><tbody>
      ${lista.map(a => { const atras = a.status === 'Ativa' && a.proxima < h, logo = a.status === 'Ativa' && a.proxima <= em3;
        return `<tr data-ass="${a.id}" class="${a.status !== 'Ativa' ? 'apagada' : ''}"><td><div class="t">${esc(a.nome)}${a.link ? ` <a href="${esc(a.link)}" target="_blank" rel="noopener" class="ouro" data-stop>↗</a>` : ''}</div>
          <div class="s">${a.ciclo} · ${a.status === 'Ativa' ? quando(a) : '<span class="pill">' + a.status.toLowerCase() + '</span>'} · ${esc(quemPaga(a, socios))}</div></td>
          <td class="num ${atras ? 'erro' : logo ? 'ouro' : 'mute'}" style="white-space:nowrap">${a.status === 'Ativa' ? (a.proxima === h ? 'hoje' : dataBR(a.proxima)) + (atras ? ' · atrasada' : '') : '—'}</td>
          <td class="r num">${brl(a.valor)}</td>
          <td class="r" style="width:1%">${logo ? `<button class="btn sm" data-cobrou="${a.id}" data-stop>Cobrou</button>` : ''}</td></tr>`; }).join('')}
      </tbody></table></div>` : '<div class="empty">Nenhuma assinatura ainda. Cadastre Hostinger, Canva, domínio, apps…</div>'}</div>
    ${proximas.length ? `<div class="box"><div class="box-head"><h2>Próximas cobranças</h2><a href="#" class="small ouro" id="ir-cal2">ver no calendário</a></div>
      <div class="tbl-wrap"><table class="tbl"><tbody>${proximas.map(({ a, d }) => `<tr style="cursor:default"><td class="num mute" style="width:110px">${dataBR(d)}</td>
        <td><div class="t">${esc(a.nome)}</div><div class="s">${esc(quemPaga(a, socios))}</div></td><td class="r num">${brl(a.valor)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}
    <p class="dica-texto">Quando chegar o dia, toque em <b>Cobrou</b>: se for no caixa, o valor sai do caixa; se for no cartão de um sócio, vira compra do bolso dividida pela participação.</p>`;
  bindHead(v);
  v.querySelectorAll('[data-ass]').forEach(r => r.onclick = (e) => { if (e.target.closest('[data-stop]')) return; formAssinatura(assinaturas.find(a => a.id === r.dataset.ass), socios); });
  v.querySelectorAll('[data-cobrou]').forEach(b => b.onclick = () => cobrarAssinatura(assinaturas.find(a => a.id === b.dataset.cobrou), socios));
  for (const id of ['#ir-cal', '#ir-cal2']) { const b = $(id); if (b) b.onclick = (e) => { e.preventDefault(); irPara('calendario', true); }; }
  const ic = $('#ir-contas'); if (ic) ic.onclick = (e) => { e.preventDefault(); irPara('contas', true); };
  $('#nova').onclick = () => formAssinatura(null, socios);
  fab(() => formAssinatura(null, socios));
}

export function formAssinatura(a, socios) {
  const editando = !!(a && a.id);
  const x = a || { ciclo: 'Mensal', proxima: hoje(), categoria: 'Ferramentas / assinaturas', status: 'Ativa' };
  let ciclo = x.ciclo;
  openSheet(`${sheetHead(editando ? x.nome : 'Nova assinatura', editando ? `${x.ciclo} · ${x.status}` : 'Assinaturas')}
    <form id="f">
      <div class="field"><label>Serviço</label><input name="nome" required value="${esc(x.nome)}" placeholder="Ex.: Hostinger, Canva, domínio"></div>
      <div class="field"><div class="seg">${CICLOS.map(c => `<button type="button" data-c="${c}" class="${c === ciclo ? 'on' : ''}">${c}</button>`).join('')}</div></div>
      <div class="grid2">
        <div class="field"><label>Valor (R$)</label><input name="valor" inputmode="decimal" required value="${fmtIn(x.valor != null ? Number(x.valor).toFixed(2) : '')}"></div>
        <div class="field"><label>Próxima cobrança</label><input name="proxima" type="date" required value="${x.proxima}"></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Quem paga</label><select name="pago_por"><option value="">Caixa da marca</option>${socios.map(s => `<option value="${s.id}" ${s.id === x.pago_por ? 'selected' : ''}>Cartão de ${esc(s.nome)}</option>`).join('')}</select></div>
        <div class="field"><label>Forma</label><select name="forma_pagamento"><option value="">—</option>${opts(FORMAS, x.forma_pagamento)}</select></div>
      </div>
      <div class="grid2">
        <div class="field"><label>Categoria no caixa</label><select name="categoria">${opts(CAT_SAIDA, x.categoria)}</select></div>
        <div class="field"><label>Situação</label><select name="status">${opts(['Ativa', 'Pausada', 'Cancelada'], x.status)}</select></div>
      </div>
      <div class="field"><label>Link (painel do serviço)</label><input name="link" type="url" value="${esc(x.link)}" placeholder="https://…"></div>
      <div class="field"><label>Observações</label><textarea name="obs">${esc(x.obs)}</textarea></div>
      <div class="resumo small" id="datas"></div>
      <div class="actions">${editando ? '<button type="button" class="btn danger" id="del">Excluir</button>' : ''}<button class="btn" type="submit">Salvar</button></div>
      ${editando && x.status === 'Ativa' ? '<button type="button" class="btn ghost block" id="cobrou" style="margin-top:10px">Cobrou: lançar esta cobrança</button>' : ''}
    </form>`, (el) => {
    const f = $('#f', el);
    const datas = () => {
      const p = f.proxima.value; if (!p) return;
      const n = ciclo === 'Anual' ? 3 : 6, ds = Array.from({ length: n }, (_, i) => somarMeses(p, i * (ciclo === 'Anual' ? 12 : 1)));
      $('#datas', el).innerHTML = `Próximas cobranças: ${ds.map(d => dataBR(d)).join(' · ')}`;
    };
    el.querySelectorAll('[data-c]').forEach(b => b.onclick = () => { ciclo = b.dataset.c; el.querySelectorAll('[data-c]').forEach(z => z.classList.toggle('on', z === b)); datas(); });
    f.proxima.onchange = datas; datas();
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target), valor = toNum(d.valor);
      if (!valor || valor <= 0) return toast('Valor inválido');
      const reg = { nome: d.nome.trim(), valor, ciclo, proxima: d.proxima, pago_por: d.pago_por || null, forma_pagamento: d.forma_pagamento || null,
        categoria: d.categoria, status: d.status, link: d.link.trim() || null, obs: d.obs.trim() || null };
      const r = editando ? await sb.from('central_assinaturas').update(reg).eq('id', x.id) : await sb.from('central_assinaturas').insert(reg);
      if (r.error) return erro(r.error);
      closeSheet(); toast('Assinatura salva'); renderView();
    };
    const del = $('#del', el);
    if (del) del.onclick = async () => {
      if (!await confirmar(`Excluir a assinatura "${x.nome}"? O que já foi lançado no caixa continua. Para só parar de contar, marque como Cancelada.`)) return;
      const { error } = await sb.from('central_assinaturas').delete().eq('id', x.id);
      if (error) return erro(error);
      closeSheet(); toast('Assinatura excluída'); renderView();
    };
    const cb = $('#cobrou', el); if (cb) cb.onclick = () => cobrarAssinatura(x, socios);
  });
}

export function cobrarAssinatura(a, socios) {
  const pagador = a.pago_por ? socios.find(s => s.id === a.pago_por) : null;
  openSheet(`${sheetHead('Cobrou?', a.nome)}
    <div class="card kpi" style="margin-bottom:14px"><div class="label">${a.ciclo} · cobrança de ${dataBR(a.proxima)}</div><div class="val erro">${brl(a.valor)}</div>
      <div class="sub">${pagador ? `No cartão de ${esc(pagador.nome)}: vira compra do bolso dividida pela participação, com as cobranças em Entre sócios.` : 'Sai do caixa da marca.'}</div></div>
    <form id="f">
      <div class="grid2">
        <div class="field"><label>Valor cobrado (R$)</label><input name="valor" inputmode="decimal" required value="${fmtIn(Number(a.valor).toFixed(2))}"></div>
        <div class="field"><label>Cobrado em</label><input name="data" type="date" required value="${a.proxima}"></div>
      </div>
      ${pagador ? '' : `<div class="field"><label>Forma</label><select name="forma"><option value="">—</option>${opts(FORMAS, a.forma_pagamento)}</select></div>`}
      ${campoComprovante('comp', '')}
      <p class="small mute">Depois disso a próxima cobrança passa para ${dataBR(somarMeses(a.proxima, passo(a)))}.</p>
      <div class="actions"><button type="button" class="btn ghost" id="pular">Pular esta</button><button class="btn" type="submit">Confirmar cobrança</button></div>
    </form>`, (el) => {
    const f = $('#f', el);
    f.onsubmit = async (e) => {
      e.preventDefault();
      const d = formData(e.target), valor = toNum(d.valor);
      if (!valor || valor <= 0) return toast('Valor inválido');
      const { data: ref, error } = await sb.rpc('central_cobrar_assinatura', { p_id: a.id, p_valor: valor, p_data: d.data, p_forma: d.forma || null, p_comprovante: d.comp.trim() || null });
      if (error) return erro(error);
      closeSheet(); renderView();
      toast(pagador ? 'Lançado e dividido entre os sócios' : 'Lançado no caixa', 0, desfazer(() => desfazerCobranca(a, ref)));
    };
    $('#pular', el).onclick = async () => {
      if (!await confirmar(`Pular a cobrança de ${dataBR(a.proxima)} sem lançar nada? A próxima vai para ${dataBR(somarMeses(a.proxima, passo(a)))}.`, { ok: 'Pular' })) return;
      const { error } = await sb.rpc('central_cobrar_assinatura', { p_id: a.id, p_pular: true });
      if (error) return erro(error);
      closeSheet(); renderView(); toast('Cobrança pulada', 0, desfazer(() => desfazerCobranca(a, null)));
    };
  });
}

async function desfazerCobranca(a, ref) {
  const { error } = await sb.rpc('central_desfazer_assinatura', { p_id: a.id, p_ref: ref || null, p_proxima: a.proxima });
  if (error) return erro(error);
  toast('Desfeito'); renderView();
}
