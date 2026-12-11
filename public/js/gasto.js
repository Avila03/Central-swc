// Um formulário só para qualquer gasto da marca: quem pagou (caixa ou bolso de um sócio),
// à vista ou parcelado, e a divisão entre os sócios quando foi do bolso.
import { $, CAT_SAIDA, FORMAS, PARCELAS, brl, dataBR, erro, esc, hoje, num, partesIguais, sb, somarMeses, state, toNum, toast } from './core.js';
import { renderView } from './shell.js';
import { closeSheet, openSheet, opts, sheetHead } from './ui.js';

const MODOS = [
  ['participacao', 'Pela participação', 'Cada um paga a sua % da sociedade'],
  ['igual', 'Partes iguais', 'Igual entre os sócios marcados'],
  ['personalizado', 'Valores à mão', 'Você define quanto cada um paga'],
];
export const NOME_MODO = { participacao: 'pela participação', igual: 'partes iguais', personalizado: 'valores à mão', especial: 'sem cobrança' };

// divide em centavos; a sobra do arredondamento fica com quem pagou
export function dividir(total, socios, modo, pagador, marcados) {
  const cents = Math.round(total * 100);
  let partes;
  if (modo === 'participacao') { const soma = socios.reduce((a, s) => a + Number(s.participacao), 0) || 1; partes = socios.map(s => [s.id, Math.floor(cents * Number(s.participacao) / soma)]); }
  else { const n = socios.filter(s => marcados.has(s.id)).length || 1; partes = socios.map(s => [s.id, marcados.has(s.id) ? Math.floor(cents / n) : 0]); }
  const resto = cents - partes.reduce((a, [, c]) => a + c, 0);
  return partes.map(([id, c]) => [id, (c + (id === pagador ? resto : 0)) / 100]);
}

// opcoes.pagador: id do sócio já escolhido (ex.: "Paguei do bolso" em Entre sócios)
export async function formGasto(opcoes = {}) {
  const { data: socios, error } = await sb.from('central_socios').select('*').order('participacao', { ascending: false }).order('nome');
  if (error) return erro(error);
  const eu = socios.find(s => s.user_id === state.user?.id) || null;
  let pagador = opcoes.pagador || 'caixa';
  let modo = 'participacao', semCobrar = false;
  const marcados = new Set(socios.map(s => s.id));

  openSheet(`${sheetHead('Gastei', 'Compra ou despesa da marca')}
    <form id="f">
      <div class="field"><label>O que foi</label><input name="descricao" required placeholder="Ex.: Lote Gubo, Hostinger, sacos kraft"></div>
      <div class="grid2" style="grid-template-columns:repeat(3,1fr)">
        <div class="field"><label>Valor total (R$)</label><input name="valor" inputmode="decimal" required></div>
        <div class="field"><label>Data da compra</label><input name="data" type="date" value="${hoje()}" required></div>
        <div class="field"><label>Categoria</label><select name="categoria">${opts(CAT_SAIDA, 'Outro')}</select></div>
      </div>
      <div class="field"><label>Quem pagou</label><div class="modos m-pag">
        <button type="button" class="modo" data-pag="caixa"><b>Caixa da marca</b><span>Saiu do dinheiro da SWC</span></button>
        ${socios.map(s => `<button type="button" class="modo" data-pag="${s.id}"><b>${esc(s.nome)}${eu && eu.id === s.id ? ' (eu)' : ''}</b><span>Do próprio bolso</span></button>`).join('')}
      </div></div>
      <div class="grid2">
        <div class="field"><label>Pagamento</label><select name="parcelas">${PARCELAS.map(n => `<option value="${n}">${n === 1 ? 'À vista' : n + 'x'}</option>`).join('')}</select></div>
        <div class="field" id="campo-1a"><label>1ª parcela em</label><input name="primeira" type="date"></div>
        <div class="field" id="campo-forma"><label>Forma</label><select name="forma"><option value="">—</option>${opts(FORMAS, '')}</select></div>
      </div>
      <div id="bloco-div">
        <div class="field"><label>Como dividir entre os sócios</label><div class="modos m3">${MODOS.map(([k, t, d]) => `<button type="button" class="modo" data-modo="${k}"><b>${t}</b><span>${d}</span></button>`).join('')}</div></div>
        <div class="box" style="margin-bottom:10px"><table class="tbl"><thead><tr><th>Sócio</th><th class="r">Parte</th><th class="r">Valor</th></tr></thead><tbody id="partes"></tbody></table></div>
        <label class="small" style="display:flex;gap:8px;align-items:center;margin-bottom:10px"><input type="checkbox" id="sem-cobrar" style="accent-color:var(--ouro)"> Não cobrar ninguém: fica como aporte de quem pagou</label>
      </div>
      <div class="resumo small" id="aviso"></div>
      <div class="field" style="margin-top:12px"><label>Comprovante (link do Google Drive)</label><input name="comp" type="url" placeholder="https://drive.google.com/…"></div>
      <div class="actions"><button class="btn" type="submit" id="ok">Salvar</button></div>
    </form>`, (el) => {
    const f = $('#f', el), tbody = $('#partes', el), aviso = $('#aviso', el);
    const total = () => toNum(f.valor.value) || 0;
    const nParc = () => parseInt(f.parcelas.value, 10) || 1;
    const primeira = () => f.primeira.value || somarMeses(f.data.value || hoje(), 1);
    const nome = (id) => socios.find(s => s.id === id)?.nome || '';

    const partesAtuais = () => {
      if (semCobrar) return socios.map(s => [s.id, s.id === pagador ? total() : 0]);
      if (modo === 'personalizado') return socios.map(s => [s.id, toNum(tbody.querySelector(`[data-pv="${s.id}"]`)?.value) || 0]);
      return dividir(total(), socios, modo, pagador, marcados);
    };

    const pintarPartes = () => {
      const t = total();
      if (modo === 'personalizado' && !semCobrar) {
        const atual = Object.fromEntries([...tbody.querySelectorAll('[data-pv]')].map(i => [i.dataset.pv, i.value]));
        tbody.innerHTML = socios.map(s => `<tr style="cursor:default"><td class="t">${esc(s.nome)}${s.id === pagador ? ' <span class="pill ouro">pagou</span>' : ''}</td><td class="r mute">—</td>
          <td class="r"><input class="gin" style="width:110px" data-pv="${s.id}" inputmode="decimal" value="${esc(atual[s.id] ?? '')}" placeholder="0,00"></td></tr>`).join('');
        tbody.querySelectorAll('[data-pv]').forEach(i => i.oninput = resumir);
        return;
      }
      tbody.innerHTML = partesAtuais().map(([id, val]) => { const s = socios.find(x => x.id === id);
        const marca = modo === 'igual' && !semCobrar;
        return `<tr style="cursor:default"><td class="t">${marca ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" data-mk="${id}" ${marcados.has(id) ? 'checked' : ''} style="accent-color:var(--ouro)">` : ''}${esc(s.nome)}${id === pagador ? ' <span class="pill ouro">pagou</span>' : ''}${marca ? '</label>' : ''}</td>
          <td class="r mute">${modo === 'participacao' && !semCobrar ? num(s.participacao) + '%' : t ? num(val / t * 100) + '%' : '—'}</td><td class="r num">${brl(val)}</td></tr>`; }).join('');
      tbody.querySelectorAll('[data-mk]').forEach(cb => cb.onchange = () => { cb.checked ? marcados.add(cb.dataset.mk) : marcados.delete(cb.dataset.mk); if (!marcados.size) marcados.add(pagador); pintar(); });
    };

    const resumir = () => {
      const t = total(), n = nParc();
      if (pagador === 'caixa') {
        aviso.innerHTML = !t ? '' : n === 1 ? `Sai ${brl(t)} do caixa em ${dataBR(f.data.value)}.`
          : `Vira ${n} contas a pagar de ${brl(partesIguais(t, n)[0])}, a partir de ${dataBR(primeira())}. Cada uma entra no caixa quando for paga.`;
        return;
      }
      const partes = partesAtuais();
      const soma = Math.round(partes.reduce((a, [, v]) => a + v, 0) * 100) / 100;
      if (Math.abs(soma - t) > 0.009) { aviso.innerHTML = `<span class="erro">A divisão soma ${brl(soma)} de ${brl(t)} · ${soma < t ? 'faltam ' + brl(t - soma) : 'passou ' + brl(soma - t)}</span>`; return; }
      const cobrar = partes.filter(([id, v]) => id !== pagador && v > 0);
      if (!cobrar.length) { aviso.innerHTML = `<span class="mute">Ninguém é cobrado: ${esc(nome(pagador))} assume ${brl(t)} como aporte.</span>`; return; }
      aviso.innerHTML = `${esc(nome(pagador))} recebe dos sócios: ` + cobrar.map(([id, v]) => n === 1 ? `<b>${esc(nome(id))}</b> ${brl(v)}`
        : `<b>${esc(nome(id))}</b> ${n}× ${brl(partesIguais(v, n)[0])}`).join(' · ') + (n > 1 ? ` · 1ª em ${dataBR(primeira())}, depois todo mês` : '');
    };

    const pintar = () => {
      el.querySelectorAll('[data-pag]').forEach(b => b.classList.toggle('on', b.dataset.pag === pagador));
      el.querySelectorAll('[data-modo]').forEach(b => b.classList.toggle('on', b.dataset.modo === modo));
      const doBolso = pagador !== 'caixa';
      $('#bloco-div', el).style.display = doBolso ? '' : 'none';
      $('#campo-forma', el).style.display = !doBolso && nParc() === 1 ? '' : 'none';
      $('#campo-1a', el).style.display = nParc() > 1 ? '' : 'none';
      el.querySelector('.m3').style.opacity = semCobrar ? .45 : 1;
      if (doBolso) pintarPartes();
      resumir();
    };

    el.querySelectorAll('[data-pag]').forEach(b => b.onclick = () => { pagador = b.dataset.pag; pintar(); });
    el.querySelectorAll('[data-modo]').forEach(b => b.onclick = () => { if (semCobrar) return; modo = b.dataset.modo; pintar(); });
    $('#sem-cobrar', el).onchange = (e) => { semCobrar = e.target.checked; pintar(); };
    f.valor.oninput = () => (modo === 'personalizado' && !semCobrar ? resumir() : pintar());
    f.parcelas.onchange = () => { if (nParc() > 1 && !f.primeira.value) f.primeira.value = somarMeses(f.data.value || hoje(), 1); pintar(); };
    f.data.onchange = pintar; f.primeira.onchange = resumir;
    pintar();

    f.onsubmit = async (e) => {
      e.preventDefault();
      const t = total(), n = nParc();
      if (!t || t <= 0) return toast('Informe o valor');
      const desc = f.descricao.value.trim(), comp = f.comp.value.trim() || null, cat = f.categoria.value;
      const btn = $('#ok', el); btn.disabled = true;
      let r;
      if (pagador === 'caixa' && n === 1) {
        r = await sb.from('central_caixa').insert({ tipo: 'saida', valor: t, data: f.data.value, categoria: cat, descricao: desc, forma_pagamento: f.forma.value || null, comprovante_url: comp });
      } else if (pagador === 'caixa') {
        const grupo = crypto.randomUUID(), vals = partesIguais(t, n), p1 = primeira();
        r = await sb.from('central_contas').insert(vals.map((v, i) => ({
          tipo: 'pagar', descricao: `${desc} (${i + 1}/${n})`, natureza: 'Parcela', categoria: cat, valor: v, vencimento: somarMeses(p1, i),
          recorrencia: 'Única', comprovante_url: comp, grupo_id: grupo, parcela: i + 1, parcelas: n
        })));
      } else {
        const partes = partesAtuais();
        if (Math.abs(partes.reduce((a, [, v]) => a + v, 0) - t) > 0.009) { btn.disabled = false; return toast('A divisão precisa fechar com o total'); }
        r = await sb.rpc('central_criar_rateio', { p: {
          pago_por: pagador, modo: semCobrar ? 'especial' : modo, descricao: desc, valor_total: t, data: f.data.value, categoria: cat,
          comprovante_url: comp, parcelas: n, primeira: n > 1 ? primeira() : null, partes: partes.map(([socio, valor]) => ({ socio, valor }))
        } });
      }
      btn.disabled = false;
      if (r.error) return erro(r.error);
      closeSheet();
      toast(pagador === 'caixa' ? (n === 1 ? 'Gasto lançado no caixa' : `${n} parcelas criadas em Contas`) : 'Gasto salvo. As cobranças estão em Entre sócios.');
      renderView();
    };
  });
}
