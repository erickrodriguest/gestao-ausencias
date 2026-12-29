-- Atualização 14: Relação de Colaboradores (Fluig) carregada toda semana.
-- Guarda só RE, nome, UT, situação, admissão e demissão (sem CPF, salário, endereço ou telefone).
-- Corrige nomes cortados (30 caracteres do ponto) e registra transferências de UT.

create table if not exists colaboradores_rh (
  id_contratado bigint primary key,          -- código da coligada + RE (6 dígitos)
  coligada      int not null,
  re            text not null,
  nome          text not null,
  cod_secao     text,
  id_folha      bigint,
  situacao      text,
  admissao      date,
  demissao      date,
  ativo         boolean not null default true,
  visto_em      timestamptz,
  atualizado_em timestamptz not null default now()
);
create index if not exists colaboradores_rh_folha_idx on colaboradores_rh (id_folha);

create table if not exists colaboradores_transferencias (
  id            bigserial primary key,
  id_contratado bigint not null,
  nome          text,
  de_id_folha   bigint,
  para_id_folha bigint,
  detectado_em  timestamptz not null default now()
);

create table if not exists colaboradores_cargas (
  id               bigserial primary key,
  iniciado_em      timestamptz not null default now(),
  finalizado_em    timestamptz,
  linhas           int default 0,
  novos            int default 0,
  transferidos     int default 0,
  desligados       int default 0,
  nomes_corrigidos int default 0
);

alter table colaboradores_rh enable row level security;
alter table colaboradores_transferencias enable row level security;
alter table colaboradores_cargas enable row level security;

drop policy if exists le_admin on colaboradores_cargas;
create policy le_admin on colaboradores_cargas for select to authenticated
  using (exists (select 1 from usuarios u where u.email = auth.jwt()->>'email' and u.perfil = 'admin' and u.ativo));
drop policy if exists le_admin on colaboradores_transferencias;
create policy le_admin on colaboradores_transferencias for select to authenticated
  using (exists (select 1 from usuarios u where u.email = auth.jwt()->>'email' and u.perfil = 'admin' and u.ativo));

create or replace function _id_folha_da_secao(p text) returns bigint
language sql immutable as $$
  select nullif(regexp_replace(regexp_replace(coalesce(p,''), '^\d+\.', ''), '\D', '', 'g'), '')::bigint
$$;

create or replace function _data_br(p text) returns date
language sql immutable as $$
  select case when p ~ '^\d{2}/\d{2}/\d{4}' then to_date(left(p,10), 'DD/MM/YYYY') end
$$;

-- Nome completo: troca o nome cortado quando o nome da relação começa com ele.
create or replace function _nome_completo(p_id bigint, p_nome text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select r.nome from colaboradores_rh r
                    where r.id_contratado = p_id
                      and length(r.nome) > length(coalesce(p_nome,''))
                      and _norm_nome(r.nome) like _norm_nome(coalesce(p_nome,'')) || '%'), p_nome)
$$;

create or replace function _trg_nome_completo() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.id_contratado is not null and length(coalesce(new.nome,'')) >= 25 then
    new.nome := _nome_completo(new.id_contratado, new.nome);
  end if;
  return new;
end $$;

drop trigger if exists nome_completo on ocorrencias;
create trigger nome_completo before insert or update of nome on ocorrencias
  for each row execute function _trg_nome_completo();
drop trigger if exists nome_completo on horas_base;
create trigger nome_completo before insert or update of nome on horas_base
  for each row execute function _trg_nome_completo();
drop trigger if exists nome_completo on medidas_notificacoes;
create trigger nome_completo before insert or update of nome on medidas_notificacoes
  for each row execute function _trg_nome_completo();
drop trigger if exists nome_completo on medidas_biblioteca;
create trigger nome_completo before insert or update of nome on medidas_biblioteca
  for each row execute function _trg_nome_completo();

create or replace function carga_colaboradores_iniciar() returns bigint
language sql security definer set search_path = public as $$
  insert into colaboradores_cargas default values returning id
$$;

-- p: [{id_contratado, coligada, re, nome, cod_secao, situacao, admissao, demissao}]
create or replace function carga_colaboradores_lote(p_carga bigint, p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int; v_novos int; v_transf int;
begin
  drop table if exists _cl;
  create temp table _cl on commit drop as
  select distinct on ((x->>'id_contratado')::bigint)
         (x->>'id_contratado')::bigint id_contratado,
         (x->>'coligada')::int coligada,
         lpad(x->>'re', 6, '0') re,
         upper(trim(x->>'nome')) nome,
         x->>'cod_secao' cod_secao,
         _id_folha_da_secao(x->>'cod_secao') id_folha,
         nullif(trim(x->>'situacao'),'') situacao,
         _data_br(x->>'admissao') admissao,
         _data_br(x->>'demissao') demissao
    from jsonb_array_elements(p) x
   where coalesce(x->>'id_contratado','') ~ '^\d+$' and coalesce(trim(x->>'nome'),'') <> '';

  select count(*) into v_novos from _cl c where not exists (select 1 from colaboradores_rh r where r.id_contratado = c.id_contratado);

  insert into colaboradores_transferencias (id_contratado, nome, de_id_folha, para_id_folha)
  select c.id_contratado, c.nome, r.id_folha, c.id_folha
    from _cl c join colaboradores_rh r using (id_contratado)
   where r.id_folha is not null and c.id_folha is not null and r.id_folha <> c.id_folha;
  get diagnostics v_transf = row_count;

  insert into colaboradores_rh as r (id_contratado, coligada, re, nome, cod_secao, id_folha, situacao, admissao, demissao, ativo, visto_em, atualizado_em)
  select id_contratado, coligada, re, nome, cod_secao, id_folha, situacao, admissao, demissao, true, now(), now() from _cl
  on conflict (id_contratado) do update set
    coligada = excluded.coligada, re = excluded.re, nome = excluded.nome, cod_secao = excluded.cod_secao,
    id_folha = excluded.id_folha, situacao = excluded.situacao, admissao = excluded.admissao,
    demissao = excluded.demissao, ativo = true, visto_em = now(), atualizado_em = now();
  get diagnostics v_n = row_count;

  update colaboradores_cargas set linhas = linhas + v_n, novos = novos + v_novos, transferidos = transferidos + v_transf
   where id = p_carga;
  return v_n;
end $$;

create or replace function carga_colaboradores_finalizar(p_carga bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_ini timestamptz; v_linhas int; v_desl int := 0; v_nomes int := 0; v_k int;
begin
  select iniciado_em, linhas into v_ini, v_linhas from colaboradores_cargas where id = p_carga;
  if v_ini is null then raise exception 'Carga % não encontrada', p_carga; end if;

  -- Só marca quem sumiu da relação se a carga veio completa (evita apagar meio cadastro numa falha).
  if v_linhas >= 0.8 * (select count(*) from colaboradores_rh where ativo) then
    update colaboradores_rh set ativo = false, atualizado_em = now()
     where ativo and (visto_em is null or visto_em < v_ini);
    get diagnostics v_desl = row_count;
  end if;

  update ocorrencias t set nome = r.nome from colaboradores_rh r
   where r.id_contratado = t.id_contratado and length(r.nome) > length(t.nome) and length(t.nome) >= 25
     and _norm_nome(r.nome) like _norm_nome(t.nome) || '%';
  get diagnostics v_k = row_count; v_nomes := v_nomes + v_k;
  update horas_base t set nome = r.nome from colaboradores_rh r
   where r.id_contratado = t.id_contratado and length(r.nome) > length(t.nome) and length(t.nome) >= 25
     and _norm_nome(r.nome) like _norm_nome(t.nome) || '%';
  get diagnostics v_k = row_count; v_nomes := v_nomes + v_k;
  update medidas_notificacoes t set nome = r.nome from colaboradores_rh r
   where r.id_contratado = t.id_contratado and length(r.nome) > length(t.nome) and length(t.nome) >= 25
     and _norm_nome(r.nome) like _norm_nome(t.nome) || '%';
  get diagnostics v_k = row_count; v_nomes := v_nomes + v_k;
  update medidas_biblioteca t set nome = r.nome from colaboradores_rh r
   where r.id_contratado = t.id_contratado and length(r.nome) > length(t.nome) and length(t.nome) >= 25
     and _norm_nome(r.nome) like _norm_nome(t.nome) || '%';
  get diagnostics v_k = row_count; v_nomes := v_nomes + v_k;

  update colaboradores_cargas set finalizado_em = now(), desligados = v_desl, nomes_corrigidos = v_nomes where id = p_carga;
  return (select to_jsonb(c) from colaboradores_cargas c where id = p_carga);
end $$;

revoke all on function carga_colaboradores_iniciar() from public, anon, authenticated;
revoke all on function carga_colaboradores_lote(bigint, jsonb) from public, anon, authenticated;
revoke all on function carga_colaboradores_finalizar(bigint) from public, anon, authenticated;
revoke all on function _nome_completo(bigint, text) from public, anon, authenticated;

-- 22b: funções chamadas pelo site (somente administradores)
create or replace function relacao_colaboradores_iniciar() returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores importam a relação de colaboradores'; end if;
  return carga_colaboradores_iniciar();
end $$;
create or replace function relacao_colaboradores_lote(p_carga bigint, p jsonb) returns int
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores importam a relação de colaboradores'; end if;
  if jsonb_array_length(coalesce(p, '[]')) > 600 then raise exception 'Lote grande demais'; end if;
  return carga_colaboradores_lote(p_carga, p);
end $$;
create or replace function relacao_colaboradores_finalizar(p_carga bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Somente administradores importam a relação de colaboradores'; end if;
  return carga_colaboradores_finalizar(p_carga);
end $$;
-- relacao_colaboradores_status(): última carga, ativos e transferências recentes (só admin)
