// Conexão com o MySQL do Hostinger. Credenciais só por variáveis de ambiente (DB_*), nunca no código.
"use strict";
const mysql = require("mysql2/promise");

let pool = null;

function configurado() {
  return Boolean(process.env.DB_NAME && process.env.DB_USER && process.env.DB_PASSWORD);
}

function getPool() {
  if (pool) return pool;
  if (!configurado()) throw new Error("banco_nao_configurado");
  pool = mysql.createPool({
    // No Hostinger o app fala com o banco pelo mesmo servidor (127.0.0.1; "localhost" pode virar IPv6).
    host: !process.env.DB_HOST || process.env.DB_HOST === "localhost" ? "127.0.0.1" : process.env.DB_HOST,
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectionLimit: 5,
    waitForConnections: true,
    timezone: "Z",
    dateStrings: true,
    decimalNumbers: true,
    supportBigNumbers: true,
    charset: "utf8mb4_unicode_ci",
    multipleStatements: false
  });
  pool.on("connection", (c) => { c.query("SET time_zone = '+00:00'"); });
  return pool;
}

async function query(sql, params = []) {
  const [rows] = await getPool().query(sql, params);
  return rows;
}

// Executa fn(cx) numa transação. cx.q(sql, params) devolve as linhas.
async function tx(fn) {
  const conn = await getPool().getConnection();
  const cx = { q: async (sql, params = []) => (await conn.query(sql, params))[0] };
  try {
    await conn.beginTransaction();
    const out = await fn(cx);
    await conn.commit();
    return out;
  } catch (e) {
    try { await conn.rollback(); } catch {}
    throw e;
  } finally {
    conn.release();
  }
}

module.exports = { query, tx, configurado, getPool };
