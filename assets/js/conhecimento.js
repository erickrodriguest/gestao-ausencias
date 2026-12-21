// =====================================================================
// Base de conhecimento trabalhista (respostas do assistente local)
// Revisada em dez/2026. Sempre confira a Convenção Coletiva (CCT) da
// categoria: ela pode ampliar prazos e regras.
// =====================================================================
window.CONHECIMENTO = [
  {
    t: 'Falta injustificada: desconto e DSR',
    k: ['falta injustificada', 'desconto', 'dsr', 'descanso semanal', 'repouso', 'desconta', 'perde o dsr'],
    r: 'A falta sem justificativa legal permite descontar o dia não trabalhado. Além disso, quem não cumpre integralmente a jornada da semana perde a remuneração do descanso semanal remunerado (DSR) daquela semana (Lei 605/1949, art. 6º). As ausências legais do art. 473 da CLT e as justificadas por atestado médico não geram esses descontos.',
    b: 'Lei 605/1949, art. 6º; CLT, art. 473'
  },
  {
    t: 'Faltas e férias',
    k: ['ferias', 'periodo aquisitivo', 'reduz ferias', 'perde ferias', 'art 130'],
    r: 'As faltas injustificadas no período aquisitivo reduzem os dias de férias (CLT, art. 130): até 5 faltas = 30 dias; de 6 a 14 = 24 dias; de 15 a 23 = 18 dias; de 24 a 32 = 12 dias; acima de 32 faltas o empregado perde o direito às férias daquele período. Faltas justificadas (art. 473, atestados aceitos etc.) não contam (art. 131).',
    b: 'CLT, arts. 130 e 131'
  },
  {
    t: 'Abandono de emprego',
    k: ['abandono', 'abandonou', 'nao voltou', 'sumiu', '30 dias', 'justa causa abandono', 'telegrama', 'convocacao'],
    r: 'O abandono de emprego é motivo de justa causa (CLT, art. 482, "i"). A jurisprudência usa como referência 30 dias de ausência injustificada (por analogia à Súmula 32 do TST) e exige a intenção de não retornar. Passo a passo recomendado: (1) confirmar que não há atestado, afastamento pelo INSS ou outra justificativa; (2) enviar convocação formal para retorno com prazo (telegrama ou carta com AR, e-mail com confirmação) e guardar os comprovantes; (3) repetir a convocação se não houver resposta; (4) após o prazo, formalizar a rescisão com o RH e o Jurídico. Evite publicar convocações em jornal com o nome do empregado, o que pode gerar dano moral.',
    b: 'CLT, art. 482, "i"; Súmula 32 do TST (analogia)'
  },
  {
    t: 'Medidas disciplinares (advertência e suspensão)',
    k: ['advertencia', 'suspensao', 'medida disciplinar', 'punir', 'punicao', 'reincidencia', 'reincidente', 'desidia'],
    r: 'Para faltas e atrasos recorrentes, aplique medidas graduais e próximas do fato (imediatidade): orientação verbal registrada → advertência escrita → suspensão (máximo de 30 dias consecutivos, sob pena de rescisão indireta; CLT, art. 474). A repetição de faltas, mesmo após punições, pode caracterizar desídia (CLT, art. 482, "e"). Não aplique duas punições pelo mesmo fato e mantenha os registros assinados.',
    b: 'CLT, arts. 474 e 482, "e"'
  },
  {
    t: 'Atestado médico e CID',
    k: ['atestado', 'cid', 'recusar atestado', 'atestado sem cid', 'aceitar atestado', 'atestado falso', 'medico'],
    r: 'O atestado médico justifica a falta e não permite desconto (Lei 605/1949, art. 6º, §1º, "f"). O CID só pode constar no atestado com autorização do paciente (Resoluções CFM 1.658/2002 e 2.381/2024). O TST já anulou cláusula coletiva que exigia o CID para abonar faltas, então recusar atestado apenas por falta de CID é arriscado (verifique o que diz a sua CCT). Se houver suspeita de fraude, confirme a autenticidade com o emissor ou o CRM e encaminhe o empregado ao médico do trabalho, sem recusar o documento automaticamente.',
    b: 'Lei 605/1949, art. 6º; Res. CFM 1.658/2002 e 2.381/2024; jurisprudência do TST'
  },
  {
    t: 'Afastamento por mais de 15 dias (INSS)',
    k: ['15 dias', 'inss', 'afastamento', 'auxilio doenca', 'beneficio', 'pericia', 'atestados seguidos', '60 dias'],
    r: 'A empresa paga os primeiros 15 dias de afastamento por doença; a partir do 16º dia o empregado deve ser encaminhado ao INSS (Lei 8.213/1991, art. 60). Atestados pela mesma doença dentro de 60 dias são somados: se a soma passar de 15 dias, o encaminhamento ao INSS é obrigatório (Decreto 3.048/1999, art. 75). Acompanhe colaboradores com atestados frequentes junto à medicina do trabalho (PCMSO, NR-7).',
    b: 'Lei 8.213/1991, art. 60; Decreto 3.048/1999, art. 75'
  },
  {
    t: 'Atrasos e tolerância',
    k: ['atraso', 'atrasos', 'tolerancia', '10 minutos', '5 minutos', 'saida antecipada', 'saiu mais cedo', 'chegou atrasado'],
    r: 'Variações de até 5 minutos por marcação, limitadas a 10 minutos por dia, não são descontadas nem contadas como hora extra (CLT, art. 58, §1º). Acima disso, todo o período pode ser descontado e, se a jornada da semana não for cumprida, pode haver reflexo no DSR. Atrasos e saídas antecipadas frequentes justificam orientação e medidas disciplinares graduais.',
    b: 'CLT, art. 58, §1º; Lei 605/1949, art. 6º'
  },
  {
    t: 'Faltas legais (art. 473 da CLT)',
    k: ['473', 'falta justificada', 'faltas legais', 'casamento', 'gala', 'doacao de sangue', 'alistamento', 'vestibular', 'juizo', 'testemunha', 'exames preventivos', 'cancer', 'hpv', 'consulta gravida', 'filho consulta'],
    r: 'O empregado pode faltar sem desconto, entre outros casos: I – até 2 dias consecutivos por falecimento de cônjuge, ascendente, descendente, irmão ou dependente; II – até 3 dias consecutivos por casamento; III – licença-paternidade (5 dias até 31/12/2026; 10 dias a partir de 01/01/2027, Lei 15.371/2026); IV – 1 dia a cada 12 meses para doação de sangue; V – até 2 dias para alistamento eleitoral; VII – dias de vestibular; VIII – quando precisar comparecer a juízo; X – acompanhar a esposa ou companheira em consultas e exames durante a gravidez; XI – 1 dia por ano para acompanhar filho de até 6 anos em consulta médica; XII – até 3 dias a cada 12 meses para exames preventivos de câncer. Desde a Lei 15.377/2026, o empregador deve informar os empregados sobre o direito do inciso XII (art. 473, §3º). A CCT pode ampliar esses prazos.',
    b: 'CLT, art. 473; Leis 15.371/2026 e 15.377/2026'
  },
  {
    t: 'Falecimento de familiar',
    k: ['falecimento', 'obito', 'luto', 'morte', 'nojo'],
    r: 'Pela CLT (art. 473, I), o empregado tem até 2 dias consecutivos sem desconto em caso de falecimento de cônjuge, ascendente (pais, avós), descendente (filhos, netos), irmão ou pessoa que viva sob sua dependência econômica declarada na CTPS. Muitas convenções coletivas ampliam o prazo ou o rol de parentes: confira a CCT. Peça a certidão de óbito. Um registro de "falecimento sem abono" deve ser revisado se o parente se enquadrar nessas hipóteses.',
    b: 'CLT, art. 473, I'
  },
  {
    t: 'Licença-paternidade',
    k: ['paternidade', 'nascimento', 'pai', 'licenca pai', 'salario paternidade'],
    r: 'Até 31/12/2026 a licença-paternidade é de 5 dias. A Lei 15.371/2026 amplia a licença de forma gradual: 10 dias a partir de 01/01/2027, 15 dias em 2028 e 20 dias em 2029, e cria o salário-paternidade pago pela Previdência. Empresas do Programa Empresa Cidadã podem somar 15 dias adicionais. A lei também prevê estabilidade para o pai.',
    b: 'Lei 15.371/2026; CLT, art. 473'
  },
  {
    t: 'Banco de horas e compensação',
    k: ['banco de horas', 'compensar', 'compensacao', 'debito bh', 'bh', 'necessidade pessoal', 'banco', 'cnh', 'faculdade'],
    r: 'Ausências por necessidade pessoal (banco, CNH, faculdade etc.) não estão no art. 473 e podem ser descontadas, mas a empresa pode combinar a compensação pelo banco de horas: por acordo individual escrito, a compensação deve ocorrer em até 6 meses (CLT, art. 59, §5º); por acordo ou convenção coletiva, em até 1 ano (art. 59, §2º). Combinar antes reduz faltas injustificadas e melhora o clima.',
    b: 'CLT, art. 59, §§ 2º e 5º'
  },
  {
    t: 'Problema de saúde sem atestado',
    k: ['saude sem atestado', 'sem atestado', 'passou mal', 'doente', 'mal estar'],
    r: 'Sem atestado, a falta por problema de saúde é tratada como injustificada (com desconto do dia e do DSR). Oriente o colaborador sobre a ordem de validade dos atestados (médico da empresa ou por ela designado, SUS/INSS, convênio; Lei 605/1949, art. 6º, §2º) e, se houver recorrência, encaminhe-o ao médico do trabalho. Avalie se a CCT prevê declaração de comparecimento ou abono parcial.',
    b: 'Lei 605/1949, art. 6º, §2º'
  },
  {
    t: 'Índice de absenteísmo',
    k: ['indice', 'absenteismo', 'taxa', 'percentual', 'como calcula', 'meta'],
    r: 'Nesta plataforma o índice é calculado como: horas de ausência ÷ (horas trabalhadas + horas de ausência) × 100, considerando apenas as UTs e competências com horas trabalhadas importadas. A meta padrão é 3% e pode ser ajustada em config.js (META_ABSENTEISMO).',
    b: 'Metodologia interna'
  },
  {
    t: 'Competência',
    k: ['competencia', 'periodo', 'dia 16', 'fechamento'],
    r: 'A competência segue o período de ponto do dia 16 ao dia 15. Exemplo: as ocorrências de 16/11/2026 a 15/12/2026 pertencem à competência 12/2026.',
    b: 'Metodologia interna'
  }
];
