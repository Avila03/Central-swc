// SWC Central · servidor Node (Hostinger). Serve o painel (public/) e a API própria (/api/*)
// que substitui o Supabase: login, consultas, funções e contador de alterações.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const crypto = require("crypto");

const envFile = path.join(__dirname, ".env");
if (fs.existsSync(envFile) && typeof process.loadEnvFile === "function") process.loadEnvFile(envFile);

const db = require("./lib/db");
const auth = require("./lib/auth");
const dados = require("./lib/dados");
const rpc = require("./lib/rpc");
const migrar = require("./lib/migrar");
const mail = require("./lib/mail");
const arquivos = require("./lib/arquivos");
const push = require("./lib/push");

const PUBLIC = path.join(__dirname, "public");
const BASE = (process.env.CENTRAL_URL || "https://central.swampchill.com.br").replace(/\/$/, "");
const MAX_BODY = 512 * 1024;
let pronto = null; // resultado da preparação do banco
let ultimasReimportacoes = [];
function limitarReimportacao() { const a = Date.now(); ultimasReimportacoes = ultimasReimportacoes.filter(t => a - t < 600000); ultimasReimportacoes.push(a); return ultimasReimportacoes.length > 5; }

const MIME = {
  ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "application/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".png": "image/png", ".webp": "image/webp",
  ".svg": "image/svg+xml", ".ico": "image/x-icon", ".woff": "font/woff", ".woff2": "font/woff2", ".webmanifest": "application/manifest+json"
};

function cabecalhos(res) {
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("Strict-Transport-Security", "max-age=31536000");
}

function json(res, status, body, extra = {}) {
  const txt = JSON.stringify(body);
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...extra });
  res.end(txt);
}

function lerCorpo(req, limite = MAX_BODY) {
  return new Promise((ok, erro) => {
    let tam = 0; const partes = [];
    req.on("data", (c) => { tam += c.length; if (tam > limite) { erro(Object.assign(new Error("Corpo grande demais"), { publico: true, status: 413 })); req.destroy(); } else partes.push(c); });
    req.on("end", () => {
      if (!partes.length) return ok({});
      try { ok(JSON.parse(Buffer.concat(partes).toString("utf8"))); }
      catch { erro(Object.assign(new Error("JSON inválido"), { publico: true, status: 400 })); }
    });
    req.on("error", erro);
  });
}

function ipDe(req) {
  return String(req.headers["x-forwarded-for"] || "").split(",")[0].trim() || req.socket.remoteAddress || "?";
}

function erroParaResposta(res, e) {
  if (e && e.publico) return json(res, e.status || 400, { error: { message: e.message } });
  const code = e && e.code;
  if (code === "ER_DUP_ENTRY") return json(res, 409, { error: { message: "Já existe um registro com esse valor (duplicate key)", code: "23505" } });
  if (code === "ER_ROW_IS_REFERENCED_2" || code === "ER_ROW_IS_REFERENCED") return json(res, 409, { error: { message: "Não dá para excluir: o registro está em uso em outro lugar", code: "23503" } });
  if (code === "ER_NO_REFERENCED_ROW_2") return json(res, 409, { error: { message: "Registro relacionado não encontrado", code: "23503" } });
  if (code === "ER_CHECK_CONSTRAINT_VIOLATED" || code === "ER_CONSTRAINT_FAILED") return json(res, 400, { error: { message: "Valor fora do permitido", code: "23514" } });
  if (code === "ER_BAD_NULL_ERROR") return json(res, 400, { error: { message: "Preencha os campos obrigatórios", code: "23502" } });
  if (code === "ER_DATA_TOO_LONG") return json(res, 400, { error: { message: "Texto grande demais para o campo", code: "22001" } });
  console.error("erro_api", e && (e.code || e.message));
  return json(res, 500, { error: { message: "Erro interno. Tente de novo." } });
}

// ---------- API ----------
async function api(req, res, url) {
  const rota = url.pathname;
  const metodo = req.method;
  if (metodo === "POST" && req.headers["x-swc"] !== "1") return json(res, 403, { error: { message: "Requisição recusada" } });

  if (rota === "/api/saude" && metodo === "GET") {
    return json(res, 200, { ok: Boolean(pronto && !pronto.erro), banco: db.configurado(), email: mail.configurado(), preparo: pronto ? (pronto.erro ? "erro" : pronto.migracao) : "preparando" });
  }
  if (!pronto) return json(res, 503, { error: { message: "O painel está iniciando. Tente em alguns segundos." } }, { "Retry-After": "5" });
  if (pronto.erro) return json(res, 503, { error: { message: "Banco de dados indisponível." } });

  // links que chegam por e-mail
  if (metodo === "GET" && (rota === "/api/auth/confirmar" || rota === "/api/auth/redefinir")) {
    const r = rota.endsWith("confirmar") ? await auth.confirmar(url.searchParams.get("t"), req.headers["user-agent"]) : await auth.redefinirPorLink(url.searchParams.get("t"), req.headers["user-agent"]);
    res.writeHead(302, { Location: r.redirect, "Cache-Control": "no-store", ...(r.cookie ? { "Set-Cookie": r.cookie } : {}) });
    return res.end();
  }

  // comprovante em base64 (até 5 MB) chega num corpo maior que o normal
  const body = metodo === "POST" ? await lerCorpo(req, rota === "/api/arquivos" ? 7.5 * 1024 * 1024 : MAX_BODY) : {};
  const ip = ipDe(req);
  const enviar = (r) => json(res, 200, { data: r.json }, r.cookie ? { "Set-Cookie": r.cookie } : {});

  if (metodo === "POST" && rota === "/api/auth/entrar") return enviar(await auth.entrar(body, ip, req.headers["user-agent"]));
  if (metodo === "POST" && rota === "/api/auth/criar") return enviar(await auth.criarConta(body, ip, BASE));
  if (metodo === "POST" && rota === "/api/auth/esqueci") return enviar(await auth.esqueci(body, ip, BASE));
  if (metodo === "POST" && rota === "/api/auth/sair") return enviar(await auth.sair(req));

  let user = await auth.usuarioDaRequisicao(req);
  if (metodo === "GET" && rota === "/api/auth/sessao") {
    if (user) user = await auth.aceitarConvite(user);
    return json(res, 200, { data: { user: auth.publico(user) } });
  }
  if (!user) return json(res, 401, { error: { message: "Sessão expirada. Entre de novo.", code: "sem_sessao" } });
  if (metodo === "POST" && rota === "/api/auth/senha") return enviar(await auth.trocarSenha(user, body, req));
  if (metodo === "GET" && rota === "/api/auth/sessoes") return enviar(await auth.sessoes(user, req));
  if (metodo === "POST" && rota === "/api/auth/sair-dos-outros") return enviar(await auth.sairDosOutros(user, req));
  if (!user.papel) return json(res, 403, { error: { message: "Sem acesso ao painel", code: "sem_acesso" } });

  if (metodo === "GET" && rota === "/api/rev") {
    const r = await db.query("SELECT rev FROM central_revisao WHERE id = 1");
    return json(res, 200, { data: { rev: Number(r[0]?.rev || 0) } });
  }

  if (metodo === "GET" && rota === "/api/push/chave") return json(res, 200, { data: { chave: (await push.chavesVapid()).publicaB64 } });
  if (metodo === "POST" && rota === "/api/push/assinar") return json(res, 200, { data: await push.assinar(user, body, req.headers["user-agent"]) });
  if (metodo === "POST" && rota === "/api/push/sair") return json(res, 200, { data: await push.sairPush(user, body) });
  if (metodo === "POST" && rota === "/api/push/teste") { await push.notificar({ titulo: "SWC Central", corpo: "Notificações ligadas neste aparelho.", url: "/" }, [user.id]); return json(res, 200, { data: { ok: true } }); }

  if (metodo === "POST" && rota === "/api/arquivos") return json(res, 200, { data: await arquivos.salvar(user, body) });
  const arq = rota.match(/^\/api\/arquivos\/([0-9a-f-]{36})$/i);
  if (metodo === "GET" && arq) return arquivos.servir(res, arq[1]);

  if (metodo === "POST" && rota === "/api/q") {
    const leitura = (body.op || "select") === "select";
    const avisos = [];
    const data = await db.tx(async (cx) => {
      const ctx = { cx, user, mudou: false, avisos };
      const out = await dados.executar(ctx, body);
      if (!leitura && ctx.mudou) await dados.marcarRevisao(cx);
      return out;
    });
    for (const a of avisos) push.notificar(a.msg, a.para);
    return json(res, 200, { data });
  }

  // várias leituras num pedido só (o painel junta as consultas de uma tela); só leitura, até 40 por vez
  if (metodo === "POST" && rota === "/api/lote") {
    const itens = Array.isArray(body.itens) ? body.itens.slice(0, 40) : [];
    const data = await db.tx(async (cx) => {
      const out = [];
      for (const it of itens) {
        try {
          const ctx = { cx, user, mudou: false };
          if (it && it.rpc) {
            if (!rpc.SO_LEITURA.has(it.rpc)) throw Object.assign(new Error("Só leitura em lote"), { publico: true, status: 400 });
            out.push({ data: (await rpc.chamar(ctx, it.rpc, it.body || {})) ?? null });
          } else {
            if (((it && it.body && it.body.op) || "select") !== "select") throw Object.assign(new Error("Só leitura em lote"), { publico: true, status: 400 });
            out.push({ data: await dados.executar(ctx, it.body) });
          }
        } catch (e) {
          if (!e || !e.publico) console.error("swc_central_lote_item", e && (e.code || e.message));
          out.push({ error: { message: e && e.publico ? e.message : "Erro ao carregar", code: e && e.code } });
        }
      }
      return out;
    });
    return json(res, 200, { data });
  }

  const m = rota.match(/^\/api\/rpc\/([a-z_]{3,60})$/);
  if (metodo === "POST" && m) {
    const data = await db.tx(async (cx) => {
      const ctx = { cx, user, mudou: false };
      const out = await rpc.chamar(ctx, m[1], body);
      if (ctx.mudou) await dados.marcarRevisao(cx);
      return out;
    });
    return json(res, 200, { data: data === undefined ? null : data });
  }

  if (metodo === "POST" && rota === "/api/admin/reimportar") {
    if (user.papel !== "dono") return json(res, 403, { error: { message: "Só o dono pode fazer isso" } });
    if (limitarReimportacao()) return json(res, 429, { error: { message: "Espere alguns minutos para tentar de novo" } });
    return json(res, 200, { data: await migrar.reimportar(user.email, String(body.senha || "")) });
  }

  return json(res, 404, { error: { message: "Rota não encontrada" } });
}

// ---------- arquivos do painel ----------
const cache = new Map();
function servirArquivo(req, res, arquivo) {
  let st;
  try { st = fs.statSync(arquivo); } catch { return false; }
  if (!st.isFile()) return false;
  let e = cache.get(arquivo);
  if (!e || e.mtimeMs !== st.mtimeMs) {
    const corpo = fs.readFileSync(arquivo);
    e = { mtimeMs: st.mtimeMs, corpo, etag: '"' + crypto.createHash("sha1").update(corpo).digest("hex").slice(0, 20) + '"' };
    if (/\.(html|css|js|json|webmanifest|svg|txt)$/.test(arquivo) && corpo.length > 512) e.gz = zlib.gzipSync(corpo, { level: 9 });
    cache.set(arquivo, e);
  }
  const ext = path.extname(arquivo).toLowerCase();
  res.setHeader("Content-Type", MIME[ext] || "application/octet-stream");
  res.setHeader("ETag", e.etag);
  if (path.basename(arquivo) === "sw.js" || ext === ".html") res.setHeader("Cache-Control", "no-cache");
  else if (arquivo.includes(path.sep + "assets" + path.sep) || arquivo.includes(path.sep + "fonts" + path.sep)) res.setHeader("Cache-Control", "public, max-age=604800");
  else res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
  if (req.headers["if-none-match"] === e.etag) { res.writeHead(304); res.end(); return true; }
  const gz = e.gz && /\bgzip\b/.test(req.headers["accept-encoding"] || "");
  if (gz) { res.setHeader("Content-Encoding", "gzip"); res.setHeader("Vary", "Accept-Encoding"); }
  res.writeHead(200);
  res.end(req.method === "HEAD" ? undefined : gz ? e.gz : e.corpo);
  return true;
}

function estatico(req, res, url) {
  if (req.method !== "GET" && req.method !== "HEAD") { res.writeHead(405, { Allow: "GET, HEAD" }); return res.end(); }
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
  if (rel.includes("\0")) { res.writeHead(400); return res.end(); }
  const alvo = path.normalize(path.join(PUBLIC, rel));
  if (alvo !== PUBLIC && !alvo.startsWith(PUBLIC + path.sep)) { res.writeHead(404); return res.end(); }
  if (rel !== "/" && servirArquivo(req, res, alvo)) return;
  // rotas do painel (/estoque, /caixa/123…) abrem o index.html; arquivos inexistentes dão 404
  if (rel === "/" || (!path.extname(rel) && !rel.startsWith("/assets/"))) return void servirArquivo(req, res, path.join(PUBLIC, "index.html"));
  res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); res.end("Não encontrado");
}

const servidor = http.createServer(async (req, res) => {
  cabecalhos(res);
  let url;
  try { url = new URL(req.url, "http://local"); } catch { res.writeHead(400); return res.end(); }
  if (url.pathname.startsWith("/api/")) {
    try { await api(req, res, url); }
    catch (e) { if (!res.headersSent) erroParaResposta(res, e); else res.end(); }
    return;
  }
  estatico(req, res, url);
});

const PORTA = Number(process.env.PORT) || 3000;
servidor.listen(PORTA, () => console.log("swc_central_ouvindo", PORTA));

async function preparar() {
  if (!db.configurado()) { pronto = { erro: "banco_nao_configurado" }; console.error("swc_central_sem_banco"); return; }
  for (let i = 0; i < 5; i++) {
    try { pronto = await migrar.iniciar(); console.log("swc_central_pronto", JSON.stringify(pronto)); return; }
    catch (e) { console.error("swc_central_preparo_falhou", e && (e.code || e.message), e && e.status); await new Promise(r => setTimeout(r, 3000 * (i + 1))); }
  }
  pronto = { erro: "preparo_falhou" };
}
preparar();
setInterval(() => auth.limpezaPeriodica(), 6 * 3600000).unref();
setInterval(() => { if (pronto && !pronto.erro) push.rotina(); }, 60000).unref();
setInterval(() => { if (pronto && !pronto.erro) arquivos.limparOrfaos().catch(e => console.error("swc_central_limpeza_arquivos", e && (e.code || e.message))); }, 6 * 3600000).unref();
