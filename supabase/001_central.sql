-- SWC Central · painel interno (tabelas com prefixo central_)

-- ========== EQUIPE ==========
create table public.central_membros (
  user_id uuid primary key references auth.users(id) on delete cascade,
  nome text not null,
  email text not null,
  papel text not null default 'socio' check (papel in ('dono','socio')),
  criado_em timestamptz not null default now()
);

create table public.central_convites (
  email text primary key,
  nome text not null,
  papel text not null default 'socio' check (papel in ('dono','socio')),
  criado_em timestamptz not null default now()
);

create or replace function public.central_is_membro() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.central_membros where user_id = auth.uid());
$$;

create or replace function public.central_is_dono() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.central_membros where user_id = auth.uid() and papel = 'dono');
$$;

-- vira membro automaticamente se o e-mail tiver convite
create or replace function public.central_aceitar_convite() returns boolean
language plpgsql security definer set search_path = public as $$
declare v_email text; c record;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from central_membros where user_id = auth.uid()) then return true; end if;
  select lower(email) into v_email from auth.users where id = auth.uid();
  select * into c from central_convites where lower(email) = v_email;
  if not found then return false; end if;
  insert into central_membros(user_id, nome, email, papel) values (auth.uid(), c.nome, v_email, c.papel);
  delete from central_convites where lower(email) = v_email;
  return true;
end $$;

-- ========== ESTOQUE ==========
create table public.central_itens (
  id uuid primary key default gen_random_uuid(),
  nome text not null,
  categoria text not null default 'Outro',
  colecao text,
  cor text,
  tamanho text,
  sku text,
  unidade text not null default 'un',
  quantidade numeric(12,2) not null default 0,
  estoque_minimo numeric(12,2) not null default 0,
  custo_unitario numeric(12,2),
  preco_venda numeric(12,2),
  obs text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.central_pedidos (
  id uuid primary key default gen_random_uuid(),
  numero serial unique,
  data date not null default (now() at time zone 'America/Sao_Paulo')::date,
  canal text not null default 'Instagram',
  cliente_nome text,
  cliente_contato text,
  status text not null default 'Aberto' check (status in ('Aberto','Pago','Em produção','Enviado','Entregue','Cancelado')),
  frete numeric(12,2) not null default 0,
  desconto numeric(12,2) not null default 0,
  obs text,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create table public.central_mov_estoque (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.central_itens(id) on delete cascade,
  tipo text not null check (tipo in ('entrada','saida')),
  quantidade numeric(12,2) not null check (quantidade > 0),
  motivo text,
  pedido_id uuid references public.central_pedidos(id) on delete set null,
  data date not null default (now() at time zone 'America/Sao_Paulo')::date,
  criado_em timestamptz not null default now()
);

create table public.central_pedido_itens (
  id uuid primary key default gen_random_uuid(),
  pedido_id uuid not null references public.central_pedidos(id) on delete cascade,
  item_id uuid references public.central_itens(id) on delete set null,
  descricao text not null,
  quantidade numeric(12,2) not null check (quantidade > 0),
  preco_unit numeric(12,2) not null default 0,
  mov_id uuid references public.central_mov_estoque(id) on delete set null
);

-- ========== CAIXA ==========
create table public.central_caixa (
  id uuid primary key default gen_random_uuid(),
  data date not null default (now() at time zone 'America/Sao_Paulo')::date,
  tipo text not null check (tipo in ('entrada','saida')),
  valor numeric(12,2) not null check (valor > 0),
  categoria text not null default 'Outro',
  descricao text,
  forma_pagamento text,
  colecao text,
  pessoa text,
  pedido_id uuid references public.central_pedidos(id) on delete set null,
  criado_em timestamptz not null default now()
);

-- ========== LOG (só o dono lê; ninguém edita ou apaga) ==========
create table public.central_log (
  id bigint generated always as identity primary key,
  em timestamptz not null default now(),
  usuario_id uuid,
  usuario_nome text,
  tabela text not null,
  registro_id text,
  acao text not null check (acao in ('criou','editou','excluiu')),
  antes jsonb,
  depois jsonb
);
create index on public.central_log (em desc);

create or replace function public.central_registrar_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_nome text; v_id text; v_antes jsonb; v_depois jsonb;
begin
  select nome into v_nome from central_membros where user_id = auth.uid();
  if tg_op = 'INSERT' then
    v_depois := to_jsonb(new);
  elsif tg_op = 'UPDATE' then
    v_antes := to_jsonb(old); v_depois := to_jsonb(new);
    if v_antes - 'atualizado_em' = v_depois - 'atualizado_em' then return new; end if;
  else
    v_antes := to_jsonb(old);
  end if;
  v_id := coalesce(v_depois, v_antes) ->> coalesce(nullif(tg_argv[0], ''), 'id');
  insert into central_log(usuario_id, usuario_nome, tabela, registro_id, acao, antes, depois)
  values (auth.uid(), coalesce(v_nome, case when auth.uid() is null then 'sistema' else 'desconhecido' end),
          replace(tg_table_name, 'central_', ''), v_id,
          case tg_op when 'INSERT' then 'criou' when 'UPDATE' then 'editou' else 'excluiu' end,
          v_antes, v_depois);
  return coalesce(new, old);
end $$;

do $$
declare t text;
begin
  foreach t in array array['central_itens','central_pedidos','central_mov_estoque','central_pedido_itens','central_caixa'] loop
    execute format('create trigger log_%1$s after insert or update or delete on public.%1$s for each row execute function public.central_registrar_log()', t);
  end loop;
end $$;
create trigger log_central_membros after insert or update or delete on public.central_membros
  for each row execute function public.central_registrar_log('user_id');
create trigger log_central_convites after insert or update or delete on public.central_convites
  for each row execute function public.central_registrar_log('email');

-- ========== REGRAS AUTOMÁTICAS ==========
create or replace function public.central_touch() returns trigger language plpgsql as $$
begin new.atualizado_em := now(); return new; end $$;
create trigger touch_itens before update on public.central_itens for each row execute function public.central_touch();
create trigger touch_pedidos before update on public.central_pedidos for each row execute function public.central_touch();

-- movimentação atualiza o saldo do item
create or replace function public.central_aplicar_mov() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op in ('UPDATE','DELETE') then
    update central_itens set quantidade = quantidade - case when old.tipo = 'entrada' then old.quantidade else -old.quantidade end
    where id = old.item_id;
  end if;
  if tg_op in ('INSERT','UPDATE') then
    update central_itens set quantidade = quantidade + case when new.tipo = 'entrada' then new.quantidade else -new.quantidade end
    where id = new.item_id;
  end if;
  return coalesce(new, old);
end $$;
create trigger aplicar_mov after insert or update or delete on public.central_mov_estoque
  for each row execute function public.central_aplicar_mov();

-- item de pedido dá baixa no estoque (se o pedido não estiver cancelado)
create or replace function public.central_baixa_pedido_item() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_mov uuid; v_status text; v_num int;
begin
  if tg_op = 'INSERT' then
    select status, numero into v_status, v_num from central_pedidos where id = new.pedido_id;
    if new.item_id is not null and v_status <> 'Cancelado' then
      insert into central_mov_estoque(item_id, tipo, quantidade, motivo, pedido_id)
      values (new.item_id, 'saida', new.quantidade, 'Pedido #' || v_num, new.pedido_id)
      returning id into v_mov;
      update central_pedido_itens set mov_id = v_mov where id = new.id;
    end if;
    return new;
  else
    if old.mov_id is not null then delete from central_mov_estoque where id = old.mov_id; end if;
    return old;
  end if;
end $$;
create trigger baixa_pedido_item after insert or delete on public.central_pedido_itens
  for each row execute function public.central_baixa_pedido_item();

-- cancelar devolve ao estoque; reabrir dá baixa de novo
create or replace function public.central_status_pedido() returns trigger
language plpgsql security definer set search_path = public as $$
declare r record; v_mov uuid;
begin
  if new.status = 'Cancelado' and old.status <> 'Cancelado' then
    for r in select * from central_pedido_itens where pedido_id = new.id and mov_id is not null loop
      delete from central_mov_estoque where id = r.mov_id;
    end loop;
  elsif old.status = 'Cancelado' and new.status <> 'Cancelado' then
    for r in select * from central_pedido_itens where pedido_id = new.id and item_id is not null loop
      insert into central_mov_estoque(item_id, tipo, quantidade, motivo, pedido_id)
      values (r.item_id, 'saida', r.quantidade, 'Pedido #' || new.numero, new.id) returning id into v_mov;
      update central_pedido_itens set mov_id = v_mov where id = r.id;
    end loop;
  end if;
  return new;
end $$;
create trigger status_pedido after update of status on public.central_pedidos
  for each row execute function public.central_status_pedido();

-- ========== SEGURANÇA (RLS) ==========
alter table public.central_membros enable row level security;
alter table public.central_convites enable row level security;
alter table public.central_itens enable row level security;
alter table public.central_pedidos enable row level security;
alter table public.central_mov_estoque enable row level security;
alter table public.central_pedido_itens enable row level security;
alter table public.central_caixa enable row level security;
alter table public.central_log enable row level security;

create policy membros_ler on public.central_membros for select to authenticated using (central_is_membro());
create policy membros_dono on public.central_membros for all to authenticated using (central_is_dono()) with check (central_is_dono());
create policy convites_dono on public.central_convites for all to authenticated using (central_is_dono()) with check (central_is_dono());

do $$
declare t text;
begin
  foreach t in array array['central_itens','central_pedidos','central_mov_estoque','central_pedido_itens','central_caixa'] loop
    execute format('create policy equipe_tudo on public.%I for all to authenticated using (public.central_is_membro()) with check (public.central_is_membro())', t);
  end loop;
end $$;

create policy log_dono on public.central_log for select to authenticated using (central_is_dono());
revoke all on public.central_log from anon, authenticated;
grant select on public.central_log to authenticated;

revoke all on public.central_membros, public.central_convites, public.central_itens, public.central_pedidos,
  public.central_mov_estoque, public.central_pedido_itens, public.central_caixa from anon;

revoke execute on function public.central_registrar_log(), public.central_aplicar_mov(),
  public.central_baixa_pedido_item(), public.central_status_pedido() from public, anon, authenticated;
revoke execute on function public.central_aceitar_convite(), public.central_is_membro(), public.central_is_dono() from anon;
