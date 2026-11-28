import { brl, esc, num } from './core.js';
import { totalPedido } from './pedidos.js';

export const CORES = { ent: '#6fa35a', sai: '#c4655a', ouro: '#B09732', pizza: ['#B09732', '#77753C', '#6fa35a', '#c9b86a', '#8fa88a', '#c4655a', '#5b7d6a', '#d8c98a', '#a7865a', '#4f6b55'] };

export const mesesAte = (mes, n) => { const [y, m] = mes.split('-').map(Number); return Array.from({ length: n }, (_, i) => { const d = new Date(y, m - 1 - (n - 1 - i), 15); return d.toLocaleDateString('en-CA').slice(0, 7); }); };

export const rotMes = (m) => new Date(m + '-15T12:00:00').toLocaleDateString('pt-BR', { month: 'short' }).replace('.', '');

export const kfmt = (v) => v >= 1000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + 'k' : String(Math.round(v));

export function escala(max) { if (max <= 0) return 100; const p = Math.pow(10, Math.floor(Math.log10(max))); const n = max / p; return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p; }

export function svgBarras(meses, e, sx) {
  const W = 560, H = 210, L = 40, B = 26, T = 10, top = escala(Math.max(...e, ...sx, 1)), ch = H - B - T, gw = (W - L - 10) / meses.length, bw = Math.min(24, gw / 3);
  let g = '';
  for (let k = 0; k <= 4; k++) { const v = top * k / 4, y = H - B - ch * k / 4; g += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${y + 3}" text-anchor="end" class="ax">${kfmt(v)}</text>`; }
  meses.forEach((m, i) => {
    const cx = L + gw * i + gw / 2, he = ch * e[i] / top, hs = ch * sx[i] / top;
    g += `<rect x="${cx - bw - 2}" y="${H - B - he}" width="${bw}" height="${he}" rx="2" fill="${CORES.ent}"><title>Entradas ${rotMes(m)}: ${brl(e[i])}</title></rect>`;
    g += `<rect x="${cx + 2}" y="${H - B - hs}" width="${bw}" height="${hs}" rx="2" fill="${CORES.sai}"><title>Saídas ${rotMes(m)}: ${brl(sx[i])}</title></rect>`;
    g += `<text x="${cx}" y="${H - 8}" text-anchor="middle" class="ax">${rotMes(m)}</text>`;
  });
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Entradas e saídas por mês">${g}</svg>
    <div class="leg"><span><i style="background:${CORES.ent}"></i>Entradas</span><span><i style="background:${CORES.sai}"></i>Saídas</span></div>`;
}

export function svgLinha(meses, v, meta) {
  const W = 560, H = 210, L = 40, B = 26, T = 16, top = escala(Math.max(...v, meta || 0, 1)), ch = H - B - T, gw = (W - L - 30) / Math.max(1, meses.length - 1);
  const pts = v.map((x, i) => [L + 10 + gw * i, H - B - ch * x / top]);
  let g = '';
  for (let k = 0; k <= 4; k++) { const y = H - B - ch * k / 4; g += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" class="grid"/><text x="${L - 6}" y="${y + 3}" text-anchor="end" class="ax">${kfmt(top * k / 4)}</text>`; }
  if (meta) { const y = H - B - ch * meta / top; g += `<line x1="${L}" x2="${W - 6}" y1="${y}" y2="${y}" stroke="${CORES.ent}" stroke-dasharray="4 4"/><text x="${W - 8}" y="${y - 4}" text-anchor="end" class="ax" style="fill:${CORES.ent}">meta ${kfmt(meta)}</text>`; }
  const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  g += `<path d="${d} L${pts.at(-1)[0].toFixed(1)},${H - B} L${pts[0][0].toFixed(1)},${H - B} Z" fill="${CORES.ouro}" opacity=".16"/><path d="${d}" fill="none" stroke="${CORES.ouro}" stroke-width="2.5" stroke-linejoin="round"/>`;
  pts.forEach((p, i) => { g += `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="${CORES.ouro}"><title>${rotMes(meses[i])}: ${brl(v[i])}</title></circle><text x="${p[0]}" y="${H - 8}" text-anchor="middle" class="ax">${rotMes(meses[i])}</text>`; });
  const ul = pts.at(-1); g += `<text x="${ul[0] - 6}" y="${ul[1] - 9}" text-anchor="end" class="ax forte">${brl(v.at(-1))}</text>`;
  return `<svg class="chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="Vendas por mês">${g}</svg>`;
}

export function svgRosca(pares) {
  const tot = pares.reduce((s, [, v]) => s + v, 0);
  if (!tot) return '<div class="empty">Sem saídas no mês.</div>';
  let a0 = -Math.PI / 2, g = '';
  pares.forEach(([c, v], i) => {
    const a1 = a0 + 2 * Math.PI * v / tot, big = a1 - a0 > Math.PI ? 1 : 0;
    const p = (a) => `${(80 + 58 * Math.cos(a)).toFixed(2)},${(80 + 58 * Math.sin(a)).toFixed(2)}`;
    g += pares.length === 1 ? `<circle cx="80" cy="80" r="58" fill="none" stroke="${CORES.pizza[0]}" stroke-width="26"/>`
      : `<path d="M${p(a0)} A58,58 0 ${big},1 ${p(a1 - 0.002)}" fill="none" stroke="${CORES.pizza[i % 10]}" stroke-width="26"><title>${esc(c)}: ${brl(v)}</title></path>`;
    a0 = a1;
  });
  g += `<text x="80" y="76" text-anchor="middle" class="ax">saídas</text><text x="80" y="94" text-anchor="middle" class="ax forte" style="font-size:13px">${brl(tot)}</text>`;
  return `<div class="rosca"><svg class="chart" viewBox="0 0 160 160" width="160" height="160">${g}</svg><div class="rosca-leg">${pares.map(([c, v], i) =>
    `<div><i style="background:${CORES.pizza[i % 10]}"></i><span>${esc(c)}</span><b class="num">${(v / tot * 100).toLocaleString('pt-BR', { maximumFractionDigits: 0 })}%</b></div>`).join('')}</div></div>`;
}

export function serieMensal(meses, cxAll, peds) {
  const e = meses.map(m => cxAll.filter(l => l.tipo === 'entrada' && l.data.startsWith(m)).reduce((s, l) => s + Number(l.valor), 0));
  const sx = meses.map(m => cxAll.filter(l => l.tipo === 'saida' && l.data.startsWith(m)).reduce((s, l) => s + Number(l.valor), 0));
  const v = meses.map(m => peds.filter(p => p.status !== 'Cancelado' && p.data.startsWith(m)).reduce((s, p) => s + totalPedido(p), 0));
  return { e, sx, v };
}
