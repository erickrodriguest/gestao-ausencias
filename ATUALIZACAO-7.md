# Atualização 7 · Acesso garantido para usuários novos (código de acesso)

Esta atualização **não apaga nenhum dado**.

**Tempo:** cerca de 5 minutos.

> Ainda não instalou a **Atualização 6**? Faça a **Parte A** dela antes. Ela roda o `06_medidas_geop_desempenho.sql` e corrige os usuários sem dados. Não precisa enviar o pacote da Atualização 6 ao GitHub: este pacote já traz todos os arquivos do site atualizados.

---

## Por que o usuário novo não conseguia entrar

O primeiro acesso dependia do **e-mail de confirmação do Supabase**. Esse e-mail muitas vezes não chega, por três motivos:
- o servidor de e-mail padrão do Supabase tem limite de poucos envios por hora;
- ele pode só entregar para e-mails da equipe do projeto;
- ou o e-mail cai no spam.

Sem confirmar, a pessoa cria a senha mas não consegue entrar.

## O que muda

### 1. Código de acesso (não depende de e-mail)
1. O administrador clica em **Código de acesso** na lista de usuários.
   - Ao cadastrar um usuário novo, o código aparece sozinho.
2. O sistema mostra um código, por exemplo `K7PM-2XQA`, e uma mensagem pronta. O botão **Copiar mensagem** copia o texto para enviar pelo Teams, WhatsApp ou e-mail.
3. A pessoa abre **Primeiro acesso**, informa:
   - o e-mail;
   - o código;
   - a senha que quer usar.
4. A conta é criada **já confirmada**, e a pessoa entra na hora.

Regras do código:
- **Vale 7 dias e uma única vez.** Gerar outro código cancela o anterior.
- **É bloqueado após 5 tentativas erradas.**
- **Serve também para quem esqueceu a senha:** gere um código novo e a pessoa cria outra senha em Primeiro acesso.
- **Funciona para quem ficou travado:** se a pessoa já tentou se cadastrar e não confirmou o e-mail, o código confirma a conta e troca a senha.

Na lista de usuários, a coluna **Situação** mostra:
- **"sem primeiro acesso"**: a pessoa ainda não criou a senha;
- **"código enviado · vale até dd/mm"**: o código foi gerado e ainda não foi usado.

O caminho antigo, sem código, continua funcionando para quem recebe o e-mail de confirmação. Se o envio falhar, a tela agora orienta a pedir um código.

### 2. Novos usuários cadastrados

| E-mail | Perfil | UTs |
|---|---|---|
| thamiris.andrade@manserv.com.br | Coordenador | **Nenhuma.** Ela não aparece na planilha de UTs. Marque as UTs em **Usuários e UTs → Editar**. |
| rayssa.lourenco@manserv.com.br | Coordenador | 3 UTs em que aparece na coluna ADMINISTRATIVO da planilha: Bondinho P. Açúcar (2) e Multiplan Park Jacarepaguá |

> ⚠️ Como estão vinculadas a UTs, as duas passam a receber as **notificações de medida disciplinar** dessas UTs e o **lembrete diário**, junto com o coordenador. Se não for o caso, ajuste em **Usuários e UTs → Editar**.

---

## PARTE A · Banco de dados (2 min)

1. No **Supabase**, abra **SQL Editor** → **New query**.
2. Abra `supabase/08_acesso_por_codigo.sql` com o Bloco de Notas, copie tudo, cole no editor e clique em **Run**.

> ✅ **Deu certo se** aparecer **"Success"** e, no **Table Editor**, a tabela **usuarios** tiver a Thamiris e a Rayssa.

## PARTE B · Site no GitHub (3 min)

1. Descompacte **atualizacao-7-acesso-por-codigo.zip**.
2. No GitHub, abra **gestao-ausencias** → **Add file** → **Upload files**.
3. Arraste todo o conteúdo da pasta e clique em **Commit changes**.
4. Aguarde de 2 a 5 minutos e abra o site com **Ctrl + F5**.

O pacote não contém o `config.js`.

## PARTE C · Liberar quem está travado (1 min por pessoa)

1. Em **Usuários e UTs**, clique em **Código de acesso** no usuário novo (e na Thamiris e na Rayssa).
2. Clique em **Copiar mensagem** e envie para a pessoa.
3. Peça que ela abra **Primeiro acesso**, informe o e-mail, o código e crie a senha.

---

## Plano B (se a tela mostrar "Não foi possível criar a conta agora")

O código cria a conta direto no banco do Supabase. Se o seu projeto bloquear essa operação, crie a conta pelo painel:

1. No Supabase, vá em **Authentication** → **Users** → **Add user** → **Create new user**.
2. Informe o e-mail da pessoa e uma senha provisória.
3. Marque **Auto Confirm User** e clique em **Create user**.
4. Passe a senha provisória para a pessoa.
5. Depois, gere um **código de acesso** para ela. Com o código, ela troca a senha provisória em Primeiro acesso.

## Perguntas frequentes

**Ainda preciso configurar o e-mail do Supabase?**
Não para o acesso. Os e-mails de medidas disciplinares e de planos de ação usam o Resend (Atualizações 2 e 6), que é outro serviço.

**Alguém pode criar conta sem ser autorizado?**
Não. O código só funciona para e-mails cadastrados e ativos em **Usuários e UTs**. Ninguém consegue ler os códigos pelo site: só o administrador vê o código, na hora em que gera.
