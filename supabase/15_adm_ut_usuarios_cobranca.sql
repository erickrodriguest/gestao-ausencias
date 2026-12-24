-- =====================================================================
-- 15 · Atualização 9: perfil Adm UT, usuários da planilha de UTs e
--      primeira cobrança só com as pendências da competência 12/2026
-- Pode rodar mais de uma vez. Não apaga nada.
-- =====================================================================

-- 1) Novo tipo de usuário: Adm UT ---------------------------------------
alter table public.usuarios add column if not exists adm_ut boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'usuarios_adm_ut_chk') then
    alter table public.usuarios add constraint usuarios_adm_ut_chk check (not (adm_ut and (geop or acesso_geral or perfil = 'admin')));
  end if;
end $$;

create or replace function public.eh_adm_ut() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and perfil = 'usuario' and adm_ut)
$$;
grant execute on function public.eh_adm_ut() to authenticated;

create or replace function public.meu_perfil() returns json
language sql stable security definer set search_path = public as $$
  select row_to_json(x) from (
    select email, nome, perfil, acesso_geral, ativo, geop, adm_ut,
           (gestor_planos or perfil = 'admin' or geop) and not adm_ut as gestor_planos
    from usuarios where email = meu_email()
  ) x
$$;

-- Adm UT não usa o Plano de Ação (só Medidas disciplinares e Atestados)
create or replace function public.pode_ver_plano(p_plano bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select ve_tudo() or (not eh_adm_ut() and exists (
    select 1 from planos_acao p where p.id = p_plano
      and (p.responsavel_email = meu_email() or p.criado_por = meu_email()
           or (eh_gestor_planos() and p.responsavel_email = any (usuarios_visiveis())))))
$$;
create or replace function public.eh_gestor_planos() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuarios where email = meu_email() and ativo and not adm_ut and (perfil = 'admin' or gestor_planos or geop))
$$;

-- Só coordenadores (sem Adm UT) de uma lista de e-mails: usado nos relatórios por coordenador
create or replace function public._coordenadores(p text[]) returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(x), '{}') from unnest(coalesce(p, '{}')) x
   where not exists (select 1 from usuarios u where u.email = x and u.adm_ut)
$$;

-- 2) Vínculos com as UTs ------------------------------------------------
--    Coordenador/GEOP: colunas GEOP e COORDENADOR. Adm UT: coluna ADMINISTRATIVO.
--    Vínculos vindos da planilha que deixaram de existir são desativados (não apagados).
--    Vínculos marcados à mão pelo administrador (origem 'manual') não mudam.
create or replace function public.recalcular_acessos() returns integer
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null and not is_admin() then
    raise exception 'Apenas administradores podem alterar acessos.';
  end if;
  create temp table if not exists _alvo (email text, id_folha bigint) on commit drop;
  truncate _alvo;
  insert into _alvo
  select distinct u.email, t.id_folha
  from usuarios u join uts t
    on (u.adm_ut and upper(trim(coalesce(t.administrativo, ''))) = any (u.aliases))
    or (not u.adm_ut and (upper(trim(coalesce(t.geop, ''))) = any (u.aliases)
                          or upper(trim(coalesce(t.coordenador, ''))) = any (u.aliases)))
  where not u.acesso_geral and u.perfil = 'usuario';

  insert into usuario_uts (email, id_folha, origem)
  select a.email, a.id_folha, 'planilha' from _alvo a
  on conflict (email, id_folha) do update set ativo = true, atualizado_em = now()
    where usuario_uts.origem = 'planilha' and not usuario_uts.ativo;
  get diagnostics n = row_count;

  update usuario_uts uu set ativo = false, atualizado_em = now()
   where uu.origem = 'planilha' and uu.ativo
     and not exists (select 1 from _alvo a where a.email = uu.email and a.id_folha = uu.id_folha);

  perform _med_atualizar_responsaveis();
  return n;
end $$;

-- Quem trata cada notificação em aberto: coordenador(es) e Adm UT da UT
create or replace function public._med_atualizar_responsaveis() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  update medidas_notificacoes m set responsaveis = sub.r, atualizado_em = now()
  from (select uu.id_folha, array_agg(distinct u.email order by u.email) r
          from usuario_uts uu join usuarios u on u.email = uu.email
         where uu.ativo and u.ativo and u.perfil = 'usuario' and not u.geop and not u.acesso_geral
         group by uu.id_folha) sub
  where sub.id_folha = m.id_folha and m.responsaveis is distinct from sub.r
    and (m.status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico')
         or m.juridico_status in ('Chamado pendente', 'Aguardando parecer'));
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public._med_atualizar_responsaveis() from public, anon, authenticated;

-- 3) UTs conforme a planilha "Relação UTs Gerencia CH e TL" ---------------
insert into public.uts (id_folha, codigo_ut, nome, coligada, status, geop, coordenador, supervisor, administrativo)
values
  (70689001, '14070689001', 'ANGLO AMERICAN-SERV-SÃO JOÃO DA BARRA', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'TARSO LIMA', 'JAYNE SOARES', 'LUIZ NUNES', 'GEOVANNA OLIVEIRA'),
  (70494001, '5070494001', 'BAKER HUGHES-LIMP.PRED-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'ALBINO SILVA', 'MAYARA FERNANDES'),
  (70599002, '14070599002', 'BAKER-SERVIÇOS-MACAÉ', 'LSI ADMINISTRACAO E SERVICOS S/A', 'DESMOBILIZADA', 'TARSO LIMA', 'HUGO MARTINS', 'MARIANA BRAGA', 'PATRICK AZEREDO'),
  (70669000, '5070669000', 'FERROPORT-SERV-SÃO JOÃO DA BARRA', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'TARSO LIMA', 'JAYNE SOARES', 'JAYNNE COQUITO', 'PATRICK AZEREDO'),
  (70889000, '5070889000', 'HMH-LIMP.CONS.AV-MS-MACAÉ', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'TARSO LIMA', 'HUGO MARTINS', 'LUCAS MACHADO', 'PATRICK AZEREDO'),
  (70664006, '5070664006', 'HUAWEI-SERVIÇOS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'DESMOBILIZADA', 'CELIO HOTZ', 'CARLOS REIS', 'RAQUEL POCAS', 'ERICK RODRIGUES'),
  (70647007, '2070647007', 'HYDRO REIN-LIMP.PRED-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'CARLOS ESTEVAM', 'LOHANNA GOMES'),
  (70647005, '5070647005', 'NORKS HYDRO-LIMP.PRED-MS-RJ', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'CARLOS ESTEVAM', 'LOHANNA GOMES'),
  (70647003, '5070647003', 'NORSK HYDRO - SERVIÇOS - RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'CARLOS ESTEVAM', 'LOHANNA GOMES'),
  (70883002, '14070883002', 'PORTO DO AÇU-L.PRED-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'JESSYCA BISPO', 'GABRIELE NUNES'),
  (70883001, '14070883001', 'PORTO DO AÇU-L.PRED-MS-SÃO JOÃO DA BARRA', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'TARSO LIMA', 'DANIELA NUNES', 'JOAO MARCELO', 'MARIA ALVARENGA'),
  (70874006, '14070874006', 'SCHLUMBERGER-IMBOA-LIMP.PRED-MS-MACAÉ', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'TARSO LIMA', 'VITOR PAULA', 'VITOR PAULA', 'GUILLERMO SILVA'),
  (70874003, '14070874003', 'SCHLUMBERGER-LIMP.PRED-MS-MACAÉ', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'TARSO LIMA', 'VITOR PAULA', 'VITOR PAULA', 'GUILLERMO SILVA'),
  (70874005, '14070874005', 'SCHLUMBERGER-LIMP.PRED-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'CAROLINA SOBRAL', 'ERICK RODRIGUES'),
  (70854001, '14070854001', 'STATE GRID-SERV.APOIO-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'VERONICA COSTA', 'LOHANNA GOMES'),
  (70689000, '2070689000', 'ANGLO AMERICAN-MF-SÃO JOÃO DA BARRA', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'JAYNE SOARES', null, 'GEOVANNA OLIVEIRA'),
  (70430001, '2070430001', 'BAKER HUGHES - MF - RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'HUGO MARTINS', 'ARTUR VIANNA', 'MAYARA FERNANDES'),
  (70430003, '10070430003', 'BAKER HUGHES B VISTA-MAN.PRED-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'DESMOBILIZADA', 'TARSO LIMA', 'HUGO MARTINS', null, 'PATRICK AZEREDO'),
  (70430004, '10070430004', 'BAKER HUGHES LAGOMAR-MAN.PRED-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'DESMOBILIZADA', 'TARSO LIMA', 'HUGO MARTINS', null, 'PATRICK AZEREDO'),
  (70494002, '2070494002', 'BAKER HUGHES-MAN.PRED-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'ALBINO SILVA', 'MAYARA FERNANDES'),
  (70430005, '10070430005', 'BAKER HUGHES-SERV.APOIO-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'DESMOBILIZADA', 'TARSO LIMA', 'HUGO MARTINS', 'MARIANA BRAGA', 'PATRICK AZEREDO'),
  (70599003, '10070599003', 'BAKER-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'HUGO MARTINS', 'MARIANA BRAGA', 'PATRICK AZEREDO'),
  (70599001, '2070599001', 'BAKER-SPOT-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'ALBINO SILVA', 'MAYARA FERNANDES'),
  (70793000, '2070793000', 'BONDINHO P.AÇUCAR-CONS.AREA VERDES-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'HUGO MARTINS', 'WALLACE MELO', 'RAYSSA LOURENCO'),
  (70793001, '2070793001', 'BONDINHO P.AÇUCAR-MAN.PRED-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'HUGO MARTINS', 'WALLACE MELO', 'RAYSSA LOURENCO'),
  (70490001, '2070490001', 'BTG PACTUAL-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'RAQUEL POCAS', 'ERICK RODRIGUES'),
  (70831000, '2070831000', 'CEPTIS-MANUTENÇÃO HVAC-MF-RJ', 'MANSERV FACILITIES LTDA', 'DESMOBILIZADA', 'CELIO HOTZ', 'JACKSON BARROS', 'ALESSANDRO GIGLIO', 'LOHANNA GOMES'),
  (70827000, '10070827000', 'CLÍNICA SÃO CARLOS-MAN.PRED-MF-BOTAFOGO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'GIULIANO LOPES', 'ERICK RODRIGUES'),
  (70790003, '10070790003', 'COPA STAR DOR-MAN.PRED-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'MARCIO AZEREDO', 'ERICK RODRIGUES'),
  (70669001, '2070669001', 'FERROPORT-MF-SÃO JOÃO DA BARRA', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'HUGO MARTINS', 'JAYNNE COQUITO', 'PATRICK AZEREDO'),
  (70790004, '10070790004', 'GLÓRIA DOR-MAN.PRED.MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', null, 'ERICK RODRIGUES'),
  (70889001, '2070889001', 'HMH-MAN.PRED-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'HUGO MARTINS', 'LUCAS MACHADO', 'PATRICK AZEREDO'),
  (70664005, '2070664005', 'HUAWEI-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'DESMOBILIZADA', 'CELIO HOTZ', 'CARLOS REIS', 'RAQUEL POCAS', 'ERICK RODRIGUES'),
  (70764000, '2070764000', 'MULTIPLAN PARKJACAREPAGUÁ-MAN.PRED-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'FELIPE O FREITAS', 'RAYSSA LOURENCO'),
  (70647002, '2070647002', 'NORSK HYDRO - MF - RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'LUANA SOUZA', 'CARLOS ESTEVAM', 'LOHANNA GOMES'),
  (70814000, '10070814000', 'NOV FLEXIBLES-LIMP.PRED-MF-S.J. DA BARRA', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'DANIELA NUNES', 'LETICIA P SOUZA', 'PATRICK AZEREDO'),
  (70814001, '10070814001', 'NOV FLEXIBLES-MAN.PRED-MF-S.J.DA BARRA', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'DANIELA NUNES', 'GEOVANIA NOGUEIRA', 'PATRICK AZEREDO'),
  (70883000, '10070883000', 'PORTO DO AÇU-M.PRED-MF-SÃO JOÃO DA BARRA', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'DANIELA NUNES', 'PAULO ROBERTO', 'MARIA ALVARENGA'),
  (70883003, '10070883003', 'PORTO DO AÇU-MAN.PRED-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'JESSYCA BISPO', 'GABRIELE NUNES'),
  (70596000, '2070596000', 'RECORD-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'ALESSANDRO GIGLIO', 'GABRIELE NUNES'),
  (70790005, '10070790005', 'REDE DOR JUTTA BATISTA-MAN.PRED-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'THIAGO REZENDE', 'ERICK RODRIGUES'),
  (70291011, '2070291011', 'REDE GLOBO-MENSAGERIA-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'MARIA.LEITE', 'GABRIELE NUNES'),
  (70874007, '10070874007', 'SCHLUMBERGER-IMBOA-MAN.PRED-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'VITOR PAULA', 'VITOR PAULA', 'GUILLERMO SILVA'),
  (70874004, '10070874004', 'SCHLUMBERGER-MAN.PRED-MF-MACAÉ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'VITOR PAULA', 'VITOR PAULA', 'GUILLERMO SILVA'),
  (70854000, '10070854000', 'STATE GRID-MAN.PRED.MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'MARCELO ABREU', 'LOHANNA GOMES'),
  (177214, '5000177214', 'SUPORTE OPERACIONAL - FAC - RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CELIO HOTZ', null, 'GABRIELE NUNES'),
  (70716002, '10070716002', 'TECHNIPFMC - MAN.PRED - MF - MACAÉ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'HUGO MARTINS', 'LUCAS MACHADO', 'PATRICK AZEREDO'),
  (70716003, '10070716003', 'TECHNIPFMC-ETE-ETA-MF-SÃO JOÃO DA BARRA', 'MANSERV FACILITIES LTDA', 'ATIVA', 'TARSO LIMA', 'JAYNE SOARES', 'LESIANE RIBEIRO', 'GEOVANNA OLIVEIRA'),
  (70716000, '2070716000', 'TECHNIPFMC-MAN.PRED-MF-RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'ALESSANDRO GIGLIO', 'GABRIELE NUNES'),
  (70737000, '2070737000', 'VIBRA ENERGIA-MAN.PRED-MF-RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'CELIO HOTZ', 'CARLOS REIS', 'FABIO ABREU', 'GABRIELE NUNES'),
  (177098, '5000177098', 'ESCRITÓRIO REGIONAL RIO DE JANEIRO', 'MANSERV FACILITIES LTDA', 'ATIVA', 'WALTER SOUZA', null, null, null),
  (177225, '1000177225', 'SEGURANÇA DO TRABALHO - MF - RJ', 'MANSERV FACILITIES LTDA', 'ATIVA', 'WALTER SOUZA', null, null, null),
  (177132, '5000177132', 'OPERAÇÕES MSV FACILITIES RJ - III', 'MANSERV FACILITIES LTDA', 'ATIVA', 'WALTER SOUZA', null, null, null),
  (70669003, '05070669003', 'FERROPORT-LIMP.PRED-MS-RIO DE JANEIRO', 'LSI ADMINISTRACAO E SERVICOS S/A', 'ATIVA', 'CELIO HOTZ', 'JACKSON BARROS', 'CAROLINA SOBRAL', 'ERICK RODRIGUES'),
  (70269040, null, 'VALE CPBS-MF-ITAGUAI', null, 'ATIVA', 'JOSE DINIZ', 'WESLEY SILVA', null, 'KATIA SANTOS'),
  (70269041, null, 'VALE TIG-MF-MANGARATIBA', null, 'ATIVA', 'JOSE DINIZ', 'DANIEL VICTOR', null, 'KATIA SANTOS'),
  (70269185, null, 'VALE - GERENC.FAC - MF - ITAGUAÍ', null, 'ATIVA', 'JOSE DINIZ', 'WESLEY SILVA', null, 'KATIA SANTOS'),
  (70269186, null, 'VALE - GERENC.FAC - MF - MANGARATIBA', null, 'ATIVA', 'JOSE DINIZ', 'DANIEL VICTOR', null, 'KATIA SANTOS'),
  (70538003, null, 'GE CELMA-MAN.HVAC-MF-RJ', null, 'ATIVA', 'JOSE DINIZ', 'ELAINE BARROZO', null, 'NATHALIA LEMOS'),
  (70790006, null, 'RIOS DOR-MAN.UTIL-HVAC-MF-RIO DE JANEIRO', null, 'ATIVA', 'JOSE DINIZ', 'ELAINE BARROZO', null, 'NATHALIA LEMOS'),
  (70850000, null, 'SHOPPING-BPS-MAN.PRED-MF-RIO DE JANEIRO', null, 'ATIVA', 'JOSE DINIZ', 'ELAINE BARROZO', null, 'NATHALIA LEMOS'),
  (70850001, null, 'SHOPPING-SNA-MAN.PRED-MF-RIO DE JANEIRO', null, 'ATIVA', 'JOSE DINIZ', 'ELAINE BARROZO', null, 'NATHALIA LEMOS'),
  (70860000, null, 'RIO DESIGN BARRA-MP-MF-RIO DE JANEIRO', null, 'ATIVA', 'JOSE DINIZ', 'ELAINE BARROZO', null, 'NATHALIA LEMOS')
on conflict (id_folha) do update set
  codigo_ut = coalesce(excluded.codigo_ut, uts.codigo_ut), nome = excluded.nome,
  coligada = coalesce(excluded.coligada, uts.coligada), status = excluded.status, geop = excluded.geop,
  coordenador = excluded.coordenador, supervisor = excluded.supervisor, administrativo = excluded.administrativo,
  atualizado_em = now();

-- 4) Usuários ------------------------------------------------------------
-- Coordenadores novos
insert into public.usuarios (email, nome, perfil, acesso_geral, ativo, aliases) values
  ('silva.wesley@manserv.com.br',   'Wesley Silva',   'usuario', false, true, array['WESLEY SILVA']),
  ('daniel.victor@manserv.com.br',  'Daniel Victor',  'usuario', false, true, array['DANIEL VICTOR']),
  ('elaine.barrozo@manserv.com.br', 'Elaine Barrozo', 'usuario', false, true, array['ELAINE BARROZO'])
on conflict (email) do update set ativo = true,
  aliases = (select array_agg(distinct a) from unnest(usuarios.aliases || excluded.aliases) a);

-- Adm UT (coluna ADMINISTRATIVO; Erick Rodrigues continua administrador do sistema)
insert into public.usuarios (email, nome, perfil, acesso_geral, ativo, aliases, adm_ut, geop, gestor_planos) values
  ('geovanna.oliveira@manserv.com.br',  'Geovanna Oliveira', 'usuario', false, true, array['GEOVANNA OLIVEIRA'], true, false, false),
  ('mayara.s.fernandes@manserv.com.br', 'Mayara Fernandes',  'usuario', false, true, array['MAYARA FERNANDES'],  true, false, false),
  ('patrick.azeredo@manserv.com.br',    'Patrick Azeredo',   'usuario', false, true, array['PATRICK AZEREDO'],   true, false, false),
  ('lohanna.gomes@manserv.com.br',      'Lohanna Gomes',     'usuario', false, true, array['LOHANNA GOMES'],     true, false, false),
  ('gabriele.nunes@manserv.com.br',     'Gabriele Nunes',    'usuario', false, true, array['GABRIELE NUNES'],    true, false, false),
  ('maria.alvarenga@manserv.com.br',    'Maria Alvarenga',   'usuario', false, true, array['MARIA ALVARENGA'],   true, false, false),
  ('guillermo.silva@manserv.com.br',    'Guillermo Silva',   'usuario', false, true, array['GUILLERMO SILVA'],   true, false, false),
  ('rayssa.lourenco@manserv.com.br',    'Rayssa Lourenço',   'usuario', false, true, array['RAYSSA LOURENCO'],   true, false, false),
  ('katia.santos@manserv.com.br',       'Katia Santos',      'usuario', false, true, array['KATIA SANTOS'],      true, false, false),
  ('nathalia.lemos@manserv.com.br',     'Nathalia Lemos',    'usuario', false, true, array['NATHALIA LEMOS'],    true, false, false)
on conflict (email) do update set ativo = true, adm_ut = true, geop = false, acesso_geral = false, gestor_planos = false,
  aliases = (select array_agg(distinct a) from unnest(usuarios.aliases || excluded.aliases) a)
  where usuarios.perfil = 'usuario';

-- 5) Primeira cobrança por e-mail: só a competência 12/2026 em diante -----
--    (o administrador pode mudar a data na tela de Medidas disciplinares)
insert into public.app_segredos (nome, valor) values ('medidas_cobranca_desde', '2026-12-01')
on conflict (nome) do nothing;

create or replace function public.cobranca_desde() returns date
language sql stable security definer set search_path = public as $$
  select coalesce((select valor::date from app_segredos where nome = 'medidas_cobranca_desde'), date '2026-12-01')
$$;
grant execute on function public.cobranca_desde() to authenticated;

create or replace function public.definir_cobranca_desde(p_data date) returns date
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Apenas administradores.'; end if;
  if p_data is null then raise exception 'Informe a competência.'; end if;
  insert into app_segredos (nome, valor) values ('medidas_cobranca_desde', to_char(date_trunc('month', p_data), 'YYYY-MM-DD'))
  on conflict (nome) do update set valor = excluded.valor;
  return cobranca_desde();
end $$;
revoke all on function public.definir_cobranca_desde(date) from public, anon;
grant execute on function public.definir_cobranca_desde(date) to authenticated;

create or replace function public.enfileirar_avisos_novas() returns int
language plpgsql security definer set search_path = public as $$
declare r record; u usuarios%rowtype; n int := 0;
begin
  if not _pode_enfileirar() then raise exception 'Apenas administradores.'; end if;
  for r in select e as email, array_agg(n.id) ids from medidas_notificacoes n, unnest(n.responsaveis) e
            where n.avisado_em is null and n.status = 'Aberta' and n.competencia >= cobranca_desde() group by e loop
    select * into u from usuarios where email = r.email and ativo and perfil = 'usuario' and not geop and not acesso_geral;
    if not found then continue; end if;
    update medidas_notificacoes set prazo = greatest(prazo, current_date + 7) where id = any (r.ids) and avisado_em is null;
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'novas|' || r.email || '|' || to_char(now(), 'YYYYMMDDHH24MI'), 'novas', array[r.email],
      format('[Medidas disciplinares] %s nova(s) notificação(ões) para avaliar', cardinality(r.ids)),
      _email_html('Medidas disciplinares', u.nome,
        '<p>Os relatórios de ponto mostram <b>faltas injustificadas</b> para os colaboradores abaixo. Avalie cada caso pela matriz de consequências, '
        || 'informe o <b>absenteísmo acumulado</b> (SIG), registre se a medida foi aplicada e anexe o documento assinado.</p>' || _email_tabela(r.ids),
        'Abrir Medidas disciplinares'))
    on conflict (chave) do nothing;
    update medidas_notificacoes set avisado_em = coalesce(avisado_em, now()) where id = any (r.ids);
    n := n + 1;
  end loop;
  return n;
end $$;

create or replace function public.enfileirar_lembretes() returns int
language plpgsql security definer set search_path = public as $$
declare r record; u usuarios%rowtype; n int := 0; v_venc int; v_jur int;
begin
  if not _pode_enfileirar() then raise exception 'Apenas administradores.'; end if;
  for r in select e as email, array_agg(n.id) ids from medidas_notificacoes n, unnest(n.responsaveis) e
            where n.competencia >= cobranca_desde()
              and (n.status in ('Aberta', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico')
                   or n.juridico_status in ('Chamado pendente', 'Aguardando parecer')) group by e loop
    select * into u from usuarios where email = r.email and ativo and perfil = 'usuario' and not geop and not acesso_geral;
    if not found then continue; end if;
    -- primeira cobrança: o prazo de 7 dias passa a contar do primeiro e-mail
    update medidas_notificacoes set prazo = greatest(prazo, current_date + 7) where id = any (r.ids) and avisado_em is null;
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

create or replace function public.enfileirar_relatorio_semanal() returns int
language plpgsql security definer set search_path = public as $$
declare g record; n int := 0; v_ger int; v_ger7 int; v_fin int; v_fin7 int; v_ab int; v_venc int; v_jur int; v_tab text; v_uts int;
begin
  if not _pode_enfileirar() then raise exception 'Apenas administradores.'; end if;
  for g in select u.* from usuarios u where u.ativo and u.perfil = 'usuario' and u.geop loop
    select count(*) into v_uts from usuario_uts where email = g.email and ativo;
    with ns as (select m.* from medidas_notificacoes m where m.competencia >= cobranca_desde() and m.id_folha in (select id_folha from usuario_uts where email = g.email and ativo))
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
              from medidas_notificacoes m left join lateral unnest(case when cardinality(_coordenadores(m.responsaveis)) > 0 then _coordenadores(m.responsaveis) else array[null::text] end) e on true
             where m.competencia >= cobranca_desde() and m.id_folha in (select id_folha from usuario_uts where email = g.email and ativo)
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

-- 6) Aplica os vínculos e os responsáveis agora --------------------------
select public.recalcular_acessos();
