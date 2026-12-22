# Atualização 5 · Excluir usuários, perfil GEOP, várias UTs e planos pelos administradores

Esta atualização **não apaga relatórios, ocorrências, atestados nem planos de ação**. A única exclusão nova é a de **usuários**, feita por um administrador, e ela fica registrada.
**Tempo:** cerca de 10 minutos. Faça as partes **na ordem** (primeiro o banco, depois o site).

---

## O que há de novo

### 1. Administradores podem excluir usuários
Em **Usuários e UTs**, cada usuário tem agora o botão **Excluir**.
- Para confirmar, é preciso **digitar o e-mail** do usuário. O motivo é opcional.
- A pessoa **perde o acesso na hora**: sai da lista de autorizados, perde os vínculos com as UTs e a conta de login é removida.
- **Nada mais é apagado.** Os planos de ação, comentários e registros continuam guardados com o nome da pessoa.
- Cada exclusão fica gravada com data, motivo e quem excluiu (tabela `usuarios_excluidos` no Supabase).
- Proteções:
  - ninguém consegue excluir o próprio usuário;
  - o sistema não deixa excluir o último administrador ativo.
- Para suspender alguém só por um tempo, continue usando **Editar → desmarcar "Usuário ativo"**.

### 1.1 Correção: usuário novo ficava sem acesso
Ao incluir alguém que não estava na planilha de UTs, a pessoa ficava sem acesso. Encontramos três causas e corrigimos todas:

**a) O nome na planilha só valia depois de importar a relação de UTs de novo.**
Agora, ao clicar em **Salvar**, as UTs com esse nome na coluna GEOP ou COORDENADOR são vinculadas na hora. Enquanto você digita, o formulário mostra quantas UTs foram encontradas com o nome (ou avisa que nenhuma foi encontrada).

**b) Nada avisava quando o usuário ficava sem nenhuma UT.**
A pessoa entrava, mas não via dado nenhum. Agora:
- o formulário mostra um aviso vermelho antes de salvar;
- na lista de usuários, quem está sem UT aparece com **0 ⚠** e uma mensagem explicando o que fazer.

**c) A pessoa criava a senha, mas não confirmava o e-mail (ou o e-mail de confirmação não chegava).**
A lista de usuários agora mostra a situação de cada conta:
- **"sem primeiro acesso"**: a pessoa ainda não criou a senha;
- **"e-mail não confirmado"**: aparece com o botão **Liberar acesso**. Ao clicar, a pessoa já consegue entrar com a senha que criou.

> **Como incluir alguém que não está na planilha:** em **Usuários e UTs → + Novo usuário**, preencha e-mail e nome, deixe "Nomes na planilha" em branco e **marque as UTs** dessa pessoa na lista (use o campo "Filtrar UTs" para achar mais rápido). Depois peça para ela fazer o **Primeiro acesso**.

### 2. "Acesso geral" agora se chama **GEOP**, com um filtro próprio
- **Célio Neves** e **Tarso Lima** aparecem como **GEOP** no menu e na lista de usuários. Os demais usuários aparecem como **Coordenador**.
- No topo do Dashboard há um novo filtro, **GEOP**, visível para administradores e GEOPs. Ao escolher um GEOP:
  - os resultados mostram **somente as UTs dos coordenadores associados a ele**;
  - o filtro **Carteira** passa a listar apenas esses coordenadores.
- O mesmo filtro aparece na área **Atestados**. A aba **Casos sugeridos por carteira** do Plano de Ação também segue o GEOP escolhido no topo.
- **Como cada coordenador é associado ao GEOP:**
  - por padrão, pelo GEOP da maioria das UTs dele na planilha de UTs;
  - para mudar, use **Editar** no usuário → **GEOP responsável por este coordenador**.
  - A associação aparece na lista de usuários como, por exemplo, "GEOP: Tarso".
- Resultado no teste (competência 12/2026):

| Filtro GEOP | Coordenadores | UTs | Horas de ausência | Índice |
|---|---|---|---|---|
| Tarso Lima | Daniela, Hugo, Jaynne, Vitor | 24 | 2.967 h | 4,7% |
| Célio Neves | Carlos, Jackson, Luana | 26 | 1.066 h | 1,8% |

> **Observação:** o coordenador Hugo Martins tem 3 UTs cujo GEOP na planilha é "CELIO HOTZ". Como a maioria das UTs dele é do Tarso, ele e todas as suas UTs ficam com o Tarso. Se preferir outra divisão, altere em **Editar → GEOP responsável**.

### 2.2 Seleção de várias UTs
O filtro **UTs** (no Dashboard e em Atestados) agora permite marcar **uma, várias ou nenhuma** UT:
1. Clique no filtro.
2. Busque pelo nome.
3. Marque as caixas desejadas e clique em **Aplicar**.

Sem nenhuma UT marcada, o sistema mostra todas. Clicar em uma barra do gráfico "Horas de ausência por UT" continua filtrando aquela UT.

### 3. Administradores também criam planos de ação
- **Camila** e **Erick** passam a ter o botão **+ Novo plano de ação** e a aba **Casos sugeridos por carteira**.
- Também podem definir urgências e prazos, enviar lembretes e validar a conclusão, como os GEOPs.
- Os planos continuam sendo designados a usuários que **não** são administradores.
- O aviso por e-mail funciona para planos criados por administradores sem precisar publicar a função `notificar` de novo. A versão atualizada da função vai no pacote, caso você queira republicá-la.

---

## PARTE A · Atualizar o banco de dados (3 min)

1. Entre no **Supabase**, abra o projeto e vá em **SQL Editor** → **New query**.
2. Na pasta da atualização, abra `supabase`. Clique com o botão direito em **05_usuarios_geop.sql** → **Abrir com** → **Bloco de Notas**.
3. Aperte **Ctrl + A** e **Ctrl + C**. Cole no Supabase com **Ctrl + V** e clique em **Run**.
4. Se aparecer um aviso sobre "destructive operations", clique em **Run this query**.
   - O aviso aparece porque o arquivo troca a regra que bloqueia exclusões, para liberar **apenas** a exclusão de usuários pela função oficial.
   - Nenhum dado é apagado ao rodar o arquivo.

> ✅ **Deu certo se:**
> - aparecer **"Success. No rows returned"**;
> - em **Table Editor**, existir a tabela nova **usuarios_excluidos**;
> - a tabela **usuarios** tiver a coluna nova **geop_email**.
>
> ⚠️ Faça a Parte A **antes** da Parte B. Sem ela, salvar um usuário dá erro, porque falta a coluna `geop_email`.
>
> Pode rodar o arquivo mais de uma vez sem problema.

## PARTE B · Atualizar o site no GitHub (5 min)

1. Descompacte **atualizacao-5-usuarios-geop.zip**.
2. No GitHub, abra o repositório **gestao-ausencias** → **Add file** → **Upload files**.
3. Entre na pasta `atualizacao-5-usuarios-geop`, aperte **Ctrl + A** e **arraste tudo** para o GitHub.
4. Clique em **Commit changes**.
5. Aguarde de 2 a 5 minutos e abra o site com **Ctrl + F5**.

> O pacote **não contém** o `config.js`, então suas chaves do Supabase continuam intactas.
>
> ✅ **Deu certo se:**
> - ao entrar como administrador, o topo do Dashboard mostrar o filtro **GEOP**;
> - o filtro **UTs** abrir uma lista com caixas de marcar;
> - em **Usuários e UTs** aparecer o botão **Excluir**.

## PARTE C · Conferir os usuários (2 min)

1. Entre como administrador → **Usuários e UTs**.
2. Veja se algum usuário aparece com **0 ⚠** na coluna UTs. Se aparecer, clique em **Editar** e marque as UTs dele.
3. Veja se algum aparece com **"e-mail não confirmado"**. Se for alguém que reclamou de não conseguir entrar, clique em **Liberar acesso**.
4. Confira a etiqueta **GEOP: …** de cada coordenador e ajuste em **Editar**, se necessário.

---

## Perguntas frequentes

**Excluí um usuário por engano. Dá para desfazer?**
Inclua a pessoa de novo em **+ Novo usuário** e peça que ela faça o **Primeiro acesso**. As UTs que ela tinha estão registradas na tabela `usuarios_excluidos`, no Supabase (**Table Editor**, coluna `dados`).

**Excluir um usuário apaga os planos de ação dele?**
Não. Os planos, atividades e comentários continuam no sistema, com o nome da pessoa. Se ela era responsável por planos ativos, um administrador ou GEOP pode criar novos planos para o substituto.

**O GEOP pode excluir usuários?**
Não. Só administradores excluem usuários. O GEOP usa os filtros GEOP e Carteira e cria planos de ação.

**Posso ter um terceiro GEOP?**
Sim:
1. Em **Usuários e UTs → + Novo usuário**, marque **GEOP**.
2. Em "Nomes na planilha", informe o nome dele como aparece na coluna GEOP da planilha de UTs.
3. Ele passa a aparecer no filtro.
