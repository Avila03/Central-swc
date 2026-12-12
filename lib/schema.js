// Tabelas que o painel acessa pela API /api/q: colunas (com tipo), chave, permissões e padrões.
// Serve de lista branca: nenhuma tabela ou coluna fora daqui chega ao SQL.
"use strict";

// tipos: uuid, text, num (DECIMAL), int, date, ts (data e hora UTC), json
function cols(spec) {
  const out = {};
  for (const p of spec.trim().split(/\s+/)) { const [n, t] = p.split(":"); out[n] = t; }
  return out;
}

// ler/escrever: 'membro' (qualquer pessoa da equipe), 'dono' ou null (proibido pela API)
const T = {
  central_membros: {
    cols: cols("user_id:uuid nome:text email:text papel:text criado_em:ts"),
    pk: ["user_id"], ler: "membro", criar: "dono", editar: "dono", excluir: "dono", log: "user_id"
  },
  central_convites: {
    cols: cols("email:text nome:text papel:text criado_em:ts"),
    pk: ["email"], ler: "dono", criar: "dono", editar: "dono", excluir: "dono", log: "email"
  },
  central_itens: {
    cols: cols("id:uuid nome:text categoria:text colecao:text cor:text tamanho:text sku:text unidade:text quantidade:num estoque_minimo:num custo_unitario:num preco_venda:num obs:text criado_em:ts atualizado_em:ts"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id", touch: true
  },
  central_pedidos: {
    cols: cols("id:uuid numero:int data:date canal:text cliente_nome:text cliente_contato:text status:text frete:num desconto:num obs:text criado_em:ts atualizado_em:ts origem:text site_order_id:uuid site_ref:text atendimento:text cupom:text transportadora:text rastreio:text prazo_entrega:date enviado_em:date"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id", touch: true,
    filhos: { central_pedido_itens: "pedido_id", central_caixa: "pedido_id" }
  },
  central_mov_estoque: {
    cols: cols("id:uuid item_id:uuid tipo:text quantidade:num motivo:text pedido_id:uuid data:date criado_em:ts"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  },
  central_pedido_itens: {
    cols: cols("id:uuid pedido_id:uuid item_id:uuid descricao:text quantidade:num preco_unit:num mov_id:uuid custo_unit:num"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  },
  central_caixa: {
    cols: cols("id:uuid data:date tipo:text valor:num categoria:text descricao:text forma_pagamento:text colecao:text pessoa:text pedido_id:uuid criado_em:ts comprovante_url:text"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  },
  central_log: {
    cols: cols("id:int em:ts usuario_id:uuid usuario_nome:text tabela:text registro_id:text acao:text antes:json depois:json"),
    pk: ["id"], ler: "dono", criar: null, editar: null, excluir: null
  },
  central_contas: {
    cols: cols("id:uuid tipo:text descricao:text natureza:text categoria:text pessoa:text valor:num vencimento:date recorrencia:text status:text pago_em:date caixa_id:uuid comprovante_url:text obs:text criado_em:ts grupo_id:uuid parcela:int parcelas:int"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  },
  central_avisos_site: {
    cols: cols("id:uuid site_order_id:uuid site_ref:text cliente_nome:text cliente_contato:text cliente_email:text cliente_cpf:text endereco:text itens:text frete:num total:num situacao:text pago_em:ts criado_em:ts atualizado_em:ts"),
    pk: ["id"], ler: "membro", criar: null, editar: null, excluir: "membro", log: "id"
  },
  central_comissoes: {
    cols: cols("id:uuid cupom_id:uuid data:date valor:num pedidos:json caixa_id:uuid comprovante_url:text obs:text criado_em:ts"),
    pk: ["id"], ler: "membro", criar: null, editar: "membro", excluir: null, log: "id"
  },
  central_cupons: {
    cols: cols("id:uuid codigo:text tipo:text valor:num dono:text dono_contato:text comissao_tipo:text comissao_valor:num um_por_cliente:int ativo:int obs:text criado_em:ts atualizado_em:ts"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id", touch: true
  },
  central_orcamentos: {
    cols: cols("categoria:text valor:num criado_em:ts"),
    pk: ["categoria"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "categoria"
  },
  central_metas: {
    cols: cols("mes:text tipo:text valor:num criado_em:ts"),
    pk: ["mes", "tipo"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "mes"
  },
  central_socios: {
    cols: cols("id:uuid nome:text participacao:num user_id:uuid criado_em:ts"),
    pk: ["id"], ler: "membro", criar: "dono", editar: "dono", excluir: "dono", log: "id"
  },
  central_rateios: {
    cols: cols("id:uuid data:date descricao:text categoria:text colecao:text valor_total:num pago_por:uuid modo:text comprovante_url:text caixa_saida_id:uuid caixa_aporte_id:uuid criado_em:ts parcelas:int"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  },
  central_cobrancas: {
    cols: cols("id:uuid rateio_id:uuid devedor:uuid credor:uuid valor:num status:text comprovante_url:text pago_em:date confirmado_em:ts criado_em:ts descricao:text vencimento:date parcela:int parcelas:int"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  },
  central_fichas: {
    cols: cols("id:uuid chave:text colecao:text nome:text componentes:json total:num atualizado_em:ts"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id", touch: true
  },
  central_fechamentos: {
    cols: cols("mes:text fechado_por:uuid fechado_por_nome:text fechado_em:ts entradas:num saidas:num saldo_final:num pendencias:int obs:text"),
    pk: ["mes"], ler: "membro", criar: null, editar: null, excluir: "dono", log: "mes"
  },
  central_trocas: {
    cols: cols("id:uuid pedido_id:uuid data:date tipo:text motivo:text volta_descricao:text volta_item_id:uuid volta_qtd:int volta_estoque:int sai_item_id:uuid sai_qtd:int frete_custo:num reembolso:num mov_volta_id:uuid mov_sai_id:uuid caixa_frete_id:uuid caixa_reembolso_id:uuid obs:text criado_em:ts"),
    pk: ["id"], ler: "membro", criar: null, editar: null, excluir: null, log: "id"
  },
  central_adiados: {
    cols: cols("chave:text ate:date por_nome:text criado_em:ts"),
    pk: ["chave"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: null
  },
  central_assinaturas: {
    cols: cols("id:uuid nome:text valor:num ciclo:text proxima:date pago_por:uuid categoria:text forma_pagamento:text status:text link:text obs:text criado_em:ts"),
    pk: ["id"], ler: "membro", criar: "membro", editar: "membro", excluir: "membro", log: "id"
  }
};

// Tabelas da loja que o painel só lê por dentro (aviso → pedido). Não ficam expostas na API.
const LOJA = {
  swc_orders: cols("id:uuid order_reference:text environment:text status:text customer_name:text customer_email:text customer_phone:text shipping_service_name:text subtotal_cents:int shipping_cents:int discount_cents:int total_cents:int paid_at:ts"),
  swc_order_items: cols("id:uuid order_id:uuid product_name:text color_name:text size_label:text quantity:int unit_price_cents:int")
};

module.exports = { T, LOJA };
