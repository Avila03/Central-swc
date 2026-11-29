# SWC Central

Painel interno da Swamp Chill: pedidos, estoque, caixa, contas, metas, orçamento, relatórios e log.
Site estático (HTML + ES modules, sem build) com Supabase (projeto Swamp Chill, tabelas `central_*`) e tempo real.

## Estrutura
- `app.js` — ponto de entrada (carrega os módulos e inicia).
- `js/core.js` — cliente Supabase, utilidades, constantes e estado.
- `js/ui.js` — ícones, painel lateral, cabeçalhos, esqueleto de carregamento.
- `js/rotas.js` — endereço de cada tela (F5, voltar/avançar, links).
- `js/auth.js` · `js/shell.js` · `js/aovivo.js` · `js/versao.js` — login, menu, tempo real, atualização de versão.
- Telas: `inicio`, `pedidos`, `estoque`, `catalogo`, `caixa`, `contas`, `metas` (metas + orçamento), `calculadora`, `relatorios`, `graficos`, `equipe` (equipe, log, conta).
- `supabase/` — referência do schema aplicado.

Ao publicar mudança, suba o `?v=` do `app.js` no `index.html` para as telas abertas se atualizarem.

## Hospedagem
Funciona em qualquer hospedagem de site estático (sem build).
- **Hostinger:** `.htaccess` faz as rotas (`/estoque`, `/caixa`…) abrirem o painel, força HTTPS e bloqueia `supabase/` e `README.md`.
- **Vercel:** `vercel.json` faz o mesmo.
- O catálogo da loja é lido de `raw.githubusercontent.com/Avila03/SWC/main/data/catalog.json` (mesmas regras de SKU da loja).
- Ao trocar de domínio, adicione o novo endereço em Supabase → Authentication → URL Configuration (Site URL e Redirect URLs `https://<domínio>/**`).
