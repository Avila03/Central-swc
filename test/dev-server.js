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
  central_caixa: [{ id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee1", data: hoje, tipo: "entrada", valor: 600, categoria: "Aporte de sócio", descricao: "Aportes", criado_em: "2026-12-01 00:00:00.000" }, { id: "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeee2", data: hoje, tipo: "saida", valor: 89.9, categoria: "Embalagem", descricao: "Sacos kraft", criado_em: "2026-12-02 00:00:00.000" }],
  central_assinaturas: [
    { id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd1", nome: "Canva", valor: 34.9, ciclo: "Mensal", proxima: hoje, pago_por: null, categoria: "Ferramentas / assinaturas", status: "Ativa" },
    { id: "dddddddd-dddd-4ddd-8ddd-ddddddddddd2", nome: "Hostinger", valor: 119.88, ciclo: "Anual", proxima: somar(1), pago_por: S.b, categoria: "Ferramentas / assinaturas", status: "Ativa" }],
  central_cupons: [{ id: "cccccccc-0000-4000-8000-000000000001", codigo: "PEDRO10", tipo: "percentual", valor: 10, dono: "Pedro Influ", dono_contato: "@pedro", comissao_tipo: "percentual", comissao_valor: 10, um_por_cliente: 1, ativo: 1, criado_em: "2026-12-01 00:00:00.000", atualizado_em: "2026-12-01 00:00:00.000" }],
  central_comissoes: [], central_contas: [], central_fichas: [], central_fechamentos: [], central_arquivos: [], central_cobrancas: [], central_rateios: [], central_pedidos: [], central_itens: ["P","M","G"].flatMap(t => ["Preto","Off-white"].map(c => ({ id: require("crypto").randomUUID(), nome: "Camiseta Raiz", categoria: "Peça pronta", colecao: "Essentials", cor: c, tamanho: t, unidade: "un", quantidade: 3, estoque_minimo: 1, custo_unitario: null, preco_venda: 149.9, criado_em: "2026-12-01 00:00:00.000", atualizado_em: "2026-12-01 00:00:00.000" }))), central_orcamentos: [], central_metas: [], central_avisos_site: [], central_log: [], central_convites: [], central_mov_estoque: [], central_pedido_itens: []
});
const user = { id: U, email: "bruno@teste", nome: "Bruno", papel: "dono" };
let rev = 1;
const arqs = new Map();

const extra = {
  central_saldo: () => db.T.central_caixa.reduce((s, l) => s + (l.tipo === "entrada" ? 1 : -1) * Number(l.valor), 0),
  central_meses: () => [hoje.slice(0, 7)],
  central_cupons_usos: () => [
    { cupom_id: "cccccccc-0000-4000-8000-000000000001", codigo: "PEDRO10", pedido: "SWC-AAA1", situacao: "paid", pago: true, cliente: "Ana", email: "ana@x.com", tem_conta: true, pecas: 299.8, desconto: 29.98, desconto_frete: 0, total: 289.82, em: new Date().toISOString() },
    { cupom_id: "cccccccc-0000-4000-8000-000000000001", codigo: "PEDRO10", pedido: "SWC-AAA2", situacao: "delivered", pago: true, cliente: "Caio", email: "caio@x.com", tem_conta: false, pecas: 149.9, desconto: 14.99, desconto_frete: 0, total: 154.91, em: new Date().toISOString() },
    { cupom_id: "cccccccc-0000-4000-8000-000000000001", codigo: "PEDRO10", pedido: "SWC-AAA3", situacao: "awaiting_payment", pago: false, cliente: "Duda", email: "duda@x.com", tem_conta: false, pecas: 149.9, desconto: 14.99, desconto_frete: 0, total: 154.91, em: new Date().toISOString() }],
  central_cupons_dos_pedidos: () => [],
  central_serie: () => Array.from({ length: 6 }, (_, i) => ({ mes: rpc.somarMeses(hoje.slice(0, 7) + '-01', i - 5).slice(0, 7), entradas: 0, saidas: 0, vendas: 0 })),
  central_buscar: (b) => { const t = String(b.p_q || '').toLowerCase(); if (t.length < 2) return [];
    return [...db.T.central_itens.filter(i => (i.nome + ' ' + (i.cor || '')).toLowerCase().includes(t)).map(i => ({ tipo: 'item', id: i.id, titulo: [i.nome, i.cor, i.tamanho].filter(Boolean).join(' · '), sub: i.colecao || 'Estoque' })),
      ...db.T.central_caixa.filter(l => String(l.descricao || '').toLowerCase().includes(t)).map(l => ({ tipo: 'caixa', id: l.id, titulo: l.descricao, sub: l.tipo, valor: (l.tipo === 'entrada' ? 1 : -1) * l.valor, data: l.data })),
      ...db.T.central_assinaturas.filter(a => a.nome.toLowerCase().includes(t)).map(a => ({ tipo: 'assinatura', id: a.id, titulo: a.nome, sub: 'Assinatura', valor: a.valor }))]; },
  central_fechar_mes: (b) => { const r = { mes: b.p_mes, fechado_por: U, fechado_por_nome: 'Bruno', fechado_em: new Date().toISOString(), entradas: 600, saidas: 0, saldo_final: 600, pendencias: b.p_pendencias || 0, obs: b.p_obs || null };
    db.T.central_fechamentos = (db.T.central_fechamentos || []).filter(x => x.mes !== b.p_mes).concat([r]); rev++; return r; },
};

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const out = (st, b) => { res.writeHead(st, { "Content-Type": "application/json" }); res.end(JSON.stringify(b)); };
  try {
    if (url.pathname.startsWith("/api/")) {
      let body = ""; for await (const c of req) body += c; body = body ? JSON.parse(body) : {};
      if (url.pathname === "/api/auth/sessao") return out(200, { data: { user } });
      if (url.pathname === "/api/auth/sessoes") return out(200, { data: { sessoes: [{ atual: true, aparelho: "Mac · Chrome", criado_em: new Date().toISOString(), expira_em: new Date(Date.now() + 30 * 864e5).toISOString() }, { atual: false, aparelho: "iPhone · Safari", criado_em: new Date().toISOString(), expira_em: new Date(Date.now() + 20 * 864e5).toISOString() }] } });
      if (url.pathname === "/api/rev") return out(200, { data: { rev } });
      if (url.pathname === "/api/arquivos" && req.method === "POST") { const id = require("crypto").randomUUID(); arqs.set(id, body); return out(200, { data: { id, url: "/api/arquivos/" + id } }); }
      const a = url.pathname.match(/^\/api\/arquivos\/(.+)$/);
      if (a) { const f = arqs.get(a[1]); if (!f) return out(404, {}); res.writeHead(200, { "Content-Type": f.tipo }); return res.end(Buffer.from(String(f.base64).replace(/^data:[^,]+,/, ""), "base64")); }
      if (url.pathname === "/api/lote") {
        const lst = [];
        for (const it of body.itens || []) {
          try {
            if (it.rpc) { lst.push({ data: extra[it.rpc] ? extra[it.rpc](it.body || {}) : await rpc.chamar({ cx: db, user }, it.rpc, it.body || {}) }); }
            else lst.push({ data: await dados.executar({ cx: db, user }, it.body) });
          } catch (e) { lst.push({ error: { message: e.message } }); }
        }
        return out(200, { data: lst });
      }
      if (url.pathname === "/api/q") { const ctx = { cx: db, user }; const d = await dados.executar(ctx, body); if (ctx.mudou) rev++; return out(200, { data: d }); }
      const m = url.pathname.match(/^\/api\/rpc\/(\w+)$/);
      if (m) { if (extra[m[1]]) return out(200, { data: extra[m[1]](body) }); const ctx = { cx: db, user }; const d = await rpc.chamar(ctx, m[1], body); rev++; return out(200, { data: d ?? null }); }
      return out(404, { error: { message: "rota de teste inexistente" } });
    }
    let f = path.join(PUB, url.pathname);
    if (!path.extname(url.pathname) || !fs.existsSync(f)) f = path.join(PUB, "index.html");
    const tipos = { ".js": "application/javascript", ".css": "text/css", ".html": "text/html", ".png": "image/png", ".webp": "image/webp", ".webmanifest": "application/json" };
    res.writeHead(200, { "Content-Type": tipos[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(res);
  } catch (e) { out(e.status || 500, { error: { message: e.message } }); }
}).listen(process.env.PORTA || 8787, () => console.log("dev em http://localhost:" + (process.env.PORTA || 8787)));

module.exports = { db };
