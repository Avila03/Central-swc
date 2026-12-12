// Estrutura do banco e importação única dos dados que estavam no Supabase.
"use strict";
const fs = require("fs");
const path = require("path");
const db = require("./db");
const { T } = require("./schema");
const { paraBanco } = require("./dados");

async function aplicarEstrutura() {
  const sql = fs.readFileSync(path.join(__dirname, "..", "db", "central.sql"), "utf8")
    .split("\n").filter(l => !l.trim().startsWith("--")).join("\n");
  for (const cmd of sql.split(/;\s*(?:\n|$)/).map(s => s.trim()).filter(Boolean)) await db.query(cmd);
  // um ajuste que falhe não pode derrubar o painel inteiro: registra e segue
  try { await ajustarColunas(); } catch (e) { console.error("swc_central_ajuste_colunas_falhou", e && (e.code || e.message)); }
  try { await db.query("DELETE FROM central_adiados WHERE ate < CURDATE() OR criado_em < (NOW() - INTERVAL 120 DAY)"); } catch {}
  try { await moverAssinaturasDeContas(); } catch (e) { console.error("swc_central_mover_assinaturas_falhou", e && (e.code || e.message)); }
}

// Assinaturas antigas cadastradas em Contas (tipo "Assinatura", a pagar, pendente, mensal ou anual) viram
// assinaturas de verdade na aba própria. Contas já pagas ficam como histórico. Fica registrado no log como "sistema".
async function moverAssinaturasDeContas() {
  const { inserirLinha, excluirLinha, linha } = require("./dados");
  const velhas = await db.query("SELECT * FROM central_contas WHERE natureza = 'Assinatura' AND tipo = 'pagar' AND status = 'Pendente' AND recorrencia IN ('Mensal','Anual')");
  if (!velhas.length) return;
  await db.tx(async (cx) => {
    const ctx = { cx, user: null };
    for (const r of velhas) {
      const c = linha("central_contas", r);
      await inserirLinha(ctx, "central_assinaturas", {
        nome: c.descricao, valor: c.valor, ciclo: c.recorrencia === "Anual" ? "Anual" : "Mensal", proxima: c.vencimento,
        pago_por: null, categoria: c.categoria || "Ferramentas / assinaturas", status: "Ativa", obs: c.obs || null
      });
      await excluirLinha(ctx, "central_contas", c);
    }
    await require("./dados").marcarRevisao(cx);
  });
  console.log("swc_central_assinaturas_movidas", velhas.length);
}

// Colunas que surgiram depois da primeira versão das tabelas (parcelas, dívidas avulsas).
const COLUNAS_NOVAS = [
  ["central_contas", "grupo_id", "CHAR(36) NULL"],
  ["central_contas", "parcela", "SMALLINT NULL"],
  ["central_contas", "parcelas", "SMALLINT NULL"],
  ["central_rateios", "parcelas", "SMALLINT NOT NULL DEFAULT 1"],
  ["central_cobrancas", "descricao", "VARCHAR(500) NULL"],
  ["central_cobrancas", "vencimento", "DATE NULL"],
  ["central_cobrancas", "parcela", "SMALLINT NULL"],
  ["central_cobrancas", "parcelas", "SMALLINT NULL"],
  ["central_pedido_itens", "custo_unit", "DECIMAL(12,2) NULL"],
  ["central_pedidos", "cupom", "VARCHAR(30) NULL"],
  ["central_sessoes", "aparelho", "VARCHAR(80) NULL"],
  ["central_pedidos", "transportadora", "VARCHAR(60) NULL"],
  ["central_pedidos", "rastreio", "VARCHAR(80) NULL"],
  ["central_pedidos", "prazo_entrega", "DATE NULL"],
  ["central_pedidos", "enviado_em", "DATE NULL"],
  // aviso do site com situação do pagamento e dados de entrega
  ["central_avisos_site", "cliente_email", "VARCHAR(255) NULL"],
  ["central_avisos_site", "cliente_cpf", "VARCHAR(20) NULL"],
  ["central_avisos_site", "endereco", "VARCHAR(500) NULL"],
  ["central_avisos_site", "frete", "DECIMAL(12,2) NULL"],
  ["central_avisos_site", "situacao", "VARCHAR(30) NOT NULL DEFAULT 'Pago'"],
  ["central_avisos_site", "atualizado_em", "DATETIME(3) NULL"],
];
async function ajustarColunas() {
  const existe = async (t, c) => (await db.query(
    "SELECT IS_NULLABLE n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?", [t, c]))[0] || null;
  for (const [t, c, def] of COLUNAS_NOVAS) if (!(await existe(t, c))) await db.query(`ALTER TABLE \`${t}\` ADD COLUMN \`${c}\` ${def}`);
  // dívida avulsa entre sócios não vem de uma compra dividida
  const r = await existe("central_cobrancas", "rateio_id");
  if (r && r.n === "NO") await db.query("ALTER TABLE central_cobrancas MODIFY rateio_id CHAR(36) NULL");
  if (!(await db.query("SELECT 1 FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'central_contas' AND INDEX_NAME = 'central_contas_grupo_idx' LIMIT 1")).length) {
    await db.query("CREATE INDEX central_contas_grupo_idx ON central_contas (grupo_id)");
  }
}

// Ordem respeita as chaves estrangeiras.
const ORDEM = ["central_membros", "central_convites", "central_socios", "central_itens", "central_pedidos", "central_mov_estoque",
  "central_pedido_itens", "central_caixa", "central_contas", "central_avisos_site", "central_orcamentos", "central_metas",
  "central_rateios", "central_cobrancas", "central_log"];

async function inserirCru(cx, t, cols, rows) {
  for (const r of rows) {
    const cs = Object.keys(cols).filter(c => r[c] !== undefined);
    await cx.q(`INSERT INTO \`${t}\` (${cs.map(c => "`" + c + "`").join(", ")}) VALUES (${cs.map(() => "?").join(", ")})`,
      cs.map(c => paraBanco(cols[c], r[c])));
  }
}

function supabaseConfigurado() {
  return Boolean(process.env.MIGRACAO_SUPABASE_URL && process.env.MIGRACAO_SUPABASE_KEY);
}

// Lê os dados do Supabase com o login do próprio dono (mesmas regras de acesso de antes).
// Nada fica guardado: a senha só serve para abrir a sessão no Supabase durante a importação.
async function baixarDoSupabase(email, senha) {
  if (!supabaseConfigurado()) return null;
  const base = process.env.MIGRACAO_SUPABASE_URL.replace(/\/$/, ""), chave = process.env.MIGRACAO_SUPABASE_KEY;
  const r = await fetch(base + "/auth/v1/token?grant_type=password", {
    method: "POST", headers: { apikey: chave, "Content-Type": "application/json" },
    body: JSON.stringify({ email, password: senha })
  });
  if (!r.ok) return null;
  const sessao = await r.json();
  const token = sessao.access_token, uid = sessao.user && sessao.user.id;
  if (!token || !uid) return null;
  const h = { apikey: chave, Authorization: "Bearer " + token, Accept: "application/json" };
  const tabelas = {};
  for (const t of ORDEM) {
    const linhas = [];
    for (let de = 0; ; de += 1000) {
      const rr = await fetch(`${base}/rest/v1/${t}?select=*&order=${T[t].pk[0]}.asc&offset=${de}&limit=1000`, { headers: h });
      if (!rr.ok) { const e = new Error("exportacao_falhou"); e.status = rr.status; e.tabela = t; throw e; }
      const lote = await rr.json();
      linhas.push(...lote);
      if (lote.length < 1000) break;
    }
    tabelas[t] = linhas;
  }
  // quem é membro precisa sair como dono para ler o log; sem isso a importação não é completa
  const eu = (tabelas.central_membros || []).find(m => m.user_id === uid);
  if (!eu || eu.papel !== "dono") { const e = new Error("Só o dono pode importar os dados do painel antigo"); e.publico = true; e.status = 403; throw e; }
  const hash = await require("bcryptjs").hash(senha, 10);
  const agora = new Date().toISOString();
  const usuarios = [{ id: uid, email, senha_hash: hash, email_confirmado_em: agora }];
  // outras pessoas da equipe ganham conta sem senha utilizável: entram por "Esqueci a senha"
  const outros = new Map();
  for (const m of tabelas.central_membros) if (m.user_id !== uid) outros.set(m.user_id, m.email);
  for (const s of tabelas.central_socios) if (s.user_id && s.user_id !== uid && !outros.has(s.user_id)) outros.set(s.user_id, null);
  for (const [id, em] of outros) {
    usuarios.push({ id, email: em || `sem-email+${id.slice(0, 8)}@swampchill.invalid`, senha_hash: await require("bcryptjs").hash(require("crypto").randomBytes(24).toString("hex"), 10), email_confirmado_em: null });
  }
  return { usuarios, tabelas };
}

// Substitui os dados do painel pelos do Supabase (contas de acesso são atualizadas, não apagadas).
async function importar(dados) {
  const U = { id: "uuid", email: "text", senha_hash: "text", email_confirmado_em: "ts", criado_em: "ts" };
  await db.tx(async (cx) => {
    for (const u of dados.usuarios || []) {
      const existe = (await cx.q("SELECT id FROM central_usuarios WHERE id = ?", [u.id]))[0];
      if (existe && !u.email_confirmado_em) continue; // conta de outra pessoa que já existe aqui: não mexe
      await cx.q(`INSERT INTO central_usuarios (id, email, senha_hash, email_confirmado_em) VALUES (?, ?, ?, ?)
        ON DUPLICATE KEY UPDATE email = VALUES(email), senha_hash = VALUES(senha_hash), email_confirmado_em = VALUES(email_confirmado_em)`,
        ["id", "email", "senha_hash", "email_confirmado_em"].map(c => paraBanco(U[c], c === "email" ? String(u[c] || "").toLowerCase() : u[c])));
    }
    for (const t of [...ORDEM].reverse()) await cx.q(`DELETE FROM \`${t}\``);
    for (const t of ORDEM) {
      const cols = t === "central_pedidos" || t === "central_log" ? T[t].cols : T[t].cols; // numero e id do log vêm junto
      const rows = (dados.tabelas && dados.tabelas[t]) || [];
      if (t === "central_log") for (const r of rows) for (const k of ["antes", "depois"]) if (r[k] && typeof r[k] !== "string") r[k] = JSON.stringify(r[k]);
      await inserirCru(cx, t, cols, rows);
    }
    await cx.q("INSERT INTO central_config (chave, valor) VALUES ('migracao_supabase', ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor), atualizado_em = CURRENT_TIMESTAMP(3)",
      [new Date().toISOString()]);
    await cx.q("UPDATE central_revisao SET rev = rev + 1 WHERE id = 1");
  });
  const resumo = {};
  for (const t of ORDEM) resumo[t] = ((dados.tabelas && dados.tabelas[t]) || []).length;
  resumo.usuarios = (dados.usuarios || []).length;
  return resumo;
}

async function migracaoFeita() {
  return (await db.query("SELECT 1 FROM central_config WHERE chave = 'migracao_supabase' LIMIT 1")).length > 0;
}

async function iniciar() {
  await aplicarEstrutura();
  return { migracao: (await migracaoFeita()) ? "ja_feita" : supabaseConfigurado() ? "aguardando_login_do_dono" : "sem_configuracao" };
}

// Primeira entrada do dono no painel novo: importa tudo usando o login dele no Supabase.
let emAndamento = null;
async function migrarComLogin(email, senha) {
  if (emAndamento) await emAndamento.catch(() => {});
  if (await migracaoFeita()) return null;
  emAndamento = (async () => {
    const dados = await baixarDoSupabase(email, senha);
    return dados ? importar(dados) : null;
  })();
  try { return await emAndamento; } finally { emAndamento = null; }
}

async function reimportar(email, senha) {
  const dados = await baixarDoSupabase(email, senha);
  if (!dados) { const e = new Error("Não foi possível entrar no Supabase com essa senha"); e.publico = true; e.status = 400; throw e; }
  return importar(dados);
}

module.exports = { iniciar, reimportar, migrarComLogin, migracaoFeita, supabaseConfigurado, aplicarEstrutura };
