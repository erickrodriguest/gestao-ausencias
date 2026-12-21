# Atualização 2 · Filtro por carteira + Plano de Ação

Este guia instala a atualização **sem apagar nada** do que já existe: usuários, senhas, relatórios importados e configurações continuam como estão.

**Tempo:** cerca de 15 minutos (sem contar a Parte C, que é opcional).
Faça as partes **na ordem**: primeiro o banco (Parte A), depois o site (Parte B).

---

## O que muda no sistema

### 1. Filtro "Carteira (usuário)"
- Aparece na barra de filtros (faixa preta no topo) **somente** para administradores, **Célio** e **Tarso**.
- Lista os 7 coordenadores (Jackson, Carlos, Hugo, Jaynne, Daniela, Luana e Vitor), com o número de UTs de cada um.
- Ao escolher um nome, o dashboard e as sugestões passam a mostrar **apenas as UTs daquela carteira**, para uma visão gerencial do coordenador.
- Os coordenadores não veem esse filtro, porque eles já enxergam só as próprias UTs.

### 2. Nova aba "Plano de Ação"

| Quem | O que pode fazer |
|------|------------------|
| **Célio e Tarso** (gestores) | Criar planos e designá-los a qualquer usuário que não seja administrador; definir **urgência** (Baixa, Média, Alta ou Crítica) e **prazo** de cada atividade; incluir, editar e cancelar atividades; validar a conclusão; reabrir ou cancelar planos; enviar lembretes por e-mail. |
| **Coordenadores** (Jackson, Carlos, Hugo, Jaynne, Daniela, Luana e Vitor) | Ver os planos designados a eles; atualizar cada atividade (Pendente → Em andamento → Concluída); comentar; avisar o gestor por e-mail. Para concluir uma atividade é **obrigatório** descrever o que foi feito. |
| **Administradores** (Camila e Erick) | Consultar todos os planos (somente leitura). |

**Casos sugeridos (apoio aos gestores):** na aba *Casos sugeridos por carteira*, o sistema analisa as UTs de cada coordenador e aponta situações que pedem um plano, por exemplo:

- indício de abandono de emprego
- UT acima da meta de absenteísmo
- reincidência de faltas injustificadas
- atestados recusados por CID
- atestados acima de 15 dias (INSS)
- atrasos recorrentes
- faltas às segundas e sextas

Ao clicar em **Criar plano**, o formulário já vem preenchido com o diagnóstico, os colaboradores envolvidos, a base legal e as atividades com urgência e prazo sugeridos. Tudo pode ser ajustado antes de salvar.

**Como o plano anda:**
1. O plano é criado como **Aberto**.
2. Quando o coordenador começa a atualizar as atividades, passa para **Em andamento**.
3. Quando todas as atividades estão concluídas, vai para **Aguardando validação**.
4. O gestor então **valida e conclui** o plano, ou **devolve** ao responsável.

Atividades vencidas aparecem em vermelho como **atrasadas**, e o menu mostra um contador de pendências. Tudo fica registrado no **histórico** do plano. Nada é apagado: planos e atividades só podem ser **cancelados**.

**Notificação por e-mail:** quando um plano é criado, o responsável é avisado no e-mail cadastrado.
- Com a **Parte C** configurada, o e-mail sai **automaticamente**.
- Sem a Parte C, o sistema abre o **e-mail já pronto no Outlook** de quem criou o plano. Basta conferir e clicar em **Enviar**.

---

## PARTE A · Atualizar o banco de dados (5 min)

1. Entre no **Supabase** (supabase.com) e abra o projeto **gestao-ausencias**.
2. No menu da esquerda, clique em **SQL Editor** e depois em **New query** (ou no **+**).
3. Na pasta da atualização que você descompactou, abra `supabase`. Clique com o **botão direito** em **03_plano_acao.sql** → **Abrir com** → **Bloco de Notas**.
4. Aperte **Ctrl + A** e depois **Ctrl + C**.
5. Volte ao Supabase, clique na área de texto e aperte **Ctrl + V**.
6. Clique em **Run**. Se aparecer um aviso sobre "destructive operations", clique em **Run this query**: o arquivo apenas recria regras de acesso, sem apagar dados.

> ✅ **Como saber que deu certo:**
> - Aparece **"Success. No rows returned"**.
> - Em **Table Editor** aparecem as tabelas novas **planos_acao**, **plano_atividades** e **plano_registros**.
> - Na tabela **usuarios** há uma coluna nova, **gestor_planos**, marcada como **TRUE** para Célio e Tarso.
>
> 💡 Rodar o arquivo duas vezes não causa problema.

---

## PARTE B · Atualizar o site no GitHub (5 min)

O pacote da atualização **não contém** o arquivo `config.js`. Assim, o endereço e a chave do Supabase que você já configurou **continuam intactos**.

1. Descompacte **atualizacao-2-plano-de-acao.zip** (botão direito → **Extrair Tudo…** → **Extrair**).
2. Abra a pasta **atualizacao-2-plano-de-acao**. Dentro dela estão `app.html`, `ATUALIZACAO-2.md`, `README.md` e as pastas `assets` e `supabase`.
3. No GitHub, abra o seu repositório **gestao-ausencias** (a página principal, com a lista de arquivos).
4. Clique em **Add file** → **Upload files**.
5. Na pasta do Windows, aperte **Ctrl + A** para selecionar **tudo o que está dentro** de `atualizacao-2-plano-de-acao` e **arraste** para a área do GitHub.
   > Arquivos com o mesmo nome são **substituídos** pela versão nova e os novos são acrescentados. Nada mais é apagado.
6. Espere a lista carregar e clique em **Commit changes**.
7. Aguarde de **2 a 5 minutos**, abra o site e aperte **Ctrl + F5** (recarrega sem usar a memória do navegador).

> ✅ **Como saber que deu certo:**
> - No menu da esquerda aparece **Plano de Ação**.
> - Ao entrar como **Célio** ou **Tarso**, aparece o filtro **Carteira (usuário)** na barra preta e o botão **+ Novo plano de ação** na aba Plano de Ação.
>
> ❌ Se a aba mostrar *"O Plano de Ação ainda não está ativo no banco de dados"*, a **Parte A** não foi feita ou deu erro. Refaça a Parte A.
> ❌ Se o site voltar a mostrar **"MODO DEMONSTRAÇÃO"**, o `config.js` foi substituído por engano. Corrija pelo lápis ✏️ do GitHub (veja "Como editar um arquivo depois" no README).

---

## PARTE C · (Opcional) E-mails automáticos

Sem esta parte, tudo funciona: o aviso é enviado pelo **Outlook** de quem criou o plano, com um clique.
Para que os e-mails saiam **sozinhos**, é preciso um serviço de envio. Usamos o **Resend** (resend.com), que tem plano gratuito.

> ⚠️ **Precisa da TI.** O Resend só envia para outras pessoas a partir de um **domínio verificado**: o domínio de testes do Resend só entrega e-mails para o próprio dono da conta. A verificação exige que a TI inclua alguns registros no DNS do domínio da Manserv (por exemplo, um subdomínio como `avisos.manserv.com.br`).

### C.1 · Criar a conta e verificar o domínio (com a TI)
1. Acesse **https://resend.com** e crie uma conta.
2. Vá em **Domains** → **Add Domain** e digite o domínio ou subdomínio combinado com a TI (ex.: `avisos.manserv.com.br`).
3. O Resend mostra alguns registros (TXT/MX). **Envie essa tela para a TI** incluir no DNS.
4. Quando a TI confirmar, clique em **Verify** e espere aparecer **Verified**.

### C.2 · Criar a chave do Resend
1. No Resend, vá em **API Keys** → **Create API Key**.
2. Dê o nome `gestao-ausencias`, escolha a permissão **Sending access** e clique em **Add**.
3. **Copie a chave** (começa com `re_`). Ela só aparece uma vez.

### C.3 · Guardar as configurações no Supabase
1. No Supabase, clique em **Edge Functions** (menu da esquerda) → **Secrets**.
2. Adicione **três** segredos (campo **Name** à esquerda, **Value** à direita) e clique em **Save**:

| Name | Value (exemplo) |
|------|-----------------|
| `RESEND_API_KEY` | a chave copiada no C.2 (`re_...`) |
| `EMAIL_REMETENTE` | `Gestão de Ausências <nao-responda@avisos.manserv.com.br>` (use o domínio verificado no C.1) |
| `SITE_URL` | o endereço do site, ex.: `https://seu-usuario.github.io/gestao-ausencias/` |

### C.4 · Criar a função que envia os e-mails
1. Em **Edge Functions**, clique em **Deploy a new function** → **Via Editor**.
2. Apague todo o código de exemplo que aparece no editor.
3. Na pasta da atualização, abra `supabase` → `functions` → `notificar`. Clique com o botão direito em **index.ts** → **Abrir com** → **Bloco de Notas**. Aperte **Ctrl + A** e **Ctrl + C**.
4. Cole no editor do Supabase (**Ctrl + V**).
5. No campo do nome da função (canto inferior), digite exatamente: `notificar`
6. Clique em **Deploy function** e aguarde a confirmação.

> ✅ **Como saber que deu certo:** entre como Célio ou Tarso e crie um plano de teste. Deve aparecer a mensagem **"E-mail enviado para…"** em vez da janela do Outlook. O responsável recebe um e-mail com as atividades, urgências, prazos e um botão para abrir o sistema.
> ❌ Se continuar abrindo o Outlook: confira o nome da função (`notificar`), os três segredos e se o domínio está **Verified** no Resend. Enquanto isso, o envio pelo Outlook continua funcionando.

---

## Perguntas frequentes

**Posso dar a outra pessoa o poder de criar planos?**
Sim. Um administrador entra em **Usuários e UTs → Editar** e marca **"Gestor de planos de ação"**.

**Um plano pode ser apagado?**
Não. Para manter o histórico, planos e atividades só podem ser **cancelados**, com motivo registrado.

**O coordenador pode mudar a urgência ou o prazo?**
Não. Apenas os gestores (Célio e Tarso). O coordenador atualiza a situação e comenta. Se precisar de mais prazo, ele pede pelo comentário, e o gestor altera e registra o motivo.

**O Célio pode designar um plano ao Tarso, e vice-versa?**
Sim. Os planos podem ser designados a qualquer usuário ativo que não seja administrador. O próprio criador não pode ser o responsável.
