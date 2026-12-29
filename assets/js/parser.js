// =====================================================================
// Leitura e análise dos relatórios (executado no navegador do admin)
// Formatos reconhecidos automaticamente:
//  • "Resumo Ocorrências Contrat/Data/Just" (Evento / Justificativa / Qtde)
//  • "Falta e Débito BH" (Evento de Ponto / Quantidade)
//  • Relatórios com "Horas Trabalhadas" / "Horas Efetivas Trabalhadas" (base do absenteísmo)
//  • "Relação UTs Gerencia" (aba UTs: Código UT, Nome UT, GEOP, COORDENADOR...)
// =====================================================================
(function () {
  const N = (s) => U.norm(s);

  // ------------------------------------------------ classificação de eventos
  function classificar(evento, justificativa) {
    const e = N(evento);
    const j = N(justificativa);
    if (!e) return null;
    if (/^horas? (efetivas? )?trabalhad/.test(e)) return { base: e.includes('efetiv') ? 'efetivas' : 'trabalhadas' };
    if (/atestado|licen[cs]a medica|abono medico|afastamento medico|declaracao medica|consulta medica/.test(e)) return { categoria: 'Atestado médico', grupo: 'DIA' };
    if (/atraso|entrada atrasada|chegada tardia/.test(e)) return { categoria: 'Atraso', grupo: 'ATRASO' };
    if (/saida antecipada|saida antes|saida intermediaria|saida/.test(e)) return { categoria: 'Saída antecipada', grupo: 'SAIDA' };
    if (/falta|ausencia|abandono|debito bh/.test(e)) {
      if (/bh|banco de horas|compens/.test(e)) return { categoria: 'Falta compensada (BH)', grupo: 'DIA' };
      if (/justificad/.test(e) && !/injustificad/.test(e)) {
        if (/atest|medic/.test(j)) return { categoria: 'Atestado médico', grupo: 'DIA' };
        return { categoria: 'Outras ausências', grupo: 'DIA' };
      }
      return { categoria: 'Falta injustificada', grupo: 'DIA' };
    }
    return { ignorar: true };
  }

  // ------------------------------------------------------------ células
  function celula(ws, r, c) { return ws[XLSX.utils.encode_cell({ r, c })] || null; }

  function valorData(cel) {
    if (!cel || cel.v === null || cel.v === undefined || cel.v === '') return null;
    if (cel.t === 'n') {
      const p = XLSX.SSF.parse_date_code(cel.v);
      if (!p || !p.y) return null;
      return U.isoData(p.y, p.m, p.d);
    }
    if (cel.v instanceof Date) return U.isoData(cel.v.getFullYear(), cel.v.getMonth() + 1, cel.v.getDate());
    const s = String(cel.v).trim();
    let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    if (m) return U.isoData(+m[3], +m[2], +m[1]);
    m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (m) return U.isoData(+m[1], +m[2], +m[3]);
    return null;
  }

  function valorHoras(cel) {
    if (!cel || cel.v === null || cel.v === undefined || cel.v === '') return 0;
    if (cel.t === 'n') {
      const z = String(cel.z || '');
      if (/h/i.test(z) && !/[dy]/i.test(z.replace(/\[.*?\]/g, ''))) return cel.v * 24; // formato de hora (fração do dia)
      return cel.v;
    }
    const s = String(cel.v).trim();
    const m = s.match(/^(-?\d+):(\d{2})(?::(\d{2}))?$/);
    if (m) return (+m[1]) + (+m[2]) / 60 + (m[3] ? +m[3] / 3600 : 0);
    const n = parseFloat(s.replace(/\./g, '').replace(',', '.'));
    return isNaN(n) ? 0 : n;
  }

  function texto(cel) {
    if (!cel || cel.v === null || cel.v === undefined) return null;
    const s = U.fixTexto(String(cel.v)).trim();
    return s === '' ? null : s;
  }
  function inteiro(cel) {
    if (!cel || cel.v === null || cel.v === undefined || cel.v === '') return null;
    const n = typeof cel.v === 'number' ? cel.v : parseInt(String(cel.v).replace(/\D/g, ''), 10);
    return isNaN(n) ? null : Math.round(n);
  }

  // ---------------------------------------------------- detecção de cabeçalho
  function acharCabecalho(ws, faixa) {
    for (let r = faixa.s.r; r <= Math.min(faixa.e.r, faixa.s.r + 25); r++) {
      const cols = [];
      for (let c = faixa.s.c; c <= faixa.e.c; c++) cols.push({ c, n: N(texto(celula(ws, r, c))) });
      const tem = (x) => cols.some((k) => k.n === x);
      if (tem('hrsprevistas') && (tem('hrsmedicas') || tem('hrsinjustificadas')) && tem('id folha')) return { r, cols, tipo: 'apdata' };
      if (tem('paciente') && tem('cpf') && tem('status') && (tem('numero ut') || tem('nome da ut'))) return { r, cols, tipo: 'med' };
      if (tem('id folha') && (tem('id contratado') || tem('nome'))) return { r, cols, tipo: 'ponto', fonte: tem('log') || tem('data regularizacao') ? 'resumo_ocorrencias' : tem('evento de ponto') ? 'falta_debito_bh' : 'ponto_outro' };
      if (tem('nome ut') && (tem('geop') || tem('coordenador')) && (tem('codigo ut') || tem('coluna1'))) return { r, cols, tipo: 'uts' };
    }
    return null;
  }

  function lerPonto(ws, faixa, cab, res) {
    const achar = (...nomes) => { for (const n of nomes) { const k = cab.cols.find((x) => x.n === n); if (k) return k.c; } return null; };
    const c = {
      folhaId: achar('id folha'), folha: achar('folha'), contr: achar('id contratado', 're', 'matricula'), nome: achar('nome'),
      data: achar('data', 'data/hora', 'data hora', 'data ocorrencia', 'data da ocorrencia', 'dia'), just: achar('justificativa'), jd: achar('justificativa descrita'),
      qtd: achar('qtde', 'quantidade', 'horas', 'qtd', 'qtde horas', 'quantidade de horas', 'total de horas', 'total horas'), horario: achar('horario'), tipoDia: achar('tipo dia'), status: achar('status'), log: achar('log')
    };
    // Evento: coluna "Evento" ou a coluna "Evento de Ponto" que contém texto (há duas: código e descrição)
    // aceita variações de nome: "Evento", "Evento de Ponto", "Evento de Ponto.1", "Descrição do Evento", "Ocorrência"...
    const candEvento = cab.cols.filter((x) => /^evento/.test(x.n) || /^descri[cç][aã]o (do )?evento/.test(x.n) || /^ocorrencia$/.test(x.n));
    c.evento = null;
    for (const k of candEvento) {
      let txt = 0, tot = 0;
      for (let r = cab.r + 1; r <= Math.min(faixa.e.r, cab.r + 40); r++) {
        const cel = celula(ws, r, k.c); if (!cel) continue; tot++; if (cel.t === 's' && isNaN(+cel.v)) txt++;
      }
      if (tot && txt / tot > 0.5) { c.evento = k.c; break; }
    }
    if (c.folhaId === null || c.contr === null || c.data === null || c.evento === null) {
      const falta = [['Id Folha', c.folhaId], ['Id Contratado', c.contr], ['Data', c.data], ['Evento', c.evento]].filter(([, v]) => v === null).map(([n]) => n);
      res.avisos.push('Planilha "' + res._aba + '": não encontrei a(s) coluna(s) ' + falta.join(', ') + '. Confira se o arquivo é o relatório original exportado do sistema de ponto.');
      return;
    }
    const mapa = res._mapa; const horas = res._horas;
    for (let r = cab.r + 1; r <= faixa.e.r; r++) {
      const idFolha = inteiro(celula(ws, r, c.folhaId));
      const idContr = inteiro(celula(ws, r, c.contr));
      const data = valorData(celula(ws, r, c.data));
      const evento = texto(celula(ws, r, c.evento));
      if (!idFolha || !idContr || !data || !evento) { if (idFolha || evento) res.linhasInvalidas++; continue; }
      res.linhasLidas++;
      const just = c.just !== null ? texto(celula(ws, r, c.just)) : null;
      const cls = classificar(evento, just);
      const folha = c.folha !== null ? texto(celula(ws, r, c.folha)) : null;
      const nome = c.nome !== null ? texto(celula(ws, r, c.nome)) : null;
      const qtd = c.qtd !== null ? valorHoras(celula(ws, r, c.qtd)) : 0;
      if (!res.periodo.ini || data < res.periodo.ini) res.periodo.ini = data;
      if (!res.periodo.fim || data > res.periodo.fim) res.periodo.fim = data;
      if (cls.base) {
        const k = idFolha + '|' + idContr + '|' + data;
        const h = horas[k] || (horas[k] = { id_folha: idFolha, id_contratado: idContr, data, folha, nome, horas_trabalhadas: 0, horas_efetivas: 0 });
        if (cls.base === 'efetivas') h.horas_efetivas += qtd; else h.horas_trabalhadas += qtd;
        continue;
      }
      if (cls.ignorar) { res.ignorados[evento] = (res.ignorados[evento] || 0) + 1; continue; }
      const chave = `${idFolha}|${idContr}|${data}|${cls.grupo}`;
      const atual = mapa[chave];
      const reg = {
        chave, id_folha: idFolha, folha, id_contratado: idContr, nome, data, categoria: cls.categoria, evento,
        justificativa: just, justificativa_descrita: c.jd !== null ? texto(celula(ws, r, c.jd)) : null,
        horas: Math.round(qtd * 100) / 100,
        horario: c.horario !== null ? texto(celula(ws, r, c.horario)) : null,
        tipo_dia: c.tipoDia !== null ? texto(celula(ws, r, c.tipoDia)) : null,
        status_ponto: c.status !== null ? texto(celula(ws, r, c.status)) : null,
        regularizado_por: c.log !== null ? texto(celula(ws, r, c.log)) : null
      };
      if (atual) { // mesmo colaborador/dia/grupo repetido no arquivo: soma as horas
        res.duplicadas++;
        atual.horas = Math.round((atual.horas + reg.horas) * 100) / 100;
        if (!atual.justificativa && reg.justificativa) atual.justificativa = reg.justificativa;
      } else mapa[chave] = reg;
    }
  }

  function lerUTs(ws, faixa, cab, res) {
    const achar = (...nomes) => { for (const n of nomes) { const k = cab.cols.find((x) => x.n === n); if (k) return k.c; } return null; };
    const c = { col: achar('coligada'), st: achar('status'), cod: achar('codigo ut'), c1: achar('coluna1', 'id folha'), nome: achar('nome ut'),
      geop: achar('geop'), coord: achar('coordenador'), sup: achar('supervisor'), adm: achar('administrativo') };
    for (let r = cab.r + 1; r <= faixa.e.r; r++) {
      const nome = texto(celula(ws, r, c.nome)); if (!nome) continue;
      let id = c.c1 !== null ? inteiro(celula(ws, r, c.c1)) : null;
      const codTxt = c.cod !== null ? String((celula(ws, r, c.cod) || {}).v ?? '') : '';
      if (!id) { const dig = codTxt.replace(/\D/g, ''); if (dig.length >= 6) id = parseInt(dig.slice(-8), 10); }
      if (!id) continue;
      res.uts.push({ id_folha: id, codigo_ut: codTxt || null, nome, coligada: texto(celula(ws, r, c.col)), status: texto(celula(ws, r, c.st)),
        geop: texto(celula(ws, r, c.geop)), coordenador: texto(celula(ws, r, c.coord)), supervisor: c.sup !== null ? texto(celula(ws, r, c.sup)) : null,
        administrativo: c.adm !== null ? texto(celula(ws, r, c.adm)) : null });
    }
  }

  // ------------------------------------------------ APDATA x SIG
  // Uma linha por colaborador/dia: Hrsprevistas, Hrsmédicas, Hrsabonadas, Hrsinjustificadas
  //  • horas médicas         → "Atestado médico" (atualiza o registro do dia)
  //  • injustificadas < dia  → "Atraso" (atrasos e saídas antecipadas)
  //  • injustificadas = dia  → "Falta injustificada" (só entra se o dia ainda não tiver registro)
  //  • previstas − ausências → base de horas do índice (só entra se o dia ainda não tiver base)
  function lerApdata(ws, faixa, cab, res) {
    const achar = (...n) => { for (const x of n) { const k = cab.cols.find((y) => y.n === x); if (k) return k.c; } return null; };
    const c = { f: achar('id folha'), fn: achar('folha'), p: achar('id contratado'), nome: achar('nome'), d: achar('data/hora', 'data'),
      prev: achar('hrsprevistas'), med: achar('hrsmedicas'), abo: achar('hrsabonadas'), inj: achar('hrsinjustificadas') };
    const num = (col, r) => (col === null ? 0 : Math.round(valorHoras(celula(ws, r, col)) * 100) / 100);
    const st = res.apdata = { previstas: 0, medicas: 0, abonadas: 0, injustificadas: 0, faltasDia: 0, atrasos: 0, diasAtestado: 0 };
    for (let r = cab.r + 1; r <= faixa.e.r; r++) {
      const idFolha = inteiro(celula(ws, r, c.f)), idContr = inteiro(celula(ws, r, c.p)), data = valorData(celula(ws, r, c.d));
      if (!idFolha || !idContr || !data) { if (idFolha) res.linhasInvalidas++; continue; }
      res.linhasLidas++;
      const folha = c.fn !== null ? texto(celula(ws, r, c.fn)) : null, nome = c.nome !== null ? texto(celula(ws, r, c.nome)) : null;
      const prev = num(c.prev, r), med = num(c.med, r), abo = num(c.abo, r), inj = num(c.inj, r);
      st.previstas += prev; st.medicas += med; st.abonadas += abo; st.injustificadas += inj;
      if (!res.periodo.ini || data < res.periodo.ini) res.periodo.ini = data;
      if (!res.periodo.fim || data > res.periodo.fim) res.periodo.fim = data;
      const base = { id_folha: idFolha, folha, id_contratado: idContr, nome, data };
      if (med > 0) {
        st.diasAtestado++;
        res._mapa[`${idFolha}|${idContr}|${data}|DIA`] = { ...base, chave: `${idFolha}|${idContr}|${data}|DIA`, categoria: 'Atestado médico', evento: 'Horas médicas (APDATA x SIG)', justificativa: null, horas: med };
      }
      if (inj > 0) {
        if (prev > 0 && inj >= prev - 0.05 && med === 0) {
          st.faltasDia++;
          res.complementares.push({ ...base, chave: `${idFolha}|${idContr}|${data}|DIA`, categoria: 'Falta injustificada', evento: 'Horas injustificadas – dia inteiro (APDATA x SIG)', horas: inj });
        } else {
          st.atrasos++;
          res._mapa[`${idFolha}|${idContr}|${data}|ATRASO`] = { ...base, chave: `${idFolha}|${idContr}|${data}|ATRASO`, categoria: 'Atraso', evento: 'Horas injustificadas – atraso/saída (APDATA x SIG)', justificativa: null, horas: inj };
        }
      }
      if (prev > 0) {
        const trab = Math.max(0, Math.round((prev - med - inj - abo) * 100) / 100);
        res.horasComplementares.push({ ...base, horas_trabalhadas: trab, horas_efetivas: trab });
      }
    }
  }

  // ------------------------------------------------ Manserv Med (atestados digitais)
  const PRIORIDADE_STATUS = (s) => {
    const n = U.norm(s);
    if (n.includes('abonado') && !n.includes('nao abonado')) return 0;
    if (/em processamento|em analise/.test(n)) return 9;
    return 1;
  };
  function lerMed(ws, faixa, cab, res) {
    const col = (n, ordem = 0) => { const k = cab.cols.filter((y) => y.n === n); return k[ordem] ? k[ordem].c : null; };
    const v = (n, r, o) => { const c0 = col(n, o); return c0 === null ? null : texto(celula(ws, r, c0)); };
    const d = (n, r) => { const c0 = col(n); return c0 === null ? null : valorData(celula(ws, r, c0)); };
    const cid = (x) => { if (!x) return null; const t = String(x).toUpperCase().replace(/\s+/g, '').trim(); return /^[A-Z]\d{2}(\.?\d{1,2})?$/.test(t) ? t : null; };
    const dias = (x) => { if (x === null || x === undefined || x === '') return null; const n = parseFloat(String(x).replace(',', '.')); return isNaN(n) ? null : n; };
    const mapa = {};
    for (let r = cab.r + 1; r <= faixa.e.r; r++) {
      let cpf = v('cpf', r); const status = v('status', r); if (!cpf || !status) continue;
      cpf = String(cpf).replace(/\D/g, '').padStart(11, '0');
      const ut = String((celula(ws, r, col('numero ut')) || {}).v ?? '').replace(/\D/g, '');
      const idFolha = ut.length >= 6 ? parseInt(ut.slice(-8), 10) : null;
      if (!idFolha) { res.linhasInvalidas++; continue; }
      res.linhasLidas++;
      const envio = d('data de envio', r);
      const consulta = d('data da consulta', r) || d('data da consulta (ajuste)', r) || d('data da consulta (usuario)', r) || d('data da consulta (leitura automatica)', r);
      const termino = d('data de termino', r);
      const medLido = v('medico (leitura automatica)', r), crmLido = v('crm (leitura automatica)', r), cidLido = v('cid (leitura automatica)', r);
      const verif = (() => { const c0 = col('data da verificacao'); if (c0 === null) return null; const cel = celula(ws, r, c0); if (!cel || cel.v === null || cel.v === '') return null;
        if (cel.t === 'n') { const p = XLSX.SSF.parse_date_code(cel.v); return `${U.isoData(p.y, p.m, p.d)}T${U.pad(p.H)}:${U.pad(p.M)}:${U.pad(Math.floor(p.S))}-03:00`; }
        const m = String(cel.v).match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{2}):(\d{2})(?::(\d{2}))?/); return m ? `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6] || '00'}-03:00` : null; })();
      const reg = {
        cpf, paciente: v('paciente', r), id_folha: idFolha, nome_ut: v('nome da ut', r), data_envio: envio, data_consulta: consulta, data_termino: termino, status,
        cid: cid(v('cid (ajuste)', r)) || cid(v('cid (usuario)', r)) || cid(cidLido),
        medico: v('medico (ajuste)', r) || medLido, crm: v('crm (ajuste)', r) || v('crm (usuario)', r) || crmLido,
        dias_afastamento: dias(v('dias afastamento (ajuste)', r)) ?? dias(v('dias afastamento (usuario)', r)) ?? dias(v('dias afastamento (leitura automatica)', r)),
        tipo_documento: v('sus (ajuste)', r) || v('sus (usuario)', r) || v('sus (leitura automatica)', r),
        auditoria: v('auditoria', r), verificado_por: v('usuario que realizou a verificacao', r), data_verificacao: verif, qtd_envios: 1
      };
      reg.chave = [cpf, envio, consulta, termino, U.norm(medLido), String(crmLido || '').replace(/\D/g, ''), U.norm(cidLido)].join('|');
      if (!res.periodo.ini || (envio && envio < res.periodo.ini)) res.periodo.ini = envio;
      if (!res.periodo.fim || (envio && envio > res.periodo.fim)) res.periodo.fim = envio;
      const atual = mapa[reg.chave];
      if (!atual) { mapa[reg.chave] = reg; continue; }
      // mesmo atestado enviado de novo, com a mesma leitura: soma o envio e fica com o status mais conclusivo
      res.duplicadas++;
      atual.qtd_envios++;
      if (PRIORIDADE_STATUS(reg.status) < PRIORIDADE_STATUS(atual.status) || (reg.data_verificacao && (!atual.data_verificacao || reg.data_verificacao > atual.data_verificacao) && PRIORIDADE_STATUS(reg.status) <= PRIORIDADE_STATUS(atual.status))) {
        Object.assign(atual, { ...reg, qtd_envios: atual.qtd_envios });
      }
    }
    res.atestados = Object.values(mapa);
    res.porStatus = {};
    for (const a of res.atestados) res.porStatus[a.status] = (res.porStatus[a.status] || 0) + 1;
  }

  async function analisar(arquivo) {
    const buf = await arquivo.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellNF: true, cellDates: false, dense: false });
    const res = { arquivo: arquivo.name, tipo: null, avisos: [], linhasLidas: 0, linhasInvalidas: 0, duplicadas: 0, ignorados: {},
      periodo: { ini: null, fim: null }, ocorrencias: [], horas: [], uts: [], atestados: [], complementares: [], horasComplementares: [], _mapa: {}, _horas: {} };
    for (const aba of wb.SheetNames) {
      const ws = wb.Sheets[aba]; if (!ws || !ws['!ref']) continue;
      const faixa = XLSX.utils.decode_range(ws['!ref']);
      const cab = acharCabecalho(ws, faixa); if (!cab) continue;
      res._aba = aba;
      if (cab.tipo === 'ponto') { lerPonto(ws, faixa, cab, res); res.tipo = res.tipo || 'ponto'; res.fonte = res.fonte || cab.fonte; }
      else if (cab.tipo === 'uts' && !res.uts.length) { lerUTs(ws, faixa, cab, res); res.tipo = res.tipo || 'uts'; }
      else if (cab.tipo === 'apdata') { lerApdata(ws, faixa, cab, res); res.tipo = res.tipo || 'apdata'; res.fonte = 'apdata_x_sig'; }
      else if (cab.tipo === 'med') { lerMed(ws, faixa, cab, res); res.tipo = res.tipo || 'med'; }
    }
    res.ocorrencias = Object.values(res._mapa);
    res.horas = Object.values(res._horas).map((h) => ({ ...h, horas_trabalhadas: Math.round(h.horas_trabalhadas * 100) / 100, horas_efetivas: Math.round(h.horas_efetivas * 100) / 100 }));
    delete res._mapa; delete res._horas; delete res._aba;
    if (!res.tipo) res.avisos.push('Formato não reconhecido. Envie o relatório de ocorrências de ponto, o "Absenteísmo APDATA x SIG", o "Manserv Med" ou a planilha de Relação de UTs.');
    // resumo
    res.porCategoria = {};
    for (const o of [...res.ocorrencias, ...res.complementares]) { const p = res.porCategoria[o.categoria] || (res.porCategoria[o.categoria] = { n: 0, h: 0 }); p.n++; p.h += o.horas; }
    res.qtdUTs = new Set([...res.ocorrencias, ...res.horas, ...res.horasComplementares, ...res.atestados].map((x) => x.id_folha)).size;
    res.qtdColab = new Set([...res.ocorrencias, ...res.horas, ...res.horasComplementares].map((x) => x.id_contratado)).size;
    return res;
  }

  window.Parser = { analisar, classificar };
})();
