-- 21b · Marcação de ponto regularizada (rodar no SQL Editor do Supabase se ainda não foi aplicado)
-- ---------------------------------------------------------------------
-- B) Marcação de ponto regularizada: a falta some do relatório
-- ---------------------------------------------------------------------
-- Família do relatório (mesmo tipo de relatório): resumo_ocorrencias, falta_debito_bh, apdata_x_sig
alter table public.importacoes add column if not exists fonte text;
update public.importacoes set fonte = case
    when tipo = 'apdata_x_sig' then 'apdata_x_sig'
    when arquivo ilike 'falta e d%' then 'falta_debito_bh'
    when arquivo ilike 'resumo ocorr%' and tipo in ('ocorrencias', 'ocorrencias+horas') then 'resumo_ocorrencias'
  end
 where fonte is null;

-- Em quais famílias de relatório cada falta apareceu, e se sumiu da última importação daquela família
create table if not exists public.ocorrencias_vistas (
  chave text not null,
  fonte text not null,
  importacao_id bigint not null,
  ausente boolean not null default false,
  primary key (chave, fonte)
);
alter table public.ocorrencias_vistas enable row level security;
revoke all on public.ocorrencias_vistas from anon, authenticated;
insert into public.ocorrencias_vistas (chave, fonte, importacao_id)
select o.chave, i.fonte, o.importacao_id from ocorrencias o join importacoes i on i.id = o.importacao_id
 where o.categoria = 'Falta injustificada' and i.fonte is not null
on conflict (chave, fonte) do nothing;

-- Toda importação de ponto registra o que veio no arquivo
create or replace function public._ocorrencias_vistas_marcar(p_importacao bigint, p_linhas jsonb) returns void
language sql security definer set search_path = public as $$
  insert into ocorrencias_vistas (chave, fonte, importacao_id, ausente)
  select distinct x->>'chave', i.fonte, p_importacao, false
    from jsonb_array_elements(p_linhas) x, importacoes i
   where i.id = p_importacao and i.fonte is not null and x->>'chave' is not null
  on conflict (chave, fonte) do update set importacao_id = excluded.importacao_id, ausente = false
$$;
revoke all on function public._ocorrencias_vistas_marcar(bigint, jsonb) from public, anon, authenticated;

do $$
declare d text;
begin
  d := pg_get_functiondef('public.importar_ocorrencias'::regproc);
  if position('_ocorrencias_vistas_marcar' in d) = 0 then
    d := regexp_replace(d, '(\n\s*perform med_aplicar_abonos\(\);)', E'\n  perform _ocorrencias_vistas_marcar(p_importacao, p_linhas);\\1');
    if position('_ocorrencias_vistas_marcar' in d) = 0 then raise exception 'importar_ocorrencias: ponto de inserção não encontrado'; end if;
    execute d;
  end if;
  d := pg_get_functiondef('public.complementar_ocorrencias'::regproc);
  if position('_ocorrencias_vistas_marcar' in d) = 0 then
    d := regexp_replace(d, '(\n\s*update importacoes set)', E'\n  perform _ocorrencias_vistas_marcar(p_importacao, p_linhas);\\1');
    if position('_ocorrencias_vistas_marcar' in d) = 0 then raise exception 'complementar_ocorrencias: ponto de inserção não encontrado'; end if;
    execute d;
  end if;
end $$;

-- Exclusão liberada só dentro da retirada de marcação regularizada
create or replace function public.bloquear_exclusao() returns trigger
language plpgsql as $$
begin
  if tg_table_name in ('usuarios', 'usuario_uts') and current_setting('app.exclusao_usuario', true) = 'on' then
    return old;
  end if;
  if tg_table_name in ('ocorrencias', 'medidas_notificacoes', 'medidas_registros')
     and current_setting('app.exclusao_regularizacao', true) = 'on' then
    return old;
  end if;
  raise exception 'Exclusão não permitida: os dados desta plataforma só podem ser incluídos ou atualizados.';
end $$;

-- Chamado pelo site no fim da importação de um relatório de ponto (depois de todos os lotes).
-- Falta injustificada que já veio antes neste mesmo tipo de relatório, numa UT e data cobertas
-- pelo arquivo novo, e que não veio agora: marcação regularizada.
--  · sai da notificação em aberto (sem medida registrada); notificação vazia é apagada, sem histórico
--  · a falta é retirada da base (deixa de contar no absenteísmo)
--  · se a falta já tem medida registrada, nada muda
--  · se a mesma falta ainda aparece em outro tipo de relatório, só sai quando sumir de todos
create or replace function public.finalizar_importacao(p_importacao bigint, p_uts bigint[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i importacoes%rowtype; v_dias int := 0; v_notif_apag int := 0; v_notif_aj int := 0; n record; v_rest date[];
begin
  if not is_admin() then raise exception 'Apenas administradores podem importar.'; end if;
  select * into i from importacoes where id = p_importacao;
  if not found or i.fonte is null or i.periodo_ini is null or i.periodo_fim is null or coalesce(cardinality(p_uts), 0) = 0 then
    return jsonb_build_object('faltas_regularizadas', 0, 'notificacoes_retiradas', 0, 'notificacoes_ajustadas', 0);
  end if;

  update ocorrencias_vistas v set ausente = true
    from ocorrencias o
   where v.chave = o.chave and v.fonte = i.fonte and v.importacao_id <> p_importacao and not v.ausente
     and o.categoria = 'Falta injustificada' and o.id_folha = any (p_uts) and o.data between i.periodo_ini and i.periodo_fim;

  drop table if exists _reg;
  create temp table _reg on commit drop as
  select o.chave, o.id_contratado, o.data from ocorrencias o
   where o.categoria = 'Falta injustificada' and o.id_folha = any (p_uts) and o.data between i.periodo_ini and i.periodo_fim
     and exists (select 1 from ocorrencias_vistas v where v.chave = o.chave)
     and not exists (select 1 from ocorrencias_vistas v where v.chave = o.chave and not v.ausente)
     and not exists (select 1 from medidas_notificacoes m where m.tipo = 'falta' and m.id_contratado = o.id_contratado
                      and o.data = any (m.datas) and m.status <> 'Aberta');
  select count(*) into v_dias from _reg;
  if v_dias = 0 then
    return jsonb_build_object('faltas_regularizadas', 0, 'notificacoes_retiradas', 0, 'notificacoes_ajustadas', 0);
  end if;

  perform set_config('app.exclusao_regularizacao', 'on', true);
  for n in select m.id, m.datas, m.id_contratado, m.competencia from medidas_notificacoes m
            where m.tipo = 'falta' and m.status = 'Aberta'
              and exists (select 1 from _reg r where r.id_contratado = m.id_contratado and r.data = any (m.datas)) loop
    v_rest := coalesce((select array_agg(x order by x) from unnest(n.datas) x
                         where not exists (select 1 from _reg r where r.id_contratado = n.id_contratado and r.data = x)), '{}');
    if cardinality(v_rest) = 0 then
      delete from medidas_registros where notificacao_id = n.id;
      delete from medidas_notificacoes where id = n.id;
      v_notif_apag := v_notif_apag + 1;
    else
      update medidas_notificacoes set datas = v_rest, qtd_faltas = cardinality(v_rest),
             horas = (select coalesce(sum(o.horas), 0) from ocorrencias o where o.id_contratado = n.id_contratado and o.competencia = n.competencia
                       and o.categoria = 'Falta injustificada' and o.data = any (v_rest)),
             atualizado_em = now()
       where id = n.id;
      v_notif_aj := v_notif_aj + 1;
    end if;
  end loop;
  delete from ocorrencias o using _reg r where o.chave = r.chave;
  delete from ocorrencias_vistas v using _reg r where v.chave = r.chave;
  perform set_config('app.exclusao_regularizacao', 'off', true);
  return jsonb_build_object('faltas_regularizadas', v_dias, 'notificacoes_retiradas', v_notif_apag, 'notificacoes_ajustadas', v_notif_aj);
end $$;
revoke all on function public.finalizar_importacao(bigint, bigint[]) from public, anon;
grant execute on function public.finalizar_importacao(bigint, bigint[]) to authenticated;
