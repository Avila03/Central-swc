-- SWC Central · tabelas no MySQL/MariaDB do Hostinger (aplicado pelo app ao iniciar; idempotente).
-- Datas e horas em UTC (a conexão usa time_zone = '+00:00'). As regras que no Supabase eram
-- gatilhos/funções estão em lib/regras.js e lib/rpc.js.

CREATE TABLE IF NOT EXISTS central_usuarios (
  id CHAR(36) NOT NULL PRIMARY KEY,
  email VARCHAR(255) NOT NULL,
  senha_hash VARCHAR(100) NOT NULL,
  email_confirmado_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY central_usuarios_email (email)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_sessoes (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  expira_em DATETIME(3) NOT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_sessoes_user (user_id),
  CONSTRAINT central_sessoes_user_fk FOREIGN KEY (user_id) REFERENCES central_usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_tokens (
  token_hash CHAR(64) NOT NULL PRIMARY KEY,
  user_id CHAR(36) NOT NULL,
  tipo VARCHAR(20) NOT NULL,
  expira_em DATETIME(3) NOT NULL,
  usado_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_tokens_user (user_id),
  CONSTRAINT central_tokens_user_fk FOREIGN KEY (user_id) REFERENCES central_usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_config (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor TEXT NULL,
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_membros (
  user_id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  email VARCHAR(255) NOT NULL,
  papel VARCHAR(10) NOT NULL DEFAULT 'socio',
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT central_membros_papel CHECK (papel IN ('dono','socio')),
  CONSTRAINT central_membros_user_fk FOREIGN KEY (user_id) REFERENCES central_usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_convites (
  email VARCHAR(255) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  papel VARCHAR(10) NOT NULL DEFAULT 'socio',
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT central_convites_papel CHECK (papel IN ('dono','socio'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_itens (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(300) NOT NULL,
  categoria VARCHAR(100) NOT NULL DEFAULT 'Outro',
  colecao VARCHAR(200) NULL,
  cor VARCHAR(100) NULL,
  tamanho VARCHAR(50) NULL,
  sku VARCHAR(120) NULL,
  unidade VARCHAR(20) NOT NULL DEFAULT 'un',
  quantidade DECIMAL(12,2) NOT NULL DEFAULT 0,
  estoque_minimo DECIMAL(12,2) NOT NULL DEFAULT 0,
  custo_unitario DECIMAL(12,2) NULL,
  preco_venda DECIMAL(12,2) NULL,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY central_itens_sku_unico (sku)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_pedidos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  numero INT NOT NULL AUTO_INCREMENT,
  data DATE NOT NULL,
  canal VARCHAR(60) NOT NULL DEFAULT 'Instagram',
  cliente_nome VARCHAR(200) NULL,
  cliente_contato VARCHAR(255) NULL,
  status VARCHAR(20) NOT NULL DEFAULT 'Aberto',
  frete DECIMAL(12,2) NOT NULL DEFAULT 0,
  desconto DECIMAL(12,2) NOT NULL DEFAULT 0,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  origem VARCHAR(10) NOT NULL DEFAULT 'manual',
  site_order_id CHAR(36) NULL,
  site_ref VARCHAR(40) NULL,
  atendimento VARCHAR(20) NOT NULL DEFAULT 'A definir',
  UNIQUE KEY central_pedidos_numero_key (numero),
  UNIQUE KEY central_pedidos_site_order_id_key (site_order_id),
  KEY central_pedidos_data (data),
  KEY central_pedidos_status (status),
  CONSTRAINT central_pedidos_status_chk CHECK (status IN ('Aberto','Pago','Em produção','Enviado','Entregue','Cancelado')),
  CONSTRAINT central_pedidos_origem_chk CHECK (origem IN ('manual','site')),
  CONSTRAINT central_pedidos_atend_chk CHECK (atendimento IN ('A definir','Gubo','Estoque próprio'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_mov_estoque (
  id CHAR(36) NOT NULL PRIMARY KEY,
  item_id CHAR(36) NOT NULL,
  tipo VARCHAR(10) NOT NULL,
  quantidade DECIMAL(12,2) NOT NULL,
  motivo VARCHAR(300) NULL,
  pedido_id CHAR(36) NULL,
  data DATE NOT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_mov_estoque_item_id_idx (item_id),
  KEY central_mov_estoque_pedido_id_idx (pedido_id),
  CONSTRAINT central_mov_tipo_chk CHECK (tipo IN ('entrada','saida')),
  CONSTRAINT central_mov_qtd_chk CHECK (quantidade > 0),
  CONSTRAINT central_mov_item_fk FOREIGN KEY (item_id) REFERENCES central_itens(id) ON DELETE CASCADE,
  CONSTRAINT central_mov_pedido_fk FOREIGN KEY (pedido_id) REFERENCES central_pedidos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_pedido_itens (
  id CHAR(36) NOT NULL PRIMARY KEY,
  pedido_id CHAR(36) NOT NULL,
  item_id CHAR(36) NULL,
  descricao VARCHAR(400) NOT NULL,
  quantidade DECIMAL(12,2) NOT NULL,
  preco_unit DECIMAL(12,2) NOT NULL DEFAULT 0,
  mov_id CHAR(36) NULL,
  KEY central_pedido_itens_pedido_id_idx (pedido_id),
  KEY central_pedido_itens_item_id_idx (item_id),
  KEY central_pedido_itens_mov_id_idx (mov_id),
  CONSTRAINT central_pi_qtd_chk CHECK (quantidade > 0),
  CONSTRAINT central_pi_pedido_fk FOREIGN KEY (pedido_id) REFERENCES central_pedidos(id) ON DELETE CASCADE,
  CONSTRAINT central_pi_item_fk FOREIGN KEY (item_id) REFERENCES central_itens(id) ON DELETE SET NULL,
  CONSTRAINT central_pi_mov_fk FOREIGN KEY (mov_id) REFERENCES central_mov_estoque(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_caixa (
  id CHAR(36) NOT NULL PRIMARY KEY,
  data DATE NOT NULL,
  tipo VARCHAR(10) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  categoria VARCHAR(100) NOT NULL DEFAULT 'Outro',
  descricao VARCHAR(500) NULL,
  forma_pagamento VARCHAR(60) NULL,
  colecao VARCHAR(200) NULL,
  pessoa VARCHAR(200) NULL,
  pedido_id CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  comprovante_url VARCHAR(1000) NULL,
  KEY central_caixa_pedido_id_idx (pedido_id),
  KEY central_caixa_data_idx (data),
  CONSTRAINT central_caixa_tipo_chk CHECK (tipo IN ('entrada','saida')),
  CONSTRAINT central_caixa_valor_chk CHECK (valor > 0),
  CONSTRAINT central_caixa_pedido_fk FOREIGN KEY (pedido_id) REFERENCES central_pedidos(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  usuario_id CHAR(36) NULL,
  usuario_nome VARCHAR(200) NULL,
  tabela VARCHAR(60) NOT NULL,
  registro_id VARCHAR(255) NULL,
  acao VARCHAR(10) NOT NULL,
  antes LONGTEXT NULL,
  depois LONGTEXT NULL,
  KEY central_log_em_idx (em),
  CONSTRAINT central_log_acao_chk CHECK (acao IN ('criou','editou','excluiu'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_contas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  tipo VARCHAR(10) NOT NULL,
  descricao VARCHAR(500) NOT NULL,
  natureza VARCHAR(60) NOT NULL DEFAULT 'Compra',
  categoria VARCHAR(100) NULL,
  pessoa VARCHAR(200) NULL,
  valor DECIMAL(12,2) NOT NULL,
  vencimento DATE NOT NULL,
  recorrencia VARCHAR(20) NOT NULL DEFAULT 'Única',
  status VARCHAR(10) NOT NULL DEFAULT 'Pendente',
  pago_em DATE NULL,
  caixa_id CHAR(36) NULL,
  comprovante_url VARCHAR(1000) NULL,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_contas_vencimento_idx (vencimento),
  KEY central_contas_caixa_id_idx (caixa_id),
  CONSTRAINT central_contas_tipo_chk CHECK (tipo IN ('pagar','receber')),
  CONSTRAINT central_contas_status_chk CHECK (status IN ('Pendente','Pago')),
  CONSTRAINT central_contas_rec_chk CHECK (recorrencia IN ('Única','Mensal','Trimestral','Anual')),
  CONSTRAINT central_contas_valor_chk CHECK (valor > 0),
  CONSTRAINT central_contas_caixa_fk FOREIGN KEY (caixa_id) REFERENCES central_caixa(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_avisos_site (
  id CHAR(36) NOT NULL PRIMARY KEY,
  site_order_id CHAR(36) NOT NULL,
  site_ref VARCHAR(40) NULL,
  cliente_nome VARCHAR(200) NULL,
  cliente_contato VARCHAR(255) NULL,
  cliente_email VARCHAR(255) NULL,
  cliente_cpf VARCHAR(20) NULL,
  endereco VARCHAR(500) NULL,
  itens TEXT NULL,
  frete DECIMAL(12,2) NULL,
  total DECIMAL(12,2) NULL,
  situacao VARCHAR(30) NOT NULL DEFAULT 'Pago',
  pago_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  atualizado_em DATETIME(3) NULL,
  UNIQUE KEY central_avisos_site_site_order_id_key (site_order_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_orcamentos (
  categoria VARCHAR(100) NOT NULL PRIMARY KEY,
  valor DECIMAL(12,2) NOT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  CONSTRAINT central_orc_valor_chk CHECK (valor > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_metas (
  mes CHAR(7) NOT NULL,
  tipo VARCHAR(10) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  PRIMARY KEY (mes, tipo),
  CONSTRAINT central_metas_tipo_chk CHECK (tipo IN ('vendas','pecas')),
  CONSTRAINT central_metas_valor_chk CHECK (valor > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_socios (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  participacao DECIMAL(5,2) NOT NULL DEFAULT 0,
  user_id CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY central_socios_nome_key (nome),
  UNIQUE KEY central_socios_user_id_key (user_id),
  CONSTRAINT central_socios_part_chk CHECK (participacao >= 0 AND participacao <= 100),
  CONSTRAINT central_socios_user_fk FOREIGN KEY (user_id) REFERENCES central_usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_rateios (
  id CHAR(36) NOT NULL PRIMARY KEY,
  data DATE NOT NULL,
  descricao VARCHAR(500) NOT NULL,
  categoria VARCHAR(100) NOT NULL DEFAULT 'Outro',
  colecao VARCHAR(200) NULL,
  valor_total DECIMAL(12,2) NOT NULL,
  pago_por CHAR(36) NOT NULL,
  modo VARCHAR(20) NOT NULL,
  comprovante_url VARCHAR(1000) NULL,
  caixa_saida_id CHAR(36) NULL,
  caixa_aporte_id CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_rateios_pago_por_idx (pago_por),
  KEY central_rateios_caixa_saida_id_idx (caixa_saida_id),
  KEY central_rateios_caixa_aporte_id_idx (caixa_aporte_id),
  CONSTRAINT central_rateios_modo_chk CHECK (modo IN ('participacao','igual','personalizado','especial')),
  CONSTRAINT central_rateios_valor_chk CHECK (valor_total > 0),
  CONSTRAINT central_rateios_pagador_fk FOREIGN KEY (pago_por) REFERENCES central_socios(id),
  CONSTRAINT central_rateios_saida_fk FOREIGN KEY (caixa_saida_id) REFERENCES central_caixa(id) ON DELETE SET NULL,
  CONSTRAINT central_rateios_aporte_fk FOREIGN KEY (caixa_aporte_id) REFERENCES central_caixa(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_cobrancas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  rateio_id CHAR(36) NOT NULL,
  devedor CHAR(36) NOT NULL,
  credor CHAR(36) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'Pendente',
  comprovante_url VARCHAR(1000) NULL,
  pago_em DATE NULL,
  confirmado_em DATETIME(3) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_cobrancas_rateio_id_idx (rateio_id),
  KEY central_cobrancas_devedor_idx (devedor),
  KEY central_cobrancas_credor_idx (credor),
  CONSTRAINT central_cobrancas_status_chk CHECK (status IN ('Pendente','Paga','Confirmada')),
  CONSTRAINT central_cobrancas_valor_chk CHECK (valor > 0),
  CONSTRAINT central_cobrancas_rateio_fk FOREIGN KEY (rateio_id) REFERENCES central_rateios(id) ON DELETE CASCADE,
  CONSTRAINT central_cobrancas_devedor_fk FOREIGN KEY (devedor) REFERENCES central_socios(id),
  CONSTRAINT central_cobrancas_credor_fk FOREIGN KEY (credor) REFERENCES central_socios(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_assinaturas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  ciclo VARCHAR(10) NOT NULL DEFAULT 'Mensal',
  proxima DATE NOT NULL,
  pago_por CHAR(36) NULL,
  categoria VARCHAR(100) NOT NULL DEFAULT 'Ferramentas / assinaturas',
  forma_pagamento VARCHAR(40) NULL,
  status VARCHAR(12) NOT NULL DEFAULT 'Ativa',
  link VARCHAR(1000) NULL,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_assinaturas_proxima_idx (proxima),
  CONSTRAINT central_assinaturas_ciclo_chk CHECK (ciclo IN ('Mensal','Anual')),
  CONSTRAINT central_assinaturas_status_chk CHECK (status IN ('Ativa','Pausada','Cancelada')),
  CONSTRAINT central_assinaturas_valor_chk CHECK (valor > 0),
  CONSTRAINT central_assinaturas_pagador_fk FOREIGN KEY (pago_por) REFERENCES central_socios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_arquivos (
  id CHAR(36) NOT NULL PRIMARY KEY,
  nome VARCHAR(200) NOT NULL,
  tipo VARCHAR(80) NOT NULL,
  tamanho INT NOT NULL,
  dados LONGBLOB NOT NULL,
  criado_por CHAR(36) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_arquivos_criado_idx (criado_em)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_fichas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  chave VARCHAR(520) NOT NULL,
  colecao VARCHAR(200) NULL,
  nome VARCHAR(300) NOT NULL,
  componentes JSON NOT NULL,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY central_fichas_chave (chave)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS central_fechamentos (
  mes CHAR(7) NOT NULL PRIMARY KEY,
  fechado_por CHAR(36) NULL,
  fechado_por_nome VARCHAR(200) NULL,
  fechado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  entradas DECIMAL(12,2) NOT NULL DEFAULT 0,
  saidas DECIMAL(12,2) NOT NULL DEFAULT 0,
  saldo_final DECIMAL(12,2) NOT NULL DEFAULT 0,
  pendencias INT NOT NULL DEFAULT 0,
  obs TEXT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- contador de alterações: o painel consulta a cada poucos segundos para se atualizar sozinho
CREATE TABLE IF NOT EXISTS central_revisao (
  id TINYINT NOT NULL PRIMARY KEY,
  rev BIGINT NOT NULL DEFAULT 0
) ENGINE=InnoDB;
INSERT IGNORE INTO central_revisao (id, rev) VALUES (1, 0);

-- Cupons de desconto da loja. A loja (site) lê esta tabela no checkout; o uso fica em swc_order_coupons (tabela da loja).
CREATE TABLE IF NOT EXISTS central_cupons (
  id CHAR(36) NOT NULL PRIMARY KEY,
  codigo VARCHAR(30) NOT NULL,
  tipo VARCHAR(12) NOT NULL,
  valor DECIMAL(12,2) NULL,
  dono VARCHAR(120) NULL,
  dono_contato VARCHAR(160) NULL,
  comissao_tipo VARCHAR(12) NOT NULL DEFAULT 'nenhuma',
  comissao_valor DECIMAL(12,2) NULL,
  um_por_cliente TINYINT(1) NOT NULL DEFAULT 1,
  ativo TINYINT(1) NOT NULL DEFAULT 1,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  atualizado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  UNIQUE KEY central_cupons_codigo_key (codigo),
  CONSTRAINT central_cupons_tipo_chk CHECK (tipo IN ('percentual','valor','frete')),
  CONSTRAINT central_cupons_comissao_chk CHECK (comissao_tipo IN ('nenhuma','percentual','valor'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Comissões pagas aos donos dos cupons: cada pagamento lista os pedidos do site que ele quita.
CREATE TABLE IF NOT EXISTS central_comissoes (
  id CHAR(36) NOT NULL PRIMARY KEY,
  cupom_id CHAR(36) NOT NULL,
  data DATE NOT NULL,
  valor DECIMAL(12,2) NOT NULL,
  pedidos JSON NOT NULL,
  caixa_id CHAR(36) NULL,
  comprovante_url VARCHAR(1000) NULL,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_comissoes_cupom_idx (cupom_id),
  CONSTRAINT central_comissoes_cupom_fk FOREIGN KEY (cupom_id) REFERENCES central_cupons(id) ON DELETE CASCADE,
  CONSTRAINT central_comissoes_caixa_fk FOREIGN KEY (caixa_id) REFERENCES central_caixa(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Trocas e devoluções de pedidos: peça que volta, peça que sai, frete extra e reembolso (com os lançamentos gerados).
CREATE TABLE IF NOT EXISTS central_trocas (
  id CHAR(36) NOT NULL PRIMARY KEY,
  pedido_id CHAR(36) NOT NULL,
  data DATE NOT NULL,
  tipo VARCHAR(12) NOT NULL,
  motivo VARCHAR(300) NULL,
  volta_descricao VARCHAR(300) NULL,
  volta_item_id CHAR(36) NULL,
  volta_qtd INT NOT NULL DEFAULT 1,
  volta_estoque TINYINT(1) NOT NULL DEFAULT 1,
  sai_item_id CHAR(36) NULL,
  sai_qtd INT NOT NULL DEFAULT 0,
  frete_custo DECIMAL(12,2) NOT NULL DEFAULT 0,
  reembolso DECIMAL(12,2) NOT NULL DEFAULT 0,
  mov_volta_id CHAR(36) NULL,
  mov_sai_id CHAR(36) NULL,
  caixa_frete_id CHAR(36) NULL,
  caixa_reembolso_id CHAR(36) NULL,
  obs TEXT NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_trocas_pedido_idx (pedido_id),
  CONSTRAINT central_trocas_tipo_chk CHECK (tipo IN ('Troca','Devolução')),
  CONSTRAINT central_trocas_pedido_fk FOREIGN KEY (pedido_id) REFERENCES central_pedidos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Itens do "Precisa de você" marcados como resolvidos (ate NULL) ou adiados até uma data.
CREATE TABLE IF NOT EXISTS central_adiados (
  chave VARCHAR(64) NOT NULL PRIMARY KEY,
  ate DATE NULL,
  por_nome VARCHAR(200) NULL,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Configurações internas (chaves das notificações, marcadores das rotinas).
CREATE TABLE IF NOT EXISTS central_config (
  chave VARCHAR(60) NOT NULL PRIMARY KEY,
  valor TEXT NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Aparelhos inscritos para receber notificações.
CREATE TABLE IF NOT EXISTS central_push (
  id CHAR(64) NOT NULL PRIMARY KEY,
  endpoint VARCHAR(1000) NOT NULL,
  p256dh VARCHAR(120) NOT NULL,
  auth VARCHAR(40) NOT NULL,
  user_id CHAR(36) NOT NULL,
  aparelho VARCHAR(80) NULL,
  falhas INT NOT NULL DEFAULT 0,
  criado_em DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
  KEY central_push_user (user_id),
  CONSTRAINT central_push_user_fk FOREIGN KEY (user_id) REFERENCES central_usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
