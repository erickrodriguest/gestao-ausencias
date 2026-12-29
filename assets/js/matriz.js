// =====================================================================
// Matriz de Consequências Manserv · D-00348-0175.151 · Vs 04
// Transcrita das páginas enviadas pela gestão. Cada conduta traz a
// progressão de medidas da 1ª à 6ª ocorrência (A a E).
// A = advertência verbal · B = advertência escrita · C = suspensão de 1 dia
// D = suspensão de 3 dias · E = justa causa / demissão (aprovação do Jurídico)
// Faltas injustificadas e abandono de emprego seguem o fluxo próprio das
// notificações de ausência e por isso não aparecem em "outros motivos".
// =====================================================================
window.MATRIZ_CONSEQ = (function () {
  const MEDIDA = { A: 'Advertência verbal', B: 'Advertência escrita', C: 'Suspensão de 1 dia', D: 'Suspensão de 3 dias', E: 'Justa causa' };
  const p = (s) => s.split(' '); // "A B B C D E" -> ['A','B','B','C','D','E']
  const GRUPOS = [
    { base: 'Art. 482 da CLT', fund: 'Desídia', itens: [
      ['Falta de interesse no desempenho das funções / conduta negligente', p('A B B C D E')],
      ['Atrasos injustificados', p('A B B C D E')],
      ['Ausência de marcação de ponto', p('A B B C D E')],
      ['Abandono de posto de trabalho e/ou saída antecipada sem prévia autorização', p('A B B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Mau procedimento', itens: [
      ['Prática de agiotagem nas dependências da empresa', p('E')],
      ['Flagrante de uso de substância entorpecente (com registro de B.O.)', p('E')],
      ['Conduta intencional e inadequada para com os colegas de trabalho e/ou patrimônio da empresa', p('C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Ato de indisciplina', itens: [
      ['Descumprimento de ordens gerais, regulamento interno, políticas gerais, sem comprovado dano ou prejuízo ao empregador, a outros colaboradores e a terceiros', p('B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Ato de insubordinação', itens: [
      ['Descumprimento de ordens do superior', p('B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Embriaguez habitual ou em serviço', obs: 'A embriaguez ou dependência química pode ser considerada doença grave. Para caracterizar a punição, faça consulta com o médico do trabalho/SESMT (SSMA) para diagnóstico.', itens: [
      ['Proveniente de álcool ou drogas, não caracterizada por doença', p('E')]] },
    { base: 'Art. 482 da CLT', fund: 'Negociação habitual', itens: [
      ['Comercialização de produtos ou serviços na empresa, sem autorização do empregador e de forma habitual', p('B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Ato de improbidade', itens: [
      ['Flagrante de furto, devidamente registrado com B.O.', p('E')],
      ['Atos de desonestidade, falsificação de documentos, entrega de atestado médico falso, alteração de resultados financeiros etc.', p('E')]] },
    { base: 'Art. 482 da CLT', fund: 'Violação de segredo da empresa', itens: [
      ['Divulgação de informações, normas, valores, procedimentos, marcas etc., sem o consentimento da empresa', p('E')]] },
    { base: 'Art. 482 da CLT', fund: 'Jogos de azar', itens: [
      ['Prática de jogos de azar nas dependências da empresa de forma habitual', p('A B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Incontinência de conduta', itens: [
      ['Assédio sexual', p('E')],
      ['Acesso a sites e conteúdos pornográficos na empresa', p('E')],
      ['Proferir palavras de baixo calão no trato com os colegas de trabalho de forma habitual', p('A B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Ato lesivo à honra e boa fama', itens: [
      ['Proferir ações que lesem a honra ou boa fama do empregador', p('A B C D E')]] },
    { base: 'Art. 482 da CLT', fund: 'Condenação criminal', itens: [
      ['Condenação de crime transitada em julgado, se não houver a suspensão da execução da pena', p('E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Desvio de comportamento', itens: [
      ['Ausência de aprovação de acordo com o MDA', p('A B C D E')],
      ['Assédio moral ou agressão verbal', p('B C D E')],
      ['Assédio sexual', p('E')],
      ['Descumprimento de normas e políticas internas da Manserv', p('B C D E')],
      ['Favorecimento', p('B C D E')],
      ['Destruição ou danos ao patrimônio da empresa', p('D E')],
      ['Utilização indevida de bens ou recursos da empresa', p('B C D E')],
      ['Represálias ou retaliações', p('B C D E')],
      ['Discriminação', p('E')],
      ['Agressão física', p('E')],
      ['Comportamento / conduta não ética', p('B C D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Conflito de interesses', itens: [
      ['Relacionamento íntimo ou familiares dentro da empresa com subordinação direta', p('E')],
      ['Vantagem financeira para si ou para melhorar de forma tendenciosa o resultado da performance pessoal ou da equipe', p('E')],
      ['Concorrer com as atividades da empresa ou ter participação em empresas concorrentes', p('E')],
      ['Atuar ao mesmo tempo como funcionário e fornecedor de serviços da Manserv (participação societária, inclusive de familiares até 3º grau)', p('C D E')],
      ['Colocar interesses pessoais à frente dos interesses do negócio, influenciando decisões comerciais', p('E')],
      ['Receber presentes, refeições, brindes, entretenimento ou viagens para facilitar negociações com fornecedores ou clientes', p('E')],
      ['Negociações que coloquem a empresa em risco de reputação ou de impugnação, ou que afrontem a legislação, o Código de Conduta Ética e as Políticas de Compliance', p('C D E')],
      ['Representação em nome da companhia sem autorização', p('E')],
      ['Deixar de reportar fatos ou condutas faltosas, não éticas ou que violem o Código de Ética e Conduta e as Políticas de Compliance', p('B C D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Violação às leis', itens: [
      ['Violação às leis, no geral', p('D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Denúncias no Canal de Ética e outros canais', itens: [
      ['Ter o nome apontado de forma procedente e reiterada no Canal de Conduta Ética ou em outros canais (a gradação pode ser dispensada conforme a conduta)', p('B C D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Segurança da informação', itens: [
      ['Uso indevido de informações confidenciais', p('E')],
      ['Abandono de documentos físicos com informações confidenciais, ou de computador sem bloqueio de tela', p('A B B C D E')],
      ['Vazamento de informações confidenciais da Manserv, de clientes, fornecedores ou colaboradores', p('C D E')],
      ['Compartilhamento de credenciais de acesso (login, senha, crachá ou biometria), incluindo abandono do crachá', p('C D E')],
      ['Uso de ferramentas não homologadas para documentos e informações (e-mails pessoais, nuvens, conversores, IA, tradutores) ou uso indevido de redes sociais', p('A B B C D E')],
      ['Falta de supervisão, guarda incorreta ou uso indevido de recursos corporativos de tecnologia', p('A B C D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Lei Geral de Proteção de Dados (LGPD)', itens: [
      ['Envio de dados pessoais a pessoas não autorizadas ou por meios não oficiais da Manserv', p('B C D E')],
      ['Armazenamento indevido de dados pessoais', p('A B C D E')],
      ['Violação de imagem e/ou privacidade da pessoa', p('A B B C D E')],
      ['Uso de dados pessoais sob responsabilidade da Manserv para fins particulares, ilegítimos ou de forma indevida', p('E')],
      ['Descumprimento dos processos e padrões internos de tratamento de dados pessoais que gere risco alto aos titulares ou à Manserv', p('D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Fraude / Roubo / Corrupção', itens: [
      ['Fraude / falsificação, inclusive de relatórios internos e financeiros', p('E')],
      ['Roubo / furto / desvio de recursos', p('E')],
      ['Corrupção / suborno / propina', p('E')],
      ['Lavagem de dinheiro', p('E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Treinamentos de compliance', itens: [
      ['Não realizar os treinamentos de Código de Ética e Conduta e de Compliance para os quais foi convocado', p('A B B C D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Infrações de trânsito', itens: [
      ['Condução perigosa', p('A B B C D E')],
      ['Discussão de trânsito', p('A B B C D E')],
      ['Estacionamento em local proibido', p('A B B C D E')],
      ['Multas de trânsito com veículo da empresa', p('A B B C D E')]] },
    { base: 'Código de Ética, Políticas e Procedimentos', fund: 'Segurança no ambiente de trabalho', itens: [
      ['Descumprimento de normas, procedimentos ou Regras de Ouro de segurança com desvio que poderia causar ou causou lesão leve e reversível', p('B C D E')],
      ['Descumprimento de normas, procedimentos ou Regras de Ouro de segurança com desvio que poderia causar ou causou incapacidade temporária', p('C D E')],
      ['Descumprimento de normas, procedimentos ou Regras de Ouro de segurança com desvio que poderia causar ou causou incapacidade permanente ou óbito', p('D E')]] }
  ];
  let id = 0;
  const CONDUTAS = [];
  for (const g of GRUPOS) for (const [txt, prog] of g.itens) CONDUTAS.push({ id: 'c' + (++id), base: g.base, fund: g.fund, conduta: txt, prog, obs: g.obs || '' });
  // Medida da n-ésima ocorrência: depois da última coluna preenchida vale a última (normalmente E)
  const medidaDa = (c, oc) => { const l = c.prog[Math.min(oc, c.prog.length) - 1]; return { letra: l, medida: MEDIDA[l] }; };
  return { MEDIDA, GRUPOS, CONDUTAS, medidaDa, porId: (i) => CONDUTAS.find((c) => c.id === i) };
})();
