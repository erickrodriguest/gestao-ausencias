// =====================================================================
// Supabase Edge Function "ler-documento"
// Lê (transcreve) o documento de uma medida disciplinar quando ele é uma
// FOTO ou um PDF DIGITALIZADO, usando a IA Claude (Anthropic).
// O site compara o texto devolvido com o nome do colaborador, o tipo de
// medida e a data informados pelo coordenador.
//
// Segredos (Supabase → Edge Functions → Secrets):
//   ANTHROPIC_API_KEY  chave da API da Anthropic (a mesma do "assistente")
//   ANTHROPIC_MODEL    opcional (padrão: claude-sonnet-5-5)
//
// Segurança: o arquivo é baixado COM O LOGIN de quem pediu a leitura, então
// só é lido se a pessoa tiver acesso à UT do documento.
// =====================================================================
import { createClient } from 'jsr:@supabase/supabase-js@2';
import { encodeBase64 } from 'jsr:@std/encoding@1/base64';

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS'
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const json = (b: unknown, s = 200) => new Response(JSON.stringify(b), { status: s, headers: { ...CORS, 'Content-Type': 'application/json' } });
  try {
    const chave = Deno.env.get('ANTHROPIC_API_KEY');
    if (!chave) return json({ erro: 'ANTHROPIC_API_KEY não configurada' }, 501);
    const sb = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_PUBLISHABLE_KEY') ?? Deno.env.get('SUPABASE_ANON_KEY')!,
      { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } });
    const { data: eu } = await sb.rpc('meu_perfil');
    if (!eu || !eu.ativo) return json({ erro: 'Não autorizado' }, 401);

    const { caminho } = await req.json();
    if (!caminho || !/^\d+\/\d+\/[^/]+$/.test(String(caminho))) return json({ erro: 'Caminho inválido' }, 400);
    const { data: arq, error } = await sb.storage.from('medidas').download(caminho);
    if (error || !arq) return json({ erro: 'Arquivo não encontrado ou sem acesso' }, 404);
    if (arq.size > 10 * 1024 * 1024) return json({ erro: 'Arquivo maior que 10 MB' }, 413);

    const nome = String(caminho).toLowerCase();
    const tipo = nome.endsWith('.pdf') ? 'application/pdf' : nome.endsWith('.png') ? 'image/png' : nome.endsWith('.webp') ? 'image/webp' : /\.jpe?g$/.test(nome) ? 'image/jpeg' : '';
    if (!tipo) return json({ erro: 'Formato não suportado para leitura por IA' }, 415);
    const dados = encodeBase64(new Uint8Array(await arq.arrayBuffer()));
    const bloco = tipo === 'application/pdf'
      ? { type: 'document', source: { type: 'base64', media_type: tipo, data: dados } }
      : { type: 'image', source: { type: 'base64', media_type: tipo, data: dados } };

    const r = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'x-api-key': chave, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
      body: JSON.stringify({
        model: Deno.env.get('ANTHROPIC_MODEL') ?? 'claude-sonnet-5-5',
        max_tokens: 3000,
        system: 'Você transcreve documentos trabalhistas (advertências, suspensões, convocações). Devolva SOMENTE o texto do documento, fielmente, em português, sem comentários. Datas no formato em que aparecem. Se houver assinaturas, escreva [assinatura] no lugar. Se o documento estiver ilegível, devolva apenas: ILEGÍVEL.',
        messages: [{ role: 'user', content: [bloco, { type: 'text', text: 'Transcreva o texto deste documento.' }] }]
      })
    });
    if (!r.ok) return json({ erro: 'Falha na leitura por IA: ' + r.status }, 502);
    const d = await r.json();
    const texto = (d.content ?? []).filter((c: { type: string }) => c.type === 'text').map((c: { text: string }) => c.text).join('\n').trim();
    if (!texto || texto === 'ILEGÍVEL') return json({ texto: '', ilegivel: true });
    return json({ texto });
  } catch (e) {
    return json({ erro: String(e) }, 500);
  }
});
