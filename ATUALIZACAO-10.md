# Atualização 10: absenteísmo do SIG passa a ser opcional

Este pacote já inclui tudo da Atualização 9. Se você ainda não subiu a 9, suba só este.

## O que mudou
- O campo **Absenteísmo acumulado do colaborador (SIG)** deixou de ser obrigatório ao registrar a medida (aplicada ou não aplicada). Ele continua no formulário como informação de apoio à decisão, com a indicação "opcional".
- Se for preenchido, o valor precisa estar entre 0 e 100%. Se ficar em branco, o histórico registra "absenteísmo acumulado: não informado".
- O texto do e-mail de aviso e o tutorial foram ajustados: consultar o SIG é recomendado, não obrigatório.

## Supabase
O arquivo `supabase/18_absenteismo_opcional.sql` já foi aplicado. Não precisa rodar nada.

## O que você precisa fazer
Enviar o conteúdo do pacote ao GitHub, como nas outras vezes. O `config.js` não vem no pacote.
