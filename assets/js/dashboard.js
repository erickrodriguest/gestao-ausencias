// =====================================================================
// Dashboard de ausências
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  let graficos = [];
  const DIAS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
  const ORDEM_DIAS = [1, 2, 3, 4, 5, 6, 0];

  // Padrões visuais do guia (gráficos)
  function configurarChart() {
    if (!window.Chart || Chart.__manserv) return;
    Chart.__manserv = true;
    Chart.defaults.font.family = '"IBM Plex Sans", Arial, sans-serif';
    Chart.defaults.font.size = 12;
    Chart.defaults.font.weight = 300;
    Chart.defaults.color = '#232323';
    Chart.defaults.borderColor = '#eeeeee';
    Chart.defaults.maintainAspectRatio = false;
    Chart.defaults.animation.duration = 350;
    Chart.defaults.plugins.legend.display = false;
    Object.assign(Chart.defaults.plugins.tooltip, {
      backgroundColor: '#ffffff', titleColor: '#232323', bodyColor: '#232323', borderColor: '#d4d4d4', borderWidth: 1,
      padding: 10, boxPadding: 5, usePointStyle: true, cornerRadius: 4, caretSize: 5,
      titleFont: { weight: 600, size: 12 }, bodyFont: { weight: 400, size: 12 }
    });
    Chart.defaults.elements.bar.borderRadius = 4;
  }

  function novo(canvasId, cfg) {
    const el = $(canvasId); if (!el) return null;
    const g = new Chart(el.getContext('2d'), cfg);
    graficos.push(g); return g;
  }
  const destruir = () => { graficos.forEach((g) => g.destroy()); graficos = []; };

  const legendaHTML = (itens) => '<div class="legenda">' + itens.map(([t, c]) => `<span><i style="background:${c}"></i>${U.esc(t)}</span>`).join('') + '</div>';
  const vazio = (t) => `<div class="vazio">${t}</div>`;
  const rotuloCurto = (s, n = 34) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  const eixoCat = { grid: { display: false }, border: { display: false }, ticks: { font: { size: 11, weight: 300 } } };
  const eixoVal = (titulo) => ({ beginAtZero: true, grid: { color: '#eeeeee' }, border: { display: false }, ticks: { font: { size: 11 }, callback: (v) => U.n0(v) }, title: titulo ? { display: true, text: titulo, font: { size: 11, weight: 300 } } : undefined });

  // ------------------------------------------------------------ cálculos
  function agregar(oc, hb) {
    const r = { totalH: 0, n: oc.length, porCat: {}, porUT: {}, porColab: {}, porComp: {}, porJust: {}, porDia: {}, colabs: new Set(), uts: new Set() };
    for (const o of oc) {
      r.totalH += o.horas;
      r.colabs.add(o.id_contratado); r.uts.add(o.id_folha);
      const c = r.porCat[o.categoria] || (r.porCat[o.categoria] = { n: 0, h: 0 }); c.n++; c.h += o.horas;
      const u = r.porUT[o.id_folha] || (r.porUT[o.id_folha] = { h: 0, n: 0, cat: {}, colabs: new Set() }); u.h += o.horas; u.n++; u.cat[o.categoria] = (u.cat[o.categoria] || 0) + o.horas; u.colabs.add(o.id_contratado);
      const p = r.porColab[o.id_contratado] || (r.porColab[o.id_contratado] = { id: o.id_contratado, h: 0, n: 0, cat: {}, catN: {}, uts: new Set(), datas: [] });
      p.h += o.horas; p.n++; p.cat[o.categoria] = (p.cat[o.categoria] || 0) + o.horas; p.catN[o.categoria] = (p.catN[o.categoria] || 0) + 1; p.uts.add(o.id_folha); p.datas.push(o.data);
      const m = r.porComp[o.competencia] || (r.porComp[o.competencia] = { h: 0, n: 0, cat: {} }); m.h += o.horas; m.n++; m.cat[o.categoria] = (m.cat[o.categoria] || 0) + o.horas;
      const j = o.justificativa || ('Sem justificativa · ' + (o.evento || o.categoria));
      const jj = r.porJust[j] || (r.porJust[j] = { n: 0, h: 0 }); jj.n++; jj.h += o.horas;
      const d = U.diaSemana(o.data); const dd = r.porDia[d] || (r.porDia[d] = {}); dd[o.categoria] = (dd[o.categoria] || 0) + 1;
    }
    // Absenteísmo: considera apenas UT+competência que têm horas trabalhadas importadas
    const baseKey = {}; for (const h of hb) { const k = h.id_folha + '|' + h.competencia; baseKey[k] = (baseKey[k] || 0) + h.horas_trabalhadas; }
    r.absUT = {}; let ausBase = 0, trabBase = 0;
    for (const [k, trab] of Object.entries(baseKey)) {
      const [f, c] = k.split('|');
      const aus = oc.filter((o) => String(o.id_folha) === f && o.competencia === c).reduce((s, o) => s + o.horas, 0);
      const a = r.absUT[f] || (r.absUT[f] = { aus: 0, trab: 0 }); a.aus += aus; a.trab += trab;
      ausBase += aus; trabBase += trab;
    }
    r.indice = trabBase > 0 ? (ausBase / (trabBase + ausBase)) * 100 : null;
    r.temBase = trabBase > 0;
    r.absComp = {};
    const comBase = new Set(Object.keys(baseKey));
    for (const h of hb) { const a = r.absComp[h.competencia] || (r.absComp[h.competencia] = { trab: 0, aus: 0 }); a.trab += h.horas_trabalhadas; }
    for (const o of oc) { const a = r.absComp[o.competencia]; if (a && comBase.has(o.id_folha + '|' + o.competencia)) a.aus += o.horas; }
    // Cobertura: competências com ausências, mas sem horas trabalhadas importadas
    const compsBase = new Set(hb.filter((h) => h.horas_trabalhadas > 0).map((h) => h.competencia));
    r.semBase = [...new Set(oc.map((o) => o.competencia))].filter((c) => !compsBase.has(c)).sort();
    const sb = new Set(r.semBase);
    r.horasSemBase = oc.filter((o) => sb.has(o.competencia)).reduce((s, o) => s + o.horas, 0);
    return r;
  }
  window.Agregador = agregar;

  // ------------------------------------------------------------ render
  function render() {
    configurarChart();
    const cont = $('conteudo');
    const { oc, hb } = App.filtrado();
    const A = agregar(oc, hb);
    const catPresentes = U.CATEGORIAS.filter((c) => A.porCat[c.id]);
    const h = (cat) => (A.porCat[cat] ? A.porCat[cat].h : 0);
    const sem = !App.oc.length;

    $('acoes').innerHTML = `<button class="btn btn-linha btn-peq" style="color:#fff;border-color:#555" id="btnImprimir" type="button">Imprimir / PDF</button>`;
    $('btnImprimir').onclick = () => window.print();

    if (sem) {
      cont.innerHTML = `<div class="card"><div class="vazio" style="min-height:320px"><b style="font-weight:600;color:#232323;font-size:16px">Nenhum relatório importado ainda</b>
        ${App.ehAdmin() ? 'Vá em <a href="#importar">Importar relatórios</a> e envie o relatório de ocorrências de ponto.' : 'Assim que a administração importar os relatórios, os indicadores aparecerão aqui.'}</div></div>`;
      return;
    }

    const kpi = (v, r, d) => `<div class="kpi"><div class="v">${v}</div><div class="r">${r}</div><div class="d">${d || ''}</div></div>`;
    const kpis = [
      kpi(U.grande(A.totalH), 'Horas de ausência', U.n1(A.totalH) + ' h'),
      kpi(U.n0(A.n), 'Ocorrências', ''),
      kpi(U.n0(A.colabs.size), 'Colaboradores com ausência', ''),
      kpi(A.indice === null ? '–' : U.n1(A.indice) + '<small>%</small>', 'Índice de absenteísmo',
        A.indice === null ? (A.semBase.length ? 'sem horas trabalhadas de ' + A.semBase.map(U.rotuloCompLongo).join(', ') : 'importe as horas trabalhadas')
          : 'meta ' + U.n1(APP_CONFIG.META_ABSENTEISMO) + '%' + (A.semBase.length ? ' · sem ' + A.semBase.map(U.rotuloCompLongo).join(', ') : '')),
      kpi(U.grande(h('Falta injustificada')), 'Horas de falta injustificada', (A.porCat['Falta injustificada'] ? A.porCat['Falta injustificada'].n : 0) + ' ocorrências'),
      kpi(U.grande(h('Atestado médico')), 'Horas de atestado médico', (A.porCat['Atestado médico'] ? A.porCat['Atestado médico'].n : 0) + ' ocorrências'),
      kpi(U.grande(h('Atraso') + h('Saída antecipada')), 'Horas injustificadas (atrasos e saídas)', ((A.porCat['Atraso'] || { n: 0 }).n + (A.porCat['Saída antecipada'] || { n: 0 }).n) + ' ocorrências'),
      kpi(U.n0(A.uts.size), 'UTs com ausência', 'de ' + new Set([...App.oc.map((o) => o.id_folha), ...App.hb.map((x) => x.id_folha)]).size + ' UTs')
    ].join('');

    const legCat = legendaHTML(catPresentes.map((c) => [c.id, c.cor]));
    const listaSem = A.semBase.map(U.rotuloCompLongo).join(', ');
    const alertaBase = A.semBase.length ? `<div class="alerta-base" role="status"><b>Índice de absenteísmo incompleto.</b>
      ${A.semBase.length === 1 ? 'A competência' : 'As competências'} <b>${listaSem}</b> ${A.semBase.length === 1 ? 'tem' : 'têm'} ausências importadas (${U.horas(A.horasSemBase)}), mas ainda não ${A.semBase.length === 1 ? 'tem' : 'têm'} as <b>horas trabalhadas</b>, que são a base de cálculo do índice.
      Por isso ${A.semBase.length === 1 ? 'ela não entra' : 'elas não entram'} no índice${A.indice === null ? '' : ' exibido'}.
      ${App.ehAdmin() ? 'Para corrigir, importe o relatório de ponto do mesmo período que traz os eventos <b>"Horas Trabalhadas"</b> (como o "Resumo Ocorrências… Excel 2").' : 'A administração precisa importar o relatório de horas trabalhadas desse período.'}</div>` : '';
    cont.innerHTML = `
      ${alertaBase}
      <section class="kpis" aria-label="Indicadores">${kpis}</section>
      ${oc.length === 0 ? '<div class="card"><div class="vazio">Nenhuma ausência para os filtros selecionados.</div></div>' : ''}
      <section class="grade g-21">
        <div class="card"><div class="card-topo"><div><h3>Horas de ausência por UT</h3><div class="ajuda">Clique em uma barra para filtrar a UT</div></div></div>
          <div class="grafico alto" id="wUT"><canvas id="cUT" aria-label="Horas de ausência por UT"></canvas></div>${legCat}</div>
        <div class="card"><div class="card-topo"><div><h3>Ausências por tipo</h3><div class="ajuda">Participação nas horas de ausência</div></div></div>
          <div class="grafico alto"><canvas id="cTipo" aria-label="Ausências por tipo"></canvas></div>${legCat}</div>
      </section>
      <section class="grade g-2">
        <div class="card"><div class="card-topo"><div><h3>Ausências por motivo informado</h3><div class="ajuda">Justificativas registradas no ponto (horas)</div></div></div>
          <div class="grafico alto" id="wJust"><canvas id="cJust" aria-label="Ausências por motivo"></canvas></div></div>
        <div class="card"><div class="card-topo"><div><h3>Maiores ofensores</h3><div class="ajuda">Top 10 colaboradores em horas de ausência · clique para filtrar</div></div></div>
          <div class="grafico alto"><canvas id="cOfens" aria-label="Maiores ofensores"></canvas></div>${legCat}</div>
      </section>
      <section class="grade g-2">
        <div class="card"><div class="card-topo"><div><h3>Acompanhamento por competência</h3><div class="ajuda">Horas de ausência por mês de competência (período 16 a 15)</div></div></div>
          <div class="grafico"><canvas id="cComp" aria-label="Horas por competência"></canvas></div>${legCat}</div>
        <div class="card"><div class="card-topo"><div><h3>Índice de absenteísmo por UT</h3><div class="ajuda">Horas de ausência ÷ (horas trabalhadas + ausência) · linha = meta de ${U.n1(APP_CONFIG.META_ABSENTEISMO)}%</div></div></div>
          <div class="grafico" id="wAbs"><canvas id="cAbs" aria-label="Índice de absenteísmo por UT"></canvas></div>
          ${legendaHTML([['Acima da meta', '#ff460a'], ['Dentro da meta', '#232323']])}</div>
      </section>
      <section class="grade g-12">
        <div class="card"><div class="card-topo"><div><h3>Ausências por dia da semana</h3><div class="ajuda">Nº de ocorrências · ajuda a identificar padrões (ex.: segundas e sextas)</div></div></div>
          <div id="calor"></div></div>
        <div class="card"><div class="card-topo"><div><h3>Horas de ausência por colaborador</h3><div class="ajuda" id="tabInfo"></div></div>
          <div class="ferr"><input id="busca" placeholder="Buscar nome ou RE" style="border:1px solid #e2e2e2;border-radius:4px;padding:4px 8px;font-size:12px;width:170px"><button id="btnCSV" type="button">Exportar CSV</button></div></div>
          <div class="tabela-wrap" id="tabColab"></div></div>
      </section>
      <section class="card">
        <div class="card-topo"><div><h3>Sugestões de ação</h3><div class="ajuda">Geradas a partir dos filtros atuais com base na legislação vigente</div></div><div class="ferr"><button type="button" onclick="location.hash='#sugestoes'">Ver todas e tirar dúvidas →</button></div></div>
        <div class="sugestoes" id="sugResumo"></div>
      </section>`;

    if (!oc.length) { ['wUT', 'wJust', 'wAbs'].forEach((id) => { const w = $(id); if (w) w.innerHTML = vazio('Sem dados'); }); }

    // 1) Horas por UT (barras horizontais empilhadas por tipo)
    const uts = Object.entries(A.porUT).sort((a, b) => b[1].h - a[1].h);
    const TOP_UT = 15;
    const utsMostra = uts.slice(0, TOP_UT);
    if (uts.length > TOP_UT) {
      const resto = { h: 0, cat: {} }; uts.slice(TOP_UT).forEach(([, v]) => { resto.h += v.h; for (const [c, x] of Object.entries(v.cat)) resto.cat[c] = (resto.cat[c] || 0) + x; });
      utsMostra.push(['__resto', { ...resto, nome: `Demais ${uts.length - TOP_UT} UTs` }]);
    }
    const wUT = $('wUT'); if (wUT && oc.length) wUT.style.height = Math.max(280, utsMostra.length * 30 + 40) + 'px';
    if (oc.length) novo('cUT', {
      type: 'bar',
      data: {
        labels: utsMostra.map(([id, v]) => rotuloCurto(v.nome || App.nomeUT(+id), 40)),
        datasets: catPresentes.map((c) => ({ label: c.id, data: utsMostra.map(([, v]) => v.cat[c.id] || 0), backgroundColor: c.cor, borderColor: '#fff', borderWidth: { right: 2 }, borderSkipped: false, borderRadius: 0, barThickness: 18 }))
      },
      options: {
        indexAxis: 'y', scales: { x: { ...eixoVal('horas'), stacked: true }, y: { ...eixoCat, stacked: true } },
        plugins: { tooltip: { callbacks: { title: (it) => (utsMostra[it[0].dataIndex][1].nome || App.nomeUT(+utsMostra[it[0].dataIndex][0])), label: (it) => ` ${it.dataset.label}: ${U.horas(it.raw)}`, footer: (it) => 'Total: ' + U.horas(utsMostra[it[0].dataIndex][1].h) } } },
        onClick: (e, els) => { if (!els.length) return; const id = utsMostra[els[0].index][0]; if (id !== '__resto') App.definirFiltro('ut', id); },
        onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
      }
    });

    // 2) Tipo (rosca)
    if (oc.length) novo('cTipo', {
      type: 'doughnut',
      data: { labels: catPresentes.map((c) => c.id), datasets: [{ data: catPresentes.map((c) => A.porCat[c.id].h), backgroundColor: catPresentes.map((c) => c.cor), borderColor: '#fff', borderWidth: 2, hoverOffset: 4 }] },
      options: {
        cutout: '58%', layout: { padding: 16 },
        plugins: { tooltip: { callbacks: { label: (it) => ` ${it.label}: ${U.horas(it.raw)} (${U.pct(it.raw / A.totalH * 100)}) · ${A.porCat[it.label].n} ocorr.` } } }
      },
      plugins: [{ id: 'centro', afterDraw(ch) {
        const { ctx, chartArea: a } = ch; const x = (a.left + a.right) / 2, y = (a.top + a.bottom) / 2;
        ctx.save(); ctx.textAlign = 'center'; ctx.fillStyle = '#232323';
        ctx.font = '28px Arial'; ctx.fillText(U.grande(A.totalH), x, y + 4);
        ctx.font = '300 11px "IBM Plex Sans"'; ctx.fillText('horas', x, y + 22); ctx.restore();
      } }]
    });

    // 3) Motivos informados
    const just = Object.entries(A.porJust).sort((a, b) => b[1].h - a[1].h).slice(0, 10);
    if (oc.length) novo('cJust', {
      type: 'bar',
      data: { labels: just.map(([j]) => rotuloCurto(j, 42)), datasets: [{ label: 'Horas', data: just.map(([, v]) => v.h), backgroundColor: '#ff460a', borderSkipped: 'start', barThickness: 16 }] },
      options: { indexAxis: 'y', scales: { x: eixoVal('horas'), y: eixoCat },
        plugins: { tooltip: { callbacks: { title: (it) => just[it[0].dataIndex][0], label: (it) => ` ${U.horas(it.raw)} · ${just[it.dataIndex][1].n} ocorrências` } } } }
    });

    // 4) Maiores ofensores (top 10, empilhado por tipo)
    const ofens = Object.values(A.porColab).sort((a, b) => b.h - a.h).slice(0, 10);
    if (oc.length) novo('cOfens', {
      type: 'bar',
      data: {
        labels: ofens.map((p) => rotuloCurto(App.nomeColab(p.id), 30)),
        datasets: catPresentes.map((c) => ({ label: c.id, data: ofens.map((p) => p.cat[c.id] || 0), backgroundColor: c.cor, borderColor: '#fff', borderWidth: { right: 2 }, borderSkipped: false, borderRadius: 0, barThickness: 16 }))
      },
      options: {
        indexAxis: 'y', scales: { x: { ...eixoVal('horas'), stacked: true }, y: { ...eixoCat, stacked: true } },
        plugins: { tooltip: { filter: (it) => it.raw > 0, callbacks: {
          title: (it) => App.nomeColab(ofens[it[0].dataIndex].id) + ' · RE ' + ofens[it[0].dataIndex].id,
          label: (it) => ` ${it.dataset.label}: ${U.horas(it.raw)} (${ofens[it.dataIndex].catN[it.dataset.label] || 0}x)`,
          footer: (it) => { const p = ofens[it[0].dataIndex]; return 'Total: ' + U.horas(p.h) + ' · ' + [...p.uts].map((u) => App.nomeUT(u)).join(', '); } } } },
        onClick: (e, els) => { if (els.length) App.definirFiltro('colab', ofens[els[0].index].id); },
        onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
      }
    });

    // 5) Por competência (ignora o filtro de competência para mostrar a evolução)
    const todos = App.filtrado({ comp: true });
    const Aall = agregar(todos.oc, todos.hb);
    const comps = Object.keys(Aall.porComp).sort();
    novo('cComp', {
      type: 'bar',
      data: {
        labels: comps.map(U.rotuloComp),
        datasets: catPresentes.map((c) => ({ label: c.id, data: comps.map((m) => Aall.porComp[m].cat[c.id] || 0), backgroundColor: comps.map((m) => (App.f.comp && m !== App.f.comp ? c.cor + '55' : c.cor)), borderColor: '#fff', borderWidth: { top: 2 }, borderSkipped: false, borderRadius: 0, maxBarThickness: 46 }))
      },
      options: {
        scales: { x: { ...eixoCat, stacked: true }, y: { ...eixoVal('horas'), stacked: true } },
        plugins: { tooltip: { filter: (it) => it.raw > 0, callbacks: {
          title: (it) => 'Competência ' + U.rotuloCompLongo(comps[it[0].dataIndex]),
          label: (it) => ` ${it.dataset.label}: ${U.horas(it.raw)}`,
          footer: (it) => { const m = comps[it[0].dataIndex]; const a = Aall.absComp[m]; return 'Total: ' + U.horas(Aall.porComp[m].h) + ' · ' + Aall.porComp[m].n + ' ocorrências' + (a && a.trab ? ' · absenteísmo ' + U.pct(a.aus / (a.trab + a.aus) * 100) : ' · absenteísmo: sem horas trabalhadas'); } } } },
        onClick: (e, els) => { if (els.length) { App.f.comp = comps[els[0].index]; document.getElementById('fComp').value = App.f.comp; App.render(); } },
        onHover: (e, els) => { e.native.target.style.cursor = els.length ? 'pointer' : 'default'; }
      }
    });

    // 6) Índice de absenteísmo por UT vs meta  (análise adicional 1)
    const meta = APP_CONFIG.META_ABSENTEISMO;
    const abs = Object.entries(A.absUT).map(([f, a]) => ({ f: +f, aus: a.aus, trab: a.trab, pct: a.trab + a.aus > 0 ? a.aus / (a.trab + a.aus) * 100 : 0 })).filter((x) => x.trab > 0).sort((a, b) => b.pct - a.pct).slice(0, 15);
    const wAbs = $('wAbs');
    if (!A.temBase) { if (wAbs) wAbs.innerHTML = vazio(A.semBase.length ? `Sem horas trabalhadas importadas para ${listaSem}. Importe o relatório de horas trabalhadas desse período (ex.: "Resumo Ocorrências… Excel 2") para calcular o índice.` : 'Importe o relatório com as horas trabalhadas (ex.: "Resumo Ocorrências… Excel 2") para calcular o índice.'); }
    else {
      wAbs.style.height = Math.max(280, abs.length * 26 + 40) + 'px';
      novo('cAbs', {
        type: 'bar',
        data: { labels: abs.map((x) => rotuloCurto(App.nomeUT(x.f), 38)), datasets: [{ label: 'Absenteísmo', data: abs.map((x) => x.pct), backgroundColor: abs.map((x) => (x.pct > meta ? '#ff460a' : '#232323')), borderSkipped: 'start', barThickness: 14 }] },
        options: {
          indexAxis: 'y', scales: { x: { ...eixoVal('%'), ticks: { callback: (v) => U.n1(v) + '%' }, suggestedMax: meta * 1.5 }, y: eixoCat },
          plugins: { tooltip: { callbacks: { title: (it) => App.nomeUT(abs[it[0].dataIndex].f), label: (it) => { const x = abs[it.dataIndex]; return [` Absenteísmo: ${U.pct(x.pct)} (meta ${U.n1(meta)}%)`, ` Ausência: ${U.horas(x.aus)} · Trabalhadas: ${U.horas(x.trab)}`]; } } } },
          onClick: (e, els) => { if (els.length) App.definirFiltro('ut', abs[els[0].index].f); }
        },
        plugins: [{ id: 'meta', afterDatasetsDraw(ch) {
          const x = ch.scales.x.getPixelForValue(meta); const { top, bottom } = ch.chartArea; const ctx = ch.ctx;
          ctx.save(); ctx.strokeStyle = '#9c3022'; ctx.setLineDash([5, 4]); ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, top); ctx.lineTo(x, bottom); ctx.stroke();
          ctx.setLineDash([]); ctx.fillStyle = '#9c3022'; ctx.font = '500 11px "IBM Plex Sans"'; ctx.textAlign = 'left'; ctx.fillText('meta ' + U.n1(meta) + '%', x + 4, top + 10); ctx.restore();
        } }]
      });
    }

    // 7) Mapa de calor dia da semana × tipo  (análise adicional 2)
    const calor = $('calor');
    if (oc.length) {
      let max = 0; ORDEM_DIAS.forEach((d) => catPresentes.forEach((c) => { max = Math.max(max, (A.porDia[d] || {})[c.id] || 0); }));
      const escala = (v) => {
        if (!v) return { bg: '#f6f6f6', fg: '#b5b5b5' };
        const t = v / max; // rampa sequencial laranja (25% → 100% → 145%)
        const stops = [[255, 215, 204], [255, 167, 139], [255, 70, 10], [156, 48, 34]];
        const p = t * (stops.length - 1); const i = Math.min(Math.floor(p), stops.length - 2); const f = p - i;
        const c = stops[i].map((x, k) => Math.round(x + (stops[i + 1][k] - x) * f));
        return { bg: `rgb(${c})`, fg: t > 0.45 ? '#fff' : '#232323' };
      };
      const totDia = (d) => catPresentes.reduce((s, c) => s + ((A.porDia[d] || {})[c.id] || 0), 0);
      calor.innerHTML = `<table class="calor"><thead><tr><th></th>${catPresentes.map((c) => `<th title="${c.id}">${U.esc(c.id.replace('Falta ', 'F. ').replace(' médico', '').replace(' antecipada', ''))}</th>`).join('')}<th>Total</th></tr></thead><tbody>
        ${ORDEM_DIAS.map((d) => `<tr><th class="lin">${DIAS[d]}</th>${catPresentes.map((c) => { const v = (A.porDia[d] || {})[c.id] || 0; const s = escala(v); return `<td style="background:${s.bg};color:${s.fg}" title="${DIAS[d]} · ${c.id}: ${v} ocorrência(s)">${v || ''}</td>`; }).join('')}<td style="font-weight:600">${totDia(d) || ''} <span style="font-weight:300;color:#8a8a8a;font-size:11px">${A.n ? U.n0(totDia(d) / A.n * 100) + '%' : ''}</span></td></tr>`).join('')}
        </tbody></table>`;
    } else calor.innerHTML = vazio('Sem dados');

    // 8) Tabela por colaborador
    tabela(A);

    // Sugestões (resumo)
    const sugs = Sugestoes.gerar(oc, hb, A);
    $('sugResumo').innerHTML = sugs.length ? sugs.slice(0, 3).map(Sugestoes.cartao).join('') : '<div class="vazio" style="min-height:60px">Nenhuma ação sugerida para os filtros atuais.</div>';
  }

  let ordem = { campo: 'h', desc: true };
  function tabela(A) {
    const linhas = Object.values(A.porColab).map((p) => ({
      id: p.id, nome: App.nomeColab(p.id), ut: [...p.uts].map((u) => App.nomeUT(u)).join(', '), n: p.n,
      fi: p.cat['Falta injustificada'] || 0, at: p.cat['Atestado médico'] || 0, bh: p.cat['Falta compensada (BH)'] || 0,
      as: (p.cat['Atraso'] || 0) + (p.cat['Saída antecipada'] || 0) + (p.cat['Outras ausências'] || 0), h: p.h
    }));
    const max = Math.max(1, ...linhas.map((l) => l.h));
    const cols = [['nome', 'Colaborador'], ['id', 'RE'], ['ut', 'UT'], ['n', 'Ocorr.', 1], ['fi', 'Falta inj. (h)', 1], ['at', 'Atestado (h)', 1], ['bh', 'Falta BH (h)', 1], ['as', 'Atraso/saída/outras (h)', 1], ['h', 'Total (h)', 1]];
    const desenhar = () => {
      const q = U.norm(($('busca') || {}).value || '');
      const vis = linhas.filter((l) => !q || U.norm(l.nome).includes(q) || String(l.id).includes(q))
        .sort((a, b) => { const x = a[ordem.campo], y = b[ordem.campo]; const r = typeof x === 'number' ? x - y : String(x).localeCompare(String(y)); return ordem.desc ? -r : r; });
      $('tabInfo').textContent = vis.length + ' colaborador(es) · clique no nome para filtrar';
      $('tabColab').innerHTML = `<table class="t"><thead><tr>${cols.map(([k, t, num]) => `<th class="${num ? 'num' : ''}" data-k="${k}">${t} ${ordem.campo === k ? `<span class="seta">${ordem.desc ? '▼' : '▲'}</span>` : ''}</th>`).join('')}</tr></thead><tbody>
        ${vis.map((l) => `<tr><td style="white-space:nowrap"><a href="#" data-colab="${l.id}" title="${U.esc(l.nome)}" style="color:#232323;font-weight:500;text-decoration:none">${U.esc(rotuloCurto(l.nome, 28))}</a></td><td>${l.id}</td><td style="font-size:12px;color:#5b5b5b;white-space:nowrap" title="${U.esc(l.ut)}">${U.esc(rotuloCurto(l.ut, 26))}</td>
          <td class="num">${l.n}</td><td class="num">${U.n1(l.fi)}</td><td class="num">${U.n1(l.at)}</td><td class="num">${U.n1(l.bh)}</td><td class="num">${U.n1(l.as)}</td>
          <td class="num" style="white-space:nowrap"><b style="font-weight:600">${U.n1(l.h)}</b><span class="barrinha" style="width:${Math.round(l.h / max * 60)}px"></span></td></tr>`).join('')}
        </tbody></table>`;
      $('tabColab').querySelectorAll('th').forEach((th) => th.onclick = () => { const k = th.dataset.k; ordem = { campo: k, desc: ordem.campo === k ? !ordem.desc : true }; desenhar(); });
      $('tabColab').querySelectorAll('a[data-colab]').forEach((a) => a.onclick = (e) => { e.preventDefault(); App.definirFiltro('colab', a.dataset.colab); });
    };
    desenhar();
    $('busca').oninput = desenhar;
    $('btnCSV').onclick = () => {
      U.baixarCSV('ausencias_por_colaborador.csv', [cols.map((c) => c[1]), ...linhas.sort((a, b) => b.h - a.h).map((l) => [l.nome, l.id, l.ut, l.n, U.n2(l.fi), U.n2(l.at), U.n2(l.bh), U.n2(l.as), U.n2(l.h)])]);
    };
  }

  window.Dashboard = { render, destruir, agregar };
})();
