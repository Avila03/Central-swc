import { $, brl, erro, esc, fmtIn, num, sb, toNum } from './core.js';
import { bindHead, formData, pageHead } from './ui.js';

export const CALC_PADRAO = { custo: '', gubo: '', mp: '', margem: '30', preco: '' };

export function lerCalc() { try { return { ...CALC_PADRAO, ...JSON.parse(localStorage.getItem('swc-calc') || '{}') }; } catch { return { ...CALC_PADRAO }; } }

export function salvarCalc(c) { try { localStorage.setItem('swc-calc', JSON.stringify(c)); } catch {} }

export async function viewCalculadora(v) {
  const c = lerCalc();
  const { data: fichas } = await sb.from('central_fichas').select('nome,colecao,total').order('nome');
  v.innerHTML = `
    ${pageHead('Preço, taxas e margem', 'Calculadora')}
    <div class="cols">
      <div class="box"><div class="box-head"><h2>Valores</h2><button class="btn ghost sm" id="limpar">Limpar</button></div>
        <form id="fc" style="padding:18px" autocomplete="off">
          ${fichas && fichas.length ? `<div class="field"><label>Puxar custo de um modelo</label><select id="modelo"><option value="">— digitar à mão —</option>${fichas.map((f, k) => `<option value="${k}">${esc(f.nome)}${f.colecao ? ' · ' + esc(f.colecao) : ''} (${brl(f.total)})</option>`).join('')}</select></div>` : ''}
          <div class="grid2">
            <div class="field"><label>Custo da peça (R$)</label><input name="custo" inputmode="decimal" value="${esc(c.custo)}" placeholder="0,00"></div>
            <div class="field"><label>Taxa da Gubo (%)</label><input name="gubo" inputmode="decimal" value="${esc(c.gubo)}" placeholder="0"></div>
            <div class="field"><label>Taxa do Mercado Pago (%)</label><input name="mp" inputmode="decimal" value="${esc(c.mp)}" placeholder="0"></div>
            <div class="field"><label>Margem de lucro (%)</label><input name="margem" inputmode="decimal" value="${esc(c.margem)}" placeholder="30"></div>
          </div>
          <div class="field" style="margin-top:6px"><label>Ou teste um preço de venda (R$)</label><input name="preco" inputmode="decimal" value="${esc(c.preco)}" placeholder="Ex.: 149,90 — mostra a margem real"></div>
          <p class="small mute" style="margin:0">As taxas e a margem são calculadas sobre o preço de venda.</p>
        </form>
      </div>
      <div>
        <div class="card gold kpi" style="margin-bottom:14px"><div class="label" id="r-titulo">Preço de venda sugerido</div><div class="val" id="r-preco" style="font-size:38px">—</div><div class="sub" id="r-sub"></div></div>
        <div class="box"><div class="box-head"><h2>Para onde vai cada venda</h2></div><div id="r-quebra" style="padding:16px 18px"></div></div>
      </div>
    </div>`;
  bindHead(v);
  const f = $('#fc');
  const calc = () => {
    const d = formData(f); salvarCalc(d);
    const custo = toNum(d.custo) || 0, g = (toNum(d.gubo) || 0) / 100, mp = (toNum(d.mp) || 0) / 100, m = (toNum(d.margem) || 0) / 100, precoTeste = toNum(d.preco);
    let preco, margemReal, titulo, sub = '';
    if (precoTeste) {
      preco = precoTeste; titulo = 'Com o preço testado';
      const lucro = preco - custo - preco * g - preco * mp; margemReal = preco ? lucro / preco : 0;
      sub = `Margem real: <b class="${margemReal < 0 ? 'erro' : 'ok'}">${(margemReal * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</b>`;
    } else {
      const div = 1 - g - mp - m; titulo = 'Preço de venda sugerido';
      if (div <= 0) { $('#r-titulo').textContent = titulo; $('#r-preco').textContent = '—'; $('#r-sub').innerHTML = '<span class="erro">Taxas + margem passam de 100%.</span>'; $('#r-quebra').innerHTML = ''; return; }
      preco = custo / div; margemReal = m;
      const arred = Math.ceil(preco) - 0.1;
      sub = preco ? `Arredondado pra vitrine: <b>${brl(arred < preco ? arred + 1 : arred)}</b>` : '';
    }
    const linhas = [['Custo da peça', custo], ['Taxa da Gubo', preco * g], ['Taxa do Mercado Pago', preco * mp], ['Lucro', preco - custo - preco * g - preco * mp]];
    $('#r-titulo').textContent = titulo;
    $('#r-preco').textContent = custo || precoTeste ? brl(preco) : '—';
    $('#r-sub').innerHTML = sub;
    $('#r-quebra').innerHTML = preco ? linhas.map(([n, val]) => `<div style="margin-bottom:12px"><div style="display:flex;justify-content:space-between"><span>${n}</span><span class="num ${n === 'Lucro' ? (val < 0 ? 'erro' : 'ok') : ''}">${brl(val)} <span class="small mute">${(val / preco * 100).toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%</span></span></div><div class="bar"><i style="width:${Math.max(0, Math.min(100, val / preco * 100)).toFixed(1)}%;${n === 'Lucro' ? 'background:var(--ok)' : ''}"></i></div></div>`).join('') : '<div class="mute">Preencha o custo da peça ou puxe de um modelo pra começar.</div>';
  };
  f.oninput = calc; calc();
  const md = $('#modelo');
  if (md) md.onchange = () => { const fx = fichas[+md.value]; if (md.value !== '' && fx) { f.custo.value = fmtIn(Number(fx.total).toFixed(2)); calc(); } };
  $('#limpar').onclick = () => { salvarCalc(CALC_PADRAO); viewCalculadora(v); };
}
