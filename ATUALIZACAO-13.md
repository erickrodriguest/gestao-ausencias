# Atualização 13: medida por outro motivo, marcação regularizada e aviso de novidades

Este pacote já inclui as Atualizações 9 a 12.

## Importante: a ordem
1. **Primeiro o banco:** o arquivo `supabase/21b_marcacao_regularizada.sql` precisa estar aplicado no Supabase **antes** de subir o site. A parte `21a` já foi aplicada.
2. **Depois o site:** suba o pacote no GitHub. Se o site subir antes do 21b, a importação de relatórios de ponto dá erro.

## 1. Medida por outro motivo
- Novo botão **"+ Medida por outro motivo"** em Medidas disciplinares, para coordenador, Adm UT e administrador.
- Segue a Matriz de Consequências (D-00348-0175.151): 65 condutas em 21 fundamentações. Faltas injustificadas e abandono continuam no fluxo automático.
- **A ocorrência é contada por fundamentação.** Insubordinação conta só insubordinação, e as medidas por faltas não entram na conta.
- O sistema mostra a progressão da 1ª à 6ª ocorrência e não aceita medida mais branda que a matriz. Medida mais severa exige justificativa (Obs. 1).
- A descrição do fato e a data são obrigatórias.
- O documento assinado é lido e conferido como nas faltas.
- **Jurídico:**
  - suspensões C e D geram o alerta para abrir chamado no Jurídico depois do documento confirmado;
  - justa causa vai direto para o Jurídico.

## 2. Marcação de ponto regularizada (retirada sem histórico)
- Quando um relatório de ponto é importado de novo, a regra vale para cada falta injustificada que:
  - já tinha vindo antes no **mesmo tipo de relatório** (Resumo de Ocorrências, Falta e Débito BH ou APDATA x SIG);
  - é de uma UT e de uma data cobertas pelo arquivo novo;
  - não veio no arquivo novo.
- Essa falta é tratada como marcação regularizada:
  - o dia sai da notificação em aberto;
  - se a notificação ficar sem dias, ela é **apagada de vez, sem histórico**;
  - a falta sai da base e deixa de contar no absenteísmo.
- Notificações que já têm medida registrada não mudam.
- Se a mesma falta ainda aparece em outro tipo de relatório, ela só sai quando sumir de todos.
- O resultado aparece na tela de importação, por exemplo: "Marcação regularizada: 3 falta(s) retirada(s)".

## 3. Comunicação
- **Aviso de novidades no login:** aparece uma vez para cada usuário e depois fica no menu Ajuda → Novidades. Quem nunca entrou vê o tutorial, que também ganhou o passo "Medida por outro motivo".
- **E-mail aos usuários:** enviado depois da implantação, com a autorização do administrador.
