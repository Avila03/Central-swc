import { aoVivo, iniciarTempoReal, pintarStatus } from './aovivo.js';
import { abrirBusca, botaoBusca } from './busca.js';
import { viewCaixa } from './caixa.js';
import { viewCalculadora } from './calculadora.js';
import { viewContas } from './contas.js';
import { viewSocios } from './socios.js';
import { viewAssinaturas } from './assinaturas.js';
import { viewCalendario } from './calendario.js';
import { $, erro, esc, state } from './core.js';
import { viewConta, viewEquipe, viewLog } from './equipe.js';
import { viewCupons } from './cupons.js';
import { viewEstoque } from './estoque.js';
import { viewInicio, abrirRegistrar } from './inicio.js';
import { carregarAvisos, viewPedidos } from './pedidos.js';
import { viewRelatorios } from './relatorios.js';
import { gravarRota, irPara, reabrirDaRota, rotaState } from './rotas.js';
import { ICON, LET, closeSheet, esqueleto, openSheet, sheetHead } from './ui.js';

// menu lateral com todas as abas (painel pensado para o computador); no celular, 4 atalhos + Menu
export const DINHEIRO = [['caixa', 'Lançamentos'], ['contas', 'Contas'], ['assinaturas', 'Assinaturas'], ['socios', 'Entre sócios'], ['calendario', 'Calendário']];
export const TABS = () => [['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['dinheiro', 'Dinheiro'], ['cupons', 'Cupons'], ['relatorios', 'Relatórios'], ['calculadora', 'Calculadora']];
export const TABS_EQUIPE = () => [['equipe', 'Equipe'], ...(state.membro?.papel === 'dono' ? [['log', 'Log']] : []), ['conta', 'Minha conta']];
const grupoDe = (tab) => DINHEIRO.some(([k]) => k === tab) ? 'dinheiro' : tab;

export const NOTION = { organizacao: 'https://www.notion.so/41fb54ab0a5f812d9a92f6ea2999d48a', tarefas: 'https://www.notion.so/41fb54ab0a5f816ebaa9f6a72822b326' };
export const MOBILE_TABS = [['inicio', 'Início'], ['pedidos', 'Pedidos'], ['estoque', 'Estoque'], ['dinheiro', 'Dinheiro']];
const NO_MENU_MOBILE = () => [...TABS().slice(4), ...TABS_EQUIPE()];

export function render() {
  const tab = state.tab;
  const ativo = grupoDe(tab);
  $('#app').innerHTML = `
  <div class="shell">
    <aside class="side">
      <div class="marca">${LET()}<div class="eyebrow">Central · EST 2026</div><div class="aovivo" data-st="${aoVivo.status}"><i></i><span>conectando</span></div></div>
      ${botaoBusca()}
      <nav class="menu">${TABS().map(([k, l]) => `<button data-tab="${k}" class="${ativo === k ? 'on' : ''}">${ICON[k] || ''}${l}</button>`).join('')}
        <div class="sep"></div>${TABS_EQUIPE().map(([k, l]) => `<button data-tab="${k}" class="${ativo === k ? 'on' : ''}">${ICON[k] || ''}${l}</button>`).join('')}</nav>
      <div class="notion"><div class="eyebrow" style="margin:0 0 6px 12px">Notion</div>
        <a href="${NOTION.organizacao}" target="_blank" rel="noopener">${ICON.notion}Organização<span>↗</span></a>
        <a href="${NOTION.tarefas}" target="_blank" rel="noopener">${ICON.tarefas}Tarefas SWC<span>↗</span></a></div>
      <div class="quem"><div class="n">${esc(state.membro.nome)} <span class="pill ${state.membro.papel === 'dono' ? 'ouro' : ''}" style="margin-left:4px">${state.membro.papel === 'dono' ? 'Dono' : 'Sócio'}</span></div>
        <div class="e">${esc(state.user.email)}</div></div>
    </aside>
    <div>
      <header class="mtop"><div class="b">${LET()}</div><div class="aovivo" data-st="${aoVivo.status}"><i></i><span>conectando</span></div><button class="iconbtn" id="busca-m" aria-label="Buscar">${ICON.busca}</button><button class="btn sm registrar-m" id="registrar-m">+ Registrar</button></header>
      <main class="main"><div class="wrap" id="view" aria-busy="true">${esqueleto(tab)}</div></main>
    </div>
  </div>
  <nav class="mnav">${MOBILE_TABS.map(([k, l]) => `<button data-tab="${k}" class="${ativo === k ? 'on' : ''}">${ICON[k]}${l}</button>`).join('')}
    <button id="menu-m" class="${NO_MENU_MOBILE().some(([k]) => k === ativo) ? 'on' : ''}">${ICON.mais}Menu</button></nav>`;
  document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => irPara(b.dataset.tab === 'dinheiro' ? 'caixa' : b.dataset.tab));
  $('#registrar-m').onclick = abrirRegistrar;
  $('#abrir-busca').onclick = abrirBusca; $('#busca-m').onclick = abrirBusca;
  $('#menu-m').onclick = menuMobile;
  iniciarTempoReal(); pintarStatus();
  renderView();
  if (!['inicio', 'pedidos'].includes(tab)) carregarAvisos().catch(() => {});
}

export async function renderView() {
  const v = $('#view');
  const views = { inicio: viewInicio, pedidos: viewPedidos, estoque: viewEstoque, caixa: viewCaixa, equipe: viewEquipe, log: viewLog, contas: viewContas, socios: viewSocios, assinaturas: viewAssinaturas, calendario: viewCalendario, calculadora: viewCalculadora, relatorios: viewRelatorios, conta: viewConta, cupons: viewCupons };
  try {
    let alvo = v;
    if (grupoDe(state.tab) === 'dinheiro') {
      // Dinheiro: um título e abas; cada aba desenha só o conteúdo dela
      if (!$('#sub-dinheiro')) v.innerHTML = `<div class="pagehead"><div><div class="eyebrow">Caixa, contas, assinaturas e acertos</div><h1>Dinheiro</h1></div></div>
        <div class="abas" id="abas-dinheiro">${DINHEIRO.map(([k, l]) => `<button class="aba" data-sub="${k}">${l}</button>`).join('')}</div><div id="sub-dinheiro"></div>`;
      v.querySelectorAll('[data-sub]').forEach(b => { b.classList.toggle('on', b.dataset.sub === state.tab); b.onclick = () => { if (b.dataset.sub !== state.tab) irPara(b.dataset.sub, true); }; });
      const abaOn = v.querySelector('[data-sub].on'); if (abaOn) abaOn.scrollIntoView({ block: 'nearest', inline: 'center' });
      alvo = $('#sub-dinheiro');
    }
    await (views[state.tab] || viewInicio)(alvo);
    v.removeAttribute('aria-busy');
    gravarRota();
    if (rotaState.carregando) { rotaState.carregando = false; reabrirDaRota(); }
  }
  catch (e) { erro(e); v.innerHTML = `<div class="empty">Não deu pra carregar. <button class="btn ghost sm" onclick="location.reload()">Tentar de novo</button></div>`; }
}

// celular: as abas que não cabem embaixo, numa lista
function menuMobile() {
  openSheet(`${sheetHead('Menu', 'SWC Central')}
    <div class="menu-m">${NO_MENU_MOBILE().map(([k, l]) => `<button data-ir="${k}" class="${state.tab === k ? 'on' : ''}">${ICON[k] || ''}<span>${l}</span></button>`).join('')}
      <a href="${NOTION.organizacao}" target="_blank" rel="noopener">${ICON.notion}<span>Notion · Organização ↗</span></a>
      <a href="${NOTION.tarefas}" target="_blank" rel="noopener">${ICON.tarefas}<span>Notion · Tarefas ↗</span></a></div>`, (el) => {
    el.querySelectorAll('[data-ir]').forEach(b => b.onclick = () => { closeSheet(); irPara(b.dataset.ir); });
  });
}
