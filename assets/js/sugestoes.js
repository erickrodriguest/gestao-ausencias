// =====================================================================
// Sugestões de ação (regras com base legal) + chat de dúvidas
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const META = () => APP_CONFIG.META_ABSENTEISMO;
  const nomeLista = (ids, max = 8) => {
    const n = ids.map((x) => (typeof x === 'object' ? x : { id: x }));
    return n.slice(0, max).map((p) => `${App.nomeColab(p.id)} (RE ${p.id})${p.extra ? ' – ' + p.extra : ''}`).concat(n.length > max ? [`… e mais ${n.length - max}`] : []);
  };
  const diasEntre = (a, b) => (Date.parse(b) - Date.parse(a)) / 86400000;

  function maiorSequencia(datas) {
    // sequência de faltas com intervalos de até 3 dias corridos (fins de semana/folgas)
    const d = [...new Set(datas)].sort(); let best = d.length ? 1 : 0, cur = 1, ini = d[0], bIni = d[0], bFim = d[0];
    for (let i = 1; i < d.length; i++) {
      if (diasEntre(d[i - 1], d[i]) <= 3) { cur++; } else { cur = 1; ini = d[i]; }
      if (cur > best) { best = cur; bIni = ini; bFim = d[i]; }
    }
    return { n: best, ini: bIni, fim: bFim };
  }

  function gerar(oc, hb, A) {
    A = A || Dashboard.agregar(oc, hb);
    const S = [];
    const pessoas = {};
    for (const o of oc) {
      const p = pessoas[o.id_contratado] || (pessoas[o.id_contratado] = { id: o.id_contratado, faltas: [], atest: [], atrasos: 0, saidas: 0, just: {} });
      if (o.categoria === 'Falta injustificada') p.faltas.push(o.data);
      if (o.categoria === 'Atestado médico') p.atest.push(o.data);
      if (o.categoria === 'Atraso') p.atrasos++;
      if (o.categoria === 'Saída antecipada') p.saidas++;
      if (o.justificativa) p.just[U.norm(o.justificativa)] = o.justificativa;
    }
    const lista = Object.values(pessoas);
    const temJust = (p, re) => Object.keys(p.just).some((j) => re.test(j));

    // 1. Abandono de emprego
    const aband = lista.map((p) => ({ p, seq: maiorSequencia(p.faltas) })).filter(({ p, seq }) => temJust(p, /abandono/) || seq.n >= 10);
    if (aband.length) S.push({
      prio: 'alta', titulo: `Indício de abandono de emprego (${aband.length} colaborador${aband.length > 1 ? 'es' : ''})`,
      texto: 'Há colaboradores com faltas registradas como "Abandono de Emprego" ou com sequência longa de faltas injustificadas. Inicie o procedimento formal o quanto antes para dar segurança jurídica à decisão.',
      acoes: ['Confirmar com o RH que não há atestado, afastamento pelo INSS ou outra justificativa pendente.', 'Enviar convocação formal de retorno com prazo (telegrama ou carta com AR) e arquivar os comprovantes. Repetir se não houver resposta.', 'Após cerca de 30 dias de ausência injustificada e sem retorno, avaliar com o Jurídico a rescisão por justa causa.', 'Não publicar convocações com o nome do empregado em jornais ou redes sociais.'],
      pessoas: nomeLista(aband.map(({ p, seq }) => ({ id: p.id, extra: `${p.faltas.length} falta(s)${seq.n >= 2 ? `, sequência de ${seq.n} entre ${U.dataBR(seq.ini)} e ${U.dataBR(seq.fim)}` : ''}` }))),
      base: 'CLT, art. 482, "i"; Súmula 32 do TST (referência de 30 dias, por analogia)'
    });

    // 2. Atestados > 15 dias em 60 dias
    const inss = lista.filter((p) => { const d = [...new Set(p.atest)].sort(); for (let i = 0; i < d.length; i++) { let n = 0; for (let j = i; j < d.length && diasEntre(d[i], d[j]) <= 60; j++) n++; if (n >= 15) return true; } return false; });
    if (inss.length) S.push({
      prio: 'alta', titulo: `Atestados que somam 15 dias ou mais em 60 dias (${inss.length})`,
      texto: 'A empresa paga os primeiros 15 dias de afastamento. Se os atestados pela mesma doença somarem mais de 15 dias em 60 dias, o colaborador deve ser encaminhado ao INSS a partir do 16º dia.',
      acoes: ['Verificar com a medicina do trabalho se os atestados se referem à mesma doença.', 'Encaminhar ao INSS (perícia) quando a soma ultrapassar 15 dias.', 'Registrar o afastamento no eSocial (evento S-2230).'],
      pessoas: nomeLista(inss.map((p) => ({ id: p.id, extra: `${new Set(p.atest).size} dia(s) de atestado` }))),
      base: 'Lei 8.213/1991, art. 60; Decreto 3.048/1999, art. 75'
    });

    // 3. Atestado recusado por CID
    const cid = oc.filter((o) => /cid/i.test(o.justificativa || ''));
    if (cid.length) S.push({
      prio: 'alta', titulo: `Atestados recusados por CID (${cid.length} ocorrência${cid.length > 1 ? 's' : ''})`,
      texto: 'Faltas foram registradas como injustificadas porque o atestado não tinha CID ou o CID não foi aceito. O CID só pode constar no atestado com autorização do paciente, e o TST já anulou cláusula coletiva que o exigia para abonar faltas. A recusa gera risco de cobrança dos descontos na Justiça.',
      acoes: ['Revisar essas ocorrências e verificar se a CCT da categoria trata do tema.', 'Em caso de suspeita de fraude, confirmar a autenticidade com o emissor ou encaminhar ao médico do trabalho, em vez de recusar automaticamente.', 'Avaliar o abono das faltas com atestado válido.'],
      pessoas: nomeLista([...new Set(cid.map((o) => o.id_contratado))]),
      base: 'Lei 605/1949, art. 6º, §1º, "f"; Res. CFM 1.658/2002 e 2.381/2024; jurisprudência do TST'
    });

    // 4. Reincidência de faltas injustificadas
    const reinc = lista.filter((p) => p.faltas.length >= 3 && !aband.find((a) => a.p.id === p.id)).sort((a, b) => b.faltas.length - a.faltas.length);
    if (reinc.length) S.push({
      prio: 'media', titulo: `Reincidência de faltas injustificadas (${reinc.length} colaborador${reinc.length > 1 ? 'es' : ''} com 3 ou mais)`,
      texto: 'Faltas repetidas pedem acompanhamento e medidas disciplinares graduais, sempre próximas da data do fato. A repetição, mesmo após punições, pode caracterizar desídia.',
      acoes: ['Conversa de alinhamento com o líder, registrada e assinada, para entender as causas (transporte, saúde, família).', 'Medidas graduais: advertência escrita → suspensão (no máximo 30 dias).', 'Avaliar o banco de horas ou uma troca de escala quando o motivo for pontual e legítimo.'],
      pessoas: nomeLista(reinc.map((p) => ({ id: p.id, extra: `${p.faltas.length} falta(s)` }))),
      base: 'CLT, arts. 474 e 482, "e"'
    });

    // 5. Atestados frequentes
    const freq = lista.filter((p) => new Set(p.atest).size >= 3 && !inss.includes(p));
    if (freq.length) S.push({
      prio: 'media', titulo: `Atestados frequentes (${freq.length} colaborador${freq.length > 1 ? 'es' : ''} com 3 ou mais)`,
      texto: 'Atestados recorrentes podem indicar um problema de saúde ocupacional ou pessoal que merece acompanhamento.',
      acoes: ['Encaminhar ao médico do trabalho (PCMSO, NR-7) para avaliação.', 'Verificar condições de trabalho e ergonomia da função.', 'Somar atestados da mesma doença em 60 dias para controlar o limite de 15 dias.'],
      pessoas: nomeLista(freq.map((p) => ({ id: p.id, extra: `${new Set(p.atest).size} atestado(s)` }))),
      base: 'NR-7 (PCMSO); Decreto 3.048/1999, art. 75'
    });

    // 6. Atrasos e saídas
    const atr = lista.filter((p) => p.atrasos + p.saidas >= 3);
    if (atr.length) S.push({
      prio: 'media', titulo: `Atrasos e saídas antecipadas recorrentes (${atr.length})`,
      texto: 'Atrasos de até 5 minutos por marcação (limite de 10 minutos por dia) são tolerados. Acima disso, o período pode ser descontado, com possível reflexo no DSR.',
      acoes: ['Orientar sobre a tolerância e as regras de marcação de ponto.', 'Aplicar medidas disciplinares graduais em caso de reincidência.', 'Avaliar ajustes de escala ou horário quando houver causa estrutural (transporte fretado, por exemplo).'],
      pessoas: nomeLista(atr.map((p) => ({ id: p.id, extra: `${p.atrasos} atraso(s), ${p.saidas} saída(s)` }))),
      base: 'CLT, art. 58, §1º; Lei 605/1949, art. 6º'
    });

    // 7. Falecimento sem abono
    const fal = oc.filter((o) => /falecimento/i.test(o.justificativa || ''));
    if (fal.length) S.push({
      prio: 'media', titulo: `Faltas por falecimento sem abono (${fal.length})`,
      texto: 'A CLT garante até 2 dias consecutivos sem desconto pelo falecimento de cônjuge, ascendente, descendente, irmão ou dependente econômico. A CCT pode ampliar esse prazo.',
      acoes: ['Verificar o grau de parentesco e solicitar a certidão de óbito.', 'Se houver enquadramento legal ou na CCT, abonar a falta e corrigir o ponto.'],
      pessoas: nomeLista([...new Set(fal.map((o) => o.id_contratado))]),
      base: 'CLT, art. 473, I'
    });

    // 8. UTs acima da meta
    const acima = Object.entries(A.absUT).map(([f, a]) => ({ f: +f, pct: a.trab + a.aus > 0 ? a.aus / (a.trab + a.aus) * 100 : 0 })).filter((x) => x.pct > META()).sort((a, b) => b.pct - a.pct);
    if (acima.length) S.push({
      prio: acima.some((x) => x.pct > META() * 2) ? 'alta' : 'media',
      titulo: `UTs com absenteísmo acima da meta de ${U.n1(META())}% (${acima.length})`,
      texto: 'Essas unidades concentram ausências acima do esperado. Um plano de ação local tende a ter mais efeito do que medidas individuais.',
      acoes: ['Reunir coordenação e supervisão da UT para mapear as causas (escala, transporte, liderança, clima).', 'Definir metas mensais por UT e acompanhar neste painel.', 'Reforçar a comunicação das regras de ponto e de apresentação de atestados.'],
      pessoas: acima.slice(0, 8).map((x) => `${App.nomeUT(x.f)} – ${U.pct(x.pct)}`),
      base: 'Gestão de absenteísmo (indicador interno)'
    });

    // 9. Necessidade pessoal → banco de horas
    const nec = oc.filter((o) => /necessidade pessoal|banco|cnh|faculdade/i.test(o.justificativa || ''));
    if (nec.length >= 2) S.push({
      prio: 'baixa', titulo: `Faltas por necessidade pessoal (${nec.length})`,
      texto: 'Compromissos pessoais (banco, CNH, faculdade) não estão entre as faltas legais, mas podem ser negociados antes para evitar faltas injustificadas.',
      acoes: ['Oferecer compensação via banco de horas (acordo individual escrito: até 6 meses; coletivo: até 1 ano).', 'Divulgar o procedimento de solicitação prévia de folga ou compensação.'],
      pessoas: nomeLista([...new Set(nec.map((o) => o.id_contratado))]),
      base: 'CLT, art. 59, §§ 2º e 5º'
    });

    // 10. Problema de saúde sem atestado
    const saude = oc.filter((o) => /saude/i.test(U.norm(o.justificativa)) && /sem atestado/i.test(U.norm(o.justificativa)));
    if (saude.length >= 2) S.push({
      prio: 'baixa', titulo: `Faltas por problema de saúde sem atestado (${saude.length})`,
      texto: 'Sem atestado, a falta é injustificada, com desconto do dia e do DSR. A recorrência pode esconder um problema de saúde.',
      acoes: ['Orientar sobre a apresentação de atestado e a ordem de validade dos atestados.', 'Encaminhar ao médico do trabalho em caso de repetição.'],
      pessoas: nomeLista([...new Set(saude.map((o) => o.id_contratado))]),
      base: 'Lei 605/1949, art. 6º, §§ 1º e 2º'
    });

    // 11. Segundas e sextas
    const fi = oc.filter((o) => o.categoria === 'Falta injustificada');
    const segsex = fi.filter((o) => [1, 5].includes(U.diaSemana(o.data))).length;
    if (fi.length >= 10 && segsex / fi.length > 0.5) S.push({
      prio: 'baixa', titulo: `Concentração de faltas às segundas e sextas (${U.n0(segsex / fi.length * 100)}%)`,
      texto: 'Mais da metade das faltas injustificadas acontece às segundas ou sextas, o que sugere um padrão de "emenda" de fim de semana.',
      acoes: ['Acompanhar individualmente os casos recorrentes.', 'Lembrar que a falta injustificada também implica a perda do DSR da semana.'],
      pessoas: [], base: 'Lei 605/1949, art. 6º'
    });

    // 12. Descontos e férias (sempre que houver faltas)
    if (fi.length) {
      const f6 = lista.filter((p) => p.faltas.length >= 6);
      S.push({
        prio: 'baixa', titulo: 'Descontos e reflexos das faltas injustificadas',
        texto: `Foram ${fi.length} falta(s) injustificada(s) no filtro atual. Confira se a folha aplicou o desconto do dia e do DSR e lembre o reflexo nas férias.`,
        acoes: ['Validar com a folha o desconto do dia e do DSR da semana.', 'Faltas no período aquisitivo reduzem as férias: 6 a 14 faltas = 24 dias; 15 a 23 = 18; 24 a 32 = 12; acima de 32 = perde as férias.'],
        pessoas: f6.length ? nomeLista(f6.map((p) => ({ id: p.id, extra: `${p.faltas.length} falta(s) nos dados carregados` }))) : [],
        base: 'Lei 605/1949, art. 6º; CLT, art. 130'
      });
    }
    const IDS = [['Indício de abandono', 'abandono'], ['Atestados que somam', 'inss'], ['Atestados recusados', 'cid'], ['Reincidência', 'reincidencia'],
      ['Atestados frequentes', 'atestados'], ['Atrasos e saídas', 'atrasos'], ['Faltas por falecimento', 'falecimento'], ['UTs com absenteísmo', 'meta'],
      ['Faltas por necessidade', 'necessidade'], ['Faltas por problema', 'saude'], ['Concentração de faltas', 'segsex'], ['Descontos e reflexos', 'descontos']];
    for (const x of S) { const m = IDS.find(([t]) => x.titulo.startsWith(t)); x.id = m ? m[1] : 'outro'; }
    const peso = { alta: 0, media: 1, baixa: 2 };
    return S.sort((a, b) => peso[a.prio] - peso[b.prio]);
  }

  function cartao(s) {
    const rot = { alta: 'Prioridade alta', media: 'Prioridade média', baixa: 'Atenção' }[s.prio];
    return `<article class="sug ${s.prio}">
      <div class="cab"><h4>${U.esc(s.titulo)}</h4><span class="prio">${rot}</span></div>
      <p>${U.esc(s.texto)}</p>
      <details><summary>Ações sugeridas${s.pessoas.length ? ' e envolvidos' : ''}</summary>
        <ul>${s.acoes.map((a) => `<li>${U.esc(a)}</li>`).join('')}</ul>
        ${s.pessoas.length ? `<div style="margin-top:8px;font-weight:500">Envolvidos:</div><ul>${s.pessoas.map((p) => `<li>${U.esc(p)}</li>`).join('')}</ul>` : ''}
      </details>
      <div class="base"><b>Base legal:</b> ${U.esc(s.base)}</div>
    </article>`;
  }

  // ------------------------------------------------------------ chat
  function respostaDados(q, A, oc) {
    const n = U.norm(q);
    if (/(quem|qual colaborador|maior(es)? ofensor|mais falt|mais aus)/.test(n)) {
      const top = Object.values(A.porColab).sort((a, b) => b.h - a.h).slice(0, 5);
      if (!top.length) return 'Não há ausências para os filtros atuais.';
      return 'Maiores ofensores no filtro atual:\n' + top.map((p, i) => `${i + 1}. ${App.nomeColab(p.id)} (RE ${p.id}) – ${U.horas(p.h)} em ${p.n} ocorrência(s)`).join('\n');
    }
    if (/(qual ut|quais uts|unidade|ut com mais)/.test(n)) {
      const top = Object.entries(A.porUT).sort((a, b) => b[1].h - a[1].h).slice(0, 5);
      if (!top.length) return 'Não há ausências para os filtros atuais.';
      return 'UTs com mais horas de ausência no filtro atual:\n' + top.map(([f, v], i) => `${i + 1}. ${App.nomeUT(+f)} – ${U.horas(v.h)} (${v.n} ocorrências)`).join('\n');
    }
    if (/(quantas horas|total de horas|horas de ausencia|resumo|panorama|quantas faltas|quantas ocorrencias)/.test(n)) {
      const linhas = U.CATEGORIAS.filter((c) => A.porCat[c.id]).map((c) => `• ${c.id}: ${U.horas(A.porCat[c.id].h)} (${A.porCat[c.id].n} ocorrências)`);
      return `No filtro atual há ${U.horas(A.totalH)} de ausência em ${A.n} ocorrências, envolvendo ${A.colabs.size} colaboradores de ${A.uts.size} UT(s).\n${linhas.join('\n')}${A.indice !== null ? `\nÍndice de absenteísmo: ${U.pct(A.indice)} (meta ${U.n1(META())}%).` : ''}`;
    }
    return null;
  }

  function respostaBase(q) {
    const n = U.norm(q);
    let melhor = null, pts = 0;
    for (const item of window.CONHECIMENTO) {
      let s = 0;
      for (const k of item.k) if (n.includes(U.norm(k))) s += k.length > 6 ? 2 : 1;
      if (s > pts) { pts = s; melhor = item; }
    }
    return melhor ? { texto: melhor.r, fonte: 'Base de conhecimento · ' + melhor.b } : null;
  }

  function contextoIA(A) {
    const cats = U.CATEGORIAS.filter((c) => A.porCat[c.id]).map((c) => `${c.id}: ${U.n1(A.porCat[c.id].h)} h / ${A.porCat[c.id].n} ocorrências`).join('; ');
    const uts = Object.entries(A.porUT).sort((a, b) => b[1].h - a[1].h).slice(0, 8).map(([f, v]) => `${App.nomeUT(+f)}: ${U.n1(v.h)} h`).join('; ');
    const just = Object.entries(A.porJust).sort((a, b) => b[1].n - a[1].n).slice(0, 8).map(([j, v]) => `${j}: ${v.n}`).join('; ');
    const reinc = Object.values(A.porColab).filter((p) => (p.catN['Falta injustificada'] || 0) >= 3).length;
    return `Filtros: competência ${App.f.comp || 'todas'}, UT ${App.f.ut ? App.nomeUT(+App.f.ut) : 'todas'}, colaborador ${App.f.colab ? 'selecionado' : 'todos'}.
Total: ${U.n1(A.totalH)} h de ausência, ${A.n} ocorrências, ${A.colabs.size} colaboradores, ${A.uts.size} UTs. Índice de absenteísmo: ${A.indice === null ? 'sem base' : U.n1(A.indice) + '%'} (meta ${META()}%).
Por tipo: ${cats}.
UTs com mais horas: ${uts}.
Justificativas mais frequentes: ${just}.
Colaboradores com 3+ faltas injustificadas: ${reinc}.`;
  }

  async function responder(pergunta, A, oc) {
    const dados = respostaDados(pergunta, A, oc);
    if (dados) return { texto: dados, fonte: 'Dados do painel (filtros atuais)' };
    if (DB.modo === 'supabase' && APP_CONFIG.USAR_ASSISTENTE_IA) {
      try { const r = await DB.perguntarIA(pergunta, contextoIA(A)); return { texto: r, fonte: 'Assistente com IA · confirme com o RH/Jurídico' }; }
      catch (e) { console.warn('Assistente IA indisponível, usando a base local.', e); }
    }
    const b = respostaBase(pergunta);
    if (b) return b;
    return { texto: 'Não encontrei uma resposta segura para essa pergunta na base local. Ela foi registrada para a administração. Tente reformular com palavras-chave como "atestado", "abandono", "atraso", "férias", "falecimento" ou "banco de horas".', fonte: 'Registrada para a administração' };
  }

  function render() {
    const { oc, hb } = App.filtrado();
    const A = Dashboard.agregar(oc, hb);
    const sugs = gerar(oc, hb, A);
    $('conteudo').innerHTML = `
      <section class="grade g-21">
        <div class="card">
          <div class="card-topo"><div><h3>Sugestões de ação</h3><div class="ajuda">${sugs.length} sugestão(ões) para os filtros atuais · ordenadas por prioridade</div></div></div>
          <div class="sugestoes">${sugs.length ? sugs.map(cartao).join('') : '<div class="vazio">Nenhuma ação sugerida para os filtros atuais.</div>'}</div>
          <p class="aviso-legal" style="margin-top:10px">As sugestões são geradas automaticamente a partir dos registros de ponto e da legislação trabalhista vigente (CLT, Lei 605/1949, Lei 8.213/1991 e normas atualizadas até dez/2026). Elas não substituem a análise do RH e do Jurídico. Confira sempre a Convenção Coletiva de Trabalho da categoria, que pode trazer regras mais favoráveis.</p>
        </div>
        <div class="card">
          <div class="card-topo"><div><h3>Tire suas dúvidas</h3><div class="ajuda">Pergunte sobre legislação ou sobre os dados filtrados</div></div></div>
          <div class="chat">
            <div class="sugestoes-rapidas" id="rapidas">
              ${['Quem são os maiores ofensores?', 'Posso recusar atestado sem CID?', 'Como tratar abandono de emprego?', 'Qual o resumo das ausências?', 'Faltas reduzem as férias?', 'Qual a tolerância para atrasos?'].map((t) => `<button type="button">${t}</button>`).join('')}
            </div>
            <div class="chat-msgs" id="msgs"><div class="bolha ia">Olá, ${U.esc(App.perfil.nome.split(' ')[0])}! Posso explicar regras de faltas, atestados, atrasos e medidas disciplinares, ou resumir os dados do painel com os filtros atuais.</div></div>
            <form class="chat-form" id="chatForm"><textarea id="pergunta" placeholder="Digite sua dúvida…" rows="2" maxlength="1500"></textarea><button class="btn btn-primario" type="submit">Enviar</button></form>
          </div>
        </div>
      </section>`;
    const msgs = $('msgs');
    const add = (cls, texto, fonte) => {
      const b = document.createElement('div'); b.className = 'bolha ' + cls; b.textContent = texto;
      if (fonte) { const f = document.createElement('span'); f.className = 'fonte'; f.textContent = fonte; b.appendChild(f); }
      msgs.appendChild(b); msgs.scrollTop = msgs.scrollHeight; return b;
    };
    const enviar = async (q) => {
      q = q.trim(); if (!q) return;
      add('eu', q); $('pergunta').value = '';
      const esp = add('ia', 'Pensando…');
      const r = await responder(q, A, oc);
      esp.remove(); add('ia', r.texto, r.fonte);
      try { await DB.registrarDuvida(q, r.texto, r.fonte); } catch (e) { console.warn(e); }
    };
    $('chatForm').addEventListener('submit', (e) => { e.preventDefault(); enviar($('pergunta').value); });
    $('pergunta').addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); enviar($('pergunta').value); } });
    $('rapidas').querySelectorAll('button').forEach((b) => b.onclick = () => enviar(b.textContent));
  }

  window.Sugestoes = { gerar, cartao, render, responder };
})();
