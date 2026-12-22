-- =====================================================================
-- ATUALIZAÇÃO 6
--  1. Desempenho: leitura rápida para todos os perfis (corrige "usuários
--     sem dados" causado pelo tempo-limite do Supabase)
--  2. GEOP por carteira: cada GEOP vê só as UTs em que aparece como GEOP
--     na planilha "Relação UTs Gerencia CH e TL"
--  3. Medidas disciplinares: notificações por faltas na competência,
--     acompanhamento do coordenador, documento lido e biblioteca
-- ---------------------------------------------------------------------
-- • Não apaga nenhum dado. Pode ser executado mais de uma vez.
-- • Execute depois dos arquivos 01 a 05.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. DESEMPENHO DAS PERMISSÕES
--    Antes, cada linha lida disparava consultas de permissão. Agora a
--    permissão é calculada UMA vez por consulta.
-- ---------------------------------------------------------------------
alter table public.usuarios add column if not exists geop boolean not null default false;
comment on column public.usuarios.geop is 'GEOP: vê as UTs em que aparece na coluna GEOP da planilha de UTs e os coordenadores dessas UTs';

create or replace function public.ve_tudo() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and (perfil = 'admin' or acesso_geral))
$$;

create or replace function public.minhas_folhas() returns bigint[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(uu.id_folha), '{}')
  from usuario_uts uu join usuarios u on u.email = uu.email
  where uu.email = meu_email() and uu.ativo and u.ativo
$$;

create or replace function public.eh_geop() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and perfil = 'usuario' and geop)
$$;

-- Usuários que um GEOP enxerga: quem tem vínculo com alguma UT da carteira dele
create or replace function public.usuarios_visiveis() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct uu.email), '{}')
  from usuario_uts uu
  where uu.ativo and eh_geop() and uu.id_folha = any (minhas_folhas())
$$;

create or replace function public.pode_ver_folha(p_folha bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select ve_tudo() or p_folha = any (minhas_folhas())
$$;

-- Recria as regras de leitura no formato rápido
do $$
declare r record;
begin
  for r in select * from (values
      ('uts', 'uts_sel'), ('ocorrencias', 'oc_sel'), ('horas_base', 'hb_sel'),
      ('atestados_med', 'atm_sel'), ('atestado_tratativas', 'trat_sel')) as t(tabela, politica) loop
    if to_regclass('public.' || r.tabela) is not null then
      execute format('drop policy if exists %I on public.%I', r.politica, r.tabela);
      execute format('create policy %I on public.%I for select to authenticated using ((select ve_tudo()) or id_folha = any (coalesce((select minhas_folhas()), ''{}''::bigint[])))', r.politica, r.tabela);
    end if;
  end loop;
end $$;

create index if not exists usuario_uts_folha_idx on public.usuario_uts (id_folha) where ativo;
create index if not exists ocorrencias_cat_idx on public.ocorrencias (categoria, competencia);

-- ---------------------------------------------------------------------
-- 2. GEOP POR CARTEIRA
-- ---------------------------------------------------------------------
-- Célio e Tarso (antes "acesso geral") passam a ser GEOP: veem só a carteira deles
update public.usuarios set geop = true, acesso_geral = false, gestor_planos = true
where perfil = 'usuario' and (acesso_geral or email in ('celio.neves@manserv.com.br', 'tarso.lima@manserv.com.br'))
  and not geop;

-- Planilha "Relação UTs Gerencia CH e TL" atualizada (dez/2026):
-- 4 UTs de Macaé passaram para Hugo Martins e entrou a UT 70669003
update public.uts set coordenador = 'HUGO MARTINS'
where id_folha in (70599002, 70430003, 70430004, 70430005) and coalesce(coordenador, '') in ('', 'EVALDO PIMENTA');
insert into public.uts (id_folha, codigo_ut, nome, coligada, status, geop, coordenador, supervisor, administrativo)
values (70669003, '5070669003', 'FERROPORT-LIMP.PRED-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'CAROLINA SOBRAL', 'ERICK RODRIGUES')
on conflict (id_folha) do nothing;

-- Vincula GEOPs (coluna GEOP) e coordenadores (coluna COORDENADOR) às UTs
do $$ begin perform public.recalcular_acessos(); end $$;

create or replace function public.meu_perfil() returns json
language sql stable security definer set search_path = public as $$
  select row_to_json(x) from (
    select email, nome, perfil, acesso_geral, ativo, geop,
           gestor_planos or perfil = 'admin' or geop as gestor_planos
    from usuarios where email = meu_email()
  ) x
$$;

create or replace function public.eh_gestor_planos() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and (perfil = 'admin' or gestor_planos or geop))
$$;

-- Quem cada um enxerga na lista de usuários e nos vínculos
drop policy if exists usuarios_sel on public.usuarios;
create policy usuarios_sel on public.usuarios for select to authenticated
  using (email = (select meu_email()) or (select ve_tudo()) or email = any (coalesce((select usuarios_visiveis()), '{}'::text[])));

drop policy if exists uu_sel on public.usuario_uts;
create policy uu_sel on public.usuario_uts for select to authenticated
  using (email = (select meu_email()) or (select ve_tudo())
         or ((select eh_geop()) and id_folha = any (coalesce((select minhas_folhas()), '{}'::bigint[]))));

-- Planos: o GEOP vê os planos da carteira dele (e os que criou)
create or replace function public.pode_ver_plano(p_plano bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select ve_tudo() or exists (
    select 1 from planos_acao p where p.id = p_plano
      and (p.responsavel_email = meu_email() or p.criado_por = meu_email()
           or (eh_gestor_planos() and p.responsavel_email = any (usuarios_visiveis()))))
$$;

create or replace function public._validar_plano_carteira() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if not ve_tudo() and not (new.responsavel_email = any (usuarios_visiveis())) then
    raise exception 'O responsável precisa ser coordenador de uma UT da sua carteira.';
  end if;
  return new;
end $$;
drop trigger if exists validar_plano_carteira on public.planos_acao;
create trigger validar_plano_carteira before insert on public.planos_acao
  for each row execute function public._validar_plano_carteira();

-- ---------------------------------------------------------------------
-- 3. MEDIDAS DISCIPLINARES
-- ---------------------------------------------------------------------
create table if not exists public.medidas_notificacoes (
  id              bigserial primary key,
  id_contratado   bigint not null,
  nome            text,
  id_folha        bigint not null,
  folha           text,
  competencia     date not null,
  lote            int not null default 1,          -- 2, 3… se surgirem faltas novas depois de concluída
  datas           date[] not null,                 -- faltas injustificadas cobertas por esta notificação
  qtd_faltas      int not null,
  horas           numeric(10,2) not null default 0,
  anteriores      int not null default 0,          -- medidas aplicadas nos 12 meses anteriores
  medida_sugerida text not null,
  fundamento      text,
  responsaveis    text[] not null default '{}',    -- coordenador(es) notificado(s)
  status          text not null default 'Aberta'
                  check (status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Concluída', 'Não aplicada')),
  prazo           date not null,
  aplicada        boolean,
  medida_aplicada text,
  dias_suspensao  int,
  data_aplicacao  date,
  observacao      text,
  avisado_em      timestamptz,                     -- 1º e-mail ao coordenador
  ultimo_lembrete timestamptz,
  concluido_em    timestamptz,
  criado_em       timestamptz not null default now(),
  atualizado_em   timestamptz not null default now(),
  unique (id_contratado, competencia, lote)
);
create index if not exists medn_folha_idx on public.medidas_notificacoes (id_folha);
create index if not exists medn_status_idx on public.medidas_notificacoes (status);

create table if not exists public.medidas_documentos (
  id             bigserial primary key,
  notificacao_id bigint not null references public.medidas_notificacoes(id),
  id_folha       bigint not null,
  caminho        text not null,                    -- arquivo no Storage (bucket "medidas")
  nome_arquivo   text,
  tipo           text,
  tamanho        bigint,
  leitura        jsonb,                            -- resultado da leitura automática
  confirmado     boolean not null default false,
  enviado_por    text not null,
  enviado_em     timestamptz not null default now()
);
create index if not exists medd_notif_idx on public.medidas_documentos (notificacao_id);

create table if not exists public.medidas_biblioteca (
  id             bigserial primary key,
  id_contratado  bigint not null,
  nome           text,
  id_folha       bigint not null,
  folha          text,
  notificacao_id bigint references public.medidas_notificacoes(id),
  documento_id   bigint references public.medidas_documentos(id),
  medida         text not null,
  dias_suspensao int,
  data_aplicacao date not null,
  competencia    date,
  qtd_faltas     int,
  caminho        text,
  origem         text not null,                   -- 'leitura automática' ou 'conferência manual'
  registrado_por text not null,
  registrado_em  timestamptz not null default now(),
  unique (notificacao_id)
);
create index if not exists medb_contr_idx on public.medidas_biblioteca (id_contratado);
create index if not exists medb_folha_idx on public.medidas_biblioteca (id_folha);

create table if not exists public.medidas_registros (
  id             bigserial primary key,
  notificacao_id bigint not null references public.medidas_notificacoes(id),
  id_folha       bigint not null,
  tipo           text not null,
  texto          text,
  autor_email    text,
  autor_nome     text,
  criado_em      timestamptz not null default now()
);
create index if not exists medr_notif_idx on public.medidas_registros (notificacao_id);

-- Registro dos e-mails enviados (avisos, lembretes diários e relatórios semanais)
create table if not exists public.medidas_envios (
  id        bigserial primary key,
  tipo      text not null,
  para      text not null,
  qtd       int,
  detalhes  jsonb,
  enviado_em timestamptz not null default now()
);

-- Segredo usado pelo agendamento automático dos e-mails (ninguém lê pelo site)
create table if not exists public.app_segredos (nome text primary key, valor text not null);
alter table public.app_segredos enable row level security;
insert into public.app_segredos (nome, valor)
values ('cron', replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', ''))
on conflict (nome) do nothing;

-- Nada é apagado
do $$
declare t text;
begin
  foreach t in array array['medidas_notificacoes', 'medidas_documentos', 'medidas_biblioteca', 'medidas_registros', 'medidas_envios', 'app_segredos'] loop
    execute format('drop trigger if exists no_delete_%1$s on public.%1$I', t);
    execute format('create trigger no_delete_%1$s before delete on public.%1$I for each row execute function public.bloquear_exclusao()', t);
    execute format('drop trigger if exists no_truncate_%1$s on public.%1$I', t);
    execute format('create trigger no_truncate_%1$s before truncate on public.%1$I for each statement execute function public.bloquear_exclusao()', t);
  end loop;
end $$;

-- Leitura: quem tem acesso à UT (coordenador, GEOP da carteira e administradores)
alter table public.medidas_notificacoes enable row level security;
alter table public.medidas_documentos   enable row level security;
alter table public.medidas_biblioteca   enable row level security;
alter table public.medidas_registros    enable row level security;
alter table public.medidas_envios       enable row level security;
do $$
declare t text;
begin
  foreach t in array array['medidas_notificacoes', 'medidas_documentos', 'medidas_biblioteca', 'medidas_registros'] loop
    execute format('drop policy if exists %1$s_sel on public.%1$I', t);
    execute format('create policy %1$s_sel on public.%1$I for select to authenticated using ((select ve_tudo()) or id_folha = any (coalesce((select minhas_folhas()), ''{}''::bigint[])))', t);
  end loop;
end $$;
drop policy if exists medidas_envios_sel on public.medidas_envios;
create policy medidas_envios_sel on public.medidas_envios for select to authenticated using (is_admin());
grant select on public.medidas_notificacoes, public.medidas_documentos, public.medidas_biblioteca, public.medidas_registros, public.medidas_envios to authenticated;

-- ---------------------------------------------------------------------
-- 3.1 Regra de gradação (medida sugerida)
--   Medidas progressivas, proporcionais à gravidade e à reincidência
--   (CLT, arts. 474 e 482, "e"); suspensão de no máximo 30 dias (art. 474).
-- ---------------------------------------------------------------------
create or replace function public._medida_sugerida(p_faltas int, p_anteriores int, p_seq int)
returns table (medida text, fundamento text)
language plpgsql immutable as $$
declare n int := p_anteriores + case when p_faltas >= 3 then 2 when p_faltas = 2 then 1 else 0 end;
begin
  if p_seq >= 10 then
    return query select 'Convocação formal de retorno (indício de abandono)',
      format('%s faltas seguidas. Enviar convocação formal de retorno com comprovante de recebimento. Persistindo a ausência, avaliar com o RH a justa causa por abandono de emprego (CLT, art. 482, "i"; Súmula 32 do TST).', p_seq);
    return;
  end if;
  return query select
    (array['Advertência escrita', case when p_anteriores > 0 then 'Advertência escrita (reincidência)' else 'Advertência escrita (faltas repetidas)' end, 'Suspensão de 1 dia', 'Suspensão de 3 dias', 'Suspensão de 5 dias'])[least(n, 4) + 1],
    format('%s falta(s) injustificada(s) na competência%s. Aplicação gradual e imediata da medida, proporcional à falta e à reincidência; a suspensão não pode passar de 30 dias (CLT, art. 474).%s',
      p_faltas,
      case when p_anteriores > 0 then format(' e %s medida(s) aplicada(s) nos últimos 12 meses', p_anteriores) else '' end,
      case when n >= 4 then ' Reincidência elevada: avaliar com o RH/Jurídico a justa causa por desídia (CLT, art. 482, "e").' else '' end);
end $$;

create or replace function public._maior_sequencia(p_datas date[]) returns int
language plpgsql immutable as $$
declare d date; ant date; seq int := 0; maior int := 0;
begin
  foreach d in array (select array_agg(x order by x) from unnest(p_datas) x) loop
    if ant is not null and d - ant <= 3 then seq := seq + 1; else seq := 1; end if;  -- até 3 dias cobre o fim de semana
    maior := greatest(maior, seq); ant := d;
  end loop;
  return maior;
end $$;

create or replace function public._med_registrar(p_id bigint, p_tipo text, p_texto text) returns void
language sql security definer set search_path = public as $$
  insert into medidas_registros (notificacao_id, id_folha, tipo, texto, autor_email, autor_nome)
  select n.id, n.id_folha, p_tipo, p_texto, nullif(meu_email(), ''), coalesce(_nome(nullif(meu_email(), '')), 'Sistema')
  from medidas_notificacoes n where n.id = p_id
$$;

-- ---------------------------------------------------------------------
-- 3.2 Geração das notificações (após cada importação)
-- ---------------------------------------------------------------------
create or replace function public.gerar_medidas(p_competencia date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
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
  return jsonb_build_object('novas', n_novas, 'atualizadas', n_atual);
end $$;

-- ---------------------------------------------------------------------
-- 3.3 Acompanhamento pelo coordenador
-- ---------------------------------------------------------------------
create or replace function public._med_pode_tratar(n medidas_notificacoes) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or (pode_ver_folha(n.id_folha) and not eh_geop())
$$;

create or replace function public.registrar_medida(p_id bigint, p_aplicada boolean, p_data date, p_medida text, p_dias int, p_obs text)
returns text language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o coordenador da UT (ou um administrador) registra a medida.'; end if;
  if n.status in ('Concluída', 'Não aplicada') then raise exception 'Esta notificação já foi finalizada.'; end if;
  if p_aplicada then
    if p_data is null then raise exception 'Informe a data em que a medida foi aplicada.'; end if;
    if p_data > current_date then raise exception 'A data de aplicação não pode ser futura.'; end if;
    if coalesce(trim(p_medida), '') = '' then raise exception 'Informe qual medida foi aplicada.'; end if;
    if p_medida ilike 'Suspensão%' and (p_dias is null or p_dias < 1 or p_dias > 30) then raise exception 'Informe os dias de suspensão (1 a 30, CLT art. 474).'; end if;
    update medidas_notificacoes set aplicada = true, data_aplicacao = p_data, medida_aplicada = trim(p_medida),
           dias_suspensao = case when p_medida ilike 'Suspensão%' then p_dias end, observacao = nullif(trim(p_obs), ''),
           status = 'Aguardando documento', atualizado_em = now()
     where id = p_id;
    perform _med_registrar(p_id, 'aplicada', format('Medida informada: %s em %s. Aguardando o documento assinado.', trim(p_medida), to_char(p_data, 'DD/MM/YYYY')));
    return 'Aguardando documento';
  else
    if length(coalesce(trim(p_obs), '')) < 10 then raise exception 'Explique por que a medida não foi aplicada (ex.: falta abonada depois, colaborador desligado).'; end if;
    update medidas_notificacoes set aplicada = false, observacao = trim(p_obs), status = 'Não aplicada', concluido_em = now(), atualizado_em = now()
     where id = p_id;
    perform _med_registrar(p_id, 'nao_aplicada', 'Medida não aplicada: ' || trim(p_obs));
    return 'Não aplicada';
  end if;
end $$;

create or replace function public._med_biblioteca(p_id bigint, p_doc bigint, p_origem text) returns void
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype; d medidas_documentos%rowtype;
begin
  select * into n from medidas_notificacoes where id = p_id;
  select * into d from medidas_documentos where id = p_doc;
  insert into medidas_biblioteca (id_contratado, nome, id_folha, folha, notificacao_id, documento_id, medida, dias_suspensao, data_aplicacao,
                                  competencia, qtd_faltas, caminho, origem, registrado_por)
  values (n.id_contratado, n.nome, n.id_folha, n.folha, n.id, d.id, n.medida_aplicada, n.dias_suspensao, n.data_aplicacao,
          n.competencia, n.qtd_faltas, d.caminho, p_origem, meu_email())
  on conflict (notificacao_id) do nothing;
  update medidas_notificacoes set status = 'Concluída', concluido_em = now(), atualizado_em = now() where id = p_id;
end $$;

-- Documento anexado: o site lê o arquivo e envia o resultado da leitura
create or replace function public.registrar_documento_medida(p_id bigint, p_caminho text, p_nome text, p_tipo text, p_tamanho bigint, p_leitura jsonb, p_confirmado boolean)
returns text language plpgsql security definer set search_path = public, storage as $$
declare n medidas_notificacoes%rowtype; v_doc bigint;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found then raise exception 'Notificação não encontrada.'; end if;
  if not _med_pode_tratar(n) then raise exception 'Somente o coordenador da UT (ou um administrador) anexa o documento.'; end if;
  if n.status not in ('Aguardando documento', 'Documento divergente') then raise exception 'Informe primeiro que a medida foi aplicada e a data.'; end if;
  if split_part(p_caminho, '/', 1) <> n.id_folha::text or split_part(p_caminho, '/', 2) <> n.id::text then raise exception 'Caminho do arquivo inválido.'; end if;
  if to_regclass('storage.objects') is not null
     and not exists (select 1 from storage.objects o where o.bucket_id = 'medidas' and o.name = p_caminho) then
    raise exception 'O arquivo não foi encontrado no armazenamento. Envie novamente.';
  end if;
  insert into medidas_documentos (notificacao_id, id_folha, caminho, nome_arquivo, tipo, tamanho, leitura, confirmado, enviado_por)
  values (p_id, n.id_folha, p_caminho, p_nome, p_tipo, p_tamanho, p_leitura, coalesce(p_confirmado, false), meu_email())
  returning id into v_doc;
  if p_confirmado then
    perform _med_registrar(p_id, 'documento', format('Documento "%s" lido e confirmado. Registro incluído na biblioteca do colaborador.', p_nome));
    perform _med_biblioteca(p_id, v_doc, 'leitura automática');
    return 'Concluída';
  end if;
  update medidas_notificacoes set status = 'Documento divergente', atualizado_em = now() where id = p_id;
  perform _med_registrar(p_id, 'documento', format('Documento "%s" não confirmou a medida: %s', p_nome, coalesce(p_leitura->>'resumo', 'leitura sem confirmação')));
  return 'Documento divergente';
end $$;

-- Exceção: administrador confere o documento e confirma manualmente
create or replace function public.confirmar_medida_manual(p_id bigint, p_doc bigint, p_motivo text) returns text
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Apenas administradores confirmam manualmente.'; end if;
  if length(coalesce(trim(p_motivo), '')) < 10 then raise exception 'Descreva o que foi conferido no documento.'; end if;
  if not exists (select 1 from medidas_documentos where id = p_doc and notificacao_id = p_id) then raise exception 'Documento não pertence a esta notificação.'; end if;
  if not exists (select 1 from medidas_notificacoes where id = p_id and status = 'Documento divergente') then raise exception 'Só é possível confirmar notificações com documento divergente.'; end if;
  update medidas_documentos set confirmado = true where id = p_doc;
  perform _med_registrar(p_id, 'conferencia', 'Documento conferido e confirmado pela administração: ' || trim(p_motivo));
  perform _med_biblioteca(p_id, p_doc, 'conferência manual');
  return 'Concluída';
end $$;

create or replace function public.comentar_medida(p_id bigint, p_texto text) returns void
language plpgsql security definer set search_path = public as $$
declare n medidas_notificacoes%rowtype;
begin
  select * into n from medidas_notificacoes where id = p_id;
  if not found or not pode_ver_folha(n.id_folha) then raise exception 'Sem acesso a esta notificação.'; end if;
  if coalesce(trim(p_texto), '') = '' then raise exception 'Escreva o comentário.'; end if;
  perform _med_registrar(p_id, 'comentario', trim(p_texto));
end $$;

-- ---------------------------------------------------------------------
-- 3.4 Arquivos (Supabase Storage, pasta privada "medidas")
--     caminho: <id_folha>/<id_notificacao>/<arquivo>
-- ---------------------------------------------------------------------
create or replace function public._folha_do_caminho(p_nome text) returns bigint
language sql immutable as $$
  select case when split_part(p_nome, '/', 1) ~ '^[0-9]{1,15}$' then split_part(p_nome, '/', 1)::bigint end
$$;

do $$
begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('medidas', 'medidas', false, 10485760,
            array['application/pdf', 'image/jpeg', 'image/png', 'image/webp',
                  'application/vnd.openxmlformats-officedocument.wordprocessingml.document'])
    on conflict (id) do nothing;
    execute 'drop policy if exists medidas_arquivos_ins on storage.objects';
    execute $p$create policy medidas_arquivos_ins on storage.objects for insert to authenticated
      with check (bucket_id = 'medidas' and public.pode_ver_folha(public._folha_do_caminho(name)) and not public.eh_geop())$p$;
    execute 'drop policy if exists medidas_arquivos_sel on storage.objects';
    execute $p$create policy medidas_arquivos_sel on storage.objects for select to authenticated
      using (bucket_id = 'medidas' and public.pode_ver_folha(public._folha_do_caminho(name)))$p$;
  end if;
end $$;

revoke all on function public.gerar_medidas(date) from public, anon;
revoke all on function public.registrar_medida(bigint, boolean, date, text, int, text) from public, anon;
revoke all on function public.registrar_documento_medida(bigint, text, text, text, bigint, jsonb, boolean) from public, anon;
revoke all on function public.confirmar_medida_manual(bigint, bigint, text) from public, anon;
revoke all on function public.comentar_medida(bigint, text) from public, anon;
revoke all on function public._med_biblioteca(bigint, bigint, text) from public, anon, authenticated;
revoke all on function public._med_registrar(bigint, text, text) from public, anon, authenticated;
grant execute on function public.gerar_medidas(date) to authenticated;
grant execute on function public.registrar_medida(bigint, boolean, date, text, int, text) to authenticated;
grant execute on function public.registrar_documento_medida(bigint, text, text, text, bigint, jsonb, boolean) to authenticated;
grant execute on function public.confirmar_medida_manual(bigint, bigint, text) to authenticated;
grant execute on function public.comentar_medida(bigint, text) to authenticated;
grant execute on function public.ve_tudo(), public.minhas_folhas(), public.eh_geop(), public.usuarios_visiveis() to authenticated;

-- Remove do histórico a "medida sugerida" gravada nas notificações já geradas
-- (a escolha da medida é do gestor ao lançar)
update public.medidas_registros
   set texto = regexp_replace(texto, '\s*Medida sugerida:.*$', '')
 where tipo = 'criacao' and texto like '%Medida sugerida:%';
