// Campo de comprovante: anexar foto/PDF direto na Central (ou colar um link, como antes).
// Fotos são reduzidas no aparelho antes de enviar (lado maior 1800 px, JPEG), para ficarem leves.
import { enviarArquivo } from './api.js';
import { esc, toast } from './core.js';

const MAX = 5 * 1024 * 1024;

export function campoComprovante(nome, valor, rotulo = 'Comprovante') {
  return `<div class="field comp-campo" data-comp="${nome}"><label>${rotulo}</label>
    <input type="hidden" name="${nome}" value="${esc(valor || '')}">
    <div class="comp-linha">
      <span class="comp-atual small">${resumo(valor)}</span>
      <label class="btn ghost sm comp-anexar">Anexar foto ou PDF<input type="file" accept="image/*,application/pdf" hidden></label>
      <button type="button" class="btn ghost sm comp-link">Colar link</button>
      <button type="button" class="iconbtn comp-tirar" title="Tirar comprovante" ${valor ? '' : 'hidden'}>×</button>
    </div>
    <input type="url" class="comp-url" placeholder="https://drive.google.com/…" hidden></div>`;
}

const resumo = (v) => !v ? '<span class="mute">Nenhum</span>'
  : `<a class="ouro" href="${esc(v)}" target="_blank" rel="noopener">${v.startsWith('/api/arquivos/') ? 'Ver anexo' : 'Abrir link'} ↗</a>`;

async function prepararImagem(file) {
  const bmp = await createImageBitmap(file);
  const lado = 1800, k = Math.min(1, lado / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}
const lerBase64 = (file) => new Promise((ok, erro) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = erro; r.readAsDataURL(file); });

export function bindComprovantes(raiz) {
  raiz.querySelectorAll('.comp-campo').forEach(campo => {
    const input = campo.querySelector('input[type=hidden]'), atual = campo.querySelector('.comp-atual'), tirar = campo.querySelector('.comp-tirar');
    const definir = (v) => { input.value = v || ''; atual.innerHTML = resumo(v); tirar.hidden = !v; };
    campo.querySelector('input[type=file]').onchange = async (e) => {
      const file = e.target.files[0]; e.target.value = '';
      if (!file) return;
      const pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
      atual.innerHTML = '<span class="mute">Enviando…</span>';
      const form = campo.closest('form'), btns = form ? [...form.querySelectorAll('[type=submit]')] : [];
      btns.forEach(b => b.disabled = true);
      try {
        let dados, tipo;
        if (pdf) { if (file.size > MAX) throw new Error('PDF maior que 5 MB'); dados = await lerBase64(file); tipo = 'application/pdf'; }
        else { dados = await prepararImagem(file); tipo = 'image/jpeg'; }
        const { data, error } = await enviarArquivo(file.name, tipo, dados);
        if (error) throw new Error(error.message);
        definir(data.url); toast('Comprovante anexado');
      } catch (err) { definir(input.value); toast(err.message === 'The source image could not be decoded.' ? 'Não consegui ler essa imagem. Tente outra foto ou um PDF.' : (err.message || 'Falha ao enviar')); }
      finally { btns.forEach(b => b.disabled = false); }
    };
    const url = campo.querySelector('.comp-url');
    campo.querySelector('.comp-link').onclick = () => { url.hidden = false; url.value = input.value.startsWith('http') ? input.value : ''; url.focus(); };
    url.onchange = () => {
      const t = url.value.trim();
      if (t && !/^https?:\/\//i.test(t)) return toast('O link precisa começar com https://');
      definir(t); url.hidden = true;
    };
    tirar.onclick = () => definir('');
  });
}
