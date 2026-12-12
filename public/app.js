import { iniciar } from './js/auth.js';
import './js/aovivo.js';
import './js/caixa.js';
import './js/calculadora.js';
import './js/catalogo.js';
import './js/contas.js';
import './js/core.js';
import './js/equipe.js';
import './js/estoque.js';
import './js/graficos.js';
import './js/inicio.js';
import './js/metas.js';
import './js/pedidos.js';
import './js/relatorios.js';
import './js/rotas.js';
import './js/shell.js';
import './js/ui.js';
import './js/versao.js';

if ('serviceWorker' in navigator) {
  // versão nova publicada: quando o service worker novo assume, recarrega uma vez para usar as telas novas
  const tinha = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (tinha && !window.__swRecarregou) { window.__swRecarregou = true; location.reload(); } });
  navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' }).catch(() => {});
}

iniciar();
