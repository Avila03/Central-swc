# SWC Central

Painel interno da Swamp Chill: pedidos, estoque, caixa, contas, metas, orçamento, sócios, relatórios e log.
App Node.js no Hostinger com banco **MySQL** do próprio Hostinger (o mesmo da loja). Até 30/11/2026 usava Supabase.

## Estrutura
- `server.js` — servidor: arquivos do painel (`public/`) e a API (`/api/*`).
- `lib/db.js` — conexão com o MySQL (credenciais só nas variáveis `DB_*`).
- `lib/schema.js` — tabelas e colunas liberadas para o painel e quem pode ler/criar/editar/excluir (antes: RLS).
- `lib/dados.js` — consultas do painel e as regras que antes eram gatilhos: log, saldo do estoque, baixa de pedido,
  cancelamento devolvendo estoque, confirmação de cobrança só por quem recebeu.
- `lib/rpc.js` — funções: quitar conta, aviso do site → pedido, rateio entre sócios, saldo, série mensal, meses.
- `lib/auth.js` — login próprio (bcrypt, cookie HttpOnly), convites, confirmação de e-mail e redefinição de senha.
- `lib/mail.js` — e-mails por `contato@swampchill.com.br` (Hostinger Mail API).
- `lib/migrar.js` — cria as tabelas (`db/central.sql`) e faz a importação única do Supabase.
- `public/` — o painel (HTML + ES modules, sem build). `public/js/api.js` imita o cliente do Supabase para as telas não mudarem.
- `docs/supabase-legado/` — schema antigo, só para consulta.

Ao publicar mudança no painel, suba o `?v=` do `app.js` no `public/index.html` e o `CACHE` do `public/sw.js`.

## Variáveis de ambiente (hPanel → Node.js)
`DB_HOST` (127.0.0.1), `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `MAIL_API_TOKEN`, `MAIL_MAILBOX_ID`,
`CENTRAL_URL` (https://central.swampchill.com.br) e, só para a importação, `MIGRACAO_SUPABASE_URL` e `MIGRACAO_SUPABASE_KEY`
(chave pública do Supabase).

## Importação do Supabase
Na primeira vez que o dono entra no painel novo com o e-mail e a senha de sempre, o servidor entra no Supabase com esse
login, copia todas as tabelas `central_*` e cria a conta local com a mesma senha. Depois disso o Supabase não é mais usado.
Outras pessoas da equipe entram por "Esqueci a senha". Para repetir a importação (apaga os dados atuais do painel):
`POST /api/admin/reimportar` com `{ "senha": "..." }`, só para o dono.

## Dinheiro
- **Gastei** (Início → Registrar, ou Dinheiro → Lançamentos → + Gasto) é o único formulário de gasto: quem pagou (caixa ou bolso de um sócio),
  à vista ou parcelado. Caixa parcelado vira contas a pagar (`grupo_id`, `parcela/parcelas`); bolso parcelado vira cobranças mensais por sócio.
- **Entre sócios**: cobranças com vencimento e parcela; só quem recebe confirma e parcela (`central_parcelar_cobranca`); dívida avulsa
  (`central_nova_divida`, sem compra) não conta como aporte.
- **Assinaturas** (`central_assinaturas`): "Cobrou" (`central_cobrar_assinatura`) lança no caixa ou, no cartão de um sócio, vira compra do bolso
  dividida pela participação; depois passa para a próxima data.
- **Calendário**: contas, parcelas, assinaturas e cobranças do mês.
- Colunas novas são criadas sozinhas na partida (`ajustarColunas` em `lib/migrar.js`).

## Estoque, custos e fechamento
- **Ficha de custo** por modelo (`central_fichas`, chave = grupo|nome): o total vira o `custo_unitario` das variações.
  Cada item de pedido guarda o custo do momento (`custo_unit`), e o pedido mostra a sobra. A calculadora puxa a ficha.
- **Comprovantes** anexados (foto ou PDF, até 5 MB) ficam no MySQL (`central_arquivos`), servidos em `/api/arquivos/<id>`
  só para quem está logado. Fotos são reduzidas no aparelho. Arquivos sem uso há 2 dias são apagados a cada 6 h.
- **Fechamento do mês** (Relatórios → Fechar mês): confere pendências, grava `central_fechamentos` e baixa o PDF.
- **Busca geral** (`central_buscar`): pedidos, estoque, contas, caixa, assinaturas e acertos; aceita #número e valor.

## Cupons e comissões
- Cupom é só do site (cadastro em Cupons; a loja lê `central_cupons` e grava o uso em `swc_order_coupons`).
- Comissão nasce no pedido pago (peças depois do desconto, sem frete). **Pagar comissão** (`central_pagar_comissao`) gera a saída
  no caixa e grava em `central_comissoes` os pedidos quitados; pedido reembolsado depois de pago volta como crédito.
- O cupom aparece no aviso do site e no pedido registrado (`central_pedidos.cupom`).

## Testes
`npm test` roda as regras com um banco em memória (`test/memdb.js`). `node test/dev-server.js` abre o painel em
http://localhost:8787 com dados de exemplo, sem MySQL.

## Tempo real
O painel consulta `/api/rev` a cada 5 s; qualquer alteração no banco aumenta esse número e as telas se atualizam.
