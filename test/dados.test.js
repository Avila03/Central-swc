"use strict";
const test = require("node:test");
const assert = require("node:assert");
const dados = require("../lib/dados");

function fakeCx(respostas) {
  const log = [];
  return { log, q: async (sql, params) => { log.push([sql, params]); const r = respostas.shift(); return typeof r === "function" ? r(sql, params) : (r || []); } };
}
const dono = { id: "11111111-1111-4111-8111-111111111111", nome: "Bruno", papel: "dono" };
const socio = { ...dono, papel: "socio" };

test("select com filtros, ordem, embed e conversões", async () => {
  const cx = fakeCx([
    [{ id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", numero: 3, status: "Pago", criado_em: "2026-11-28 12:00:00.123", frete: 10.5 }],
    [{ pedido_id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", quantidade: 2, preco_unit: 50 }]
  ]);
  const out = await dados.executar({ cx, user: socio }, { t: "central_pedidos", cols: "id,numero,status,criado_em,frete,central_pedido_itens(quantidade,preco_unit)", f: [["notin", "status", ["Entregue", "Cancelado"]], ["gte", "data", "2026-11-01"]], o: [["numero", false]] });
  assert.match(cx.log[0][0], /SELECT `id`, `numero`, `status`, `criado_em`, `frete` FROM `central_pedidos` WHERE `status` NOT IN \(\?,\?\) AND `data` >= \? ORDER BY `numero` IS NULL DESC, `numero` DESC/);
  assert.deepStrictEqual(cx.log[0][1], ["Entregue", "Cancelado", "2026-11-01"]);
  assert.strictEqual(out[0].criado_em, "2026-11-28T12:00:00.123Z");
  assert.deepStrictEqual(out[0].central_pedido_itens, [{ quantidade: 2, preco_unit: 50 }]);
});

test("permissões: sócio não lê log nem edita sócios; coluna desconhecida falha", async () => {
  await assert.rejects(dados.executar({ cx: fakeCx([]), user: socio }, { t: "central_log" }), /permissão/);
  await assert.rejects(dados.executar({ cx: fakeCx([]), user: socio }, { t: "central_socios", op: "update", v: { nome: "x" }, f: [["eq", "id", dono.id]] }), /permissão/);
  await assert.rejects(dados.executar({ cx: fakeCx([]), user: dono }, { t: "central_itens", cols: "id,senha" }), /Coluna inválida/);
  await assert.rejects(dados.executar({ cx: fakeCx([]), user: dono }, { t: "central_usuarios" }), /Tabela inválida/);
  await assert.rejects(dados.executar({ cx: fakeCx([]), user: dono }, { t: "central_itens", op: "delete" }), /sem filtro/);
});

test("insert de movimentação ajusta saldo do item e registra log", async () => {
  const item = { id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", nome: "Camiseta", quantidade: 5, atualizado_em: "2026-11-01 00:00:00.000" };
  const cx = fakeCx([
    [], // INSERT mov
    (sql) => [{ id: "x", item_id: item.id, tipo: "entrada", quantidade: 3 }], // reselect mov (id ignorado)
    [], // log criou mov
    [item], // buscar item FOR UPDATE
    [], // UPDATE item
    [{ ...item, quantidade: 8 }], // reselect item
    [] // log editou item
  ]);
  const ctx = { cx, user: socio };
  await dados.executar(ctx, { t: "central_mov_estoque", op: "insert", v: { item_id: item.id, tipo: "entrada", quantidade: 3 } });
  const upd = cx.log.find(([s]) => s.startsWith("UPDATE `central_itens`"));
  assert.ok(upd, "atualizou item");
  assert.ok(upd[1].includes(8), "quantidade 5+3");
  assert.ok(cx.log.filter(([s]) => s.startsWith("INSERT INTO central_log")).length === 2);
  assert.strictEqual(ctx.mudou, true);
});

test("single sem resultado vira erro 406; maybeSingle devolve null", async () => {
  await assert.rejects(dados.executar({ cx: fakeCx([[]]), user: socio }, { t: "central_itens", f: [["eq", "id", dono.id]], one: "single" }), /não encontrado/);
  const r = await dados.executar({ cx: fakeCx([[]]), user: socio }, { t: "central_itens", f: [["eq", "id", dono.id]], one: "maybe" });
  assert.strictEqual(r, null);
});

test("somarMeses fecha no fim do mês", () => {
  const { somarMeses } = require("../lib/rpc");
  assert.strictEqual(somarMeses("2026-01-31", 1), "2026-02-28");
  assert.strictEqual(somarMeses("2026-11-15", 3), "2027-02-15");
  assert.strictEqual(somarMeses("2026-03-01", -5), "2025-10-01");
});
