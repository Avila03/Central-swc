import { $, brl, dataBR, dataHoraBR, erro, esc, num, sb, state, toast } from './core.js';
import { assinarPush, chavePush, listarSessoes, sairDosOutros, sairPush, testarPush } from './api.js';
import { nomeItem } from './estoque.js';
import { irPara } from './rotas.js';
import { render } from './shell.js';
import { NOTION } from './shell.js';
import { ICON, bindHead, confirmar, formData, pageHead } from './ui.js';
import { formSociedade } from './socios.js';

export async function viewConta(v) {
  const { data: ses } = await listarSessoes();
  const lista = ses?.sessoes || [];
  v.innerHTML = `${pageHead('Acesso', 'Minha conta')}
    <div class="cols"><div class="box"><div class="box-head"><h2>Trocar senha</h2></div><div style="padding:18px">
      <form id="f"><div class="field"><label>Nova senha</label><input name="s" type="password" minlength="8" required autocomplete="new-password" placeholder="mínimo 8 caracteres"></div>
      <button class="btn">Salvar nova senha</button><p class="small mute">Trocar a senha desconecta os outros aparelhos.</p></form></div></div>
      <div class="box"><div class="box-head"><h2>Aparelhos conectados</h2><span class="small mute">${esc(state.user.email)}</span></div>
        <div class="tbl-wrap"><table class="tbl"><tbody>${lista.map(x => `<tr style="cursor:default"><td><div class="t">${esc(x.aparelho || 'Aparelho')}${x.atual ? ' <span class="pill ok">este</span>' : ''}</div>
          <div class="s">entrou ${dataHoraBR(x.criado_em)} · vale até ${dataBR(String(x.expira_em).slice(0, 10))}</div></td></tr>`).join('') || '<tr><td class="mute">—</td></tr>'}</tbody></table></div>
        <div style="padding:14px 18px;display:flex;gap:10px;flex-wrap:wrap">${lista.length > 1 ? '<button class="btn ghost" id="outros">Sair de todos os outros</button>' : ''}<button class="btn danger" id="sair">Sair deste aparelho</button></div></div></div>
    <div class="box" id="notif"><div class="box-head"><h2>Notificações neste aparelho</h2></div><div style="padding:16px 18px" id="notif-corpo"><span class="mute">Verificando…</span></div></div>`;
  bindHead(v);
  $('#f').onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return erro(error); e.target.reset(); toast('Senha alterada'); viewConta(v); };
  $('#sair').onclick = () => sb.auth.signOut();
  pintarNotificacoes();
  const o = $('#outros');
  if (o) o.onclick = async () => {
    if (!await confirmar(`Desconectar os outros ${lista.length - 1} aparelho(s)? Eles vão precisar entrar de novo.`, { ok: 'Desconectar' })) return;
    const { error } = await sairDosOutros(); if (error) return erro(error);
    toast('Outros aparelhos desconectados'); viewConta(v);
  };
}

export async function viewEquipe(v) {
  const dono = state.membro.papel === 'dono';
  const [m, c, sc] = await Promise.all([
    sb.from('central_membros').select('*').order('criado_em'),
    dono ? sb.from('central_convites').select('*').order('criado_em') : Promise.resolve({ data: [] }),
    sb.from('central_socios').select('*').order('participacao', { ascending: false }).order('nome'),
  ]);
  if (m.error) throw m.error; if (sc.error) throw sc.error;
  const contaDe = (s) => m.data.find(x => x.user_id === s.user_id);
  v.innerHTML = `${pageHead('Sociedade e acessos ao painel', 'Equipe')}
    <div class="box"><div class="box-head"><h2>Sociedade</h2>${dono ? '<button class="btn ghost sm" id="soc">Editar % e contas</button>' : ''}</div>
      <table class="tbl"><thead><tr><th>Sócio</th><th class="r">Participação</th><th>Conta no painel</th></tr></thead><tbody>
      ${sc.data.map(s => { const ct = contaDe(s); return `<tr style="cursor:default"><td class="t">${esc(s.nome)}</td><td class="r num">${num(s.participacao)}%</td>
        <td>${ct ? `<span class="pill ok">${esc(ct.email)}</span>` : '<span class="pill">sem conta ligada</span>'}</td></tr>`; }).join('')}
      </tbody></table>
      <p class="small mute" style="padding:0 18px 14px">A participação é usada na divisão de compras pagas do bolso. Cada sócio precisa estar ligado à própria conta para confirmar o que recebe.</p></div>
    <div class="cols">
      <div>
        <div class="box"><div class="box-head"><h2>Membros</h2></div>
          <table class="tbl"><thead><tr><th>Nome</th><th class="hide-m">E-mail</th><th>Papel</th>${dono ? '<th></th>' : ''}</tr></thead><tbody>
          ${m.data.map(x => `<tr style="cursor:default"><td class="t">${esc(x.nome)}<div class="s hide-d">${esc(x.email)}</div></td><td class="hide-m mute">${esc(x.email)}</td>
            <td><span class="pill ${x.papel === 'dono' ? 'ouro' : ''}">${x.papel === 'dono' ? 'Dono' : 'Sócio'}</span></td>
            ${dono ? `<td class="r">${x.user_id !== state.user.id ? `<button class="btn danger sm" data-rm="${x.user_id}">Remover acesso</button>` : ''}</td>` : ''}</tr>`).join('')}
          </tbody></table></div>
        ${dono && c.data.length ? `<div class="box"><div class="box-head"><h2>Convites pendentes</h2></div>
          <table class="tbl"><tbody>${c.data.map(x => `<tr style="cursor:default"><td class="t">${esc(x.nome)}</td><td class="mute">${esc(x.email)}</td><td class="r"><button class="btn ghost sm" data-cc="${esc(x.email)}">Cancelar</button></td></tr>`).join('')}</tbody></table></div>` : ''}
      </div>
      ${dono ? `<div class="box"><div class="box-head"><h2>Convidar sócio</h2></div><div style="padding:18px">
        <form id="f"><div class="field"><label>Nome</label><input name="nome" required></div><div class="field"><label>E-mail</label><input name="email" type="email" required></div>
        <button class="btn block">Adicionar convite</button></form>
        <p class="small mute">Depois do convite, a pessoa abre o SWC Central e toca em "Criar conta" com esse e-mail. Sócios podem criar, editar e excluir tudo, mas não veem o log.</p></div></div>` : ''}
    </div>`;
  bindHead(v);
  if (!dono) return;
  $('#soc').onclick = () => formSociedade(sc.data);
  $('#f').onsubmit = async (e) => {
    e.preventDefault(); const d = formData(e.target);
    const { error } = await sb.from('central_convites').insert({ nome: d.nome.trim(), email: d.email.trim().toLowerCase(), papel: 'socio' });
    if (error) return erro(error);
    toast('Convite criado'); viewEquipe(v);
  };
  v.querySelectorAll('[data-cc]').forEach(b => b.onclick = async () => {
    if (!await confirmar(`Cancelar o convite de ${b.dataset.cc}?`)) return;
    const { error } = await sb.from('central_convites').delete().eq('email', b.dataset.cc); if (error) return erro(error); viewEquipe(v);
  });
  v.querySelectorAll('[data-rm]').forEach(b => b.onclick = async () => {
    const x = m.data.find(y => y.user_id === b.dataset.rm);
    if (!await confirmar(`Remover o acesso de ${x.nome}? A conta continua existindo, mas não entra mais no painel.`)) return;
    const { error } = await sb.from('central_membros').delete().eq('user_id', x.user_id); if (error) return erro(error); viewEquipe(v);
  });
}

export const logState = { pagina: 0, user: '', tabela: '' };

export async function viewLog(v) {
  if (state.membro.papel !== 'dono') { state.tab = 'inicio'; return render(); }
  const { pagina, user, tabela } = logState;
  let q = sb.from('central_log').select('*').order('em', { ascending: false }).range(pagina * 50, pagina * 50 + 49);
  if (user) q = q.eq('usuario_nome', user);
  if (tabela) q = q.eq('tabela', tabela);
  const [{ data, error }, mem] = await Promise.all([q, sb.from('central_membros').select('nome')]);
  if (error) throw error;
  v.innerHTML = `${pageHead('Visível só pra você', 'Log de atividades')}
    <div class="toolbar">
      <div class="chips"><button class="chip ${!user ? 'on' : ''}" data-u="">Todos</button>${(mem.data || []).map(x => `<button class="chip ${user === x.nome ? 'on' : ''}" data-u="${esc(x.nome)}">${esc(x.nome)}</button>`).join('')}</div>
      <div class="chips"><button class="chip ${!tabela ? 'on' : ''}" data-tb="">Tudo</button>${['pedidos', 'itens', 'mov_estoque', 'caixa', 'membros', 'convites'].map(t => `<button class="chip ${tabela === t ? 'on' : ''}" data-tb="${t}">${NOMES_TABELA[t]}</button>`).join('')}</div>
    </div>
    <div class="box">${data.length ? `<table class="tbl"><thead><tr><th>Quando</th><th>Quem</th><th>Ação</th><th>O quê</th></tr></thead><tbody>
      ${data.map(l => `<tr data-l="${l.id}"><td class="num mute">${dataHoraBR(l.em)}</td><td class="t">${esc(l.usuario_nome)}</td>
        <td><span class="pill ${l.acao === 'excluiu' ? 'erro' : l.acao === 'criou' ? 'ok' : 'ouro'}">${l.acao}</span> <span class="s">${esc(NOMES_TABELA[l.tabela] || l.tabela)}</span></td>
        <td>${esc(resumoReg(l.tabela, l.depois || l.antes))}<div class="diff hidden" id="d${l.id}" style="margin-top:6px"></div></td></tr>`).join('')}
    </tbody></table>` : '<div class="empty">Nada registrado com esse filtro.</div>'}</div>
    <div style="display:flex;justify-content:space-between">${pagina > 0 ? '<button class="btn ghost sm" id="prev">‹ Mais recentes</button>' : '<span></span>'}${data.length === 50 ? '<button class="btn ghost sm" id="next">Mais antigos ›</button>' : ''}</div>`;
  bindHead(v);
  v.querySelectorAll('[data-u]').forEach(b => b.onclick = () => { logState.user = b.dataset.u; logState.pagina = 0; viewLog(v); });
  v.querySelectorAll('[data-tb]').forEach(b => b.onclick = () => { logState.tabela = b.dataset.tb; logState.pagina = 0; viewLog(v); });
  const p = $('#prev'); if (p) p.onclick = () => { logState.pagina--; viewLog(v); };
  const n = $('#next'); if (n) n.onclick = () => { logState.pagina++; viewLog(v); };
  v.querySelectorAll('[data-l]').forEach(r => r.onclick = () => {
    const l = data.find(x => String(x.id) === r.dataset.l), box = $('#d' + l.id);
    if (!box.classList.contains('hidden')) return box.classList.add('hidden');
    const a = l.antes || {}, d = l.depois || {};
    const keys = [...new Set([...Object.keys(a), ...Object.keys(d)])].filter(k => !IGNORAR.includes(k));
    const fmt = (x) => x == null || x === '' ? '—' : esc(x);
    let html = '';
    if (l.acao === 'editou') html = keys.filter(k => JSON.stringify(a[k]) !== JSON.stringify(d[k])).map(k => `<div><span class="mute">${esc(k)}:</span> ${fmt(a[k])} → <b>${fmt(d[k])}</b></div>`).join('');
    else html = keys.map(k => `<div><span class="mute">${esc(k)}:</span> ${fmt((l.acao === 'excluiu' ? a : d)[k])}</div>`).join('');
    box.innerHTML = html || '<div class="mute">Sem mudança visível.</div>'; box.classList.remove('hidden');
  });
}

export const NOMES_TABELA = { itens: 'Item de estoque', pedidos: 'Pedido', mov_estoque: 'Movimentação', pedido_itens: 'Peça de pedido', caixa: 'Caixa', membros: 'Equipe', convites: 'Convite', contas: 'Conta', socios: 'Sócio', rateios: 'Compra dividida', cobrancas: 'Cobrança entre sócios', assinaturas: 'Assinatura', orcamentos: 'Orçamento', metas: 'Meta', avisos_site: 'Aviso do site', cupons: 'Cupom' };

export const IGNORAR = ['id', 'criado_em', 'atualizado_em', 'item_id', 'pedido_id', 'mov_id', 'user_id'];

export function resumoReg(tabela, r) {
  if (!r) return '';
  if (tabela === 'itens') return nomeItem(r);
  if (tabela === 'pedidos') return `#${r.numero} · ${r.cliente_nome || 'Sem nome'} · ${r.status}`;
  if (tabela === 'mov_estoque') return `${r.tipo === 'entrada' ? '+' : '−'}${num(r.quantidade)} · ${r.motivo || ''}`;
  if (tabela === 'pedido_itens') return `${num(r.quantidade)}× ${r.descricao}`;
  if (tabela === 'caixa') return `${r.tipo === 'entrada' ? '+' : '−'}${brl(r.valor)} · ${r.descricao || r.categoria}`;
  if (tabela === 'assinaturas') return `${r.nome} · ${brl(r.valor)} · ${r.ciclo}`;
  if (tabela === 'contas' || tabela === 'rateios') return `${r.descricao} · ${brl(r.valor ?? r.valor_total)}`;
  if (tabela === 'cobrancas') return `${brl(r.valor)}${r.parcelas ? ` · parcela ${r.parcela}/${r.parcelas}` : ''} · ${r.status}`;
  return r.nome || r.email || r.descricao || '';
}

// ---------- notificações (Web Push) ----------
const b64ParaBytes = (b64) => { const p = '='.repeat((4 - b64.length % 4) % 4); const r = atob((b64 + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map(c => c.charCodeAt(0))); };
async function pintarNotificacoes() {
  const corpo = $('#notif-corpo'); if (!corpo) return;
  const iOS = /iPhone|iPad/.test(navigator.userAgent), app = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  const suporta = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
  const eventos = '<p class="small mute">Avisa quando: um pedido é pago no site, um sócio marca que pagou você, e às 9h um resumo das contas e assinaturas do dia.</p>';
  if (!suporta) {
    corpo.innerHTML = iOS && !app
      ? `<p>No iPhone, as notificações funcionam com a Central na Tela de Início: no Safari, toque em <b>Compartilhar</b> → <b>Adicionar à Tela de Início</b>, abra por lá e volte aqui.</p>${eventos}`
      : `<p class="mute">Este navegador não aceita notificações.</p>`;
    return;
  }
  const reg = await navigator.serviceWorker.ready;
  const sub = await reg.pushManager.getSubscription();
  const negado = Notification.permission === 'denied';
  corpo.innerHTML = `${sub ? '<p><span class="pill ok">ligadas</span> Este aparelho recebe os avisos da Central.</p>' : negado ? '<p class="erro">As notificações estão bloqueadas para a Central. Libere nos ajustes do aparelho/navegador.</p>' : '<p>Ligue para receber avisos neste aparelho.</p>'}
    ${eventos}<div style="display:flex;gap:10px;flex-wrap:wrap">${sub ? '<button class="btn ghost" id="n-teste">Mandar um teste</button><button class="btn ghost" id="n-off">Desligar</button>' : negado ? '' : '<button class="btn" id="n-on">Ligar notificações</button>'}</div>`;
  const on = $('#n-on');
  if (on) on.onclick = async () => {
    on.disabled = true;
    try {
      const perm = await Notification.requestPermission();
      if (perm !== 'granted') { toast('Permissão não concedida'); return pintarNotificacoes(); }
      const { data, error } = await chavePush(); if (error) throw error;
      const nova = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ParaBytes(data.chave) });
      const r = await assinarPush(nova.toJSON()); if (r.error) throw r.error;
      toast('Notificações ligadas'); await testarPush();
    } catch (e) { erro(e); }
    pintarNotificacoes();
  };
  const off = $('#n-off');
  if (off) off.onclick = async () => { const s = await reg.pushManager.getSubscription(); if (s) { await sairPush(s.endpoint); await s.unsubscribe(); } toast('Notificações desligadas'); pintarNotificacoes(); };
  const t = $('#n-teste'); if (t) t.onclick = async () => { const r = await testarPush(); if (r.error) return erro(r.error); toast('Teste enviado'); };
}
