# Atualização 3 · Correção do índice de absenteísmo

Esta atualização **não mexe no banco de dados**: não é preciso rodar nenhum SQL. Basta substituir os arquivos do site, e nada é apagado.

## O que foi corrigido

1. **Leitura das horas trabalhadas (erro do sistema).** As horas são lidas do banco em blocos de 1.000 linhas. Sem uma ordem fixa, o banco podia devolver linhas repetidas e pular outras entre um bloco e o seguinte. Isso começa a acontecer quando há **duas ou mais competências** importadas e distorcia o índice. Agora a leitura usa uma ordem fixa: em teste com duas competências, as 1.550 linhas chegaram completas, contra 1.194 antes (356 repetidas e 356 perdidas).
2. **Aviso quando falta a base do índice.** O índice é calculado como horas de ausência ÷ (horas trabalhadas + horas de ausência). Se uma competência tem as **ausências** importadas, mas **não as horas trabalhadas** (eventos "Horas Trabalhadas", como no "Resumo Ocorrências… Excel 2"), ela fica fora do cálculo. Antes, isso acontecia sem nenhum aviso, e o índice parecia não atualizar. Agora:
   - o dashboard mostra uma faixa laranja dizendo qual competência está sem horas trabalhadas;
   - o cartão do índice informa "sem 11/2026", por exemplo;
   - a tela **Importar relatórios** mostra a tabela **Situação das competências** (ausências ✓/✗, horas trabalhadas ✓/✗ e índice) e avisa quando um arquivo não traz horas trabalhadas.
3. **Importação mais tolerante.** Planilhas com nomes de coluna levemente diferentes (por exemplo, "Evento de Ponto.1" depois de salvar em outro programa) agora são reconhecidas. Se faltar alguma coluna, a mensagem diz exatamente qual.

## Como instalar (5 min)

1. Descompacte **atualizacao-3-correcao-indice.zip**.
2. No GitHub, abra o repositório **gestao-ausencias** → **Add file** → **Upload files**.
3. Entre na pasta `atualizacao-3-correcao-indice`, aperte **Ctrl + A** e arraste tudo para o GitHub.
4. Clique em **Commit changes**. Aguarde de 2 a 5 minutos e abra o site com **Ctrl + F5**.

> O pacote **não contém** o `config.js`, então suas chaves do Supabase continuam intactas.
> Ele inclui também os arquivos da Atualização 2 (Plano de Ação). Se você ainda não rodou o `03_plano_acao.sql` no Supabase, faça isso também (veja ATUALIZACAO-2.md).

## Depois de instalar: conferir a competência 11

1. Entre como administrador e abra **Importar relatórios**.
2. Na tabela **Situação das competências**, veja a linha **11/2026**:
   - **"✓ Completa"**: o índice já está correto (o erro de leitura foi corrigido).
   - **"Falta o relatório de horas trabalhadas"**: importe o relatório do período de **16/10 a 15/11** que traz os eventos **"Horas Trabalhadas"**. O índice é recalculado na hora.
