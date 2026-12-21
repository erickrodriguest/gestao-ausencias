-- =====================================================================
-- ATUALIZAÇÃO 2 · Filtro por carteira + Plano de Ação
-- ---------------------------------------------------------------------
-- • Este arquivo SÓ ACRESCENTA: não apaga tabelas, ocorrências, usuários
--   nem importações já existentes.
-- • Pode ser executado mais de uma vez sem problema.
-- • Execute no Supabase: SQL Editor → New query → colar → Run
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Quem pode criar planos de ação (Célio e Tarso)
-- ---------------------------------------------------------------------
alter table public.usuarios add column if not exists gestor_planos boolean not null default false;
update public.usuarios set gestor_planos = true
 where email in ('celio.neves@manserv.com.br', 'tarso.lima@manserv.com.br');

create or replace function public.eh_gestor_planos() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and gestor_planos and perfil = 'usuario')
$$;

-- Perfil do usuário logado (agora informa também se é gestor de planos)
create or replace function public.meu_perfil() returns json
language sql stable security definer set search_path = public as $$
  select row_to_json(x) from (
    select email, nome, perfil, acesso_geral, ativo, gestor_planos from usuarios where email = meu_email()
  ) x
$$;

-- ---------------------------------------------------------------------
-- 2. Filtro por carteira: quem tem acesso geral (admins, Célio e Tarso)
--    passa a enxergar os usuários e as UTs de cada um
-- ---------------------------------------------------------------------
drop policy if exists usuarios_sel on public.usuarios;
create policy usuarios_sel on public.usuarios for select to authenticated
  using (email = meu_email() or tem_acesso_geral());

drop policy if exists uu_sel on public.usuario_uts;
create policy uu_sel on public.usuario_uts for select to authenticated
  using (email = meu_email() or tem_acesso_geral());

-- ---------------------------------------------------------------------
-- 3. Tabelas do Plano de Ação
-- ---------------------------------------------------------------------
create table if not exists public.planos_acao (
  id                 bigserial primary key,
  titulo             text not null,
  diagnostico        text,
  responsavel_email  text not null references public.usuarios(email),
  responsavel_nome   text,
  criado_por         text not null references public.usuarios(email),
  criado_por_nome    text,
  id_folhas          bigint[] not null default '{}',     -- UTs envolvidas
  origem             text,                                -- caso sugerido que originou o plano
  status             text not null default 'Aberto'
                     check (status in ('Aberto','Em andamento','Aguardando validação','Concluído','Cancelado')),
  criado_em          timestamptz not null default now(),
  atualizado_em      timestamptz not null default now()
);
create index if not exists planos_resp_idx on public.planos_acao (responsavel_email);

create table if not exists public.plano_atividades (
  id             bigserial primary key,
  plano_id       bigint not null references public.planos_acao(id),
  ordem          int not null default 1,
  descricao      text not null,
  urgencia       text not null check (urgencia in ('Baixa','Média','Alta','Crítica')),
  prazo          date not null,
  status         text not null default 'Pendente' check (status in ('Pendente','Em andamento','Concluída','Cancelada')),
  concluida_em   timestamptz,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create index if not exists ativ_plano_idx on public.plano_atividades (plano_id);

-- Linha do tempo: criação, mudanças de status, comentários, notificações
create table if not exists public.plano_registros (
  id            bigserial primary key,
  plano_id      bigint not null references public.planos_acao(id),
  atividade_id  bigint references public.plano_atividades(id),
  autor_email   text not null default lower(coalesce(auth.jwt()->>'email','')),
  autor_nome    text,
  tipo          text not null,   -- criacao | status | comentario | edicao | notificacao
  texto         text,
  criado_em     timestamptz not null default now()
);
create index if not exists reg_plano_idx on public.plano_registros (plano_id);

-- Nada pode ser excluído (mesma regra do restante do sistema)
do $$
declare t text;
begin
  foreach t in array array['planos_acao','plano_atividades','plano_registros'] loop
    execute format('drop trigger if exists %I on public.%I', 'no_delete_'||t, t);
    execute format('create trigger %I before delete on public.%I for each row execute function public.bloquear_exclusao()', 'no_delete_'||t, t);
    execute format('drop trigger if exists %I on public.%I', 'no_truncate_'||t, t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.bloquear_exclusao()', 'no_truncate_'||t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Quem vê cada plano
--    • administradores: todos (somente leitura)
--    • gestores (Célio e Tarso): todos
--    • responsável: os seus
-- ---------------------------------------------------------------------
create or replace function public.pode_ver_plano(p_plano bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or eh_gestor_planos()
      or exists (select 1 from planos_acao where id = p_plano and responsavel_email = meu_email())
$$;

alter table public.planos_acao      enable row level security;
alter table public.plano_atividades enable row level security;
alter table public.plano_registros  enable row level security;

drop policy if exists pa_sel on public.planos_acao;
create policy pa_sel on public.planos_acao for select to authenticated using (pode_ver_plano(id));
drop policy if exists at_sel on public.plano_atividades;
create policy at_sel on public.plano_atividades for select to authenticated using (pode_ver_plano(plano_id));
drop policy if exists rg_sel on public.plano_registros;
create policy rg_sel on public.plano_registros for select to authenticated using (pode_ver_plano(plano_id));
-- Inclusões e alterações acontecem somente pelas funções abaixo (com as regras de permissão)

-- ---------------------------------------------------------------------
-- 5. Funções do Plano de Ação
-- ---------------------------------------------------------------------
create or replace function public._nome(p_email text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select nome from usuarios where email = p_email), p_email)
$$;

create or replace function public._registrar(p_plano bigint, p_ativ bigint, p_tipo text, p_texto text) returns void
language sql security definer set search_path = public as $$
  insert into plano_registros (plano_id, atividade_id, autor_email, autor_nome, tipo, texto)
  values (p_plano, p_ativ, meu_email(), _nome(meu_email()), p_tipo, p_texto);
$$;

create or replace function public._validar_atividade(p_desc text, p_urg text, p_prazo date) returns void
language plpgsql as $$
begin
  if coalesce(trim(p_desc), '') = '' then raise exception 'Descreva a atividade.'; end if;
  if p_urg not in ('Baixa','Média','Alta','Crítica') then raise exception 'Urgência inválida: %', p_urg; end if;
  if p_prazo is null then raise exception 'Informe o prazo da atividade.'; end if;
end $$;

-- Cria um plano com suas atividades (somente Célio e Tarso)
create or replace function public.criar_plano(p jsonb) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_resp text := lower(trim(p->>'responsavel_email')); a jsonb; n int := 0;
begin
  if not eh_gestor_planos() then raise exception 'Apenas Célio Neves e Tarso Lima podem criar planos de ação.'; end if;
  if not exists (select 1 from usuarios where email = v_resp and ativo and perfil = 'usuario') then
    raise exception 'Responsável inválido: o plano deve ser designado a um usuário ativo que não seja administrador.';
  end if;
  if v_resp = meu_email() then raise exception 'Escolha outro responsável para o plano.'; end if;
  if coalesce(trim(p->>'titulo'), '') = '' then raise exception 'Informe o título do plano.'; end if;
  if jsonb_array_length(coalesce(p->'atividades', '[]'::jsonb)) = 0 then raise exception 'Inclua pelo menos uma atividade.'; end if;

  insert into planos_acao (titulo, diagnostico, responsavel_email, responsavel_nome, criado_por, criado_por_nome, id_folhas, origem)
  values (trim(p->>'titulo'), p->>'diagnostico', v_resp, _nome(v_resp), meu_email(), _nome(meu_email()),
          coalesce((select array_agg(x::bigint) from jsonb_array_elements_text(coalesce(p->'id_folhas','[]'::jsonb)) x), '{}'),
          p->>'origem')
  returning id into v_id;

  for a in select * from jsonb_array_elements(p->'atividades') loop
    perform _validar_atividade(a->>'descricao', a->>'urgencia', (a->>'prazo')::date);
    n := n + 1;
    insert into plano_atividades (plano_id, ordem, descricao, urgencia, prazo)
    values (v_id, n, trim(a->>'descricao'), a->>'urgencia', (a->>'prazo')::date);
  end loop;

  perform _registrar(v_id, null, 'criacao', format('Plano criado e designado a %s com %s atividade(s).', _nome(v_resp), n));
  return v_id;
end $$;

-- Inclui uma atividade em um plano existente (gestores)
create or replace function public.adicionar_atividade(p_plano bigint, p_desc text, p_urg text, p_prazo date) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint; v_st text;
begin
  if not eh_gestor_planos() then raise exception 'Apenas Célio Neves e Tarso Lima podem incluir atividades.'; end if;
  select status into v_st from planos_acao where id = p_plano;
  if v_st is null then raise exception 'Plano não encontrado.'; end if;
  if v_st in ('Concluído','Cancelado') then raise exception 'Reabra o plano antes de incluir atividades.'; end if;
  perform _validar_atividade(p_desc, p_urg, p_prazo);
  insert into plano_atividades (plano_id, ordem, descricao, urgencia, prazo)
  values (p_plano, coalesce((select max(ordem) from plano_atividades where plano_id = p_plano), 0) + 1, trim(p_desc), p_urg, p_prazo)
  returning id into v_id;
  update planos_acao set atualizado_em = now(), status = case when status = 'Aguardando validação' then 'Em andamento' else status end where id = p_plano;
  perform _registrar(p_plano, v_id, 'edicao', format('Nova atividade: "%s" · urgência %s · prazo %s.', trim(p_desc), p_urg, to_char(p_prazo, 'DD/MM/YYYY')));
  return v_id;
end $$;

-- Altera urgência, prazo ou descrição de uma atividade (gestores)
create or replace function public.editar_atividade(p_id bigint, p_desc text, p_urg text, p_prazo date, p_motivo text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a plano_atividades%rowtype; v_mud text := '';
begin
  if not eh_gestor_planos() then raise exception 'Apenas Célio Neves e Tarso Lima podem alterar urgência e prazo.'; end if;
  select * into a from plano_atividades where id = p_id;
  if not found then raise exception 'Atividade não encontrada.'; end if;
  perform _validar_atividade(p_desc, p_urg, p_prazo);
  if a.urgencia is distinct from p_urg then v_mud := v_mud || format(' urgência %s → %s;', a.urgencia, p_urg); end if;
  if a.prazo is distinct from p_prazo then v_mud := v_mud || format(' prazo %s → %s;', to_char(a.prazo,'DD/MM/YYYY'), to_char(p_prazo,'DD/MM/YYYY')); end if;
  if a.descricao is distinct from trim(p_desc) then v_mud := v_mud || ' descrição alterada;'; end if;
  if v_mud = '' then return; end if;
  update plano_atividades set descricao = trim(p_desc), urgencia = p_urg, prazo = p_prazo, atualizado_em = now() where id = p_id;
  update planos_acao set atualizado_em = now() where id = a.plano_id;
  perform _registrar(a.plano_id, p_id, 'edicao', format('Atividade "%s":%s%s', a.descricao, v_mud, coalesce(' Motivo: ' || nullif(trim(p_motivo), ''), '')));
end $$;

-- Atualiza o andamento de uma atividade (responsável do plano ou gestores)
create or replace function public.atualizar_atividade(p_id bigint, p_status text, p_comentario text default null) returns text
language plpgsql security definer set search_path = public as $$
declare a plano_atividades%rowtype; p planos_acao%rowtype; v_abertas int; v_novo_status_plano text;
begin
  select * into a from plano_atividades where id = p_id;
  if not found then raise exception 'Atividade não encontrada.'; end if;
  select * into p from planos_acao where id = a.plano_id;
  if not (p.responsavel_email = meu_email() or eh_gestor_planos()) then
    raise exception 'Somente o responsável pelo plano pode atualizar esta atividade.';
  end if;
  if p.status in ('Concluído','Cancelado') then raise exception 'Este plano está encerrado.'; end if;
  if p_status not in ('Pendente','Em andamento','Concluída','Cancelada') then raise exception 'Status inválido.'; end if;
  if p_status = 'Cancelada' and not eh_gestor_planos() then raise exception 'Somente o gestor pode cancelar uma atividade.'; end if;
  if p_status = 'Concluída' and coalesce(trim(p_comentario), '') = '' then
    raise exception 'Descreva o que foi feito para concluir a atividade.';
  end if;

  update plano_atividades set status = p_status, atualizado_em = now(),
         concluida_em = case when p_status = 'Concluída' then now() else null end
   where id = p_id;

  perform _registrar(p.id, p_id, 'status', format('Atividade "%s": %s → %s.%s', a.descricao, a.status, p_status,
                     coalesce(' ' || nullif(trim(p_comentario), ''), '')));

  -- status do plano acompanha as atividades
  select count(*) into v_abertas from plano_atividades where plano_id = p.id and status in ('Pendente','Em andamento');
  v_novo_status_plano := case when v_abertas = 0 then 'Aguardando validação'
                              when p.status in ('Aberto','Aguardando validação') then 'Em andamento'
                              else p.status end;
  if v_novo_status_plano <> p.status then
    update planos_acao set status = v_novo_status_plano, atualizado_em = now() where id = p.id;
    perform _registrar(p.id, null, 'status', format('Plano: %s → %s.', p.status, v_novo_status_plano));
  else
    update planos_acao set atualizado_em = now() where id = p.id;
  end if;
  return v_novo_status_plano;
end $$;

-- Encerra, cancela ou reabre o plano (gestores)
create or replace function public.alterar_status_plano(p_plano bigint, p_status text, p_comentario text default null) returns void
language plpgsql security definer set search_path = public as $$
declare v_ant text;
begin
  if not eh_gestor_planos() then raise exception 'Apenas Célio Neves e Tarso Lima podem encerrar ou reabrir planos.'; end if;
  if p_status not in ('Em andamento','Concluído','Cancelado') then raise exception 'Status inválido.'; end if;
  select status into v_ant from planos_acao where id = p_plano;
  if v_ant is null then raise exception 'Plano não encontrado.'; end if;
  update planos_acao set status = p_status, atualizado_em = now() where id = p_plano;
  perform _registrar(p_plano, null, 'status', format('Plano: %s → %s.%s', v_ant, p_status, coalesce(' ' || nullif(trim(p_comentario), ''), '')));
end $$;

-- Comentário no plano (responsável ou gestores)
create or replace function public.comentar_plano(p_plano bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(trim(p_texto), '') = '' then raise exception 'Escreva o comentário.'; end if;
  if not (eh_gestor_planos() or exists (select 1 from planos_acao where id = p_plano and responsavel_email = meu_email())) then
    raise exception 'Sem permissão para comentar neste plano.';
  end if;
  perform _registrar(p_plano, null, 'comentario', trim(p_texto));
  update planos_acao set atualizado_em = now() where id = p_plano;
end $$;

-- Registra que uma notificação foi enviada (e-mail automático ou Outlook)
create or replace function public.registrar_notificacao(p_plano bigint, p_para text, p_meio text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not pode_ver_plano(p_plano) or is_admin() and not eh_gestor_planos() then raise exception 'Sem permissão.'; end if;
  perform _registrar(p_plano, null, 'notificacao', format('Notificação enviada para %s (%s).', _nome(lower(p_para)), p_meio));
end $$;

revoke all on function public.criar_plano(jsonb) from public, anon;
revoke all on function public.adicionar_atividade(bigint, text, text, date) from public, anon;
revoke all on function public.editar_atividade(bigint, text, text, date, text) from public, anon;
revoke all on function public.atualizar_atividade(bigint, text, text) from public, anon;
revoke all on function public.alterar_status_plano(bigint, text, text) from public, anon;
revoke all on function public.comentar_plano(bigint, text) from public, anon;
revoke all on function public.registrar_notificacao(bigint, text, text) from public, anon;
revoke all on function public._registrar(bigint, bigint, text, text) from public, anon, authenticated;
grant execute on function public.criar_plano(jsonb) to authenticated;
grant execute on function public.adicionar_atividade(bigint, text, text, date) to authenticated;
grant execute on function public.editar_atividade(bigint, text, text, date, text) to authenticated;
grant execute on function public.atualizar_atividade(bigint, text, text) to authenticated;
grant execute on function public.alterar_status_plano(bigint, text, text) to authenticated;
grant execute on function public.comentar_plano(bigint, text) to authenticated;
grant execute on function public.registrar_notificacao(bigint, text, text) to authenticated;
grant select on public.planos_acao, public.plano_atividades, public.plano_registros to authenticated;
grant usage on sequence public.planos_acao_id_seq, public.plano_atividades_id_seq, public.plano_registros_id_seq to authenticated;
