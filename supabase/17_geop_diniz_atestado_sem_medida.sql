-- =====================================================================
-- 17 · José Diniz (GEOP) e faltas cobertas por atestado
-- Falta injustificada com atestado no Manserv Med para o mesmo dia não
-- entra em medida disciplinar: o atestado só não foi ajustado no prazo.
-- Pode rodar mais de uma vez. Não apaga nada.
-- =====================================================================

-- 1) José Diniz: GEOP das UTs Vale, GE Celma, Rios D'Or, Shoppings e Rio Design
insert into public.usuarios (email, nome, perfil, acesso_geral, ativo, aliases, geop, gestor_planos, adm_ut)
values ('jose.diniz@manserv.com.br', 'José Diniz', 'usuario', false, true, array['JOSE DINIZ'], true, true, false)
on conflict (email) do update set ativo = true, geop = true, gestor_planos = true, adm_ut = false, acesso_geral = false,
  aliases = (select array_agg(distinct a) from unnest(usuarios.aliases || excluded.aliases) a)
  where usuarios.perfil = 'usuario';

-- 2) Nova situação: Coberta por atestado
alter table public.medidas_notificacoes add column if not exists datas_atestado date[] not null default '{}';
alter table public.medidas_notificacoes drop constraint if exists medidas_notificacoes_status_check;
alter table public.medidas_notificacoes add constraint medidas_notificacoes_status_check check (status = any (array[
  'Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico', 'Concluída', 'Não aplicada', 'Coberta por atestado']));

-- Nome sem acento, em maiúsculas e com espaços simples (os relatórios de ponto cortam o nome em 30 letras)
create or replace function public._norm_nome(p text) returns text
language sql immutable as $$
  select regexp_replace(upper(translate(trim(coalesce(p, '')),
    'áàâãäéèêëíìîïóòôõöúùûüçñÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑ', 'aaaaaeeeeiiiiooooouuuucnAAAAAEEEEIIIIOOOOOUUUUCN')), '\s+', ' ', 'g')
$$;

-- Dias (entre p_datas) cobertos por algum atestado do colaborador, qualquer que seja o status do atestado.
-- Casa o colaborador pelo nome: nome completo igual, ou nome cortado do ponto + mesma UT.
create or replace function public._datas_atestado(p_nome text, p_folha bigint, p_datas date[]) returns date[]
language sql stable security definer set search_path = public as $$
  with nm as (select _norm_nome(p_nome) n)
  select coalesce(array_agg(distinct d order by d), '{}')
  from atestados_med a, nm,
       lateral generate_series(a.data_consulta,
                               greatest(a.data_consulta, coalesce(a.data_termino, a.data_consulta + (greatest(coalesce(a.dias_afastamento, 1), 1)::int - 1))),
                               interval '1 day') g(dia),
       lateral (select g.dia::date d) x
  where a.data_consulta is not null and length(nm.n) >= 8
    and (_norm_nome(a.paciente) = nm.n or (a.id_folha = p_folha and _norm_nome(a.paciente) like nm.n || '%'))
    and x.d = any (p_datas)
$$;

-- Ajusta as notificações em aberto (ainda sem medida registrada) quando chega um atestado
create or replace function public.med_aplicar_atestados() returns int
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; v_cob date[]; v_rest date[]; v_horas numeric; k int := 0;
begin
  for n in select * from medidas_notificacoes where status = 'Aberta' loop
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

-- Ao importar atestados, as notificações em aberto são revistas na hora
create or replace function public._med_atestados_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin perform med_aplicar_atestados(); return null; end $$;
drop trigger if exists med_atestados_revisar on public.atestados_med;
create trigger med_atestados_revisar after insert or update on public.atestados_med
  for each statement execute function public._med_atestados_trg();

-- 3) Geração de notificações: ignora dias com atestado
CREATE OR REPLACE FUNCTION public.gerar_medidas(p_competencia date DEFAULT NULL::date)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  r record; cobertas date[]; novas date[]; v_aberta medidas_notificacoes%rowtype;
  v_ant int; v_resp text[]; v_med text; v_fund text; v_lote int; v_id bigint;
  n_novas int := 0; n_atual int := 0; v_datas date[]; v_horas numeric;
begin
  if not is_admin() then raise exception 'Apenas administradores geram notificações.'; end if;
  for r in
    select o.id_contratado, o.competencia,
           (array_agg(o.nome order by length(coalesce(o.nome, '')) desc))[1] as nome,
           (array_agg(o.id_folha order by o.data desc))[1] as id_folha,
           (array_agg(o.folha order by o.data desc))[1] as folha,
           array_agg(distinct o.data) as datas
    from ocorrencias o
    where o.categoria = 'Falta injustificada' and (p_competencia is null or o.competencia = p_competencia)
    group by o.id_contratado, o.competencia
  loop
    select coalesce(array_agg(x), '{}') into cobertas
      from medidas_notificacoes n, unnest(n.datas) x
     where n.id_contratado = r.id_contratado and n.competencia = r.competencia;
    select coalesce(array_agg(x order by x), '{}') into novas from unnest(r.datas) x where not (x = any (cobertas));
    -- dias cobertos por atestado no Manserv Med não entram em medida (o atestado só não foi ajustado no prazo)
    novas := coalesce((select array_agg(x order by x) from unnest(novas) x where not (x = any (_datas_atestado(r.nome, r.id_folha, novas)))), '{}');
    if coalesce(array_length(novas, 1), 0) = 0 then continue; end if;

    select count(*) into v_ant from medidas_biblioteca b
     where b.id_contratado = r.id_contratado and b.data_aplicacao >= r.competencia - interval '12 months' and b.medida not ilike 'Convocação%';
    select coalesce(array_agg(distinct u.email), '{}') into v_resp
      from usuario_uts uu join usuarios u on u.email = uu.email
     where uu.id_folha = r.id_folha and uu.ativo and u.ativo and u.perfil = 'usuario' and not u.geop and not u.acesso_geral;

    select * into v_aberta from medidas_notificacoes
     where id_contratado = r.id_contratado and competencia = r.competencia and status in ('Aberta', 'Aguardando documento', 'Documento divergente')
     order by lote desc limit 1;

    if found then
      -- faltas novas entram na notificação que ainda está em aberto
      v_datas := (select array_agg(x order by x) from unnest(v_aberta.datas || novas) x);
      select coalesce(sum(o.horas), 0) into v_horas from ocorrencias o
       where o.id_contratado = r.id_contratado and o.competencia = r.competencia and o.categoria = 'Falta injustificada' and o.data = any (v_datas);
      select m.medida, m.fundamento into v_med, v_fund from _medida_sugerida(array_length(v_datas, 1), v_aberta.anteriores, _maior_sequencia(v_datas)) m;
      update medidas_notificacoes set datas = v_datas, qtd_faltas = array_length(v_datas, 1), horas = v_horas,
             medida_sugerida = v_med, fundamento = v_fund, responsaveis = case when cardinality(v_resp) > 0 then v_resp else responsaveis end,
             atualizado_em = now()
       where id = v_aberta.id;
      perform _med_registrar(v_aberta.id, 'atualizacao', format('%s falta(s) nova(s) incluída(s) após importação.', array_length(novas, 1)));
      n_atual := n_atual + 1;
    else
      select coalesce(max(lote), 0) + 1 into v_lote from medidas_notificacoes where id_contratado = r.id_contratado and competencia = r.competencia;
      select coalesce(sum(o.horas), 0) into v_horas from ocorrencias o
       where o.id_contratado = r.id_contratado and o.competencia = r.competencia and o.categoria = 'Falta injustificada' and o.data = any (novas);
      select m.medida, m.fundamento into v_med, v_fund from _medida_sugerida(array_length(novas, 1), v_ant, _maior_sequencia(novas)) m;
      insert into medidas_notificacoes (id_contratado, nome, id_folha, folha, competencia, lote, datas, qtd_faltas, horas, anteriores, medida_sugerida, fundamento, responsaveis, prazo)
      values (r.id_contratado, r.nome, r.id_folha, r.folha, r.competencia, v_lote, novas, array_length(novas, 1), v_horas, v_ant, v_med, v_fund, v_resp, current_date + 7)
      returning id into v_id;
      perform _med_registrar(v_id, 'criacao', format('Notificação gerada: %s falta(s) injustificada(s).', array_length(novas, 1)));
      n_novas := n_novas + 1;
    end if;
  end loop;
  -- notificações em aberto sem coordenador: tenta de novo (vínculo feito depois)
  update medidas_notificacoes n set responsaveis = sub.r, atualizado_em = now()
  from (select uu.id_folha, array_agg(distinct u.email) r
          from usuario_uts uu join usuarios u on u.email = uu.email
         where uu.ativo and u.ativo and u.perfil = 'usuario' and not u.geop and not u.acesso_geral
         group by uu.id_folha) sub
  where sub.id_folha = n.id_folha and cardinality(n.responsaveis) = 0
    and n.status in ('Aberta', 'Aguardando documento', 'Documento divergente');
  perform med_aplicar_atestados();
  return jsonb_build_object('novas', n_novas, 'atualizadas', n_atual);
end $function$;

-- 4) Aplica agora: vínculos do José Diniz e revisão das notificações em aberto
select public.recalcular_acessos();
select public.med_aplicar_atestados();
