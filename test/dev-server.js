// Servidor de teste local: o painel de verdade (public/) com a API de verdade (lib/dados, lib/rpc)
// rodando sobre o banco em memória. Só para conferir telas; não usa MySQL nem login real.
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { memdb } = require("./memdb");
const dados = require("../lib/dados");
const rpc = require("../lib/rpc");

const PUB = path.join(__dirname, "..", "public");
const hoje = new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const somar = (n) => rpc.somarMeses(hoje, n);
const U = "11111111-1111-4111-8111-111111111111";
const S = { b: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", h: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", p: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3" };
const db = memdb({
  central_membros: [{ user_id: U, nome: "Bruno", email: "bruno@teste", papel: "dono", criado_em: "2026-11-01 00:00:00.000" }],
  central_socios: [
    { id: S.b, nome: "Bruno", participacao: 60, user_id: U }, { id: S.h, nome: "Henrico", participacao: 20, user_id: null }, { id: S.p, nome: "Pedro", participacao: 20, user_id: null }],
  central_caixa: [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1", data: hoje, tipo: "entrada", valor: 600, categoria: "Aporte de sócio", descricao: "Aportes", criado_em: "2026-12-01 00:00:00.000" }],
  central_assinaturas: [
    { id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd1", nome: "Canva", valor: 34.9, ciclo: "Mensal", proxima: hoje, pago_por: null, categoria: "Ferramentas / assinaturas", status: "Ativa" },
    { id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd2", nome: "Hostinger", valor: 119.88, ciclo: "Anual", proxima: somar(1), pago_por: S.b, categoria: "Ferramentas / assinaturas", status: "Ativa" }],
  central_contas: [], central_cobrancas: [], central_rateios: [], central_pedidos: [], central_itens: [], central_orcamentos: [], central_metas: [], central_avisos_site: [], central_log: [], central_convites: [], central_mov_estoque: [], central_pedido_itens: []
});
const user = { id: U, email: "bruno@teste", nome: "Bruno", papel: "dono" };
let rev = 1;

const extra = {
  central_saldo: () => db.T.central_caixa.reduce((s, l) => s + (l.tipo === "entrada" ? 1 : -1) * Number(l.valor), 0),
  central_meses: () => [hoje.slice(0, 7)],
  central_serie: () => [],
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const out = (st, b) => { res.writeHead(st, { "Content-Type": "application/json" }); res.end(JSON.stringify(b)); };
  try {
    if (url.pathname.startsWith("/api/")) {
      let body = ""; for await (const c of req) body += c; body = body ? JSON.parse(body) : {};
      if (url.pathname === "/api/auth/sessao") return out(200, { data: { user } });
      if (url.pathname === "/api/rev") return out(200, { data: { rev } });
      if (url.pathname === "/api/q") { const ctx = { cx: db, user }; const d = await dados.executar(ctx, body); if (ctx.mudou) rev++; return out(200, { data: d }); }
      const m = url.pathname.match(/^\/api\/rpc\/(\w+)$/);
      if (m) { if (extra[m[1]]) return out(200, { data: extra[m[1]]() }); const ctx = { cx: db, user }; const d = await rpc.chamar(ctx, m[1], body); rev++; return out(200, { data: d ?? null }); }
      return out(404, { error: { message: "rota de teste inexistente" } });
    }
    let f = path.join(PUB, url.pathname);
    if (!path.extname(url.pathname) || !fs.existsSync(f)) f = path.join(PUB, "index.html");
    const tipos = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/json" };
    res.writeHead(200, { "Content-Type": tipos[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  } catch (e) { out(e.status || 500, { error: { message: e.message } }); }
}).listen(process.env.PORTA || 8787, () => console.log("dev em http://localhost:" + (process.env.PORTA || 8787)));

module.exports = { db };
