import { bindComprovantes } from './comprovante.js';
import { $, esc, state } from './core.js';
import { gravarRota, marcarAberto, rotaState } from './rotas.js';
import { renderView } from './shell.js';

export const ICON = {
  busca: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/></svg>',
  inicio: '<svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
  pedidos: '<svg viewBox="0 0 24 24"><path d="M6 3h12l1 18H5z"/><path d="M9 7a3 3 0 0 0 6 0"/></svg>',
  estoque: '<svg viewBox="0 0 24 24"><path d="M3 7l9-4 9 4-9 4z"/><path d="M3 7v10l9 4 9-4V7"/><path d="M12 11v10"/></svg>',
  caixa: '<svg viewBox="0 0 24 24"><rect x="3" y="6" width="18" height="13" rx="2"/><path d="M3 10h18"/><circle cx="16" cy="14.5" r="1.4"/></svg>',
  mais: '<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>',
  equipe: '<svg viewBox="0 0 24 24"><circle cx="9" cy="8" r="3.2"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16 14.2c2.8.3 5 2.6 5 5.8"/></svg>',
  log: '<svg viewBox="0 0 24 24"><path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><path d="M9 12h7M9 16h7"/></svg>',
  socios: '<svg viewBox="0 0 24 24"><path d="M7 11l3-3 3 2 4-4"/><path d="M3 13l4 4 3-1 2 2 3-1 6-6"/><path d="M14 6h3v3"/></svg>',
  contas: '<svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="16" rx="2"/><path d="M8 3v4M16 3v4M4 10h16"/><path d="M9 15l2 2 4-4"/></svg>',
  calculadora: '<svg viewBox="0 0 24 24"><rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8"/><path d="M8.5 12h.01M12 12h.01M15.5 12h.01M8.5 15.5h.01M12 15.5h.01M15.5 15.5h.01M8.5 19h.01M12 19h.01"/></svg>',
  relatorios: '<svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/></svg>',
  notion: '<svg viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8.5 16V8l7 8V8"/></svg>',
  tarefas: '<svg viewBox="0 0 24 24"><path d="M9 6h11M9 12h11M9 18h11"/><path d="M3.5 6l1.2 1.2L7 5M3.5 12l1.2 1.2L7 11M3.5 18l1.2 1.2L7 17"/></svg>',
  dinheiro: '<svg viewBox="0 0 24 24"><rect x="2.5" y="6" width="19" height="12" rx="2"/><circle cx="12" cy="12" r="2.6"/><path d="M6 9.5v5M18 9.5v5"/></svg>',
  cupons: '<svg viewBox="0 0 24 24"><path d="M3 8a2 2 0 0 0 2-2h14a2 2 0 0 0 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 0-2 2H5a2 2 0 0 0-2-2v-2a2 2 0 0 0 0-4z"/><path d="M9 15l6-6"/><circle cx="9.5" cy="9.5" r=".8"/><circle cx="14.5" cy="14.5" r=".8"/></svg>',
  conta: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c0-4.4 3.6-8 8-8s8 3.6 8 8"/></svg>',
};

export const EMB = (cls = 'emb') => `<img class="${cls}" src="/assets/swc-emblema-160.webp" alt="SWC">`;

export const LET = (cls = 'let') => `<img class="${cls}" src="/assets/swamp-chill-lettering.webp" alt="Swamp Chill">`;

export function openSheet(html, onMount, wide = false, chave = null) {
  if (rotaState.abrir !== chave) marcarAberto(chave);
  const card = $('#sheet-card');
  card.className = 'sheet-card' + (wide ? ' wide' : '');
  card.innerHTML = html;
  $('#sheet').classList.remove('hidden');
  document.body.style.overflow = 'hidden';
  bindComprovantes(card);
  onMount && onMount(card);
  const first = card.querySelector('input:not([disabled]):not([type=date]):not([type=hidden]):not([type=file]),select,textarea');
  if (first && window.matchMedia('(min-width:900px)').matches) setTimeout(() => first.focus(), 60);
}

export function closeSheet(semRota = false) { $('#sheet').classList.add('hidden'); document.body.style.overflow = ''; if (!semRota && rotaState.abrir) marcarAberto(null); }

document.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });

document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').classList.contains('hidden')) closeSheet(); });

export function sheetHead(title, sub = '') { return `<div class="sheet-head"><div>${sub ? `<div class="eyebrow">${esc(sub)}</div>` : ''}<h2>${esc(title)}</h2></div><button class="close" data-close aria-label="Fechar (Esc)">×</button></div>`; }

export const opts = (arr, sel) => arr.map(o => `<option ${o === sel ? 'selected' : ''}>${esc(o)}</option>`).join('');

export const formData = (form) => Object.fromEntries(new FormData(form).entries());

// janela de confirmação na identidade SWC (Enter confirma, Esc cancela)
export function confirmar(msg, opcoes = {}) {
  const verbo = (msg.match(/^(Excluir|Remover|Dispensar|Cancelar)/) || [])[1];
  const perigo = opcoes.perigo ?? !!verbo;
  const ok = opcoes.ok || (verbo ? (verbo === 'Cancelar' ? 'Sim, cancelar' : verbo) : 'Confirmar');
  return new Promise((resolve) => {
    const el = document.createElement('div');
    el.className = 'dlg';
    el.innerHTML = `<div class="dlg-bg"></div><div class="dlg-card" role="alertdialog" aria-modal="true">
      <div class="dlg-icone ${perigo ? 'perigo' : ''}">${perigo ? '!' : '?'}</div>
      <p>${esc(msg)}</p>
      <div class="dlg-acoes"><button class="btn ghost" data-r="0">Voltar</button><button class="btn ${perigo ? 'perigo' : ''}" data-r="1">${esc(ok)}</button></div></div>`;
    const fim = (r) => { document.removeEventListener('keydown', tecla, true); el.remove(); resolve(r); };
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); fim(false); } else if (e.key === 'Enter') { e.preventDefault(); fim(true); } };
    el.addEventListener('click', (e) => { const b = e.target.closest('[data-r]'); if (b) fim(b.dataset.r === '1'); else if (e.target.classList.contains('dlg-bg')) fim(false); });
    document.addEventListener('keydown', tecla, true);
    document.body.appendChild(el);
    setTimeout(() => el.querySelector('[data-r="1"]').focus(), 30);
  });
}

export function esqueleto(tab) {
  const ln = (w, h = 12, mb = 10) => `<div class="sk" style="width:${w};height:${h}px;margin-bottom:${mb}px"></div>`;
  const head = `<div class="pagehead"><div>${ln('140px', 10, 10)}${ln('260px', 30, 0)}</div><div class="acts">${ln('120px', 36, 0)}${ln('120px', 36, 0)}</div></div>`;
  const kpis = (n) => `<div class="kpis ${n === 4 ? 'k4' : n === 3 ? 'k3' : ''}">${Array.from({ length: n }, () => `<div class="card">${ln('60%', 10)}${ln('70%', 26, 6)}${ln('45%', 10, 0)}</div>`).join('')}</div>`;
  const tabela = (r) => `<div class="box"><div class="box-head">${ln('180px', 16, 0)}</div><div style="padding:6px 18px 12px">${Array.from({ length: r }, (_, i) => `<div style="display:flex;gap:16px;align-items:center;padding:10px 0;border-bottom:1px solid var(--linha-2)">${ln('12%', 12, 0)}${ln(30 + (i * 7) % 25 + '%', 12, 0)}<div style="flex:1"></div>${ln('14%', 12, 0)}</div>`).join('')}</div></div>`;
  const cards = `<div class="modelos">${Array.from({ length: 8 }, () => `<div class="modelo" style="cursor:default">${ln('70%', 16)}${ln('35%', 28)}${ln('55%', 10, 0)}</div>`).join('')}</div>`;
  if (tab === 'estoque') return head + `<div style="display:flex;gap:10px;margin-bottom:18px">${ln('90px', 32, 0)}${ln('120px', 32, 0)}${ln('110px', 32, 0)}</div>` + cards;
  if (tab === 'inicio') return head + `<div class="kpis k3">${Array.from({ length: 3 }, () => `<div class="card">${ln('60%', 10)}${ln('70%', 30, 6)}${ln('45%', 10, 0)}</div>`).join('')}</div>` + tabela(4);
  if (tab === 'calculadora') return head + `<div class="cols">${tabela(4)}${tabela(4)}</div>`;
  if (['caixa', 'contas', 'socios', 'assinaturas', 'calendario'].includes(tab)) return head + kpis(3) + tabela(8);
  if (tab === 'relatorios') return head + kpis(4) + tabela(8);
  return head + tabela(8);
}

export function pageHead(eyebrow, title, actions = '') {
  // dentro de Dinheiro o título já está no topo: aqui só a descrição curta e os botões
  if (['caixa', 'contas', 'socios', 'assinaturas', 'calendario'].includes(state.tab)) return `<div class="pagehead sub"><div class="small mute">${esc(eyebrow)}</div><div class="acts">${actions}<button class="iconbtn hide-m" data-reload title="Atualizar">↻</button></div></div>`;
  return `<div class="pagehead"><div><div class="eyebrow">${esc(eyebrow)}</div><h1>${esc(title)}</h1></div><div class="acts">${actions}<button class="iconbtn hide-m" data-reload title="Atualizar">↻</button></div></div>`;
}

const celular = () => matchMedia('(max-width: 899px)').matches;

// menu pequeno "⋯" com ações; cada item chama o clique do botão original
export function abrirPop(ancora, itens) {
  fecharPop();
  const pop = document.createElement('div'); pop.className = 'pop'; pop.setAttribute('role', 'menu');
  itens.forEach(it => { const b = document.createElement('button'); b.textContent = it.rotulo; if (it.perigo) b.className = 'perigo';
    b.onclick = (e) => { e.stopPropagation(); fecharPop(); it.fn(); }; pop.appendChild(b); });
  document.body.appendChild(pop);
  const r = ancora.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = Math.max(8, Math.min(window.innerWidth - w - 8, r.right - w)) + 'px';
  pop.style.top = (r.bottom + h + 8 > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6) + 'px';
  setTimeout(() => document.addEventListener('click', fecharPop, { once: true }), 0);
}
export function fecharPop() { document.querySelectorAll('.pop').forEach(p => p.remove()); }
window.addEventListener('scroll', fecharPop, true);

// no celular, várias ações viram uma principal + "⋯"
function recolher(caixa, manter) {
  if (!celular() || caixa.dataset.recolhido) return;
  const sec = [...caixa.querySelectorAll(':scope > button, :scope > a.btn')].filter(b => !manter(b) && b.offsetParent !== null);
  if (sec.length < 2) return;
  caixa.dataset.recolhido = '1';
  sec.forEach(b => b.classList.add('recolhido'));
  const mais = document.createElement('button'); mais.type = 'button'; mais.className = 'iconbtn mais-acoes'; mais.setAttribute('aria-label', 'Mais ações'); mais.textContent = '⋯';
  mais.onclick = (e) => { e.stopPropagation(); abrirPop(mais, sec.map(b => ({ rotulo: b.textContent.trim(), perigo: b.classList.contains('danger'), fn: () => b.click() }))); };
  caixa.appendChild(mais);
}
// linhas de tabela com vários botões: a primeira ação fica visível, as outras no "⋯"
export function bindAcoes(raiz) {
  if (!celular()) return;
  raiz.querySelectorAll('.acoes').forEach(c => {
    if (c.dataset.recolhido) return;
    const bs = [...c.querySelectorAll(':scope > button')];
    if (bs.length < 2) return;
    c.dataset.recolhido = '1';
    bs.slice(1).forEach(b => b.classList.add('recolhido'));
    const mais = document.createElement('button'); mais.type = 'button'; mais.className = 'iconbtn mais-acoes'; mais.setAttribute('aria-label', 'Mais ações'); mais.textContent = '⋯';
    mais.onclick = (e) => { e.stopPropagation(); abrirPop(mais, bs.slice(1).map(b => ({ rotulo: b.textContent.trim(), perigo: b.classList.contains('danger'), fn: () => b.click() }))); };
    c.appendChild(mais);
  });
}

export function bindHead(v) {
  v.querySelectorAll('[data-reload]').forEach(b => b.onclick = () => renderView());
  // texto de "como funciona" sai do rodapé e vira um "?" no título
  const dicas = [...v.querySelectorAll('.dica-texto')], acts = v.querySelector('.pagehead .acts');
  if (dicas.length && acts && !acts.querySelector('.ajuda')) {
    const box = document.createElement('div'); box.className = 'dica'; box.hidden = true;
    dicas.forEach(d => box.appendChild(d));
    v.querySelector('.pagehead').after(box);
    const b = document.createElement('button'); b.type = 'button'; b.className = 'iconbtn ajuda'; b.title = 'Como funciona'; b.setAttribute('aria-label', 'Como funciona'); b.textContent = '?';
    b.onclick = () => { box.hidden = !box.hidden; b.classList.toggle('on', !box.hidden); };
    acts.prepend(b);
  }
  v.querySelectorAll('.pagehead .acts').forEach(a => recolher(a, b => b.classList.contains('primary') || b.hasAttribute('data-reload') || b.classList.contains('registrar') || b.classList.contains('ajuda')));
  gravarRota();
}

// botão flutuante do celular, com o nome da ação principal da tela (ex.: "+ Gasto")
export function fab(onClick) {
  const prim = $('#view .pagehead .acts .btn.primary');
  const rot = prim ? prim.textContent.trim().replace(/^\+\s*/, '') : '';
  const b = document.createElement('button'); b.className = 'fab' + (rot ? ' com-texto' : ''); b.setAttribute('aria-label', rot || 'Adicionar');
  b.innerHTML = rot ? `<span>+</span>${esc(rot)}` : '+';
  b.onclick = onClick; $('#view').appendChild(b);
}

export function bindBusca(v, rerender) {
  const busca = $('#busca', v); if (!busca) return;
  busca.oninput = () => { state.busca = busca.value; const pos = busca.selectionStart; rerender().then(() => { const b = $('#busca'); b.focus(); b.setSelectionRange(pos, pos); }); };
}
