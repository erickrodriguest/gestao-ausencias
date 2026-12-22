# Atualização 6 · Medidas disciplinares, GEOP por carteira e correção "usuários sem dados"

Esta atualização **não apaga nenhum dado**. Usuários, senhas, relatórios, atestados e planos continuam como estão.

**Tempo:** cerca de 25 minutos.

> 🚨 **URGENTE:** faça a **Parte A** agora, mesmo que o resto fique para depois. Ela corrige o problema dos usuários que não conseguem ver os dados, e o efeito é imediato.

---

## O que há de novo

### 1. Medidas disciplinares (agora é a página principal)
O site passa a abrir em **Medidas disciplinares**. O Dashboard continua disponível, no grupo **Análises** do menu.

**Como funciona:**
1. Um administrador importa os relatórios de ponto, como já faz hoje.
2. Para cada colaborador com **falta injustificada** na competência, o sistema cria uma **notificação** para o coordenador da UT.
3. Cada notificação traz:
   - as datas das faltas;
   - a **medida sugerida** e o motivo dela;
   - um **prazo de 7 dias** para aplicar a medida. A medida precisa ser aplicada logo após a falta; se demorar, pode ser entendida como perdão.
4. O coordenador abre a notificação, clica em **Registrar medida** e informa:
   - se a medida **foi aplicada** e **quando**;
   - qual medida aplicou;
   - o **documento assinado** (PDF, Word ou foto).
5. O sistema **lê o documento** e confere três coisas: o **nome do colaborador**, o **tipo de medida** e a **data de aplicação**. Na suspensão, confere também os dias.
   - **Se tudo confere:** a notificação é concluída e a medida entra na **Biblioteca** do colaborador, um histórico permanente com o documento.
   - **Se algo não confere:** a notificação fica como **"Documento divergente"** e mostra o motivo. O coordenador envia o documento certo, ou um administrador confere e confirma manualmente, com justificativa registrada.
6. Se a medida **não** foi aplicada (por exemplo, a falta foi abonada depois), o coordenador registra a justificativa e a notificação é encerrada.

**Medida sugerida:** a gradação segue as faltas da competência e as medidas aplicadas ao colaborador nos últimos 12 meses.

| Situação | Medida sugerida |
|---|---|
| 1 falta, sem medida anterior | Advertência escrita |
| 2 faltas, ou 1 falta com 1 medida anterior | Advertência escrita (faltas repetidas / reincidência) |
| 3 ou mais faltas, ou reincidência maior | Suspensão de 1, 3 ou 5 dias (máximo legal de 30 dias, CLT art. 474) |
| Reincidência elevada | Suspensão de 5 dias e avaliação de justa causa por desídia com o RH/Jurídico (CLT art. 482, "e") |
| 10 ou mais faltas seguidas | Convocação formal de retorno (indício de abandono, CLT art. 482, "i") |

A medida sugerida é uma orientação. O coordenador registra a medida que de fato aplicou.

**Quem vê o quê:**

| Perfil | O que faz |
|---|---|
| **Coordenador** | Vê e trata as notificações das suas UTs. Recebe **lembrete diário** por e-mail até concluir. |
| **GEOP** | Vê as notificações da carteira dele, sem tratar. **Não** recebe lembrete diário; recebe **um relatório por semana** (segunda-feira) com quantas notificações foram geradas, finalizadas e quantas estão em aberto, por coordenador. |
| **Administrador** | Vê e trata tudo. Pode gerar notificações, enviar os avisos e conferir documentos manualmente. |

As notificações são geradas sozinhas a cada importação. O botão **Gerar notificações** serve para gerar na hora, sem importar nada.

### 2. GEOP por carteira (correção dos dados misturados)
- Célio e Tarso agora veem **somente a carteira deles**: as UTs em que aparecem na coluna **GEOP** da planilha "Relação UTs Gerencia CH e TL". Antes, os dois viam tudo, e por isso os dados se misturavam.
- A regra vale para todas as páginas: Medidas, Atestados, Plano de Ação, Dashboard e Sugestões.
- **Hugo Martins** aparece nos **dois** GEOPs:

| GEOP | UTs do Hugo |
|---|---|
| Célio | 3 |
| Tarso | 9 |

  Cada GEOP vê só as UTs do Hugo que pertencem à carteira dele.
- A planilha enviada já está aplicada:
  - 4 UTs de Macaé passaram a ser do Hugo;
  - entrou a UT 70669003 (FERROPORT-LIMP.PRED-MS-RIO DE JANEIRO, do Jackson).
- Na lista de usuários, cada coordenador mostra os GEOPs e quantas UTs tem em cada um (por exemplo, "GEOP Célio: 3 UTs · GEOP Tarso: 9 UTs").
- O administrador continua vendo tudo e tem o filtro **GEOP** no topo das páginas. O GEOP não vê esse filtro, porque já vê só a carteira dele.

Resultado nos testes (competência 12/2026):

| GEOP | UTs | Coordenadores | Notificações de medida |
|---|---|---|---|
| Célio | 30 | Carlos, Hugo (3 UTs), Jackson, Luana | 57 |
| Tarso | 21 | Daniela, Hugo (9 UTs), Jaynne, Vitor | 64 |

### 3. Correção: usuários sem dados (urgente)
**A causa:**
- O banco checava a permissão de cada linha separadamente.
- Depois da importação do APDATA, as tabelas ficaram grandes, e a leitura de cada página passou a levar vários segundos.
- Com mais dados, a leitura estourava o limite de 8 segundos do Supabase. O banco cancelava a consulta e o site aparecia vazio.

**A correção:** a permissão agora é calculada **uma vez por consulta**. Nos testes:

| Leitura de uma página de dados | Tempo |
|---|---|
| Antes | cerca de 3,8 segundos |
| Depois | cerca de 0,02 segundo |

O teste usou 61 mil linhas de horas trabalhadas, com os perfis de administrador, GEOP e coordenador.

Se a leitura falhar por qualquer motivo, o site agora mostra a mensagem de erro e um botão **Tentar de novo**, em vez de uma tela vazia.

---

## PARTE A · Banco de dados (3 min) — URGENTE

1. Entre no **Supabase**, abra o projeto e vá em **SQL Editor** → **New query**.
2. Na pasta da atualização, abra `supabase`. Clique com o botão direito em **06_medidas_geop_desempenho.sql** → **Abrir com** → **Bloco de Notas**.
3. Aperte **Ctrl + A** e **Ctrl + C**. Cole no Supabase (**Ctrl + V**) e clique em **Run**.
4. Se aparecer o aviso "destructive operations", clique em **Run this query**. Ele aparece porque o arquivo troca regras de acesso; nenhum dado é apagado.

> ✅ **Deu certo se:**
> - aparecer **"Success"**;
> - no **Table Editor**, existirem as tabelas **medidas_notificacoes** e **medidas_biblioteca**;
> - no menu **Storage**, existir a pasta (bucket) **medidas**.
>
> Peça a um coordenador para entrar de novo no site: os dados devem aparecer.
>
> ⚠️ Rode antes o 05, se ainda não rodou. Pode rodar o 06 mais de uma vez sem problema.

## PARTE B · Site no GitHub (5 min)

1. Descompacte **atualizacao-6-medidas-disciplinares.zip**.
2. No GitHub, abra o repositório **gestao-ausencias** → **Add file** → **Upload files**.
3. Entre na pasta `atualizacao-6-medidas-disciplinares`, aperte **Ctrl + A** e **arraste tudo** para o GitHub.
4. Clique em **Commit changes**.
5. Aguarde de 2 a 5 minutos e abra o site com **Ctrl + F5**.

> O pacote **não contém** o `config.js`. Suas chaves continuam intactas.
>
> ✅ **Deu certo se** o site abrir na página **Medidas disciplinares**.

## PARTE C · Gerar as primeiras notificações (1 min)

1. Entre como administrador → **Medidas disciplinares** → **Gerar notificações**.
   - Isso cria as notificações das faltas que já estão no sistema.
   - Nas próximas importações, a geração é automática.
2. (Opcional) Em **Usuários e UTs** → **Atualizar relação de UTs**, envie a planilha "Relação UTs Gerencia CH e TL" mais recente. A Parte A já aplicou a versão enviada agora.

## PARTE D · E-mails: aviso, lembrete diário e relatório semanal (10 min)

Usa o mesmo serviço de e-mail (Resend) da Atualização 2. Se ele ainda não foi configurado, faça antes a **Parte C do guia da Atualização 2**.

**D.1 · Criar a função de e-mails**
1. No Supabase, vá em **Edge Functions** → **Deploy a new function** → **Via Editor**.
2. Apague o código de exemplo.
3. Na pasta da atualização, abra `supabase` → `functions` → `medidas-avisos` → **index.ts** com o Bloco de Notas.
4. Copie tudo e cole no editor.
5. No nome da função, digite exatamente: `medidas-avisos`
6. Clique em **Deploy function**.

**D.2 · Desligar a exigência de login nesta função**
1. Ainda em **Edge Functions**, clique em **medidas-avisos**.
2. Abra a aba de configurações (**Details**).
3. Desligue **"Enforce JWT verification"** (às vezes aparece como "Verify JWT") e salve.

O agendamento automático não faz login. A função confere sozinha uma senha interna, criada pela Parte A, ou se quem chamou é administrador.

**D.3 · Agendar os e-mails**
1. Abra **07_agendar_emails.sql** com o Bloco de Notas.
2. Troque `COLE_AQUI_O_PROJECT_URL` pelo endereço do projeto, o mesmo do `config.js` (exemplo: `https://abcdefgh.supabase.co`). Mantenha as aspas.
3. Copie tudo, cole no **SQL Editor** e clique em **Run**.

> Se aparecer erro sobre `pg_cron` ou `pg_net`:
> 1. Vá em **Database** → **Extensions**.
> 2. Ative **pg_cron** e **pg_net**.
> 3. Rode o 07 de novo.

Agenda criada:

| E-mail | Quando | Para quem |
|---|---|---|
| Lembrete diário | Dias úteis, às 8h | Coordenadores com notificações em aberto |
| Relatório semanal | Segundas-feiras, às 8h30 | GEOPs |
| Aviso de notificações novas | Logo após cada importação | Coordenadores (enviado pelo site) |

> ✅ **Para testar na hora:** no SQL Editor, rode `select public._disparar_avisos('diario');`. Os coordenadores com notificações em aberto recebem o e-mail em até 1 minuto.

## PARTE E · Leitura de fotos e digitalizações (opcional, 3 min)

PDFs gerados no computador e arquivos Word são lidos no próprio site, sem configurar nada. Para ler também **fotos** e **PDFs digitalizados (escaneados)**:

1. Crie a função **ler-documento**, do mesmo jeito do D.1, usando `supabase/functions/ler-documento/index.ts`.
2. Ela usa a chave **ANTHROPIC_API_KEY**, a mesma do assistente de dúvidas. Se o assistente já funciona, não precisa fazer mais nada.

Sem essa função, fotos e digitalizações ficam como **"Documento divergente"**, e um administrador usa **Conferir e confirmar**.

---

## Perguntas frequentes

**Um coordenador continua sem ver dados depois da Parte A. O que conferir?**
Em **Usuários e UTs**, veja se ele aparece com **0 ⚠** (sem UT) ou com "e-mail não confirmado". As duas situações foram explicadas na Atualização 5.

**O GEOP pode registrar a medida pelo coordenador?**
Não. O GEOP acompanha. Quem registra é o coordenador da UT ou um administrador.

**Por que uma notificação aparece "sem coordenador"?**
Nenhum coordenador está vinculado à UT do colaborador. Nos testes houve 1 caso: a UT CUMMINS - LIMP.PRED (70776002) aparece nos relatórios de ponto, mas não está na planilha de UTs. Vincule um coordenador em **Usuários e UTs** e clique em **Gerar notificações**: as notificações em aberto passam a ter o responsável.

**Faltas novas da mesma competência, importadas depois:**
- Se a notificação ainda está em aberto, as faltas novas entram nela.
- Se ela já foi concluída, o sistema cria uma **2ª notificação** só com as faltas novas.

**Dá para apagar uma notificação ou um registro da biblioteca?**
Não. Como todo o resto do sistema, tudo fica registrado com data e autor.
