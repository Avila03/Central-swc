import { pararTempoReal } from './aovivo.js';
import { $, erro, esc, sb, state, toast } from './core.js';
import { lerRota } from './rotas.js';
import { render } from './shell.js';
import { LET, closeSheet, formData, openSheet, sheetHead } from './ui.js';

// links que chegam por e-mail (confirmar conta / redefinir senha) voltam pro painel com dados no endereço
function lerRetornoEmail() {
  const h = new URLSearchParams(location.hash.slice(1)), q = new URLSearchParams(location.search);
  const erroLink = h.get('error_description') || q.get('error_description');
  const tipo = h.get('type') || q.get('type');
  if (erroLink) {
    history.replaceState({}, '', location.pathname);
    setTimeout(() => toast(/expired|invalid/i.test(erroLink) ? 'Esse link expirou ou já foi usado. Peça um novo.' : 'Link inválido: ' + erroLink, 6000), 300);
  }
  return tipo;
}

export function telaNovaSenha() {
  openSheet(`${sheetHead('Defina sua nova senha', 'Redefinição de senha')}
    <form id="f"><div class="field"><label>Nova senha</label><input name="s" type="password" minlength="6" required autocomplete="new-password"></div>
    <div class="field"><label>Repita a senha</label><input name="s2" type="password" minlength="6" required autocomplete="new-password"></div>
    <div class="actions"><button class="btn" type="submit">Salvar nova senha</button></div></form>`, (el) => {
    $('#f', el).onsubmit = async (e) => {
      e.preventDefault(); const d = formData(e.target);
      if (d.s !== d.s2) return toast('As senhas não são iguais');
      const { error } = await sb.auth.updateUser({ password: d.s });
      if (error) return erro(error);
      closeSheet(); toast('Senha alterada. Você já está dentro do painel.');
    };
  });
}

export async function iniciar() {
  const tipoLink = lerRetornoEmail();
  let recuperacao = tipoLink === 'recovery';
  sb.auth.onAuthStateChange((evento, s) => {
    if (evento === 'PASSWORD_RECOVERY') { recuperacao = true; if (state.membro) telaNovaSenha(); }
    if (!s) { pararTempoReal(); state.user = null; state.membro = null; renderLogin(); }
  });
  const { data: { session } } = await sb.auth.getSession();
  if (location.hash.includes('access_token')) history.replaceState({}, '', location.pathname + location.search);
  if (!session) return renderLogin();
  if (tipoLink === 'signup') setTimeout(() => toast('E-mail confirmado. Bem-vindo ao SWC Central.', 4500), 600);
  state.user = session.user;
  await carregarMembro();
  if (recuperacao && state.membro) telaNovaSenha();
}

export async function carregarMembro() {
  try {
    await sb.rpc('central_aceitar_convite');
    const { data, error } = await sb.from('central_membros').select('*').eq('user_id', state.user.id).maybeSingle();
    if (error) throw error;
    if (!data) return renderSemAcesso();
    state.membro = data;
    lerRota();
    render();
  } catch (e) { erro(e); renderSemAcesso(); }
}

export function loginArte() {
  return `<div class="arte">${LET()}<div class="frase">Qualidade raiz. Exclusividade real.</div><img class="raiz" src="/assets/swc-raiz.png" alt=""></div>`;
}

export function renderLogin(modo = 'entrar') {
  $('#app').innerHTML = `
  <div class="login">${loginArte()}
    <div class="form">
      <div class="eyebrow">Swamp Chill · EST 2026</div>
      <h1>${modo === 'entrar' ? 'SWC Central' : 'Criar conta'}</h1>
      <div class="sub">${modo === 'entrar' ? 'Pedidos, estoque e caixa da marca.' : 'Use o e-mail que recebeu o convite.'}</div>
      <form id="f-login">
        <div class="field"><label>E-mail</label><input name="email" type="email" autocomplete="email" required></div>
        <div class="field"><label>Senha</label><input name="senha" type="password" autocomplete="${modo === 'entrar' ? 'current-password' : 'new-password'}" minlength="6" required></div>
        <button class="btn block" type="submit" style="padding:12px">${modo === 'entrar' ? 'Entrar' : 'Criar conta'}</button>
      </form>
      <p class="mute small" style="margin-top:20px">
        ${modo === 'entrar' ? 'Primeiro acesso? <a href="#" id="trocar" class="ouro">Criar conta com o e-mail convidado</a>' : 'Já tem conta? <a href="#" id="trocar" class="ouro">Entrar</a>'}
        ${modo === 'entrar' ? '<br><a href="#" id="esqueci" class="mute">Esqueci a senha</a>' : ''}
      </p>
    </div>
  </div>`;
  $('#trocar').onclick = (e) => { e.preventDefault(); renderLogin(modo === 'entrar' ? 'criar' : 'entrar'); };
  const esq = $('#esqueci');
  if (esq) esq.onclick = async (e) => {
    e.preventDefault();
    const email = $('#f-login').email.value.trim();
    if (!email) return toast('Digite seu e-mail primeiro');
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin });
    error ? erro(error) : toast('Enviamos um link de redefinição pro seu e-mail', 4000);
  };
  $('#f-login').onsubmit = async (e) => {
    e.preventDefault();
    const { email, senha } = formData(e.target);
    const btn = e.target.querySelector('button'); btn.disabled = true;
    try {
      if (modo === 'entrar') {
        const { data, error } = await sb.auth.signInWithPassword({ email: email.trim(), password: senha });
        if (error) throw error;
        state.user = data.user; await carregarMembro();
      } else {
        const { data, error } = await sb.auth.signUp({ email: email.trim(), password: senha, options: { emailRedirectTo: location.origin } });
        if (error) throw error;
        if (!data.session) { toast('Conta criada. Confirme pelo link no seu e-mail e depois entre.', 6000); renderLogin('entrar'); return; }
        state.user = data.user; await carregarMembro();
      }
    } catch (err) {
      const m = err.message || '';
      toast(m.includes('Invalid login') ? 'E-mail ou senha incorretos' : m.includes('not confirmed') ? 'Confirme seu e-mail pelo link enviado' : 'Erro: ' + m, 4500);
    } finally { btn.disabled = false; }
  };
}

export function renderSemAcesso() {
  $('#app').innerHTML = `
  <div class="login">${loginArte()}
    <div class="form"><div class="eyebrow">Acesso</div><h1>Sem convite</h1>
      <p class="mute">A conta <b>${esc(state.user?.email)}</b> ainda não tem convite pro SWC Central. Peça pro Bruno te adicionar em Equipe e entre de novo.</p>
      <button class="btn ghost" id="sair" style="margin-top:14px">Sair</button></div></div>`;
  $('#sair').onclick = () => sb.auth.signOut();
}
