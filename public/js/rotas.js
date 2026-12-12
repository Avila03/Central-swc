import { formCaixa } from './caixa.js';
import { contasState, formConta } from './contas.js';
import { $, mesAtual, sb, state } from './core.js';
import { logState } from './equipe.js';
import { detalheItem, detalheModelo } from './estoque.js';
import { formPedido } from './pedidos.js';
import { relState } from './relatorios.js';
import { calState } from './calendario.js';
import { render, renderView } from './shell.js';
import { closeSheet } from './ui.js';

export const ROTAS = { inicio: '/', pedidos: '/pedidos', estoque: '/estoque', caixa: '/dinheiro', contas: '/dinheiro/contas', socios: '/dinheiro/socios', assinaturas: '/dinheiro/assinaturas', calendario: '/dinheiro/calendario', calculadora: '/calculadora',
  relatorios: '/relatorios', cupons: '/cupons', equipe: '/equipe', log: '/log', conta: '/conta', mais: '/mais' };

export const TAB_DA_ROTA = { ...Object.fromEntries(Object.entries(ROTAS).map(([k, v]) => [v, k])), '/caixa': 'caixa', '/contas': 'contas', '/socios': 'socios' };

export const rotaState = { abrir: null, carregando: true };

export function lerRota() {
  const path = decodeURIComponent(location.pathname).replace(/\/+$/, '') || '/';
  state.tab = TAB_DA_ROTA[path] || 'inicio';
  const q = new URLSearchParams(location.search);
  state.busca = q.get('q') || '';
  if (q.get('aba')) state.filtros.estoque = q.get('aba');
  if (q.get('filtro')) state.filtros.pedidos = q.get('filtro');
  if (q.get('mes') && state.tab === 'caixa') state.filtros.caixa = q.get('mes');
  if (q.get('mes') && state.tab === 'relatorios') relState.mes = q.get('mes');
  if (state.tab === 'calendario') calState.mes = /^\d{4}-\d{2}$/.test(q.get('mes') || '') ? q.get('mes') : null;
  if (state.tab === 'contas') { if (q.get('filtro')) contasState.filtro = q.get('filtro'); if (q.get('tipo')) contasState.tipo = q.get('tipo'); }
  if (state.tab === 'log') { logState.user = q.get('quem') || ''; logState.tabela = q.get('tabela') || ''; }
  rotaState.abrir = q.get('abrir');
}

export function urlAtual() {
  const q = new URLSearchParams();
  const t = state.tab;
  if (state.busca) q.set('q', state.busca);
  if (t === 'estoque' && state.filtros.estoque) q.set('aba', state.filtros.estoque);
  if (t === 'pedidos' && state.filtros.pedidos !== 'Ativos') q.set('filtro', state.filtros.pedidos);
  if (t === 'caixa' && state.filtros.caixa !== mesAtual()) q.set('mes', state.filtros.caixa);
  if (t === 'relatorios' && relState.mes) q.set('mes', relState.mes);
  if (t === 'calendario' && calState.mes) q.set('mes', calState.mes);
  if (t === 'contas') { if (contasState.filtro !== 'Pendentes') q.set('filtro', contasState.filtro); if (contasState.tipo !== 'Todas') q.set('tipo', contasState.tipo); }
  if (t === 'log') { if (logState.user) q.set('quem', logState.user); if (logState.tabela) q.set('tabela', logState.tabela); }
  if (rotaState.abrir) q.set('abrir', rotaState.abrir);
  const qs = q.toString();
  return (ROTAS[t] || '/') + (qs ? '?' + qs : '');
}

export function gravarRota(novaEntrada = false) {
  const u = urlAtual();
  if (u === location.pathname + location.search) return;
  history[novaEntrada ? 'pushState' : 'replaceState']({}, '', u);
}

export function irPara(tab, parcial = false) {
  state.tab = tab; state.busca = ''; rotaState.abrir = null; closeSheet(true); gravarRota(true);
  if (parcial && $('#sub-dinheiro')) { $('#sub-dinheiro').innerHTML = '<div class="empty">Carregando…</div>'; renderView(); } else render();
  window.scrollTo(0, 0);
}

window.addEventListener('popstate', () => { if (!state.membro) return; closeSheet(true); lerRota(); render(); });

export function marcarAberto(chave) { rotaState.abrir = chave; gravarRota(); }

export async function reabrirDaRota() {
  const a = rotaState.abrir; if (!a) return;
  const i = a.indexOf(':'), tipo = a.slice(0, i), id = a.slice(i + 1);
  try {
    if (tipo === 'modelo') await detalheModelo(id);
    else if (tipo === 'item') await detalheItem(id);
    else if (tipo === 'pedido') await formPedido(id);
    else if (tipo === 'conta') { const { data } = await sb.from('central_contas').select('*').eq('id', id).maybeSingle(); data ? formConta(data) : marcarAberto(null); }
    else if (tipo === 'caixa') { const { data } = await sb.from('central_caixa').select('*').eq('id', id).maybeSingle(); data ? formCaixa(data) : marcarAberto(null); }
  } catch { marcarAberto(null); }
}
