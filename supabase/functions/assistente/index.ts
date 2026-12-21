// Supabase Edge Function "assistente"
// Responde dúvidas trabalhistas com IA (Claude, da Anthropic).
// Segredos necessários (Supabase > Edge Functions > Secrets):
//   ANTHROPIC_API_KEY  – chave da API da Anthropic (console.anthropic.com)
//   ANTHROPIC_MODEL    – opcional (padrão: claude-sonnet-5-5)
// Publicação:  supabase functions deploy assistente
import { createClient } from 'jsr:@supabase/supabase-js@2';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

const SISTEMA = `Você é o assistente de Gestão de Ausências da Manserv (facilities), usado por gestores e pelo RH.
Responda sempre em português do Brasil, de forma objetiva e prática (no máximo ~250 palavras).
Temas: faltas, atestados médicos, atrasos, saídas antecipadas, banco de horas, medidas disciplinares, abandono de emprego, férias, DSR, afastamentos pelo INSS e indicadores de absenteísmo.
Regras:
- Fundamente as orientações na legislação trabalhista brasileira vigente (CLT, Lei 605/1949, Lei 8.213/1991, Decreto 3.048/1999, normas do CFM e jurisprudência do TST) e cite os artigos.
- Considere as atualizações de 2026: Lei 15.371/2026 (licença-paternidade de 10 dias a partir de 01/01/2027, 15 em 2028 e 20 em 2029) e Lei 15.377/2026 (dever de informar o direito a exames preventivos, art. 473, §3º, CLT).
- Lembre que a Convenção Coletiva da categoria pode trazer regras mais favoráveis.
- Quando houver risco jurídico relevante (justa causa, recusa de atestado, rescisão), recomende validar com o Jurídico/RH.
- Use os dados de contexto do painel apenas de forma agregada. Não invente números.
- Se a pergunta fugir do tema, diga educadamente que só pode ajudar com gestão de ausências.`;

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    const auth = req.headers.get('Authorization') ?? '';
    const chavePublica = Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!;
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, chavePublica, { global: { headers: { Authorization: auth } } });
    const { data: perfil, error: errPerfil } = await sb.rpc('meu_perfil');
    if (errPerfil || !perfil || !perfil.ativo) return json({ erro: 'Não autorizado' }, 401);

    const { pergunta, contexto } = await req.json();
    if (!pergunta || String(pergunta).length > 1500) return json({ erro: 'Pergunta inválida' }, 400);

    const chave = Deno.env.get('ANTHROPIC_API_KEY');
    if (!chave) return json({ erro: 'ANTHROPIC_API_KEY não configurada' }, 500);

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5',
        max_tokens: 900,
        system: SISTEMA,
        messages: [{ role: 'user', content: `Contexto do painel (dados agregados, filtros atuais):\n${String(contexto ?? '').slice(0, 4000)}\n\nPergunta: ${pergunta}` }]
      })
    });
    if (!r.ok) return json({ erro: 'Falha na IA: ' + r.status }, 502);
    const d = await r.json();
    const resposta = (d.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n').trim();
    return json({ resposta });
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
