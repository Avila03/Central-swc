import { sb } from './api.js';

export { sb };

export const $ = (s, el = document) => el.querySelector(s);

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

export const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const num = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

// datas num formato só: "11 dez" (ano só quando não é o atual) e "11 dez, 23:48"
const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const partesSP = (dt) => Object.fromEntries(new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(dt).map(p => [p.type, p.value]));
const paraData = (d) => d instanceof Date ? d : new Date(String(d).length === 10 ? d + 'T12:00:00-03:00' : String(d).replace(' ', 'T'));
export const dataBR = (d) => {
  if (!d) return '';
  const dt = paraData(d); if (isNaN(dt)) return String(d);
  const p = partesSP(dt), ano = partesSP(new Date()).year;
  return `${Number(p.day)} ${MESES[Number(p.month) - 1]}${p.year !== ano ? ' ' + p.year : ''}`;
};

export const dataHoraBR = (d) => {
  if (!d) return '';
  const dt = paraData(d); if (isNaN(dt)) return String(d);
  const p = partesSP(dt);
  return `${dataBR(dt)}, ${p.hour}:${p.minute}`;
};

export const mesAtual = () => hoje().slice(0, 7);

export const toNum = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(n) ? null : n; };

export const fmtIn = (n) => n == null ? '' : String(n).replace('.', ',');

// aviso rápido; com acao = { rotulo, fn } mostra um botão (ex.: Desfazer) e fica mais tempo
export function toast(msg, ms = 2400, acao = null) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  if (acao) {
    const b = document.createElement('button'); b.className = 'toast-acao'; b.textContent = acao.rotulo || 'Desfazer';
    b.onclick = async () => { b.disabled = true; t.classList.add('hidden'); try { await acao.fn(); } catch (e) { erro(e); } };
    t.append(' ', b); ms = Math.max(ms, 7000);
  }
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}
export const desfazer = (fn) => ({ rotulo: 'Desfazer', fn });

export function erro(e) { console.error(e); toast('Erro: ' + (e?.message || e), 4000); }

export const CATEGORIAS_ITEM = ['Peça pronta', 'Peça lisa', 'Transfer DTF', 'Embalagem', 'Tag / etiqueta', 'Brinde', 'Material', 'Outro'];

export const CANAIS = ['Site', 'Instagram', 'WhatsApp', 'Feira / evento', 'Outro'];

export const NATUREZAS = ['Compra', 'Aluguel', 'Serviço', 'Parcela', 'Imposto / taxa', 'Venda', 'Outro'];

export const RECORRENCIAS = ['Única', 'Mensal', 'Trimestral', 'Anual'];

export const ATENDIMENTOS = ['A definir', 'Gubo', 'Estoque próprio'];

export const STATUS = ['Aberto', 'Pago', 'Em produção', 'Enviado', 'Entregue', 'Cancelado'];

export const CAT_ENTRADA = ['Venda', 'Aporte de sócio', 'Aporte de investidor', 'Outro'];

export const CAT_SAIDA = ['Produção', 'Matéria-prima', 'Frete', 'Embalagem', 'Anúncios', 'Comissão / divulgação', 'Ferramentas / assinaturas', 'Taxas', 'Troca / devolução', 'Eventos', 'Retirada de lucro', 'Outro'];

export const FORMAS = ['Pix', 'Cartão', 'Dinheiro', 'Mercado Pago', 'Transferência', 'Outro'];

export const state = { user: null, membro: null, tab: 'inicio', filtros: { estoque: 'Todos', pedidos: 'Ativos', caixa: mesAtual() }, busca: '' };

// soma meses a uma data AAAA-MM-DD, parando no último dia do mês (31/01 + 1 = 28/02)
export function somarMeses(iso, n) {
  const [a, m, d] = iso.split('-').map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

// divide em n partes de centavos; a sobra fica na última
export function partesIguais(valor, n) {
  const c = Math.round(Number(valor) * 100), base = Math.floor(c / n);
  return Array.from({ length: n }, (_, i) => (base + (i === n - 1 ? c - base * n : 0)) / 100);
}

export const PARCELAS = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24];
