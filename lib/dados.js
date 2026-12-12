// Motor de dados do painel: traduz as consultas do navegador (formato parecido com o supabase-js)
// em SQL parametrizado e aplica, linha a linha, as regras que no Supabase eram gatilhos
// (log, saldo de estoque, baixa de pedido, cancelamento, confirmação de cobrança).
"use strict";
const crypto = require("crypto");
const { T } = require("./schema");

const uuid = () => crypto.randomUUID();
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const agoraISO = () => new Date().toISOString();
const round2 = (n) => Math.round(Number(n) * 100) / 100;

function falha(msg, status = 400) { const e = new Error(msg); e.publico = true; e.status = status; return e; }

// ---------- conversão de valores ----------
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function paraBanco(tipo, v) {
  if (v === null || v === undefined) return null;
  switch (tipo) {
    case "uuid": {
      const s = String(v).toLowerCase();
      if (!UUID_RE.test(s)) throw falha("Identificador inválido");
      return s;
    }
    case "num": case "int": {
      if (v === "") return null;
      const n = Number(v);
      if (!Number.isFinite(n)) throw falha("Número inválido");
      return n;
    }
    case "date": {
      const s = String(v).slice(0, 10);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) throw falha("Data inválida");
      return s;
    }
    case "ts": {
      const d = new Date(v);
      if (isNaN(d)) throw falha("Data e hora inválidas");
      return d.toISOString().replace("T", " ").replace("Z", "");
    }
    case "json": return typeof v === "string" ? v : JSON.stringify(v);
    default: return typeof v === "string" ? v : String(v);
  }
}

function doBanco(tipo, v) {
  if (v === null || v === undefined) return null;
  switch (tipo) {
    case "num": case "int": return Number(v);
    case "ts": return /^\d{4}-\d{2}-\d{2} /.test(v) ? v.replace(" ", "T") + (v.includes(".") ? "" : ".000") + "Z" : v;
    case "json": if (typeof v !== "string") return v; try { return JSON.parse(v); } catch { return v; }
    default: return v;
  }
}

function linha(t, row, colunas) {
  const def = T[t].cols, out = {};
  for (const c of colunas || Object.keys(row)) if (c in def) out[c] = doBanco(def[c], row[c]);
  return out;
}

const q = (id) => "`" + id + "`";

function tabela(t) {
  if (!Object.prototype.hasOwnProperty.call(T, t)) throw falha("Tabela inválida");
  return T[t];
}
function coluna(t, c) {
  if (typeof c !== "string" || !Object.prototype.hasOwnProperty.call(T[t].cols, c)) throw falha("Coluna inválida: " + String(c).slice(0, 40));
  return c;
}

// ---------- permissões (o que no Supabase era RLS) ----------
function pode(ctx, t, acao) {
  const regra = tabela(t)[acao];
  if (!regra) return false;
  if (!ctx.user || !ctx.user.papel) return false;
  return regra === "membro" || ctx.user.papel === "dono";
}
function exigir(ctx, t, acao) {
  if (!pode(ctx, t, acao)) throw falha("Sem permissão para essa ação", 403);
}

// ---------- filtros ----------
function where(t, filtros) {
  const partes = [], params = [];
  for (const f of filtros || []) {
    if (!Array.isArray(f) || f.length < 2) throw falha("Filtro inválido");
    const [op, c, v] = f; coluna(t, c);
    const tipo = T[t].cols[c];
    switch (op) {
      case "eq": partes.push(`${q(c)} = ?`); params.push(paraBanco(tipo, v)); break;
      case "neq": partes.push(`(${q(c)} <> ? OR ${q(c)} IS NULL)`); params.push(paraBanco(tipo, v)); break;
      case "gt": partes.push(`${q(c)} > ?`); params.push(paraBanco(tipo, v)); break;
      case "gte": partes.push(`${q(c)} >= ?`); params.push(paraBanco(tipo, v)); break;
      case "lt": partes.push(`${q(c)} < ?`); params.push(paraBanco(tipo, v)); break;
      case "lte": partes.push(`${q(c)} <= ?`); params.push(paraBanco(tipo, v)); break;
      case "is": partes.push(`${q(c)} IS NULL`); break;
      case "notis": partes.push(`${q(c)} IS NOT NULL`); break;
      case "in": case "notin": {
        if (!Array.isArray(v)) throw falha("Filtro inválido");
        if (!v.length) { partes.push(op === "in" ? "1 = 0" : "1 = 1"); break; }
        if (v.length > 500) throw falha("Filtro grande demais");
        partes.push(`${q(c)} ${op === "in" ? "IN" : "NOT IN"} (${v.map(() => "?").join(",")})`);
        params.push(...v.map(x => paraBanco(tipo, x)));
        break;
      }
      default: throw falha("Filtro inválido");
    }
  }
  return { sql: partes.length ? " WHERE " + partes.join(" AND ") : "", params };
}

// "*, central_pedido_itens(quantidade,preco_unit), central_caixa(id)"
function lerColunas(t, str) {
  const def = T[t];
  const s = String(str || "*").replace(/\s+/g, "");
  const partes = []; let nivel = 0, atual = "";
  for (const ch of s) {
    if (ch === "(") nivel++;
    if (ch === ")") nivel--;
    if (ch === "," && nivel === 0) { partes.push(atual); atual = ""; } else atual += ch;
  }
  if (atual) partes.push(atual);
  const cols = new Set(), filhos = [];
  for (const p of partes) {
    const m = p.match(/^([a-z_]+)\((.*)\)$/);
    if (m) {
      const fk = def.filhos && def.filhos[m[1]];
      if (!fk) throw falha("Relação inválida");
      filhos.push({ t: m[1], fk, cols: lerColunas(m[1], m[2]).cols });
    } else if (p === "*") Object.keys(def.cols).forEach(c => cols.add(c));
    else cols.add(coluna(t, p));
  }
  if (!cols.size && !filhos.length) Object.keys(def.cols).forEach(c => cols.add(c));
  return { cols: [...cols], filhos };
}

function ordem(t, ordens) {
  if (!ordens || !ordens.length) return "";
  return " ORDER BY " + ordens.map(([c, asc]) => {
    coluna(t, c);
    // como no Postgres: crescente deixa vazios no fim; decrescente, no começo
    return asc === false ? `${q(c)} IS NULL DESC, ${q(c)} DESC` : `${q(c)} IS NULL, ${q(c)} ASC`;
  }).join(", ");
}

// ---------- leitura ----------
async function selecionar(cx, t, req) {
  const { cols, filhos } = lerColunas(t, req.cols);
  const pk = T[t].pk[0];
  const busca = filhos.length && !cols.includes(pk) ? [...cols, pk] : cols;
  const w = where(t, req.f);
  let sql = `SELECT ${busca.map(q).join(", ")} FROM ${q(t)}${w.sql}${ordem(t, req.o)}`;
  const params = [...w.params];
  if (Array.isArray(req.rng)) {
    const de = Math.max(0, parseInt(req.rng[0], 10) || 0), ate = Math.max(de, parseInt(req.rng[1], 10) || de);
    sql += " LIMIT ? OFFSET ?"; params.push(Math.min(ate - de + 1, 1000), de);
  } else if (req.lim) {
    sql += " LIMIT ?"; params.push(Math.min(Math.max(1, parseInt(req.lim, 10) || 1), 5000));
  }
  const rows = (await cx.q(sql, params)).map(r => linha(t, r, busca));
  for (const fi of filhos) {
    const ids = rows.map(r => r[pk]).filter(Boolean);
    const porPai = new Map();
    if (ids.length) {
      const fc = fi.cols.includes(fi.fk) ? fi.cols : [...fi.cols, fi.fk];
      const filhosRows = await cx.q(`SELECT ${fc.map(q).join(", ")} FROM ${q(fi.t)} WHERE ${q(fi.fk)} IN (${ids.map(() => "?").join(",")})`, ids);
      for (const r of filhosRows) {
        const o = linha(fi.t, r, fc), pai = o[fi.fk];
        if (!fi.cols.includes(fi.fk)) delete o[fi.fk];
        if (!porPai.has(pai)) porPai.set(pai, []);
        porPai.get(pai).push(o);
      }
    }
    for (const r of rows) r[fi.t] = porPai.get(r[pk]) || [];
  }
  if (busca !== cols) for (const r of rows) delete r[pk];
  return rows;
}

// ---------- operações por linha (com as regras) ----------
function chave(t, row) {
  const o = {};
  for (const c of T[t].pk) o[c] = row[c];
  return o;
}

async function buscarLinha(cx, t, pkObj, travar = false) {
  const f = Object.entries(pkObj).map(([c, v]) => ["eq", c, v]);
  const w = where(t, f);
  const r = await cx.q(`SELECT * FROM ${q(t)}${w.sql} LIMIT 1${travar ? " FOR UPDATE" : ""}`, w.params);
  return r[0] ? linha(t, r[0]) : null;
}

async function linhasAlvo(cx, t, filtros) {
  if (!filtros || !filtros.length) throw falha("Alteração sem filtro não é permitida");
  const w = where(t, filtros);
  return (await cx.q(`SELECT * FROM ${q(t)}${w.sql} FOR UPDATE`, w.params)).map(r => linha(t, r));
}

function limparValores(t, obj) {
  if (!obj || typeof obj !== "object" || Array.isArray(obj)) throw falha("Dados inválidos");
  const out = {};
  for (const [c, v] of Object.entries(obj)) { coluna(t, c); out[c] = v; }
  return out;
}

async function inserirLinha(ctx, t, dados) {
  const def = T[t];
  const row = { ...dados };
  if (def.pk.length === 1 && def.pk[0] === "id" && def.cols.id === "uuid" && !row.id) row.id = uuid();
  if ("data" in def.cols && def.cols.data === "date" && (row.data === undefined || row.data === null || row.data === "")) row.data = hojeSP();
  delete row.numero; // gerado pelo banco
  if (t === "central_itens" && row.sku === "") row.sku = null;
  const cs = Object.keys(row);
  await ctx.cx.q(`INSERT INTO ${q(t)} (${cs.map(q).join(", ")}) VALUES (${cs.map(() => "?").join(", ")})`,
    cs.map(c => paraBanco(def.cols[c], row[c])));
  const nova = await buscarLinha(ctx.cx, t, chave(t, row));
  await depoisInserir(ctx, t, nova);
  ctx.mudou = true;
  return nova;
}

async function atualizarLinha(ctx, t, antiga, mudancas) {
  const def = T[t];
  const nova = { ...antiga, ...mudancas };
  await antesAtualizar(ctx, t, antiga, nova);
  const cs = Object.keys(def.cols).filter(c => !def.pk.includes(c) && c !== "numero" && JSON.stringify(nova[c] ?? null) !== JSON.stringify(antiga[c] ?? null));
  if (!cs.length) return antiga;
  const w = where(t, def.pk.map(c => ["eq", c, antiga[c]]));
  await ctx.cx.q(`UPDATE ${q(t)} SET ${cs.map(c => `${q(c)} = ?`).join(", ")}${w.sql}`,
    [...cs.map(c => paraBanco(def.cols[c], nova[c])), ...w.params]);
  const salva = await buscarLinha(ctx.cx, t, chave(t, antiga));
  await depoisAtualizar(ctx, t, antiga, salva);
  ctx.mudou = true;
  return salva;
}

async function excluirLinha(ctx, t, antiga) {
  await antesExcluir(ctx, t, antiga);
  const w = where(t, T[t].pk.map(c => ["eq", c, antiga[c]]));
  await ctx.cx.q(`DELETE FROM ${q(t)}${w.sql}`, w.params);
  await depoisExcluir(ctx, t, antiga);
  ctx.mudou = true;
}

// ---------- regras (antes gatilhos no Postgres) ----------
async function registrarLog(ctx, t, acao, antes, depois) {
  const campo = T[t].log;
  if (!campo) return;
  const ref = (depois || antes)[campo];
  await ctx.cx.q("INSERT INTO central_log (usuario_id, usuario_nome, tabela, registro_id, acao, antes, depois) VALUES (?, ?, ?, ?, ?, ?, ?)", [
    ctx.user?.id || null,
    ctx.user ? (ctx.user.nome || "desconhecido") : "sistema",
    t.replace(/^central_/, ""), ref == null ? null : String(ref), acao,
    antes ? JSON.stringify(antes) : null, depois ? JSON.stringify(depois) : null
  ]);
}

async function ajustarItem(ctx, itemId, delta) {
  if (!itemId || !delta) return;
  const item = await buscarLinha(ctx.cx, "central_itens", { id: itemId }, true);
  if (item) await atualizarLinha(ctx, "central_itens", item, { quantidade: round2(item.quantidade + delta) });
}
const sinal = (m) => (m.tipo === "entrada" ? 1 : -1) * Number(m.quantidade);

async function baixarItemDePedido(ctx, pi) {
  // refaz a saída de estoque de uma peça de pedido (se o pedido não estiver cancelado)
  const ped = await buscarLinha(ctx.cx, "central_pedidos", { id: pi.pedido_id });
  let mov = null;
  if (pi.item_id && ped && ped.status !== "Cancelado") {
    const m = await inserirLinha(ctx, "central_mov_estoque", {
      item_id: pi.item_id, tipo: "saida", quantidade: pi.quantidade, motivo: "Pedido #" + ped.numero, pedido_id: pi.pedido_id
    });
    mov = m.id;
  }
  const atual = await buscarLinha(ctx.cx, "central_pedido_itens", { id: pi.id }, true);
  if (atual && (atual.mov_id || null) !== mov) await atualizarLinha(ctx, "central_pedido_itens", atual, { mov_id: mov });
}

async function apagarMov(ctx, movId) {
  if (!movId) return;
  const m = await buscarLinha(ctx.cx, "central_mov_estoque", { id: movId }, true);
  if (m) await excluirLinha(ctx, "central_mov_estoque", m);
}

// colunas que não mudam depois de criadas: valores de dinheiro entre sócios e comissões pagas
const TRAVADAS = {
  central_cobrancas: ["valor", "devedor", "credor", "rateio_id", "parcela", "parcelas"],
  central_comissoes: ["cupom_id", "valor", "pedidos", "caixa_id", "data"],
};

async function antesAtualizar(ctx, t, antiga, nova) {
  if (T[t].touch) nova.atualizado_em = agoraISO();
  for (const c of TRAVADAS[t] || []) {
    if (JSON.stringify(antiga[c] ?? null) !== JSON.stringify(nova[c] ?? null)) throw falha("Esse valor não pode ser alterado depois de criado. Para corrigir, desfaça e lance de novo.", 400);
  }
  if (t === "central_cobrancas" && ((nova.status === "Confirmada") !== (antiga.status === "Confirmada"))) {
    const r = await ctx.cx.q("SELECT 1 FROM central_socios WHERE id = ? AND user_id = ? LIMIT 1", [nova.credor, ctx.user?.id || ""]);
    if (!r.length) throw falha("Só quem recebeu o valor pode confirmar o pagamento", 403);
    nova.confirmado_em = nova.status === "Confirmada" ? agoraISO() : null;
  }
}

async function depoisInserir(ctx, t, nova) {
  await registrarLog(ctx, t, "criou", null, nova);
  if (t === "central_mov_estoque") await ajustarItem(ctx, nova.item_id, sinal(nova));
  if (t === "central_pedido_itens") await baixarItemDePedido(ctx, nova);
}

async function depoisAtualizar(ctx, t, antiga, nova) {
  // "Paguei": avisa no celular quem vai receber
  if (t === "central_cobrancas" && nova.status === "Paga" && antiga.status !== "Paga" && ctx.avisos) {
    const r = await ctx.cx.q(`SELECT c.user_id, d.nome devedor FROM central_socios c JOIN central_socios d ON d.id = ? WHERE c.id = ? LIMIT 1`, [nova.devedor, nova.credor]);
    if (r[0] && r[0].user_id && r[0].user_id !== ctx.user?.id) {
      ctx.avisos.push({ para: [r[0].user_id], msg: { titulo: "Pagamento entre sócios", corpo: `${r[0].devedor} marcou que pagou ${Number(nova.valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}. Confirme quando cair.`, url: "/dinheiro/socios" } });
    }
  }
  const semTouch = (o) => { const c = { ...o }; delete c.atualizado_em; return JSON.stringify(c); };
  if (semTouch(antiga) !== semTouch(nova)) await registrarLog(ctx, t, "editou", antiga, nova);
  if (t === "central_mov_estoque") {
    if (antiga.item_id === nova.item_id) await ajustarItem(ctx, nova.item_id, round2(sinal(nova) - sinal(antiga)));
    else { await ajustarItem(ctx, antiga.item_id, -sinal(antiga)); await ajustarItem(ctx, nova.item_id, sinal(nova)); }
  }
  if (t === "central_pedido_itens" && (antiga.item_id !== nova.item_id || Number(antiga.quantidade) !== Number(nova.quantidade))) {
    await apagarMov(ctx, antiga.mov_id);
    await baixarItemDePedido(ctx, nova);
  }
  if (t === "central_pedidos" && antiga.status !== nova.status) {
    const itens = (await ctx.cx.q("SELECT * FROM central_pedido_itens WHERE pedido_id = ? FOR UPDATE", [nova.id])).map(r => linha("central_pedido_itens", r));
    if (nova.status === "Cancelado") {
      for (const pi of itens) if (pi.mov_id) await apagarMov(ctx, pi.mov_id);
    } else if (antiga.status === "Cancelado") {
      for (const pi of itens) if (pi.item_id) await baixarItemDePedido(ctx, pi);
    }
  }
}

async function antesExcluir(ctx, t, antiga) {
  if (t === "central_pedidos") {
    // as peças saem uma a uma para o estoque voltar
    const itens = (await ctx.cx.q("SELECT * FROM central_pedido_itens WHERE pedido_id = ? FOR UPDATE", [antiga.id])).map(r => linha("central_pedido_itens", r));
    for (const pi of itens) await excluirLinha(ctx, "central_pedido_itens", pi);
  }
  if (t === "central_membros") await ctx.cx.q("DELETE FROM central_sessoes WHERE user_id = ?", [antiga.user_id]);
}

async function depoisExcluir(ctx, t, antiga) {
  await registrarLog(ctx, t, "excluiu", antiga, null);
  if (t === "central_mov_estoque") await ajustarItem(ctx, antiga.item_id, -sinal(antiga));
  if (t === "central_pedido_itens") await apagarMov(ctx, antiga.mov_id);
}

// ---------- operação vinda do navegador ----------
async function executar(ctx, req) {
  const t = req && req.t;
  tabela(t);
  const op = req.op || "select";
  const valores = () => (Array.isArray(req.v) ? req.v : [req.v]).map(v => limparValores(t, v));
  let out = null;
  if (op === "select") {
    exigir(ctx, t, "ler");
    out = await selecionar(ctx.cx, t, req);
  } else if (op === "insert") {
    exigir(ctx, t, "criar");
    const vs = valores();
    if (vs.length > 300) throw falha("Muitas linhas de uma vez");
    const novas = [];
    for (const v of vs) novas.push(await inserirLinha(ctx, t, v));
    out = novas;
  } else if (op === "upsert") {
    exigir(ctx, t, "criar"); exigir(ctx, t, "editar");
    const novas = [];
    for (const v of valores()) {
      const pkObj = {};
      for (const c of T[t].pk) { if (v[c] === undefined || v[c] === null) throw falha("Chave obrigatória"); pkObj[c] = v[c]; }
      const ex = await buscarLinha(ctx.cx, t, pkObj, true);
      novas.push(ex ? await atualizarLinha(ctx, t, ex, v) : await inserirLinha(ctx, t, v));
    }
    out = novas;
  } else if (op === "update") {
    exigir(ctx, t, "editar");
    const mud = limparValores(t, req.v);
    for (const c of T[t].pk) if (c in mud) delete mud[c];
    const novas = [];
    for (const r of await linhasAlvo(ctx.cx, t, req.f)) novas.push(await atualizarLinha(ctx, t, r, mud));
    out = novas;
  } else if (op === "delete") {
    exigir(ctx, t, "excluir");
    const alvo = await linhasAlvo(ctx.cx, t, req.f);
    for (const r of alvo) {
      // a linha pode já ter saído junto com outra (ex.: peça apagada com o pedido)
      if (await buscarLinha(ctx.cx, t, chave(t, r), true)) await excluirLinha(ctx, t, r);
    }
    out = alvo;
  } else throw falha("Operação inválida");

  if (op !== "select") {
    if (!req.ret) out = null;
    else if (req.cols && req.cols !== "*") { const { cols } = lerColunas(t, req.cols); out = out.map(r => Object.fromEntries(cols.map(c => [c, r[c]]))); }
  }
  if (req.one) {
    const arr = out || [];
    if (arr.length > 1 || (req.one === "single" && arr.length !== 1)) {
      throw falha(arr.length ? "Mais de um registro encontrado" : "Registro não encontrado", 406);
    }
    out = arr[0] || null;
  }
  return out;
}

async function marcarRevisao(cx) {
  await cx.q("UPDATE central_revisao SET rev = rev + 1 WHERE id = 1");
}

module.exports = {
  executar, marcarRevisao, inserirLinha, atualizarLinha, excluirLinha, buscarLinha, linha,
  falha, uuid, hojeSP, round2, paraBanco, doBanco
};
