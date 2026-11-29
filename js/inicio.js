import { formCaixa } from './caixa.js';
import { formConta } from './contas.js';
import { $, brl, dataBR, erro, esc, hoje, mesAtual, num, sb, state } from './core.js';
import { detalheItem, ehBaixo, formItem, formMovimento, nomeItem } from './estoque.js';
import { svgBarras, svgLinha } from './graficos.js';
import { barraMeta, blocoOrcamento, formMetas, formOrcamentos, metaDoMes } from './metas.js';
import { carregarAvisos, formPedido, tabelaPedidos, totalPedido } from './pedidos.js';
import { irPara } from './rotas.js';
import { bindHead, fab, pageHead } from './ui.js';

export async function viewInicio(v) {
  const em7 = new Date(Date.now() + 7 * 864e5).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });
  const mes = mesAtual(), ini = mes + '-01';
  const [socR, cobR, orcR, metasR, avisos, contas, cx, cxMes, saldoR, serieR, peds, itens] = await Promise.all([
    sb.from('central_socios').select('id,nome,user_id'),
    sb.from('central_cobrancas').select('devedor,credor,valor,status').neq('status', 'Confirmada'),
    sb.from('central_orcamentos').select('*'),
    sb.from('central_metas').select('*'),
    carregarAvisos(),
    sb.from('central_contas').select('*').eq('status', 'Pendente').lte('vencimento', em7).order('vencimento').then(r => r).catch(e => ({ error: e })),
    sb.from('central_caixa').select('*').order('data', { ascending: false }).order('criado_em', { ascending: false }).limit(6),
    sb.from('central_caixa').select('tipo,valor,categoria').gte('data', ini),
    sb.rpc('central_saldo'),
    sb.rpc('central_serie', { p_ate: mes, p_n: 6 }),
    sb.from('central_pedidos').select('id,numero,status,cliente_nome,canal,data,frete,desconto,origem,atendimento,central_pedido_itens(quantidade,preco_unit,descricao)')
      .or(`status.not.in.(Entregue,Cancelado),data.gte.${ini}`).order('numero', { ascending: false }),
    sb.from('central_itens').select('id,nome,cor,tamanho,quantidade,estoque_minimo,unidade,custo_unitario,categoria'),
  ]);
  if (cx.error) throw cx.error; if (peds.error) throw peds.error; if (itens.error) throw itens.error; if (contas.error) throw contas.error; if (orcR.error) throw orcR.error; if (metasR.error) throw metasR.error;
  for (const r of [cxMes, saldoR, serieR]) if (r.error) throw r.error;

  const saldo = Number(saldoR.data) || 0;
  const doMes = cxMes.data;
  const entMes = doMes.filter(l => l.tipo === 'entrada').reduce((s, l) => s + Number(l.valor), 0);
  const saiMes = doMes.filter(l => l.tipo === 'saida').reduce((s, l) => s + Number(l.valor), 0);
  const abertos = peds.data.filter(p => !['Entregue', 'Cancelado'].includes(p.status));
  const baixo = itens.data.filter(ehBaixo);
  const valorEstoque = itens.data.reduce((s, i) => s + Math.max(0, Number(i.quantidade)) * (Number(i.custo_unitario) || 0), 0);
  const pecasProntas = itens.data.filter(i => i.categoria === 'Peça pronta').reduce((s, i) => s + Math.max(0, Number(i.quantidade)), 0);
  const vendasMesPeds = peds.data.filter(p => p.status !== 'Cancelado' && p.data.startsWith(mes));
  const vendasMes = vendasMesPeds.reduce((s, p) => s + totalPedido(p), 0);
  const pecasMes = vendasMesPeds.reduce((s, p) => s + (p.central_pedido_itens || []).reduce((a, x) => a + Number(x.quantidade), 0), 0);
  const metaV = metaDoMes(metasR.data, mes, 'vendas'), metaP = metaDoMes(metasR.data, mes, 'pecas');
  const gastosMes = {}; doMes.filter(l => l.tipo === 'saida').forEach(l => gastosMes[l.categoria] = (gastosMes[l.categoria] || 0) + Number(l.valor));
  const estourados = orcR.data.filter(o => (gastosMes[o.categoria] || 0) > Number(o.valor));
  const nomeMes = new Date().toLocaleDateString('pt-BR', { month: 'long', timeZone: 'America/Sao_Paulo' });
  const h = +new Date().toLocaleString('en-US', { hour: 'numeric', hour12: false, timeZone: 'America/Sao_Paulo' });
  const saud = h < 12 ? 'Bom dia' : h < 18 ? 'Boa tarde' : 'Boa noite';

  v.innerHTML = `
    ${pageHead(new Date().toLocaleDateString('pt-BR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'America/Sao_Paulo' }), `${saud}, ${state.membro.nome}`,
      `<button class="btn ghost" id="a-cx">+ Lançamento</button><button class="btn primary" id="a-ped">+ Pedido</button>`)}
    ${(() => { const eu = (socR.data || []).find(x => x.user_id === state.user.id); if (!eu) return '';
      const cobs = cobR.data || [], devo = cobs.filter(c => c.devedor === eu.id && c.status === 'Pendente'), confirmar = cobs.filter(c => c.credor === eu.id && c.status === 'Paga'), receber = cobs.filter(c => c.credor === eu.id);
      if (!devo.length && !receber.length) return '';
      const soma = (a) => brl(a.reduce((t, c) => t + Number(c.valor), 0));
      return `<div class="alerta" data-go="socios"><span class="badge">${devo.length + confirmar.length || receber.length}</span><div><b>Acertos entre sócios</b><div class="small mute">${[devo.length ? 'você deve ' + soma(devo) : '', receber.length ? 'a receber ' + soma(receber) : '', confirmar.length ? confirmar.length + ' pagamento(s) pra você confirmar' : ''].filter(Boolean).join(' · ')}</div></div><span class="ouro">›</span></div>`; })()}
    ${avisos.length ? `<div class="alerta" data-go="pedidos"><span class="badge">${avisos.length}</span><div><b>${avisos.length === 1 ? 'Novo pedido pago no site' : avisos.length + ' pedidos pagos no site'}</b><div class="small mute">${esc(avisos.map(a => a.cliente_nome || a.site_ref).join(', '))} · abra Pedidos pra decidir o que fazer</div></div><span class="ouro">›</span></div>` : ''}
    <div class="kpis">
      <div class="card gold kpi"><div class="label">Saldo em caixa</div><div class="val ${saldo < 0 ? 'erro' : ''}" style="font-size:34px">${brl(saldo)}</div>
        <div class="sub">Em ${nomeMes}: <span class="ok">+${brl(entMes)}</span> · <span class="erro">−${brl(saiMes)}</span></div></div>
      <div class="card kpi"><div class="label">Vendas no mês</div><div class="val">${brl(vendasMes)}</div><div class="sub">${metaV ? `${(vendasMes / metaV * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}% da meta de ${brl(metaV)}` : vendasMesPeds.length + ' pedido(s)'}</div>${metaV ? `<div class="bar" style="margin-top:8px"><i style="width:${Math.min(100, vendasMes / metaV * 100).toFixed(1)}%"></i></div>` : ''}</div>
      <div class="card kpi"><div class="label">Pedidos em aberto</div><div class="val">${abertos.length}</div><div class="sub">${brl(abertos.reduce((s, p) => s + totalPedido(p), 0))} a concluir</div></div>
      <div class="card kpi"><div class="label">Peças prontas</div><div class="val">${num(pecasProntas)}</div><div class="sub">${brl(valorEstoque)} em estoque a custo</div></div>
      <div class="card kpi"><div class="label">Estoque baixo</div><div class="val ${baixo.length ? 'erro' : ''}">${baixo.length}</div><div class="sub">${baixo.length ? 'itens pra repor' : 'tudo em dia'}</div></div>
    </div>
    <div class="cols">
      <div>
        <div class="box">
          <div class="box-head"><h2>Pedidos em andamento</h2><button class="btn ghost sm" data-go="pedidos">Ver todos</button></div>
          ${abertos.length ? tabelaPedidos(abertos.slice(0, 8)) : '<div class="empty">Nenhum pedido em aberto.</div>'}
        </div>
        <div class="box">
          <div class="box-head"><h2>Evolução · 6 meses</h2><button class="btn ghost sm" data-go="relatorios">Relatórios</button></div>
          <div class="cols2" style="gap:0">${(() => { const ms = serieR.data.map(x => x.mes), sr = { e: serieR.data.map(x => Number(x.entradas)), sx: serieR.data.map(x => Number(x.saidas)), v: serieR.data.map(x => Number(x.vendas)) };
            return `<div style="padding:14px 16px 10px;border-right:1px solid var(--linha-2)"><div class="small mute" style="margin-bottom:4px">Entradas × saídas</div>${svgBarras(ms, sr.e, sr.sx)}</div>
              <div style="padding:14px 16px 10px"><div class="small mute" style="margin-bottom:4px">Vendas</div>${svgLinha(ms, sr.v, metaV)}</div>`; })()}</div>
        </div>
        <div class="box">
          <div class="box-head"><h2>Últimos lançamentos</h2><button class="btn ghost sm" data-go="caixa">Caixa</button></div>
          ${cx.data.length ? `<div class="list-mini">${cx.data.slice(0, 6).map(l => `<div class="lm" data-cx="${l.id}"><div><div>${esc(l.descricao || l.categoria)}</div><div class="small mute">${dataBR(l.data)} · ${esc(l.categoria)}</div></div><div class="num ${l.tipo === 'entrada' ? 'ok' : 'erro'}">${l.tipo === 'entrada' ? '+' : '−'}${brl(l.valor)}</div></div>`).join('')}</div>` : '<div class="empty">Nenhum lançamento ainda.</div>'}
        </div>
      </div>
      <div>
        <div class="box">
          <div class="box-head"><h2>Contas até ${dataBR(em7).slice(0, 5)}</h2><button class="btn ghost sm" data-go="contas">Contas</button></div>
          ${contas.data.length ? `<div class="list-mini">${contas.data.map(c => `<div class="lm" data-conta="${c.id}"><div><div>${esc(c.descricao)}</div><div class="small ${c.vencimento < hoje() ? 'erro' : 'mute'}">${c.vencimento < hoje() ? 'Venceu' : 'Vence'} ${dataBR(c.vencimento)} · ${esc(c.natureza)}</div></div><div class="num ${c.tipo === 'pagar' ? 'erro' : 'ok'}">${c.tipo === 'pagar' ? '−' : '+'}${brl(c.valor)}</div></div>`).join('')}</div>` : '<div class="empty">Nada vencendo nos próximos 7 dias.</div>'}
        </div>
        <div class="box">
          <div class="box-head"><h2>Metas de ${nomeMes}</h2><button class="btn ghost sm" id="a-metas">Definir</button></div>
          <div style="padding:16px 18px 4px">${barraMeta('Vendas', vendasMes, metaV, brl)}${barraMeta('Peças vendidas', pecasMes, metaP, num)}</div>
        </div>
        <div class="box">
          <div class="box-head"><h2>Orçamento de ${nomeMes}</h2><button class="btn ghost sm" id="a-orc">Definir</button></div>
          ${estourados.length ? `<div class="small erro" style="padding:10px 18px 0">Passou do teto: ${estourados.map(o => esc(o.categoria)).join(', ')}</div>` : ''}
          ${blocoOrcamento(orcR.data, gastosMes)}
        </div>
        <div class="box">
          <div class="box-head"><h2>Atalhos</h2></div>
          <div class="atalhos">
            <button class="btn ghost" id="a-ent">+ Entrada de estoque</button>
            <button class="btn ghost" id="a-item">+ Novo item</button>
            <button class="btn ghost" id="a-ped2">+ Pedido</button>
            <button class="btn ghost" id="a-cx2">+ Lançamento</button>
          </div>
        </div>
        <div class="box">
          <div class="box-head"><h2>Repor estoque</h2><button class="btn ghost sm" data-go="estoque">Estoque</button></div>
          ${baixo.length ? `<div class="list-mini">${baixo.slice(0, 10).map(i => `<div class="lm" data-item="${i.id}"><div><div>${esc(nomeItem(i))}</div><div class="small mute">Mínimo ${num(i.estoque_minimo)} ${esc(i.unidade)}</div></div><div class="num erro serif" style="font-size:18px">${num(i.quantidade)}</div></div>`).join('')}</div>` : '<div class="empty">Nada abaixo do mínimo.</div>'}
        </div>
      </div>
    </div>`;
  bindHead(v);
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => irPara(b.dataset.go));
  v.querySelectorAll('[data-pedido]').forEach(r => r.onclick = () => formPedido(r.dataset.pedido));
  v.querySelectorAll('[data-item]').forEach(r => r.onclick = () => detalheItem(r.dataset.item));
  v.querySelectorAll('[data-cx]').forEach(r => r.onclick = () => formCaixa(cx.data.find(l => l.id === r.dataset.cx)));
  v.querySelectorAll('[data-conta]').forEach(r => r.onclick = () => formConta(contas.data.find(c => c.id === r.dataset.conta)));
  $('#a-ped').onclick = $('#a-ped2').onclick = () => formPedido();
  $('#a-cx').onclick = $('#a-cx2').onclick = () => formCaixa();
  $('#a-ent').onclick = () => formMovimento(null, 'entrada');
  $('#a-metas').onclick = () => formMetas();
  $('#a-orc').onclick = () => formOrcamentos();
  $('#a-item').onclick = () => formItem();
  fab(() => formPedido());
}
