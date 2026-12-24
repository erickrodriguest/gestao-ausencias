-- =====================================================================
-- 16 · Convites de acesso por e-mail (em lote)
-- O administrador escolhe quem recebe; o banco gera um código de acesso
-- para cada pessoa (válido 7 dias, uso único) e coloca o convite na fila
-- de e-mails. O Apps Script envia em até 10 minutos.
-- Pode rodar mais de uma vez. Não apaga nada.
-- =====================================================================

create or replace function public.enviar_convites(p_emails text[]) returns int
language plpgsql security definer set search_path = public, auth as $$
declare v_email text; u usuarios%rowtype; v_cod text; n int := 0; v_site text; v_tipo text;
begin
  if not is_admin() then raise exception 'Apenas administradores.'; end if;
  v_site := coalesce((select valor from app_segredos where nome = 'site_url'), '');
  foreach v_email in array coalesce(p_emails, '{}') loop
    v_email := lower(trim(v_email));
    select * into u from usuarios where email = v_email and ativo;
    if not found then continue; end if;
    v_cod := gerar_codigo_acesso(v_email);
    v_tipo := case when u.perfil = 'admin' then 'Administrador' when u.geop then 'GEOP' when u.adm_ut then 'Adm UT' else 'Coordenador' end;
    insert into emails_fila (chave, tipo, para, assunto, html) values (
      'convite|' || v_email || '|' || to_char(now(), 'YYYYMMDDHH24MISS'), 'convite', array[v_email],
      'Gestão de Ausências: seu acesso está liberado',
      _email_html('Seu acesso está liberado', u.nome,
        format('<p>Você foi cadastrado(a) no sistema Gestão de Ausências como <b>%s</b>%s.</p>', v_tipo,
               case when u.adm_ut then ', com acesso às telas de Medidas disciplinares e Atestados das suas UTs' else '' end)
        || '<p>Para entrar pela primeira vez:</p>'
        || format('<p>1. Abra o endereço %sprimeiro-acesso.html<br>2. Informe o seu e-mail (%s)<br>3. Digite o código <b style="font-size:16px;letter-spacing:1px">%s</b><br>4. Crie a sua senha.</p>', _h(v_site), _h(v_email), v_cod)
        || '<p>O código vale 7 dias e só pode ser usado uma vez. Depois de entrar, o próprio sistema mostra um tutorial rápido.</p>',
        'Abrir o sistema'))
    on conflict (chave) do nothing;
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.enviar_convites(text[]) from public, anon;
grant execute on function public.enviar_convites(text[]) to authenticated;
