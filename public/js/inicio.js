import { formCaixa } from './caixa.js';
import { formConta, quitarConta } from './contas.js';
import { $, brl, dataBR, desfazer, erro, esc, hoje, mesAtual, num, sb, state, toast } from './core.js';
import { ehBaixo, formMovimento } from './estoque.js';
import { avisoPago, carregarAvisos, formPedido, totalPedido } from './pedidos.js';
import { irPara } from './rotas.js';
import { formGasto } from './gasto.js';
import { cobrarAssinatura, formAssinatura, ocorrencias } from './assinaturas.js';
import { abrirPop, bindHead, closeSheet, openSheet, pageHead, sheetHead } from './ui.js';
import { nomeDoMes } from './fechamento.js';
import { carregarCupons, detalheCupom, resumo as resumoCupom } from './cupons.js';
import { relState } from './relatorios.js';
import { renderView } from './shell.js';

const dia = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export async function viewInicio(v) {
  const mes = mesAtual(), ini = mes + '-01', h = hoje(), em7 = dia(7), em30 = dia(30);
  // tudo de uma vez: o painel junta essas leituras num pedido só ao servidor
  const antMes = new Date(Date.UTC(+hoje().slice(0, 4), +hoje().slice(5, 7) - 2, 1)).toISOString().slice(0, 7);
  const cuponsP = carregarCupons().catch(() => null);
  const adiadosP = sb.from('central_adiados').select('chave,ate');
  const fechP = Number(hoje().slice(8)) <= 10 ? sb.from('central_fechamentos').select('mes').eq('mes', antMes) : Promise.resolve({ data: [{ mes: antMes }] });
  const [saldoR, cxMes, contasR, pedsR, itensR, socR, cobR, orcR, assR, avisos] = await Promise.all([
    sb.rpc('central_saldo'),
    sb.from('central_caixa').select('tipo,valor,categoria').gte('data', ini),
    sb.from('central_contas').select('*').eq('status', 'Pendente').lte('vencimento', em30).order('vencimento'),
    sb.from('central_pedidos').select('id,numero,status,cliente_nome,origem,atendimento,frete,desconto,prazo_entrega,rastreio,central_pedido_itens(quantidade,preco_unit)').not('status', 'in', '(Entregue,Cancelado)').order('numero'),
    sb.from('central_itens').select('nome,colecao,categoria,quantidade,estoque_minimo'),
    sb.from('central_socios').select('*'),
    sb.from('central_cobrancas').select('*').neq('status', 'Confirmada'),
    sb.from('central_orcamentos').select('*'),
    sb.from('central_assinaturas').select('*').eq('status', 'Ativa').lte('proxima', em30),
    carregarAvisos(),
  ]);
  for (const r of [saldoR, cxMes, contasR, pedsR, itensR, socR, cobR, orcR, assR]) if (r.error) throw r.error;

  const saldo = Number(saldoR.data) || 0;
  const ent = cxMes.data.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const sai = cxMes.data.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const contas = contasR.data, peds = pedsR.data;
  // assinaturas pagas pelo caixa entram na previsão dos próximos 30 dias
  const assCaixa30 = assR.data.filter(a => !a.pago_por).reduce((s, a) => s + ocorrencias(a, '0000-01-01', em30).length * Number(a.valor), 0);
  const aPagar = contas.filter(c => c.tipo === 'pagar').reduce((s, c) => s + Number(c.valor), 0) + assCaixa30;
  const aReceber = contas.filter(c => c.tipo === 'receber').reduce((s, c) => s + Number(c.valor), 0);
  const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' });
  const hr = +new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' });
  const saud = hr < 12 ? 'Bom dia' : hr < 18 ? 'Boa tarde' : 'Boa noite';

  // ---- o que precisa de ação, do mais urgente pro menos
  const tarefas = [];
  // comissões de cupom liberadas (pedido pago e ainda não pago ao dono)
  {
    const cp = await cuponsP;
    if (cp) cp.cupons.forEach(c => { const r = resumoCupom(c, cp.usos, cp.pagamentos); if (r.aPagar > 0) tarefas.push({ tom: 'ouro', tipo: 'Comissão de cupom', txt: `${c.codigo}${c.dono ? ' · ' + c.dono : ''} · ${brl(r.aPagar)}`, sub: `${r.abertos.length} pedido(s) pago(s) com o cupom`, acao: 'Pagar', fn: () => detalheCupom(c) }); });
  }
  // nos primeiros dias do mês, lembra de fechar o anterior
  if (Number(h.slice(8)) <= 10) {
    const ant = antMes;
    const { data: fx } = await fechP;
    if (fx && !fx.length) tarefas.push({ tom: 'ouro', tipo: 'Fechamento', txt: `Fechar ${nomeDoMes(ant).toLowerCase()}`, sub: 'conferir pendências e baixar o PDF do mês', acao: 'Fechar', fn: () => { relState.mes = ant; irPara('relatorios'); } });
  }
  const nomeSocio = Object.fromEntries(socR.data.map(s => [s.id, s.nome]));
  const eu = socR.data.find(s => s.user_id === state.user.id);
  contas.filter(c => c.vencimento < h).forEach(c => tarefas.push({ tom: 'erro', tipo: 'Conta vencida', txt: `${c.descricao} · ${brl(c.valor)}`, sub: `venceu em ${dataBR(c.vencimento)}`, acao: c.tipo === 'pagar' ? 'Pagar' : 'Recebi', fn: () => quitarConta(c) }));
  avisos.filter(avisoPago).forEach(a => tarefas.push({ tom: 'ouro', tipo: 'Pedido do site', txt: `${a.cliente_nome || 'Cliente'} · ${brl(a.total)}`, sub: a.itens || '', acao: 'Decidir', fn: () => irPara('pedidos') }));
  // parcelas futuras entre sócios só aparecem quando faltar uma semana
  const cobAgora = cobR.data.filter(c => c.status === 'Paga' || !c.vencimento || c.vencimento <= em7);
  assR.data.filter(a => a.proxima <= h).forEach(a => tarefas.push({ tom: 'ouro', tipo: 'Assinatura', txt: `${a.nome} · ${brl(a.valor)}`, sub: a.proxima === h ? 'cobra hoje: confirme quando cair' : `era pra cobrar em ${dataBR(a.proxima)}`, acao: 'Cobrou', fn: () => cobrarAssinatura(a, socR.data) }));
  if (eu) {
    cobR.data.filter(c => c.credor === eu.id && c.status === 'Paga').forEach(c => tarefas.push({ tom: 'ouro', tipo: 'Confirmar pagamento', txt: `${nomeSocio[c.devedor]} diz que pagou ${brl(c.valor)}`, sub: 'confirme quando ver o dinheiro na conta', acao: 'Ver', fn: () => irPara('socios') }));
    cobAgora.filter(c => c.devedor === eu.id && c.status === 'Pendente').forEach(c => tarefas.push({ tom: c.vencimento && c.vencimento < h ? 'erro' : '', tipo: 'Você deve', txt: `${brl(c.valor)} pra ${nomeSocio[c.credor]}${c.parcelas ? ` · parcela ${c.parcela}/${c.parcelas}` : ''}`, sub: c.vencimento ? `vence ${dataBR(c.vencimento)} · pague e marque "Paguei"` : 'pague e marque "Paguei"', acao: 'Ver', fn: () => irPara('socios') }));
  }
  const pendentesOutros = cobAgora.filter(c => !eu || (c.credor !== eu.id && c.devedor !== eu.id) || (c.credor === eu.id && c.status === 'Pendente'));
  if (pendentesOutros.length) tarefas.push({ tom: '', tipo: 'Acertos entre sócios', txt: `${pendentesOutros.length} cobrança(s) em aberto`, sub: brl(pendentesOutros.reduce((s, c) => s + Number(c.valor), 0)), acao: 'Ver', fn: () => irPara('socios') });
  assR.data.filter(a => a.proxima > h && a.proxima <= em7).forEach(a => tarefas.push({ tom: '', tipo: 'Assinatura da semana', txt: `${a.nome} · ${brl(a.valor)}`, sub: `cobra ${dataBR(a.proxima)}${a.pago_por ? ' no cartão de ' + (nomeSocio[a.pago_por] || 'sócio') : ''}`, acao: 'Ver', fn: () => irPara('assinaturas') }));
  contas.filter(c => c.vencimento >= h && c.vencimento <= em7).forEach(c => tarefas.push({ tom: '', tipo: c.tipo === 'pagar' ? 'Conta da semana' : 'A receber na semana', txt: `${c.descricao} · ${brl(c.valor)}`, sub: `vence ${dataBR(c.vencimento)}`, acao: c.tipo === 'pagar' ? 'Pagar' : 'Recebi', fn: () => quitarConta(c) }));
  peds.filter(p => p.status === 'Enviado' && p.prazo_entrega && p.prazo_entrega < h).forEach(p => tarefas.push({ tom: 'erro', tipo: 'Entrega atrasada?', txt: `Pedido #${p.numero} · ${p.cliente_nome || 'Sem nome'}`, sub: `previsão era ${dataBR(p.prazo_entrega)}${p.rastreio ? ' · ' + p.rastreio : ''}`, acao: 'Abrir', fn: () => formPedido(p.id) }));
  peds.filter(p => p.atendimento === 'A definir' && p.origem === 'site').forEach(p => tarefas.push({ tom: '', tipo: 'Atendimento a definir', txt: `Pedido #${p.numero} · ${p.cliente_nome || 'Sem nome'}`, sub: 'Gubo ou estoque próprio?', acao: 'Abrir', fn: () => formPedido(p.id) }));
  const gastos = {}; cxMes.data.filter(l => l.tipo === 'saida').forEach(l => gastos[l.categoria] = (gastos[l.categoria] || 0) + Number(l.valor));
  orcR.data.filter(o => (gastos[o.categoria] || 0) > Number(o.valor)).forEach(o => tarefas.push({ tom: 'erro', tipo: 'Orçamento estourado', txt: `${o.categoria}: ${brl(gastos[o.categoria])} de ${brl(o.valor)}`, sub: `passou ${brl(gastos[o.categoria] - Number(o.valor))} em ${nomeMes}`, acao: 'Ver', fn: () => irPara('relatorios') }));
  const baixos = [...new Set(itensR.data.filter(ehBaixo).map(i => i.nome))];
  if (baixos.length) tarefas.push({ tom: '', tipo: 'Estoque baixo', txt: baixos.slice(0, 3).join(', ') + (baixos.length > 3 ? ` e mais ${baixos.length - 3}` : ''), sub: 'abaixo do mínimo', acao: 'Ver', fn: () => irPara('estoque') });

  // itens resolvidos ou adiados somem; se o item mudar (valor, data, nome), a chave muda e ele volta
  const chaveDe = (t) => { let h = 5381; for (const c of `${t.tipo}|${t.txt}|${t.sub || ''}`) h = ((h << 5) + h + c.charCodeAt(0)) >>> 0; return t.tipo.slice(0, 40) + ':' + h.toString(36); };
  const { data: adiados } = await adiadosP;
  const ocultasSet = new Set((adiados || []).filter(a => !a.ate || a.ate > h).map(a => a.chave));
  const amanha = new Date(Date.parse(h + 'T12:00:00-03:00') + 864e5).toISOString().slice(0, 10);
  tarefas.forEach(t => t.chave = chaveDe(t));
  const ocultas = tarefas.filter(t => ocultasSet.has(t.chave)).map(t => t.chave);
  const escondidas = ocultas.length;
  for (let k = tarefas.length - 1; k >= 0; k--) if (ocultasSet.has(tarefas[k].chave)) tarefas.splice(k, 1);

  v.innerHTML = `
    ${pageHead(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }), `${saud}, ${state.membro.nome}`,
      '<button class="btn primary registrar" id="registrar">+ Registrar</button>')}
    <div class="kpis k3">
      <button class="card gold kpi kpi-link" data-go="caixa"><div class="label">Dinheiro em caixa</div><div class="val ${saldo < 0 ? 'erro' : ''}">${brl(saldo)}</div>
        <div class="sub">em ${nomeMes}: entrou ${brl(ent)} · saiu ${brl(sai)}</div></button>
      <button class="card kpi kpi-link" data-go="contas"><div class="label">Próximos 30 dias</div><div class="val ${aPagar ? 'erro' : ''}">${aPagar ? '−' + brl(aPagar) : brl(0)}</div>
        <div class="sub">a pagar${aReceber ? ` · a receber ${brl(aReceber)}` : ''}</div></button>
      <button class="card kpi kpi-link" data-go="pedidos"><div class="label">Pedidos em aberto</div><div class="val">${peds.length}</div>
        <div class="sub">${peds.length ? brl(peds.reduce((s, p) => s + totalPedido(p), 0)) + ' a concluir' : 'nenhum agora'}</div></button>
    </div>
    ${escondidas ? `<p class="small mute" style="margin:-6px 0 10px">${escondidas} item(ns) marcado(s) como resolvido ou para depois. <a href="#" class="ouro" id="mostrar-ocultos">Mostrar de novo</a></p>` : ''}
    <div class="box precisa">
      <div class="box-head"><h2>Precisa de você</h2>${tarefas.length ? `<span class="badge">${tarefas.length}</span>` : ''}</div>
      ${tarefas.length ? `<div>${tarefas.map((t, i) => `<div class="tarefa ${t.tom}">
          <div class="t-txt"><div class="t-tipo">${esc(t.tipo)}</div><div class="t-tit">${esc(t.txt)}</div>${t.sub ? `<div class="small mute">${esc(t.sub)}</div>` : ''}</div>
          <span class="acoes-t"><button class="btn ${t.tom === 'erro' ? '' : 'ghost'} sm" data-t="${i}">${esc(t.acao)}</button><button class="iconbtn mais-acoes" data-tm="${i}" aria-label="Mais opções">⋯</button></span></div>`).join('')}</div>`
        : '<div class="tudo-certo"><div class="ok-ic">✓</div><b>Tudo em dia</b><span class="small mute">Nada pendente agora. Use <b>+ Registrar</b> quando algo acontecer.</span></div>'}
    </div>`;
  bindHead(v);
  v.querySelectorAll('[data-t]').forEach(b => b.onclick = () => tarefas[+b.dataset.t].fn());
  const adiar = async (t, ate) => {
    const reg = { chave: t.chave, ate, por_nome: state.membro?.nome || null };
    const { error } = await sb.from('central_adiados').upsert(reg); if (error) return erro(error);
    renderView();
    toast(ate ? 'Volta amanhã' : 'Marcado como resolvido', 0, desfazer(async () => { const r = await sb.from('central_adiados').delete().eq('chave', t.chave); if (r.error) return erro(r.error); renderView(); }));
  };
  v.querySelectorAll('[data-tm]').forEach(b => b.onclick = (e) => { e.stopPropagation(); const t = tarefas[+b.dataset.tm];
    abrirPop(b, [{ rotulo: 'Resolvido', fn: () => adiar(t, null) }, { rotulo: 'Lembrar amanhã', fn: () => adiar(t, amanha) }]); });
  const mo = $('#mostrar-ocultos'); if (mo) mo.onclick = async (e) => { e.preventDefault();
    const { error } = await sb.from('central_adiados').delete().in('chave', ocultas); if (error) return erro(error); renderView(); };
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => irPara(b.dataset.go));
  $('#registrar').onclick = () => abrirRegistrar();
}

// um botão só: pergunta o que aconteceu e abre o formulário certo
export function abrirRegistrar() {
  const ops = [
    ['venda', 'Vendi', 'Pedido de cliente (site, Instagram, feira…)'],
    ['gasto', 'Gastei', 'Do caixa ou do bolso, à vista ou parcelado'],
    ['entrada', 'Entrou dinheiro', 'Aporte, recebimento ou outra entrada'],
    ['estoque', 'Chegou estoque', 'Lote da Gubo, compra de material'],
    ['conta', 'Conta a pagar', 'Boleto ou valor futuro'],
    ['assinatura', 'Nova assinatura', 'Serviço que cobra todo mês ou ano'],
  ];
  openSheet(`${sheetHead('O que aconteceu?', 'Registrar')}
    <div class="reg-grid">${ops.map(([k, t, d]) => `<button class="reg" data-reg="${k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div>`, (el) => {
    el.querySelectorAll('[data-reg]').forEach(b => b.onclick = async () => {
      const k = b.dataset.reg;
      if (k === 'venda') formPedido();
      else if (k === 'gasto') formGasto();
      else if (k === 'entrada') formCaixa({ tipo: 'entrada', data: hoje() });
      else if (k === 'estoque') formMovimento(null, 'entrada');
      else if (k === 'conta') formConta({ tipo: 'pagar' });
      else if (k === 'assinatura') { const { data } = await sb.from('central_socios').select('id,nome,participacao,user_id').order('participacao', { ascending: false }); formAssinatura(null, data || []); }
    });
  });
}
