# Atualização 14 — Relação de Colaboradores automática

## O que muda
- **Importar relatórios** ganhou o quadro **Relação de Colaboradores (Fluig)**: mostra a última carga, quantos nomes foram completados e as transferências de UT recentes. Também aceita o envio manual do arquivo (o .xlsx da relação ou o .csv do sistema).
- Nomes cortados do ponto (30 letras) passam a aparecer completos em ausências, horas, notificações e biblioteca — inclusive nas próximas importações.
- Transferências de UT ficam registradas (de/para e data).
- Só RE, nome, UT, situação, admissão e demissão são gravados. CPF, salário, endereço e telefone nunca saem do seu computador.

## Banco
Já aplicado no Supabase (migrações 22 e 22b). Nada a fazer.

## Site
Suba os arquivos deste pacote no GitHub como nas atualizações anteriores (o config.js não vem no pacote; mantenha o seu).

## Automação semanal
Toda segunda às 9h uma tarefa agendada usa o Chrome do notebook DESKTOP-RLH3TC7:
1. Abre a Relação de Colaboradores no Fluig (precisa estar logado).
2. Consulta todas as UTs e baixa **"Relacao de Colaboradores AAAA-MM-DD.xlsx"** em Downloads.
3. Baixa o arquivo enxuto do sistema e envia em **Importar relatórios**.
Se o Fluig pedir login, a tarefa para e avisa.
