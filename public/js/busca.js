// Busca geral: um campo que procura em pedidos, estoque, contas, caixa, assinaturas e acertos entre sócios.
import { formAssinatura } from './assinaturas.js';
import { formCaixa } from './caixa.js';
import { formConta } from './contas.js';
import { $, brl, dataBR, erro, esc, sb } from './core.js';
import { detalheItem } from './estoque.js';
import { formPedido } from './pedidos.js';
import { detalheCupom } from './cupons.js';
import { irPara } from './rotas.js';
import { ICON, closeSheet, openSheet } from './ui.js';

const GRUPOS = { cupom: 'Cupons', pedido: 'Pedidos', item: 'Estoque', conta: 'Contas', caixa: 'Lançamentos', assinatura: 'Assinaturas', rateio: 'Entre sócios', cobranca: 'Entre sócios' };
let ultimo = '';

const linhaDe = async (t, id) => { const { data, error } = await sb.from(t).select('*').eq('id', id).single(); if (error) { erro(error); return null; } return data; };
const ABRIR = {
  pedido: (id) => formPedido(id),
  item: (id) => detalheItem(id),
  conta: async (id) => { const c = await linhaDe('central_contas', id); if (c) formConta(c); },
  caixa: async (id) => { const l = await linhaDe('central_caixa', id); if (l) formCaixa(l); },
  assinatura: async (id) => {
    const a = await linhaDe('central_assinaturas', id); if (!a) return;
    const { data: socios } = await sb.from('central_socios').select('id,nome,participacao,user_id').order('participacao', { ascending: false });
    formAssinatura(a, socios || []);
  },
  cupom: (id) => detalheCupom({ id }),
  rateio: () => { closeSheet(); irPara('socios', true); },
  cobranca: () => { closeSheet(); irPara('socios', true); },
};

export function abrirBusca() {
  openSheet(`<div class="busca-topo"><input id="q" class="search" type="search" placeholder="Buscar pedido, cliente, peça, SKU, cupom, conta, valor…" value="${esc(ultimo)}" autocomplete="off" enterkeyhint="search">
      <button class="iconbtn" data-close aria-label="Fechar">×</button></div>
    <div id="res" class="busca-res"></div>`, (el) => {
    const q = $('#q', el), res = $('#res', el);
    let timer = null, seq = 0, achados = [];
    const vazio = (t) => { res.innerHTML = `<div class="empty">${t}</div>`; };
    const buscar = async () => {
      const termo = q.value.trim(); ultimo = termo;
      if (termo.length < 2) return vazio('Digite pelo menos 2 letras. Dá para buscar por nome, cliente, SKU, número do pedido (#12) ou valor (34,90).');
      const meu = ++seq;
      res.classList.add('carregando');
      const { data, error } = await sb.rpc('central_buscar', { p_q: termo });
      if (meu !== seq) return;
      res.classList.remove('carregando');
      if (error) return erro(error);
      achados = data || [];
      if (!achados.length) return vazio(`Nada encontrado para “${esc(termo)}”.`);
      const grupos = {};
      achados.forEach((r, k) => (grupos[GRUPOS[r.tipo]] ??= []).push([r, k]));
      res.innerHTML = Object.entries(grupos).map(([g, rs]) => `<div class="busca-g"><div class="eyebrow">${g}</div>${rs.map(([r, k]) => `
        <button class="busca-item" data-k="${k}"><span class="t">${esc(r.titulo || '—')}</span><span class="s small mute">${esc(r.sub || '')}${r.data ? ' · ' + dataBR(r.data) : ''}</span>
        ${r.valor != null ? `<span class="num ${r.valor < 0 ? 'erro' : ''}">${brl(Math.abs(r.valor))}</span>` : ''}</button>`).join('')}</div>`).join('');
      res.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { const r = achados[+b.dataset.k]; ABRIR[r.tipo](r.id); });
    };
    q.oninput = () => { clearTimeout(timer); timer = setTimeout(buscar, 250); };
    q.onkeydown = (e) => { if (e.key === 'Enter') { clearTimeout(timer); buscar(); } };
    buscar();
    setTimeout(() => { q.focus(); q.select(); }, 60);
  }, false, null);
}

export const botaoBusca = () => `<button class="busca-btn" id="abrir-busca">${ICON.busca || ''}<span>Buscar</span></button>`;
