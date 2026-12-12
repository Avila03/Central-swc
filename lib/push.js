// Notificações no celular (Web Push), sem bibliotecas: chaves VAPID guardadas no banco, mensagem criptografada
// no padrão aes128gcm (RFC 8291) e assinada com ES256 (RFC 8292). No iPhone funciona com a Central na Tela de Início.
"use strict";
const crypto = require("crypto");
const https = require("https");
const db = require("./db");

const b64u = (buf) => Buffer.from(buf).toString("base64url");
const deB64u = (s) => Buffer.from(String(s), "base64url");
const hmac = (key, data) => crypto.createHmac("sha256", key).update(data).digest();

// ---------- chaves VAPID (criadas uma vez e guardadas em central_config) ----------
let chaves = null;
async function chavesVapid() {
  if (chaves) return chaves;
  const r = await db.query("SELECT valor FROM central_config WHERE chave = 'vapid' LIMIT 1");
  let jwk = r[0] ? JSON.parse(r[0].valor) : null;
  if (!jwk) {
    const { privateKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
    jwk = privateKey.export({ format: "jwk" });
    await db.query("INSERT IGNORE INTO central_config (chave, valor) VALUES ('vapid', ?)", [JSON.stringify(jwk)]);
    jwk = JSON.parse((await db.query("SELECT valor FROM central_config WHERE chave = 'vapid' LIMIT 1"))[0].valor);
  }
  const privada = crypto.createPrivateKey({ key: jwk, format: "jwk" });
  const publica = Buffer.concat([Buffer.from([4]), deB64u(jwk.x), deB64u(jwk.y)]);
  chaves = { privada, publica, publicaB64: b64u(publica) };
  return chaves;
}

function jwtVapid(aud, privada) {
  const cab = b64u(JSON.stringify({ typ: "JWT", alg: "ES256" }));
  const corpo = b64u(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: "mailto:contato@swampchill.com.br" }));
  const ass = crypto.sign("sha256", Buffer.from(cab + "." + corpo), { key: privada, dsaEncoding: "ieee-p1363" });
  return cab + "." + corpo + "." + b64u(ass);
}

// ---------- criptografia da mensagem (aes128gcm) ----------
function criptografar(texto, p256dh, auth, efemera = null, sal = null) {
  const uaPub = deB64u(p256dh), segredo = deB64u(auth);
  const ecdh = crypto.createECDH("prime256v1");
  if (efemera) ecdh.setPrivateKey(efemera); else ecdh.generateKeys();
  const asPub = ecdh.getPublicKey();
  const compartilhado = ecdh.computeSecret(uaPub);
  const prkChave = hmac(segredo, compartilhado);
  const ikm = hmac(prkChave, Buffer.concat([Buffer.from("WebPush: info\0"), uaPub, asPub, Buffer.from([1])]));
  const salt = sal || crypto.randomBytes(16);
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: aes128gcm\0"), Buffer.from([1])])).subarray(0, 16);
  const nonce = hmac(prk, Buffer.concat([Buffer.from("Content-Encoding: nonce\0"), Buffer.from([1])])).subarray(0, 12);
  const cifra = crypto.createCipheriv("aes-128-gcm", cek, nonce);
  const corpo = Buffer.concat([cifra.update(Buffer.concat([Buffer.from(texto), Buffer.from([2])])), cifra.final(), cifra.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([asPub.length]), asPub, corpo]);
}

function postar(endpoint, corpo, cabecalhos) {
  return new Promise((ok) => {
    let u; try { u = new URL(endpoint); } catch { return ok(0); }
    if (u.protocol !== "https:") return ok(0);
    const req = https.request({ method: "POST", hostname: u.hostname, path: u.pathname + u.search, port: 443, timeout: 10000,
      headers: { ...cabecalhos, "Content-Length": corpo.length } }, (res) => { res.resume(); res.on("end", () => ok(res.statusCode)); });
    req.on("error", () => ok(0)); req.on("timeout", () => { req.destroy(); ok(0); });
    req.end(corpo);
  });
}

async function enviarPara(assinatura, msg) {
  const { privada, publicaB64 } = await chavesVapid();
  const u = new URL(assinatura.endpoint);
  const corpo = criptografar(JSON.stringify(msg), assinatura.p256dh, assinatura.auth);
  const st = await postar(assinatura.endpoint, corpo, {
    TTL: "86400", Urgency: "normal", "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream",
    Authorization: `vapid t=${jwtVapid(u.origin, privada)}, k=${publicaB64}`,
  });
  if (st === 404 || st === 410) await db.query("DELETE FROM central_push WHERE id = ?", [assinatura.id]);
  else if (st < 200 || st >= 300) await db.query("UPDATE central_push SET falhas = falhas + 1 WHERE id = ?", [assinatura.id]);
  else await db.query("UPDATE central_push SET falhas = 0 WHERE id = ?", [assinatura.id]);
  return st;
}

// msg: { titulo, corpo, url }; para: lista de user_id (ou null para toda a equipe)
async function notificar(msg, para = null) {
  try {
    const subs = para && para.length
      ? await db.query(`SELECT * FROM central_push WHERE user_id IN (${para.map(() => "?").join(",")}) AND falhas < 20`, para)
      : para ? [] : await db.query("SELECT * FROM central_push WHERE falhas < 20");
    await Promise.all(subs.map(s => enviarPara(s, { titulo: String(msg.titulo).slice(0, 120), corpo: String(msg.corpo || "").slice(0, 300), url: msg.url || "/" }).catch(() => 0)));
  } catch (e) { console.error("swc_central_push_falhou", e && (e.code || e.message)); }
}

// ---------- inscrição ----------
async function assinar(user, body, ua) {
  const ep = String(body.endpoint || ""), p = String(body.keys?.p256dh || ""), a = String(body.keys?.auth || "");
  if (!/^https:\/\//.test(ep) || ep.length > 1000 || p.length < 80 || p.length > 120 || a.length < 16 || a.length > 40) {
    throw Object.assign(new Error("Inscrição inválida"), { publico: true, status: 400 });
  }
  const id = crypto.createHash("sha256").update(ep).digest("hex");
  await db.query(`INSERT INTO central_push (id, endpoint, p256dh, auth, user_id, aparelho) VALUES (?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE p256dh = VALUES(p256dh), auth = VALUES(auth), user_id = VALUES(user_id), aparelho = VALUES(aparelho), falhas = 0`,
    [id, ep, p, a, user.id, String(ua || "").slice(0, 80)]);
  return { ok: true };
}
async function sairPush(user, body) {
  const id = crypto.createHash("sha256").update(String(body.endpoint || "")).digest("hex");
  await db.query("DELETE FROM central_push WHERE id = ? AND user_id = ?", [id, user.id]);
  return { ok: true };
}

// ---------- avisos automáticos ----------
const hojeSP = () => new Date().toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" });
const horaSP = () => Number(new Date().toLocaleString("en-US", { timeZone: "America/Sao_Paulo", hour: "2-digit", hour12: false }));
const brl = (v) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

async function config(chave) { return (await db.query("SELECT valor FROM central_config WHERE chave = ? LIMIT 1", [chave]))[0]?.valor ?? null; }
async function gravar(chave, valor) { await db.query("INSERT INTO central_config (chave, valor) VALUES (?, ?) ON DUPLICATE KEY UPDATE valor = VALUES(valor)", [chave, String(valor)]); }

// pedido pago no site (o aviso é gravado pela loja direto no banco)
async function checarPedidosDoSite() {
  const marca = await config("push_avisos_ate");
  const novos = await db.query(`SELECT id, site_ref, cliente_nome, total, COALESCE(pago_em, criado_em) quando FROM central_avisos_site
    WHERE (situacao IS NULL OR situacao = 'Pago') AND COALESCE(pago_em, criado_em) > ? ORDER BY quando LIMIT 20`, [marca || "1970-01-01"]);
  if (!marca) { // primeira vez: só marca, não avisa o que já existia
    const ult = (await db.query("SELECT MAX(COALESCE(pago_em, criado_em)) m FROM central_avisos_site"))[0]?.m;
    return gravar("push_avisos_ate", ult ? new Date(ult).toISOString().replace("T", " ").replace("Z", "") : "1970-01-02");
  }
  if (!novos.length) return;
  for (const a of novos) await notificar({ titulo: "Pedido pago no site", corpo: `${a.site_ref || ""} · ${a.cliente_nome || "cliente"}${a.total != null ? " · " + brl(a.total) : ""}`, url: "/pedidos" });
  const ult = novos[novos.length - 1].quando;
  await gravar("push_avisos_ate", new Date(ult).toISOString().replace("T", " ").replace("Z", ""));
}

// resumo do dia às 9h: contas que vencem hoje (ou vencidas) e assinaturas que cobram hoje
async function resumoDoDia() {
  const hoje = hojeSP();
  if (horaSP() < 9 || (await config("push_resumo_dia")) === hoje) return;
  await gravar("push_resumo_dia", hoje);
  const contas = await db.query("SELECT descricao, valor, tipo, vencimento FROM central_contas WHERE status = 'Pendente' AND vencimento <= ?", [hoje]);
  const ass = await db.query("SELECT nome, valor FROM central_assinaturas WHERE status = 'Ativa' AND proxima <= ?", [hoje]);
  const partes = [];
  if (contas.length) partes.push(`${contas.length} conta(s) ${contas.some(c => String(c.vencimento).slice(0, 10) < hoje) ? "vencida(s) ou " : ""}vencendo hoje`);
  if (ass.length) partes.push(ass.map(a => `${a.nome} cobra ${brl(a.valor)}`).slice(0, 3).join(", "));
  if (partes.length) await notificar({ titulo: "Hoje na SWC", corpo: partes.join(" · "), url: "/" });
}

let rodando = false;
async function rotina() {
  if (rodando) return; rodando = true;
  try {
    const tem = (await db.query("SELECT COUNT(*) n FROM central_push"))[0]?.n;
    if (Number(tem) > 0) { await checarPedidosDoSite(); await resumoDoDia(); }
  } catch (e) { console.error("swc_central_push_rotina", e && (e.code || e.message)); }
  finally { rodando = false; }
}

module.exports = { chavesVapid, notificar, assinar, sairPush, rotina, criptografar, jwtVapid };
