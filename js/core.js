import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.49.1';

export const sb = createClient(window.SWC_CONFIG.url, window.SWC_CONFIG.key, {
  auth: { persistSession: true, autoRefreshToken: true }
});

export const $ = (s, el = document) => el.querySelector(s);

export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c]));

export const brl = (n) => (Number(n) || 0).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });

export const num = (n) => (Number(n) || 0).toLocaleString('pt-BR', { maximumFractionDigits: 2 });

export const hoje = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' });

export const dataBR = (d) => d ? new Date(d + (d.length === 10 ? 'T12:00:00' : '')).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' }) : '';

export const dataHoraBR = (d) => new Date(d).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day:'2-digit', month:'2-digit', year:'2-digit', hour:'2-digit', minute:'2-digit' });

export const mesAtual = () => hoje().slice(0, 7);

export const toNum = (v) => { if (v === '' || v == null) return null; const n = Number(String(v).replace(/\./g, '').replace(',', '.')); return isNaN(n) ? null : n; };

export const fmtIn = (n) => n == null ? '' : String(n).replace('.', ',');

export function toast(msg, ms = 2400) {
  const t = $('#toast'); t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

export function erro(e) { console.error(e); toast('Erro: ' + (e?.message || e), 4000); }

export const CATEGORIAS_ITEM = ['Peça pronta', 'Peça lisa', 'Transfer DTF', 'Embalagem', 'Tag / etiqueta', 'Brinde', 'Material', 'Outro'];

export const CANAIS = ['Site', 'Instagram', 'WhatsApp', 'Feira / evento', 'Outro'];

export const NATUREZAS = ['Assinatura', 'Compra', 'Aluguel', 'Serviço', 'Parcela', 'Imposto / taxa', 'Venda', 'Outro'];

export const RECORRENCIAS = ['Única', 'Mensal', 'Trimestral', 'Anual'];

export const ATENDIMENTOS = ['A definir', 'Gubo', 'Estoque próprio'];

export const STATUS = ['Aberto', 'Pago', 'Em produção', 'Enviado', 'Entregue', 'Cancelado'];

export const CAT_ENTRADA = ['Venda', 'Aporte de sócio', 'Aporte de investidor', 'Outro'];

export const CAT_SAIDA = ['Produção', 'Matéria-prima', 'Frete', 'Embalagem', 'Anúncios', 'Ferramentas / assinaturas', 'Taxas', 'Eventos', 'Retirada de lucro', 'Outro'];

export const FORMAS = ['Pix', 'Cartão', 'Dinheiro', 'Mercado Pago', 'Transferência', 'Outro'];

export const state = { user: null, membro: null, tab: 'inicio', filtros: { estoque: 'Todos', pedidos: 'Ativos', caixa: mesAtual() }, busca: '' };
