// =====================================================================
// Supabase Edge Function "notificar"
// Envia por e-mail os avisos do Plano de Ação (serviço Resend: resend.com)
//
// Segredos (Supabase → Edge Functions → Secrets):
//   RESEND_API_KEY   chave criada em resend.com → API Keys
//   EMAIL_REMETENTE  ex.: Gestão de Ausências <nao-responda@manserv.com.br>
//                    (o domínio precisa estar verificado no Resend)
//   SITE_URL         endereço do site, ex.: https://usuario.github.io/gestao-ausencias/
//
// Tipos de aviso:
//   novo        → responsável recebe o plano criado (enviado por administradores ou GEOPs)
//   lembrete    → responsável recebe um lembrete das pendências (administradores ou GEOPs)
//   atualizacao → avisa a outra parte (responsável ↔ quem criou o plano)
// O destinatário é sempre lido do banco: não é possível enviar para outro endereço.
// =====================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};
const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
const dataBR = (d: string) => { const [y, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${y}`; };
const COR: Record<string, string> = { 'Crítica': '#9c3022', 'Alta': '#ff460a', 'Média': '#e3a400', 'Baixa': '#416e7d' };

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    const chave = Deno.env.get('RESEND_API_KEY');
    const remetente = Deno.env.get('EMAIL_REMETENTE');
    if (!chave || !remetente) return json({ erro: 'Envio automático não configurado' }, 501);

    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });

    const { data: eu } = await sb.rpc('meu_perfil');
    if (!eu || !eu.ativo) return json({ erro: 'Não autorizado' }, 401);

    const { plano_id, tipo, mensagem } = await req.json();
    const { data: plano } = await sb.from('planos_acao').select('*').eq('id', plano_id).single();
    if (!plano) return json({ erro: 'Plano não encontrado' }, 404);
    const { data: ativs } = await sb.from('plano_atividades').select('*').eq('plano_id', plano_id).order('ordem');

    let para: string, nomePara: string, assunto: string, intro: string;
    if (tipo === 'novo' || tipo === 'lembrete') {
      if (!(eu.gestor_planos || eu.perfil === 'admin')) return json({ erro: 'Somente gestores enviam este aviso' }, 403);
      para = plano.responsavel_email; nomePara = plano.responsavel_nome;
      assunto = tipo === 'novo' ? `[Plano de Ação] Novo plano designado: ${plano.titulo}` : `[Plano de Ação] Lembrete de pendências: ${plano.titulo}`;
      intro = tipo === 'novo'
        ? `${esc(eu.nome)} designou a você um plano de ação. Acesse o sistema para acompanhar e atualizar as atividades.`
        : `${esc(eu.nome)} enviou um lembrete sobre as atividades pendentes deste plano.`;
    } else if (tipo === 'atualizacao') {
      const souResp = eu.email === plano.responsavel_email;
      if (!souResp && !(eu.gestor_planos || eu.perfil === 'admin')) return json({ erro: 'Sem permissão' }, 403);
      para = souResp ? plano.criado_por : plano.responsavel_email;
      nomePara = souResp ? plano.criado_por_nome : plano.responsavel_nome;
      assunto = `[Plano de Ação] Atualização: ${plano.titulo} (${plano.status})`;
      intro = `${esc(eu.nome)} atualizou o plano de ação. Situação atual: <b>${esc(plano.status)}</b>.`;
    } else return json({ erro: 'Tipo inválido' }, 400);

    const hoje = new Date().toISOString().slice(0, 10);
    const linhas = (ativs ?? []).map((a) => {
      const atrasada = a.prazo < hoje && ['Pendente', 'Em andamento'].includes(a.status);
      return `<tr><td style="padding:8px;border-bottom:1px solid #eee">${esc(a.descricao)}</td>
        <td style="padding:8px;border-bottom:1px solid #eee"><span style="background:${COR[a.urgencia]};color:#fff;padding:2px 8px;border-radius:3px;font-size:12px">${esc(a.urgencia)}</span></td>
        <td style="padding:8px;border-bottom:1px solid #eee;${atrasada ? 'color:#c62828;font-weight:bold' : ''}">${dataBR(a.prazo)}${atrasada ? ' (atrasada)' : ''}</td>
        <td style="padding:8px;border-bottom:1px solid #eee">${esc(a.status)}</td></tr>`;
    }).join('');
    const site = (Deno.env.get('SITE_URL') ?? '').replace(/\/?$/, '/');
    const html = `<div style="font-family:Arial,sans-serif;color:#232323;max-width:680px">
      <div style="background:#232323;color:#fff;padding:16px 20px"><div style="width:60px;height:5px;background:#ff460a;margin-bottom:10px"></div><b style="font-size:18px">Gestão de Ausências · Plano de Ação</b></div>
      <div style="padding:20px;border:1px solid #e2e2e2;border-top:0">
        <p>Olá, ${esc(String(nomePara || '').split(' ')[0])}!</p><p>${intro}</p>
        ${mensagem ? `<p style="background:#fff3ee;border-left:3px solid #ff460a;padding:10px">${esc(mensagem)}</p>` : ''}
        <h2 style="font-size:17px;margin:18px 0 6px">${esc(plano.titulo)}</h2>
        ${plano.diagnostico ? `<p style="white-space:pre-wrap;color:#5b5b5b;font-size:14px">${esc(plano.diagnostico)}</p>` : ''}
        <table style="border-collapse:collapse;width:100%;font-size:14px;margin-top:10px"><thead><tr style="text-align:left;background:#f4f4f4">
          <th style="padding:8px">Atividade</th><th style="padding:8px">Urgência</th><th style="padding:8px">Prazo</th><th style="padding:8px">Situação</th></tr></thead><tbody>${linhas}</tbody></table>
        ${site.length > 1 ? `<p style="margin-top:22px"><a href="${esc(site)}app.html#planos" style="background:#ff460a;color:#fff;padding:11px 18px;text-decoration:none;border-radius:4px;font-weight:bold">Abrir o Plano de Ação</a></p>` : ''}
        <p style="font-size:11px;color:#8a8a8a;margin-top:24px">Mensagem automática · Apenas circulação interna · Manserv</p>
      </div></div>`;

    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${chave}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: remetente, to: [para], subject: assunto, html })
    });
    if (!r.ok) return json({ erro: 'Falha no envio: ' + (await r.text()).slice(0, 300) }, 502);

    await sb.rpc('registrar_notificacao', { p_plano: plano_id, p_para: para, p_meio: 'e-mail automático' });
    return json({ enviado: true, para });
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
