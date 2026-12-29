# Atualização 15 — Decisão do coordenador e aviso em PDF (inclui a Atualização 14)

## Fluxo novo (advertências e suspensões)
1. **Coordenador** abre a notificação em **Registrar decisão**, escolhe **Aplicar a medida** ou **Não aplicar** e escreve a **justificativa da decisão** (mínimo 20 caracteres). A justificativa fica nos detalhes da medida e na biblioteca do colaborador.
2. **Advertência (verbal ou escrita):** ao salvar, o sistema gera o aviso no modelo **F-00429** já preenchido (nome, RE, UT, cargo, tipo, motivo, local e data) e baixa o PDF.
   **Suspensão (1 ou 3 dias):** a notificação fica **Aguardando emissão** até o Adm UT informar as datas.
3. O **Adm UT** da UT recebe um e-mail. Em **Emitir aviso**: na suspensão informa **início** e **retorno** (o sistema confere com os dias da medida) e gera o aviso no modelo **F-00428**; baixa o PDF, envia à **supervisão** e clica em **Confirmar envio à supervisão**.
4. Com o aviso assinado de volta, use **Anexar documento**: o sistema lê o PDF e conclui a notificação (o aviso gerado já tem nome, medida, dias e data no formato que a leitura confere).

- Só o coordenador (ou administrador) registra a decisão. O Adm UT emite e envia.
- Justa causa e telegramas de abandono seguem como antes (Jurídico / data e documento).
- **Medida por outro motivo** segue o mesmo fluxo: justificativa obrigatória e aviso em PDF.
- Novo status **Aguardando emissão** (filtro e lembretes diários incluídos).

## Atualização 14 (mesmo pacote)
- Relação de Colaboradores do Fluig carregada toda segunda (nomes completos, cargo, transferências).
- Quadro **Relação de Colaboradores (Fluig)** em Importar relatórios.

## Banco
Já aplicado no Supabase (migrações 22, 22b e 23). Nada a fazer.

## Site
Suba os arquivos deste pacote no GitHub (o config.js não vem no pacote; mantenha o seu). Inclui o arquivo novo `assets/vendor/jspdf.umd.min.js` (gerador de PDF).

## Comunicação
Ao entrar, cada usuário vê a tela **Novidades** com as duas atualizações. O e-mail de comunicado só é disparado com a sua autorização.
