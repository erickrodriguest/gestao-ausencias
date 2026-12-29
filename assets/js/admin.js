// =====================================================================
// Área do administrador
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const LOTE_OC = 500, LOTE_H = 2000;

  // ------------------------------------------------------------ importar
  let analises = [];
  function importar() {
    analises = [];
    $('conteudo').innerHTML = `
      <section class="grade g-21">
        <div class="card">
          <div class="card-topo"><div><h3>Enviar relatórios</h3><div class="ajuda">Arquivos .xlsx, .xls ou .csv · vários de uma vez</div></div></div>
          <label class="drop" id="drop" for="arq">${U.SVG.up}<strong>Arraste os relatórios aqui ou clique para selecionar</strong><span>O sistema identifica o formato, classifica as ausências e mostra um resumo antes de gravar.</span></label>
          <input id="arq" type="file" accept=".xlsx,.xls,.xlsm,.csv" multiple class="sr-only">
          <div class="arquivos" id="lista"></div>
          <div id="resImport"></div>
          <div id="barraImp" class="hidden" style="margin-top:12px;display:flex;gap:10px;align-items:center;justify-content:flex-end">
            <span id="resumoImp" style="font-weight:300;color:#5b5b5b;margin-right:auto"></span>
            <button class="btn btn-linha" id="btnCancelar" type="button">Cancelar</button>
            <button class="btn btn-primario" id="btnImportar" type="button">Confirmar importação</button>
          </div>
        </div>
        <div class="card">
          <div class="card-topo"><div><h3>Como funciona</h3></div></div>
          <ol class="passos">
            <li><b>Ocorrências de ponto</b> (ex.: "Resumo Ocorrências Contrat/Data/Just" ou "Falta e Débito BH"): cada linha vira uma ausência classificada como falta injustificada, falta compensada (BH), atestado médico, atraso, saída antecipada ou outras.</li>
            <li><b>Medidas disciplinares</b>: ao confirmar a importação, cada colaborador com falta injustificada na competência gera uma notificação para o coordenador da UT, que recebe o aviso por e-mail.</li>
            <li><b>Horas trabalhadas</b> (eventos "Horas Trabalhadas"/"Horas Efetivas Trabalhadas"): servem de base para o índice de absenteísmo.</li>
            <li><b>Absenteísmo APDATA x SIG</b>: traz por dia as horas médicas (atestados), as injustificadas (atrasos, saídas e faltas) e as previstas (base do índice).</li>
            <li><b>Manserv Med</b>: atestados enviados pelo aplicativo, com status, CID e dias de afastamento. Alimenta a área <a href="#atestados">Atestados</a>.</li>
            <li><b>Relação de UTs</b>: atualize em <a href="#acessos">Usuários e UTs</a>.</li>
            <li><b>Nada é excluído.</b> Se um registro (colaborador + data + tipo) já existir, ele é <b>atualizado</b> e a versão anterior fica guardada no histórico. Registros novos são incluídos.</li>
            <li>A competência segue o período de ponto do dia ${APP_CONFIG.DIA_INICIO_COMPETENCIA} ao dia ${APP_CONFIG.DIA_INICIO_COMPETENCIA - 1}.</li>
            <li><b>Índice de absenteísmo:</b> para cada competência, importe <b>as ausências e as horas trabalhadas</b> do mesmo período. Confira a tabela abaixo.</li>
          </ol>
        </div>
      </section>
      <section class="card" id="cobertura"></section>
      <section class="card" id="relacaoColab"></section>`;
    cobertura();
    relacaoColab();
    const drop = $('drop'), inp = $('arq');
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('sobre'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('sobre'); }));
    drop.addEventListener('drop', (e) => processar([...e.dataTransfer.files]));
    inp.addEventListener('change', () => { processar([...inp.files]); inp.value = ''; });
    $('btnCancelar').onclick = () => importar();
    $('btnImportar').onclick = gravar;
  }

  // Situação de cada competência: tem ausências? tem horas trabalhadas? índice
  function cobertura() {
    const el = $('cobertura'); if (!el) return;
    const comps = [...new Set([...App.oc.map((o) => o.competencia), ...App.hb.map((h) => h.competencia)])].sort().reverse();
    if (!comps.length) { el.innerHTML = '<div class="card-topo"><div><h3>Situação das competências</h3><div class="ajuda">Nenhum dado importado ainda.</div></div></div>'; return; }
    const linhas = comps.map((c) => {
      const oc = App.oc.filter((o) => o.competencia === c), hb = App.hb.filter((h) => h.competencia === c);
      const A = Dashboard.agregar(oc, hb);
      const trab = hb.reduce((s, h) => s + h.horas_trabalhadas, 0);
      return `<tr><td><b>${U.rotuloCompLongo(c)}</b><br><small style="color:#8a8a8a">${U.periodoComp(c)}</small></td>
        <td class="num ${oc.length ? 'ok' : 'falta'}">${oc.length ? `${U.n0(oc.length)} · ${U.horas(A.totalH)}` : '✗ não importadas'}</td>
        <td class="num ${trab ? 'ok' : 'falta'}">${trab ? `${U.n0(new Set(hb.map((h) => h.id_contratado)).size)} colab. · ${U.n0(trab)} h` : '✗ não importadas'}</td>
        <td class="num">${A.indice === null ? '–' : U.pct(A.indice)}</td>
        <td>${oc.length && trab ? '✓ Completa' : !trab ? '<b style="color:#9c3022">Falta o relatório de horas trabalhadas</b>' : '<b style="color:#9c3022">Falta o relatório de ocorrências</b>'}</td></tr>`;
    }).join('');
    el.innerHTML = `<div class="card-topo"><div><h3>Situação das competências</h3><div class="ajuda">O índice de absenteísmo só é calculado quando a competência tem ausências <b>e</b> horas trabalhadas importadas.</div></div></div>
      <div class="tabela-wrap" style="max-height:none"><table class="t cobertura"><thead><tr><th>Competência</th><th class="num">Ausências</th><th class="num">Horas trabalhadas</th><th class="num">Índice</th><th>Situação</th></tr></thead><tbody>${linhas}</tbody></table></div>`;
  }

  // ------------------------------------------------ relação de colaboradores (Fluig)
  // Aceita o arquivo único da relação (.xlsx com todas as colunas) ou o .csv enxuto do sistema.
  // Só RE, nome, cargo, UT, situação, admissão e demissão saem do navegador; CPF, salário e endereço nunca.
  async function relacaoColab() {
    const el = $('relacaoColab'); if (!el) return;
    let st = null; try { st = await DB.relacaoStatus(); } catch (e) { console.warn(e); }
    const u = st && st.ultima;
    const nomeUT = (id) => { const x = (App.uts || []).find((u) => String(u.id_folha) === String(id)); return x ? x.nome || id : id; };
    const fmt = (iso) => iso ? new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : '–';
    const tr = (st && st.transferencias || []).slice(0, 10).map((t) => `<tr><td>${U.esc(t.nome)}</td><td>${U.esc(nomeUT(t.de_id_folha))}</td><td>${U.esc(nomeUT(t.para_id_folha))}</td><td>${fmt(t.detectado_em)}</td></tr>`).join('');
    el.innerHTML = `<div class="card-topo"><div><h3>Relação de Colaboradores (Fluig)</h3>
        <div class="ajuda">Completa os nomes cortados do ponto e registra transferências de UT. Atualizada toda segunda pela automação; também pode ser enviada aqui.</div></div>
        <div class="ferr"><label class="btn btn-escuro btn-peq" for="arqRel" style="cursor:pointer">Enviar relação</label><input type="file" id="arqRel" accept=".xlsx,.csv" class="sr-only"></div></div>
      <div id="relMsg" style="font-weight:300;color:#5b5b5b">${u ? `Última carga: <b>${fmt(u.finalizado_em)}</b> · ${U.n0(u.linhas)} colaboradores · ${U.n0(u.novos)} novos · ${U.n0(u.transferidos)} transferências · ${U.n0(u.desligados)} fora da relação · ${U.n0(u.nomes_corrigidos)} nomes completados` : 'Nenhuma carga feita ainda.'}</div>
      ${tr ? `<div class="tabela-wrap" style="margin-top:10px"><table class="t"><thead><tr><th>Transferências recentes</th><th>De</th><th>Para</th><th>Detectada em</th></tr></thead><tbody>${tr}</tbody></table></div>` : ''}`;
    const inp = $('arqRel');
    inp.addEventListener('change', async () => { const f = inp.files[0]; inp.value = ''; if (f) await enviarRelacao(f); });
  }

  async function lerRelacao(f) {
    const norm = (s) => String(s == null ? '' : s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().trim();
    let linhas = [];
    if (/\.csv$/i.test(f.name)) {
      const txt = (await f.text()).replace(/^\ufeff/, '');
      const [cab, ...resto] = txt.split(/\r?\n/).filter(Boolean);
      const h = cab.split(';').map((x) => x.trim().toLowerCase());
      linhas = resto.map((l) => { const v = l.split(';'); return Object.fromEntries(h.map((k, i) => [k, (v[i] || '').trim()])); });
      if (!h.includes('id_contratado') || !h.includes('nome')) throw new Error('O .csv não é o arquivo do sistema (faltam as colunas id_contratado e nome).');
      return linhas.map((x) => ({ id_contratado: x.id_contratado, coligada: x.coligada, re: x.re, nome: x.nome, cod_secao: x.cod_secao, situacao: x.situacao, admissao: x.admissao, demissao: x.demissao, funcao: x.funcao || '' }));
    }
    const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' });
    const ws = wb.Sheets[wb.SheetNames[0]];
    const m = XLSX.utils.sheet_to_json(ws, { header: 1, raw: false, defval: '' });
    const iCab = m.findIndex((r) => r.map(norm).includes('RE') && r.map(norm).includes('COD SECAO'));
    if (iCab < 0) throw new Error('Não encontrei as colunas RE e COD SECAO. Envie o arquivo da Relação de Colaboradores.');
    const cab = m[iCab].map(norm), col = (n) => cab.indexOf(n);
    const c = { col: col('CODIGO COLIGADA'), re: col('RE'), nome: col('FUNCIONARIO'), sec: col('COD SECAO'), sit: col('SITUACAO'), adm: col('ADMISSAO'), dem: col('DEMISSAO'), fun: col('FUNCAO') };
    if (c.col < 0 || c.nome < 0) throw new Error('Faltam as colunas CODIGO COLIGADA ou FUNCIONÁRIO.');
    return m.slice(iCab + 1).filter((r) => String(r[c.re]).trim() && String(r[c.nome]).trim()).map((r) => {
      const re = String(r[c.re]).replace(/\D/g, '').padStart(6, '0'), cl = String(r[c.col]).replace(/\D/g, '');
      return { id_contratado: cl + re, coligada: cl, re, nome: String(r[c.nome]).trim(), cod_secao: String(r[c.sec] || '').trim(),
        situacao: c.sit >= 0 ? String(r[c.sit]).trim() : '', admissao: c.adm >= 0 ? String(r[c.adm]).slice(0, 10) : '', demissao: c.dem >= 0 ? String(r[c.dem]).slice(0, 10) : '', funcao: c.fun >= 0 ? String(r[c.fun]).trim() : '' };
    });
  }

  async function enviarRelacao(f) {
    const msg = $('relMsg');
    try {
      msg.innerHTML = `Lendo <b>${U.esc(f.name)}</b>…`;
      const linhas = await lerRelacao(f);
      if (linhas.length < 50) throw new Error(`O arquivo tem só ${linhas.length} colaboradores. Confira se é a relação completa.`);
      const carga = await DB.relacaoIniciar();
      for (let i = 0; i < linhas.length; i += 500) {
        msg.innerHTML = `Gravando… ${U.n0(Math.min(i + 500, linhas.length))} de ${U.n0(linhas.length)}`;
        await DB.relacaoLote(carga, linhas.slice(i, i + 500));
      }
      msg.innerHTML = 'Completando nomes e conferindo transferências…';
      const r = await DB.relacaoFinalizar(carga);
      U.toast(`Relação atualizada: ${U.n0(r.linhas)} colaboradores, ${U.n0(r.nomes_corrigidos)} nomes completados, ${U.n0(r.transferidos)} transferências.`);
      document.body.dataset.relacaoOk = String(r.linhas);
      await relacaoColab();
    } catch (e) {
      console.error(e);
      msg.innerHTML = `<span class="msg msg-erro" style="display:inline-block">Não foi possível atualizar: ${U.esc(e.message || e)}</span>`;
      document.body.dataset.relacaoErro = String(e.message || e);
    }
  }

  async function processar(arquivos) {
    const lista = $('lista');
    for (const f of arquivos) {
      const el = document.createElement('div'); el.className = 'arq';
      el.innerHTML = `<div class="nome"><span>${U.esc(f.name)}</span><span style="font-weight:300">analisando…</span></div>`;
      lista.appendChild(el);
      try {
        const r = await Parser.analisar(f);
        r._el = el; analises.push(r);
      } catch (e) {
        console.error(e);
        el.innerHTML = `<div class="nome"><span>${U.esc(f.name)}</span></div><div class="msg msg-erro" style="margin:8px 0 0">Não foi possível ler o arquivo: ${U.esc(e.message)}</div>`;
      }
    }
    // mostra as análises só depois de ler o lote inteiro (o aviso de horas considera todos os arquivos)
    analises.filter((a) => !a._feito && a._el && a.tipo !== undefined).forEach(mostrarAnalise);
    atualizarBarra();
  }

  function mostrarAnalise(r) {
    const tipo = r.tipo === 'apdata' ? 'Absenteísmo APDATA x SIG' : r.tipo === 'med' ? 'Atestados Manserv Med' : r.tipo === 'uts' ? 'Relação de UTs' : r.tipo === 'ponto' ? (r.ocorrencias.length && r.horas.length ? 'Ocorrências + horas trabalhadas' : r.ocorrencias.length ? 'Ocorrências de ponto' : 'Horas trabalhadas') : 'Não reconhecido';
    const cats = Object.entries(r.porCategoria).map(([c, v]) => `<span class="tag"><i style="background:${U.corCat(c)}"></i>${U.esc(c)}: ${v.n} · ${U.n1(v.h)} h</span>`).join('');
    const ign = Object.entries(r.ignorados);
    r._el.innerHTML = `
      <div class="nome"><span>${U.esc(r.arquivo)}</span><span class="tag">${tipo}</span></div>
      ${r.avisos.map((a) => `<div class="msg msg-erro" style="margin:8px 0 0">${U.esc(a)}</div>`).join('')}
      ${r.tipo === 'ponto' ? `
      <div class="det">
        <div><b>${U.n0(r.linhasLidas)}</b><small>linhas lidas</small></div>
        <div><b>${U.n0(r.ocorrencias.length)}</b><small>ausências identificadas</small></div>
        <div><b>${U.n0(r.horas.length)}</b><small>dias com horas trabalhadas</small></div>
        <div><b>${U.n0(r.qtdColab)}</b><small>colaboradores</small></div>
        <div><b>${U.n0(r.qtdUTs)}</b><small>UTs</small></div>
        <div class="per"><b style="font-size:16px;padding-top:4px">${U.dataBR(r.periodo.ini)} a ${U.dataBR(r.periodo.fim)}</b><small>período</small></div>
      </div>
      <div style="margin-top:8px">${cats}</div>
      ${ign.length ? `<details style="margin-top:6px;font-size:12px;color:#5b5b5b"><summary>${ign.reduce((s, [, n]) => s + n, 0)} linha(s) de outros eventos não considerados como ausência</summary>${ign.map(([e, n]) => `<span class="tag">${U.esc(e)}: ${n}</span>`).join('')}</details>` : ''}
      ${(() => {
        if (!r.ocorrencias.length || r.horas.length) return '';
        const comps = [...new Set(r.ocorrencias.map((o) => U.competencia(o.data)))];
        const sem = comps.filter((c) => !App.hb.some((h) => h.competencia === c && h.horas_trabalhadas > 0) && !analises.some((x) => [...x.horas, ...(x.horasComplementares || [])].some((h) => U.competencia(h.data) === c)));
        return sem.length ? `<div class="msg msg-info" style="margin:8px 0 0">Este arquivo não traz <b>horas trabalhadas</b>. Para calcular o índice de absenteísmo de <b>${sem.map(U.rotuloCompLongo).join(', ')}</b>, importe também o relatório de horas trabalhadas do mesmo período (como o "Resumo Ocorrências… Excel 2").</div>` : '';
      })()}
      ${r.duplicadas ? `<div class="dica" style="margin-top:4px">${r.duplicadas} linha(s) repetidas no arquivo (mesmo colaborador, dia e tipo) foram somadas.</div>` : ''}` : ''}
      ${r.tipo === 'apdata' ? `
      <div class="det">
        <div><b>${U.n0(r.linhasLidas)}</b><small>dias de colaboradores</small></div>
        <div><b>${U.n1(r.apdata.medicas)}</b><small>horas de atestado médico (${U.n0(r.apdata.diasAtestado)} dias)</small></div>
        <div><b>${U.n1(r.apdata.injustificadas)}</b><small>horas injustificadas</small></div>
        <div><b>${U.n0(r.apdata.atrasos)}</b><small>atrasos/saídas (parciais)</small></div>
        <div><b>${U.n0(r.apdata.faltasDia)}</b><small>faltas de dia inteiro</small></div>
        <div><b>${U.n0(r.apdata.previstas)}</b><small>horas previstas (base do índice)</small></div>
        <div class="per"><b style="font-size:16px;padding-top:4px">${U.dataBR(r.periodo.ini)} a ${U.dataBR(r.periodo.fim)}</b><small>período · ${U.n0(r.qtdColab)} colaboradores em ${U.n0(r.qtdUTs)} UTs</small></div>
      </div>
      <div style="margin-top:8px">${cats}</div>
      <div class="dica" style="margin-top:6px">Atestados e atrasos <b>atualizam</b> o registro do dia. Faltas de dia inteiro e horas previstas só <b>complementam</b> o que ainda não existe, sem substituir o que veio dos outros relatórios.</div>` : ''}
      ${r.tipo === 'med' ? `
      <div class="det">
        <div><b>${U.n0(r.linhasLidas)}</b><small>envios no arquivo</small></div>
        <div><b>${U.n0(r.atestados.length)}</b><small>atestados distintos</small></div>
        <div><b>${U.n0(r.duplicadas)}</b><small>reenvios idênticos agrupados</small></div>
        <div><b>${U.n0(new Set(r.atestados.map((a) => a.cpf)).size)}</b><small>colaboradores</small></div>
        <div><b>${U.n0(r.qtdUTs)}</b><small>UTs</small></div>
        <div class="per"><b style="font-size:16px;padding-top:4px">${U.dataBR(r.periodo.ini)} a ${U.dataBR(r.periodo.fim)}</b><small>período de envio</small></div>
      </div>
      <div style="margin-top:8px">${Object.entries(r.porStatus || {}).sort((a, b) => b[1] - a[1]).map(([st, n]) => `<span class="tag">${U.esc(st)}: ${n}</span>`).join('')}</div>` : ''}
      ${r.tipo === 'uts' ? `<div class="det"><div><b>${r.uts.length}</b><small>UTs na planilha</small></div></div><div class="dica" style="margin-top:6px">Os vínculos de acesso serão recalculados pelos nomes de GEOP e COORDENADOR.</div>` : ''}
      <div class="progresso hidden"><i></i></div><div class="resultado"></div>`;
  }

  function atualizarBarra() {
    const validas = analises.filter((a) => a.tipo && !a._feito);
    $('barraImp').classList.toggle('hidden', !validas.length);
    $('barraImp').style.display = validas.length ? 'flex' : 'none';
    const oc = validas.reduce((s, a) => s + a.ocorrencias.length + (a.complementares || []).length, 0), h = validas.reduce((s, a) => s + a.horas.length + (a.horasComplementares || []).length, 0), ut = validas.reduce((s, a) => s + a.uts.length, 0);
    const at = validas.reduce((s, a) => s + (a.atestados || []).length, 0);
    $('resumoImp').textContent = `${validas.length} arquivo(s): ${U.n0(oc)} ausências, ${U.n0(h)} dias de horas${at ? ', ' + U.n0(at) + ' atestados' : ''}${ut ? ', ' + ut + ' UTs' : ''}`;
  }

  // Depois de todos os lotes: faltas que sumiram do relatório (marcação regularizada) saem do sistema
  async function regularizar(id, a) {
    const uts = [...new Set([...(a.ocorrencias || []), ...(a.horas || []), ...(a.complementares || []), ...(a.horasComplementares || [])].map((x) => Number(x.id_folha)).filter(Boolean))];
    try {
      const r = await DB.finalizarImportacao(id, uts);
      return r && r.faltas_regularizadas ? `Marcação regularizada: <b>${r.faltas_regularizadas}</b> falta(s) retirada(s)${r.notificacoes_retiradas ? `, ${r.notificacoes_retiradas} notificação(ões) excluída(s)` : ''}${r.notificacoes_ajustadas ? `, ${r.notificacoes_ajustadas} ajustada(s)` : ''}.<br>` : '';
    } catch (e) { console.warn('Regularização não concluída', e); return '<span style="color:#9c3022">A conferência de marcações regularizadas não terminou. Importe o arquivo de novo para refazer.</span><br>'; }
  }

  async function gravar() {
    const btn = $('btnImportar'); btn.disabled = true; $('btnCancelar').disabled = true; btn.textContent = 'Importando…';
    let erro = false;
    for (const a of analises.filter((x) => x.tipo && !x._feito)) {
      const prog = a._el.querySelector('.progresso'), barra = prog.querySelector('i'), res = a._el.querySelector('.resultado');
      prog.classList.remove('hidden');
      try {
        if (a.tipo === 'med') {
          const id = await DB.criarImportacao({ arquivo: a.arquivo, tipo: 'atestados_med', linhas: a.linhasLidas, periodo_ini: a.periodo.ini, periodo_fim: a.periodo.fim });
          const soma = { inseridas: 0, atualizadas: 0, sem_alteracao: 0 };
          for (let i = 0; i < a.atestados.length; i += 300) {
            const r = await DB.importarAtestados(id, a.atestados.slice(i, i + 300));
            soma.inseridas += r.inseridas; soma.atualizadas += r.atualizadas; soma.sem_alteracao += r.sem_alteracao;
            barra.style.width = (Math.min(i + 300, a.atestados.length) / a.atestados.length * 100) + '%';
          }
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">Atestados: <b>${soma.inseridas}</b> incluído(s), <b>${soma.atualizadas}</b> atualizado(s), ${soma.sem_alteracao} sem alteração. Veja em <a href="#atestados">Atestados</a>.</div>`;
        } else if (a.tipo === 'apdata') {
          const id = await DB.criarImportacao({ arquivo: a.arquivo, tipo: 'apdata_x_sig', fonte: 'apdata_x_sig', linhas: a.linhasLidas, periodo_ini: a.periodo.ini, periodo_fim: a.periodo.fim });
          const total = a.ocorrencias.length + a.complementares.length + a.horasComplementares.length; let feito = 0;
          const passo = () => { barra.style.width = (feito / total * 100) + '%'; };
          const s1 = { inseridas: 0, atualizadas: 0, sem_alteracao: 0 }, s2 = { ...s1 }, s3 = { ...s1 };
          const somar = (t, r) => { t.inseridas += r.inseridas; t.atualizadas += r.atualizadas; t.sem_alteracao += r.sem_alteracao; };
          for (let i = 0; i < a.ocorrencias.length; i += LOTE_OC) { const l = a.ocorrencias.slice(i, i + LOTE_OC); somar(s1, await DB.importarOcorrencias(id, l)); feito += l.length; passo(); }
          for (let i = 0; i < a.complementares.length; i += LOTE_OC) { const l = a.complementares.slice(i, i + LOTE_OC); somar(s2, await DB.complementarOcorrencias(id, l)); feito += l.length; passo(); }
          for (let i = 0; i < a.horasComplementares.length; i += LOTE_H) { const l = a.horasComplementares.slice(i, i + LOTE_H); somar(s3, await DB.complementarHoras(id, l)); feito += l.length; passo(); }
          const rg = await regularizar(id, a);
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">${rg}Atestados e atrasos: <b>${s1.inseridas}</b> incluído(s), <b>${s1.atualizadas}</b> atualizado(s), ${s1.sem_alteracao} sem alteração.
            Faltas de dia inteiro: <b>${s2.inseridas}</b> nova(s) (${s2.sem_alteracao} já existiam). Base de horas: <b>${s3.inseridas}</b> dia(s) incluído(s) (${s3.sem_alteracao} já existiam).</div>`;
        } else if (a.tipo === 'uts') {
          const r = await DB.importarUTs(a.uts);
          barra.style.width = '100%';
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">UTs: ${r.inseridas} nova(s), ${r.atualizadas} atualizada(s); ${r.novos_vinculos} novo(s) vínculo(s) de acesso.</div>`;
        } else {
          const total = a.ocorrencias.length + a.horas.length; let feito = 0;
          const tipo = a.ocorrencias.length && a.horas.length ? 'ocorrencias+horas' : a.ocorrencias.length ? 'ocorrencias' : 'horas_trabalhadas';
          const id = await DB.criarImportacao({ arquivo: a.arquivo, tipo, fonte: a.ocorrencias.length ? (a.fonte || null) : null, linhas: a.linhasLidas, periodo_ini: a.periodo.ini, periodo_fim: a.periodo.fim });
          const soma = { inseridas: 0, atualizadas: 0, sem_alteracao: 0 };
          const acum = (r) => { soma.inseridas += r.inseridas; soma.atualizadas += r.atualizadas; soma.sem_alteracao += r.sem_alteracao; };
          for (let i = 0; i < a.ocorrencias.length; i += LOTE_OC) {
            const lote = a.ocorrencias.slice(i, i + LOTE_OC);
            acum(await DB.importarOcorrencias(id, lote)); feito += lote.length; barra.style.width = (feito / total * 100) + '%';
          }
          const somaOc = { ...soma };
          for (let i = 0; i < a.horas.length; i += LOTE_H) {
            const lote = a.horas.slice(i, i + LOTE_H);
            acum(await DB.importarHoras(id, lote)); feito += lote.length; barra.style.width = (feito / total * 100) + '%';
          }
          const rg = a.ocorrencias.length ? await regularizar(id, a) : '';
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">${rg}${a.ocorrencias.length ? `Ausências: <b>${somaOc.inseridas}</b> incluída(s), <b>${somaOc.atualizadas}</b> atualizada(s), ${somaOc.sem_alteracao} sem alteração.` : ''}
            ${a.horas.length ? ` Horas trabalhadas: <b>${soma.inseridas - somaOc.inseridas}</b> dia(s) incluído(s), <b>${soma.atualizadas - somaOc.atualizadas}</b> atualizado(s).` : ''}</div>`;
        }
        a._feito = true;
      } catch (e) {
        console.error(e); erro = true;
        res.innerHTML = `<div class="msg msg-erro" style="margin:8px 0 0">Erro ao gravar: ${U.esc(e.message)}</div>`;
      }
    }
    btn.textContent = 'Confirmar importação'; btn.disabled = false; $('btnCancelar').disabled = false;
    atualizarBarra();
    await App.carregarDados();
    cobertura();
    if (window.Atestados) Atestados.atualizarBadge(true);
    // Medidas disciplinares: gera as notificações das faltas injustificadas e avisa os coordenadores
    let txtMed = '';
    try {
      const g = await DB.gerarMedidas(null);
      txtMed = ` ${g.novas} notificação(ões) de medida disciplinar gerada(s)${g.atualizadas ? `, ${g.atualizadas} atualizada(s)` : ''}.`;
      if (g.novas) {
        try { const r = await DB.avisarMedidas(); txtMed += r && r.enviados != null ? ` ${r.enviados} coordenador(es) avisado(s) por e-mail.` : ''; }
        catch (e) { console.warn('Aviso por e-mail não enviado', e); txtMed += ' (O aviso por e-mail será enviado no lembrete diário.)'; }
      }
      $('resImport') && ($('resImport').innerHTML = `<div class="msg msg-info" style="margin:10px 0 0">Medidas disciplinares:${txtMed} <a href="#medidas">Ver notificações</a></div>`);
      if (window.Medidas) Medidas.atualizarBadge();
    } catch (e) { console.warn('Geração de medidas indisponível', e); txtMed = ' (Medidas disciplinares: rode o 06_medidas_geop_desempenho.sql no Supabase.)'; }
    U.toast((erro ? 'Importação concluída com erros. Veja os detalhes.' : 'Importação concluída! Os dados já estão atualizados.') + txtMed, erro);
  }

  // ------------------------------------------------------------ usuários e UTs
  const tipoUsuario = (u) => App.tipoPerfil(u);
  const casaAlias = (t, aliases, admUT) => { const a = (aliases || []).map((x) => String(x).toUpperCase().trim()); const n = (v) => String(v || '').toUpperCase().trim(); return admUT ? a.includes(n(t.administrativo)) : a.includes(n(t.geop)) || a.includes(n(t.coordenador)); };

  async function acessos() {
    $('conteudo').innerHTML = '<div class="carregando"><div class="giro"></div>Carregando…</div>';
    const [usuarios, vinc, uts, contas, codigos] = await Promise.all([DB.usuarios(), DB.usuarioUts(), DB.uts(), DB.statusContas ? DB.statusContas().catch(() => []) : [],
      DB.codigosPendentes ? DB.codigosPendentes().catch(() => []) : []]);
    const codigoDe = (e) => codigos.find((c) => c.email === e && !c.usado_em && String(c.expira_em) > new Date().toISOString());
    const qtd = (e) => vinc.filter((v) => v.email === e && v.ativo).length;
    const conta = (e) => contas.find((c) => c.email === e);
    const geops = usuarios.filter((u) => u.perfil === 'usuario' && u.geop);
    const folhasDe = (e) => new Set(vinc.filter((v) => v.email === e && v.ativo).map((v) => Number(v.id_folha)));
    const geopsDe = (e) => { const f = folhasDe(e); return geops.map((g) => { const fg = folhasDe(g.email); return { g, n: [...f].filter((x) => fg.has(x)).length }; }).filter((x) => x.n); };
    const nomeDe = (e) => (usuarios.find((u) => u.email === e) || { nome: e }).nome;
    const situacaoConta = (u) => {
      const c = conta(u.email);
      if (!c || c.cadastrado === null || c.cadastrado === undefined) return '';
      if (!c.cadastrado) return codigoDe(u.email) ? `<span class="tag tag-cinza" title="Código gerado, aguardando o Primeiro acesso">código enviado · vale até ${U.dataBR(String(codigoDe(u.email).expira_em).slice(0, 10))}</span>` : '<span class="tag tag-cinza" title="Ainda não criou a senha em Primeiro acesso">sem primeiro acesso</span>';
      if (!c.confirmado) return `<span class="tag tag-alerta" title="Criou a senha mas não confirmou o e-mail">e-mail não confirmado</span> <button class="btn btn-linha btn-mini" type="button" data-confirmar="${U.esc(u.email)}">Liberar acesso</button>`;
      return '';
    };
    const semAcesso = usuarios.filter((u) => u.ativo && u.email !== App.perfil.email && conta(u.email) && conta(u.email).cadastrado === false);
    $('acoes').innerHTML = (semAcesso.length ? `<button class="btn btn-linha btn-peq" id="btnConvites" type="button" title="Envia por e-mail o código de primeiro acesso">Enviar convites por e-mail (${semAcesso.length})</button> ` : '')
      + '<button class="btn btn-primario btn-peq" id="btnNovo" type="button">+ Novo usuário</button>';
    $('conteudo').innerHTML = `
      <section class="card">
        <div class="card-topo"><div><h3>Usuários autorizados</h3><div class="ajuda">Somente estes e-mails conseguem criar senha no primeiro acesso. Para retirar o acesso temporariamente, desative; para remover de vez, use “Excluir” (fica registrado no histórico de exclusões).</div></div></div>
        <div class="tabela-wrap" style="max-height:none"><table class="t"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Acesso</th><th class="num">UTs</th><th>Situação</th><th></th></tr></thead><tbody>
        ${usuarios.map((u) => {
          const semUT = u.perfil === 'usuario' && !u.acesso_geral && !qtd(u.email);
          const gs = u.perfil === 'usuario' && !u.geop && !u.acesso_geral && !u.adm_ut ? geopsDe(u.email) : [];
          return `<tr${semUT && u.ativo ? ' class="linha-alerta"' : ''}><td style="font-weight:500">${U.esc(u.nome)}</td><td>${U.esc(u.email)}</td><td>${tipoUsuario(u)}</td>
          <td>${u.perfil === 'admin' ? '<span class="tag">Total</span>' : u.acesso_geral ? '<span class="tag">Todas as UTs</span>' : u.geop ? '<span class="tag">Carteira do GEOP</span>' : u.adm_ut ? '<span class="tag">Por UT · Medidas e Atestados</span>' : `<span class="tag">Por UT</span>${gs.map((x) => `<span class="tag tag-cinza" title="UTs deste coordenador na carteira do GEOP">GEOP ${U.esc(x.g.nome.split(' ')[0])}: ${x.n} UT${x.n > 1 ? 's' : ''}</span>`).join('')}`}${u.perfil === 'usuario' && !u.adm_ut && (u.gestor_planos || u.geop) ? '<span class="tag">Cria planos</span>' : ''}</td>
          <td class="num">${u.perfil === 'admin' || u.acesso_geral ? 'todas' : semUT ? '<b style="color:#c62828" title="Sem UT vinculada: este usuário entra mas não vê dados">0 ⚠</b>' : qtd(u.email)}</td>
          <td>${u.ativo ? 'Ativo' : '<span style="color:#c62828">Inativo</span>'} ${situacaoConta(u)}</td>
          <td style="text-align:right;white-space:nowrap">${u.email !== App.perfil.email && u.ativo ? `<button class="btn btn-linha btn-peq" data-codigo="${U.esc(u.email)}" type="button" title="Gera um código para o primeiro acesso ou para trocar a senha, sem depender de e-mail">Código de acesso</button> ` : ''}<button class="btn btn-linha btn-peq" data-edit="${U.esc(u.email)}" type="button">Editar</button>
            ${u.email !== App.perfil.email ? `<button class="btn btn-perigo btn-peq" data-excluir="${U.esc(u.email)}" type="button">Excluir</button>` : ''}</td></tr>`;
        }).join('')}
        </tbody></table></div>
        ${usuarios.some((u) => u.ativo && u.perfil === 'usuario' && !u.acesso_geral && !qtd(u.email)) ? '<div class="msg msg-erro" style="margin:10px 0 0">Há usuário(s) sem nenhuma UT vinculada (marcados com ⚠). Eles conseguem entrar, mas não veem dados. Clique em “Editar” e marque as UTs ou informe o nome dele como aparece na planilha de UTs.</div>' : ''}
      </section>
      <section class="card">
        <div class="card-topo"><div><h3>Unidades de Trabalho</h3><div class="ajuda">${uts.length} UTs · fonte: planilha "Relação UTs Gerencia CH e TL" e relatórios importados</div></div>
          <div class="ferr"><label class="btn btn-escuro btn-peq" for="arqUT" style="cursor:pointer">Atualizar relação de UTs</label><input type="file" id="arqUT" accept=".xlsx,.xls" class="sr-only"><button type="button" id="btnRecalc">Recalcular vínculos</button></div></div>
        <div id="resUT"></div>
        <div class="tabela-wrap"><table class="t"><thead><tr><th>Id Folha</th><th>UT</th><th>Status</th><th>GEOP</th><th>Coordenador</th><th>Adm UT</th><th>Usuários com acesso</th></tr></thead><tbody>
        ${uts.sort((a, b) => String(a.nome).localeCompare(String(b.nome))).map((t) => `<tr><td>${t.id_folha}</td><td style="font-weight:500">${U.esc(t.nome)}</td><td>${U.esc(t.status || '')}</td><td>${U.esc(t.geop || '')}</td><td>${U.esc(t.coordenador || '')}</td><td>${U.esc(t.administrativo || '')}</td>
          <td>${vinc.filter((v) => Number(v.id_folha) === Number(t.id_folha) && v.ativo).map((v) => `<span class="tag ${geops.some((g) => g.email === v.email) ? 'tag-geop' : ''}">${U.esc(nomeDe(v.email))}</span>`).join('') || '<span style="color:#8a8a8a;font-size:12px">somente administradores</span>'}</td></tr>`).join('')}
        </tbody></table></div>
      </section>`;
    $('btnNovo').onclick = () => editar(null, uts, vinc, geops);
    if ($('btnConvites')) $('btnConvites').onclick = () => convites(semAcesso);
    document.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => editar(usuarios.find((u) => u.email === b.dataset.edit), uts, vinc, geops));
    document.querySelectorAll('[data-excluir]').forEach((b) => b.onclick = () => excluir(usuarios.find((u) => u.email === b.dataset.excluir), qtd(b.dataset.excluir)));
    document.querySelectorAll('[data-codigo]').forEach((b) => b.onclick = () => mostrarCodigo(usuarios.find((u) => u.email === b.dataset.codigo)));
    document.querySelectorAll('[data-confirmar]').forEach((b) => b.onclick = async () => {
      try { await DB.confirmarEmail(b.dataset.confirmar); U.toast('Acesso liberado: o usuário já pode entrar com a senha que criou.'); acessos(); } catch (e) { U.toast(e.message, true); }
    });
    $('btnRecalc').onclick = async () => { try { const n = await DB.recalcularAcessos(); U.toast(n + ' novo(s) vínculo(s) criado(s).'); acessos(); } catch (e) { U.toast(e.message, true); } };
    $('arqUT').onchange = async (e) => {
      const f = e.target.files[0]; if (!f) return;
      $('resUT').innerHTML = '<div class="msg msg-info">Lendo planilha…</div>';
      try {
        const r = await Parser.analisar(f);
        if (!r.uts.length) throw new Error('Não encontrei a aba de UTs (colunas Código UT, Nome UT, GEOP, COORDENADOR).');
        const x = await DB.importarUTs(r.uts);
        U.toast(`UTs: ${x.inseridas} nova(s), ${x.atualizadas} atualizada(s), ${x.novos_vinculos} novo(s) vínculo(s).`);
        await App.carregarDados(); acessos();
      } catch (err) { $('resUT').innerHTML = `<div class="msg msg-erro">${U.esc(err.message)}</div>`; }
    };
  }

  // Código de acesso: libera o primeiro acesso (ou troca de senha) sem depender de e-mail
  async function mostrarCodigo(u, novo) {
    if (!u) return;
    let cod;
    try { cod = await DB.gerarCodigoAcesso(u.email); }
    catch (e) { U.toast(/function|gerar_codigo/i.test(e.message) ? 'Rode o arquivo 08_acesso_por_codigo.sql no Supabase para usar os códigos de acesso.' : e.message, true); return; }
    const site = location.href.replace(/app\.html.*$/, '');
    const texto = `Olá, ${String(u.nome).split(' ')[0]}! Seu acesso à Gestão de Ausências da Manserv está liberado.\n1) Abra ${site}primeiro-acesso.html\n2) Informe seu e-mail (${u.email}) e o código ${cod}\n3) Crie sua senha. O código vale 7 dias e só pode ser usado uma vez.`;
    Planos.dialogo({
      titulo: novo ? 'Usuário salvo · código de acesso' : 'Código de acesso',
      ok: 'Fechar', cancelar: 'Copiar mensagem',
      corpo: `<p style="font-size:13.5px;margin:0 0 6px">Envie este código para <b>${U.esc(u.nome)}</b> (Teams, WhatsApp ou e-mail). Com ele, a pessoa cria a senha em <b>Primeiro acesso</b> e entra na hora, sem e-mail de confirmação.</p>
        <div class="codigo-acesso" id="codTxt">${U.esc(cod)}</div>
        <textarea class="msg-copiar" id="codMsg" rows="5" readonly>${U.esc(texto)}</textarea>
        <p class="dica" style="margin:6px 0 0">Vale 7 dias e uma única vez. Gerar outro código cancela o anterior. Também serve para quem esqueceu a senha.</p>`,
      acao: async () => {}
    });
    const x = document.querySelector('.dlg [data-x]');
    if (x) x.onclick = async () => { try { await navigator.clipboard.writeText(texto); U.toast('Mensagem copiada.'); } catch (e) { document.getElementById('codMsg').select(); document.execCommand('copy'); U.toast('Mensagem copiada.'); } };
    acessos();
  }

  // Convites por e-mail em lote: código de primeiro acesso para quem ainda não entrou
  function convites(lista) {
    Planos.dialogo({
      titulo: 'Enviar convites por e-mail', ok: 'Enviar convites',
      corpo: `<p style="font-size:13.5px;margin:0 0 8px">Cada pessoa marcada recebe um e-mail com o endereço do sistema, o próprio e-mail e um <b>código de primeiro acesso</b> (vale 7 dias, uso único). Os e-mails saem pela conta do sistema em até 10 minutos.</p>
        <p class="dica" style="margin:0 0 8px">Gerar um convite cancela qualquer código enviado antes para a mesma pessoa.</p>
        <div class="lista-uts" style="max-height:300px">${lista.map((u) => `<label><input type="checkbox" value="${U.esc(u.email)}" checked><span>${U.esc(u.nome)}<br><small>${U.esc(u.email)} · ${U.esc(tipoUsuario(u))}</small></span></label>`).join('')}</div>`,
      acao: async () => {
        const emails = [...document.querySelectorAll('.dlg .lista-uts input:checked')].map((i) => i.value);
        if (!emails.length) throw new Error('Marque ao menos uma pessoa.');
        const n = await DB.enviarConvites(emails);
        U.toast(`${n} convite(s) na fila. Saem em até 10 minutos.`);
        acessos();
      }
    });
  }

  // Exclusão definitiva de usuário (somente administradores)
  function excluir(u, nUts) {
    if (!u) return;
    Planos.dialogo({
      titulo: 'Excluir usuário', ok: 'Excluir definitivamente',
      corpo: `<div class="msg msg-erro" style="margin:0 0 10px">Esta ação remove <b>${U.esc(u.nome)}</b> (${U.esc(u.email)}) da lista de autorizados${nUts ? ` e os vínculos com ${nUts} UT(s)` : ''}. A pessoa perde o acesso imediatamente.</div>
        <p style="font-size:13px;margin:0 0 8px">Nada mais é apagado: relatórios, ocorrências, atestados e planos de ação continuam guardados, com o nome da pessoa. A exclusão fica registrada com data, motivo e quem a fez.</p>
        <p style="font-size:13px;margin:0 0 8px">Se a ideia for só suspender o acesso por um tempo, prefira <b>Editar → desmarcar “Usuário ativo”</b>.</p>
        <div class="campo"><label for="xMot">Motivo (opcional)</label><input id="xMot" maxlength="200" placeholder="Ex.: desligamento, mudança de área"></div>
        <div class="campo"><label for="xConf">Para confirmar, digite o e-mail do usuário</label><input id="xConf" autocomplete="off" placeholder="${U.esc(u.email)}"></div>`,
      acao: async () => {
        const conf = document.getElementById('xConf').value.trim().toLowerCase();
        if (conf !== u.email) throw new Error('O e-mail digitado não confere.');
        const r = await DB.excluirUsuario(u.email, document.getElementById('xMot').value.trim());
        U.toast(r && r.conta_login_removida === false ? 'Usuário excluído. O acesso já está bloqueado.' : 'Usuário excluído.');
        await App.carregarDados(); acessos();
      },
    });
    const okb = document.querySelector('.dlg [data-ok]'); if (okb) okb.classList.add('btn-perigo');
    const mot = document.getElementById('xMot'); if (mot) mot.focus();
  }

  function editar(u, uts, vinc, geops = []) {
    const novo = !u;
    u = u || { email: '', nome: '', perfil: 'usuario', acesso_geral: false, ativo: true, aliases: [], geop_email: null };
    const meus = new Set(vinc.filter((v) => v.email === u.email && v.ativo).map((v) => Number(v.id_folha)));
    const fundo = document.createElement('div'); fundo.className = 'fundo-modal';
    fundo.innerHTML = `<div class="drawer" role="dialog" aria-modal="true">
      <button class="fechar" type="button" aria-label="Fechar">×</button>
      <h3>${novo ? 'Novo usuário' : 'Editar usuário'}</h3>
      <div id="mEdit" class="hidden"></div>
      <div class="campo"><label>E-mail</label><input id="eEmail" value="${U.esc(u.email)}" ${novo ? '' : 'disabled'} placeholder="nome@manserv.com.br"></div>
      <div class="campo"><label>Nome</label><input id="eNome" value="${U.esc(u.nome)}"></div>
      <div class="campo"><label>Perfil</label><select id="ePerfil"><option value="usuario">Usuário (consulta e acompanha os próprios planos)</option><option value="admin">Administrador (acesso total, altera dados e cria planos)</option></select></div>
      <label class="chk"><input type="checkbox" id="eGeop" ${u.geop ? 'checked' : ''}> GEOP (vê só as UTs em que aparece na coluna GEOP da planilha e os coordenadores delas; cria planos de ação)</label>
      <label class="chk"><input type="checkbox" id="eAdmUT" ${u.adm_ut ? 'checked' : ''}> Adm UT (acesso só a Medidas disciplinares e Atestados das UTs em que aparece na coluna ADMINISTRATIVO; mesmas regras do coordenador)</label>
      <label class="chk"><input type="checkbox" id="eGeral" ${u.acesso_geral && u.perfil !== 'admin' ? 'checked' : ''}> Acesso geral (vê todas as UTs, sem restrição de carteira)</label>
      <label class="chk"><input type="checkbox" id="eAtivo" ${u.ativo ? 'checked' : ''}> Usuário ativo</label>
      <label class="chk" id="blocoGestor"><input type="checkbox" id="eGestor" ${u.gestor_planos ? 'checked' : ''}> Pode criar planos de ação (define urgências e prazos)</label>

      <div class="campo"><label id="eAliasRot">Nomes na planilha de UTs (GEOP/COORDENADOR)</label><input id="eAlias" value="${U.esc((u.aliases || []).join('; '))}" placeholder="Ex.: LUANA SOUZA; LUANA CARMO"><span class="dica" id="eAliasDica">Separe por ponto e vírgula. As UTs com esse nome na coluna GEOP ou COORDENADOR são vinculadas automaticamente ao salvar. Se a pessoa não está na planilha, deixe em branco e marque as UTs abaixo.</span></div>
      <div id="blocoUT"><label style="font-weight:500;font-size:13px">UTs sob responsabilidade (<span id="eQtd">${meus.size}</span>)</label>
        <input id="eBusca" placeholder="Filtrar UTs" style="width:100%;margin:6px 0;border:1px solid #d4d4d4;border-radius:4px;padding:7px 10px">
        <div class="lista-uts" id="eUTs">${uts.sort((a, b) => String(a.nome).localeCompare(String(b.nome))).map((t) => `<label data-n="${U.esc(U.norm(t.nome + ' ' + t.id_folha + ' ' + (t.coordenador || '') + ' ' + (t.geop || '')))}"><input type="checkbox" value="${Number(t.id_folha)}" ${meus.has(Number(t.id_folha)) ? 'checked' : ''}><span>${U.esc(t.nome)}<br><small>${t.id_folha} · Coord.: ${U.esc(t.coordenador || '-')} · GEOP: ${U.esc(t.geop || '-')}</small></span></label>`).join('')}</div></div>
      <div id="eAviso"></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto;padding-top:12px"><button class="btn btn-linha" type="button" id="eCanc">Cancelar</button><button class="btn btn-primario" type="button" id="eSalvar">Salvar</button></div>
    </div>`;
    document.body.appendChild(fundo);
    const q = (id) => fundo.querySelector('#' + id);
    q('ePerfil').value = u.perfil;
    const aliasesDigitados = () => q('eAlias').value.split(';').map((x) => x.trim().toUpperCase()).filter(Boolean);
    const ehAdmF = () => q('ePerfil').value === 'usuario' && q('eAdmUT').checked;
    const porAlias = () => { const al = aliasesDigitados(); return al.length ? uts.filter((t) => casaAlias(t, al, ehAdmF())).map((t) => Number(t.id_folha)) : []; };
    const marcadosAgora = () => new Set([...q('eUTs').querySelectorAll('input:checked')].map((i) => Number(i.value)));
    const porUT = () => q('ePerfil').value === 'usuario' && !q('eGeral').checked;
    const ehGeopF = () => q('ePerfil').value === 'usuario' && q('eGeop').checked;
    const atualizar = () => {
      q('blocoUT').style.opacity = porUT() ? 1 : .45;
      q('blocoGestor').style.display = q('ePerfil').value === 'admin' ? 'none' : '';
      if (ehGeopF()) q('eGestor').checked = true;
      // Adm UT é exclusivo: não é GEOP, não tem acesso geral e não cria planos
      if (ehAdmF()) { q('eGeop').checked = false; q('eGeral').checked = false; q('eGestor').checked = false; }
      q('eGeop').disabled = q('eGeral').disabled = q('eGestor').disabled = ehAdmF();
      q('eAdmUT').closest('label').style.display = q('ePerfil').value === 'admin' ? 'none' : '';
      q('eAliasRot').textContent = ehAdmF() ? 'Nome na planilha de UTs (coluna ADMINISTRATIVO)' : 'Nomes na planilha de UTs (GEOP/COORDENADOR)';
      const pa = porAlias(); const tot = new Set([...marcadosAgora(), ...pa]);
      q('eQtd').textContent = tot.size;
      q('eAliasDica').innerHTML = aliasesDigitados().length
        ? (pa.length ? `<b style="color:#2e7d32">${pa.length} UT(s) encontradas na planilha com esse nome</b> — serão vinculadas ao salvar.` : '<b style="color:#c62828">Nenhuma UT da planilha tem esse nome.</b> Confira a grafia ou marque as UTs manualmente abaixo.')
        : 'Separe por ponto e vírgula. As UTs com esse nome na coluna ' + (ehAdmF() ? 'ADMINISTRATIVO' : 'GEOP ou COORDENADOR') + ' são vinculadas automaticamente ao salvar. Se a pessoa não está na planilha, deixe em branco e marque as UTs abaixo.';
      q('eAviso').innerHTML = porUT() && q('eAtivo').checked && !tot.size
        ? '<div class="msg msg-erro" style="margin:10px 0 0">Atenção: este usuário ficará <b>sem nenhuma UT</b> e não verá dados. Marque ao menos uma UT acima ou informe o nome dele como aparece na planilha (coluna GEOP ou COORDENADOR).</div>' : '';
    };
    ['eGeral', 'eGeop', 'eAdmUT', 'ePerfil', 'eAtivo'].forEach((id) => q(id).addEventListener('change', atualizar));
    q('eAlias').addEventListener('input', atualizar);
    q('eUTs').addEventListener('change', atualizar);
    atualizar();
    q('eBusca').oninput = () => { const t = U.norm(q('eBusca').value); q('eUTs').querySelectorAll('label').forEach((l) => l.style.display = !t || l.dataset.n.includes(t) ? '' : 'none'); };
    const fechar = () => fundo.remove();
    fundo.querySelector('.fechar').onclick = fechar; q('eCanc').onclick = fechar;
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
    q('eSalvar').onclick = async () => {
      const email = q('eEmail').value.trim().toLowerCase();
      if (!U.emailValido(email)) return U.msg(q('mEdit'), 'erro', 'Informe um e-mail @manserv.com.br válido.');
      if (!q('eNome').value.trim()) return U.msg(q('mEdit'), 'erro', 'Informe o nome.');
      const perfil = q('ePerfil').value;
      const reg = { email, nome: q('eNome').value.trim(), perfil, acesso_geral: q('eGeral').checked && perfil === 'usuario', ativo: q('eAtivo').checked,
        gestor_planos: perfil === 'usuario' && (q('eGestor').checked || ehGeopF()),
        geop: ehGeopF() && !ehAdmF(), adm_ut: ehAdmF(),
        aliases: aliasesDigitados() };
      q('eSalvar').disabled = true;
      try {
        await DB.salvarUsuario(reg, novo);
        const marcados = marcadosAgora();
        for (const t of uts) {
          const id = Number(t.id_folha);
          const antes = meus.has(id), depois = marcados.has(id);
          if (antes !== depois) await DB.definirAcessoUT(email, id, depois);
        }
        // aplica na hora os nomes da planilha (antes só valia ao importar a relação de UTs)
        let n = 0; if (reg.aliases.length && porUT()) n = await DB.recalcularAcessos();
        U.toast(n ? `Usuário salvo. ${n} UT(s) vinculada(s) pelo nome na planilha.` : 'Usuário salvo.');
        fechar(); await App.carregarDados(); await acessos();
        if (novo && reg.ativo) mostrarCodigo(reg, true);
      } catch (e) { U.msg(q('mEdit'), 'erro', e.message); q('eSalvar').disabled = false; }
    };
  }

  // ------------------------------------------------------------ histórico
  async function historico() {
    const imps = await DB.importacoes();
    $('conteudo').innerHTML = `<section class="card"><div class="card-topo"><div><h3>Importações realizadas</h3><div class="ajuda">Registro permanente de todas as cargas de dados</div></div></div>
      ${imps.length ? `<div class="tabela-wrap" style="max-height:none"><table class="t"><thead><tr><th>#</th><th>Data</th><th>Arquivo</th><th>Tipo</th><th>Período</th><th class="num">Linhas</th><th class="num">Incluídas</th><th class="num">Atualizadas</th><th class="num">Sem alteração</th><th>Por</th></tr></thead><tbody>
      ${imps.map((i) => `<tr><td>${i.id}</td><td>${U.dataHoraBR(i.importado_em)}</td><td>${U.esc(i.arquivo)}</td><td>${U.esc(i.tipo)}</td><td>${U.dataBR(i.periodo_ini)} a ${U.dataBR(i.periodo_fim)}</td><td class="num">${U.n0(i.linhas)}</td><td class="num">${U.n0(i.inseridas)}</td><td class="num">${U.n0(i.atualizadas)}</td><td class="num">${U.n0(i.sem_alteracao)}</td><td>${U.esc(i.importado_por)}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="vazio">Nenhuma importação registrada.</div>'}</section>`;
  }

  // ------------------------------------------------------------ dúvidas
  async function duvidas() {
    const ds = await DB.duvidas();
    $('conteudo').innerHTML = `<section class="card"><div class="card-topo"><div><h3>Dúvidas enviadas ao assistente</h3><div class="ajuda">Use para identificar temas que pedem treinamento ou comunicação</div></div>
      <div class="ferr"><button id="csvDuv" type="button">Exportar CSV</button></div></div>
      ${ds.length ? `<div class="tabela-wrap" style="max-height:none"><table class="t"><thead><tr><th>Data</th><th>Usuário</th><th>Pergunta</th><th>Resposta</th><th>Fonte</th></tr></thead><tbody>
      ${ds.map((d) => `<tr><td style="white-space:nowrap">${U.dataHoraBR(d.criado_em)}</td><td>${U.esc(d.email)}</td><td style="font-weight:500">${U.esc(d.pergunta)}</td><td style="font-size:12px;max-width:520px">${U.esc((d.resposta || '').slice(0, 400))}${(d.resposta || '').length > 400 ? '…' : ''}</td><td style="font-size:12px">${U.esc(d.fonte || '')}</td></tr>`).join('')}
      </tbody></table></div>` : '<div class="vazio">Nenhuma dúvida registrada.</div>'}</section>`;
    $('csvDuv').onclick = () => U.baixarCSV('duvidas.csv', [['Data', 'Usuário', 'Pergunta', 'Resposta', 'Fonte'], ...ds.map((d) => [U.dataHoraBR(d.criado_em), d.email, d.pergunta, d.resposta, d.fonte])]);
  }

  window.Admin = { importar, acessos, historico, duvidas };
})();
