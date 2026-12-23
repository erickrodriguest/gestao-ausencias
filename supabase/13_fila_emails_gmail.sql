-- =====================================================================
-- ATUALIZAÇÃO 8 · Fila de e-mails enviada pelo Gmail (Google Apps Script)
--  • O banco prepara os e-mails: avisos de notificações novas, lembrete
--    diário aos coordenadores (dias úteis, 07:45), relatório semanal aos
--    GEOPs (segunda, 08:15) e alerta do Jurídico (na hora, só ao coordenador)
--  • O script do Google lê a fila a cada 10 minutos e envia pelo Gmail,
--    usando a chave "apps_script" (fica só no banco e no script)
-- Execute depois do 12_matriz_juridico.sql. Pode ser executado mais de uma vez.
-- =====================================================================
-- ---------------------------------------------------------------------
-- 3. Fila de e-mails (o Google Apps Script lê e envia pelo Gmail)
-- ---------------------------------------------------------------------
create table if not exists public.emails_fila (
  id          bigserial primary key,
  chave       text unique,          -- evita duplicar (ex.: lembrete|email|data)
  tipo        text not null,
  para        text[] not null,
  cc          text[] not null default '{}',
  assunto     text not null,
  html        text not null,
  criado_em   timestamptz not null default now(),
  enviado_em  timestamptz,
  tentativas  int not null default 0,
  erro        text
);
alter table public.emails_fila enable row level security;
drop policy if exists emails_fila_sel on public.emails_fila;
create policy emails_fila_sel on public.emails_fila for select to authenticated using (is_admin());
grant select on public.emails_fila to authenticated;
drop trigger if exists no_delete_emails_fila on public.emails_fila;
create trigger no_delete_emails_fila before delete on public.emails_fila for each row execute function public.bloquear_exclusao();

insert into public.app_segredos (nome, valor) values ('apps_script', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '')) on conflict (nome) do nothing;
insert into public.app_segredos (nome, valor) values ('site_url', 'https://erickrodriguest.github.io/gestao-ausencias/') on conflict (nome) do nothing;

create or replace function public._h(t text) returns text language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;')
$$;

create or replace function public._email_html(p_titulo text, p_nome text, p_corpo text, p_botao text) returns text
language sql stable security definer set search_path = public as $$
  select '<div style="font-family:Arial,sans-serif;color:#232323;max-width:720px">'
    || '<div style="background:#232323;color:#fff;padding:16px 20px"><div style="width:60px;height:5px;background:#ff460a;margin-bottom:10px"></div>'
    || '<b style="font-size:18px">Gestão de Ausências · ' || _h(p_titulo) || '</b></div>'
    || '<div style="padding:20px;border:1px solid #e2e2e2;border-top:0;font-size:14px;line-height:1.55">'
    || '<p>Olá, ' || _h(split_part(coalesce(p_nome, ''), ' ', 1)) || '!</p>' || p_corpo
    || '<p style="margin-top:22px"><a href="' || coalesce((select valor from app_segredos where nome = 'site_url'), '') || 'app.html#medidas" '
    || 'style="background:#ff460a;color:#fff;padding:11px 18px;text-decoration:none;border-radius:4px;font-weight:bold">' || _h(p_botao) || '</a></p>'
    || '<p style="font-size:11px;color:#8a8a8a;margin-top:24px">Mensagem automática · Apenas circulação interna · Manserv</p></div></div>'
$$;

create or replace function public._email_tabela(p_ids bigint[]) returns text
language sql stable security definer set search_path = public as $$
  select '<table style="border-collapse:collapse;width:100%;font-size:13px;margin-top:8px"><tr style="text-align:left;background:#f4f4f4">'
    || '<th style="padding:7px">Colaborador</th><th style="padding:7px">UT</th><th style="padding:7px">Faltas</th><th style="padding:7px">Prazo</th><th style="padding:7px">Situação</th></tr>'
    || coalesce(string_agg(
         '<tr><td style="padding:7px;border-bottom:1px solid #eee"><b>' || _h(n.nome) || '</b><br><span style="color:#777">RE ' || n.id_contratado || ' · ' || to_char(n.competencia, 'MM/YYYY') || '</span></td>'
      || '<td style="padding:7px;border-bottom:1px solid #eee;font-size:12px">' || _h(n.folha) || '</td>'
      || '<td style="padding:7px;border-bottom:1px solid #eee">' || n.qtd_faltas || '</td>'
      || '<td style="padding:7px;border-bottom:1px solid #eee;' || case when n.prazo < current_date and n.status in ('Aberta', 'Aguardando documento', 'Documento divergente') then 'color:#c62828;font-weight:bold' else '' end || '">'
      || to_char(n.prazo, 'DD/MM') || case when n.prazo < current_date and n.status in ('Aberta', 'Aguardando documento', 'Documento divergente') then ' (vencido)' else '' end || '</td>'
      || '<td style="padding:7px;border-bottom:1px solid #eee">' || _h(coalesce(case n.juridico_status when 'Chamado pendente' then 'Abrir chamado no Jurídico' when 'Aguardando parecer' then 'Aguardando parecer do Jurídico (chamado ' || n.chamado_numero || ')' end, n.status)) || '</td></tr>',
       '' order by n.prazo, n.nome), '') || '</table>'
  from medidas_notificacoes n where n.id = any (p_ids)
$$;

create or replace function public._pode_enfileirar() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(meu_email(), '') = '' or is_admin()   -- agendamento (sem login) ou administrador
$$;

-- Aviso das notificações novas (após a importação)
create or replace function public.enfileirar_avisos_novas() returns int
language plpgsql security definer set search_path = public as $$
declare r record; u usuarios%rowtype; n int := 0;
begin
  if not _pode_enfileirar() then raise exception 'Apenas administradores.'; end if;
  for r in select e as email, array_agg(n.id) ids from medidas_notificacoes n, unnest(n.responsaveis) e
            where n.avisado_em is null and n.status = 'Aberta' group by e loop
    select * into u from usuarios where email = r.email and ativo and perfil = 'usuario' and not geop;
    if not found then continue; end if;
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'novas|' || r.email || '|' || to_char(now(), 'YYYYMMDDHH24MI'), 'novas', array[r.email],
      format('[Medidas disciplinares] %s nova(s) notificação(ões) para avaliar', cardinality(r.ids)),
      _email_html('Medidas disciplinares', u.nome,
        '<p>Os relatórios de ponto mostram <b>faltas injustificadas</b> para os colaboradores abaixo. Avalie cada caso pela matriz de consequências, '
        || 'informe o <b>absenteísmo acumulado</b> (SIG), registre se a medida foi aplicada e anexe o documento assinado.</p>' || _email_tabela(r.ids),
        'Abrir Medidas disciplinares'))
    on conflict (chave) do nothing;
    update medidas_notificacoes set avisado_em = now() where id = any (r.ids);
    n := n + 1;
  end loop;
  return n;
end $$;

-- Lembrete diário aos coordenadores (inclui pendências jurídicas)
create or replace function public.enfileirar_lembretes() returns int
language plpgsql security definer set search_path = public as $$
declare r record; u usuarios%rowtype; n int := 0; v_venc int; v_jur int;
begin
  if not _pode_enfileirar() then raise exception 'Apenas administradores.'; end if;
  for r in select e as email, array_agg(n.id) ids from medidas_notificacoes n, unnest(n.responsaveis) e
            where n.status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico')
               or n.juridico_status in ('Chamado pendente', 'Aguardando parecer') group by e loop
    select * into u from usuarios where email = r.email and ativo and perfil = 'usuario' and not geop;
    if not found then continue; end if;
    select count(*) filter (where prazo < current_date and status in ('Aberta', 'Aguardando documento', 'Documento divergente')),
           count(*) filter (where juridico_status = 'Chamado pendente')
      into v_venc, v_jur from medidas_notificacoes where id = any (r.ids);
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'lembrete|' || r.email || '|' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD'), 'lembrete', array[r.email],
      format('[Lembrete] %s medida(s) disciplinar(es) pendente(s)%s%s', cardinality(r.ids),
             case when v_venc > 0 then format(' · %s com prazo vencido', v_venc) else '' end,
             case when v_jur > 0 then format(' · %s chamado(s) jurídico(s) a abrir', v_jur) else '' end),
      _email_html('Medidas disciplinares', u.nome,
        '<p>Estas notificações ainda estão em aberto. Você recebe este lembrete todos os dias úteis até concluir cada uma.</p>'
        || case when v_venc > 0 then format('<p style="background:#fdeae6;border-left:3px solid #9c3022;padding:10px"><b>%s</b> notificação(ões) com prazo vencido. A medida deve ser aplicada logo após a falta (imediatidade).</p>', v_venc) else '' end
        || case when v_jur > 0 then format('<p style="background:#fff4e0;border-left:3px solid #b26a00;padding:10px"><b>%s</b> caso(s) aguardando a abertura de chamado no Jurídico. Registre o número do chamado no sistema.</p>', v_jur) else '' end
        || _email_tabela(r.ids), 'Abrir Medidas disciplinares'))
    on conflict (chave) do nothing;
    if found then n := n + 1; end if;
    update medidas_notificacoes set avisado_em = coalesce(avisado_em, now()), ultimo_lembrete = now() where id = any (r.ids);
  end loop;
  return n;
end $$;

-- Relatório semanal aos GEOPs
create or replace function public.enfileirar_relatorio_semanal() returns int
language plpgsql security definer set search_path = public as $$
declare g record; n int := 0; v_ger int; v_ger7 int; v_fin int; v_fin7 int; v_ab int; v_venc int; v_jur int; v_tab text; v_uts int;
begin
  if not _pode_enfileirar() then raise exception 'Apenas administradores.'; end if;
  for g in select u.* from usuarios u where u.ativo and u.perfil = 'usuario' and u.geop loop
    select count(*) into v_uts from usuario_uts where email = g.email and ativo;
    with ns as (select m.* from medidas_notificacoes m where m.id_folha in (select id_folha from usuario_uts where email = g.email and ativo))
    select count(*), count(*) filter (where criado_em >= now() - interval '7 days'),
           count(*) filter (where status in ('Concluída', 'Não aplicada')), count(*) filter (where status in ('Concluída', 'Não aplicada') and concluido_em >= now() - interval '7 days'),
           count(*) filter (where status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico')),
           count(*) filter (where status in ('Aberta', 'Aguardando documento', 'Documento divergente') and prazo < current_date),
           count(*) filter (where juridico_status in ('Chamado pendente', 'Aguardando parecer'))
      into v_ger, v_ger7, v_fin, v_fin7, v_ab, v_venc, v_jur from ns;
    if v_ger = 0 then continue; end if;
    select string_agg(format('<tr><td style="padding:7px;border-bottom:1px solid #eee">%s</td><td style="padding:7px;border-bottom:1px solid #eee">%s</td><td style="padding:7px;border-bottom:1px solid #eee">%s</td><td style="padding:7px;border-bottom:1px solid #eee">%s</td><td style="padding:7px;border-bottom:1px solid #eee;%s">%s</td></tr>',
             _h(coalesce(_nome(x.e), '(sem coordenador)')), x.g, x.f, x.a, case when x.v > 0 then 'color:#c62828;font-weight:bold' else '' end, x.v), '' order by x.a desc)
      into v_tab
      from (select coalesce(e, '(sem coordenador)') e, count(*) g, count(*) filter (where m.status in ('Concluída', 'Não aplicada')) f,
                   count(*) filter (where m.status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico')) a,
                   count(*) filter (where m.status in ('Aberta', 'Aguardando documento', 'Documento divergente') and m.prazo < current_date) v
              from medidas_notificacoes m left join lateral unnest(case when cardinality(m.responsaveis) > 0 then m.responsaveis else array[null::text] end) e on true
             where m.id_folha in (select id_folha from usuario_uts where email = g.email and ativo)
             group by 1) x;
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'semanal|' || g.email || '|' || to_char(now() at time zone 'America/Sao_Paulo', 'IYYY-IW'), 'semanal', array[g.email],
      format('[Medidas disciplinares] Relatório semanal: %s geradas, %s finalizadas, %s em aberto', v_ger, v_fin, v_ab),
      _email_html('Relatório semanal de medidas', g.nome,
        format('<p>Resumo das notificações de medida disciplinar da sua carteira (%s UTs) em %s.</p>', v_uts, to_char(now() at time zone 'America/Sao_Paulo', 'DD/MM/YYYY'))
        || '<table style="border-collapse:collapse;width:100%"><tr>'
        || format('<td style="padding:12px;border:1px solid #eee;text-align:center"><div style="font-size:26px;font-weight:bold;color:#ff460a">%s</div><div style="font-size:12px;color:#555">geradas<br>(%s nesta semana)</div></td>', v_ger, v_ger7)
        || format('<td style="padding:12px;border:1px solid #eee;text-align:center"><div style="font-size:26px;font-weight:bold;color:#2e7d32">%s</div><div style="font-size:12px;color:#555">finalizadas<br>(%s nesta semana)</div></td>', v_fin, v_fin7)
        || format('<td style="padding:12px;border:1px solid #eee;text-align:center"><div style="font-size:26px;font-weight:bold;color:%s">%s</div><div style="font-size:12px;color:#555">em aberto<br>(%s com prazo vencido)</div></td>', case when v_venc > 0 then '#9c3022' else '#ff460a' end, v_ab, v_venc)
        || format('<td style="padding:12px;border:1px solid #eee;text-align:center"><div style="font-size:26px;font-weight:bold;color:#b26a00">%s</div><div style="font-size:12px;color:#555">no Jurídico<br>(chamado/parecer)</div></td>', v_jur)
        || '</tr></table><h3 style="font-size:15px;margin:18px 0 4px">Por coordenador</h3>'
        || '<table style="border-collapse:collapse;width:100%;font-size:13px"><tr style="text-align:left;background:#f4f4f4"><th style="padding:7px">Coordenador</th><th style="padding:7px">Geradas</th><th style="padding:7px">Finalizadas</th><th style="padding:7px">Em aberto</th><th style="padding:7px">Vencidas</th></tr>'
        || coalesce(v_tab, '') || '</table>', 'Abrir Medidas disciplinares'))
    on conflict (chave) do nothing;
    if found then n := n + 1; end if;
  end loop;
  return n;
end $$;

-- Alerta jurídico: e-mail somente ao(s) coordenador(es) da UT (sem cópia)
create or replace function public._med_alerta_juridico() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_hist text; v_para text[];
begin
  if new.juridico_status = 'Chamado pendente' and old.juridico_status is distinct from 'Chamado pendente' then
    v_para := coalesce((select array_agg(distinct u.email) from usuarios u where u.email = any (new.responsaveis) and u.ativo and not u.geop), '{}');
    if cardinality(v_para) = 0 then return new; end if;   -- sem coordenador: o caso aparece no site (Pendências jurídicas)
    select string_agg(coalesce(b.ocorrencia || 'ª ', '') || lower(b.medida) || ' ' || to_char(b.data_aplicacao, 'DD/MM/YY'), ' · ' order by b.data_aplicacao)
      into v_hist from medidas_biblioteca b where b.id_contratado = new.id_contratado;
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'juridico|' || new.id, 'juridico', v_para,
      format('[Ação necessária] Abrir chamado no Jurídico · %s atingiu %s', new.nome,
             case new.medida_letra when 'E' then 'a 6ª ocorrência (justa causa)' when 'T2' then 'o 2º telegrama' when 'C' then 'a 1ª suspensão' when 'D' then 'a 2ª suspensão' else lower(new.medida_aplicada) end),
      _email_html('Alerta jurídico', _nome(v_para[1]),
        '<p>O colaborador abaixo atingiu um marco que exige avaliação do <b>setor Jurídico</b> sobre a dispensa por justa causa (CLT, art. 482). '
        || 'Abra um chamado para o Jurídico e <b>registre o número do chamado no sistema</b>. Depois, registre o parecer (JC aprovada ou não aprovada).</p>'
        || format('<div style="border:1px solid #f0c36d;background:#fff8e6;padding:10px 12px;color:#8a5a00"><b>Marco atingido: %s%s</b></div>',
             _h(coalesce(new.medida_aplicada, 'Justa causa')), coalesce(', aplicada em ' || to_char(new.data_aplicacao, 'DD/MM/YYYY'), ''))
        || '<table style="width:100%;font-size:13px;margin-top:10px;border-collapse:collapse">'
        || format('<tr><td style="padding:4px 0;color:#666;width:40%%">Colaborador</td><td>%s · RE %s</td></tr>', _h(new.nome), new.id_contratado)
        || format('<tr><td style="padding:4px 0;color:#666">UT</td><td>%s</td></tr>', _h(new.folha))
        || format('<tr><td style="padding:4px 0;color:#666">Absenteísmo acumulado</td><td>%s%% (informado pelo coordenador, SIG)</td></tr>', coalesce(new.absenteismo::text, '-'))
        || format('<tr><td style="padding:4px 0;color:#666">Histórico no sistema</td><td>%s</td></tr>', _h(coalesce(v_hist, '-')))
        || '</table>', 'Registrar o nº do chamado'))
    on conflict (chave) do nothing;
  end if;
  return new;
end $$;
drop trigger if exists med_alerta_juridico on public.medidas_notificacoes;
create trigger med_alerta_juridico after update on public.medidas_notificacoes for each row execute function public._med_alerta_juridico();

-- E-mail de teste (administrador)
create or replace function public.enfileirar_email_teste(p_para text) returns bigint
language plpgsql security definer set search_path = public as $$
declare v_id bigint;
begin
  if not is_admin() then raise exception 'Apenas administradores.'; end if;
  insert into emails_fila (chave, tipo, para, assunto, html) values ('teste|' || clock_timestamp(), 'teste', array[lower(trim(p_para))],
    '[Gestão de Ausências] E-mail de teste',
    _email_html('E-mail de teste', _nome(lower(trim(p_para))), '<p>Se você recebeu esta mensagem, o envio automático pelo Gmail está funcionando.</p>', 'Abrir o sistema'))
  returning id into v_id;
  return v_id;
end $$;

-- API usada pelo Google Apps Script (protegida pela chave "apps_script")
create or replace function public.emails_pendentes(p_chave text, p_limite int default 40)
returns table (id bigint, para text[], cc text[], assunto text, html text)
language plpgsql security definer set search_path = public as $$
begin
  if p_chave is null or p_chave <> (select valor from app_segredos where nome = 'apps_script') then raise exception 'Chave inválida.'; end if;
  return query select f.id, f.para, f.cc, f.assunto, f.html from emails_fila f
    where f.enviado_em is null and f.tentativas < 5
      and (f.tipo in ('juridico', 'teste') or f.criado_em > now() - interval '20 hours')   -- lembretes antigos não se acumulam
    order by f.id limit least(greatest(p_limite, 1), 90);
end $$;

create or replace function public.marcar_email(p_chave text, p_id bigint, p_erro text default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_chave is null or p_chave <> (select valor from app_segredos where nome = 'apps_script') then raise exception 'Chave inválida.'; end if;
  if p_erro is null then update emails_fila set enviado_em = now(), erro = null where id = p_id;
  else update emails_fila set tentativas = tentativas + 1, erro = left(p_erro, 500) where id = p_id; end if;
end $$;

revoke all on function public.emails_pendentes(text, int), public.marcar_email(text, bigint, text) from public;
grant execute on function public.emails_pendentes(text, int), public.marcar_email(text, bigint, text) to anon, authenticated;
revoke all on function public.enfileirar_avisos_novas(), public.enfileirar_lembretes(), public.enfileirar_relatorio_semanal(), public.enfileirar_email_teste(text) from public, anon;
grant execute on function public.enfileirar_avisos_novas(), public.enfileirar_lembretes(), public.enfileirar_relatorio_semanal(), public.enfileirar_email_teste(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Agendamento: o banco prepara os e-mails; o Apps Script envia
--    (substitui os agendamentos da função medidas-avisos)
-- ---------------------------------------------------------------------
do $$
begin
  if to_regclass('cron.job') is not null then
    perform cron.unschedule(jobid) from cron.job where jobname in ('medidas-lembrete-diario', 'medidas-relatorio-semanal', 'medidas-fila-lembretes', 'medidas-fila-semanal');
    perform cron.schedule('medidas-fila-lembretes', '45 10 * * 1-5', 'select public.enfileirar_lembretes()');      -- 07:45 Brasília
    perform cron.schedule('medidas-fila-semanal',   '15 11 * * 1',   'select public.enfileirar_relatorio_semanal()'); -- seg 08:15
  end if;
end $$;
