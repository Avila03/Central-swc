import { $, brl, dataHoraBR, erro, esc, num, sb, state, toast } from './core.js';
import { nomeItem } from './estoque.js';
import { irPara } from './rotas.js';
import { render } from './shell.js';
import { NOTION } from './shell.js';
import { ICON, bindHead, confirmar, formData, pageHead } from './ui.js';

export async function viewMais(v) {
  const dono = state.membro.papel === 'dono';
  const item = (go, icone, t, d) => `<button class="mais-card" data-go="${go}">${ICON[icone] || ''}<b>${t}</b><span>${d}</span></button>`;
  const link = (href, icone, t, d) => `<a class="mais-card" href="${href}" target="_blank" rel="noopener">${ICON[icone] || ''}<b>${t} ↗</b><span>${d}</span></a>`;
  v.innerHTML = `${pageHead('Ferramentas e configurações', 'Mais')}
    <div class="mais-grid">
      ${item('cupons', 'cupons', 'Cupons', 'Descontos do site, usos e comissões')}
      ${item('relatorios', 'relatorios', 'Relatórios', 'Fechamento do mês, gráficos, metas e orçamento')}
      ${item('calculadora', 'calculadora', 'Calculadora', 'Preço de venda, taxas e margem')}
      ${item('equipe', 'equipe', 'Equipe', dono ? 'Convidar e gerenciar acessos' : 'Quem tem acesso')}
      ${dono ? item('log', 'log', 'Log de atividades', 'Tudo que foi criado, editado ou excluído') : ''}
      ${item('conta', 'conta', 'Minha conta', 'Senha e sair')}
      ${link(NOTION.organizacao, 'notion', 'Notion · Organização', 'Página da SWC no Notion')}
      ${link(NOTION.tarefas, 'tarefas', 'Notion · Tarefas', 'Sprints e tarefas da semana')}
    </div>`;
  v.querySelectorAll('[data-go]').forEach(b => b.onclick = () => irPara(b.dataset.go));
}

export async function viewConta(v) {
  v.innerHTML = `${pageHead('Acesso', 'Minha conta')}
    <div class="cols"><div class="box"><div class="box-head"><h2>Trocar senha</h2></div><div style="padding:18px">
      <form id="f"><div class="field"><label>Nova senha</label><input name="s" type="password" minlength="6" required autocomplete="new-password"></div><button class="btn">Salvar nova senha</button></form></div></div>
      <div class="box"><div class="box-head"><h2>Sessão</h2></div><div style="padding:18px"><p class="mute" style="margin-top:0">${esc(state.user.email)}</p><button class="btn danger" id="sair">Sair</button></div></div></div>`;
  bindHead(v);
  $('#f').onsubmit = async (e) => { e.preventDefault(); const { error } = await sb.auth.updateUser({ password: e.target.s.value }); if (error) return erro(error); e.target.reset(); toast('Senha alterada'); };
  $('#sair').onclick = () => sb.auth.signOut();
}

export async function viewEquipe(v) {
  const dono = state.membro.papel === 'dono';
  const [m, c] = await Promise.all([
    sb.from('central_membros').select('*').order('criado_em'),
    dono ? sb.from('central_convites').select('*').order('criado_em') : Promise.resolve({ data: [] }),
  ]);
  if (m.error) throw m.error;
  v.innerHTML = `${pageHead('Acessos ao painel', 'Equipe')}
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
