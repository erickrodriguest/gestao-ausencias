-- =====================================================================
-- ATUALIZAÇÃO 7 · Acesso por código (sem depender de e-mail do Supabase)
-- ---------------------------------------------------------------------
-- Problema: usuários incluídos depois não conseguiam entrar, porque o
-- primeiro acesso dependia do e-mail de confirmação do Supabase, que pode
-- não chegar (limite de envio, filtro de spam ou e-mail não autorizado no
-- servidor padrão do Supabase).
--
-- Solução: o administrador gera um CÓDIGO DE ACESSO para o usuário. Na tela
-- "Primeiro acesso", a pessoa informa e-mail + código + senha e a conta é
-- criada (ou a senha é trocada) na hora, já confirmada. Nenhum e-mail é
-- necessário. O mesmo código serve para quem esqueceu a senha.
--
-- Também cadastra: thamiris.andrade@ e rayssa.lourenco@manserv.com.br
-- Não apaga nada. Pode ser executado mais de uma vez.
-- =====================================================================
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.acesso_codigos (
  email        text primary key,
  codigo_hash  text not null,
  expira_em    timestamptz not null,
  tentativas   int not null default 0,
  criado_por   text,
  criado_em    timestamptz not null default now(),
  usado_em     timestamptz
);
alter table public.acesso_codigos enable row level security;   -- ninguém lê pelo site
drop trigger if exists no_delete_acesso_codigos on public.acesso_codigos;
create trigger no_delete_acesso_codigos before delete on public.acesso_codigos for each row execute function public.bloquear_exclusao();

-- ---------------------------------------------------------------------
-- Administrador gera (ou renova) o código de um usuário. Vale 7 dias.
-- ---------------------------------------------------------------------
create or replace function public.gerar_codigo_acesso(p_email text) returns text
language plpgsql security definer set search_path = public, extensions as $$
declare v_email text := lower(trim(p_email)); v_alf text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; v_cod text := ''; b bytea; i int;
begin
  if not is_admin() then raise exception 'Apenas administradores geram códigos de acesso.'; end if;
  if not exists (select 1 from usuarios where email = v_email and ativo) then raise exception 'Usuário não cadastrado ou inativo.'; end if;
  b := gen_random_bytes(8);
  for i in 0..7 loop v_cod := v_cod || substr(v_alf, (get_byte(b, i) % 32) + 1, 1); end loop;
  insert into acesso_codigos (email, codigo_hash, expira_em, tentativas, criado_por, criado_em, usado_em)
  values (v_email, crypt(v_cod, gen_salt('bf')), now() + interval '7 days', 0, meu_email(), now(), null)
  on conflict (email) do update set codigo_hash = excluded.codigo_hash, expira_em = excluded.expira_em, tentativas = 0,
     criado_por = excluded.criado_por, criado_em = excluded.criado_em, usado_em = null;
  return substr(v_cod, 1, 4) || '-' || substr(v_cod, 5, 4);
end $$;

-- ---------------------------------------------------------------------
-- Tela "Primeiro acesso": e-mail + código + senha → conta pronta para entrar
-- Devolve: ok | nao_autorizado | sem_codigo | codigo_invalido |
--          codigo_expirado | codigo_bloqueado | senha_fraca | erro_conta
-- ---------------------------------------------------------------------
create or replace function public.ativar_acesso(p_email text, p_codigo text, p_senha text) returns text
language plpgsql security definer set search_path = public, extensions, auth as $$
declare
  v_email text := lower(trim(p_email));
  v_cod text := upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'));
  c acesso_codigos%rowtype; v_id uuid; v_hash text; col text;
begin
  if not exists (select 1 from usuarios where email = v_email and ativo) then return 'nao_autorizado'; end if;
  select * into c from acesso_codigos where email = v_email for update;
  if not found or c.usado_em is not null then return 'sem_codigo'; end if;
  if c.tentativas >= 5 then return 'codigo_bloqueado'; end if;
  if c.expira_em < now() then return 'codigo_expirado'; end if;
  if crypt(v_cod, c.codigo_hash) <> c.codigo_hash then
    update acesso_codigos set tentativas = tentativas + 1 where email = v_email;
    return 'codigo_invalido';
  end if;
  if length(coalesce(p_senha, '')) < 8 or p_senha !~ '[A-Za-z]' or p_senha !~ '[0-9]' then return 'senha_fraca'; end if;

  v_hash := crypt(p_senha, gen_salt('bf'));
  select id into v_id from auth.users where lower(email) = v_email order by created_at nulls last limit 1;
  begin
    if v_id is not null then
      -- conta já existe (ex.: cadastro sem confirmação): troca a senha e confirma
      update auth.users set encrypted_password = v_hash, email_confirmed_at = coalesce(email_confirmed_at, now()), updated_at = now()
      where id = v_id;
    else
      v_id := gen_random_uuid();
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
                              raw_app_meta_data, raw_user_meta_data, created_at, updated_at)
      values ('00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email, v_hash, now(),
              '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now());
      -- o serviço de login não aceita textos vazios como NULL nestas colunas
      for col in select column_name from information_schema.columns
                  where table_schema = 'auth' and table_name = 'users' and data_type in ('character varying', 'text')
                    and column_name in ('confirmation_token', 'recovery_token', 'email_change_token_new', 'email_change',
                                        'email_change_token_current', 'reauthentication_token', 'phone_change', 'phone_change_token') loop
        execute format('update auth.users set %1$I = coalesce(%1$I, '''') where id = $1', col) using v_id;
      end loop;
      -- identidade "email" (usada pelo login com senha)
      begin
        if exists (select 1 from information_schema.columns where table_schema = 'auth' and table_name = 'identities' and column_name = 'provider_id') then
          insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
          values (v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true), 'email', now(), now(), now());
        else
          execute 'insert into auth.identities (id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at) values ($1, $2, $3, ''email'', now(), now(), now())'
            using v_id::text, v_id, jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true);
        end if;
      exception when others then null;
      end;
    end if;
  exception when others then
    raise warning 'ativar_acesso: % %', sqlstate, sqlerrm;
    return 'erro_conta';
  end;
  update acesso_codigos set usado_em = now() where email = v_email;
  return 'ok';
end $$;

-- Administrador: quem tem código pendente (para a lista de usuários)
create or replace function public.codigos_pendentes() returns table (email text, expira_em timestamptz, usado_em timestamptz)
language sql stable security definer set search_path = public as $$
  select c.email, c.expira_em, c.usado_em from acesso_codigos c where is_admin()
$$;

revoke all on function public.gerar_codigo_acesso(text) from public, anon;
revoke all on function public.codigos_pendentes() from public, anon;
revoke all on function public.ativar_acesso(text, text, text) from public;
grant execute on function public.gerar_codigo_acesso(text) to authenticated;
grant execute on function public.codigos_pendentes() to authenticated;
grant execute on function public.ativar_acesso(text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------------
-- Novos usuários autorizados
-- Rayssa Lourenço aparece na coluna ADMINISTRATIVO da planilha de UTs
-- (Bondinho P. Açúcar ×2 e Multiplan Park Jacarepaguá): recebe essas UTs.
-- Thamiris Andrade não aparece na planilha: entra sem UT (o administrador
-- marca as UTs em Usuários e UTs).
-- ---------------------------------------------------------------------
insert into public.usuarios (email, nome, perfil, acesso_geral, ativo, aliases)
values ('thamiris.andrade@manserv.com.br', 'Thamiris Andrade', 'usuario', false, true, '{}'),
       ('rayssa.lourenco@manserv.com.br', 'Rayssa Lourenço', 'usuario', false, true, '{}')
on conflict (email) do nothing;
insert into public.usuario_uts (email, id_folha, origem)
select 'rayssa.lourenco@manserv.com.br', id_folha, 'manual' from public.uts where id_folha in (70793000, 70793001, 70764000)
on conflict (email, id_folha) do nothing;
