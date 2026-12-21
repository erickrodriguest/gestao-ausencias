-- =====================================================================
-- Gestão de Ausências – Manserv
-- Estrutura do banco (Supabase / PostgreSQL)
-- Execute este arquivo UMA vez no SQL Editor do Supabase, depois o 02_seed.sql
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Tabelas
-- ---------------------------------------------------------------------

-- Usuários autorizados (somente estes e-mails conseguem criar conta)
create table if not exists public.usuarios (
  email         text primary key check (email = lower(email)),
  nome          text not null,
  perfil        text not null check (perfil in ('admin','usuario')),
  acesso_geral  boolean not null default false,       -- vê todas as UTs
  aliases       text[] not null default '{}',          -- nomes como aparecem na planilha de UTs (GEOP/COORDENADOR)
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now()
);

-- Unidades de Trabalho (UT). id_folha = "Id Folha" dos relatórios de ponto
create table if not exists public.uts (
  id_folha        bigint primary key,
  codigo_ut       text,
  nome            text not null,
  coligada        text,
  status          text,
  geop            text,
  coordenador     text,
  supervisor      text,
  administrativo  text,
  atualizado_em   timestamptz not null default now()
);

-- Quais UTs cada usuário enxerga (para quem não tem acesso geral)
create table if not exists public.usuario_uts (
  email     text   not null references public.usuarios(email),
  id_folha  bigint not null references public.uts(id_folha),
  ativo     boolean not null default true,
  origem    text not null default 'planilha',   -- planilha | manual
  atualizado_em timestamptz not null default now(),
  primary key (email, id_folha)
);

-- Registro de cada importação de relatório
create table if not exists public.importacoes (
  id             bigserial primary key,
  arquivo        text,
  tipo           text,           -- ocorrencias | horas_trabalhadas | uts
  linhas         int,
  inseridas      int default 0,
  atualizadas    int default 0,
  sem_alteracao  int default 0,
  periodo_ini    date,
  periodo_fim    date,
  importado_por  text not null default lower(coalesce(auth.jwt()->>'email','')),
  importado_em   timestamptz not null default now()
);

-- Ocorrências de ausência (faltas, atestados, atrasos, saídas antecipadas...)
-- chave = id_folha|id_contratado|data|grupo  → reimportar ATUALIZA, nunca duplica
create table if not exists public.ocorrencias (
  chave                   text primary key,
  id_folha                bigint not null,
  folha                   text,
  id_contratado           bigint not null,
  nome                    text,
  data                    date not null,
  competencia             date not null,       -- 1º dia do mês de competência (período 16 → 15)
  categoria               text not null,       -- Falta injustificada | Falta compensada (BH) | Atestado médico | Atraso | Saída antecipada | Outras ausências
  evento                  text,
  justificativa           text,
  justificativa_descrita  text,
  horas                   numeric(8,2) not null default 0,
  horario                 text,
  tipo_dia                text,
  status_ponto            text,
  regularizado_por        text,
  importacao_id           bigint references public.importacoes(id),
  versao                  int not null default 1,
  criado_em               timestamptz not null default now(),
  atualizado_em           timestamptz not null default now()
);
create index if not exists ocorrencias_folha_idx on public.ocorrencias (id_folha);
create index if not exists ocorrencias_comp_idx  on public.ocorrencias (competencia);
create index if not exists ocorrencias_contr_idx on public.ocorrencias (id_contratado);

-- Toda alteração guarda a versão anterior (nada se perde)
create table if not exists public.ocorrencias_historico (
  id            bigserial primary key,
  chave         text not null,
  dados_antes   jsonb not null,
  alterado_por  text,
  alterado_em   timestamptz not null default now()
);

-- Horas trabalhadas por dia (base de comparação para o índice de absenteísmo)
create table if not exists public.horas_base (
  id_folha           bigint not null,
  id_contratado      bigint not null,
  data               date not null,
  competencia        date not null,
  folha              text,
  nome               text,
  horas_trabalhadas  numeric(8,2) not null default 0,
  horas_efetivas     numeric(8,2) not null default 0,
  importacao_id      bigint references public.importacoes(id),
  atualizado_em      timestamptz not null default now(),
  primary key (id_folha, id_contratado, data)
);
create index if not exists horas_base_comp_idx on public.horas_base (competencia);

-- Dúvidas enviadas ao assistente
create table if not exists public.duvidas (
  id         bigserial primary key,
  email      text not null default lower(coalesce(auth.jwt()->>'email','')),
  pergunta   text not null,
  resposta   text,
  fonte      text,
  criado_em  timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- 2. Funções auxiliares de permissão
-- ---------------------------------------------------------------------
create or replace function public.meu_email() returns text
language sql stable as $$ select lower(coalesce(auth.jwt()->>'email','')) $$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and perfil = 'admin' and ativo)
$$;

create or replace function public.tem_acesso_geral() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and (perfil = 'admin' or acesso_geral))
$$;

create or replace function public.pode_ver_folha(p_folha bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select public.tem_acesso_geral()
      or exists (select 1 from usuario_uts uu join usuarios u on u.email = uu.email
                 where uu.email = meu_email() and uu.id_folha = p_folha and uu.ativo and u.ativo)
$$;

-- Usado na tela de "Primeiro acesso" (antes do login)
create or replace function public.email_autorizado(p_email text) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = lower(trim(p_email)) and ativo)
$$;

-- Perfil do usuário logado
create or replace function public.meu_perfil() returns json
language sql stable security definer set search_path = public as $$
  select row_to_json(x) from (
    select email, nome, perfil, acesso_geral, ativo from usuarios where email = meu_email()
  ) x
$$;

-- Competência: período de 16 a 15 → mês do dia 15 (ex.: 16/11 a 15/12 = 12/2026)
create or replace function public.competencia_de(p_data date) returns date
language sql immutable as $$
  select (date_trunc('month', p_data) + case when extract(day from p_data) >= 16 then interval '1 month' else interval '0' end)::date
$$;

-- ---------------------------------------------------------------------
-- 3. Bloqueio de exclusão (requisito: nenhum dado pode ser excluído)
-- ---------------------------------------------------------------------
create or replace function public.bloquear_exclusao() returns trigger
language plpgsql as $$
begin
  raise exception 'Exclusão não permitida: os dados desta plataforma só podem ser incluídos ou atualizados.';
end $$;

do $$
declare t text;
begin
  foreach t in array array['usuarios','uts','usuario_uts','importacoes','ocorrencias','ocorrencias_historico','horas_base','duvidas'] loop
    execute format('drop trigger if exists %I on public.%I', 'no_delete_'||t, t);
    execute format('create trigger %I before delete on public.%I for each row execute function public.bloquear_exclusao()', 'no_delete_'||t, t);
    execute format('drop trigger if exists %I on public.%I', 'no_truncate_'||t, t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.bloquear_exclusao()', 'no_truncate_'||t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------
-- 4. Cadastro restrito aos e-mails autorizados
-- ---------------------------------------------------------------------
create or replace function public.validar_cadastro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from public.usuarios where email = lower(new.email) and ativo) then
    raise exception 'E-mail não autorizado para esta plataforma.';
  end if;
  return new;
end $$;

drop trigger if exists validar_cadastro on auth.users;
create trigger validar_cadastro before insert on auth.users
  for each row execute function public.validar_cadastro();

-- ---------------------------------------------------------------------
-- 5. Segurança por linha (RLS)
-- ---------------------------------------------------------------------
alter table public.usuarios              enable row level security;
alter table public.uts                   enable row level security;
alter table public.usuario_uts           enable row level security;
alter table public.importacoes           enable row level security;
alter table public.ocorrencias           enable row level security;
alter table public.ocorrencias_historico enable row level security;
alter table public.horas_base            enable row level security;
alter table public.duvidas               enable row level security;

-- usuarios
drop policy if exists usuarios_sel on public.usuarios;
create policy usuarios_sel on public.usuarios for select to authenticated using (email = meu_email() or is_admin());
drop policy if exists usuarios_ins on public.usuarios;
create policy usuarios_ins on public.usuarios for insert to authenticated with check (is_admin());
drop policy if exists usuarios_upd on public.usuarios;
create policy usuarios_upd on public.usuarios for update to authenticated using (is_admin()) with check (is_admin());

-- uts
drop policy if exists uts_sel on public.uts;
create policy uts_sel on public.uts for select to authenticated using (pode_ver_folha(id_folha));
drop policy if exists uts_ins on public.uts;
create policy uts_ins on public.uts for insert to authenticated with check (is_admin());
drop policy if exists uts_upd on public.uts;
create policy uts_upd on public.uts for update to authenticated using (is_admin()) with check (is_admin());

-- usuario_uts
drop policy if exists uu_sel on public.usuario_uts;
create policy uu_sel on public.usuario_uts for select to authenticated using (email = meu_email() or is_admin());
drop policy if exists uu_ins on public.usuario_uts;
create policy uu_ins on public.usuario_uts for insert to authenticated with check (is_admin());
drop policy if exists uu_upd on public.usuario_uts;
create policy uu_upd on public.usuario_uts for update to authenticated using (is_admin()) with check (is_admin());

-- importacoes
drop policy if exists imp_sel on public.importacoes;
create policy imp_sel on public.importacoes for select to authenticated using (true);
drop policy if exists imp_ins on public.importacoes;
create policy imp_ins on public.importacoes for insert to authenticated with check (is_admin());
drop policy if exists imp_upd on public.importacoes;
create policy imp_upd on public.importacoes for update to authenticated using (is_admin()) with check (is_admin());

-- ocorrencias
drop policy if exists oc_sel on public.ocorrencias;
create policy oc_sel on public.ocorrencias for select to authenticated using (pode_ver_folha(id_folha));
drop policy if exists oc_ins on public.ocorrencias;
create policy oc_ins on public.ocorrencias for insert to authenticated with check (is_admin());
drop policy if exists oc_upd on public.ocorrencias;
create policy oc_upd on public.ocorrencias for update to authenticated using (is_admin()) with check (is_admin());

-- historico
drop policy if exists hist_sel on public.ocorrencias_historico;
create policy hist_sel on public.ocorrencias_historico for select to authenticated using (is_admin());

-- horas_base
drop policy if exists hb_sel on public.horas_base;
create policy hb_sel on public.horas_base for select to authenticated using (pode_ver_folha(id_folha));
drop policy if exists hb_ins on public.horas_base;
create policy hb_ins on public.horas_base for insert to authenticated with check (is_admin());
drop policy if exists hb_upd on public.horas_base;
create policy hb_upd on public.horas_base for update to authenticated using (is_admin()) with check (is_admin());

-- duvidas
drop policy if exists duv_sel on public.duvidas;
create policy duv_sel on public.duvidas for select to authenticated using (email = meu_email() or is_admin());
drop policy if exists duv_ins on public.duvidas;
create policy duv_ins on public.duvidas for insert to authenticated with check (email = meu_email() and email_autorizado(meu_email()));

-- Horas trabalhadas agregadas por competência (respeita o RLS de horas_base)
create or replace view public.vw_horas_mensal with (security_invoker = true) as
  select id_folha, id_contratado, competencia,
         max(folha) as folha, max(nome) as nome,
         sum(horas_trabalhadas) as horas_trabalhadas,
         sum(horas_efetivas)    as horas_efetivas,
         count(*)               as dias
  from public.horas_base
  group by id_folha, id_contratado, competencia;

-- ---------------------------------------------------------------------
-- 6. Rotinas de importação (somente administradores)
-- ---------------------------------------------------------------------

-- Recria os vínculos usuário × UT a partir dos nomes GEOP/COORDENADOR.
-- Não remove vínculos manuais; apenas inclui/reativa os da planilha.
create or replace function public.recalcular_acessos() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null and not is_admin() then
    raise exception 'Apenas administradores podem alterar acessos.';
  end if;
  insert into usuario_uts (email, id_folha, origem)
  select u.email, t.id_folha, 'planilha'
  from usuarios u join uts t
    on upper(trim(coalesce(t.geop,''))) = any(u.aliases)
    or upper(trim(coalesce(t.coordenador,''))) = any(u.aliases)
  where not u.acesso_geral and u.perfil = 'usuario'
  on conflict (email, id_folha) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;

-- Importa/atualiza a relação de UTs
create or replace function public.importar_uts(p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; v_ins int := 0; v_upd int := 0; v_vinc int; v_novo boolean;
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    insert into uts (id_folha, codigo_ut, nome, coligada, status, geop, coordenador, supervisor, administrativo)
    values ((r->>'id_folha')::bigint, r->>'codigo_ut', r->>'nome', r->>'coligada', r->>'status',
            r->>'geop', r->>'coordenador', r->>'supervisor', r->>'administrativo')
    on conflict (id_folha) do update set
      codigo_ut = coalesce(excluded.codigo_ut, uts.codigo_ut),
      nome = coalesce(excluded.nome, uts.nome),
      coligada = coalesce(excluded.coligada, uts.coligada),
      status = coalesce(excluded.status, uts.status),
      geop = coalesce(excluded.geop, uts.geop),
      coordenador = coalesce(excluded.coordenador, uts.coordenador),
      supervisor = coalesce(excluded.supervisor, uts.supervisor),
      administrativo = coalesce(excluded.administrativo, uts.administrativo),
      atualizado_em = now()
    returning (xmax = 0) into v_novo;
    if v_novo then v_ins := v_ins + 1; else v_upd := v_upd + 1; end if;
  end loop;
  v_vinc := recalcular_acessos();
  return jsonb_build_object('inseridas', v_ins, 'atualizadas', v_upd, 'novos_vinculos', v_vinc);
end $$;

-- Importa/atualiza ocorrências. Nunca exclui; ao alterar, guarda a versão anterior.
create or replace function public.importar_ocorrencias(p_importacao bigint, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  r jsonb; o ocorrencias%rowtype;
  v_ins int := 0; v_upd int := 0; v_same int := 0;
  n_cat text; n_evt text; n_jus text; n_jd text; n_h numeric;
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    -- garante que a UT exista (UTs fora da planilha ficam visíveis só para acesso geral)
    insert into uts (id_folha, nome, status) values ((r->>'id_folha')::bigint, coalesce(r->>'folha','UT '||(r->>'id_folha')), 'NÃO MAPEADA')
    on conflict (id_folha) do nothing;

    select * into o from ocorrencias where chave = r->>'chave';
    if not found then
      insert into ocorrencias (chave, id_folha, folha, id_contratado, nome, data, competencia, categoria, evento,
        justificativa, justificativa_descrita, horas, horario, tipo_dia, status_ponto, regularizado_por, importacao_id)
      values (r->>'chave', (r->>'id_folha')::bigint, r->>'folha', (r->>'id_contratado')::bigint, r->>'nome',
        (r->>'data')::date, competencia_de((r->>'data')::date), r->>'categoria', r->>'evento',
        nullif(r->>'justificativa',''), nullif(r->>'justificativa_descrita',''), coalesce((r->>'horas')::numeric,0),
        r->>'horario', r->>'tipo_dia', r->>'status_ponto', r->>'regularizado_por', p_importacao);
      v_ins := v_ins + 1;
    else
      n_cat := r->>'categoria';
      n_evt := coalesce(r->>'evento', o.evento);
      n_jus := coalesce(nullif(r->>'justificativa',''), o.justificativa);
      n_jd  := coalesce(nullif(r->>'justificativa_descrita',''), o.justificativa_descrita);
      n_h   := coalesce((r->>'horas')::numeric, o.horas);
      if n_cat is distinct from o.categoria or n_evt is distinct from o.evento or n_jus is distinct from o.justificativa
         or n_jd is distinct from o.justificativa_descrita or n_h is distinct from o.horas then
        insert into ocorrencias_historico (chave, dados_antes, alterado_por) values (o.chave, to_jsonb(o), meu_email());
        update ocorrencias set categoria = n_cat, evento = n_evt, justificativa = n_jus, justificativa_descrita = n_jd,
          horas = n_h,
          -- alguns relatórios truncam nomes em 30 caracteres: mantém sempre o mais completo
          nome  = case when length(coalesce(r->>'nome','')) > length(coalesce(nome,'')) then r->>'nome' else nome end,
          folha = case when length(coalesce(r->>'folha','')) > length(coalesce(folha,'')) then r->>'folha' else folha end,
          horario = coalesce(r->>'horario', horario), tipo_dia = coalesce(r->>'tipo_dia', tipo_dia),
          status_ponto = coalesce(r->>'status_ponto', status_ponto),
          regularizado_por = coalesce(r->>'regularizado_por', regularizado_por),
          importacao_id = p_importacao, versao = versao + 1, atualizado_em = now()
        where chave = o.chave;
        v_upd := v_upd + 1;
      else
        v_same := v_same + 1;
      end if;
    end if;
  end loop;
  update importacoes set inseridas = inseridas + v_ins, atualizadas = atualizadas + v_upd, sem_alteracao = sem_alteracao + v_same
  where id = p_importacao;
  return jsonb_build_object('inseridas', v_ins, 'atualizadas', v_upd, 'sem_alteracao', v_same);
end $$;

-- Importa/atualiza horas trabalhadas por dia
create or replace function public.importar_horas(p_importacao bigint, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ins int; v_tot int;
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  insert into uts (id_folha, nome, status)
  select distinct (x->>'id_folha')::bigint, coalesce(x->>'folha','UT'), 'NÃO MAPEADA' from jsonb_array_elements(p_linhas) x
  on conflict (id_folha) do nothing;

  select count(*) into v_tot from jsonb_array_elements(p_linhas);
  select count(*) into v_ins from jsonb_array_elements(p_linhas) x
   where not exists (select 1 from horas_base h where h.id_folha = (x->>'id_folha')::bigint
                     and h.id_contratado = (x->>'id_contratado')::bigint and h.data = (x->>'data')::date);

  insert into horas_base (id_folha, id_contratado, data, competencia, folha, nome, horas_trabalhadas, horas_efetivas, importacao_id)
  select (x->>'id_folha')::bigint, (x->>'id_contratado')::bigint, (x->>'data')::date, competencia_de((x->>'data')::date),
         x->>'folha', x->>'nome', coalesce((x->>'horas_trabalhadas')::numeric,0), coalesce((x->>'horas_efetivas')::numeric,0), p_importacao
  from jsonb_array_elements(p_linhas) x
  on conflict (id_folha, id_contratado, data) do update set
    horas_trabalhadas = excluded.horas_trabalhadas, horas_efetivas = excluded.horas_efetivas,
    folha = case when length(coalesce(excluded.folha,'')) > length(coalesce(horas_base.folha,'')) then excluded.folha else horas_base.folha end,
    nome  = case when length(coalesce(excluded.nome,''))  > length(coalesce(horas_base.nome,''))  then excluded.nome  else horas_base.nome  end,
    importacao_id = excluded.importacao_id, atualizado_em = now();

  update importacoes set inseridas = inseridas + v_ins, atualizadas = atualizadas + (v_tot - v_ins) where id = p_importacao;
  return jsonb_build_object('inseridas', v_ins, 'atualizadas', v_tot - v_ins, 'sem_alteracao', 0);
end $$;

-- Permissões de execução
revoke all on function public.importar_ocorrencias(bigint, jsonb) from public, anon;
revoke all on function public.importar_horas(bigint, jsonb) from public, anon;
revoke all on function public.importar_uts(jsonb) from public, anon;
revoke all on function public.recalcular_acessos() from public, anon;
grant execute on function public.importar_ocorrencias(bigint, jsonb) to authenticated;
grant execute on function public.importar_horas(bigint, jsonb) to authenticated;
grant execute on function public.importar_uts(jsonb) to authenticated;
grant execute on function public.recalcular_acessos() to authenticated;
grant execute on function public.email_autorizado(text) to anon, authenticated;
grant execute on function public.meu_perfil() to authenticated;
