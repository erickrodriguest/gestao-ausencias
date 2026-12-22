// =====================================================================
// Supabase Edge Function "medidas-avisos"
// E-mails das medidas disciplinares (serviço Resend, o mesmo do "notificar")
//
//   tipo "novas"   → avisa cada coordenador das notificações novas
//                    (chamado pelo site logo após a importação, por um administrador)
//   tipo "diario"  → lembrete diário para cada coordenador com notificações em aberto
//   tipo "semanal" → relatório semanal para cada GEOP: geradas, finalizadas e em aberto
//                    na carteira dele (GEOP não recebe lembrete diário)
// "diario" e "semanal" são disparados pelo agendamento (arquivo 07_agendar_emails.sql).
//
// Segredos (Supabase → Edge Functions → Secrets) — os mesmos do "notificar":
//   RESEND_API_KEY, EMAIL_REMETENTE, SITE_URL
// IMPORTANTE: nesta função, desligue "Enforce JWT verification" (Verify JWT),
// porque o agendamento não usa login. A própria função confere a senha do
// agendamento ou se quem chamou é administrador.
// =====================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type, x-cron-secret',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const ABERTOS = ['Aberta', 'Aguardando documento', 'Documento divergente'];
const FINAIS = ['Concluída', 'Não aplicada'];
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const dataBR = (d: unknown) => { const [y, m, dd] = String(d ?? '').slice(0, 10).split('-'); return y ? `${dd}/${m}/${y}` : '-'; };
const compBR = (d: unknown) => { const [y, m] = String(d ?? '').slice(0, 10).split('-'); return `${m}/${y}`; };
const pausa = (ms: number) => new Promise((r) => setTimeout(r, ms));
type N = Record<string, any>;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    const chave = Deno.env.get('RESEND_API_KEY');
    const remetente = Deno.env.get('EMAIL_REMETENTE');
    if (!chave || !remetente) return json({ erro: 'Envio automático não configurado (RESEND_API_KEY / EMAIL_REMETENTE)' }, 501);
    const url = Deno.env.get('SUPABASE_URL')!;
    const adm = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
    const { tipo } = await req.json().catch(() => ({ tipo: '' }));

    // ---- quem pode chamar
    const segredo = req.headers.get('x-cron-secret');
    let autorizado = false;
    if (segredo) {
      const { data } = await adm.from('app_segredos').select('valor').eq('nome', 'cron').single();
      autorizado = !!data && data.valor === segredo;
    }
    if (!autorizado && tipo === 'novas') {
      const sb = createClient(url, Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!,
        { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
      const { data: eu } = await sb.rpc('meu_perfil');
      autorizado = !!eu && eu.ativo && eu.perfil === 'admin';
    }
    if (!autorizado) return json({ erro: 'Não autorizado' }, 401);
    if (!['novas', 'diario', 'semanal'].includes(tipo)) return json({ erro: 'Tipo inválido' }, 400);

    // ---- dados (leitura paginada, ordenada)
    async function todas(tabela: string, filtro?: (q: any) => any) {
      const out: N[] = [];
      for (let de = 0; ; de += 1000) {
        let q = adm.from(tabela).select('*').order(tabela === 'usuario_uts' ? 'email' : tabela === 'usuarios' ? 'email' : 'id').range(de, de + 999);
        if (tabela === 'usuario_uts') q = q.order('id_folha');
        if (filtro) q = filtro(q);
        const { data, error } = await q; if (error) throw error;
        out.push(...(data ?? [])); if (!data || data.length < 1000) break;
      }
      return out;
    }
    const usuarios = await todas('usuarios', (q) => q.eq('ativo', true));
    const nomeDe = (e: string) => (usuarios.find((u) => u.email === e) || { nome: e }).nome;
    const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10); // horário de Brasília
    const site = (Deno.env.get('SITE_URL') ?? '').replace(/\/?$/, '/');
    const botao = site.length > 1 ? `<p style="margin-top:22px"><a href="${esc(site)}app.html#medidas" style="background:#ff460a;color:#fff;padding:11px 18px;text-decoration:none;border-radius:4px;font-weight:bold">Abrir Medidas disciplinares</a></p>` : '';
    const moldura = (titulo: string, corpo: string) => `<div style="font-family:Arial,sans-serif;color:#232323;max-width:720px">
      <div style="background:#232323;color:#fff;padding:16px 20px"><div style="width:60px;height:5px;background:#ff460a;margin-bottom:10px"></div><b style="font-size:18px">Gestão de Ausências · ${esc(titulo)}</b></div>
      <div style="padding:20px;border:1px solid #e2e2e2;border-top:0">${corpo}${botao}
      <p style="font-size:11px;color:#8a8a8a;margin-top:24px">Mensagem automática · Apenas circulação interna · Manserv</p></div></div>`;
    let enviados = 0; const falhas: string[] = [];
    async function enviar(para: string, assunto: string, html: string, qtd: number, detalhes: N) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST', headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: remetente, to: [para], subject: assunto, html })
      });
      if (!r.ok) { falhas.push(`${para}: ${(await r.text()).slice(0, 160)}`); return false; }
      await adm.from('medidas_envios').insert({ tipo, para, qtd, detalhes });
      enviados++; await pausa(600); // limite de envio do Resend
      return true;
    }
    const tabela = (ns: N[]) => `<table style="border-collapse:collapse;width:100%;font-size:13px;margin-top:8px"><thead><tr style="text-align:left;background:#f4f4f4">
      <th style="padding:7px">Colaborador</th><th style="padding:7px">UT</th><th style="padding:7px">Faltas</th><th style="padding:7px">Medida sugerida</th><th style="padding:7px">Prazo</th><th style="padding:7px">Situação</th></tr></thead><tbody>
      ${ns.map((n) => { const atr = n.prazo < hoje; return `<tr><td style="padding:7px;border-bottom:1px solid #eee"><b>${esc(n.nome)}</b><br><span style="color:#777">RE ${esc(n.id_contratado)} · ${compBR(n.competencia)}</span></td>
        <td style="padding:7px;border-bottom:1px solid #eee;font-size:12px">${esc(n.folha)}</td><td style="padding:7px;border-bottom:1px solid #eee">${n.qtd_faltas}</td>
        <td style="padding:7px;border-bottom:1px solid #eee">${esc(n.medida_sugerida)}</td>
        <td style="padding:7px;border-bottom:1px solid #eee;${atr ? 'color:#c62828;font-weight:bold' : ''}">${dataBR(n.prazo)}${atr ? ' (vencido)' : ''}</td>
        <td style="padding:7px;border-bottom:1px solid #eee">${esc(n.status)}</td></tr>`; }).join('')}</tbody></table>`;

    // ---- avisos aos coordenadores (novas / diário)
    if (tipo === 'novas' || tipo === 'diario') {
      const abertas = await todas('medidas_notificacoes', (q) => q.in('status', ABERTOS));
      const alvo = tipo === 'novas' ? abertas.filter((n) => !n.avisado_em) : abertas;
      const porResp: Record<string, N[]> = {};
      for (const n of alvo) for (const e of (n.responsaveis ?? [])) (porResp[e] = porResp[e] || []).push(n);
      for (const [email, ns] of Object.entries(porResp)) {
        const u = usuarios.find((x) => x.email === email && x.perfil === 'usuario' && !x.geop);
        if (!u) continue;
        if (tipo === 'diario' && ns.every((n) => String(n.ultimo_lembrete ?? '').slice(0, 10) === hoje)) continue; // já lembrado hoje
        ns.sort((a, b) => String(a.prazo).localeCompare(String(b.prazo)));
        const atrasadas = ns.filter((n) => n.prazo < hoje).length;
        const novas = ns.filter((n) => !n.avisado_em).length;
        const assunto = tipo === 'novas'
          ? `[Medidas disciplinares] ${ns.length} nova(s) notificação(ões) para aplicar`
          : `[Lembrete] ${ns.length} medida(s) disciplinar(es) pendente(s)${atrasadas ? ` · ${atrasadas} com prazo vencido` : ''}`;
        const intro = tipo === 'novas'
          ? `Os relatórios de ponto mostram <b>faltas injustificadas</b> na competência para os colaboradores abaixo. Aplique a medida disciplinar, registre no sistema se foi aplicada e quando, e <b>anexe o documento assinado</b>. O sistema lê o documento e conclui a notificação.`
          : `Estas notificações ainda estão em aberto${novas ? ` (${novas} nova(s))` : ''}. Você vai receber este lembrete todos os dias úteis até concluir cada uma: registre a medida aplicada, a data e anexe o documento assinado.`;
        const ok = await enviar(email, assunto, moldura('Medidas disciplinares', `<p>Olá, ${esc(String(u.nome).split(' ')[0])}!</p><p>${intro}</p>
          ${atrasadas ? `<p style="background:#fdeae6;border-left:3px solid #9c3022;padding:10px"><b>${atrasadas}</b> notificação(ões) com prazo vencido. A medida disciplinar deve ser aplicada logo após a falta (imediatidade); a demora pode caracterizar perdão tácito.</p>` : ''}
          ${tabela(ns)}`), ns.length, { ids: ns.map((n) => n.id) });
        if (ok) {
          const ids = ns.map((n) => n.id);
          await adm.from('medidas_notificacoes').update({ avisado_em: new Date().toISOString() }).in('id', ids).is('avisado_em', null);
          if (tipo === 'diario') await adm.from('medidas_notificacoes').update({ ultimo_lembrete: new Date().toISOString() }).in('id', ids);
          await adm.from('medidas_registros').insert(ns.map((n) => ({ notificacao_id: n.id, id_folha: n.id_folha, tipo: tipo === 'novas' ? 'aviso' : 'lembrete', texto: `${tipo === 'novas' ? 'Aviso' : 'Lembrete diário'} enviado por e-mail para ${u.nome}.`, autor_nome: 'Sistema' })));
        }
      }
    }

    // ---- relatório semanal para os GEOPs
    if (tipo === 'semanal') {
      const todasN = await todas('medidas_notificacoes');
      const vinc = await todas('usuario_uts', (q) => q.eq('ativo', true));
      const semana = new Date(Date.now() - 7 * 864e5).toISOString();
      for (const g of usuarios.filter((u) => u.geop && u.perfil === 'usuario')) {
        const folhas = new Set(vinc.filter((v) => v.email === g.email).map((v) => Number(v.id_folha)));
        const ns = todasN.filter((n) => folhas.has(Number(n.id_folha)));
        if (!ns.length) continue;
        const geradas = ns.length, gerSem = ns.filter((n) => n.criado_em >= semana).length;
        const fin = ns.filter((n) => FINAIS.includes(n.status)), finSem = fin.filter((n) => String(n.concluido_em) >= semana).length;
        const abertas = ns.filter((n) => ABERTOS.includes(n.status)), atr = abertas.filter((n) => n.prazo < hoje);
        const porCoord: Record<string, { g: number; f: number; a: number; v: number }> = {};
        for (const n of ns) for (const e of (n.responsaveis?.length ? n.responsaveis : ['(sem coordenador)'])) {
          const x = (porCoord[e] = porCoord[e] || { g: 0, f: 0, a: 0, v: 0 });
          x.g++; if (FINAIS.includes(n.status)) x.f++; if (ABERTOS.includes(n.status)) { x.a++; if (n.prazo < hoje) x.v++; }
        }
        const card = (v: number, r: string, cor = '#ff460a') => `<td style="padding:12px;border:1px solid #eee;text-align:center"><div style="font-size:26px;font-weight:bold;color:${cor}">${v}</div><div style="font-size:12px;color:#555">${r}</div></td>`;
        const html = moldura('Relatório semanal de medidas', `<p>Olá, ${esc(String(g.nome).split(' ')[0])}!</p>
          <p>Resumo das notificações de medida disciplinar da sua carteira (${folhas.size} UTs) em ${dataBR(hoje)}.</p>
          <table style="border-collapse:collapse;width:100%"><tr>${card(geradas, `notificações geradas<br>(${gerSem} nesta semana)`)}${card(fin.length, `finalizadas<br>(${finSem} nesta semana)`, '#2e7d32')}${card(abertas.length, `em aberto<br>(${atr.length} com prazo vencido)`, atr.length ? '#9c3022' : '#ff460a')}</tr></table>
          <h3 style="font-size:15px;margin:18px 0 4px">Por coordenador</h3>
          <table style="border-collapse:collapse;width:100%;font-size:13px"><thead><tr style="text-align:left;background:#f4f4f4"><th style="padding:7px">Coordenador</th><th style="padding:7px">Geradas</th><th style="padding:7px">Finalizadas</th><th style="padding:7px">Em aberto</th><th style="padding:7px">Vencidas</th></tr></thead><tbody>
          ${Object.entries(porCoord).sort((a, b) => b[1].a - a[1].a).map(([e, x]) => `<tr><td style="padding:7px;border-bottom:1px solid #eee">${esc(e.includes('@') ? nomeDe(e) : e)}</td><td style="padding:7px;border-bottom:1px solid #eee">${x.g}</td><td style="padding:7px;border-bottom:1px solid #eee">${x.f}</td><td style="padding:7px;border-bottom:1px solid #eee">${x.a}</td><td style="padding:7px;border-bottom:1px solid #eee;${x.v ? 'color:#c62828;font-weight:bold' : ''}">${x.v}</td></tr>`).join('')}</tbody></table>
          ${atr.length ? `<h3 style="font-size:15px;margin:18px 0 4px">Com prazo vencido</h3>${tabela(atr.slice(0, 30))}${atr.length > 30 ? `<p style="font-size:12px;color:#777">… e mais ${atr.length - 30}.</p>` : ''}` : ''}`);
        await enviar(g.email, `[Medidas disciplinares] Relatório semanal: ${geradas} geradas, ${fin.length} finalizadas, ${abertas.length} em aberto`, html, geradas,
          { geradas, finalizadas: fin.length, abertas: abertas.length, vencidas: atr.length });
      }
    }
    return json({ enviados, falhas });
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
