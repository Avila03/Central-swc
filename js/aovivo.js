import { $, sb, state, toast } from './core.js';
import { carregarAvisos } from './pedidos.js';
import { renderView } from './shell.js';

export const TABELAS_AO_VIVO = ['central_itens', 'central_mov_estoque', 'central_pedidos', 'central_pedido_itens', 'central_caixa', 'central_contas',
  'central_avisos_site', 'central_orcamentos', 'central_metas', 'central_socios', 'central_rateios', 'central_cobrancas', 'central_membros', 'central_convites', 'central_log'];

export const aoVivo = { canal: null, timer: null, pendente: false, status: 'conectando' };

export function iniciarTempoReal() {
  if (aoVivo.canal) return;
  let ch = sb.channel('swc-central');
  TABELAS_AO_VIVO.forEach(t => { ch = ch.on('postgres_changes', { event: '*', schema: 'public', table: t }, (p) => mudouNoBanco(p)); });
  aoVivo.canal = ch.subscribe((st) => { aoVivo.status = st === 'SUBSCRIBED' ? 'ok' : st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' || st === 'CLOSED' ? 'off' : 'conectando'; pintarStatus(); });
}

export function pararTempoReal() { if (aoVivo.canal) { sb.removeChannel(aoVivo.canal); aoVivo.canal = null; } }

export function pintarStatus() {
  document.querySelectorAll('.aovivo').forEach(el => { el.dataset.st = aoVivo.status; el.title = aoVivo.status === 'ok' ? 'Atualizando em tempo real' : aoVivo.status === 'off' ? 'Sem conexão ao vivo. Reconectando…' : 'Conectando…'; el.querySelector('span').textContent = aoVivo.status === 'ok' ? 'ao vivo' : aoVivo.status === 'off' ? 'offline' : 'conectando'; });
}

export function mudouNoBanco(p) {
  if (p.table === 'central_membros' && (p.old?.user_id === state.user?.id) && p.eventType === 'DELETE') { toast('Seu acesso foi removido.', 5000); return setTimeout(() => sb.auth.signOut(), 1500); }
  clearTimeout(aoVivo.timer);
  aoVivo.timer = setTimeout(atualizarAoVivo, 450);
}

export function atualizarAoVivo() {
  if (!state.membro) return;
  const ativo = document.activeElement;
  // não atrapalha quem está digitando na busca/formulário da página: atualiza quando sair do campo
  if (ativo && $('#view')?.contains(ativo) && /INPUT|TEXTAREA|SELECT/.test(ativo.tagName)) {
    if (!aoVivo.pendente) { aoVivo.pendente = true; ativo.addEventListener('blur', () => { aoVivo.pendente = false; atualizarAoVivo(); }, { once: true }); }
    return;
  }
  const y = window.scrollY;
  renderView().then(() => window.scrollTo(0, y));
  if (!['inicio', 'pedidos'].includes(state.tab)) carregarAvisos().catch(() => {});
}

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && state.membro) { if (!aoVivo.canal) iniciarTempoReal(); atualizarAoVivo(); } });
