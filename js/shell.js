import { aoVivo, iniciarTempoReal, pintarStatus } from './aovivo.js';
import { viewCaixa } from './caixa.js';
import { viewCalculadora } from './calculadora.js';
import { viewContas } from './contas.js';
import { viewSocios } from './socios.js';
import { $, erro, esc, state } from './core.js';
import { viewConta, viewEquipe, viewLog, viewMais } from './equipe.js';
import { viewEstoque } from './estoque.js';
import { viewInicio } from './inicio.js';
import { carregarAvisos, viewPedidos } from './pedidos.js';
import { viewRelatorios } from './relatorios.js';
import { gravarRota, irPara, reabrirDaRota, rotaState } from './rotas.js';
import { ICON, LET, esqueleto } from './ui.js';

export const TABS = () => [
  ['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['caixa', 'Caixa'], ['contas', 'Contas'], ['socios', 'Sócios'],
  ['sep'], ['calculadora', 'Calculadora'], ['relatorios', 'Relatórios'],
  ['sep'], ['equipe', 'Equipe'], ...(state.membro.papel === 'dono' ? [['log', 'Log de atividades']] : []), ['conta', 'Minha conta'],
];

export const NOTION = { organizacao: 'https://www.notion.so/41fb54ab0a5f812d9a92f6ea2999d48a', tarefas: 'https://www.notion.so/41fb54ab0a5f816ebaa9f6a72822b326' };
export const MOBILE_TABS = [['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['caixa', 'Caixa'], ['mais', 'Mais']];

export function render() {
  const tab = state.tab;
  const ativoMobile = ['equipe', 'log', 'conta', 'mais', 'contas', 'socios', 'calculadora', 'relatorios'].includes(tab) ? 'mais' : tab;
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="side">
      <div class="marca">${LET()}<div class="eyebrow">Central · EST 2026</div><div class="aovivo" data-st="${aoVivo.status}"><i></i><span>conectando</span></div></div>
      <nav class="menu">${TABS().map(([k, l]) => k === 'sep' ? '<div class="sep"></div>' :
        `<button data-tab="${k}" class="${tab === k ? 'on' : ''}">${ICON[k] || ''}${l}</button>`).join('')}</nav>
      <div class="notion"><div class="eyebrow" style="margin:0 0 6px 12px">Notion</div>
        <a href="${NOTION.organizacao}" target="_blank" rel="noopener">${ICON.notion}Organização<span>↗</span></a>
        <a href="${NOTION.tarefas}" target="_blank" rel="noopener">${ICON.tarefas}Tarefas SWC<span>↗</span></a></div>
      <div class="quem"><div class="n">${esc(state.membro.nome)} <span class="pill ${state.membro.papel === 'dono' ? 'ouro' : ''}" style="margin-left:4px">${state.membro.papel === 'dono' ? 'Dono' : 'Sócio'}</span></div>
        <div class="e">${esc(state.user.email)}</div></div>
    </aside>
    <div>
      <header class="mtop"><div class="b">${LET()}</div><div class="aovivo" data-st="${aoVivo.status}"><i></i><span>conectando</span></div><button class="iconbtn" id="recarregar-m" aria-label="Atualizar">↻</button></header>
      <main class="main"><div class="wrap" id="view" aria-busy="true">${esqueleto(tab)}</div></main>
    </div>
  </div>
  <nav class="mnav">${MOBILE_TABS.map(([k, l]) => `<button data-tab="${k}" class="${ativoMobile === k ? 'on' : ''}">${ICON[k]}${l}</button>`).join('')}</nav>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => irPara(b.dataset.tab));
  $('#recarregar-m').onclick = () => renderView();
  iniciarTempoReal(); pintarStatus();
  renderView();
  if (!['inicio', 'pedidos'].includes(tab)) carregarAvisos().catch(() => {});
}

export async function renderView() {
  const v = $('#view');
  const views = { inicio: viewInicio, pedidos: viewPedidos, estoque: viewEstoque, caixa: viewCaixa, equipe: viewEquipe, log: viewLog, contas: viewContas, socios: viewSocios, calculadora: viewCalculadora, relatorios: viewRelatorios, conta: viewConta, mais: viewMais };
  try {
    await (views[state.tab] || viewInicio)(v);
    v.removeAttribute('aria-busy');
    gravarRota();
    if (rotaState.carregando) { rotaState.carregando = false; reabrirDaRota(); }
  }
  catch (e) { erro(e); v.innerHTML = `<div class="empty">Não deu pra carregar. <button class="btn ghost sm" onclick="location.reload()">Tentar de novo</button></div>`; }
}
