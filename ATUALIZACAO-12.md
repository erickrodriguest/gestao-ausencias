# Atualização 12: falta abonada sai da notificação

Este pacote já inclui as Atualizações 9, 10 e 11. Se você ainda não subiu essas, suba só este.

## Regra
- Quando um dia de falta é **abonado no ponto** depois de gerada a notificação, esse dia sai da notificação, como acontece com o atestado do Manserv Med.
- Se todos os dias da notificação forem abonados, ela é encerrada com a situação **Falta abonada**. Ela não é apagada: fica no histórico, com as datas e o registro automático.
- Os dias que **não** forem abonados continuam na notificação em aberto, aguardando a tratativa dos responsáveis (coordenador e Adm UT).
- O abono é detectado na reimportação do relatório de ponto, quando o dia deixa de constar como falta injustificada (abonado, compensado no banco de horas ou com atestado lançado no ponto).
- Vale para notificações ainda sem medida registrada. Também é verificado ao clicar em **Gerar notificações**.

## Supabase
`supabase/20_abono_retira_notificacao.sql` já foi aplicado. Não precisa rodar nada. A regra já funciona nas próximas importações, mesmo antes de subir este pacote.

## Site (precisa subir no GitHub)
- Nova situação **Falta abonada** no filtro e nas etiquetas.
- No detalhe da notificação aparecem os dias abonados.
- O tutorial foi atualizado com a regra.
