-- =====================================================================
-- ATUALIZAÇÃO 8
--  1. Medidas pela MATRIZ DE CONSEQUÊNCIAS da Manserv (D-00348-0175.151)
--     Faltas injustificadas (desídia): 1ª A, 2ª B, 3ª B, 4ª C, 5ª D, 6ª E
--     A = advertência verbal · B = advertência escrita · C = suspensão de 1 dia
--     D = suspensão de 3 dias · E = justa causa (aprovada pelo Jurídico)
--     Abandono de emprego: 1º e 2º telegrama de convocação
--  2. Absenteísmo acumulado (informado pelo coordenador, conforme o SIG)
--  3. Etapa jurídica: chamado pendente → chamado aberto (nº) → JC aprovada / não aprovada
--  (a fila de e-mails pelo Gmail está no arquivo 13_fila_emails_gmail.sql)
-- Não apaga dados. Pode ser executado mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Novos campos
-- ---------------------------------------------------------------------
alter table public.medidas_notificacoes
  add column if not exists ocorrencia            int,
  add column if not exists medida_letra          text,
  add column if not exists absenteismo           numeric(5,2),
  add column if not exists medida_mais_severa    boolean not null default false,
  add column if not exists justificativa_severa  text,
  add column if not exists treinamento_reciclagem boolean,
  add column if not exists juridico_status       text,
  add column if not exists chamado_numero        text,
  add column if not exists chamado_em            timestamptz,
  add column if not exists jc_decisao_em         timestamptz,
  add column if not exists jc_obs                text;

alter table public.medidas_biblioteca
  add column if not exists ocorrencia     int,
  add column if not exists medida_letra   text,
  add column if not exists absenteismo    numeric(5,2),
  add column if not exists chamado_numero text,
  add column if not exists juridico_status text;

alter table public.medidas_notificacoes drop constraint if exists medidas_notificacoes_status_check;
alter table public.medidas_notificacoes add constraint medidas_notificacoes_status_check
  check (status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico', 'Concluída', 'Não aplicada'));
alter table public.medidas_notificacoes drop constraint if exists medidas_notificacoes_juridico_check;
alter table public.medidas_notificacoes add constraint medidas_notificacoes_juridico_check
  check (juridico_status is null or juridico_status in ('Chamado pendente', 'Aguardando parecer', 'JC aprovada', 'JC não aprovada'));

-- ---------------------------------------------------------------------
-- 2. Matriz de consequências
-- ---------------------------------------------------------------------
create or replace function public._matriz_faltas(p_ocorrencia int) returns table (letra text, medida text, dias int)
language sql immutable as $$
  select m.l, m.md, m.d from (values (1, 'A', 'Advertência verbal', null::int), (2, 'B', 'Advertência escrita', null), (3, 'B', 'Advertência escrita', null),
                        (4, 'C', 'Suspensão de 1 dia', 1), (5, 'D', 'Suspensão de 3 dias', 3), (6, 'E', 'Justa causa', null)) m(o, l, md, d)
  where m.o = p_ocorrencia
$$;

create or replace function public._letra_medida(p_medida text) returns text
language sql immutable as $$
  select case p_medida when 'Advertência verbal' then 'A' when 'Advertência escrita' then 'B' when 'Suspensão de 1 dia' then 'C'
                       when 'Suspensão de 3 dias' then 'D' when 'Justa causa' then 'E'
                       when '1º telegrama de convocação' then 'T1' when '2º telegrama de convocação' then 'T2' end
$$;

-- Registro da decisão do coordenador (substitui o registro anterior no site novo)
create or replace function public.registrar_medida_matriz(p_id bigint, p_aplicada boolean, p_data date, p_ocorrencia int, p_medida text,
  p_absenteismo numeric, p_obs text, p_justificativa_severa text, p_treinamento boolean)
returns text language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; m record; v_letra text; v_dias int; v_severa boolean := false;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o coordenador da UT (ou um administrador) registra a medida.'; end if;
  if n.status <> 'Aberta' then raise exception 'Esta notificação já teve a decisão registrada.'; end if;
  if p_absenteismo is null or p_absenteismo < 0 or p_absenteismo > 100 then raise exception 'Informe o absenteísmo acumulado do colaborador (0 a 100%%), conforme o SIG.'; end if;

  if not p_aplicada then
    if length(coalesce(trim(p_obs), '')) < 10 then raise exception 'Explique por que a medida não foi aplicada (ex.: falta abonada depois, colaborador desligado).'; end if;
    update medidas_notificacoes set aplicada = false, absenteismo = p_absenteismo, observacao = trim(p_obs), status = 'Não aplicada',
           concluido_em = now(), atualizado_em = now() where id = p_id;
    perform _med_registrar(p_id, 'nao_aplicada', format('Medida não aplicada (absenteísmo acumulado %s%%): %s', p_absenteismo, trim(p_obs)));
    return 'Não aplicada';
  end if;

  v_letra := _letra_medida(p_medida);
  if v_letra is null then raise exception 'Medida inválida: escolha uma das medidas da matriz de consequências.'; end if;
  if v_letra in ('T1', 'T2') then
    p_ocorrencia := null;
  else
    if p_ocorrencia is null or p_ocorrencia not between 1 and 6 then raise exception 'Informe qual é a ocorrência do colaborador (1ª a 6ª), conforme o histórico dele.'; end if;
    select * into m from _matriz_faltas(p_ocorrencia);
    if v_letra < m.letra then raise exception 'A % ocorrência exige no mínimo: % (matriz de consequências).', p_ocorrencia || 'ª', m.medida; end if;
    if v_letra > m.letra then
      v_severa := true;
      if length(coalesce(trim(p_justificativa_severa), '')) < 10 then raise exception 'Medida mais severa que a matriz: justifique (Obs. 1 da matriz).'; end if;
    end if;
  end if;
  v_dias := case v_letra when 'C' then 1 when 'D' then 3 end;

  if v_letra = 'E' then
    -- justa causa: precisa da aprovação do Jurídico antes de ser aplicada
    update medidas_notificacoes set aplicada = true, ocorrencia = p_ocorrencia, medida_letra = 'E', medida_aplicada = 'Justa causa', dias_suspensao = null,
           data_aplicacao = null, absenteismo = p_absenteismo, observacao = nullif(trim(p_obs), ''), medida_mais_severa = v_severa,
           justificativa_severa = nullif(trim(p_justificativa_severa), ''), treinamento_reciclagem = p_treinamento,
           status = 'Encaminhada ao Jurídico', juridico_status = 'Chamado pendente', atualizado_em = now()
     where id = p_id;
    perform _med_registrar(p_id, 'juridico', format('%s ocorrência: justa causa proposta (absenteísmo acumulado %s%%). Abrir chamado no Jurídico para aprovação.', coalesce(p_ocorrencia || 'ª', ''), p_absenteismo));
    return 'Encaminhada ao Jurídico';
  end if;

  if p_data is null then raise exception 'Informe a data em que a medida foi aplicada.'; end if;
  if p_data > current_date then raise exception 'A data de aplicação não pode ser futura.'; end if;
  update medidas_notificacoes set aplicada = true, ocorrencia = p_ocorrencia, medida_letra = v_letra, medida_aplicada = p_medida, dias_suspensao = v_dias,
         data_aplicacao = p_data, absenteismo = p_absenteismo, observacao = nullif(trim(p_obs), ''), medida_mais_severa = v_severa,
         justificativa_severa = nullif(trim(p_justificativa_severa), ''), treinamento_reciclagem = p_treinamento,
         status = 'Aguardando documento', atualizado_em = now()
   where id = p_id;
  perform _med_registrar(p_id, 'aplicada', format('%s%s em %s (absenteísmo acumulado %s%%). Aguardando o documento assinado.',
    case when p_ocorrencia is not null then p_ocorrencia || 'ª ocorrência: ' else '' end, p_medida, to_char(p_data, 'DD/MM/YYYY'), p_absenteismo));
  return 'Aguardando documento';
end $$;

-- Chamado aberto no Jurídico (nº do chamado)
create or replace function public.registrar_chamado_juridico(p_id bigint, p_numero text) returns text
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not (is_admin() or (pode_ver_folha(n.id_folha) and not eh_geop())) then raise exception 'Somente o coordenador da UT (ou um administrador) registra o chamado.'; end if;
  if n.juridico_status is distinct from 'Chamado pendente' then raise exception 'Não há chamado jurídico pendente nesta notificação.'; end if;
  if length(coalesce(trim(p_numero), '')) < 3 then raise exception 'Informe o número do chamado aberto no Jurídico.'; end if;
  update medidas_notificacoes set juridico_status = 'Aguardando parecer', chamado_numero = trim(p_numero), chamado_em = now(), atualizado_em = now() where id = p_id;
  update medidas_biblioteca set juridico_status = 'Aguardando parecer', chamado_numero = trim(p_numero) where notificacao_id = p_id;
  perform _med_registrar(p_id, 'juridico', 'Chamado aberto no Jurídico: nº ' || trim(p_numero) || '.');
  return 'Aguardando parecer';
end $$;

-- Parecer do Jurídico sobre a justa causa
create or replace function public.registrar_decisao_jc(p_id bigint, p_aprovada boolean, p_data date, p_obs text) returns text
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; v_status text;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not (is_admin() or (pode_ver_folha(n.id_folha) and not eh_geop())) then raise exception 'Somente o coordenador da UT (ou um administrador) registra o parecer.'; end if;
  if n.juridico_status is distinct from 'Aguardando parecer' then raise exception 'Registre antes o número do chamado no Jurídico.'; end if;
  v_status := case when p_aprovada then 'JC aprovada' else 'JC não aprovada' end;
  update medidas_notificacoes set juridico_status = v_status, jc_decisao_em = now(), jc_obs = nullif(trim(p_obs), ''), atualizado_em = now() where id = p_id;
  if n.status = 'Encaminhada ao Jurídico' then
    if p_aprovada then
      if p_data is null or p_data > current_date then raise exception 'Informe a data da dispensa por justa causa (não pode ser futura).'; end if;
      update medidas_notificacoes set data_aplicacao = p_data, status = 'Concluída', concluido_em = now() where id = p_id;
      insert into medidas_biblioteca (id_contratado, nome, id_folha, folha, notificacao_id, medida, data_aplicacao, competencia, qtd_faltas,
                                      origem, registrado_por, ocorrencia, medida_letra, absenteismo, chamado_numero, juridico_status)
      values (n.id_contratado, n.nome, n.id_folha, n.folha, n.id, 'Justa causa', p_data, n.competencia, n.qtd_faltas,
              'aprovação do Jurídico', meu_email(), n.ocorrencia, 'E', n.absenteismo, n.chamado_numero, 'JC aprovada')
      on conflict (notificacao_id) do nothing;
    else
      -- JC não aprovada: o coordenador volta a registrar outra medida da matriz
      update medidas_notificacoes set status = 'Aberta', aplicada = null, medida_aplicada = null, medida_letra = null, ocorrencia = null where id = p_id;
    end if;
  else
    update medidas_biblioteca set juridico_status = v_status where notificacao_id = p_id;
  end if;
  perform _med_registrar(p_id, 'juridico', v_status || coalesce(': ' || nullif(trim(p_obs), ''), '') ||
    case when not p_aprovada and n.status = 'Encaminhada ao Jurídico' then ' A notificação voltou para o coordenador registrar outra medida.' else '' end);
  return v_status;
end $$;

-- Biblioteca recebe ocorrência, letra, absenteísmo
create or replace function public._med_bib_completar() returns trigger
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = new.notificacao_id;
  if found then
    new.ocorrencia := coalesce(new.ocorrencia, n.ocorrencia);
    new.medida_letra := coalesce(new.medida_letra, n.medida_letra, _letra_medida(new.medida));
    new.absenteismo := coalesce(new.absenteismo, n.absenteismo);
  end if;
  return new;
end $$;
drop trigger if exists med_bib_completar on public.medidas_biblioteca;
create trigger med_bib_completar before insert on public.medidas_biblioteca for each row execute function public._med_bib_completar();

-- 1ª suspensão (C) ou mais, e 2º telegrama: ao concluir, abre a etapa jurídica
create or replace function public._med_marco_juridico() returns trigger
language plpgsql as $$
begin
  if new.status = 'Concluída' and old.status is distinct from 'Concluída' and new.juridico_status is null
     and coalesce(new.medida_letra, _letra_medida(new.medida_aplicada)) in ('C', 'D', 'T2') then
    new.juridico_status := 'Chamado pendente';
  end if;
  return new;
end $$;
drop trigger if exists med_marco_juridico on public.medidas_notificacoes;
create trigger med_marco_juridico before update on public.medidas_notificacoes for each row execute function public._med_marco_juridico();

revoke all on function public.registrar_medida_matriz(bigint, boolean, date, int, text, numeric, text, text, boolean), public.registrar_chamado_juridico(bigint, text), public.registrar_decisao_jc(bigint, boolean, date, text) from public, anon;
grant execute on function public.registrar_medida_matriz(bigint, boolean, date, int, text, numeric, text, text, boolean), public.registrar_chamado_juridico(bigint, text), public.registrar_decisao_jc(bigint, boolean, date, text) to authenticated;
