// Calendário do dinheiro: contas, parcelas, assinaturas e acertos entre sócios num lugar só.
import { cobrarAssinatura, ocorrencias } from './assinaturas.js';
import { quitarConta, formConta } from './contas.js';
import { $, brl, esc, hoje, sb, state } from './core.js';
import { irPara } from './rotas.js';
import { bindHead, pageHead } from './ui.js';

export const calState = { mes: null };
const SEMANA = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
const fimDoMes = (m) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm, 0)).toISOString().slice(0, 10); };
const mudarMes = (m, n) => { const [y, mm] = m.split('-').map(Number); return new Date(Date.UTC(y, mm - 1 + n, 1)).toISOString().slice(0, 7); };

export async function viewCalendario(v) {
  const mes = calState.mes || hoje().slice(0, 7);
  const ini = mes + '-01', fim = fimDoMes(mes), h = hoje();
  const [cR, aR, cbR, sR] = await Promise.all([
    sb.from('central_contas').select('*').eq('status', 'Pendente').gte('vencimento', ini).lte('vencimento', fim),
    sb.from('central_assinaturas').select('*').eq('status', 'Ativa'),
    sb.from('central_cobrancas').select('*').neq('status', 'Confirmada').gte('vencimento', ini).lte('vencimento', fim),
    sb.from('central_socios').select('id,nome,participacao,user_id'),
  ]);
  for (const r of [cR, aR, cbR, sR]) if (r.error) throw r.error;
  const nome = Object.fromEntries(sR.data.map(s => [s.id, s.nome]));
  const eu = sR.data.find(s => s.user_id === state.user?.id);

  // cada evento: dia, tipo, texto, valor, sinal (−1 sai da marca, +1 entra, 0 entre sócios)
  const ev = [];
  cR.data.forEach(c => ev.push({ d: c.vencimento, tipo: c.tipo === 'pagar' ? 'conta' : 'receber', txt: c.descricao, v: c.valor, s: c.tipo === 'pagar' ? -1 : 1,
    sub: c.tipo === 'pagar' ? 'conta a pagar' : 'a receber', acao: c.tipo === 'pagar' ? 'Pagar' : 'Recebi', fn: () => quitarConta(c), abrir: () => formConta(c) }));
  aR.data.forEach(a => ocorrencias(a, ini, fim).forEach(d => ev.push({ d, tipo: 'assinatura', txt: a.nome, v: a.valor, s: a.pago_por ? 0 : -1,
    sub: a.pago_por ? 'assinatura · cartão de ' + (nome[a.pago_por] || 'sócio') : 'assinatura · caixa',
    acao: d === a.proxima && d <= h ? 'Cobrou' : null, fn: () => cobrarAssinatura(a, sR.data), abrir: () => irPara('assinaturas', true) })));
  cbR.data.forEach(c => ev.push({ d: c.vencimento, tipo: 'socios', txt: `${nome[c.devedor]} → ${nome[c.credor]}${c.parcelas ? ` (${c.parcela}/${c.parcelas})` : ''}`, v: c.valor, s: 0,
    sub: c.status === 'Paga' ? 'pago, falta confirmar' : eu && c.devedor === eu.id ? 'você paga' : eu && c.credor === eu.id ? 'você recebe' : 'entre sócios',
    acao: null, abrir: () => irPara('socios', true) }));
  ev.sort((a, b) => a.d.localeCompare(b.d) || a.s - b.s);

  const sai = ev.filter(e => e.s < 0).reduce((t, e) => t + Number(e.v), 0);
  const entra = ev.filter(e => e.s > 0).reduce((t, e) => t + Number(e.v), 0);
  const entre = ev.filter(e => e.s === 0).reduce((t, e) => t + Number(e.v), 0);
  const porDia = {}; ev.forEach(e => (porDia[e.d] ??= []).push(e));
  const titulo = new Date(ini + 'T12:00:00').toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, c => c.toUpperCase());

  // grade começando no domingo
  const primeiroDia = new Date(ini + 'T12:00:00').getDay(), nDias = Number(fim.slice(8));
  const celulas = [];
  for (let i = 0; i < primeiroDia; i++) celulas.push('<div class="cal-d vazio"></div>');
  for (let d = 1; d <= nDias; d++) {
    const iso = `${mes}-${String(d).padStart(2, '0')}`, es = porDia[iso] || [];
    celulas.push(`<button class="cal-d ${iso === h ? 'hoje' : ''} ${iso < h ? 'passou' : ''} ${es.length ? 'tem' : ''}" data-dia="${iso}" ${es.length ? '' : 'disabled'}>
      <span class="n">${d}</span>${es.slice(0, 2).map(e => `<span class="ev ${e.tipo}">${esc(e.txt)}</span>`).join('')}${es.length > 2 ? `<span class="mais">+${es.length - 2}</span>` : ''}
      ${es.length ? `<span class="pontos">${es.map(e => `<i class="${e.tipo}"></i>`).join('')}</span>` : ''}</button>`);
  }

  v.innerHTML = `
    ${pageHead('Tudo que vence: contas, parcelas, assinaturas e acertos', 'Calendário', '')}
    <div class="cal-top"><button class="iconbtn" id="ant" aria-label="Mês anterior">‹</button><h2 class="serif">${titulo}</h2><button class="iconbtn" id="prox" aria-label="Próximo mês">›</button>
      ${mes !== h.slice(0, 7) ? '<button class="chip" id="hoje">Hoje</button>' : ''}</div>
    <div class="kpis k3">
      <div class="card kpi"><div class="label">Sai do caixa</div><div class="val erro">${brl(sai)}</div><div class="sub">contas, parcelas e assinaturas</div></div>
      <div class="card kpi"><div class="label">Entra</div><div class="val ok">${brl(entra)}</div><div class="sub">contas a receber</div></div>
      <div class="card kpi"><div class="label">Entre sócios</div><div class="val">${brl(entre)}</div><div class="sub">cobranças e cartões dos sócios</div></div>
    </div>
    <div class="legenda small mute"><span><i class="conta"></i>Conta / parcela</span><span><i class="assinatura"></i>Assinatura</span><span><i class="socios"></i>Entre sócios</span><span><i class="receber"></i>A receber</span></div>
    <div class="cal">${SEMANA.map(s => `<div class="cal-h">${s}</div>`).join('')}${celulas.join('')}</div>
    <div class="box"><div class="box-head"><h2>No mês</h2><span class="small mute">${ev.length} item(ns)</span></div>
      ${ev.length ? Object.entries(porDia).map(([d, es]) => `<div class="cal-dia" id="d-${d}"><div class="cal-dia-t ${d === h ? 'ouro' : d < h ? 'mute' : ''}">${new Date(d + 'T12:00:00').toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: '2-digit' })}</div>
        ${es.map(e => `<div class="cal-item"><i class="${e.tipo}"></i><div class="t-txt" data-abrir="${ev.indexOf(e)}"><div class="t">${esc(e.txt)}</div><div class="s small mute">${esc(e.sub)}</div></div>
          <div class="num ${e.s < 0 ? 'erro' : e.s > 0 ? 'ok' : ''}">${e.s < 0 ? '−' : e.s > 0 ? '+' : ''}${brl(e.v)}</div>
          ${e.acao ? `<button class="btn sm" data-ev="${ev.indexOf(e)}">${e.acao}</button>` : ''}</div>`).join('')}</div>`).join('')
        : '<div class="empty">Nada vence neste mês.</div>'}</div>`;
  bindHead(v);
  $('#ant').onclick = () => { calState.mes = mudarMes(mes, -1); viewCalendario(v); };
  $('#prox').onclick = () => { calState.mes = mudarMes(mes, 1); viewCalendario(v); };
  const hj = $('#hoje'); if (hj) hj.onclick = () => { calState.mes = null; viewCalendario(v); };
  v.querySelectorAll('[data-ev]').forEach(b => b.onclick = () => ev[+b.dataset.ev].fn());
  v.querySelectorAll('[data-abrir]').forEach(b => b.onclick = () => ev[+b.dataset.abrir].abrir());
  v.querySelectorAll('[data-dia]').forEach(b => b.onclick = () => { const alvo = $('#d-' + b.dataset.dia); if (alvo) { alvo.scrollIntoView({ behavior: 'smooth', block: 'start' }); alvo.classList.add('pisca'); setTimeout(() => alvo.classList.remove('pisca'), 1200); } });
}
