// Comprovantes enviados direto pela Central (foto ou PDF), guardados no próprio MySQL.
// Ficam no banco, e não no disco, porque cada deploy da Hostinger substitui a pasta do app.
"use strict";
const crypto = require("crypto");
const db = require("./db");

const MAX_BYTES = 5 * 1024 * 1024;
const TIPOS = {
  "image/jpeg": (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  "image/png": (b) => b.slice(0, 4).toString("hex") === "89504e47",
  "image/webp": (b) => b.slice(0, 4).toString() === "RIFF" && b.slice(8, 12).toString() === "WEBP",
  "application/pdf": (b) => b.slice(0, 4).toString() === "%PDF",
};
// colunas que guardam o endereço de um comprovante
const REFERENCIAS = ["central_caixa", "central_contas", "central_rateios", "central_cobrancas", "central_comissoes"];

const falha = (msg, status = 400) => Object.assign(new Error(msg), { publico: true, status });

function limparNome(nome, tipo) {
  const base = String(nome || "comprovante").normalize("NFKD").replace(/[^\w.\- ]+/g, "").trim().slice(0, 120) || "comprovante";
  const ext = { "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp", "application/pdf": ".pdf" }[tipo];
  return base.toLowerCase().endsWith(ext) ? base : base.replace(/\.[a-z0-9]{2,5}$/i, "") + ext;
}

async function salvar(user, body) {
  const tipo = String(body.tipo || "");
  if (!TIPOS[tipo]) throw falha("Envie uma foto (JPG, PNG, WEBP) ou um PDF");
  const b64 = String(body.base64 || "").replace(/^data:[^,]+,/, "");
  const dados = Buffer.from(b64, "base64");
  if (!dados.length) throw falha("Arquivo vazio");
  if (dados.length > MAX_BYTES) throw falha("Arquivo maior que 5 MB", 413);
  if (!TIPOS[tipo](dados)) throw falha("O conteúdo não confere com o tipo do arquivo");
  const id = crypto.randomUUID();
  await db.query("INSERT INTO central_arquivos (id, nome, tipo, tamanho, dados, criado_por) VALUES (?, ?, ?, ?, ?, ?)",
    [id, limparNome(body.nome, tipo), tipo, dados.length, dados, user.id]);
  return { id, url: "/api/arquivos/" + id };
}

async function servir(res, id) {
  if (!/^[0-9a-f-]{36}$/i.test(id)) { res.writeHead(404); return res.end(); }
  const r = (await db.query("SELECT nome, tipo, dados FROM central_arquivos WHERE id = ? LIMIT 1", [id]))[0];
  if (!r) { res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" }); return res.end("Comprovante não encontrado"); }
  res.writeHead(200, {
    "Content-Type": r.tipo,
    "Content-Length": r.dados.length,
    "Content-Disposition": `inline; filename="${r.nome.replace(/"/g, "")}"`,
    "Cache-Control": "private, max-age=86400",
    "Content-Security-Policy": "sandbox; default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; object-src 'self'",
  });
  res.end(r.dados);
}

// apaga arquivos enviados há mais de 2 dias que nenhum registro usa (formulário cancelado, registro excluído)
async function limparOrfaos() {
  const usados = new Set();
  for (const t of REFERENCIAS) {
    const rows = await db.query(`SELECT comprovante_url u FROM ${t} WHERE comprovante_url LIKE '/api/arquivos/%'`);
    rows.forEach(r => usados.add(String(r.u).slice("/api/arquivos/".length)));
  }
  const velhos = await db.query("SELECT id FROM central_arquivos WHERE criado_em < (NOW() - INTERVAL 2 DAY)");
  const apagar = velhos.map(r => r.id).filter(id => !usados.has(id));
  for (let i = 0; i < apagar.length; i += 200) {
    const lote = apagar.slice(i, i + 200);
    await db.query(`DELETE FROM central_arquivos WHERE id IN (${lote.map(() => "?").join(",")})`, lote);
  }
  return apagar.length;
}

module.exports = { salvar, servir, limparOrfaos, MAX_BYTES };
