import { $, toast } from './core.js';

export const VERSAO = (document.querySelector('script[src*="app.js"]')?.src.match(/v=(\d+)/) || [])[1];

export async function checarVersao() {
  try {
    const html = await (await fetch('/index.html', { cache: 'no-store' })).text();
    const nova = (html.match(/app\.js\?v=(\d+)/) || [])[1];
    if (!nova || !VERSAO || nova === VERSAO) return;
    const ocupado = !$('#sheet').classList.contains('hidden') || /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
    if (!ocupado) return location.reload();
    toast('Nova versão do painel disponível. Ela entra quando você fechar o que está editando.', 5000);
    setTimeout(checarVersao, 60000);
  } catch {}
}

setInterval(checarVersao, 5 * 60000);

document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checarVersao(); });
