-- =====================================================================
-- ATUALIZAÇÃO 6 · Agendamento dos e-mails das medidas disciplinares
--   • Lembrete diário aos coordenadores: dias úteis, 08:00 (Brasília)
--   • Relatório semanal aos GEOPs: segundas-feiras, 08:30 (Brasília)
--
-- ANTES DE EXECUTAR: troque COLE_AQUI_O_PROJECT_URL (linha abaixo) pelo
-- endereço do seu projeto Supabase, o mesmo que está no config.js
-- (ex.: https://abcdefghijk.supabase.co). Mantenha as aspas simples.
-- Pode ser executado mais de uma vez.
-- =====================================================================
insert into public.app_segredos (nome, valor) values ('url_projeto', 'COLE_AQUI_O_PROJECT_URL')
on conflict (nome) do update set valor = excluded.valor;

create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public._disparar_avisos(p_tipo text) returns bigint
language plpgsql security definer set search_path = public, extensions as $$
declare v_url text; v_seg text;
begin
  select valor into v_url from public.app_segredos where nome = 'url_projeto';
  select valor into v_seg from public.app_segredos where nome = 'cron';
  if v_url is null or v_url like 'COLE_AQUI%' then
    raise exception 'Troque COLE_AQUI_O_PROJECT_URL pelo endereço do projeto no arquivo 07_agendar_emails.sql e execute de novo.';
  end if;
  return net.http_post(
    url := rtrim(v_url, '/') || '/functions/v1/medidas-avisos',
    body := jsonb_build_object('tipo', p_tipo),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', v_seg),
    timeout_milliseconds := 60000);
end $$;
revoke all on function public._disparar_avisos(text) from public, anon, authenticated;

-- (Re)cria os agendamentos. Horários em UTC: 11:00 UTC = 08:00 em Brasília.
select cron.unschedule(jobid) from cron.job where jobname in ('medidas-lembrete-diario', 'medidas-relatorio-semanal');
select cron.schedule('medidas-lembrete-diario',   '0 11 * * 1-5', $$select public._disparar_avisos('diario')$$);
select cron.schedule('medidas-relatorio-semanal', '30 11 * * 1',  $$select public._disparar_avisos('semanal')$$);

-- Para testar na hora (opcional), execute só uma destas linhas:
--   select public._disparar_avisos('diario');
--   select public._disparar_avisos('semanal');
