-- =====================================================================
-- 20 · Falta abonada depois sai da notificação (igual ao atestado)
-- Ao reimportar o ponto, se o dia deixou de ser "Falta injustificada"
-- (abonado, compensado, atestado lançado no ponto), ele sai da
-- notificação em aberto. Se todos os dias forem abonados, a notificação
-- é encerrada como "Falta abonada" (fica no histórico, não é apagada).
-- Dias não abonados continuam em aberto aguardando os responsáveis.
-- Pode rodar mais de uma vez. Não apaga nada.
-- =====================================================================

alter table public.medidas_notificacoes add column if not exists datas_abonadas date[] not null default '{}';
alter table public.medidas_notificacoes drop constraint if exists medidas_notificacoes_status_check;
alter table public.medidas_notificacoes add constraint medidas_notificacoes_status_check check (status = any (array[
  'Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico', 'Concluída', 'Não aplicada',
  'Coberta por atestado', 'Falta abonada']));
create index if not exists ocorrencias_contr_data_idx on public.ocorrencias (id_contratado, data) where categoria = 'Falta injustificada';

create or replace function public.med_aplicar_abonos() returns int
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; v_ab date[]; v_rest date[]; v_horas numeric; k int := 0;
begin
  for n in
    select m.* from medidas_notificacoes m
     where m.status = 'Aberta'
       and exists (select 1 from unnest(m.datas) x
                    where not exists (select 1 from ocorrencias o where o.id_contratado = m.id_contratado and o.data = x and o.categoria = 'Falta injustificada'))
  loop
    select coalesce(array_agg(x order by x), '{}') into v_ab from unnest(n.datas) x
     where not exists (select 1 from ocorrencias o where o.id_contratado = n.id_contratado and o.data = x and o.categoria = 'Falta injustificada');
    if cardinality(v_ab) = 0 then continue; end if;
    v_rest := coalesce((select array_agg(x order by x) from unnest(n.datas) x where not (x = any (v_ab))), '{}');
    if cardinality(v_rest) = 0 then
      update medidas_notificacoes set status = 'Falta abonada', datas_abonadas = (select array_agg(distinct x order by x) from unnest(datas_abonadas || v_ab) x),
             concluido_em = now(), atualizado_em = now(),
             observacao = coalesce(observacao || ' ', '') || 'Falta(s) abonada(s) no ponto após a notificação.'
       where id = n.id;
      perform _med_registrar(n.id, 'atualizacao', format('Encerrada automaticamente: falta abonada no ponto em %s. Não entra em medida disciplinar.',
        (select string_agg(to_char(x, 'DD/MM'), ', ' order by x) from unnest(v_ab) x)));
    else
      select coalesce(sum(o.horas), 0) into v_horas from ocorrencias o
       where o.id_contratado = n.id_contratado and o.competencia = n.competencia and o.categoria = 'Falta injustificada' and o.data = any (v_rest);
      update medidas_notificacoes set datas = v_rest, qtd_faltas = cardinality(v_rest), horas = v_horas,
             datas_abonadas = (select array_agg(distinct x order by x) from unnest(datas_abonadas || v_ab) x), atualizado_em = now()
       where id = n.id;
      perform _med_registrar(n.id, 'atualizacao', format('%s falta(s) retirada(s): abonada(s) no ponto em %s. As demais continuam em aberto.', cardinality(v_ab),
        (select string_agg(to_char(x, 'DD/MM'), ', ' order by x) from unnest(v_ab) x)));
    end if;
    k := k + 1;
  end loop;
  return k;
end $$;
revoke all on function public.med_aplicar_abonos() from public, anon, authenticated;

-- Roda no fim da importação do ponto e no fim de "Gerar notificações"
do $$
declare d text;
begin
  d := pg_get_functiondef('public.importar_ocorrencias'::regproc);
  if position('med_aplicar_abonos' in d) = 0 then
    d := regexp_replace(d, '(\n\s*update importacoes set)', E'\n  perform med_aplicar_abonos();\\1');
    if position('med_aplicar_abonos' in d) = 0 then raise exception 'importar_ocorrencias: ponto de inserção não encontrado'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('public.gerar_medidas'::regproc);
  if position('med_aplicar_abonos' in d) = 0 then
    d := replace(d, '  perform med_aplicar_atestados();', '  perform med_aplicar_atestados();' || chr(10) || '  perform med_aplicar_abonos();');
    if position('med_aplicar_abonos' in d) = 0 then raise exception 'gerar_medidas: ponto de inserção não encontrado'; end if;
    execute d;
  end if;
end $$;

select public.med_aplicar_abonos();
