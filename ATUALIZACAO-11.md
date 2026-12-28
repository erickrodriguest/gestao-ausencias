# Atualização 11: correção da importação e indicadores clicáveis

Este pacote já inclui as Atualizações 9 e 10. Se você ainda não subiu essas, suba só este.

## 1. Importação do Manserv Med e "Gerar notificações" (já corrigido no Supabase)
- **Causa do erro "canceling statement due to statement timeout":** a regra criada na Atualização 9 ("falta com atestado não vira medida") revisava as notificações a cada linha do relatório de atestados e comparava nomes sem índice. Com 1.279 atestados, passava do limite de 8 segundos do Supabase.
- **Correção (`supabase/19_desempenho_importacao.sql`, já aplicado):**
  - o nome normalizado do paciente fica gravado e indexado;
  - a revisão roda uma única vez, no fim da importação;
  - a busca olha só as datas próximas das faltas.
- **Resultado no teste:** a importação de 1.300 atestados caiu de 62 segundos para menos de 0,5 segundo. Gerar notificações para cerca de 850 colaboradores leva menos de 1 segundo.
- A regra do atestado continua valendo do mesmo jeito.

**O que fazer agora:** importar de novo o arquivo **Manserv med.xlsx** e depois clicar em **Gerar notificações** para criar as notificações da competência 01/2027. Essas duas ações já funcionam no site atual, sem esperar o GitHub.

## 2. Indicadores clicáveis (precisa subir no GitHub)
Na tela de Medidas disciplinares, clicar em um indicador abre a lista de notificações já filtrada:
- Notificações geradas → todas
- Em aberto → em aberto
- Com prazo vencido → atrasadas
- Concluídas → concluídas
- Não aplicadas → não aplicadas
- Pendências jurídicas → chamado ou parecer pendente

O indicador escolhido fica destacado com borda laranja, e a tela rola até a lista.
