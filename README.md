# Gestão de Ausências · Manserv

> 🆕 **Atualizações:** se o site já está publicado, siga os guias **[ATUALIZACAO-2.md](ATUALIZACAO-2.md)** (Plano de Ação), **[ATUALIZACAO-3.md](ATUALIZACAO-3.md)** (correção do índice), **[ATUALIZACAO-4.md](ATUALIZACAO-4.md)** (Atestados Manserv Med, APDATA x SIG e novo visual), **[ATUALIZACAO-5.md](ATUALIZACAO-5.md)** (excluir usuários, perfil GEOP, várias UTs e planos pelos administradores), **[ATUALIZACAO-6.md](ATUALIZACAO-6.md)** (medidas disciplinares, GEOP por carteira e correção de usuários sem dados) e **[ATUALIZACAO-7.md](ATUALIZACAO-7.md)** (código de acesso para usuários novos).
> Em uma **instalação nova**, faça este guia e, na Parte 2, rode também `supabase/03_plano_acao.sql`, `supabase/04_atestados.sql`, `supabase/05_usuarios_geop.sql`, `supabase/06_medidas_geop_desempenho.sql`, `supabase/08_acesso_por_codigo.sql` e `supabase/07_agendar_emails.sql` (este último depois de configurar os e-mails), nessa ordem, depois do `02_seed.sql`.

## Guia de instalação passo a passo (para quem nunca fez isso)

Este guia mostra **cada clique** para colocar o sistema no ar. Você **não precisa saber programar**.
Reserve cerca de **1 hora** e faça as partes **na ordem**. Ao fim de cada parte há um quadro **"✅ Como saber que deu certo"**: só avance quando ele estiver confirmado.

---

## Antes de começar: entenda as duas peças

O sistema usa dois serviços gratuitos, que funcionam juntos:

| Serviço | Para que serve | Comparação |
|---------|----------------|------------|
| **Supabase** (supabase.com) | Guarda os dados, controla o login e envia os e-mails de senha | É o **cofre** |
| **GitHub** (github.com) | Guarda os arquivos do site e o deixa disponível na internet | É a **vitrine** |

O site (vitrine) precisa saber o endereço do banco (cofre). É isso que você vai informar na **Parte 4**, colando dois códigos em um arquivo chamado `config.js`.

**Você vai precisar de:**
- Um computador com Windows e acesso à internet
- Um e-mail para criar as contas (pode ser o corporativo)
- O arquivo **gestao-ausencias-manserv.zip** que você recebeu
- O **Bloco de Notas** do Windows (já vem instalado)

---

## PARTE 1 · Descompactar o arquivo ZIP (2 min)

1. Encontre o arquivo **gestao-ausencias-manserv.zip** (normalmente na pasta **Downloads**).
2. Clique nele com o **botão direito** do mouse e escolha **Extrair Tudo…**.
3. Clique em **Extrair**.
4. Vai abrir uma pasta. Dentro dela há outra pasta chamada **gestao-ausencias**. Abra-a.

> ✅ **Como saber que deu certo:** dentro de `gestao-ausencias` você vê os arquivos `index.html`, `app.html`, `README.md` e as pastas `assets` e `supabase`.
>
> 💡 Deixe essa pasta aberta. Você vai voltar nela várias vezes.

---

## PARTE 2 · Criar o banco de dados no Supabase (15 min)

### 2.1 Criar a conta
1. Acesse **https://supabase.com** e clique em **Start your project** (ou **Sign up**).
2. Crie a conta com seu e-mail (ou clique em **Continue with GitHub**, se já tiver conta no GitHub).
3. Confirme o e-mail, se for pedido.

### 2.2 Criar o projeto
1. Já logado, clique em **New project**.
2. Se for pedido, escolha a **Organization** (organização) que aparece ou crie uma com o nome *Manserv*.
3. Preencha:
   - **Project name:** `gestao-ausencias`
   - **Database Password:** clique em **Generate a password** e **anote essa senha em local seguro** (você quase não vai usá-la, mas não a perca).
   - **Region:** escolha **South America (São Paulo)**.
4. Clique em **Create new project**.
5. Aguarde de 1 a 2 minutos enquanto o projeto é criado.

### 2.3 Criar as tabelas (rodar o primeiro arquivo)
1. No menu da **esquerda**, clique em **SQL Editor** (ícone parecido com `>_`).
2. Se aparecer uma tela de boas-vindas ou de modelos, clique em **New query** (ou no **+**).
3. Volte à pasta do Windows e abra `gestao-ausencias` → `supabase`.
4. Clique com o **botão direito** em **01_schema.sql** → **Abrir com** → **Bloco de Notas**.
   *(Se "Bloco de Notas" não aparecer na lista, clique em "Escolher outro aplicativo" e procure por ele.)*
5. No Bloco de Notas, aperte **Ctrl + A** (seleciona tudo) e depois **Ctrl + C** (copia).
6. Volte ao Supabase, clique dentro da área grande de texto e aperte **Ctrl + V** (cola).
7. Clique no botão verde **Run** (canto inferior direito), ou aperte **Ctrl + Enter**.
8. Se aparecer um aviso sobre "destructive operations" ou "operações potencialmente destrutivas", clique em **Run this query**. É esperado, porque o arquivo cria regras de segurança.

> ✅ **Como saber que deu certo:** embaixo aparece **"Success. No rows returned"** (sucesso).
> ❌ Se aparecer um erro em vermelho, confira se copiou o arquivo **inteiro** (Ctrl + A antes do Ctrl + C) e rode de novo. Rodar duas vezes não causa problema.

### 2.4 Cadastrar os usuários e as UTs (rodar o segundo arquivo)
1. No SQL Editor, clique em **New query** (ou no **+**) para abrir uma aba limpa.
2. Repita o procedimento com o arquivo **02_seed.sql**: abrir com o Bloco de Notas → Ctrl + A → Ctrl + C → colar no Supabase → **Run**.

> ✅ **Como saber que deu certo:** no menu da esquerda, clique em **Table Editor** e depois na tabela **usuarios**. Devem aparecer **11 pessoas** (Camila, Erick, Célio, Tarso, Jackson, Carlos, Hugo, Jaynne, Daniela, Luana e Vitor). Na tabela **uts** devem aparecer **53 linhas**.

### 2.5 Ajustar o login por e-mail
1. No menu da esquerda, clique em **Authentication** (ícone de pessoas).
2. Procure a seção **Sign In / Providers** (em algumas versões aparece como **Providers** ou **Configuration → Sign In / Up**).
3. Confira se estas três opções estão **ligadas** (botão verde):
   - **Email** (provedor de e-mail)
   - **Confirm email** (exige confirmação do e-mail)
   - **Allow new users to sign up** (permitir cadastro). *Fica tranquilo: o banco só aceita os 11 e-mails autorizados. Qualquer outro é recusado.*
4. Se mudou algo, clique em **Save**.

> ⏸️ A configuração de endereços (Site URL) fica para a **Parte 7**, porque você ainda não tem o endereço do site.

---

## PARTE 3 · Copiar os dois códigos do Supabase (5 min)

Você vai copiar **dois códigos**: o **endereço** do banco e a **chave pública**.
Antes, abra o **Bloco de Notas** vazio (menu Iniciar → digite *Bloco de Notas*) para colar os dois códigos temporariamente.

### 3.1 Copiar o endereço (Project URL)
1. No Supabase, clique no botão **Connect** (no topo da página do projeto).
   *Alternativa: ⚙️ **Project Settings** (engrenagem no canto inferior esquerdo) → **Data API** (ou **API**).*
2. Procure o campo **Project URL** (ou **URL**). Ele se parece com isto:
   ```
   https://abcdefghijklmnop.supabase.co
   ```
3. Clique no ícone de **copiar** ao lado (dois quadradinhos sobrepostos), ou selecione o texto e aperte **Ctrl + C**.
4. Cole no Bloco de Notas temporário (**Ctrl + V**) e escreva `ENDEREÇO` ao lado, para não confundir.

### 3.2 Copiar a chave pública (Publishable key)
1. Vá em ⚙️ **Project Settings** → **API Keys**.
2. Procure a seção **Publishable key** (chave publicável). Ela começa com **`sb_publishable_`**, por exemplo:
   ```
   sb_publishable_8xK2mPq7RtVwYz3AbCdEf_1234abcd
   ```
   *Se você vir o botão **Create new API keys**, clique nele: isso cria a chave publicável.*
3. Clique no ícone de **copiar** ao lado dela.
4. Cole no Bloco de Notas temporário e escreva `CHAVE` ao lado.

> ⚠️ **ATENÇÃO, MUITO IMPORTANTE:** copie **somente** a **Publishable key** (`sb_publishable_...`).
> **NUNCA** copie a **Secret key** (`sb_secret_...`) nem a **service_role**. Elas dão acesso total ao banco e não podem ir para o site.
>
> *Projetos mais antigos podem mostrar a chave **anon public** (um código longo que começa com `eyJ`). Ela também funciona, mas prefira a publishable.*

> ✅ **Como saber que deu certo:** no Bloco de Notas temporário há dois textos: um começando com `https://` e terminando em `.supabase.co`, e outro começando com `sb_publishable_`.

---

## PARTE 4 · Colar os códigos no arquivo `config.js` (5 min)

É aqui que o site fica sabendo onde está o banco de dados.

### 4.1 Abrir o arquivo
1. Na pasta do Windows, entre em `gestao-ausencias` → `assets` → `js`.
2. Clique com o **botão direito** em **config.js** → **Abrir com** → **Bloco de Notas**.
   > ⚠️ **Não dê dois cliques** no arquivo: o Windows pode tentar "executá-lo" em vez de abrir para edição. Use sempre o botão direito → Abrir com → Bloco de Notas.

### 4.2 Encontrar as duas linhas
Logo depois dos comentários do início, você verá estas duas linhas:

```js
  ENDERECO_SUPABASE: 'COLE_AQUI_O_PROJECT_URL',            // <<< 1) Project URL
  CHAVE_PUBLICA_SUPABASE: 'COLE_AQUI_A_PUBLISHABLE_KEY',   // <<< 2) Publishable key
```

### 4.3 Substituir o endereço
1. Na **primeira linha**, dê **dois cliques** em cima da palavra `COLE_AQUI_O_PROJECT_URL`: ela fica selecionada (azul).
2. Confira se **só essa palavra** ficou azul, **sem as aspas** `'`.
3. Cole o endereço copiado na Parte 3.1 (**Ctrl + V**).

### 4.4 Substituir a chave
1. Na **segunda linha**, dê **dois cliques** em `COLE_AQUI_A_PUBLISHABLE_KEY`.
2. Cole a chave copiada na Parte 3.2 (**Ctrl + V**).

### 4.5 Conferir com o exemplo
Deve ficar **exatamente neste formato** (com os seus códigos, claro):

```js
  ENDERECO_SUPABASE: 'https://abcdefghijklmnop.supabase.co',            // <<< 1) Project URL
  CHAVE_PUBLICA_SUPABASE: 'sb_publishable_8xK2mPq7RtVwYz3AbCdEf_1234abcd',   // <<< 2) Publishable key
```

Confira item por item:
- [ ] Há uma **aspa simples `'`** antes e depois de cada código
- [ ] **Não sobrou** o texto `COLE_AQUI` em nenhuma das linhas
- [ ] Cada linha termina com **vírgula `,`** (depois da aspa)
- [ ] Não há **espaços** dentro das aspas, nem antes nem depois do código
- [ ] Você **não apagou** nenhuma outra linha

### 4.6 Salvar
1. Aperte **Ctrl + S**.
2. Feche o Bloco de Notas.

> ⚠️ Se o Bloco de Notas abrir uma janela "Salvar como", confira se o nome continua **config.js** e se em **Tipo** está **Todos os arquivos (\*.\*)**, e não "Documentos de texto (\*.txt)". Caso contrário, o Windows cria um `config.js.txt` e o site não lê o arquivo.

> ✅ **Como saber que deu certo:** abra o `config.js` de novo (botão direito → Abrir com → Bloco de Notas) e confira se seus códigos estão lá.
>
> 💡 *Esqueceu algo ou errou?* Sem problema. Dá para corrigir depois, direto no GitHub (veja **"Como editar um arquivo depois"** no fim deste guia).

---

## PARTE 5 · Colocar os arquivos no GitHub (15 min)

### 5.1 Criar a conta
1. Acesse **https://github.com** e clique em **Sign up**.
2. Siga as etapas (e-mail, senha, nome de usuário). **Anote o seu nome de usuário**, porque ele fará parte do endereço do site.
   *Exemplo: se o usuário for `manserv-ausencias`, o site ficará em `https://manserv-ausencias.github.io/...`*

### 5.2 Criar o repositório (a "pasta" do site no GitHub)
1. Já logado, clique no **+** no canto superior direito → **New repository**.
2. Preencha:
   - **Repository name:** `gestao-ausencias`
   - **Public** ou **Private**:
     - Na **conta gratuita**, escolha **Public**: o GitHub Free só publica sites de repositórios públicos.
     - Se a empresa tiver **GitHub Pro, Team ou Enterprise**, prefira **Private**.
     - *Os dados dos funcionários **não** ficam no GitHub, e sim no Supabase, protegidos por senha. No GitHub ficam apenas o código, os e-mails autorizados e os nomes das UTs.*
   - **Não marque** "Add a README file" nem outras opções.
3. Clique em **Create repository**.

### 5.3 Enviar os arquivos
1. Na página que abriu, clique no link **uploading an existing file** (na frase "…or **uploading an existing file**").
2. Volte à pasta `gestao-ausencias` no Windows e:
   - aperte **Ctrl + A** para selecionar **tudo o que está dentro** da pasta (arquivos e subpastas);
   - **arraste** a seleção para a área do GitHub que diz "Drag files here…".
   > ⚠️ Arraste o **conteúdo** da pasta, e não a pasta `gestao-ausencias` em si. O arquivo `index.html` precisa ficar na "raiz" (no primeiro nível).
3. Espere a lista de arquivos carregar (podem ser uns 50 arquivos).
4. Desça a página e clique no botão verde **Commit changes**.

### 5.4 Conferir se os arquivos ficaram no lugar certo
Esta conferência é a causa nº 1 de o site não funcionar na Parte 6.

Na página principal do repositório (clique no nome **gestao-ausencias** no topo para voltar a ela), a lista deve começar **direto** com estes itens:

```
📁 assets
📁 supabase
📄 404.html
📄 README.md
📄 app.html
📄 esqueci-senha.html
📄 index.html
📄 primeiro-acesso.html
📄 redefinir-senha.html
```

- ✅ **Se a lista é parecida com essa:** tudo certo, siga para a Parte 6.
- ❌ **Se aparece só uma pasta chamada `gestao-ausencias`** (e os arquivos estão dentro dela): o envio foi feito com a pasta em vez do conteúdo. A forma mais fácil de corrigir é **apagar o repositório e criar de novo**:
  1. **Settings** → role até o fim da página → **Delete this repository** → siga as confirmações.
  2. Refaça as Partes 5.2 e 5.3. Na 5.3, **entre** na pasta `gestao-ausencias` do Windows antes de apertar Ctrl + A.

---

## PARTE 6 · Ligar a publicação do site (5 min)

1. No repositório, clique na aba **Settings** (⚙️, no topo, à direita de "Insights").
   *Se não vir "Settings", clique nos três pontinhos **…** do menu de abas e escolha Settings.*
2. No menu da **esquerda**, procure o grupo **Code, planning, and automation** e clique em **Pages**.
   > 💡 **Atalho (se não encontrar no menu):** digite direto na barra de endereços do navegador, trocando `SEU-USUARIO` pelo seu nome de usuário do GitHub:
   > ```
   > https://github.com/SEU-USUARIO/gestao-ausencias/settings/pages
   > ```
   > ⚠️ Confira se você está nas configurações **do repositório**, e não nas da sua **conta**. O endereço precisa ter `/gestao-ausencias/settings`. Se aparecer só `github.com/settings/...`, você abriu as configurações da conta (pela foto do perfil). Volte ao repositório e use a aba **Settings** dele.
3. Na seção **Build and deployment**, em **Source**, deixe selecionado **Deploy from a branch**.
4. Logo abaixo, em **Branch**, há dois botões:
   - no primeiro (que mostra **None**), escolha **main**;
   - no segundo, deixe **/ (root)**.
5. Clique em **Save**.
6. Aguarde de **2 a 5 minutos** e **recarregue a página** (tecla **F5**).
7. No topo da página **Pages** vai aparecer uma faixa com **"Your site is live at"** e o endereço do site, por exemplo:
   ```
   https://seu-usuario.github.io/gestao-ausencias/
   ```
   *Se a faixa ainda não apareceu, espere mais 2 minutos e aperte F5 de novo.*
8. Clique em **Visit site** (ou abra o endereço). **Copie esse endereço**: você vai usá-lo na Parte 7.

> ✅ **Como saber que deu certo:** ao abrir o endereço, aparece a tela de login com o logo da Manserv.
> ⚠️ Se aparecer a etiqueta **"MODO DEMONSTRAÇÃO"** no login, o `config.js` não foi preenchido corretamente. Corrija direto no GitHub, como explicado em **"Como editar um arquivo depois"** no fim do guia.
> ❌ Se a etiqueta **não** aparece mas o login dá erro de conexão, confira se o endereço e a chave foram colados sem espaços.

#### Travou na Parte 6? Veja o que aparece na sua tela

| O que você vê | O que fazer |
|---------------|-------------|
| Em **Pages** aparece *"Upgrade or make this repository public to enable Pages"* | O repositório está **privado** numa conta gratuita. Vá em **Settings → General**, role até o fim (**Danger Zone**) → **Change repository visibility** → **Make public**. Depois volte à Parte 6. |
| No botão **Branch** não existe a opção **main** (só **None**) | Os arquivos não foram enviados. Refaça a Parte 5.3. |
| Em **Source** está **GitHub Actions** | Troque para **Deploy from a branch** e siga o passo 4. |
| Na aba **Actions** aparece um **X vermelho** em "Publicar no GitHub Pages" | É de um arquivo da versão anterior deste guia e pode ser ignorado. Se quiser removê-lo: abra a pasta `.github` → `workflows` → `pages.yml` → clique nos **…** (canto direito) → **Delete file** → **Commit changes**. |
| O endereço abre a página **"404 – There isn't a GitHub Pages site here"** | Espere 5 minutos e recarregue. Se continuar, confira a Parte 5.4 (os arquivos precisam estar no primeiro nível). |
| A aba **Settings** não aparece de jeito nenhum | Você não é o dono do repositório. Entre com a conta que o criou. |

---

## PARTE 7 · Informar o endereço do site ao Supabase (5 min)

Isso garante que os links dos e-mails ("confirme seu e-mail" e "crie uma nova senha") levem para o seu site.

1. No Supabase, clique em **Authentication** → **URL Configuration**.
2. Em **Site URL**, apague o que estiver lá e cole o endereço do site (da Parte 6), **com a barra `/` no final**:
   ```
   https://seu-usuario.github.io/gestao-ausencias/
   ```
3. Clique em **Save**.
4. Em **Redirect URLs**, clique em **Add URL**, cole o **mesmo endereço** e acrescente `**` no final:
   ```
   https://seu-usuario.github.io/gestao-ausencias/**
   ```
5. Clique em **Save URLs**.

> ✅ **Como saber que deu certo:** os dois endereços aparecem salvos na tela.

### 7.1 (Recomendado) E-mails pelo servidor da empresa
O servidor de e-mail do Supabase serve para testes: ele **envia poucos e-mails por hora**. Para uso no dia a dia, peça à **TI** que configure o SMTP corporativo (ex.: Office 365) em:
**Authentication → Emails → SMTP Settings**. A TI saberá preencher host, porta, usuário e senha.

Em **Authentication → Emails → Templates** você pode traduzir os textos dos e-mails para o português.

---

## PARTE 8 · Primeiro uso e teste (10 min)

### 8.1 Primeiro acesso de um administrador
1. Abra o endereço do site.
2. Clique em **Primeiro acesso**.
3. Digite o e-mail (ex.: `camila.mendes@manserv.com.br`) e crie uma senha com **pelo menos 8 caracteres, letras e números**.
4. Clique em **Cadastrar senha**.
5. Abra a caixa de entrada (e o **spam**) e clique no link de confirmação.
6. Volte ao site e entre com e-mail e senha.

> ✅ **Como saber que deu certo:** aparece o painel. No menu da esquerda há a seção **ADMINISTRAÇÃO**, com "Importar relatórios".

### 8.2 Importar os relatórios
1. Clique em **Importar relatórios**.
2. Arraste os arquivos Excel (ex.: *Resumo Ocorrências*, *Falta e Débito BH* e o *Excel 2* com as horas trabalhadas).
3. Confira o resumo que aparece e clique em **Confirmar importação**.
4. Clique em **Dashboard**: os gráficos já aparecem.

### 8.3 Avisar os demais usuários
Envie o endereço do site para Célio, Tarso, Jackson, Carlos, Hugo, Jaynne, Daniela, Luana, Vitor e Erick, com a orientação:
*"Clique em **Primeiro acesso**, cadastre sua senha e confirme pelo e-mail."*
Cada um verá apenas as UTs sob sua responsabilidade.

---

## PARTE 9 · (Opcional) Ativar o assistente com IA

**Pode pular esta parte.** Sem ela, o chat de dúvidas continua funcionando com a base de conhecimento trabalhista já incluída no sistema e com as respostas sobre os dados do painel.

A IA dá respostas mais completas, mas exige uma **chave paga da Anthropic** (cobrada por uso) e alguns comandos técnicos. **Recomendamos pedir à TI.** Instruções para a TI:

```bash
# 1. Criar a chave em https://console.anthropic.com  (API Keys)
# 2. Instalar a Supabase CLI: https://supabase.com/docs/guides/cli
supabase login
supabase link --project-ref SEU_PROJECT_REF          # código do projeto (aparece no endereço do Supabase)
supabase secrets set ANTHROPIC_API_KEY=sk-ant-...
supabase functions deploy assistente                 # roda dentro da pasta gestao-ausencias
```

A IA recebe **apenas números agregados** do painel (sem nomes nem matrículas) e a pergunta digitada.

---

## Como editar um arquivo depois (direto no GitHub)

Use isto para corrigir o `config.js` ou mudar a meta de absenteísmo, sem precisar enviar tudo de novo.

1. Abra o repositório no GitHub.
2. Clique em `assets` → `js` → `config.js`.
3. Clique no ícone de **lápis ✏️** ("Edit this file"), no canto direito acima do texto.
4. Faça a alteração, seguindo as mesmas regras da Parte 4.5.
5. Clique em **Commit changes…** → **Commit changes**.
6. Aguarde de 2 a 5 minutos e recarregue o site com **Ctrl + F5**.

---

## Problemas comuns

| O que acontece | O que fazer |
|----------------|-------------|
| Aparece **"MODO DEMONSTRAÇÃO"** no login do site publicado | O `config.js` ainda tem `COLE_AQUI` ou um dos campos ficou vazio. Corrija como em "Como editar um arquivo depois". |
| "Este e-mail não está autorizado" | O e-mail não está na lista. Confira a digitação ou peça a um administrador para incluí-lo em **Usuários e UTs**. |
| O e-mail de confirmação não chega | Olhe o **spam**. Se várias pessoas se cadastraram ao mesmo tempo, o servidor de testes do Supabase pode ter atingido o limite: espere 1 hora ou configure o SMTP (Parte 7.1). |
| O link do e-mail abre uma página de erro ou "localhost" | A Parte 7 não foi feita, ou o endereço foi colado sem a `/` no final. |
| "E-mail ou senha inválidos" logo após o cadastro | Falta clicar no link de confirmação do e-mail. |
| O site mostra "404" no GitHub | Os arquivos ficaram dentro de uma pasta `gestao-ausencias` no GitHub. Veja a Parte 5.4. |
| Não consigo ligar o Pages | Veja a tabela **"Travou na Parte 6?"**, logo após a Parte 6. |
| Alterei um arquivo e o site não mudou | Espere de 2 a 5 minutos e recarregue com **Ctrl + F5**. |
| Erro em vermelho no SQL Editor | Rode o `01_schema.sql` de novo (copiando o arquivo inteiro) e depois o `02_seed.sql`. Repetir não causa problema. |

---

---
---

# Referência técnica

*Esta parte é para consulta. Não é necessária para a instalação.*

## O que o sistema faz (requisitos atendidos)

| # | Requisito | Como foi implementado |
|---|-----------|----------------------|
| 1 | Perfis usuário e administrador | Tabela `usuarios` (campo `perfil`). O menu e as permissões do banco mudam conforme o perfil. |
| 1.1 | Célio e Tarso com acesso geral (perfil GEOP) | `acesso_geral = true`. |
| 2 | Login, primeiro acesso e esqueci a senha | Páginas `index.html`, `primeiro-acesso.html`, `esqueci-senha.html` e `redefinir-senha.html`. |
| 2 | Somente os e-mails autorizados | Um gatilho no banco bloqueia o cadastro de e-mails que não estejam na lista. |
| 3 | Administradores | Camila Mendes e Erick Rodrigues. |
| 4 | Importação e análise de relatórios | Leitura do Excel e classificação automática (falta injustificada, falta compensada em BH, atestado, atraso, saída antecipada e outras). |
| 5 | Acesso por UT | Vínculos criados a partir da planilha "Relação UTs Gerencia CH e TL" (GEOP e COORDENADOR), com a regra aplicada no próprio banco. |
| 6 | Dashboard | Horas por UT e por colaborador, por tipo e por motivo, maiores ofensores, evolução por competência, **índice de absenteísmo × meta** e **mapa por dia da semana**. |
| 7 | Filtro superior | Competência, UT, Colaborador e Tipo. |
| 8 | Sugestões e dúvidas | Regras com a base legal citada e um chat de dúvidas. |
| 9 | Nunca excluir | Reimportar atualiza o registro e guarda a versão anterior. A exclusão é bloqueada no banco. |
| 10 | Só administradores alteram | Regras de escrita exigem o perfil de administrador. |
| 11 | GitHub | Publicação pelo GitHub Pages (Deploy from a branch). |
| 12 | Admin com acesso geral | Sim. |
| 13 | Guia de estilos | Cores, fontes e componentes do guia Manserv. |
| 14 | Planilha "Excel 2" | As horas trabalhadas servem de base para o índice de absenteísmo. |
| A2.1 | Filtro por usuário (carteira) | Filtro "Carteira (usuário)" visível só para administradores, Célio e Tarso. Mostra as UTs de cada coordenador. |
| A2.2 | Plano de Ação | Aba nova: Célio e Tarso criam planos com urgência e prazo por atividade; os coordenadores acompanham e atualizam; aviso por e-mail. |

## Regras de cálculo
- **Competência:** do dia 16 ao dia 15. Ex.: 16/11 a 15/12/2026 = 12/2026.
- **Índice de absenteísmo:** horas de ausência ÷ (horas trabalhadas + horas de ausência). Meta padrão: 3%.
- **Mesmo colaborador + mesma data + mesmo tipo** = mesmo registro. Reimportar atualiza o registro em vez de duplicar.
- **UTs que aparecem nos relatórios mas não na planilha de UTs** entram como "NÃO MAPEADA". Elas ficam visíveis só para quem tem acesso geral até um administrador vinculá-las.

## Correspondência e-mail × nome na planilha de UTs

| E-mail | Nome na planilha |
|--------|------------------|
| celio.neves@ | CELIO HOTZ (acesso geral) |
| tarso.lima@ | TARSO LIMA (acesso geral) |
| jackson.barros@ | JACKSON BARROS |
| carlos.reis@ | CARLOS REIS |
| hugo.martins@ | HUGO MARTINS |
| jaynne.coquito@ | JAYNE SOARES / JAYNNE COQUITO |
| daniela.nunes@ | DANIELA NUNES |
| luana.carmo@ | LUANA SOUZA |
| vitor.p.ferreira@ | VITOR PAULA |

Para ajustar: **Usuários e UTs → Editar**.

## Segurança e LGPD
- As justificativas podem conter dados de saúde (dado sensível, LGPD art. 11). O acesso é limitado por UT no próprio banco.
- As planilhas são lidas no navegador do administrador. Os arquivos não são enviados a nenhum servidor, apenas os registros extraídos.
- O `.gitignore` impede o envio de planilhas ao GitHub por engano.

## Estrutura dos arquivos
```
index.html, primeiro-acesso.html, esqueci-senha.html, redefinir-senha.html   Telas de acesso
app.html                     Sistema (dashboard, sugestões, administração)
assets/js/config.js          ⚙️ Configuração (único arquivo a editar)
assets/js/*.js               Funcionamento do sistema
assets/css/style.css         Visual (Guia de Estilos Manserv)
supabase/01_schema.sql       Estrutura do banco e regras de segurança
supabase/02_seed.sql         Usuários autorizados e UTs
supabase/03_plano_acao.sql   Atualização 2: carteiras e Plano de Ação
supabase/04_atestados.sql    Atualização 4: atestados (Manserv Med) e APDATA x SIG
supabase/05_usuarios_geop.sql  Atualização 5: exclusão de usuários, GEOP, planos pelos administradores
supabase/06_medidas_geop_desempenho.sql  Atualização 6: medidas disciplinares, GEOP por carteira, desempenho
supabase/07_agendar_emails.sql  Atualização 6: lembrete diário e relatório semanal por e-mail
supabase/08_acesso_por_codigo.sql  Atualização 7: código de acesso (primeiro acesso sem e-mail)
supabase/functions/medidas-avisos  e-mails das medidas disciplinares
supabase/functions/ler-documento   leitura de fotos/digitalizações por IA (opcional)
supabase/functions/notificar E-mails automáticos do Plano de Ação (opcional)
supabase/functions/assistente  Assistente com IA (opcional)
```

## Modo demonstração (teste local)
Com os campos do `config.js` sem preencher, o site funciona **sem o Supabase**: os dados ficam no navegador e nenhum e-mail é enviado. Serve apenas para testes.

> As sugestões e respostas do sistema são apoio à gestão e **não substituem a análise do RH e do Jurídico**. Confira sempre a Convenção Coletiva da categoria.
