-- 18 · Absenteísmo do SIG passa a ser informativo (não obrigatório)
CREATE OR REPLACE FUNCTION public.registrar_medida_matriz(p_id bigint, p_aplicada boolean, p_data date, p_ocorrencia integer, p_medida text, p_absenteismo numeric, p_obs text, p_justificativa_severa text, p_treinamento boolean)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare n medidas_notificacoes%rowtype; m record; v_letra text; v_dias int; v_severa boolean := false;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o coordenador da UT (ou um administrador) registra a medida.'; end if;
  if n.status <> 'Aberta' then raise exception 'Esta notificação já teve a decisão registrada.'; end if;
  -- absenteísmo do SIG é informativo (apoio à decisão): opcional, mas se vier precisa estar entre 0 e 100
  if p_absenteismo is not null and (p_absenteismo < 0 or p_absenteismo > 100) then raise exception 'O absenteísmo acumulado deve estar entre 0 e 100%%.'; end if;

  if not p_aplicada then
    if length(coalesce(trim(p_obs), '')) < 10 then raise exception 'Explique por que a medida não foi aplicada (ex.: falta abonada depois, colaborador desligado).'; end if;
    update medidas_notificacoes set aplicada = false, absenteismo = p_absenteismo, observacao = trim(p_obs), status = 'Não aplicada',
           concluido_em = now(), atualizado_em = now() where id = p_id;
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
  v_dias := case v_letra when 'C' then 1 when 'D' then 3 end;

  if v_letra = 'E' then
    update medidas_notificacoes set aplicada = true, ocorrencia = p_ocorrencia, medida_letra = 'E', medida_aplicada = 'Justa causa', dias_suspensao = null,
           data_aplicacao = null, absenteismo = p_absenteismo, observacao = nullif(trim(p_obs), ''), medida_mais_severa = v_severa,
           justificativa_severa = nullif(trim(p_justificativa_severa), ''), treinamento_reciclagem = p_treinamento,
           status = 'Encaminhada ao Jurídico', juridico_status = 'Chamado pendente', atualizado_em = now()
     where id = p_id;
    perform _med_registrar(p_id, 'juridico', format('%s ocorrência: justa causa proposta (absenteísmo acumulado: %s). Abrir chamado no Jurídico para aprovação.', coalesce(p_ocorrencia || 'ª', ''), coalesce(to_char(p_absenteismo, 'FM990D0') || '%', 'não informado')));
    return 'Encaminhada ao Jurídico';
  end if;

  if p_data is null then raise exception 'Informe a data em que a medida foi aplicada.'; end if;
  if p_data > current_date then raise exception 'A data de aplicação não pode ser futura.'; end if;
  update medidas_notificacoes set aplicada = true, ocorrencia = p_ocorrencia, medida_letra = v_letra, medida_aplicada = p_medida, dias_suspensao = v_dias,
         data_aplicacao = p_data, absenteismo = p_absenteismo, observacao = nullif(trim(p_obs), ''), medida_mais_severa = v_severa,
         justificativa_severa = nullif(trim(p_justificativa_severa), ''), treinamento_reciclagem = p_treinamento,
         status = 'Aguardando documento', atualizado_em = now()
   where id = p_id;
  perform _med_registrar(p_id, 'aplicada', format('%s%s em %s (absenteísmo acumulado: %s). Aguardando o documento assinado.',
    case when p_ocorrencia is not null then p_ocorrencia || 'ª ocorrência: ' else '' end, p_medida, to_char(p_data, 'DD/MM/YYYY'), coalesce(to_char(p_absenteismo, 'FM990D0') || '%', 'não informado')));
  return 'Aguardando documento';
end $function$;

-- Texto do e-mail de aviso: absenteísmo recomendado, não obrigatório
do $$
declare d text;
begin
  d := pg_get_functiondef('public.enfileirar_avisos_novas'::regproc);
  d := replace(d, 'informe o <b>absenteísmo acumulado</b> (SIG), registre se a medida foi aplicada e anexe o documento assinado.',
                  'registre se a medida foi aplicada e anexe o documento assinado. Consultar o <b>absenteísmo acumulado</b> no SIG antes de decidir é recomendado (campo opcional).');
  execute d;
end $$;
