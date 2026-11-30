import { lerRevisao } from './api.js';
import { $, sb, state, toast } from './core.js';
import { carregarAvisos } from './pedidos.js';
import { renderView } from './shell.js';

// O painel consulta o contador de alterações do banco a cada poucos segundos e se redesenha quando muda.
export const aoVivo = { canal: null, timer: null, pendente: false, status: 'conectando', rev: null };
const INTERVALO = 5000;

async function consultar() {
  if (!aoVivo.canal) return;
  if (document.visibilityState === 'visible') {
    try {
      const rev = await lerRevisao();
      const mudou = aoVivo.rev !== null && rev !== aoVivo.rev;
      aoVivo.rev = rev;
      if (aoVivo.status !== 'ok') { aoVivo.status = 'ok'; pintarStatus(); }
      if (mudou) mudouNoBanco({});
    } catch (e) {
      if (e?.code === 'sem_acesso') { pararTempoReal(); toast('Seu acesso foi removido.', 5000); return setTimeout(() => sb.auth.signOut(), 1500); }
      if (aoVivo.status !== 'off') { aoVivo.status = 'off'; pintarStatus(); }
    }
  }
  if (aoVivo.canal) aoVivo.canal = setTimeout(consultar, INTERVALO);
}

export function iniciarTempoReal() {
  if (aoVivo.canal) return;
  aoVivo.canal = setTimeout(consultar, 0);
}

export function pararTempoReal() { if (aoVivo.canal) { clearTimeout(aoVivo.canal); aoVivo.canal = null; aoVivo.rev = null; } }

export function pintarStatus() {
  document.querySelectorAll('.aovivo').forEach(el => { el.dataset.st = aoVivo.status; el.title = aoVivo.status === 'ok' ? 'Atualizando em tempo real' : aoVivo.status === 'off' ? 'Sem conexão ao vivo. Reconectando…' : 'Conectando…'; el.querySelector('span').textContent = aoVivo.status === 'ok' ? 'ao vivo' : aoVivo.status === 'off' ? 'offline' : 'conectando'; });
}

export function mudouNoBanco() {
  clearTimeout(aoVivo.timer);
  aoVivo.timer = setTimeout(atualizarAoVivo, 300);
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
