-- =====================================================================
-- ATUALIZAÇÃO 5 · Exclusão de usuários, GEOP, planos pelos administradores
-- ---------------------------------------------------------------------
-- • Não apaga relatórios, ocorrências, atestados nem planos.
-- • A única exclusão permitida passa a ser a de USUÁRIOS, feita por um
--   administrador, com registro permanente em "usuarios_excluidos".
-- • Pode ser executado mais de uma vez sem problema.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. GEOP: usuários de acesso geral (Célio e Tarso) e associação
--    coordenador → GEOP
-- ---------------------------------------------------------------------
alter table public.usuarios add column if not exists geop_email text;
comment on column public.usuarios.geop_email is 'GEOP ao qual o coordenador está associado (se vazio, vale o GEOP das UTs dele)';

-- Preenche a associação a partir das UTs (GEOP mais frequente nas UTs de cada coordenador)
update public.usuarios u set geop_email = sub.geop
from (
  select distinct on (uu.email) uu.email, gu.email as geop
  from usuario_uts uu
  join uts t on t.id_folha = uu.id_folha
  join usuarios gu on gu.acesso_geral and gu.perfil = 'usuario' and upper(trim(coalesce(t.geop, ''))) = any(gu.aliases)
  where uu.ativo
  group by uu.email, gu.email
  order by uu.email, count(*) desc
) sub
where u.email = sub.email and u.geop_email is null and not u.acesso_geral and u.perfil = 'usuario';

-- ---------------------------------------------------------------------
-- 2. Administradores também criam e gerenciam planos de ação
-- ---------------------------------------------------------------------
create or replace function public.eh_gestor_planos() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and (perfil = 'admin' or gestor_planos))
$$;

create or replace function public.meu_perfil() returns json
language sql stable security definer set search_path = public as $$
  select row_to_json(x) from (
    select email, nome, perfil, acesso_geral, ativo, gestor_planos or perfil = 'admin' as gestor_planos, geop_email
    from usuarios where email = meu_email()
  ) x
$$;

-- Planos guardam nome e e-mail do responsável e do criador: deixam de depender
-- do cadastro do usuário (assim um usuário pode ser excluído sem perder o histórico)
do $$
declare c record;
begin
  for c in select conname from pg_constraint
            where conrelid = 'public.planos_acao'::regclass and contype = 'f'
              and confrelid = 'public.usuarios'::regclass loop
    execute format('alter table public.planos_acao drop constraint %I', c.conname);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 3. Exclusão de usuários (somente administradores)
-- ---------------------------------------------------------------------
create table if not exists public.usuarios_excluidos (
  id            bigserial primary key,
  email         text not null,
  dados         jsonb not null,      -- cadastro e UTs no momento da exclusão
  motivo        text,
  conta_login_removida boolean,
  excluido_por  text not null,
  excluido_em   timestamptz not null default now()
);
alter table public.usuarios_excluidos enable row level security;
drop policy if exists ue_sel on public.usuarios_excluidos;
create policy ue_sel on public.usuarios_excluidos for select to authenticated using (is_admin());
grant select on public.usuarios_excluidos to authenticated;

-- O bloqueio de exclusão continua valendo para tudo, exceto usuários e seus
-- vínculos quando a exclusão é feita pela função oficial abaixo.
create or replace function public.bloquear_exclusao() returns trigger
language plpgsql as $$
begin
  if tg_table_name in ('usuarios', 'usuario_uts') and current_setting('app.exclusao_usuario', true) = 'on' then
    return old;
  end if;
  raise exception 'Exclusão não permitida: os dados desta plataforma só podem ser incluídos ou atualizados.';
end $$;

create or replace function public.excluir_usuario(p_email text, p_motivo text default null) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email)); u usuarios%rowtype; v_auth boolean := false; v_uts jsonb;
begin
  if not is_admin() then raise exception 'Apenas administradores podem excluir usuários.'; end if;
  if v_email = meu_email() then raise exception 'Você não pode excluir o seu próprio usuário.'; end if;
  select * into u from usuarios where email = v_email;
  if not found then raise exception 'Usuário não encontrado.'; end if;
  if u.perfil = 'admin' and (select count(*) from usuarios where perfil = 'admin' and ativo and email <> v_email) = 0 then
    raise exception 'Não é possível excluir o último administrador ativo.';
  end if;
  select coalesce(jsonb_agg(id_folha), '[]') into v_uts from usuario_uts where email = v_email and ativo;

  perform set_config('app.exclusao_usuario', 'on', true);
  delete from usuario_uts where email = v_email;
  update usuarios set geop_email = null where geop_email = v_email;
  delete from usuarios where email = v_email;
  perform set_config('app.exclusao_usuario', 'off', true);

  -- remove também a conta de login (se o Supabase permitir; senão o acesso já fica bloqueado,
  -- porque o e-mail deixou de estar na lista de autorizados)
  begin
    delete from auth.users where lower(email) = v_email;
    v_auth := found;
  exception when others then v_auth := false;
  end;

  insert into usuarios_excluidos (email, dados, motivo, conta_login_removida, excluido_por)
  values (v_email, to_jsonb(u) || jsonb_build_object('uts', v_uts), nullif(trim(p_motivo), ''), v_auth, meu_email());
  return jsonb_build_object('excluido', true, 'conta_login_removida', v_auth);
end $$;

-- ---------------------------------------------------------------------
-- 4. Situação da conta de cada usuário (para o administrador ver quem
--    ainda não fez o primeiro acesso ou não confirmou o e-mail)
-- ---------------------------------------------------------------------
create or replace function public.status_contas() returns table (email text, cadastrado boolean, confirmado boolean, ultimo_acesso timestamptz)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not is_admin() then raise exception 'Apenas administradores.'; end if;
  return query
    select u.email, a.id is not null, a.email_confirmed_at is not null, a.last_sign_in_at
    from usuarios u left join auth.users a on lower(a.email) = u.email;
exception when others then
  -- sem permissão de leitura em auth.users: devolve só a lista
  return query select u.email, null::boolean, null::boolean, null::timestamptz from usuarios u;
end $$;

-- Libera o acesso de quem não recebeu o e-mail de confirmação
create or replace function public.confirmar_email_usuario(p_email text) returns boolean
language plpgsql security definer set search_path = public, auth as $$
declare v_email text := lower(trim(p_email));
begin
  if not is_admin() then raise exception 'Apenas administradores.'; end if;
  if not exists (select 1 from usuarios where email = v_email and ativo) then raise exception 'Usuário não autorizado ou inativo.'; end if;
  update auth.users set email_confirmed_at = coalesce(email_confirmed_at, now()) where lower(email) = v_email;
  if not found then raise exception 'Este usuário ainda não fez o primeiro acesso (não há conta para confirmar).'; end if;
  return true;
end $$;

-- ---------------------------------------------------------------------
-- 5. Vínculos: além dos nomes da planilha, garante que o usuário mantenha
--    as UTs marcadas manualmente (nada muda aqui, apenas documentação)
-- ---------------------------------------------------------------------

revoke all on function public.excluir_usuario(text, text) from public, anon;
revoke all on function public.status_contas() from public, anon;
revoke all on function public.confirmar_email_usuario(text) from public, anon;
grant execute on function public.excluir_usuario(text, text) to authenticated;
grant execute on function public.status_contas() to authenticated;
grant execute on function public.confirmar_email_usuario(text) to authenticated;
