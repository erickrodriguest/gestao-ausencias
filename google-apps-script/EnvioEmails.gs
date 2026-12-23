/**
 * =====================================================================
 *  Gestão de Ausências · Envio dos e-mails pelo Gmail
 *  Rode este script na conta gestao.ausencias.manserv@gmail.com
 *  (script.google.com → Novo projeto → cole tudo → preencha a CHAVE abaixo)
 *
 *  O banco do sistema prepara os e-mails (avisos, lembretes diários,
 *  relatório semanal e alertas do Jurídico). Este script, a cada 10 minutos,
 *  busca os que estão na fila e envia pelo Gmail.
 * =====================================================================
 */
const ENDERECO_SUPABASE = 'https://kuwhfhikkinfexpqkiff.supabase.co';
const CHAVE_PUBLICA     = 'sb_publishable_FvopNl5s5TawuvUCtJ7UMw_xgVhQnhx';
const CHAVE_DO_SCRIPT   = 'COLE_AQUI_A_CHAVE_DO_SCRIPT';   // <<< veja o guia (Passo 3)
const NOME_REMETENTE    = 'Gestão de Ausências · Manserv';

/** Passo 1 (uma vez): instala o envio automático a cada 10 minutos. */
function instalar() {
  ScriptApp.getProjectTriggers().forEach(function (t) { ScriptApp.deleteTrigger(t); });
  ScriptApp.newTrigger('enviarFila').timeBased().everyMinutes(10).create();
  enviarFila();
  Logger.log('Pronto: o envio automático está ligado (a cada 10 minutos).');
}

/** Envia os e-mails que estão na fila. */
function enviarFila() {
  if (CHAVE_DO_SCRIPT.indexOf('COLE_AQUI') === 0) throw new Error('Preencha a CHAVE_DO_SCRIPT no topo do código.');
  var cota = MailApp.getRemainingDailyQuota();
  if (cota <= 0) { Logger.log('Cota diária do Gmail esgotada. O envio continua amanhã.'); return; }
  var fila = chamar('emails_pendentes', { p_chave: CHAVE_DO_SCRIPT, p_limite: Math.min(40, cota) });
  var enviados = 0;
  fila.forEach(function (e) {
    var destinatarios = (e.para || []).length + (e.cc || []).length;
    if (destinatarios > MailApp.getRemainingDailyQuota()) return;   // fica para amanhã
    try {
      MailApp.sendEmail({
        to: (e.para || []).join(','),
        cc: (e.cc || []).join(','),
        subject: e.assunto,
        htmlBody: e.html,
        name: NOME_REMETENTE
      });
      chamar('marcar_email', { p_chave: CHAVE_DO_SCRIPT, p_id: e.id, p_erro: null });
      enviados++;
    } catch (err) {
      chamar('marcar_email', { p_chave: CHAVE_DO_SCRIPT, p_id: e.id, p_erro: String(err) });
    }
  });
  Logger.log(enviados + ' e-mail(s) enviado(s). Cota restante hoje: ' + MailApp.getRemainingDailyQuota());
}

function chamar(funcao, corpo) {
  var r = UrlFetchApp.fetch(ENDERECO_SUPABASE + '/rest/v1/rpc/' + funcao, {
    method: 'post',
    contentType: 'application/json',
    headers: { apikey: CHAVE_PUBLICA },
    payload: JSON.stringify(corpo),
    muteHttpExceptions: true
  });
  if (r.getResponseCode() >= 300) throw new Error('Supabase respondeu ' + r.getResponseCode() + ': ' + r.getContentText());
  var t = r.getContentText();
  return t ? JSON.parse(t) : null;
}
