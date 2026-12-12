// Login próprio do painel (substitui o Supabase Auth): senhas com bcrypt (as do Supabase vieram junto,
// no mesmo formato), sessão em cookie HttpOnly e links de uso único por e-mail.
"use strict";
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const db = require("./db");
const mail = require("./mail");
const { inserirLinha, excluirLinha, buscarLinha, marcarRevisao, falha, uuid } = require("./dados");

const COOKIE = "swc_sessao";
const DIAS_SESSAO = 30;
const sha = (s) => crypto.createHash("sha256").update(s).digest("hex");
const novoToken = () => crypto.randomBytes(32).toString("base64url");
const emailOk = (e) => typeof e === "string" && e.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const normEmail = (e) => String(e || "").trim().toLowerCase();

// ---------- limite de tentativas (memória do processo) ----------
const tentativas = new Map();
function limitar(chave, max, janelaMs) {
  const agora = Date.now();
  const lista = (tentativas.get(chave) || []).filter(t => agora - t < janelaMs);
  lista.push(agora); tentativas.set(chave, lista);
  if (tentativas.size > 5000) for (const [k, v] of tentativas) if (!v.some(t => agora - t < 3600000)) tentativas.delete(k);
  return lista.length > max;
}

function lerCookie(req) {
  const h = req.headers.cookie || "";
  for (const p of h.split(";")) {
    const [k, ...v] = p.trim().split("=");
    if (k === COOKIE) return decodeURIComponent(v.join("="));
  }
  return null;
}
function cookieSessao(token, maxAge) {
  return `${COOKIE}=${token ? encodeURIComponent(token) : ""}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

// nome curto do aparelho a partir do navegador (só para a lista "aparelhos conectados")
function aparelhoDe(ua = "") {
  const so = /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Mac OS X|Macintosh/.test(ua) ? "Mac" : /Windows/.test(ua) ? "Windows" : /Linux/.test(ua) ? "Linux" : "Aparelho";
  const nav = /Edg\//.test(ua) ? "Edge" : /CriOS|Chrome\//.test(ua) ? "Chrome" : /FxiOS|Firefox\//.test(ua) ? "Firefox" : /Safari\//.test(ua) ? "Safari" : "";
  return nav ? `${so} · ${nav}` : so;
}

async function criarSessao(cx, userId, ua) {
  const token = novoToken();
  await cx.q("INSERT INTO central_sessoes (token_hash, user_id, expira_em, aparelho) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? DAY), ?)", [sha(token), userId, DIAS_SESSAO, aparelhoDe(ua)]);
  return cookieSessao(token, DIAS_SESSAO * 86400);
}

// Usuário da requisição (ou null) com nome/papel de membro, se houver.
async function usuarioDaRequisicao(req) {
  const token = lerCookie(req);
  if (!token || token.length > 100) return null;
  const r = await db.query(`SELECT u.id, u.email, m.nome, m.papel FROM central_sessoes s
    JOIN central_usuarios u ON u.id = s.user_id
    LEFT JOIN central_membros m ON m.user_id = u.id
    WHERE s.token_hash = ? AND s.expira_em > UTC_TIMESTAMP(3) LIMIT 1`, [sha(token)]);
  return r[0] ? { id: r[0].id, email: r[0].email, nome: r[0].nome || null, papel: r[0].papel || null } : null;
}

// Vira membro automaticamente se o e-mail tiver convite (antes: central_aceitar_convite).
async function aceitarConvite(user) {
  if (!user || user.papel) return user;
  return db.tx(async (cx) => {
    const ctx = { cx, user: { id: user.id, nome: null } };
    const c = await buscarLinha(cx, "central_convites", { email: user.email }, true);
    if (!c) return user;
    await inserirLinha(ctx, "central_membros", { user_id: user.id, nome: c.nome, email: user.email, papel: c.papel });
    await excluirLinha(ctx, "central_convites", c);
    await marcarRevisao(cx);
    return { ...user, nome: c.nome, papel: c.papel };
  });
}

function publico(u) { return u ? { id: u.id, email: u.email } : null; }

async function enviarLink(cx, user, tipo, base) {
  const token = novoToken();
  await cx.q("INSERT INTO central_tokens (token_hash, user_id, tipo, expira_em) VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL 1 HOUR))", [sha(token), user.id, tipo]);
  const link = `${base}/api/auth/${tipo === "confirmar" ? "confirmar" : "redefinir"}?t=${token}`;
  if (tipo === "confirmar") {
    await mail.enviar(user.email, "Confirme sua conta no SWC Central", "Confirme seu e-mail",
      "Falta um passo para entrar no painel da Swamp Chill. Toque no botão para confirmar seu e-mail.", "Confirmar e-mail", link);
  } else {
    await mail.enviar(user.email, "Redefinir senha do SWC Central", "Redefinir sua senha",
      "Recebemos um pedido para trocar a senha do painel da Swamp Chill. Toque no botão para criar uma nova.", "Criar nova senha", link);
  }
}

// ---------- rotas ----------
async function entrar(body, ip, ua) {
  const email = normEmail(body.email), senha = String(body.senha || "");
  if (limitar("login:" + ip, 20, 15 * 60000) || limitar("login:" + email, 8, 15 * 60000)) throw falha("Muitas tentativas. Espere alguns minutos.", 429);
  const buscar = async () => (await db.query("SELECT id, email, senha_hash, email_confirmado_em FROM central_usuarios WHERE email = ? LIMIT 1", [email]))[0];
  let u = await buscar();
  // compara mesmo sem usuário para não revelar quais e-mails existem pelo tempo de resposta
  let ok = await bcrypt.compare(senha, u ? u.senha_hash : "$2a$10$CwTycUXWue0Thq9StjUM0uJ8/ytHl6l0IJ3OKy6CMa5zOUpN2HDiO");
  if (!ok && emailOk(email) && senha.length >= 6) {
    // primeira entrada depois da mudança: o dono entra com a senha de sempre e os dados vêm do Supabase
    const migrar = require("./migrar");
    if (migrar.supabaseConfigurado() && !(await migrar.migracaoFeita())) {
      const r = await migrar.migrarComLogin(email, senha);
      if (r) { console.log("migracao_supabase_concluida", JSON.stringify(r)); u = await buscar(); ok = Boolean(u); }
    }
  }
  if (!u || !ok) throw falha("E-mail ou senha incorretos", 400);
  if (!u.email_confirmado_em) throw falha("Confirme seu e-mail pelo link enviado", 400);
  const cookie = await db.tx(cx => criarSessao(cx, u.id, ua));
  return { json: { user: publico(u) }, cookie };
}

async function criarConta(body, ip, base) {
  const email = normEmail(body.email), senha = String(body.senha || "");
  if (limitar("criar:" + ip, 6, 60 * 60000)) throw falha("Muitas tentativas. Espere um pouco.", 429);
  if (!emailOk(email)) throw falha("E-mail inválido");
  if (senha.length < 8 || senha.length > 72) throw falha("A senha precisa ter entre 8 e 72 caracteres");
  const convite = await db.query("SELECT 1 FROM central_convites WHERE email = ? LIMIT 1", [email]);
  const ex = (await db.query("SELECT id, email_confirmado_em FROM central_usuarios WHERE email = ? LIMIT 1", [email]))[0];
  if (!convite.length && !ex) throw falha("Esse e-mail não tem convite pro SWC Central. Peça pro dono te adicionar em Equipe.", 403);
  if (ex && ex.email_confirmado_em) throw falha("Esse e-mail já tem conta. Use Entrar ou Esqueci a senha.", 409);
  const hash = await bcrypt.hash(senha, 10);
  await db.tx(async (cx) => {
    let id = ex?.id;
    if (id) await cx.q("UPDATE central_usuarios SET senha_hash = ? WHERE id = ?", [hash, id]);
    else { id = uuid(); await cx.q("INSERT INTO central_usuarios (id, email, senha_hash) VALUES (?, ?, ?)", [id, email, hash]); }
    await enviarLink(cx, { id, email }, "confirmar", base);
  });
  return { json: { user: null, session: null } };
}

async function usarToken(token, tipo, ua) {
  if (typeof token !== "string" || token.length < 20 || token.length > 100) return null;
  return db.tx(async (cx) => {
    const r = await cx.q(`SELECT t.user_id, u.email FROM central_tokens t JOIN central_usuarios u ON u.id = t.user_id
      WHERE t.token_hash = ? AND t.tipo = ? AND t.usado_em IS NULL AND t.expira_em > UTC_TIMESTAMP(3) LIMIT 1 FOR UPDATE`, [sha(token), tipo]);
    if (!r[0]) return null;
    await cx.q("UPDATE central_tokens SET usado_em = UTC_TIMESTAMP(3) WHERE token_hash = ?", [sha(token)]);
    await cx.q("UPDATE central_usuarios SET email_confirmado_em = COALESCE(email_confirmado_em, UTC_TIMESTAMP(3)) WHERE id = ?", [r[0].user_id]);
    return { cookie: await criarSessao(cx, r[0].user_id, ua) };
  });
}

async function confirmar(token, ua) {
  const r = await usarToken(token, "confirmar", ua);
  return r ? { redirect: "/?type=signup", cookie: r.cookie } : { redirect: "/?error_description=" + encodeURIComponent("Link expired or invalid") };
}

async function redefinirPorLink(token, ua) {
  const r = await usarToken(token, "senha", ua);
  return r ? { redirect: "/?type=recovery", cookie: r.cookie } : { redirect: "/?error_description=" + encodeURIComponent("Link expired or invalid") };
}

async function esqueci(body, ip, base) {
  const email = normEmail(body.email);
  if (limitar("esqueci:" + ip, 5, 60 * 60000) || limitar("esqueci:" + email, 3, 60 * 60000)) throw falha("Muitos pedidos. Espere um pouco.", 429);
  const u = (await db.query("SELECT id, email FROM central_usuarios WHERE email = ? LIMIT 1", [email]))[0];
  if (u) await db.tx(cx => enviarLink(cx, u, "senha", base));
  return { json: { ok: true } };
}

async function trocarSenha(user, body, req) {
  if (!user) throw falha("Entre de novo para trocar a senha", 401);
  const senha = String(body.senha || "");
  if (senha.length < 8 || senha.length > 72) throw falha("A senha precisa ter entre 8 e 72 caracteres");
  const hash = await bcrypt.hash(senha, 10);
  const atual = sha(lerCookie(req) || "");
  await db.tx(async (cx) => {
    await cx.q("UPDATE central_usuarios SET senha_hash = ? WHERE id = ?", [hash, user.id]);
    // derruba as outras sessões (outros aparelhos)
    await cx.q("DELETE FROM central_sessoes WHERE user_id = ? AND token_hash <> ?", [user.id, atual]);
  });
  return { json: { user: publico(user) } };
}

// aparelhos conectados (sessões) do usuário; o token nunca sai do servidor
async function sessoes(user, req) {
  const atual = sha(lerCookie(req) || "");
  const r = await db.query("SELECT token_hash, criado_em, expira_em, aparelho FROM central_sessoes WHERE user_id = ? AND expira_em > UTC_TIMESTAMP(3) ORDER BY criado_em DESC", [user.id]);
  return { json: { sessoes: r.map(x => ({ atual: x.token_hash === atual, criado_em: x.criado_em, expira_em: x.expira_em, aparelho: x.aparelho || null })) } };
}
async function sairDosOutros(user, req) {
  const atual = sha(lerCookie(req) || "");
  const r = await db.query("DELETE FROM central_sessoes WHERE user_id = ? AND token_hash <> ?", [user.id, atual]);
  return { json: { saiu: r.affectedRows || 0 } };
}

async function sair(req) {
  const token = lerCookie(req);
  if (token) await db.query("DELETE FROM central_sessoes WHERE token_hash = ?", [sha(token)]);
  return { json: { ok: true }, cookie: cookieSessao(null, 0) };
}

async function limpezaPeriodica() {
  try {
    await db.query("DELETE FROM central_sessoes WHERE expira_em < UTC_TIMESTAMP(3)");
    await db.query("DELETE FROM central_tokens WHERE expira_em < DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 DAY)");
  } catch {}
}

module.exports = {
  usuarioDaRequisicao, aceitarConvite, publico, sessoes, sairDosOutros, entrar, criarConta, confirmar, redefinirPorLink, esqueci, trocarSenha, sair, limpezaPeriodica
};
