-- =====================================================================
-- 19 · Correção: importação do Manserv Med e "Gerar notificações"
--      paravam com "canceling statement due to statement timeout".
-- Causa: a revisão das notificações por atestado (arquivo 17) rodava a
-- cada linha importada e comparava nomes sem índice.
-- Correção: nome normalizado gravado e indexado, revisão uma única vez
-- ao fim da importação e busca só nas datas relevantes.
-- Pode rodar mais de uma vez. Não apaga nada.
-- =====================================================================

-- 1) Sai o gatilho por linha (era o que estourava o tempo)
drop trigger if exists med_atestados_revisar on public.atestados_med;

-- 2) Nome normalizado gravado e indexado
alter table public.atestados_med add column if not exists paciente_norm text
  generated always as (public._norm_nome(paciente)) stored;
create index if not exists atm_pac_norm_idx on public.atestados_med (paciente_norm text_pattern_ops);
create index if not exists atm_folha_pac_idx on public.atestados_med (id_folha, paciente_norm text_pattern_ops);
create index if not exists atm_datas_idx on public.atestados_med (data_consulta);
create index if not exists medn_contr_comp_idx on public.medidas_notificacoes (id_contratado, competencia);

-- 3) Busca dos dias com atestado usando o índice e só no intervalo das faltas
create or replace function public._datas_atestado(p_nome text, p_folha bigint, p_datas date[]) returns date[]
language plpgsql stable security definer set search_path = public as $$
declare v_n text := _norm_nome(p_nome); v_ini date; v_fim date; r date[];
begin
  if length(v_n) < 8 or coalesce(cardinality(p_datas), 0) = 0 then return '{}'; end if;
  select min(x), max(x) into v_ini, v_fim from unnest(p_datas) x;
  select coalesce(array_agg(distinct d order by d), '{}') into r
  from (
    select a.data_consulta, a.data_termino, a.dias_afastamento from atestados_med a
     where a.paciente_norm = v_n and a.data_consulta <= v_fim and a.data_consulta >= v_ini - 60
    union all
    select a.data_consulta, a.data_termino, a.dias_afastamento from atestados_med a
     where a.id_folha = p_folha and a.paciente_norm like v_n || '%' and a.paciente_norm <> v_n
       and a.data_consulta <= v_fim and a.data_consulta >= v_ini - 60
  ) a,
  lateral generate_series(a.data_consulta,
     greatest(a.data_consulta, coalesce(a.data_termino, a.data_consulta + (greatest(coalesce(a.dias_afastamento, 1), 1)::int - 1))),
     interval '1 day') g(dia),
  lateral (select g.dia::date d) x
  where x.d = any (p_datas);
  return r;
end $$;

-- 4) Revisão das notificações em aberto: só olha quem tem atestado no período
create or replace function public.med_aplicar_atestados() returns int
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; v_cob date[]; v_rest date[]; v_horas numeric; k int := 0;
begin
  for n in
    select m.* from medidas_notificacoes m
     where m.status = 'Aberta'
       and exists (select 1 from atestados_med a
                    where (a.paciente_norm = _norm_nome(m.nome) or (a.id_folha = m.id_folha and a.paciente_norm like _norm_nome(m.nome) || '%'))
                      and a.data_consulta <= (select max(x) from unnest(m.datas) x)
                      and a.data_consulta >= (select min(x) from unnest(m.datas) x) - 60)
  loop
    v_cob := _datas_atestado(n.nome, n.id_folha, n.datas);
    if cardinality(v_cob) = 0 then continue; end if;
    v_rest := coalesce((select array_agg(x order by x) from unnest(n.datas) x where not (x = any (v_cob))), '{}');
    if cardinality(v_rest) = 0 then
      update medidas_notificacoes set status = 'Coberta por atestado', datas_atestado = (select array_agg(distinct x order by x) from unnest(datas_atestado || v_cob) x),
             concluido_em = now(), atualizado_em = now(),
             observacao = coalesce(observacao || ' ', '') || 'Faltas cobertas por atestado no Manserv Med (não ajustado no prazo).'
       where id = n.id;
      perform _med_registrar(n.id, 'atualizacao', format('Encerrada automaticamente: atestado no Manserv Med para %s. Não entra em medida disciplinar.',
        (select string_agg(to_char(x, 'DD/MM'), ', ' order by x) from unnest(v_cob) x)));
    else
      select coalesce(sum(o.horas), 0) into v_horas from ocorrencias o
       where o.id_contratado = n.id_contratado and o.competencia = n.competencia and o.categoria = 'Falta injustificada' and o.data = any (v_rest);
      update medidas_notificacoes set datas = v_rest, qtd_faltas = cardinality(v_rest), horas = v_horas,
             datas_atestado = (select array_agg(distinct x order by x) from unnest(datas_atestado || v_cob) x), atualizado_em = now()
       where id = n.id;
      perform _med_registrar(n.id, 'atualizacao', format('%s falta(s) retirada(s): atestado no Manserv Med para %s.', cardinality(v_cob),
        (select string_agg(to_char(x, 'DD/MM'), ', ' order by x) from unnest(v_cob) x)));
    end if;
    k := k + 1;
  end loop;
  return k;
end $$;
revoke all on function public.med_aplicar_atestados() from public, anon, authenticated;

-- 5) Importação de atestados: revisão uma única vez, no fim
do $$
declare d text;
begin
  d := pg_get_functiondef('public.importar_atestados'::regproc);
  if position('med_aplicar_atestados' in d) = 0 then
    d := replace(d, '  update importacoes set inseridas = inseridas + v_ins',
                    '  perform med_aplicar_atestados();' || chr(10) || '  update importacoes set inseridas = inseridas + v_ins');
    if position('med_aplicar_atestados' in d) = 0 then raise exception 'importar_atestados: ponto de inserção não encontrado'; end if;
    execute d;
  end if;
end $$;
