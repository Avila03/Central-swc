"use strict";
const test = require("node:test");
const assert = require("node:assert");
const crypto = require("crypto");
const path = require("path");
// o banco não é usado nestes testes (sem mysql2 aqui)
require.cache[path.join(__dirname, "..", "lib", "db.js")] = { id: "db", filename: "db", loaded: true, exports: {} };
const { criptografar, jwtVapid } = require("../lib/push");

// lado do navegador (RFC 8291), escrito à parte para conferir a criptografia
function descriptografar(corpo, uaEcdh, authSecret) {
  const salt = corpo.subarray(0, 16), idlen = corpo[20], asPub = corpo.subarray(21, 21 + idlen), cifrado = corpo.subarray(21 + idlen);
  const hmac = (k, d) => crypto.createHmac("sha256", k).update(d).digest();
  const shared = uaEcdh.computeSecret(asPub);
  const ikm = hmac(hmac(authSecret, shared), Buffer.concat([Buffer.from("WebPush: info\0"), uaEcdh.getPublicKey(), asPub, Buffer.from([1])]));
  const prk = hmac(salt, ikm);
  const cek = hmac(prk, Buffer.from("Content-Encoding: aes128gcm\0\x01", "binary")).subarray(0, 16);
  const nonce = hmac(prk, Buffer.from("Content-Encoding: nonce\0\x01", "binary")).subarray(0, 12);
  const d = crypto.createDecipheriv("aes-128-gcm", cek, nonce);
  d.setAuthTag(cifrado.subarray(cifrado.length - 16));
  const claro = Buffer.concat([d.update(cifrado.subarray(0, cifrado.length - 16)), d.final()]);
  assert.strictEqual(claro[claro.length - 1], 2);
  return claro.subarray(0, claro.length - 1).toString();
}

test("mensagem criptografada abre do lado do navegador", () => {
  const ua = crypto.createECDH("prime256v1"); ua.generateKeys();
  const auth = crypto.randomBytes(16);
  const corpo = criptografar('{"titulo":"Pedido pago no site"}', ua.getPublicKey().toString("base64url"), auth.toString("base64url"));
  assert.strictEqual(corpo.readUInt32BE(16), 4096);
  assert.strictEqual(descriptografar(corpo, ua, auth), '{"titulo":"Pedido pago no site"}');
});

test("assinatura VAPID confere com a chave pública", () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "prime256v1" });
  const jwt = jwtVapid("https://web.push.apple.com", privateKey);
  const [h, c, s] = jwt.split(".");
  assert.ok(crypto.verify("sha256", Buffer.from(h + "." + c), { key: publicKey, dsaEncoding: "ieee-p1363" }, Buffer.from(s, "base64url")));
  assert.strictEqual(JSON.parse(Buffer.from(c, "base64url")).aud, "https://web.push.apple.com");
});
