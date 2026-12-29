-- Atualização 15: decisão do coordenador + emissão do aviso (PDF) pelo Adm UT.
-- Fluxo novo para advertências (A, B) e suspensões (C, D):
--   Aberta --(coordenador decide aplicar e justifica)--> Aguardando emissão
--   Aguardando emissão --(Adm UT emite o PDF; na suspensão informa início e retorno)--> PDF gerado
--   PDF gerado --(Adm UT confirma o envio à supervisão)--> Aguardando documento (assinado) --> Concluída
-- Justa causa e telegramas seguem como antes. Chamadas antigas (com data e sem justificativa) continuam funcionando.

alter table colaboradores_rh add column if not exists funcao text;

alter table medidas_notificacoes drop constraint if exists medidas_notificacoes_status_check;
alter table medidas_notificacoes add constraint medidas_notificacoes_status_check check (status = any (array['Aberta', 'Aguardando emissão',
  'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico', 'Concluída', 'Não aplicada', 'Coberta por atestado', 'Falta abonada']));

alter table medidas_notificacoes
  add column if not exists justificativa_emissao text,
  add column if not exists decidido_por text,
  add column if not exists decidido_em timestamptz,
  add column if not exists motivo_documento text,
  add column if not exists cidade_emissao text,
  add column if not exists documento_emitido text,
  add column if not exists emitido_em timestamptz,
  add column if not exists emitido_por text,
  add column if not exists suspensao_inicio date,
  add column if not exists suspensao_retorno date,
  add column if not exists enviado_supervisao_em timestamptz,
  add column if not exists enviado_supervisao_por text;

alter table medidas_biblioteca
  add column if not exists justificativa_emissao text,
  add column if not exists decidido_por text,
  add column if not exists suspensao_inicio date,
  add column if not exists suspensao_retorno date;

-- biblioteca herda a decisão do coordenador
create or replace function _med_bib_completar() returns trigger
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = new.notificacao_id;
  if found then
    new.ocorrencia := coalesce(new.ocorrencia, n.ocorrencia);
    new.medida_letra := coalesce(new.medida_letra, n.medida_letra, _letra_medida(new.medida));
    new.absenteismo := coalesce(new.absenteismo, n.absenteismo);
    new.tipo := coalesce(n.tipo, 'falta');
    new.motivo_fundamentacao := coalesce(new.motivo_fundamentacao, n.motivo_fundamentacao);
    new.motivo_conduta := coalesce(new.motivo_conduta, n.motivo_conduta);
    new.justificativa_emissao := coalesce(new.justificativa_emissao, n.justificativa_emissao);
    new.decidido_por := coalesce(new.decidido_por, n.decidido_por);
    new.suspensao_inicio := coalesce(new.suspensao_inicio, n.suspensao_inicio);
    new.suspensao_retorno := coalesce(new.suspensao_retorno, n.suspensao_retorno);
  end if;
  return new;
end $$;

-- relação de colaboradores: passa a guardar o cargo (para o aviso)
create or replace function carga_colaboradores_lote(p_carga bigint, p jsonb) returns int
language plpgsql security definer set search_path = public as $$
declare v_n int; v_novos int; v_transf int;
begin
  drop table if exists _cl;
  create temp table _cl on commit drop as
  select distinct on ((x->>'id_contratado')::bigint)
         (x->>'id_contratado')::bigint id_contratado, (x->>'coligada')::int coligada, lpad(x->>'re', 6, '0') re,
         upper(trim(x->>'nome')) nome, x->>'cod_secao' cod_secao, _id_folha_da_secao(x->>'cod_secao') id_folha,
         nullif(trim(x->>'situacao'),'') situacao, _data_br(x->>'admissao') admissao, _data_br(x->>'demissao') demissao,
         nullif(trim(x->>'funcao'), '') funcao
    from jsonb_array_elements(p) x
   where coalesce(x->>'id_contratado','') ~ '^\d+$' and coalesce(trim(x->>'nome'),'') <> '';
  select count(*) into v_novos from _cl c where not exists (select 1 from colaboradores_rh r where r.id_contratado = c.id_contratado);
  insert into colaboradores_transferencias (id_contratado, nome, de_id_folha, para_id_folha)
  select c.id_contratado, c.nome, r.id_folha, c.id_folha from _cl c join colaboradores_rh r using (id_contratado)
   where r.id_folha is not null and c.id_folha is not null and r.id_folha <> c.id_folha;
  get diagnostics v_transf = row_count;
  insert into colaboradores_rh as r (id_contratado, coligada, re, nome, cod_secao, id_folha, situacao, admissao, demissao, funcao, ativo, visto_em, atualizado_em)
  select id_contratado, coligada, re, nome, cod_secao, id_folha, situacao, admissao, demissao, funcao, true, now(), now() from _cl
  on conflict (id_contratado) do update set coligada = excluded.coligada, re = excluded.re, nome = excluded.nome,
    cod_secao = excluded.cod_secao, id_folha = excluded.id_folha, situacao = excluded.situacao, admissao = excluded.admissao,
    demissao = excluded.demissao, funcao = coalesce(excluded.funcao, r.funcao), ativo = true, visto_em = now(), atualizado_em = now();
  get diagnostics v_n = row_count;
  update colaboradores_cargas set linhas = linhas + v_n, novos = novos + v_novos, transferidos = transferidos + v_transf where id = p_carga;
  return v_n;
end $$;

-- Adm UT da UT (quem emite e envia o aviso); sem Adm UT, vão os responsáveis
create or replace function _adm_ut_de(p_folha bigint) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct u.email), '{}') from usuario_uts uu join usuarios u on u.email = uu.email
   where uu.id_folha = p_folha and uu.ativo and u.ativo and u.adm_ut
$$;

create or replace function _med_avisar_emissao(p_id bigint) returns void
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; v_para text[]; e text; u usuarios%rowtype; v_susp boolean;
begin
  select * into n from medidas_notificacoes where id = p_id;
  v_para := _adm_ut_de(n.id_folha);
  if cardinality(v_para) = 0 then v_para := coalesce(n.responsaveis, '{}'); end if;
  v_susp := n.medida_letra in ('C', 'D');
  foreach e in array v_para loop
    select * into u from usuarios where email = e and ativo;
    if not found then continue; end if;
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'emissao|' || p_id || '|' || e, 'emissao', array[e],
      format('[Medidas disciplinares] Emitir %s: %s', lower(n.medida_aplicada), n.nome),
      _email_html('Emissão de medida disciplinar', u.nome,
        format('<p>O coordenador decidiu aplicar <b>%s</b> a <b>%s</b> (RE %s · %s).</p>', _h(n.medida_aplicada), _h(n.nome), n.id_contratado, _h(n.folha))
        || case when v_susp
             then '<p>Abra a notificação em <b>Medidas disciplinares</b>, clique em <b>Emitir aviso</b> e informe a <b>data de início</b> e a <b>data de retorno</b> da suspensão. O sistema gera o aviso em PDF.</p>'
             else '<p>O aviso de advertência em PDF já foi gerado. Abra a notificação em <b>Medidas disciplinares</b>, clique em <b>Emitir aviso</b> e baixe o documento.</p>' end
        || '<p>Envie o aviso à <b>supervisão</b> para colher a assinatura do colaborador e confirme o envio no sistema. Depois anexe o documento assinado para concluir.</p>',
        'Abrir Medidas disciplinares'))
    on conflict (chave) do nothing;
  end loop;
end $$;

-- Decisão do coordenador. Novo parâmetro p_justificativa_emissao.
drop function if exists registrar_medida_matriz(bigint, boolean, date, integer, text, numeric, text, text, boolean);
create or replace function registrar_medida_matriz(p_id bigint, p_aplicada boolean, p_data date, p_ocorrencia integer, p_medida text,
  p_absenteismo numeric, p_obs text, p_justificativa_severa text, p_treinamento boolean,
  p_justificativa_emissao text default null, p_motivo_documento text default null, p_cidade text default null)
returns text language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; m record; v_letra text; v_dias int; v_severa boolean := false;
        v_novo boolean := p_justificativa_emissao is not null or p_data is null;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o coordenador da UT (ou um administrador) registra a medida.'; end if;
  if n.status <> 'Aberta' then raise exception 'Esta notificação já teve a decisão registrada.'; end if;
  if v_novo and eh_adm_ut() and not is_admin() then
    raise exception 'A decisão de aplicar ou não a medida é do coordenador. O Adm UT emite o aviso depois da decisão.';
  end if;
  if p_absenteismo is not null and (p_absenteismo < 0 or p_absenteismo > 100) then raise exception 'O absenteísmo acumulado deve estar entre 0 e 100%%.'; end if;

  if not p_aplicada then
    if length(coalesce(trim(p_obs), '')) < 10 then raise exception 'Explique por que a medida não foi aplicada (ex.: falta abonada depois, colaborador desligado).'; end if;
    update medidas_notificacoes set aplicada = false, absenteismo = p_absenteismo, observacao = trim(p_obs), status = 'Não aplicada',
           decidido_por = meu_email(), decidido_em = now(), concluido_em = now(), atualizado_em = now() where id = p_id;
    perform _med_registrar(p_id, 'nao_aplicada', format('Medida não aplicada (absenteísmo acumulado: %s): %s', coalesce(to_char(p_absenteismo, 'FM990D0') || '%', 'não informado'), trim(p_obs)));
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
  if v_novo and length(coalesce(trim(p_justificativa_emissao), '')) < 20 then
    raise exception 'Justifique a decisão de aplicar a medida (pelo menos 20 caracteres). A justificativa fica nos detalhes e na biblioteca.';
  end if;
  v_dias := case v_letra when 'C' then 1 when 'D' then 3 end;

  update medidas_notificacoes set aplicada = true, ocorrencia = p_ocorrencia, medida_letra = v_letra, absenteismo = p_absenteismo,
         observacao = nullif(trim(p_obs), ''), medida_mais_severa = v_severa, justificativa_severa = nullif(trim(p_justificativa_severa), ''),
         treinamento_reciclagem = p_treinamento, justificativa_emissao = nullif(trim(p_justificativa_emissao), ''),
         decidido_por = meu_email(), decidido_em = now(), atualizado_em = now()
   where id = p_id;

  if v_letra = 'E' then
    update medidas_notificacoes set medida_aplicada = 'Justa causa', dias_suspensao = null, data_aplicacao = null,
           status = 'Encaminhada ao Jurídico', juridico_status = 'Chamado pendente' where id = p_id;
    perform _med_registrar(p_id, 'juridico', format('%s ocorrência: justa causa proposta (absenteísmo acumulado: %s). Abrir chamado no Jurídico para aprovação.%s',
      coalesce(p_ocorrencia || 'ª', ''), coalesce(to_char(p_absenteismo, 'FM990D0') || '%', 'não informado'),
      coalesce(' Justificativa: ' || nullif(trim(p_justificativa_emissao), ''), '')));
    return 'Encaminhada ao Jurídico';
  end if;

  if v_novo and v_letra in ('A', 'B', 'C', 'D') then
    update medidas_notificacoes set medida_aplicada = p_medida, dias_suspensao = v_dias, data_aplicacao = null,
           motivo_documento = nullif(trim(p_motivo_documento), ''), cidade_emissao = coalesce(nullif(trim(p_cidade), ''), 'Rio de Janeiro'),
           status = 'Aguardando emissão' where id = p_id;
    perform _med_registrar(p_id, 'decisao', format('%s ocorrência: decidido aplicar %s (absenteísmo acumulado: %s). Justificativa: %s. Aguardando a emissão do aviso pelo Adm UT.',
      p_ocorrencia || 'ª', p_medida, coalesce(to_char(p_absenteismo, 'FM990D0') || '%', 'não informado'), trim(p_justificativa_emissao)));
    perform _med_avisar_emissao(p_id);
    return 'Aguardando emissão';
  end if;

  -- telegramas (e chamadas antigas do site): data informada e documento assinado em seguida
  if p_data is null then raise exception 'Informe a data em que a medida foi aplicada.'; end if;
  if p_data > current_date then raise exception 'A data de aplicação não pode ser futura.'; end if;
  update medidas_notificacoes set medida_aplicada = p_medida, dias_suspensao = v_dias, data_aplicacao = p_data, status = 'Aguardando documento' where id = p_id;
  perform _med_registrar(p_id, 'aplicada', format('%s%s em %s (absenteísmo acumulado: %s). Aguardando o documento assinado.%s',
    case when p_ocorrencia is not null then p_ocorrencia || 'ª ocorrência: ' else '' end, p_medida, to_char(p_data, 'DD/MM/YYYY'),
    coalesce(to_char(p_absenteismo, 'FM990D0') || '%', 'não informado'), coalesce(' Justificativa: ' || nullif(trim(p_justificativa_emissao), ''), '')));
  return 'Aguardando documento';
end $$;
grant execute on function registrar_medida_matriz(bigint, boolean, date, integer, text, numeric, text, text, boolean, text, text, text) to authenticated;

-- Dados do colaborador para preencher o aviso (nome completo, RE, cargo, coligada)
create or replace function medida_dados_documento(p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; r colaboradores_rh%rowtype; v_col int; v_ut text;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found or not (is_admin() or pode_ver_folha(n.id_folha)) then raise exception 'Sem acesso a esta notificação.'; end if;
  select * into r from colaboradores_rh where id_contratado = n.id_contratado;
  v_col := coalesce(r.coligada, left(n.id_contratado::text, 1)::int);
  select coalesce(nullif(u.codigo_ut, ''), '') into v_ut from uts u where u.id_folha = n.id_folha;
  return jsonb_build_object(
    'nome', coalesce(r.nome, n.nome), 're', coalesce(r.re, right(n.id_contratado::text, 6)), 'funcao', r.funcao,
    'coligada', v_col,
    'coligada_nome', case v_col when 2 then 'LSI ADMINISTRAÇÃO E SERVIÇOS S/A' when 7 then 'MANSERV FACILITIES LTDA'
                       when 1 then 'MANSERV MONTAGEM E MANUTENÇÃO S/A' when 4 then 'LSI LOGÍSTICA S/A' else 'MANSERV FACILITIES LTDA' end,
    'ut', coalesce(nullif(regexp_replace(lpad(n.id_folha::text, 9, '0'), '^(\d\d)(\d{4})(\d{3})$', '\1.\2.\3'), ''), '') || coalesce(' · ' || n.folha, ''));
end $$;
grant execute on function medida_dados_documento(bigint) to authenticated;

-- Emissão: grava o PDF gerado; na suspensão, as datas de início e retorno
create or replace function emitir_medida(p_id bigint, p_caminho text, p_data_emissao date, p_cidade text,
  p_inicio date default null, p_retorno date default null) returns text
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o Adm UT ou o coordenador da UT (ou um administrador) emite o aviso.'; end if;
  if n.status <> 'Aguardando emissão' then raise exception 'Esta notificação não está aguardando emissão.'; end if;
  if p_data_emissao is null or p_data_emissao > current_date then raise exception 'Data de emissão inválida.'; end if;
  if split_part(p_caminho, '/', 1) <> n.id_folha::text or split_part(p_caminho, '/', 2) <> n.id::text then raise exception 'Caminho do arquivo inválido.'; end if;
  if n.medida_letra in ('C', 'D') then
    if p_inicio is null or p_retorno is null then raise exception 'Informe a data de início e a data de retorno da suspensão.'; end if;
    if p_inicio < p_data_emissao then raise exception 'A suspensão não pode começar antes da emissão do aviso.'; end if;
    if p_retorno < p_inicio + n.dias_suspensao then
      raise exception 'O retorno deve ser pelo menos % dia(s) depois do início (suspensão de % dia(s)).', n.dias_suspensao, n.dias_suspensao;
    end if;
  end if;
  update medidas_notificacoes set documento_emitido = p_caminho, emitido_em = now(), emitido_por = meu_email(),
         data_aplicacao = p_data_emissao, cidade_emissao = coalesce(nullif(trim(p_cidade), ''), cidade_emissao, 'Rio de Janeiro'),
         suspensao_inicio = case when n.medida_letra in ('C', 'D') then p_inicio end,
         suspensao_retorno = case when n.medida_letra in ('C', 'D') then p_retorno end, atualizado_em = now()
   where id = p_id;
  perform _med_registrar(p_id, 'emissao', format('Aviso de %s gerado em PDF (%s)%s.', lower(n.medida_aplicada), to_char(p_data_emissao, 'DD/MM/YYYY'),
    case when n.medida_letra in ('C', 'D') then format(': suspensão de %s a %s, retorno em %s', to_char(p_inicio, 'DD/MM/YYYY'),
      to_char(p_inicio + n.dias_suspensao - 1, 'DD/MM/YYYY'), to_char(p_retorno, 'DD/MM/YYYY')) else '' end));
  return 'Aguardando emissão';
end $$;
grant execute on function emitir_medida(bigint, text, date, text, date, date) to authenticated;

create or replace function confirmar_envio_supervisao(p_id bigint) returns text
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o Adm UT ou o coordenador da UT (ou um administrador) confirma o envio.'; end if;
  if n.status <> 'Aguardando emissão' or n.documento_emitido is null then raise exception 'Gere o aviso em PDF antes de confirmar o envio.'; end if;
  update medidas_notificacoes set status = 'Aguardando documento', enviado_supervisao_em = now(), enviado_supervisao_por = meu_email(),
         prazo = greatest(prazo, current_date + 7), atualizado_em = now() where id = p_id;
  perform _med_registrar(p_id, 'envio', 'Aviso enviado à supervisão para assinatura do colaborador. Aguardando o documento assinado.');
  return 'Aguardando documento';
end $$;
grant execute on function confirmar_envio_supervisao(bigint) to authenticated;

-- Medida por outro motivo: com justificativa, segue o mesmo fluxo de emissão (A a D)
do $$ begin
  if not exists (select 1 from pg_proc where proname = '_registrar_medida_outros_base') then
    alter function registrar_medida_outros(jsonb) rename to _registrar_medida_outros_base;
  end if;
end $$;
revoke all on function _registrar_medida_outros_base(jsonb) from public, anon, authenticated;

create or replace function registrar_medida_outros(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v_novo boolean := p ? 'justificativa_emissao'; v_letra text := _letra_medida(p->>'medida'); r jsonb; v_id bigint;
begin
  if not v_novo then return _registrar_medida_outros_base(p); end if;
  if length(coalesce(trim(p->>'justificativa_emissao'), '')) < 20 then
    raise exception 'Justifique a decisão de aplicar a medida (pelo menos 20 caracteres). A justificativa fica nos detalhes e na biblioteca.';
  end if;
  if v_letra in ('A', 'B', 'C', 'D') then
    r := _registrar_medida_outros_base(p || jsonb_build_object('data_aplicacao', current_date));
  else
    r := _registrar_medida_outros_base(p);
  end if;
  v_id := (r->>'id')::bigint;
  update medidas_notificacoes set justificativa_emissao = trim(p->>'justificativa_emissao'), decidido_por = meu_email(), decidido_em = now()
   where id = v_id;
  if v_letra in ('A', 'B', 'C', 'D') then
    update medidas_notificacoes set status = 'Aguardando emissão', data_aplicacao = null,
           motivo_documento = nullif(trim(p->>'motivo_documento'), ''), cidade_emissao = coalesce(nullif(trim(p->>'cidade'), ''), 'Rio de Janeiro')
     where id = v_id;
    update medidas_registros set texto = format('Medida por outro motivo: %s · %s. %s ocorrência: decidido aplicar %s. Fato em %s. Justificativa: %s. Aguardando a emissão do aviso pelo Adm UT.',
             p->>'fundamentacao', p->>'conduta', (p->>'ocorrencia') || 'ª', p->>'medida', to_char((p->>'data_fato')::date, 'DD/MM/YYYY'), trim(p->>'justificativa_emissao'))
     where notificacao_id = v_id;
    perform _med_avisar_emissao(v_id);
    return jsonb_build_object('id', v_id, 'status', 'Aguardando emissão');
  end if;
  return r;
end $$;
grant execute on function registrar_medida_outros(jsonb) to authenticated;

-- "Aguardando emissão" conta como em aberto nos e-mails, lembretes, relatório e responsáveis
do $$
declare f record; d text;
begin
  for f in select p.oid from pg_proc p where p.pronamespace = 'public'::regnamespace
             and p.proname in ('_email_tabela', 'enfileirar_lembretes', 'enfileirar_relatorio_semanal', '_med_atualizar_responsaveis') loop
    d := pg_get_functiondef(f.oid);
    if position('Aguardando emissão' in d) = 0 then
      d := replace(d, '''Aberta'', ''Aguardando documento''', '''Aberta'', ''Aguardando emissão'', ''Aguardando documento''');
      execute d;
    end if;
  end loop;
end $$;
