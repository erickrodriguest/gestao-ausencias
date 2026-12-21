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
      if (tem('id folha') && (tem('id contratado') || tem('nome'))) return { r, cols, tipo: 'ponto' };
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

  async function analisar(arquivo) {
    const buf = await arquivo.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array', cellNF: true, cellDates: false, dense: false });
    const res = { arquivo: arquivo.name, tipo: null, avisos: [], linhasLidas: 0, linhasInvalidas: 0, duplicadas: 0, ignorados: {},
      periodo: { ini: null, fim: null }, ocorrencias: [], horas: [], uts: [], _mapa: {}, _horas: {} };
    for (const aba of wb.SheetNames) {
      const ws = wb.Sheets[aba]; if (!ws || !ws['!ref']) continue;
      const faixa = XLSX.utils.decode_range(ws['!ref']);
      const cab = acharCabecalho(ws, faixa); if (!cab) continue;
      res._aba = aba;
      if (cab.tipo === 'ponto') { lerPonto(ws, faixa, cab, res); res.tipo = res.tipo || 'ponto'; }
      else if (cab.tipo === 'uts' && !res.uts.length) { lerUTs(ws, faixa, cab, res); res.tipo = res.tipo || 'uts'; }
    }
    res.ocorrencias = Object.values(res._mapa);
    res.horas = Object.values(res._horas).map((h) => ({ ...h, horas_trabalhadas: Math.round(h.horas_trabalhadas * 100) / 100, horas_efetivas: Math.round(h.horas_efetivas * 100) / 100 }));
    delete res._mapa; delete res._horas; delete res._aba;
    if (!res.tipo) res.avisos.push('Formato não reconhecido. Envie o relatório de ocorrências de ponto (com as colunas Id Folha, Id Contratado, Data e Evento) ou a planilha de Relação de UTs.');
    // resumo
    res.porCategoria = {};
    for (const o of res.ocorrencias) { const p = res.porCategoria[o.categoria] || (res.porCategoria[o.categoria] = { n: 0, h: 0 }); p.n++; p.h += o.horas; }
    res.qtdUTs = new Set([...res.ocorrencias, ...res.horas].map((x) => x.id_folha)).size;
    res.qtdColab = new Set([...res.ocorrencias, ...res.horas].map((x) => x.id_contratado)).size;
    return res;
  }

  window.Parser = { analisar, classificar };
})();
