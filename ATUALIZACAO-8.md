# Atualização 8 · Matriz de consequências, etapa jurídica e e-mails pelo Gmail

Esta atualização **não apaga nenhum dado**. As 244 notificações já geradas continuam abertas e passam a usar o formulário novo.

---

## O que muda nas Medidas disciplinares

### 1. Medida pela matriz de consequências (D-00348-0175.151)
Ao registrar a medida, o coordenador:
- informa **qual ocorrência** é a do colaborador (1ª a 6ª). O histórico do colaborador no sistema aparece logo acima, como referência;
- recebe do sistema a medida que a matriz determina para faltas injustificadas (desídia):

| Ocorrência | Medida | Letra |
|---|---|---|
| 1ª | Advertência verbal | A |
| 2ª e 3ª | Advertência escrita | B |
| 4ª | Suspensão de 1 dia (1ª suspensão) | C |
| 5ª | Suspensão de 3 dias (2ª suspensão) | D |
| 6ª | Justa causa, com aprovação do Jurídico | E |

- **Abandono de emprego:** o coordenador escolhe **1º ou 2º telegrama de convocação**.
- **Medida mais severa (Obs. 1 da matriz):** permitida, com justificativa obrigatória. Medida **mais branda** que a matriz não é aceita.
- **Treinamento (Obs. 3):** para as medidas A a D, há uma caixa para marcar "treinamento específico refeito".

### 2. Absenteísmo acumulado
É um campo **obrigatório**, preenchido pelo coordenador com o valor do SIG (em %). Vale tanto para a medida aplicada quanto para a não aplicada, e fica registrado na notificação, na biblioteca e no alerta jurídico. A decisão de aplicar ou não a medida continua sendo do coordenador.

### 3. Etapa jurídica

| Situação | O que acontece |
|---|---|
| 1ª suspensão (C), 2ª suspensão (D) ou 2º telegrama, com o documento confirmado | A notificação fica marcada **"Abrir chamado no Jurídico"**, e o coordenador recebe o alerta por e-mail. |
| 6ª ocorrência (justa causa) | Não há documento para anexar nesse momento. A notificação fica **"Encaminhada ao Jurídico"**, e o alerta é enviado na hora. |
| Chamado aberto | O coordenador clica em **Registrar chamado** e informa o número. A situação passa para **"Aguardando parecer do Jurídico"**. |
| Parecer recebido | O coordenador clica em **Registrar parecer**: **JC aprovada** ou **JC não aprovada**. |

- **Justa causa aprovada:** informe a data da dispensa. A justa causa entra na biblioteca do colaborador.
- **Justa causa não aprovada:** a notificação volta para o coordenador registrar outra medida da matriz.
- **Para encontrar esses casos:** o filtro **Situação** tem a opção **Pendências jurídicas**, e há um indicador novo no topo da página.

---

## E-mails pelo Gmail (sem depender da TI)

O banco prepara os e-mails, e um script na conta **gestao.ausencias.manserv@gmail.com** envia pelo Gmail a cada 10 minutos.

| E-mail | Quando | Para quem |
|---|---|---|
| Notificações novas | Após cada importação | Coordenador |
| Lembrete diário | Dias úteis, 07h45 | Coordenadores com pendências (inclusive as jurídicas) |
| Relatório semanal | Segundas, 08h15 | GEOPs |
| Alerta jurídico | Na hora | Somente o coordenador (sem cópia) |

Limites e cuidados:
- O Gmail gratuito envia para até **100 destinatários por dia**. Se faltar cota, o envio continua no dia seguinte.
- Lembretes de dias anteriores que não saíram são descartados, para não chegar uma pilha de e-mails atrasados.

---

## PARTE A · Banco de dados
- **Já aplicado:** a matriz, o absenteísmo e a etapa jurídica (arquivo `12_matriz_juridico.sql`) já estão no seu Supabase.
- **Falta aplicar:** a fila de e-mails (`13_fila_emails_gmail.sql`). Rode no **SQL Editor** se ainda não foi aplicado. Pode rodar mais de uma vez sem problema.

## PARTE B · Site no GitHub (5 min)
1. Descompacte **atualizacao-8-matriz-juridico-gmail.zip**.
2. No GitHub, abra **gestao-ausencias** → **Add file** → **Upload files**.
3. Arraste todo o conteúdo da pasta e clique em **Commit changes**.
4. Aguarde de 2 a 5 minutos e abra o site com **Ctrl + Shift + R**.

O pacote não contém o `config.js`.

## PARTE C · Ligar o envio pelo Gmail (10 min)
1. Entre em **https://script.google.com** com a conta **gestao.ausencias.manserv@gmail.com** e clique em **Novo projeto**.
2. Apague o código de exemplo. Abra `google-apps-script/EnvioEmails.gs` com o Bloco de Notas, copie tudo e cole no editor.
3. **Pegue a chave do script:**
   1. No Supabase, vá em **SQL Editor** e rode:
      ```sql
      select valor from public.app_segredos where nome = 'apps_script';
      ```
   2. Copie o valor.
   3. No script, troque `COLE_AQUI_A_CHAVE_DO_SCRIPT` pelo valor, mantendo as aspas.
   Não envie essa chave para ninguém: ela dá acesso à fila de e-mails.
4. Clique no disquete (**Salvar**). No menu de funções, escolha **instalar** e clique em **Executar**.
5. O Google pede autorização:
   1. Clique em **Revisar permissões** e escolha a conta.
   2. Clique em **Avançado** → **Acessar (não seguro)**. O aviso aparece porque o script é seu e não foi publicado; é normal.
   3. Clique em **Permitir**.
6. **Teste:** no site, entre como administrador → **Medidas disciplinares** → **E-mail de teste**. O e-mail chega em até 10 minutos. Olhe também a caixa de spam.

Se o e-mail de teste não chegar, abra o script e veja **Execuções**, no menu da esquerda. A mensagem de erro aparece ali.
