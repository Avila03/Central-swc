"use strict";
const test = require("node:test");
const assert = require("node:assert");
const { memdb } = require("./memdb");
const { chamar } = require("../lib/rpc");

const U = { bruno: "11111111-1111-4111-8111-111111111111", henrico: "22222222-2222-4222-8222-222222222222" };
const S = { bruno: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1", henrico: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa2", pedro: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa3" };
const socios = () => [
  { id: S.bruno, nome: "Bruno", participacao: 60, user_id: U.bruno },
  { id: S.henrico, nome: "Henrico", participacao: 20, user_id: U.henrico },
  { id: S.pedro, nome: "Pedro", participacao: 20, user_id: null },
];
const ctxDe = (db, user) => ({ cx: db, user: { id: U[user], nome: user, papel: user === "bruno" ? "dono" : "socio" } });
const soma = (arr) => Math.round(arr.reduce((a, c) => a + Number(c.valor), 0) * 100) / 100;

test("compra do bolso em 3 parcelas: cada sócio paga a parte dele em 3 meses", async () => {
  const db = memdb({ central_socios: socios() });
  await chamar(ctxDe(db, "bruno"), "central_criar_rateio", { p: {
    pago_por: S.bruno, modo: "participacao", descricao: "Prensa", valor_total: 100, data: "2026-12-11", categoria: "Outro",
    parcelas: 3, primeira: "2027-01-10",
    partes: [{ socio: S.bruno, valor: 60 }, { socio: S.henrico, valor: 20 }, { socio: S.pedro, valor: 20 }]
  } });
  const cobs = db.T.central_cobrancas;
  assert.strictEqual(cobs.length, 6);
  const h = cobs.filter(c => c.devedor === S.henrico);
  assert.deepStrictEqual(h.map(c => c.valor), [6.66, 6.66, 6.68]);
  assert.deepStrictEqual(h.map(c => c.vencimento), ["2027-01-10", "2027-02-10", "2027-03-10"]);
  assert.deepStrictEqual(h.map(c => `${c.parcela}/${c.parcelas}`), ["1/3", "2/3", "3/3"]);
  assert.strictEqual(soma(cobs), 40);
  // a compra entra inteira no caixa, com o aporte de quem pagou
  assert.deepStrictEqual(db.T.central_caixa.map(l => [l.tipo, l.valor]), [["saida", 100], ["entrada", 100]]);
});

test("compra à vista não cria vencimento nem parcela", async () => {
  const db = memdb({ central_socios: socios() });
  await chamar(ctxDe(db, "bruno"), "central_criar_rateio", { p: {
    pago_por: S.henrico, modo: "igual", descricao: "Sacos", valor_total: 30, data: "2026-12-11",
    partes: [{ socio: S.bruno, valor: 10 }, { socio: S.henrico, valor: 10 }, { socio: S.pedro, valor: 10 }]
  } });
  assert.strictEqual(db.T.central_cobrancas.length, 2);
  assert.ok(db.T.central_cobrancas.every(c => c.vencimento == null && c.parcela == null));
});

test("parcelar cobrança: só quem recebe, só em aberto, soma igual", async () => {
  const db = memdb({ central_socios: socios(), central_cobrancas: [
    { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", rateio_id: null, devedor: S.henrico, credor: S.bruno, valor: 100, status: "Pendente", descricao: "Empréstimo" }
  ] });
  await assert.rejects(chamar(ctxDe(db, "henrico"), "central_parcelar_cobranca", { p_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", p_parcelas: 4 }), /quem vai receber/);
  await chamar(ctxDe(db, "bruno"), "central_parcelar_cobranca", { p_id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", p_parcelas: 3, p_primeira: "2027-01-31" });
  const cobs = db.T.central_cobrancas;
  assert.strictEqual(cobs.length, 3);
  assert.strictEqual(soma(cobs), 100);
  assert.deepStrictEqual(cobs.map(c => c.vencimento), ["2027-01-31", "2027-02-28", "2027-03-31"]);
  assert.ok(cobs.every(c => c.descricao === "Empréstimo" && c.credor === S.bruno));
  await assert.rejects(chamar(ctxDe(db, "bruno"), "central_parcelar_cobranca", { p_id: cobs[0].id, p_parcelas: 2 }), /já é uma parcela/);
});

test("dívida avulsa: quem registra é quem recebe", async () => {
  const db = memdb({ central_socios: socios() });
  await chamar(ctxDe(db, "henrico"), "central_nova_divida", { p: { devedor: S.pedro, valor: 650, descricao: "Aporte do Drop", parcelas: 2, primeira: "2027-01-05" } });
  assert.deepStrictEqual(db.T.central_cobrancas.map(c => [c.credor, c.devedor, c.valor]), [[S.henrico, S.pedro, 325], [S.henrico, S.pedro, 325]]);
  await assert.rejects(chamar(ctxDe(db, "henrico"), "central_nova_divida", { p: { devedor: S.henrico, valor: 10, descricao: "x" } }), /quem deve/);
});

test("assinatura pelo caixa: lança saída e passa para o mês seguinte", async () => {
  const db = memdb({ central_socios: socios(), central_assinaturas: [
    { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", nome: "Canva", valor: 34.9, ciclo: "Mensal", proxima: "2027-01-31", pago_por: null, categoria: "Ferramentas / assinaturas", status: "Ativa" }
  ] });
  await chamar(ctxDe(db, "bruno"), "central_cobrar_assinatura", { p_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" });
  assert.deepStrictEqual(db.T.central_caixa.map(l => [l.tipo, l.valor, l.data, l.descricao]), [["saida", 34.9, "2027-01-31", "Assinatura: Canva"]]);
  assert.strictEqual(db.T.central_assinaturas[0].proxima, "2027-02-28");
  await chamar(ctxDe(db, "bruno"), "central_cobrar_assinatura", { p_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", p_pular: true });
  assert.strictEqual(db.T.central_caixa.length, 1);
  assert.strictEqual(db.T.central_assinaturas[0].proxima, "2027-03-28");
});

test("assinatura no cartão de um sócio: vira compra do bolso dividida pela participação", async () => {
  const db = memdb({ central_socios: socios(), central_assinaturas: [
    { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", nome: "Hostinger", valor: 119.88, ciclo: "Anual", proxima: "2026-12-11", pago_por: S.bruno, categoria: "Ferramentas / assinaturas", status: "Ativa" }
  ] });
  await chamar(ctxDe(db, "bruno"), "central_cobrar_assinatura", { p_id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd" });
  assert.deepStrictEqual(db.T.central_cobrancas.map(c => [c.devedor, c.valor]), [[S.henrico, 23.97], [S.pedro, 23.97]]);
  assert.strictEqual(db.T.central_rateios[0].valor_total, 119.88);
  assert.strictEqual(db.T.central_assinaturas[0].proxima, "2027-12-11");
});

test("comissão de cupom: paga com saída no caixa e não deixa pagar o mesmo pedido de novo", async () => {
  const cup = "ffffffff-ffff-4fff-8fff-ffffffffffff";
  const db = memdb({ central_socios: socios(), central_cupons: [{ id: cup, codigo: "PEDRO10", dono: "Pedro", tipo: "percentual", valor: 10, comissao_tipo: "percentual", comissao_valor: 10 }] });
  const ctx = ctxDe(db, "bruno");
  await chamar(ctx, "central_pagar_comissao", { p: { cupom_id: cup, valor: 25.5, data: "2026-12-11", pedidos: [{ ref: "SWC-1", valor: 13.5 }, { ref: "SWC-2", valor: 12 }] } });
  assert.deepStrictEqual(db.T.central_caixa.map(l => [l.tipo, l.valor, l.categoria, l.pessoa]), [["saida", 25.5, "Comissão / divulgação", "Pedro"]]);
  assert.strictEqual(db.T.central_comissoes.length, 1);
  await assert.rejects(chamar(ctx, "central_pagar_comissao", { p: { cupom_id: cup, valor: 12, pedidos: [{ ref: "SWC-2", valor: 12 }] } }), /já foi paga/);
  await chamar(ctx, "central_excluir_comissao", { p_id: db.T.central_comissoes[0].id });
  assert.strictEqual(db.T.central_comissoes.length, 0);
  assert.strictEqual(db.T.central_caixa.length, 0);
});

test("desfazer o Cobrou de assinatura apaga o lançamento e volta a data", async () => {
  const id = "dddddddd-dddd-4ddd-8ddd-dddddddddddd";
  const db = memdb({ central_socios: socios(), central_assinaturas: [{ id, nome: "Canva", valor: 34.9, ciclo: "Mensal", proxima: "2027-01-31", pago_por: null, categoria: "Ferramentas / assinaturas", status: "Ativa" }] });
  const ctx = ctxDe(db, "bruno");
  const ref = await chamar(ctx, "central_cobrar_assinatura", { p_id: id });
  await chamar(ctx, "central_desfazer_assinatura", { p_id: id, p_ref: ref, p_proxima: "2027-01-31" });
  assert.strictEqual(db.T.central_caixa.length, 0);
  assert.strictEqual(db.T.central_assinaturas[0].proxima, "2027-01-31");
});

test("valor de cobrança entre sócios não muda depois de criado", async () => {
  const { executar } = require("../lib/dados");
  const db = memdb({ central_membros: [{ user_id: U.bruno, nome: "Bruno", papel: "dono" }], central_socios: socios(), central_cobrancas: [
    { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", rateio_id: null, devedor: S.henrico, credor: S.bruno, valor: 100, status: "Pendente" }] });
  const ctx = ctxDe(db, "bruno"); ctx.user.papel = "dono";
  await assert.rejects(executar(ctx, { t: "central_cobrancas", op: "update", v: { valor: 1 }, f: [["eq", "id", "cccccccc-cccc-4ccc-8ccc-cccccccccccc"]] }), /não pode ser alterado/);
  await executar(ctx, { t: "central_cobrancas", op: "update", v: { status: "Paga" }, f: [["eq", "id", "cccccccc-cccc-4ccc-8ccc-cccccccccccc"]] });
  assert.strictEqual(db.T.central_cobrancas[0].status, "Paga");
});

test("troca: peça volta ao estoque, nova sai, frete no caixa; desfazer apaga tudo", async () => {
  const P = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb1", I1 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2", I2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb3";
  const db = memdb({ central_socios: socios(), central_pedidos: [{ id: P, numero: 7, status: "Entregue", cliente_nome: "Ana" }],
    central_itens: [{ id: I1, nome: "Camiseta", tamanho: "M", quantidade: 0 }, { id: I2, nome: "Camiseta", tamanho: "G", quantidade: 3 }] });
  const ctx = ctxDe(db, "bruno");
  const id = await chamar(ctx, "central_registrar_troca", { p: { pedido_id: P, tipo: "Troca", volta_item_id: I1, volta_qtd: 1, sai_item_id: I2, sai_qtd: 1, frete_custo: 22.5, data: "2026-12-12" } });
  assert.deepStrictEqual(db.T.central_itens.map(i => i.quantidade), [1, 2]);
  assert.deepStrictEqual(db.T.central_caixa.map(l => [l.tipo, l.valor, l.categoria]), [["saida", 22.5, "Troca / devolução"]]);
  await chamar(ctx, "central_excluir_troca", { p_id: id });
  assert.deepStrictEqual(db.T.central_itens.map(i => i.quantidade), [0, 3]);
  assert.strictEqual(db.T.central_caixa.length + db.T.central_trocas.length, 0);
});
