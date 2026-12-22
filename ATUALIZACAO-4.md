# Atualização 4 · Atestados (Manserv Med), relatório APDATA x SIG e novo visual

Esta atualização **não apaga nada**: usuários, senhas, relatórios importados, planos de ação e configurações continuam como estão.
**Tempo:** cerca de 10 minutos. Faça as partes **na ordem**.

---

## O que há de novo

### 1. Dashboard com horas de atestado e horas injustificadas
O relatório **"Absenteísmo APDATA x SIG"** passa a ser aceito na tela **Importar relatórios**. Ele traz, por colaborador e por dia:
- **horas médicas** → entram como **Atestado médico**;
- **horas injustificadas** parciais → entram como **Atraso** (atrasos e saídas antecipadas);
- **horas injustificadas** de dia inteiro → entram como **Falta injustificada**, mas só nos dias que ainda não têm registro (não duplicam as faltas que vieram dos outros relatórios);
- **horas previstas** → completam a base do índice de absenteísmo nos dias que ainda não têm horas trabalhadas.

No teste com o arquivo enviado (16/11 a 15/12), o dashboard passou a mostrar **4.565 h de atestado médico** (511 registros) e **1.253 h injustificadas de atrasos e saídas** (1.308 registros).

### 2. Nova área "Atestados" (para todos os usuários)
Cada usuário vê somente os atestados das UTs sob sua responsabilidade. Administradores, Célio e Tarso veem todas e podem filtrar por carteira. A área usa o relatório **"Manserv Med"** e tem três abas:

**a) Abonados e prazo de 48h**
- Lista os **atestados abonados**, um por consulta (os reenvios do mesmo atestado são agrupados).
- **Notificação para abrir chamado:** o sistema analisa cada atestado com status **"Atestado enviado além das 48h"** (o "tempo de envio expirado") e avisa quando:
  - foi enviado **em até 48h** da consulta → *Abrir chamado*;
  - a **data da consulta é inconsistente** (ex.: ano de 2016 ou 2024 para um envio de 2026), o que indica erro de leitura do documento → *Verificar*;
  - passaram mais de 48h corridas, mas **até 2 dias úteis** por causa de fim de semana ou feriado → *Verificar* (confirme se a regra conta dias úteis).
- Botões **Registrar chamado** (guarda o número do chamado e encerra a notificação) e **Copiar dados** (texto pronto para colar no chamado).
- Se outro envio da mesma consulta já foi abonado, o caso é considerado resolvido.

**b) Monitoramento de CID e frequência**
Pontos de atenção por colaborador, com a base legal:
- **Afastamento acima de 15 dias** em um único atestado → encaminhar ao INSS a partir do 16º dia (Lei 8.213/1991, art. 60).
- **Soma acima de 15 dias pela mesma doença (mesmo grupo de CID) em 60 dias** → encaminhar ao INSS (Decreto 3.048/1999, art. 75, §§ 4º e 5º).
- **Próximo do limite** (10 a 15 dias pela mesma doença em 60 dias).
- **Recorrência** do mesmo CID e **frequência elevada** (3 ou mais atestados em 30 dias).
- **CID do grupo F** (saúde mental), com referência à NR-1 (riscos psicossociais).
- **Muitos reenvios** do mesmo atestado.

Os casos que exigem encaminhamento aparecem em destaque, no aviso vermelho do topo e no contador do menu. Botões: **Registrar encaminhamento ao INSS**, **Registrar acompanhamento** e **Notificar por e-mail**. O e-mail abre no Outlook já endereçado ao coordenador da UT e, por sigilo médico, **não inclui o CID**.

**c) Recusados**
Atestados recusados por motivos **diferentes** de "tempo de envio expirado", agrupados por motivo (não abonado, cancelado pelo administrativo, imagem cortada, sem data, sem assinatura...) e com a orientação para cada um. O sistema separa os **pendentes** dos **já resolvidos por reenvio**. Botão **Registrar tratativa**.

> Por proteção de dados, o CPF aparece mascarado (***.123.456-**). O CID é dado de saúde (LGPD, art. 11): use-o apenas para a gestão da saúde ocupacional.

### 3. Nova tela de login
- Visual com a identidade Manserv.
- Ícones nos campos e botão para **mostrar ou ocultar a senha**.
- Aviso de **Caps Lock** ligado.
- **Checklist da senha** em tempo real no primeiro acesso.
- O domínio **@manserv.com.br** é completado automaticamente.
- Funciona bem também no celular.

### 4. Interface interna renovada
- **Menu** com destaque da página atual, contadores de pendências e avatar do usuário.
- **Filtros fixos** no topo ao rolar a página.
- **Cartões e tabelas** mais legíveis: indicadores com faixa de destaque, linhas alternadas e realce ao passar o mouse.
- **Animações** suaves.
- **Celular:** menu horizontal.

Nenhuma funcionalidade foi removida.

---

## PARTE A · Atualizar o banco de dados (3 min)

1. Entre no **Supabase**, abra o projeto e vá em **SQL Editor** → **New query**.
2. Na pasta da atualização, abra `supabase`. Clique com o botão direito em **04_atestados.sql** → **Abrir com** → **Bloco de Notas**.
3. Aperte **Ctrl + A** e **Ctrl + C**. Cole no Supabase com **Ctrl + V** e clique em **Run**. Se aparecer um aviso sobre "destructive operations", clique em **Run this query**.

> ✅ Deu certo se aparecer **"Success. No rows returned"** e, em **Table Editor**, as tabelas novas **atestados_med** e **atestado_tratativas**.
> ⚠️ Este arquivo depende da Atualização 2. Se aparecer um erro falando de `_nome` ou `eh_gestor_planos`, rode antes o **03_plano_acao.sql** (também incluído no pacote) e depois o 04 de novo.

## PARTE B · Atualizar o site no GitHub (5 min)

1. Descompacte **atualizacao-4-atestados-e-visual.zip**.
2. No GitHub, abra o repositório **gestao-ausencias** → **Add file** → **Upload files**.
3. Entre na pasta `atualizacao-4-atestados-e-visual`, aperte **Ctrl + A** e **arraste tudo** para o GitHub.
4. Clique em **Commit changes**. Aguarde de 2 a 5 minutos e abra o site com **Ctrl + F5**.

> O pacote **não contém** o `config.js`, então suas chaves do Supabase continuam intactas.
> ✅ Deu certo se o login aparecer com o novo visual e, ao entrar, existir o item **Atestados** no menu.

## PARTE C · Importar os relatórios novos (2 min)

1. Entre como administrador → **Importar relatórios**.
2. Arraste o **Absenteismo APDATA x SIG** e o **Manserv med**. O sistema reconhece os dois formatos sozinho e mostra um resumo antes de gravar.
3. Clique em **Confirmar importação**.

Para atualizar depois, é só importar as versões novas desses relatórios. Os atestados que mudaram de status (por exemplo, de "Em processamento" para "Atestado abonado") são **atualizados**, sem duplicar, e a versão anterior fica guardada.

---

## Perguntas frequentes

**Por que nenhum atestado aparece como "Abrir chamado" e só como "Verificar"?**
No arquivo de teste, nenhum dos 12 atestados "além das 48h" foi enviado dentro de 48h corridas da data da consulta. Os 6 casos sinalizados são de data de consulta inconsistente (erro de leitura) ou de prazo cumprido em dias úteis. Todos merecem revisão no Manserv Med.

**Como o sistema sabe que é "a mesma doença"?**
Pelo grupo do CID (as três primeiras posições, ex.: M54). É a forma usual de aplicar o art. 75 do Decreto 3.048/1999. A decisão final sobre o encaminhamento é da medicina do trabalho.

**O coordenador pode registrar chamados e encaminhamentos?**
Sim, nas UTs sob sua responsabilidade. Tudo fica registrado com nome e data, e nada pode ser apagado.
