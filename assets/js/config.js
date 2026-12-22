// =====================================================================
//  ARQUIVO DE CONFIGURAÇÃO  —  é o ÚNICO arquivo que você precisa editar
// =====================================================================
//
//  O QUE FAZER: troque o texto que está entre as aspas simples ' '
//  nas duas linhas marcadas com  <<<  logo abaixo.
//
//  EXEMPLO de como deve ficar depois de preenchido:
//
//    ENDERECO_SUPABASE: 'https://abcdefghijklmnop.supabase.co',
//    CHAVE_PUBLICA_SUPABASE: 'sb_publishable_AbCdEf123456...',
//
//  CUIDADOS:
//   • Mantenha as aspas simples ' no começo e no fim de cada valor.
//   • Mantenha a vírgula , no final de cada linha.
//   • Não apague nenhuma outra linha deste arquivo.
//   • NUNCA cole aqui a chave "secret" (sb_secret_...) nem a "service_role".
//
//  Enquanto as duas linhas estiverem vazias (''), o site funciona em
//  MODO DEMONSTRAÇÃO: os dados ficam só no seu navegador. Serve para testes.
// =====================================================================
window.APP_CONFIG = {

  ENDERECO_SUPABASE: 'https://kuwhfhikkinfexpqkiff.supabase.co',            // <<< 1) Project URL
  CHAVE_PUBLICA_SUPABASE: 'sb_publishable_FvopNl5s5TawuvUCtJ7UMw_xgVhQnhx',   // <<< 2) Publishable key

  // ---- Ajustes opcionais (pode deixar como está) --------------------
  META_ABSENTEISMO: 3,          // meta de absenteísmo, em %
  DIA_INICIO_COMPETENCIA: 16,   // competência vai do dia 16 ao dia 15
  USAR_ASSISTENTE_IA: true,     // usa a IA se ela tiver sido ativada (Parte 9 do guia)
  NOME_SISTEMA: 'Gestão de Ausências'
};
