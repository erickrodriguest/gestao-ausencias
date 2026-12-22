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
      <section class="card" id="cobertura"></section>`;
    cobertura();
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
          const id = await DB.criarImportacao({ arquivo: a.arquivo, tipo: 'apdata_x_sig', linhas: a.linhasLidas, periodo_ini: a.periodo.ini, periodo_fim: a.periodo.fim });
          const total = a.ocorrencias.length + a.complementares.length + a.horasComplementares.length; let feito = 0;
          const passo = () => { barra.style.width = (feito / total * 100) + '%'; };
          const s1 = { inseridas: 0, atualizadas: 0, sem_alteracao: 0 }, s2 = { ...s1 }, s3 = { ...s1 };
          const somar = (t, r) => { t.inseridas += r.inseridas; t.atualizadas += r.atualizadas; t.sem_alteracao += r.sem_alteracao; };
          for (let i = 0; i < a.ocorrencias.length; i += LOTE_OC) { const l = a.ocorrencias.slice(i, i + LOTE_OC); somar(s1, await DB.importarOcorrencias(id, l)); feito += l.length; passo(); }
          for (let i = 0; i < a.complementares.length; i += LOTE_OC) { const l = a.complementares.slice(i, i + LOTE_OC); somar(s2, await DB.complementarOcorrencias(id, l)); feito += l.length; passo(); }
          for (let i = 0; i < a.horasComplementares.length; i += LOTE_H) { const l = a.horasComplementares.slice(i, i + LOTE_H); somar(s3, await DB.complementarHoras(id, l)); feito += l.length; passo(); }
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">Atestados e atrasos: <b>${s1.inseridas}</b> incluído(s), <b>${s1.atualizadas}</b> atualizado(s), ${s1.sem_alteracao} sem alteração.
            Faltas de dia inteiro: <b>${s2.inseridas}</b> nova(s) (${s2.sem_alteracao} já existiam). Base de horas: <b>${s3.inseridas}</b> dia(s) incluído(s) (${s3.sem_alteracao} já existiam).</div>`;
        } else if (a.tipo === 'uts') {
          const r = await DB.importarUTs(a.uts);
          barra.style.width = '100%';
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">UTs: ${r.inseridas} nova(s), ${r.atualizadas} atualizada(s); ${r.novos_vinculos} novo(s) vínculo(s) de acesso.</div>`;
        } else {
          const total = a.ocorrencias.length + a.horas.length; let feito = 0;
          const tipo = a.ocorrencias.length && a.horas.length ? 'ocorrencias+horas' : a.ocorrencias.length ? 'ocorrencias' : 'horas_trabalhadas';
          const id = await DB.criarImportacao({ arquivo: a.arquivo, tipo, linhas: a.linhasLidas, periodo_ini: a.periodo.ini, periodo_fim: a.periodo.fim });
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
          res.innerHTML = `<div class="msg msg-ok" style="margin:8px 0 0">${a.ocorrencias.length ? `Ausências: <b>${somaOc.inseridas}</b> incluída(s), <b>${somaOc.atualizadas}</b> atualizada(s), ${somaOc.sem_alteracao} sem alteração.` : ''}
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
    U.toast(erro ? 'Importação concluída com erros. Veja os detalhes.' : 'Importação concluída! O dashboard já está atualizado.', erro);
  }

  // ------------------------------------------------------------ usuários e UTs
  async function acessos() {
    $('conteudo').innerHTML = '<div class="carregando"><div class="giro"></div>Carregando…</div>';
    const [usuarios, vinc, uts] = await Promise.all([DB.usuarios(), DB.usuarioUts(), DB.uts()]);
    const qtd = (e) => vinc.filter((v) => v.email === e && v.ativo).length;
    $('acoes').innerHTML = '<button class="btn btn-primario btn-peq" id="btnNovo" type="button">+ Novo usuário</button>';
    $('conteudo').innerHTML = `
      <section class="card">
        <div class="card-topo"><div><h3>Usuários autorizados</h3><div class="ajuda">Somente estes e-mails conseguem criar senha no primeiro acesso. Usuários não são excluídos: desative-os quando necessário.</div></div></div>
        <div class="tabela-wrap" style="max-height:none"><table class="t"><thead><tr><th>Nome</th><th>E-mail</th><th>Perfil</th><th>Acesso</th><th class="num">UTs</th><th>Situação</th><th></th></tr></thead><tbody>
        ${usuarios.map((u) => `<tr><td style="font-weight:500">${U.esc(u.nome)}</td><td>${U.esc(u.email)}</td><td>${u.perfil === 'admin' ? 'Administrador' : 'Usuário'}</td>
          <td>${u.perfil === 'admin' || u.acesso_geral ? '<span class="tag">Geral (todas as UTs)</span>' : '<span class="tag">Por UT</span>'}${u.gestor_planos ? '<span class="tag">Gestor de planos</span>' : ''}</td>
          <td class="num">${u.perfil === 'admin' || u.acesso_geral ? 'todas' : qtd(u.email)}</td><td>${u.ativo ? 'Ativo' : '<span style="color:#c62828">Inativo</span>'}</td>
          <td style="text-align:right"><button class="btn btn-linha btn-peq" data-edit="${U.esc(u.email)}" type="button">Editar</button></td></tr>`).join('')}
        </tbody></table></div>
      </section>
      <section class="card">
        <div class="card-topo"><div><h3>Unidades de Trabalho</h3><div class="ajuda">${uts.length} UTs · fonte: planilha "Relação UTs Gerencia CH e TL" e relatórios importados</div></div>
          <div class="ferr"><label class="btn btn-escuro btn-peq" for="arqUT" style="cursor:pointer">Atualizar relação de UTs</label><input type="file" id="arqUT" accept=".xlsx,.xls" class="sr-only"><button type="button" id="btnRecalc">Recalcular vínculos</button></div></div>
        <div id="resUT"></div>
        <div class="tabela-wrap"><table class="t"><thead><tr><th>Id Folha</th><th>UT</th><th>Status</th><th>GEOP</th><th>Coordenador</th><th>Usuários com acesso</th></tr></thead><tbody>
        ${uts.sort((a, b) => String(a.nome).localeCompare(String(b.nome))).map((t) => `<tr><td>${t.id_folha}</td><td style="font-weight:500">${U.esc(t.nome)}</td><td>${U.esc(t.status || '')}</td><td>${U.esc(t.geop || '')}</td><td>${U.esc(t.coordenador || '')}</td>
          <td>${vinc.filter((v) => v.id_folha === t.id_folha && v.ativo).map((v) => `<span class="tag">${U.esc((usuarios.find((u) => u.email === v.email) || { nome: v.email }).nome)}</span>`).join('') || '<span style="color:#8a8a8a;font-size:12px">somente acesso geral</span>'}</td></tr>`).join('')}
        </tbody></table></div>
      </section>`;
    $('btnNovo').onclick = () => editar(null, uts, vinc);
    document.querySelectorAll('[data-edit]').forEach((b) => b.onclick = () => editar(usuarios.find((u) => u.email === b.dataset.edit), uts, vinc));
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

  function editar(u, uts, vinc) {
    const novo = !u;
    u = u || { email: '', nome: '', perfil: 'usuario', acesso_geral: false, ativo: true, aliases: [] };
    const meus = new Set(vinc.filter((v) => v.email === u.email && v.ativo).map((v) => v.id_folha));
    const fundo = document.createElement('div'); fundo.className = 'fundo-modal';
    fundo.innerHTML = `<div class="drawer" role="dialog" aria-modal="true">
      <button class="fechar" type="button" aria-label="Fechar">×</button>
      <h3>${novo ? 'Novo usuário' : 'Editar usuário'}</h3>
      <div id="mEdit" class="hidden"></div>
      <div class="campo"><label>E-mail</label><input id="eEmail" value="${U.esc(u.email)}" ${novo ? '' : 'disabled'} placeholder="nome@manserv.com.br"></div>
      <div class="campo"><label>Nome</label><input id="eNome" value="${U.esc(u.nome)}"></div>
      <div class="campo"><label>Perfil</label><select id="ePerfil"><option value="usuario">Usuário (somente leitura)</option><option value="admin">Administrador (pode alterar dados)</option></select></div>
      <label class="chk"><input type="checkbox" id="eGeral" ${u.acesso_geral ? 'checked' : ''}> Acesso geral (vê todas as UTs)</label>
      <label class="chk"><input type="checkbox" id="eAtivo" ${u.ativo ? 'checked' : ''}> Usuário ativo</label>
      <label class="chk"><input type="checkbox" id="eGestor" ${u.gestor_planos ? 'checked' : ''}> Gestor de planos de ação (cria planos e define urgências e prazos)</label>
      <div class="campo"><label>Nomes na planilha de UTs (GEOP/COORDENADOR)</label><input id="eAlias" value="${U.esc((u.aliases || []).join('; '))}" placeholder="Ex.: LUANA SOUZA; LUANA CARMO"><span class="dica">Separe por ponto e vírgula. Usados para vincular as UTs automaticamente.</span></div>
      <div id="blocoUT"><label style="font-weight:500;font-size:13px">UTs sob responsabilidade (${meus.size})</label>
        <input id="eBusca" placeholder="Filtrar UTs" style="width:100%;margin:6px 0;border:1px solid #d4d4d4;border-radius:4px;padding:7px 10px">
        <div class="lista-uts" id="eUTs">${uts.sort((a, b) => String(a.nome).localeCompare(String(b.nome))).map((t) => `<label data-n="${U.esc(U.norm(t.nome + ' ' + t.id_folha))}"><input type="checkbox" value="${t.id_folha}" ${meus.has(t.id_folha) ? 'checked' : ''}><span>${U.esc(t.nome)}<br><small>${t.id_folha} · Coord.: ${U.esc(t.coordenador || '-')}</small></span></label>`).join('')}</div></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto;padding-top:12px"><button class="btn btn-linha" type="button" id="eCanc">Cancelar</button><button class="btn btn-primario" type="button" id="eSalvar">Salvar</button></div>
    </div>`;
    document.body.appendChild(fundo);
    const q = (id) => fundo.querySelector('#' + id);
    q('ePerfil').value = u.perfil;
    const alternar = () => { q('blocoUT').style.opacity = q('eGeral').checked || q('ePerfil').value === 'admin' ? .45 : 1; };
    q('eGeral').onchange = alternar; q('ePerfil').onchange = alternar; alternar();
    q('eBusca').oninput = () => { const t = U.norm(q('eBusca').value); q('eUTs').querySelectorAll('label').forEach((l) => l.style.display = !t || l.dataset.n.includes(t) ? '' : 'none'); };
    const fechar = () => fundo.remove();
    fundo.querySelector('.fechar').onclick = fechar; q('eCanc').onclick = fechar;
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
    q('eSalvar').onclick = async () => {
      const email = q('eEmail').value.trim().toLowerCase();
      if (!U.emailValido(email)) return U.msg(q('mEdit'), 'erro', 'Informe um e-mail @manserv.com.br válido.');
      if (!q('eNome').value.trim()) return U.msg(q('mEdit'), 'erro', 'Informe o nome.');
      const reg = { email, nome: q('eNome').value.trim(), perfil: q('ePerfil').value, acesso_geral: q('eGeral').checked, ativo: q('eAtivo').checked, gestor_planos: q('eGestor').checked && q('ePerfil').value === 'usuario',
        aliases: q('eAlias').value.split(';').map((s) => s.trim().toUpperCase()).filter(Boolean) };
      q('eSalvar').disabled = true;
      try {
        await DB.salvarUsuario(reg, novo);
        const marcados = new Set([...q('eUTs').querySelectorAll('input:checked')].map((i) => +i.value));
        for (const t of uts) {
          const antes = meus.has(t.id_folha), depois = marcados.has(t.id_folha);
          if (antes !== depois) await DB.definirAcessoUT(email, t.id_folha, depois);
        }
        U.toast('Usuário salvo.'); fechar(); acessos();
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
