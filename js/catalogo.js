import { $, brl, erro, esc, sb, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { closeSheet, openSheet, sheetHead } from './ui.js';

// Catálogo da loja lido direto do repositório público (funciona em qualquer hospedagem, sem proxy).
// Mesmas regras da loja (lib/catalog-server.js): só produtos ativos; variantes = cores × tamanhos; mesmo SKU.
const CATALOGO_URL = 'https://raw.githubusercontent.com/Avila03/SWC/main/data/catalog.json';
const COLOR_CODES = { 'preto': 'PRET', 'branco': 'BRAN', 'verde musgo': 'VMG', 'cinza': 'CINZ', 'off-white': 'OFFW', 'offwhite': 'OFFW', 'marrom': 'MARR' };
const colorCode = (c) => COLOR_CODES[String(c).toLowerCase()] || String(c).normalize('NFKD').replace(/[^A-Za-z]/g, '').slice(0, 4).toUpperCase();
const skuOf = (id, color, size) => 'SWC-' + String(id).toUpperCase() + '-' + colorCode(color) + '-' + size;
export async function lerCatalogoSite() {
  const r = await fetch(CATALOGO_URL, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const c = await r.json();
  const products = (c.products || [])
    .filter(p => p && p.active === true && typeof p.id === 'string' && Number.isSafeInteger(p.priceCents) && p.priceCents > 0)
    .map(p => {
      const colors = Array.isArray(p.colors) && p.colors.length ? p.colors : Object.keys(p.imagesByColor || {});
      const sizes = Array.isArray(p.sizes) && p.sizes.length ? p.sizes : (c.defaultSizes || ['P', 'M', 'G']);
      return { id: p.id, name: p.name, collection: p.collection || null, priceCents: p.priceCents,
        variants: colors.flatMap(color => sizes.map(size => ({ sku: skuOf(p.id, color, size), color, size }))) };
    });
  const collections = (c.collections || []).filter(x => x && typeof x.id === 'string' && typeof x.name === 'string').map(x => ({ id: x.id, name: x.name }));
  return { products, collections };
}

export async function importarCatalogo() {
  let cat;
  try { cat = await lerCatalogoSite(); }
  catch (e) { return erro('Não consegui ler o catálogo do site (' + e.message + ')'); }
  const { data: itens, error } = await sb.from('central_itens').select('sku').not('sku', 'is', null);
  if (error) return erro(error);
  const existentes = new Set(itens.map(i => i.sku));
  const colNome = Object.fromEntries((cat.collections || []).map(c => [c.id, c.name]));
  const prods = cat.products || [];
  const grupos = {}; prods.forEach(p => (grupos[colNome[p.collection] || 'Sem coleção'] ??= []).push(p));
  openSheet(`${sheetHead('Importar do catálogo do site', 'Cria os itens no estoque com quantidade 0')}
    <p class="small mute" style="margin-top:-6px">Escolha as peças, cores e tamanhos. O que já existe no estoque (mesmo SKU) fica marcado como <b>já no estoque</b> e é ignorado.</p>
    <form id="f">
      ${Object.entries(grupos).map(([g, ps]) => `<div class="eyebrow" style="margin:16px 0 8px">${esc(g)}</div>
        ${ps.map(p => {
          const novos = p.variants.filter(v => !existentes.has(v.sku)).length;
          return `<details class="cat-prod"><summary><label onclick="event.stopPropagation()"><input type="checkbox" data-prod="${esc(p.id)}" ${novos ? '' : 'disabled'}></label>
            <span class="t">${esc(p.name)}</span><span class="s">${brl(p.priceCents / 100)} · ${p.variants.length} variações${novos < p.variants.length ? ` · ${p.variants.length - novos} já no estoque` : ''}</span></summary>
            <div class="cat-vars">${p.variants.map(v => `<label class="${existentes.has(v.sku) ? 'ja' : ''}"><input type="checkbox" name="v" value="${esc(v.sku)}" data-p="${esc(p.id)}" ${existentes.has(v.sku) ? 'disabled' : ''}> ${esc(v.color)} · ${esc(v.size)}${existentes.has(v.sku) ? ' <span class="s">já no estoque</span>' : ''}</label>`).join('')}</div></details>`;
        }).join('')}`).join('')}
      <div class="grid2" style="margin-top:16px">
        <div class="field"><label>Custo unitário (opcional, R$)</label><input name="custo" inputmode="decimal" placeholder="aplica a todos"></div>
        <div class="field"><label>Estoque mínimo (opcional)</label><input name="minimo" inputmode="decimal" placeholder="0"></div>
      </div>
      <div class="actions"><button class="btn" type="submit" id="imp">Importar selecionados</button></div>
    </form>`, (el) => {
    const f = $('#f', el), btn = $('#imp', el);
    const conta = () => { const n = f.querySelectorAll('input[name=v]:checked').length; btn.textContent = n ? `Importar ${n} item(ns)` : 'Importar selecionados'; };
    el.querySelectorAll('[data-prod]').forEach(cb => cb.onchange = () => { el.querySelectorAll(`input[name=v][data-p="${CSS.escape(cb.dataset.prod)}"]:not(:disabled)`).forEach(v => v.checked = cb.checked); conta(); });
    f.onchange = conta;
    f.onsubmit = async (e) => {
      e.preventDefault();
      const skus = [...f.querySelectorAll('input[name=v]:checked')].map(i => i.value);
      if (!skus.length) return toast('Marque pelo menos uma variação');
      const custo = toNum(f.custo.value), minimo = toNum(f.minimo.value) ?? 0;
      const linhas = [];
      prods.forEach(p => p.variants.forEach(v => { if (skus.includes(v.sku)) linhas.push({ nome: p.name, categoria: 'Peça pronta', colecao: colNome[p.collection] || null,
        cor: v.color, tamanho: v.size, sku: v.sku, unidade: 'un', quantidade: 0, estoque_minimo: minimo, custo_unitario: custo, preco_venda: p.priceCents / 100 }); }));
      btn.disabled = true;
      const { error } = await sb.from('central_itens').insert(linhas);
      btn.disabled = false;
      if (error) return erro(error);
      closeSheet(); toast(`${linhas.length} item(ns) importados. Lance as quantidades em "± Movimentar".`, 4500); renderView();
    };
  }, true);
}
