-- =====================================================================
-- ATUALIZAÇÃO 4 · Atestados (Manserv Med) + relatório APDATA x SIG
-- ---------------------------------------------------------------------
-- • SÓ ACRESCENTA: não apaga tabelas, ocorrências, planos nem usuários.
-- • Pode ser executado mais de uma vez sem problema.
-- • Execute no Supabase: SQL Editor → New query → colar → Run
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Atestados enviados pelo Manserv Med
--    chave = CPF | envio | consulta | término | médico, CRM e CID lidos
--    (sem o status: reimportar ATUALIZA o status do mesmo atestado)
-- ---------------------------------------------------------------------
create table if not exists public.atestados_med (
  chave             text primary key,
  cpf               text not null,
  paciente          text,
  id_folha          bigint not null,
  nome_ut           text,
  data_envio        date,
  data_consulta     date,
  data_termino      date,
  status            text not null,
  cid               text,          -- CID final (ajuste → usuário → leitura automática)
  medico            text,
  crm               text,
  dias_afastamento  numeric(6,1),  -- final (ajuste → usuário → leitura automática)
  tipo_documento    text,          -- ATESTADO MEDICO / ATESTADO MEDICO SUS
  auditoria         text,
  verificado_por    text,
  data_verificacao  timestamptz,
  qtd_envios        int not null default 1,  -- envios idênticos do mesmo atestado
  importacao_id     bigint references public.importacoes(id),
  versao            int not null default 1,
  criado_em         timestamptz not null default now(),
  atualizado_em     timestamptz not null default now()
);
create index if not exists atm_folha_idx on public.atestados_med (id_folha);
create index if not exists atm_cpf_idx   on public.atestados_med (cpf);

create table if not exists public.atestados_med_historico (
  id           bigserial primary key,
  chave        text not null,
  dados_antes  jsonb not null,
  alterado_por text,
  alterado_em  timestamptz not null default now()
);

-- Tratativas registradas pelos usuários (chamado aberto, encaminhamento ao INSS, ciência...)
create table if not exists public.atestado_tratativas (
  id          bigserial primary key,
  tipo        text not null check (tipo in ('chamado','afastamento','recusa','atencao','observacao')),
  referencia  text not null,      -- chave do atestado ou CPF do colaborador
  id_folha    bigint not null,
  protocolo   text,               -- número do chamado, protocolo do INSS etc.
  texto       text,
  autor_email text not null default lower(coalesce(auth.jwt()->>'email','')),
  autor_nome  text,
  criado_em   timestamptz not null default now()
);
create index if not exists trat_ref_idx on public.atestado_tratativas (referencia);

do $$
declare t text;
begin
  foreach t in array array['atestados_med','atestados_med_historico','atestado_tratativas'] loop
    execute format('drop trigger if exists %I on public.%I', 'no_delete_'||t, t);
    execute format('create trigger %I before delete on public.%I for each row execute function public.bloquear_exclusao()', 'no_delete_'||t, t);
    execute format('drop trigger if exists %I on public.%I', 'no_truncate_'||t, t);
    execute format('create trigger %I before truncate on public.%I for each statement execute function public.bloquear_exclusao()', 'no_truncate_'||t, t);
  end loop;
end $$;

-- Acesso: todos os usuários veem os atestados das UTs sob sua responsabilidade
alter table public.atestados_med           enable row level security;
alter table public.atestados_med_historico enable row level security;
alter table public.atestado_tratativas     enable row level security;

drop policy if exists atm_sel on public.atestados_med;
create policy atm_sel on public.atestados_med for select to authenticated using (pode_ver_folha(id_folha));
drop policy if exists atmh_sel on public.atestados_med_historico;
create policy atmh_sel on public.atestados_med_historico for select to authenticated using (is_admin());
drop policy if exists trat_sel on public.atestado_tratativas;
create policy trat_sel on public.atestado_tratativas for select to authenticated using (pode_ver_folha(id_folha));
grant select on public.atestados_med, public.atestados_med_historico, public.atestado_tratativas to authenticated;

-- ---------------------------------------------------------------------
-- 2. Importação do Manserv Med (somente administradores)
-- ---------------------------------------------------------------------
create or replace function public.importar_atestados(p_importacao bigint, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r jsonb; o atestados_med%rowtype; v_ins int := 0; v_upd int := 0; v_same int := 0;
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  for r in select * from jsonb_array_elements(p_linhas) loop
    insert into uts (id_folha, nome, status) values ((r->>'id_folha')::bigint, coalesce(r->>'nome_ut', 'UT ' || (r->>'id_folha')), 'NÃO MAPEADA')
    on conflict (id_folha) do nothing;
    select * into o from atestados_med where chave = r->>'chave';
    if not found then
      insert into atestados_med (chave, cpf, paciente, id_folha, nome_ut, data_envio, data_consulta, data_termino, status, cid, medico, crm,
        dias_afastamento, tipo_documento, auditoria, verificado_por, data_verificacao, qtd_envios, importacao_id)
      values (r->>'chave', r->>'cpf', r->>'paciente', (r->>'id_folha')::bigint, r->>'nome_ut', (r->>'data_envio')::date, (r->>'data_consulta')::date,
        (r->>'data_termino')::date, r->>'status', r->>'cid', r->>'medico', r->>'crm', (r->>'dias_afastamento')::numeric, r->>'tipo_documento',
        r->>'auditoria', r->>'verificado_por', (r->>'data_verificacao')::timestamptz, coalesce((r->>'qtd_envios')::int, 1), p_importacao);
      v_ins := v_ins + 1;
    elsif o.status is distinct from r->>'status' or o.cid is distinct from r->>'cid'
       or o.dias_afastamento is distinct from (r->>'dias_afastamento')::numeric
       or o.verificado_por is distinct from r->>'verificado_por' or o.qtd_envios is distinct from coalesce((r->>'qtd_envios')::int, 1) then
      insert into atestados_med_historico (chave, dados_antes, alterado_por) values (o.chave, to_jsonb(o), meu_email());
      update atestados_med set status = r->>'status', cid = coalesce(r->>'cid', cid), dias_afastamento = coalesce((r->>'dias_afastamento')::numeric, dias_afastamento),
        verificado_por = coalesce(r->>'verificado_por', verificado_por), data_verificacao = coalesce((r->>'data_verificacao')::timestamptz, data_verificacao),
        auditoria = coalesce(r->>'auditoria', auditoria), qtd_envios = greatest(qtd_envios, coalesce((r->>'qtd_envios')::int, 1)),
        importacao_id = p_importacao, versao = versao + 1, atualizado_em = now()
      where chave = o.chave;
      v_upd := v_upd + 1;
    else
      v_same := v_same + 1;
    end if;
  end loop;
  update importacoes set inseridas = inseridas + v_ins, atualizadas = atualizadas + v_upd, sem_alteracao = sem_alteracao + v_same where id = p_importacao;
  return jsonb_build_object('inseridas', v_ins, 'atualizadas', v_upd, 'sem_alteracao', v_same);
end $$;

-- ---------------------------------------------------------------------
-- 3. APDATA x SIG: inclusões que NÃO substituem registros existentes
--    (faltas de dia inteiro e base de horas só entram se ainda não houver
--     registro do mesmo colaborador no mesmo dia)
-- ---------------------------------------------------------------------
create or replace function public.complementar_ocorrencias(p_importacao bigint, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tot int; v_ins int;
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  insert into uts (id_folha, nome, status)
  select distinct (x->>'id_folha')::bigint, coalesce(x->>'folha', 'UT'), 'NÃO MAPEADA' from jsonb_array_elements(p_linhas) x
  on conflict (id_folha) do nothing;
  select count(*) into v_tot from jsonb_array_elements(p_linhas);
  insert into ocorrencias (chave, id_folha, folha, id_contratado, nome, data, competencia, categoria, evento, justificativa, horas, importacao_id)
  select x->>'chave', (x->>'id_folha')::bigint, x->>'folha', (x->>'id_contratado')::bigint, x->>'nome', (x->>'data')::date,
         competencia_de((x->>'data')::date), x->>'categoria', x->>'evento', nullif(x->>'justificativa', ''), coalesce((x->>'horas')::numeric, 0), p_importacao
  from jsonb_array_elements(p_linhas) x
  on conflict (chave) do nothing;
  get diagnostics v_ins = row_count;
  update importacoes set inseridas = inseridas + v_ins, sem_alteracao = sem_alteracao + (v_tot - v_ins) where id = p_importacao;
  return jsonb_build_object('inseridas', v_ins, 'atualizadas', 0, 'sem_alteracao', v_tot - v_ins);
end $$;

create or replace function public.complementar_horas(p_importacao bigint, p_linhas jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_tot int; v_ins int;
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  insert into uts (id_folha, nome, status)
  select distinct (x->>'id_folha')::bigint, coalesce(x->>'folha', 'UT'), 'NÃO MAPEADA' from jsonb_array_elements(p_linhas) x
  on conflict (id_folha) do nothing;
  select count(*) into v_tot from jsonb_array_elements(p_linhas);
  insert into horas_base (id_folha, id_contratado, data, competencia, folha, nome, horas_trabalhadas, horas_efetivas, importacao_id)
  select (x->>'id_folha')::bigint, (x->>'id_contratado')::bigint, (x->>'data')::date, competencia_de((x->>'data')::date),
         x->>'folha', x->>'nome', coalesce((x->>'horas_trabalhadas')::numeric, 0), coalesce((x->>'horas_efetivas')::numeric, 0), p_importacao
  from jsonb_array_elements(p_linhas) x
  on conflict (id_folha, id_contratado, data) do nothing;
  get diagnostics v_ins = row_count;
  update importacoes set inseridas = inseridas + v_ins, sem_alteracao = sem_alteracao + (v_tot - v_ins) where id = p_importacao;
  return jsonb_build_object('inseridas', v_ins, 'atualizadas', 0, 'sem_alteracao', v_tot - v_ins);
end $$;

-- ---------------------------------------------------------------------
-- 4. Tratativas (qualquer usuário ativo, nas UTs que ele enxerga)
-- ---------------------------------------------------------------------
create or replace function public.registrar_tratativa(p_tipo text, p_referencia text, p_folha bigint, p_protocolo text, p_texto text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not email_autorizado(meu_email()) then raise exception 'Usuário não autorizado.'; end if;
  if not pode_ver_folha(p_folha) then raise exception 'Você não tem acesso a esta UT.'; end if;
  if p_tipo = 'chamado' and coalesce(trim(p_protocolo), '') = '' then raise exception 'Informe o número do chamado.'; end if;
  if coalesce(trim(p_protocolo), '') = '' and coalesce(trim(p_texto), '') = '' then raise exception 'Descreva a tratativa.'; end if;
  insert into atestado_tratativas (tipo, referencia, id_folha, protocolo, texto, autor_email, autor_nome)
  values (p_tipo, p_referencia, p_folha, nullif(trim(p_protocolo), ''), nullif(trim(p_texto), ''), meu_email(), _nome(meu_email()))
  returning id into v_id;
  return v_id;
end $$;

revoke all on function public.importar_atestados(bigint, jsonb) from public, anon;
revoke all on function public.complementar_ocorrencias(bigint, jsonb) from public, anon;
revoke all on function public.complementar_horas(bigint, jsonb) from public, anon;
revoke all on function public.registrar_tratativa(text, text, bigint, text, text) from public, anon;
grant execute on function public.importar_atestados(bigint, jsonb) to authenticated;
grant execute on function public.complementar_ocorrencias(bigint, jsonb) to authenticated;
grant execute on function public.complementar_horas(bigint, jsonb) to authenticated;
grant execute on function public.registrar_tratativa(text, text, bigint, text, text) to authenticated;
grant usage on sequence public.atestados_med_historico_id_seq, public.atestado_tratativas_id_seq to authenticated;
