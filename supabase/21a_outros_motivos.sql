-- =====================================================================
-- 21 · Medida disciplinar por outro motivo (Matriz de Consequências)
--      e retirada de faltas com marcação de ponto regularizada
-- Pode rodar mais de uma vez.
-- =====================================================================

-- ---------------------------------------------------------------------
-- A) Matriz de Consequências (D-00348-0175.151 Vs 04) no banco
-- ---------------------------------------------------------------------
create table if not exists public.matriz_condutas (
  id int primary key,
  base text not null,
  fundamentacao text not null,
  conduta text not null,
  prog text[] not null
);
alter table public.matriz_condutas enable row level security;
drop policy if exists matriz_ler on public.matriz_condutas;
create policy matriz_ler on public.matriz_condutas for select to authenticated using (true);
grant select on public.matriz_condutas to authenticated;
insert into public.matriz_condutas (id, base, fundamentacao, conduta, prog) values
  (1, 'Art. 482 da CLT', 'Desídia', 'Falta de interesse no desempenho das funções / conduta negligente', array['A','B','B','C','D','E']::text[]),
  (2, 'Art. 482 da CLT', 'Desídia', 'Atrasos injustificados', array['A','B','B','C','D','E']::text[]),
  (3, 'Art. 482 da CLT', 'Desídia', 'Ausência de marcação de ponto', array['A','B','B','C','D','E']::text[]),
  (4, 'Art. 482 da CLT', 'Desídia', 'Abandono de posto de trabalho e/ou saída antecipada sem prévia autorização', array['A','B','B','C','D','E']::text[]),
  (5, 'Art. 482 da CLT', 'Mau procedimento', 'Prática de agiotagem nas dependências da empresa', array['E']::text[]),
  (6, 'Art. 482 da CLT', 'Mau procedimento', 'Flagrante de uso de substância entorpecente (com registro de B.O.)', array['E']::text[]),
  (7, 'Art. 482 da CLT', 'Mau procedimento', 'Conduta intencional e inadequada para com os colegas de trabalho e/ou patrimônio da empresa', array['C','D','E']::text[]),
  (8, 'Art. 482 da CLT', 'Ato de indisciplina', 'Descumprimento de ordens gerais, regulamento interno, políticas gerais, sem comprovado dano ou prejuízo ao empregador, a outros colaboradores e a terceiros', array['B','C','D','E']::text[]),
  (9, 'Art. 482 da CLT', 'Ato de insubordinação', 'Descumprimento de ordens do superior', array['B','C','D','E']::text[]),
  (10, 'Art. 482 da CLT', 'Embriaguez habitual ou em serviço', 'Proveniente de álcool ou drogas, não caracterizada por doença', array['E']::text[]),
  (11, 'Art. 482 da CLT', 'Negociação habitual', 'Comercialização de produtos ou serviços na empresa, sem autorização do empregador e de forma habitual', array['B','C','D','E']::text[]),
  (12, 'Art. 482 da CLT', 'Ato de improbidade', 'Flagrante de furto, devidamente registrado com B.O.', array['E']::text[]),
  (13, 'Art. 482 da CLT', 'Ato de improbidade', 'Atos de desonestidade, falsificação de documentos, entrega de atestado médico falso, alteração de resultados financeiros etc.', array['E']::text[]),
  (14, 'Art. 482 da CLT', 'Violação de segredo da empresa', 'Divulgação de informações, normas, valores, procedimentos, marcas etc., sem o consentimento da empresa', array['E']::text[]),
  (15, 'Art. 482 da CLT', 'Jogos de azar', 'Prática de jogos de azar nas dependências da empresa de forma habitual', array['A','B','C','D','E']::text[]),
  (16, 'Art. 482 da CLT', 'Incontinência de conduta', 'Assédio sexual', array['E']::text[]),
  (17, 'Art. 482 da CLT', 'Incontinência de conduta', 'Acesso a sites e conteúdos pornográficos na empresa', array['E']::text[]),
  (18, 'Art. 482 da CLT', 'Incontinência de conduta', 'Proferir palavras de baixo calão no trato com os colegas de trabalho de forma habitual', array['A','B','C','D','E']::text[]),
  (19, 'Art. 482 da CLT', 'Ato lesivo à honra e boa fama', 'Proferir ações que lesem a honra ou boa fama do empregador', array['A','B','C','D','E']::text[]),
  (20, 'Art. 482 da CLT', 'Condenação criminal', 'Condenação de crime transitada em julgado, se não houver a suspensão da execução da pena', array['E']::text[]),
  (21, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Ausência de aprovação de acordo com o MDA', array['A','B','C','D','E']::text[]),
  (22, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Assédio moral ou agressão verbal', array['B','C','D','E']::text[]),
  (23, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Assédio sexual', array['E']::text[]),
  (24, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Descumprimento de normas e políticas internas da Manserv', array['B','C','D','E']::text[]),
  (25, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Favorecimento', array['B','C','D','E']::text[]),
  (26, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Destruição ou danos ao patrimônio da empresa', array['D','E']::text[]),
  (27, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Utilização indevida de bens ou recursos da empresa', array['B','C','D','E']::text[]),
  (28, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Represálias ou retaliações', array['B','C','D','E']::text[]),
  (29, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Discriminação', array['E']::text[]),
  (30, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Agressão física', array['E']::text[]),
  (31, 'Código de Ética, Políticas e Procedimentos', 'Desvio de comportamento', 'Comportamento / conduta não ética', array['B','C','D','E']::text[]),
  (32, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Relacionamento íntimo ou familiares dentro da empresa com subordinação direta', array['E']::text[]),
  (33, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Vantagem financeira para si ou para melhorar de forma tendenciosa o resultado da performance pessoal ou da equipe', array['E']::text[]),
  (34, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Concorrer com as atividades da empresa ou ter participação em empresas concorrentes', array['E']::text[]),
  (35, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Atuar ao mesmo tempo como funcionário e fornecedor de serviços da Manserv (participação societária, inclusive de familiares até 3º grau)', array['C','D','E']::text[]),
  (36, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Colocar interesses pessoais à frente dos interesses do negócio, influenciando decisões comerciais', array['E']::text[]),
  (37, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Receber presentes, refeições, brindes, entretenimento ou viagens para facilitar negociações com fornecedores ou clientes', array['E']::text[]),
  (38, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Negociações que coloquem a empresa em risco de reputação ou de impugnação, ou que afrontem a legislação, o Código de Conduta Ética e as Políticas de Compliance', array['C','D','E']::text[]),
  (39, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Representação em nome da companhia sem autorização', array['E']::text[]),
  (40, 'Código de Ética, Políticas e Procedimentos', 'Conflito de interesses', 'Deixar de reportar fatos ou condutas faltosas, não éticas ou que violem o Código de Ética e Conduta e as Políticas de Compliance', array['B','C','D','E']::text[]),
  (41, 'Código de Ética, Políticas e Procedimentos', 'Violação às leis', 'Violação às leis, no geral', array['D','E']::text[]),
  (42, 'Código de Ética, Políticas e Procedimentos', 'Denúncias no Canal de Ética e outros canais', 'Ter o nome apontado de forma procedente e reiterada no Canal de Conduta Ética ou em outros canais (a gradação pode ser dispensada conforme a conduta)', array['B','C','D','E']::text[]),
  (43, 'Código de Ética, Políticas e Procedimentos', 'Segurança da informação', 'Uso indevido de informações confidenciais', array['E']::text[]),
  (44, 'Código de Ética, Políticas e Procedimentos', 'Segurança da informação', 'Abandono de documentos físicos com informações confidenciais, ou de computador sem bloqueio de tela', array['A','B','B','C','D','E']::text[]),
  (45, 'Código de Ética, Políticas e Procedimentos', 'Segurança da informação', 'Vazamento de informações confidenciais da Manserv, de clientes, fornecedores ou colaboradores', array['C','D','E']::text[]),
  (46, 'Código de Ética, Políticas e Procedimentos', 'Segurança da informação', 'Compartilhamento de credenciais de acesso (login, senha, crachá ou biometria), incluindo abandono do crachá', array['C','D','E']::text[]),
  (47, 'Código de Ética, Políticas e Procedimentos', 'Segurança da informação', 'Uso de ferramentas não homologadas para documentos e informações (e-mails pessoais, nuvens, conversores, IA, tradutores) ou uso indevido de redes sociais', array['A','B','B','C','D','E']::text[]),
  (48, 'Código de Ética, Políticas e Procedimentos', 'Segurança da informação', 'Falta de supervisão, guarda incorreta ou uso indevido de recursos corporativos de tecnologia', array['A','B','C','D','E']::text[]),
  (49, 'Código de Ética, Políticas e Procedimentos', 'Lei Geral de Proteção de Dados (LGPD)', 'Envio de dados pessoais a pessoas não autorizadas ou por meios não oficiais da Manserv', array['B','C','D','E']::text[]),
  (50, 'Código de Ética, Políticas e Procedimentos', 'Lei Geral de Proteção de Dados (LGPD)', 'Armazenamento indevido de dados pessoais', array['A','B','C','D','E']::text[]),
  (51, 'Código de Ética, Políticas e Procedimentos', 'Lei Geral de Proteção de Dados (LGPD)', 'Violação de imagem e/ou privacidade da pessoa', array['A','B','B','C','D','E']::text[]),
  (52, 'Código de Ética, Políticas e Procedimentos', 'Lei Geral de Proteção de Dados (LGPD)', 'Uso de dados pessoais sob responsabilidade da Manserv para fins particulares, ilegítimos ou de forma indevida', array['E']::text[]),
  (53, 'Código de Ética, Políticas e Procedimentos', 'Lei Geral de Proteção de Dados (LGPD)', 'Descumprimento dos processos e padrões internos de tratamento de dados pessoais que gere risco alto aos titulares ou à Manserv', array['D','E']::text[]),
  (54, 'Código de Ética, Políticas e Procedimentos', 'Fraude / Roubo / Corrupção', 'Fraude / falsificação, inclusive de relatórios internos e financeiros', array['E']::text[]),
  (55, 'Código de Ética, Políticas e Procedimentos', 'Fraude / Roubo / Corrupção', 'Roubo / furto / desvio de recursos', array['E']::text[]),
  (56, 'Código de Ética, Políticas e Procedimentos', 'Fraude / Roubo / Corrupção', 'Corrupção / suborno / propina', array['E']::text[]),
  (57, 'Código de Ética, Políticas e Procedimentos', 'Fraude / Roubo / Corrupção', 'Lavagem de dinheiro', array['E']::text[]),
  (58, 'Código de Ética, Políticas e Procedimentos', 'Treinamentos de compliance', 'Não realizar os treinamentos de Código de Ética e Conduta e de Compliance para os quais foi convocado', array['A','B','B','C','D','E']::text[]),
  (59, 'Código de Ética, Políticas e Procedimentos', 'Infrações de trânsito', 'Condução perigosa', array['A','B','B','C','D','E']::text[]),
  (60, 'Código de Ética, Políticas e Procedimentos', 'Infrações de trânsito', 'Discussão de trânsito', array['A','B','B','C','D','E']::text[]),
  (61, 'Código de Ética, Políticas e Procedimentos', 'Infrações de trânsito', 'Estacionamento em local proibido', array['A','B','B','C','D','E']::text[]),
  (62, 'Código de Ética, Políticas e Procedimentos', 'Infrações de trânsito', 'Multas de trânsito com veículo da empresa', array['A','B','B','C','D','E']::text[]),
  (63, 'Código de Ética, Políticas e Procedimentos', 'Segurança no ambiente de trabalho', 'Descumprimento de normas, procedimentos ou Regras de Ouro de segurança com desvio que poderia causar ou causou lesão leve e reversível', array['B','C','D','E']::text[]),
  (64, 'Código de Ética, Políticas e Procedimentos', 'Segurança no ambiente de trabalho', 'Descumprimento de normas, procedimentos ou Regras de Ouro de segurança com desvio que poderia causar ou causou incapacidade temporária', array['C','D','E']::text[]),
  (65, 'Código de Ética, Políticas e Procedimentos', 'Segurança no ambiente de trabalho', 'Descumprimento de normas, procedimentos ou Regras de Ouro de segurança com desvio que poderia causar ou causou incapacidade permanente ou óbito', array['D','E']::text[])
on conflict (id) do update set base = excluded.base, fundamentacao = excluded.fundamentacao, conduta = excluded.conduta, prog = excluded.prog;

-- Notificação de medida passa a ter tipo: 'falta' (automática) ou 'outros' (lançada pelo gestor)
alter table public.medidas_notificacoes add column if not exists tipo text not null default 'falta';
alter table public.medidas_notificacoes add column if not exists motivo_base text;
alter table public.medidas_notificacoes add column if not exists motivo_fundamentacao text;
alter table public.medidas_notificacoes add column if not exists motivo_conduta text;
alter table public.medidas_notificacoes add column if not exists data_fato date;
alter table public.medidas_notificacoes add column if not exists descricao_fato text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'medidas_notificacoes_tipo_check') then
    alter table public.medidas_notificacoes add constraint medidas_notificacoes_tipo_check check (tipo in ('falta', 'outros'));
  end if;
end $$;
alter table public.medidas_biblioteca add column if not exists tipo text not null default 'falta';
alter table public.medidas_biblioteca add column if not exists motivo_fundamentacao text;
alter table public.medidas_biblioteca add column if not exists motivo_conduta text;

create or replace function public._med_bib_completar() returns trigger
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
  end if;
  return new;
end $$;

-- Registro da medida por outro motivo. A ocorrência é contada por fundamentação
-- (ex.: insubordinação conta só insubordinação; faltas seguem o fluxo próprio).
create or replace function public.registrar_medida_outros(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c matriz_condutas%rowtype; v_oc int := (p->>'ocorrencia')::int; v_letra text; v_min text; v_severa boolean;
  v_folha bigint := (p->>'id_folha')::bigint; v_re bigint := (p->>'id_contratado')::bigint; v_fato date := (p->>'data_fato')::date;
  v_ap date := nullif(p->>'data_aplicacao', '')::date; v_comp date; v_lote int; v_resp text[]; v_id bigint; v_status text; v_jur text;
  v_nome text := nullif(trim(p->>'nome'), ''); v_folha_nome text := nullif(trim(p->>'folha'), '');
begin
  if v_re is null or v_folha is null then raise exception 'Escolha o colaborador.'; end if;
  if not (is_admin() or (pode_ver_folha(v_folha) and not eh_geop())) then
    raise exception 'Somente o coordenador ou o Adm UT da UT (ou um administrador) registra a medida.';
  end if;
  select * into c from matriz_condutas where fundamentacao = p->>'fundamentacao' and conduta = p->>'conduta';
  if not found then raise exception 'Conduta não encontrada na Matriz de Consequências.'; end if;
  if v_oc is null or v_oc not between 1 and 6 then raise exception 'Informe a ocorrência (1ª a 6ª).'; end if;
  if v_fato is null then raise exception 'Informe a data do fato.'; end if;
  if v_fato > current_date then raise exception 'A data do fato não pode ser futura.'; end if;
  if length(coalesce(trim(p->>'descricao'), '')) < 20 then raise exception 'Descreva o fato com pelo menos 20 caracteres (o que, onde, evidências).'; end if;
  v_letra := _letra_medida(p->>'medida');
  if v_letra is null or v_letra not in ('A', 'B', 'C', 'D', 'E') then raise exception 'Medida inválida.'; end if;
  v_min := c.prog[least(v_oc, cardinality(c.prog))];
  if v_letra < v_min then raise exception 'A % ocorrência desta fundamentação exige no mínimo a medida % da matriz.', v_oc || 'ª', v_min; end if;
  v_severa := v_letra > v_min;
  if v_severa and length(coalesce(trim(p->>'justificativa_severa'), '')) < 10 then raise exception 'Medida mais severa que a matriz: justifique (Obs. 1 da matriz).'; end if;
  if v_letra <> 'E' then
    if v_ap is null then raise exception 'Informe a data em que a medida foi aplicada.'; end if;
    if v_ap > current_date then raise exception 'A data de aplicação não pode ser futura.'; end if;
  end if;

  v_comp := competencia_de(v_fato);
  select coalesce(max(lote), 0) + 1 into v_lote from medidas_notificacoes where id_contratado = v_re and competencia = v_comp;
  select coalesce(array_agg(distinct u.email), '{}') into v_resp
    from usuario_uts uu join usuarios u on u.email = uu.email
   where uu.id_folha = v_folha and uu.ativo and u.ativo and u.perfil = 'usuario' and not u.geop and not u.acesso_geral;
  if v_nome is null then select (array_agg(o.nome order by length(coalesce(o.nome, '')) desc))[1] into v_nome from ocorrencias o where o.id_contratado = v_re; end if;
  if v_folha_nome is null then select nome into v_folha_nome from uts where id_folha = v_folha; end if;
  v_status := case when v_letra = 'E' then 'Encaminhada ao Jurídico' else 'Aguardando documento' end;
  v_jur := case when v_letra = 'E' then 'Chamado pendente' end;

  insert into medidas_notificacoes (tipo, id_contratado, nome, id_folha, folha, competencia, lote, datas, qtd_faltas, horas, anteriores,
      responsaveis, prazo, status, medida_sugerida, fundamento, aplicada, ocorrencia, medida_letra, medida_aplicada, dias_suspensao, data_aplicacao,
      medida_mais_severa, justificativa_severa, treinamento_reciclagem, juridico_status, avisado_em,
      motivo_base, motivo_fundamentacao, motivo_conduta, data_fato, descricao_fato)
  values ('outros', v_re, v_nome, v_folha, v_folha_nome, v_comp, v_lote, '{}', 0, 0, 0,
      v_resp, current_date + 7, v_status, 'Lançada pelo gestor (outro motivo)', c.base || ' · ' || c.fundamentacao, true, v_oc, v_letra,
      case v_letra when 'A' then 'Advertência verbal' when 'B' then 'Advertência escrita' when 'C' then 'Suspensão de 1 dia' when 'D' then 'Suspensão de 3 dias' else 'Justa causa' end,
      case v_letra when 'C' then 1 when 'D' then 3 end, case when v_letra = 'E' then null else v_ap end,
      v_severa, nullif(trim(p->>'justificativa_severa'), ''), case when v_letra in ('A', 'B', 'C', 'D') then (p->>'treinamento')::boolean end, v_jur, now(),
      c.base, c.fundamentacao, c.conduta, v_fato, trim(p->>'descricao'))
  returning id into v_id;
  perform _med_registrar(v_id, case when v_letra = 'E' then 'juridico' else 'aplicada' end,
    format('Medida por outro motivo: %s · %s. %s ocorrência: %s%s. Fato em %s.', c.fundamentacao, c.conduta, v_oc || 'ª',
      case v_letra when 'A' then 'Advertência verbal' when 'B' then 'Advertência escrita' when 'C' then 'Suspensão de 1 dia' when 'D' then 'Suspensão de 3 dias' else 'Justa causa' end,
      case when v_letra = 'E' then ' proposta (abrir chamado no Jurídico)' else ' aplicada em ' || to_char(v_ap, 'DD/MM/YYYY') || '. Aguardando o documento assinado' end,
      to_char(v_fato, 'DD/MM/YYYY')));
  return jsonb_build_object('id', v_id, 'status', v_status);
end $$;
revoke all on function public.registrar_medida_outros(jsonb) from public, anon;
grant execute on function public.registrar_medida_outros(jsonb) to authenticated;

-- E-mails: medida por outro motivo aparece como "Outro motivo" na coluna de faltas
do $$
declare d text;
begin
  d := pg_get_functiondef('public._email_tabela'::regproc);
  if position('Outro motivo' in d) = 0 then
    d := replace(d, '|| n.qtd_faltas ||', '|| case when n.tipo = ''outros'' then ''Outro motivo'' else n.qtd_faltas::text end ||');
    if position('Outro motivo' in d) = 0 then raise exception '_email_tabela: trecho não encontrado'; end if;
    execute d;
  end if;
  -- Gerar notificações: faltas novas nunca entram numa medida por outro motivo
  d := pg_get_functiondef('public.gerar_medidas'::regproc);
  if position('tipo = ''falta''' in d) = 0 then
    d := replace(d, 'where id_contratado = r.id_contratado and competencia = r.competencia and status in (''Aberta''',
                    'where tipo = ''falta'' and id_contratado = r.id_contratado and competencia = r.competencia and status in (''Aberta''');
    if position('tipo = ''falta''' in d) = 0 then raise exception 'gerar_medidas: trecho não encontrado'; end if;
    execute d;
  end if;
end $$;

