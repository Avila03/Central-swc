// Banco em memória para testes: entende só o SQL simples que lib/dados.js e lib/rpc.js geram.
"use strict";

function memdb(inicial = {}) {
  const T = {};
  for (const [t, rows] of Object.entries(inicial)) T[t] = rows.map(r => ({ ...r }));
  const tab = (t) => (T[t] ??= []);
  const limpa = (s) => s.replace(/`/g, "").replace(/\s+/g, " ").trim();

  function filtro(where, params) {
    if (!where) return () => true;
    const conds = where.split(/ AND /i).map(c => c.trim());
    const fns = conds.map(c => {
      let m;
      if ((m = c.match(/^\(?(\w+) <> \? OR \w+ IS NULL\)?$/))) { const v = params.shift(); return r => r[m[1]] !== v; }
      if ((m = c.match(/^(\w+) (=|>=|<=|>|<) \?$/))) {
        const v = params.shift(), op = m[2], k = m[1];
        return r => op === "=" ? String(r[k]) === String(v) : op === ">=" ? r[k] >= v : op === "<=" ? r[k] <= v : op === ">" ? r[k] > v : r[k] < v;
      }
      if (c === "1 = 0") return () => false;
      if (c === "1 = 1") return () => true;
      if ((m = c.match(/^(\w+) (NOT IN|IN) \(([?,]+)\)$/))) { const vs = m[3].split(",").map(() => String(params.shift())); const neg = m[2] === "NOT IN"; return r => vs.includes(String(r[m[1]])) !== neg; }
      if ((m = c.match(/^(\w+) IS NULL$/))) return r => r[m[1]] == null;
      if ((m = c.match(/^(\w+) IS NOT NULL$/))) return r => r[m[1]] != null;
      throw new Error("memdb: condição não suportada: " + c);
    });
    return r => fns.every(f => f(r));
  }

  async function q(sql, params = []) {
    const s = limpa(sql); params = [...params];
    let m;
    if ((m = s.match(/^INSERT INTO (\w+) \(([^)]+)\) VALUES/i))) {
      const cols = m[2].split(",").map(x => x.trim()), row = {};
      cols.forEach((c, i) => row[c] = params[i]);
      if (m[1] === "central_log") { row.id = tab(m[1]).length + 1; }
      row.criado_em ??= "2026-12-11 12:00:00.000";
      if (m[1] === "central_cobrancas" || m[1] === "central_contas") row.status ??= "Pendente"; // padrão do banco
      if (m[1] === "central_contas") { row.natureza ??= "Compra"; row.recorrencia ??= "Única"; }
      tab(m[1]).push(row);
      return { affectedRows: 1 };
    }
    if ((m = s.match(/^SELECT (.+?) FROM (\w+)(?: WHERE (.+?))?(?: ORDER BY (.+?))?(?: LIMIT (\d+|\?)(?: OFFSET \?)?)?(?: FOR UPDATE)?$/i))) {
      const where = m[3] || "";
      let rows = tab(m[2]).filter(filtro(where, params));
      if (m[4]) {
        const itens = m[4].split(/, /).filter(x => !/IS NULL/i.test(x)).map(x => { const [c, dir] = x.trim().split(" "); return [c, (dir || "ASC").toUpperCase() === "DESC" ? -1 : 1]; });
        rows = [...rows].sort((a, b) => {
          for (const [c, d] of itens) {
            const x = a[c], y = b[c];
            if (x == y) continue;
            if (x == null) return 1; if (y == null) return -1;
            const r = typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y));
            if (r) return r * d;
          }
          return 0;
        });
      }
      if (m[5]) { const lim = m[5] === "?" ? params.shift() : Number(m[5]); const off = /OFFSET/i.test(s) ? params.shift() : 0; rows = rows.slice(off, off + lim); }
      return m[1] === "1" ? rows.map(() => ({ 1: 1 })) : rows.map(r => ({ ...r }));
    }
    if ((m = s.match(/^UPDATE (\w+) SET (.+) WHERE (.+)$/i))) {
      const sets = m[2].split(/, (?=\w+ = \?)/).map(x => x.split(" = ")[0].trim());
      const vals = sets.map(() => params.shift());
      const rows = tab(m[1]).filter(filtro(m[3], params));
      rows.forEach(r => sets.forEach((c, i) => r[c] = vals[i]));
      return { affectedRows: rows.length };
    }
    if ((m = s.match(/^DELETE FROM (\w+) WHERE (.+)$/i))) {
      const f = filtro(m[2], params);
      T[m[1]] = tab(m[1]).filter(r => !f(r));
      return { affectedRows: 1 };
    }
    throw new Error("memdb: SQL não suportado: " + s);
  }
  return { q, T };
}

module.exports = { memdb };
