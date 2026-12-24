# Atualização 9: Adm UT, usuários da planilha, primeira cobrança e tutorial

## O que já foi feito no Supabase (não precisa rodar nada)
Os arquivos `15_adm_ut_usuarios_cobranca.sql`, `16_convites_por_email.sql` e `17_geop_diniz_atestado_sem_medida.sql` já foram aplicados. Eles ficam na pasta `supabase` só como registro.

- **Novo perfil Adm UT.** Quem tem esse perfil vê apenas **Medidas disciplinares** e **Atestados**, com as mesmas regras do coordenador: registra a medida, informa o absenteísmo, anexa o documento e registra o chamado e o parecer do Jurídico. Também recebe os avisos, os lembretes e o alerta jurídico das suas UTs. Não tem acesso ao Plano de Ação, ao Dashboard nem a Sugestões.
- **UTs atualizadas** com a planilha "Relação UTs Gerencia CH e TL": são 68 UTs ao todo, incluindo 9 novas (Vale, GE Celma, Rios D'Or, Shoppings e Rio Design).
- **Coordenadores novos:** Wesley Silva, Daniel Victor e Elaine Barrozo.
- **Adm UT (coluna ADMINISTRATIVO):** Geovanna Oliveira, Mayara Fernandes, Patrick Azeredo, Lohanna Gomes, Gabriele Nunes, Maria Alvarenga, Guillermo Silva, Rayssa Lourenço, Katia Santos e Nathalia Lemos. Erick Rodrigues continua como administrador.
- **José Diniz (GEOP)** cadastrado, com as 9 UTs da carteira dele (Vale, GE Celma, Rios D'Or, Shoppings e Rio Design).
- **Falta com atestado não vira medida.** Se existe atestado no Manserv Med para o dia da falta injustificada (qualquer status do atestado), esse dia sai da notificação: o atestado apenas não foi ajustado no prazo. Se todos os dias tiverem atestado, a notificação é encerrada com a situação **Coberta por atestado**. Isso vale ao gerar notificações e também quando um atestado é importado depois. Na aplicação de hoje: 24 notificações encerradas (4 delas de 12/2026) e 13 com dias retirados. Só notificações ainda sem medida registrada são ajustadas.
- **Primeira cobrança por e-mail:** só as notificações da competência 12/2026 em diante. Na primeira cobrança, o prazo de 7 dias passa a contar da data do e-mail. Para mudar a competência, use **Medidas disciplinares → Cobrança por e-mail**.

## O que você precisa fazer
1. **Enviar ao GitHub** o conteúdo do pacote, como nas outras vezes. O `config.js` não vem no pacote, então o seu continua valendo.
2. **Enviar os convites:** abra **Usuários e UTs → Enviar convites por e-mail**, confira a lista e clique em **Enviar convites**. Cada pessoa recebe o endereço do sistema e um código de primeiro acesso.

## Pendências na planilha
- **Walter Souza** aparece como GEOP de 4 UTs administrativas, mas sem e-mail. Pela mesma razão, não foi cadastrado.
- **Cummins e Olcorp** têm notificações (5 da competência 11/2026 e 1 da 12/2026), mas não estão na planilha. Essas notificações estão sem responsável.
- **Thamiris Andrade** não aparece na planilha e continua sem UT.

## Tutorial
O tutorial abre sozinho no primeiro acesso de cada pessoa. Depois, fica disponível no menu **Ajuda → Tutorial do sistema**. Os passos mudam conforme o perfil.
