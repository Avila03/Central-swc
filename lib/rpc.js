// Funções que no Supabase eram RPC (plpgsql). Cada uma roda numa transação aberta pelo servidor.
"use strict";
const { inserirLinha, atualizarLinha, excluirLinha, buscarLinha, linha, falha, hojeSP, round2, paraBanco } = require("./dados");

const isoUTC = (v) => !v ? null : v instanceof Date ? v.toISOString() : /^\d{4}-\d{2}-\d{2} /.test(v) ? v.replace(" ", "T") + "Z" : v;
function exigirMembro(ctx) { if (!ctx.user || !ctx.user.papel) throw falha("Sem acesso", 403); }

function somarMeses(dataISO, n) {
  const [a, m, d] = dataISO.split("-").map(Number);
  const alvo = new Date(Date.UTC(a, m - 1 + n, 1));
  const ultimo = new Date(Date.UTC(alvo.getUTCFullYear(), alvo.getUTCMonth() + 1, 0)).getUTCDate();
  alvo.setUTCDate(Math.min(d, ultimo));
  return alvo.toISOString().slice(0, 10);
}

// divide um valor em n partes de centavos; a sobra vai para a última
function partesIguais(valor, n) {
  const c = Math.round(Number(valor) * 100), base = Math.floor(c / n);
  return Array.from({ length: n }, (_, i) => (base + (i === n - 1 ? c - base * n : 0)) / 100);
}
const parcelasValidas = (n) => { const x = parseInt(n, 10) || 1; if (x < 1 || x > 48) throw falha("Parcelas: de 1 a 48"); return x; };

async function socioDoUsuario(ctx) {
  const r = (await ctx.cx.q("SELECT * FROM central_socios WHERE user_id = ? LIMIT 1", [ctx.user.id]))[0];
  return r ? linha("central_socios", r) : null;
}

// cria as cobranças de um devedor, à vista ou em parcelas mensais
async function criarCobrancas(ctx, base, valor, parcelas, primeira) {
  const vals = partesIguais(valor, parcelas);
  for (let i = 0; i < parcelas; i++) {
    if (!(vals[i] > 0)) continue;
    await inserirLinha(ctx, "central_cobrancas", {
      ...base, valor: vals[i],
      vencimento: primeira ? somarMeses(primeira, i) : null,
      parcela: parcelas > 1 ? i + 1 : null, parcelas: parcelas > 1 ? parcelas : null
    });
  }
}

// divisão pela participação, em centavos; a sobra fica com quem pagou
function porParticipacao(socios, total, pagadorId) {
  const c = Math.round(total * 100), soma = socios.reduce((a, s) => a + Number(s.participacao), 0) || 1;
  const partes = socios.map(s => [s.id, Math.floor(c * Number(s.participacao) / soma)]);
  const resto = c - partes.reduce((a, [, v]) => a + v, 0);
  return partes.map(([id, v]) => ({ socio: id, valor: (v + (id === pagadorId ? resto : 0)) / 100 }));
}

async function cupomDoPedidoSite(ctx, id) {
  try { return (await ctx.cx.q("SELECT coupon_code FROM swc_order_coupons WHERE order_id = ? LIMIT 1", [id]))[0]?.coupon_code || null; }
  catch (e) { if (e && e.code === "ER_NO_SUCH_TABLE") return null; throw e; }
}

const RPC = {
  async central_meses(ctx) {
    exigirMembro(ctx);
    const r = await ctx.cx.q(`SELECT m FROM (SELECT DISTINCT DATE_FORMAT(data, '%Y-%m') m FROM central_caixa
      UNION SELECT DISTINCT DATE_FORMAT(data, '%Y-%m') FROM central_pedidos) x ORDER BY m DESC`);
    return r.map(x => x.m);
  },

  async central_saldo(ctx, a = {}) {
    exigirMembro(ctx);
    const ate = a.p_ate ? paraBanco("date", a.p_ate) : null;
    const r = await ctx.cx.q(`SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) s
      FROM central_caixa WHERE ? IS NULL OR data <= ?`, [ate, ate]);
    return Number(r[0].s) || 0;
  },

  async central_serie(ctx, a = {}) {
    exigirMembro(ctx);
    if (!/^\d{4}-\d{2}$/.test(String(a.p_ate || ""))) throw falha("Mês inválido");
    const n = Math.min(Math.max(parseInt(a.p_n, 10) || 6, 1), 36);
    const meses = [];
    for (let i = n - 1; i >= 0; i--) meses.push(somarMeses(a.p_ate + "-01", -i).slice(0, 7));
    const cx = await ctx.cx.q(`SELECT DATE_FORMAT(data, '%Y-%m') mes,
        SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE 0 END) e, SUM(CASE WHEN tipo = 'saida' THEN valor ELSE 0 END) s
      FROM central_caixa WHERE DATE_FORMAT(data, '%Y-%m') BETWEEN ? AND ? GROUP BY 1`, [meses[0], meses[n - 1]]);
    const pd = await ctx.cx.q(`SELECT DATE_FORMAT(p.data, '%Y-%m') mes, SUM(COALESCE(i.tot, 0) + p.frete - p.desconto) v, SUM(COALESCE(i.q, 0)) q
      FROM central_pedidos p
      LEFT JOIN (SELECT pedido_id, SUM(quantidade * preco_unit) tot, SUM(quantidade) q FROM central_pedido_itens GROUP BY pedido_id) i ON i.pedido_id = p.id
      WHERE p.status <> 'Cancelado' AND DATE_FORMAT(p.data, '%Y-%m') BETWEEN ? AND ? GROUP BY 1`, [meses[0], meses[n - 1]]);
    const C = new Map(cx.map(r => [r.mes, r])), P = new Map(pd.map(r => [r.mes, r]));
    return meses.map(m => ({
      mes: m, entradas: Number(C.get(m)?.e || 0), saidas: Number(C.get(m)?.s || 0),
      vendas: round2(P.get(m)?.v || 0), pecas: Number(P.get(m)?.q || 0)
    }));
  },

  async central_quitar_conta(ctx, a = {}) {
    exigirMembro(ctx);
    const c = await buscarLinha(ctx.cx, "central_contas", { id: a.p_id }, true);
    if (!c) throw falha("Conta não encontrada");
    if (c.status === "Pago") throw falha("Essa conta já foi quitada");
    const data = paraBanco("date", a.p_data || hojeSP());
    const cx = await inserirLinha(ctx, "central_caixa", {
      data, tipo: c.tipo === "pagar" ? "saida" : "entrada", valor: c.valor, categoria: c.categoria || "Outro",
      descricao: c.descricao + " · " + c.natureza, forma_pagamento: a.p_forma || null, pessoa: c.pessoa,
      comprovante_url: a.p_comprovante || c.comprovante_url
    });
    await atualizarLinha(ctx, "central_contas", c, {
      status: "Pago", pago_em: data, caixa_id: cx.id, comprovante_url: a.p_comprovante || c.comprovante_url
    });
    if (c.recorrencia !== "Única") {
      const passo = { Mensal: 1, Trimestral: 3 }[c.recorrencia] || 12;
      await inserirLinha(ctx, "central_contas", {
        tipo: c.tipo, descricao: c.descricao, natureza: c.natureza, categoria: c.categoria, pessoa: c.pessoa,
        valor: c.valor, vencimento: somarMeses(c.vencimento, passo), recorrencia: c.recorrencia, obs: c.obs
      });
    }
    return cx.id;
  },

  async central_aviso_para_pedido(ctx, a = {}) {
    exigirMembro(ctx);
    const av = await buscarLinha(ctx.cx, "central_avisos_site", { id: a.p_aviso }, true);
    if (!av) throw falha("Aviso não encontrado");
    if (av.situacao && av.situacao !== "Pago") throw falha("Só dá para registrar pedido com pagamento confirmado");
    let o = null, itens = [];
    try {
      o = (await ctx.cx.q("SELECT shipping_cents, discount_cents, shipping_service_name FROM swc_orders WHERE id = ? LIMIT 1", [av.site_order_id]))[0] || null;
      itens = await ctx.cx.q("SELECT product_name, color_name, size_label, quantity, unit_price_cents FROM swc_order_items WHERE order_id = ?", [av.site_order_id]);
    } catch (e) { if (e && e.code !== "ER_NO_SUCH_TABLE") throw e; }
    const pagoEm = av.pago_em ? new Date(av.pago_em) : new Date();
    const ped = await inserirLinha(ctx, "central_pedidos", {
      data: pagoEm.toLocaleDateString("en-CA", { timeZone: "America/Sao_Paulo" }), canal: "Site",
      cliente_nome: av.cliente_nome, cliente_contato: av.cliente_contato, status: "Pago",
      frete: Number(o?.shipping_cents || 0) / 100, desconto: Number(o?.discount_cents || 0) / 100,
      obs: ["Pedido do site " + (av.site_ref || "") + (o?.shipping_service_name ? " · envio " + o.shipping_service_name : ""),
        av.cliente_email && "E-mail: " + av.cliente_email, av.cliente_cpf && "CPF: " + av.cliente_cpf, av.endereco && "Entrega: " + av.endereco].filter(Boolean).join("\n"),
      origem: "site", site_order_id: av.site_order_id, site_ref: av.site_ref, cupom: await cupomDoPedidoSite(ctx, av.site_order_id)
    });
    for (const it of itens) {
      await inserirLinha(ctx, "central_pedido_itens", {
        pedido_id: ped.id, item_id: null,
        descricao: [it.product_name, it.color_name, it.size_label].filter(Boolean).join(" · "),
        quantidade: it.quantity, preco_unit: Number(it.unit_price_cents) / 100
      });
    }
    // o dinheiro do site já caiu no Mercado Pago: o recebimento entra no caixa junto com o pedido
    let pago = null;
    try { pago = (await ctx.cx.q("SELECT amount_cents FROM swc_payments WHERE order_id = ? AND status = 'approved' ORDER BY approved_at DESC LIMIT 1", [av.site_order_id]))[0]; }
    catch (e) { if (e && e.code !== "ER_NO_SUCH_TABLE") throw e; }
    const totalItens = itens.reduce((t, it) => t + Number(it.quantity) * Number(it.unit_price_cents), 0) / 100;
    const valor = round2(pago ? Number(pago.amount_cents) / 100 : (av.total != null ? Number(av.total) : totalItens + Number(ped.frete || 0) - Number(ped.desconto || 0)));
    if (valor > 0) {
      await inserirLinha(ctx, "central_caixa", {
        data: ped.data, tipo: "entrada", valor, categoria: "Venda", forma_pagamento: "Mercado Pago", pedido_id: ped.id,
        descricao: `Pedido #${ped.numero}${av.cliente_nome ? " · " + av.cliente_nome : ""} (site)`
      });
    }
    await excluirLinha(ctx, "central_avisos_site", av);
    return ped.id;
  },

  // Usos de cupons: pedidos do site (produção) com cupom, com a situação do pedido e se o e-mail tem conta na loja.
  async central_cupons_usos(ctx) {
    exigirMembro(ctx);
    try {
      const rows = await ctx.cx.q(`SELECT oc.coupon_id, oc.coupon_code, oc.discount_cents, oc.shipping_discount_cents, oc.created_at,
          o.order_reference, o.status, o.customer_name, o.customer_email, o.customer_document, o.subtotal_cents, o.shipping_cents, o.total_cents, o.paid_at,
          (SELECT COUNT(*) FROM swc_customers c WHERE c.email = o.customer_email) AS tem_conta
        FROM swc_order_coupons oc JOIN swc_orders o ON o.id = oc.order_id
        WHERE o.environment = 'production' AND o.status <> 'draft' ORDER BY oc.created_at DESC LIMIT 5000`);
      return rows.map(x => ({
        cupom_id: x.coupon_id, codigo: x.coupon_code, pedido: x.order_reference, situacao: x.status,
        pago: ["paid", "production_pending", "in_production", "shipped", "delivered"].includes(x.status),
        cliente: x.customer_name, email: x.customer_email, cpf: x.customer_document, tem_conta: Number(x.tem_conta) > 0,
        pecas: Number(x.subtotal_cents) / 100, desconto: Number(x.discount_cents) / 100, desconto_frete: Number(x.shipping_discount_cents) / 100,
        total: Number(x.total_cents) / 100, em: isoUTC(x.paid_at || x.created_at)
      }));
    } catch (e) { if (e && e.code === "ER_NO_SUCH_TABLE") return []; throw e; }
  },

  async central_criar_rateio(ctx, a = {}) {
    exigirMembro(ctx);
    const p = a.p || {};
    const pagador = await buscarLinha(ctx.cx, "central_socios", { id: p.pago_por });
    if (!pagador) throw falha("Sócio pagador não encontrado");
    let saida, total, data, desc, cat, col, comp;
    if (p.caixa_saida_id) {
      const l = await buscarLinha(ctx.cx, "central_caixa", { id: p.caixa_saida_id }, true);
      if (!l || l.tipo !== "saida") throw falha("Lançamento de saída não encontrado");
      const ja = await ctx.cx.q("SELECT 1 FROM central_rateios WHERE caixa_saida_id = ? LIMIT 1", [l.id]);
      if (ja.length) throw falha("Esse lançamento já foi dividido entre os sócios");
      total = Number(l.valor); data = l.data; desc = l.descricao || l.categoria; cat = l.categoria; col = l.colecao;
      comp = p.comprovante_url || l.comprovante_url;
      await atualizarLinha(ctx, "central_caixa", l, { pessoa: pagador.nome, forma_pagamento: l.forma_pagamento || "Bolso do sócio" });
      saida = l.id;
    } else {
      total = Number(p.valor_total); data = p.data ? paraBanco("date", p.data) : hojeSP();
      desc = p.descricao; cat = p.categoria || "Outro"; col = p.colecao || null; comp = p.comprovante_url || null;
      if (!(total > 0)) throw falha("Valor inválido");
      saida = (await inserirLinha(ctx, "central_caixa", {
        data, tipo: "saida", valor: total, categoria: cat, descricao: desc, forma_pagamento: "Bolso do sócio",
        colecao: col, pessoa: pagador.nome, comprovante_url: comp
      })).id;
    }
    const partes = Array.isArray(p.partes) ? p.partes : [];
    const soma = partes.reduce((s, x) => s + Number(x.valor || 0), 0);
    if (Math.abs(soma - total) > 0.009) throw falha(`A divisão (${round2(soma)}) não fecha com o total (${round2(total)})`);
    const aporte = await inserirLinha(ctx, "central_caixa", {
      data, tipo: "entrada", valor: total, categoria: "Aporte de sócio", descricao: "Pago do bolso: " + desc,
      forma_pagamento: "Bolso do sócio", colecao: col, pessoa: pagador.nome, comprovante_url: comp
    });
    const parcelas = parcelasValidas(p.parcelas);
    const primeira = parcelas > 1 ? paraBanco("date", p.primeira || data) : null;
    const rateio = await inserirLinha(ctx, "central_rateios", {
      data, descricao: desc, categoria: cat, colecao: col, valor_total: total, pago_por: pagador.id,
      modo: p.modo, comprovante_url: comp, caixa_saida_id: saida, caixa_aporte_id: aporte.id, parcelas
    });
    for (const x of partes) {
      const v = Number(x.valor || 0);
      if (x.socio && String(x.socio).toLowerCase() !== pagador.id && v > 0) {
        await criarCobrancas(ctx, { rateio_id: rateio.id, devedor: x.socio, credor: pagador.id }, v, parcelas, primeira);
      }
    }
    return rateio.id;
  },

  // só quem recebe pode parcelar uma cobrança em aberto
  async central_parcelar_cobranca(ctx, a = {}) {
    exigirMembro(ctx);
    const c = await buscarLinha(ctx.cx, "central_cobrancas", { id: a.p_id }, true);
    if (!c) throw falha("Cobrança não encontrada");
    if (c.status !== "Pendente") throw falha("Só dá para parcelar uma cobrança que ainda não foi paga");
    if (c.parcelas) throw falha("Essa cobrança já é uma parcela");
    const eu = await socioDoUsuario(ctx);
    if (!eu || eu.id !== c.credor) throw falha("Só quem vai receber pode parcelar", 403);
    const n = parcelasValidas(a.p_parcelas);
    if (n < 2) throw falha("Escolha 2 parcelas ou mais");
    const primeira = paraBanco("date", a.p_primeira || hojeSP());
    await criarCobrancas(ctx, { rateio_id: c.rateio_id, devedor: c.devedor, credor: c.credor, descricao: c.descricao }, c.valor, n, primeira);
    await excluirLinha(ctx, "central_cobrancas", c);
    return n;
  },

  // dívida entre sócios que não vem de uma compra (ex.: empréstimo); quem registra é quem recebe
  async central_nova_divida(ctx, a = {}) {
    exigirMembro(ctx);
    const p = a.p || {};
    const eu = await socioDoUsuario(ctx);
    if (!eu) throw falha("Sua conta não está ligada a um sócio. O dono liga em Entre sócios → Sociedade.", 403);
    const devedor = await buscarLinha(ctx.cx, "central_socios", { id: p.devedor });
    if (!devedor || devedor.id === eu.id) throw falha("Escolha quem deve");
    const valor = round2(p.valor);
    if (!(valor > 0)) throw falha("Valor inválido");
    const desc = String(p.descricao || "").trim();
    if (!desc) throw falha("Descreva a dívida");
    const n = parcelasValidas(p.parcelas);
    await criarCobrancas(ctx, { rateio_id: null, devedor: devedor.id, credor: eu.id, descricao: desc.slice(0, 500) }, valor, n,
      paraBanco("date", p.primeira || hojeSP()));
    return n;
  },

  // assinatura: "Cobrou" lança o valor (caixa ou bolso do sócio) e passa para a próxima data; "Pular" só passa
  async central_cobrar_assinatura(ctx, a = {}) {
    exigirMembro(ctx);
    const s = await buscarLinha(ctx.cx, "central_assinaturas", { id: a.p_id }, true);
    if (!s) throw falha("Assinatura não encontrada");
    if (s.status !== "Ativa") throw falha("Essa assinatura não está ativa");
    let ref = null;
    if (!a.p_pular) {
      const valor = round2(a.p_valor ?? s.valor);
      if (!(valor > 0)) throw falha("Valor inválido");
      const data = paraBanco("date", a.p_data || s.proxima);
      const comp = a.p_comprovante || null;
      if (!s.pago_por) {
        ref = (await inserirLinha(ctx, "central_caixa", {
          data, tipo: "saida", valor, categoria: s.categoria || "Ferramentas / assinaturas", descricao: "Assinatura: " + s.nome,
          forma_pagamento: a.p_forma || s.forma_pagamento || null, comprovante_url: comp
        })).id;
      } else {
        const socios = (await ctx.cx.q("SELECT * FROM central_socios ORDER BY participacao DESC")).map(x => linha("central_socios", x));
        ref = await RPC.central_criar_rateio(ctx, { p: {
          pago_por: s.pago_por, modo: "participacao", descricao: "Assinatura: " + s.nome, valor_total: valor, data,
          categoria: s.categoria || "Ferramentas / assinaturas", comprovante_url: comp, partes: porParticipacao(socios, valor, s.pago_por)
        } });
      }
    }
    await atualizarLinha(ctx, "central_assinaturas", s, { proxima: somarMeses(s.proxima, s.ciclo === "Anual" ? 12 : 1) });
    return ref;
  },

  // fecha o mês: guarda entradas, saídas e saldo final; pode fechar de novo (atualiza)
  async central_fechar_mes(ctx, a = {}) {
    exigirMembro(ctx);
    const mes = String(a.p_mes || "");
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes)) throw falha("Mês inválido");
    const ini = mes + "-01", fim = somarMeses(ini, 1);
    const r = (await ctx.cx.q(`SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE 0 END), 0) e,
      COALESCE(SUM(CASE WHEN tipo = 'saida' THEN valor ELSE 0 END), 0) s FROM central_caixa WHERE data >= ? AND data < ?`, [ini, fim]))[0];
    const saldo = (await ctx.cx.q(`SELECT COALESCE(SUM(CASE WHEN tipo = 'entrada' THEN valor ELSE -valor END), 0) s FROM central_caixa WHERE data < ?`, [fim]))[0];
    const reg = { mes, fechado_por: ctx.user.id, fechado_por_nome: ctx.user.nome || ctx.user.email || null, fechado_em: new Date().toISOString(),
      entradas: round2(r.e), saidas: round2(r.s), saldo_final: round2(saldo.s), pendencias: Math.max(0, parseInt(a.p_pendencias, 10) || 0),
      obs: a.p_obs ? String(a.p_obs).slice(0, 2000) : null };
    const antigo = await buscarLinha(ctx.cx, "central_fechamentos", { mes }, true);
    if (antigo) await atualizarLinha(ctx, "central_fechamentos", antigo, reg);
    else await inserirLinha(ctx, "central_fechamentos", reg);
    return reg;
  },

  // busca geral: um termo procurado em pedidos, estoque, contas, caixa, assinaturas e acertos
  async central_buscar(ctx, a = {}) {
    exigirMembro(ctx);
    const termo = String(a.p_q || "").trim().slice(0, 80);
    if (termo.length < 2) return [];
    const like = "%" + termo.replace(/[\\%_]/g, (c) => "\\" + c) + "%";
    const n = Number(termo.replace(/\./g, "").replace(",", "."));
    const valor = /^\d+([.,]\d{1,2})?$/.test(termo.replace(/\./g, "")) && n > 0 ? n : null;
    const numero = /^#?\d{1,7}$/.test(termo) ? parseInt(termo.replace("#", ""), 10) : null;
    const L = 8, out = [];
    const add = (tipo, rows, f) => rows.forEach(r => out.push({ tipo, id: r.id, ...f(r) }));
    const q = (sql, p) => ctx.cx.q(sql, p);
    add("pedido", await q(`SELECT id, numero, data, cliente_nome, canal, status FROM central_pedidos
      WHERE cliente_nome LIKE ? OR cliente_contato LIKE ? OR site_ref LIKE ? OR obs LIKE ? OR numero = ? ORDER BY data DESC LIMIT ${L}`, [like, like, like, like, numero ?? -1]),
      r => ({ titulo: `Pedido #${r.numero}${r.cliente_nome ? " · " + r.cliente_nome : ""}`, sub: `${r.canal} · ${r.status}`, data: r.data }));
    add("item", await q(`SELECT id, nome, cor, tamanho, colecao, sku, quantidade FROM central_itens
      WHERE nome LIKE ? OR sku LIKE ? OR cor LIKE ? OR colecao LIKE ? ORDER BY nome, cor, tamanho LIMIT ${L}`, [like, like, like, like]),
      r => ({ titulo: [r.nome, r.cor, r.tamanho].filter(Boolean).join(" · "), sub: `${r.colecao || "Estoque"} · ${Number(r.quantidade)} em estoque${r.sku ? " · " + r.sku : ""}` }));
    add("conta", await q(`SELECT id, descricao, pessoa, valor, vencimento, tipo, status FROM central_contas
      WHERE descricao LIKE ? OR pessoa LIKE ? OR valor = ? ORDER BY vencimento DESC LIMIT ${L}`, [like, like, valor ?? -1]),
      r => ({ titulo: r.descricao, sub: `${r.tipo === "pagar" ? "Conta a pagar" : "A receber"} · ${r.status}`, valor: Number(r.valor), data: r.vencimento }));
    add("caixa", await q(`SELECT id, descricao, categoria, pessoa, valor, data, tipo FROM central_caixa
      WHERE descricao LIKE ? OR pessoa LIKE ? OR valor = ? ORDER BY data DESC LIMIT ${L}`, [like, like, valor ?? -1]),
      r => ({ titulo: r.descricao || r.categoria, sub: `${r.tipo === "entrada" ? "Entrada" : "Saída"} · ${r.categoria}`, valor: (r.tipo === "entrada" ? 1 : -1) * Number(r.valor), data: r.data }));
    add("assinatura", await q(`SELECT id, nome, valor, ciclo, status FROM central_assinaturas WHERE nome LIKE ? OR valor = ? ORDER BY nome LIMIT ${L}`, [like, valor ?? -1]),
      r => ({ titulo: r.nome, sub: `Assinatura ${r.ciclo.toLowerCase()} · ${r.status}`, valor: Number(r.valor) }));
    add("rateio", await q(`SELECT id, descricao, valor_total, data FROM central_rateios WHERE descricao LIKE ? OR valor_total = ? ORDER BY data DESC LIMIT ${L}`, [like, valor ?? -1]),
      r => ({ titulo: r.descricao, sub: "Compra dividida entre sócios", valor: Number(r.valor_total), data: r.data }));
    add("cobranca", await q(`SELECT id, descricao, valor, vencimento, status FROM central_cobrancas WHERE descricao LIKE ? ORDER BY criado_em DESC LIMIT ${L}`, [like]),
      r => ({ titulo: r.descricao, sub: `Dívida entre sócios · ${r.status}`, valor: Number(r.valor), data: r.vencimento }));
    try {
      add("cupom", await q(`SELECT id, codigo, dono, ativo FROM central_cupons WHERE codigo LIKE ? OR dono LIKE ? OR dono_contato LIKE ? ORDER BY codigo LIMIT ${L}`, [like, like, like]),
        r => ({ titulo: r.codigo, sub: `Cupom${r.dono ? " de " + r.dono : ""}${Number(r.ativo) ? "" : " · pausado"}` }));
    } catch (e) { if (!e || e.code !== "ER_NO_SUCH_TABLE") throw e; }
    return out.map(r => ({ ...r, data: r.data instanceof Date ? r.data.toISOString().slice(0, 10) : r.data || null }));
  },

  // paga a comissão do dono de um cupom: uma saída no caixa e o registro dos pedidos quitados
  async central_pagar_comissao(ctx, a = {}) {
    exigirMembro(ctx);
    const p = a.p || {};
    const cupom = (await ctx.cx.q("SELECT id, codigo, dono FROM central_cupons WHERE id = ? LIMIT 1", [p.cupom_id]))[0];
    if (!cupom) throw falha("Cupom não encontrado");
    const valor = round2(p.valor);
    if (!(valor > 0)) throw falha("Valor inválido");
    const pedidos = (Array.isArray(p.pedidos) ? p.pedidos : []).map(x => ({ ref: String(x.ref || "").slice(0, 40), valor: round2(x.valor) })).filter(x => x.ref);
    if (!pedidos.length) throw falha("Escolha pelo menos um pedido");
    if (pedidos.length > 2000) throw falha("Pedidos demais num pagamento só");
    // um pedido não pode ser pago duas vezes
    const ja = new Set();
    for (const c of await ctx.cx.q("SELECT pedidos FROM central_comissoes WHERE cupom_id = ?", [cupom.id])) {
      const lista = typeof c.pedidos === "string" ? JSON.parse(c.pedidos) : c.pedidos;
      (lista || []).forEach(x => ja.add(x.ref));
    }
    const repetido = pedidos.find(x => ja.has(x.ref) && x.valor > 0);
    if (repetido) throw falha(`A comissão do pedido ${repetido.ref} já foi paga`);
    const data = paraBanco("date", p.data || hojeSP());
    const cx = await inserirLinha(ctx, "central_caixa", {
      data, tipo: "saida", valor, categoria: "Comissão / divulgação", pessoa: cupom.dono || null,
      descricao: `Comissão do cupom ${cupom.codigo} · ${pedidos.length} pedido(s)`, forma_pagamento: p.forma || null, comprovante_url: p.comprovante_url || null
    });
    const r = await inserirLinha(ctx, "central_comissoes", {
      cupom_id: cupom.id, data, valor, pedidos, caixa_id: cx.id, comprovante_url: p.comprovante_url || null, obs: p.obs ? String(p.obs).slice(0, 2000) : null
    });
    return r.id;
  },

  async central_excluir_comissao(ctx, a = {}) {
    exigirMembro(ctx);
    const c = await buscarLinha(ctx.cx, "central_comissoes", { id: a.p_id }, true);
    if (!c) throw falha("Pagamento não encontrado");
    const cx = c.caixa_id ? await buscarLinha(ctx.cx, "central_caixa", { id: c.caixa_id }, true) : null;
    await excluirLinha(ctx, "central_comissoes", c);
    if (cx) await excluirLinha(ctx, "central_caixa", cx);
    return true;
  },

  // cupom usado em cada pedido do site (para avisos e pedidos da Central)
  async central_cupons_dos_pedidos(ctx) {
    exigirMembro(ctx);
    try {
      return (await ctx.cx.q(`SELECT oc.order_id, oc.coupon_code, c.dono FROM swc_order_coupons oc LEFT JOIN central_cupons c ON c.id = oc.coupon_id
        ORDER BY oc.created_at DESC LIMIT 5000`)).map(x => ({ site_order_id: x.order_id, cupom: x.coupon_code, dono: x.dono || null }));
    } catch (e) { if (e && e.code === "ER_NO_SUCH_TABLE") return []; throw e; }
  },

  // desfaz o último "Cobrou"/"Pular" de uma assinatura: apaga o que foi lançado e volta a data
  async central_desfazer_assinatura(ctx, a = {}) {
    exigirMembro(ctx);
    const s = await buscarLinha(ctx.cx, "central_assinaturas", { id: a.p_id }, true);
    if (!s) throw falha("Assinatura não encontrada");
    const antiga = paraBanco("date", a.p_proxima);
    if (!antiga || antiga >= s.proxima) throw falha("Nada para desfazer");
    if (a.p_ref) {
      const cx = await buscarLinha(ctx.cx, "central_caixa", { id: a.p_ref }, true);
      if (cx) await excluirLinha(ctx, "central_caixa", cx);
      else if (await buscarLinha(ctx.cx, "central_rateios", { id: a.p_ref })) await RPC.central_excluir_rateio(ctx, { p_id: a.p_ref });
    }
    await atualizarLinha(ctx, "central_assinaturas", s, { proxima: antiga });
    return true;
  },

  // troca ou devolução: a peça volta (ao estoque, se der), a nova sai, e frete/reembolso viram saídas no caixa
  async central_registrar_troca(ctx, a = {}) {
    exigirMembro(ctx);
    const p = a.p || {};
    const ped = await buscarLinha(ctx.cx, "central_pedidos", { id: p.pedido_id });
    if (!ped) throw falha("Pedido não encontrado");
    const tipo = p.tipo === "Devolução" ? "Devolução" : "Troca";
    const data = paraBanco("date", p.data || hojeSP());
    const vq = Math.max(1, parseInt(p.volta_qtd, 10) || 1), sq = tipo === "Troca" ? Math.max(0, parseInt(p.sai_qtd, 10) || 0) : 0;
    const frete = round2(p.frete_custo || 0), reembolso = round2(p.reembolso || 0);
    if (frete < 0 || reembolso < 0) throw falha("Valores não podem ser negativos");
    const rotulo = `${tipo} do pedido #${ped.numero}`;
    let movVolta = null, movSai = null, cxFrete = null, cxReemb = null;
    if (p.volta_item_id && p.volta_estoque !== false) {
      if (!(await buscarLinha(ctx.cx, "central_itens", { id: p.volta_item_id }))) throw falha("Peça que volta não encontrada no estoque");
      movVolta = (await inserirLinha(ctx, "central_mov_estoque", { item_id: p.volta_item_id, tipo: "entrada", quantidade: vq, motivo: rotulo + " (voltou)" })).id;
    }
    if (tipo === "Troca" && p.sai_item_id && sq > 0) {
      if (!(await buscarLinha(ctx.cx, "central_itens", { id: p.sai_item_id }))) throw falha("Peça nova não encontrada no estoque");
      movSai = (await inserirLinha(ctx, "central_mov_estoque", { item_id: p.sai_item_id, tipo: "saida", quantidade: sq, motivo: rotulo + " (enviada)" })).id;
    }
    if (frete > 0) cxFrete = (await inserirLinha(ctx, "central_caixa", { data, tipo: "saida", valor: frete, categoria: "Troca / devolução", descricao: "Frete · " + rotulo, pedido_id: ped.id })).id;
    if (reembolso > 0) cxReemb = (await inserirLinha(ctx, "central_caixa", { data, tipo: "saida", valor: reembolso, categoria: "Troca / devolução", descricao: "Reembolso · " + rotulo, pedido_id: ped.id, pessoa: ped.cliente_nome || null })).id;
    const r = await inserirLinha(ctx, "central_trocas", {
      pedido_id: ped.id, data, tipo, motivo: p.motivo ? String(p.motivo).slice(0, 300) : null, volta_descricao: p.volta_descricao ? String(p.volta_descricao).slice(0, 300) : null,
      volta_item_id: p.volta_item_id || null, volta_qtd: vq, volta_estoque: p.volta_estoque !== false ? 1 : 0, sai_item_id: tipo === "Troca" ? (p.sai_item_id || null) : null, sai_qtd: sq,
      frete_custo: frete, reembolso, mov_volta_id: movVolta, mov_sai_id: movSai, caixa_frete_id: cxFrete, caixa_reembolso_id: cxReemb, obs: p.obs ? String(p.obs).slice(0, 2000) : null
    });
    return r.id;
  },

  // desfaz uma troca: apaga o que ela lançou no estoque e no caixa
  async central_excluir_troca(ctx, a = {}) {
    exigirMembro(ctx);
    const t = await buscarLinha(ctx.cx, "central_trocas", { id: a.p_id }, true);
    if (!t) throw falha("Troca não encontrada");
    for (const [tab, id] of [["central_mov_estoque", t.mov_volta_id], ["central_mov_estoque", t.mov_sai_id], ["central_caixa", t.caixa_frete_id], ["central_caixa", t.caixa_reembolso_id]]) {
      if (!id) continue;
      const r = await buscarLinha(ctx.cx, tab, { id }, true);
      if (r) await excluirLinha(ctx, tab, r);
    }
    await excluirLinha(ctx, "central_trocas", t);
    return true;
  },

  async central_excluir_rateio(ctx, a = {}) {
    exigirMembro(ctx);
    const r = await buscarLinha(ctx.cx, "central_rateios", { id: a.p_id }, true);
    if (!r) return null;
    // cobranças saem junto (cascata), registradas no log como antes
    const cobs = (await ctx.cx.q("SELECT * FROM central_cobrancas WHERE rateio_id = ? FOR UPDATE", [r.id])).map(x => linha("central_cobrancas", x));
    for (const c of cobs) await excluirLinha(ctx, "central_cobrancas", c);
    await excluirLinha(ctx, "central_rateios", r);
    for (const id of [r.caixa_saida_id, r.caixa_aporte_id]) {
      if (!id) continue;
      const l = await buscarLinha(ctx.cx, "central_caixa", { id }, true);
      if (l) await excluirLinha(ctx, "central_caixa", l);
    }
    return null;
  }
};

async function chamar(ctx, nome, args) {
  if (!Object.prototype.hasOwnProperty.call(RPC, nome)) throw falha("Função inválida", 404);
  return RPC[nome](ctx, args && typeof args === "object" ? args : {});
}

const SO_LEITURA = new Set(["central_meses", "central_saldo", "central_serie", "central_cupons_usos", "central_cupons_dos_pedidos", "central_buscar"]);

module.exports = { chamar, SO_LEITURA, somarMeses };
