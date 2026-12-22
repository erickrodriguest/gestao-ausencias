// =====================================================================
// Atestados médicos (Manserv Med) — disponível para todos os usuários
//  Aba 1 · Abonados e prazo de 48h (alerta para abertura de chamado)
//  Aba 2 · Monitoramento: CID, frequência de envio e afastamentos (INSS)
//  Aba 3 · Recusados por motivos diferentes de "tempo de envio expirado"
// Cada usuário vê somente as UTs sob sua responsabilidade (regra do banco).
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  let dados = { lista: [], trat: [] };
  let est = { aba: 'abonados', geop: '', cart: '', ut: [], periodo: '90', busca: '', verResolvidos: false, nivel: '' };

  // ------------------------------------------------------------ utilidades
  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
  const dias = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 86400000);
  const somaDias = (iso, n) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const mascaraCPF = (c) => { c = String(c || '').padStart(11, '0'); return `***.${c.slice(3, 6)}.${c.slice(6, 9)}-**`; };
  const nomeBonito = (n) => !n ? '(nome não identificado)' : String(n).toLowerCase().replace(/(^|\s)(\S)/g, (m, a, b) => a + b.toUpperCase()).replace(/\b(De|Da|Do|Dos|Das|E)\b/g, (x) => x.toLowerCase());
  const grupoCID = (c) => (c ? String(c).slice(0, 3) : null);

  function classe(status) {
    const n = U.norm(status);
    if (/alem das 48|tempo de envio expirado|expirad/.test(n)) return 'expirado';
    if (/em processamento|em analise/.test(n)) return 'pendente';
    if (n.includes('abonado') && !n.includes('nao abonado')) return 'abonado';
    return 'recusado';
  }

  // Feriados nacionais (para contar dias úteis)
  const feriadosCache = {};
  function feriados(ano) {
    if (feriadosCache[ano]) return feriadosCache[ano];
    const a = ano % 19, b = Math.floor(ano / 100), c = ano % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
      h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
      mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
    const pascoa = U.isoData(ano, mes, dia);
    const fixos = ['01-01', '04-21', '05-01', '09-07', '10-12', '11-02', '11-15', '11-20', '12-25'].map((x) => `${ano}-${x}`);
    return (feriadosCache[ano] = new Set([...fixos, somaDias(pascoa, -2), somaDias(pascoa, -48), somaDias(pascoa, -47)]));
  }
  const diaUtil = (iso) => { const w = U.diaSemana(iso); return w !== 0 && w !== 6 && !feriados(+iso.slice(0, 4)).has(iso); };
  function diasUteisEntre(ini, fim) { let n = 0, d = ini; while (d < fim) { d = somaDias(d, 1); if (diaUtil(d)) n++; if (n > 30) break; } return n; }

  const tratDe = (ref, tipo) => dados.trat.filter((t) => t.referencia === ref && (!tipo || t.tipo === tipo)).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));

  // ------------------------------------------------------------ preparação dos dados
  function filtrar() {
    const fs = App.escopoDe(est.geop, est.cart);
    const us = new Set((est.ut || []).map(String));
    const lim = est.periodo === 'todos' ? null : somaDias(hoje(), -Number(est.periodo));
    const q = U.norm(est.busca);
    return dados.lista.filter((a) =>
      (!fs || fs.has(Number(a.id_folha))) && (!us.size || us.has(String(a.id_folha))) &&
      (!lim || (a.data_envio || '') >= lim) &&
      (!q || U.norm(a.paciente).includes(q) || String(a.cpf).includes(q.replace(/\D/g, '') || '§')));
  }

  function analisar(lista) {
    // consulta = mesmo colaborador + mesma data de consulta
    const porConsulta = {};
    for (const a of lista) { const k = a.cpf + '|' + (a.data_consulta || a.data_envio); (porConsulta[k] = porConsulta[k] || []).push(a); }
    const temAbonado = (a) => (porConsulta[a.cpf + '|' + (a.data_consulta || a.data_envio)] || []).some((x) => x.classe === 'abonado');

    // Aba 1 · abonados (um por consulta) e alertas de prazo
    const abonados = Object.values(porConsulta).map((g) => g.filter((x) => x.classe === 'abonado').sort((a, b) => String(b.data_verificacao || '').localeCompare(String(a.data_verificacao || '')))[0]).filter(Boolean);
    const expirados = lista.filter((a) => a.classe === 'expirado').map((a) => {
      const r = { a, resolvido: temAbonado(a), chamado: tratDe(a.chave, 'chamado')[0] || null };
      if (!a.data_consulta) { r.situacao = 'verificar'; r.motivo = 'Data da consulta não identificada no atestado.'; }
      else {
        r.corridos = dias(a.data_consulta, a.data_envio); r.uteis = r.corridos >= 0 ? diasUteisEntre(a.data_consulta, a.data_envio) : null;
        if (r.corridos < 0 || r.corridos > 365) { r.situacao = 'verificar'; r.motivo = `Data da consulta inconsistente (${U.dataBR(a.data_consulta)}): provável erro de leitura do documento.`; }
        else if (r.corridos <= 2) { r.situacao = 'chamado'; r.motivo = r.corridos === 0 ? 'Enviado no mesmo dia da consulta: dentro do prazo de 48h.' : `Enviado ${r.corridos} dia(s) após a consulta: dentro do prazo de 48h.`; }
        else if (r.uteis <= 2) { r.situacao = 'verificar'; r.motivo = `${r.corridos} dias corridos, mas apenas ${r.uteis} dia(s) útil(eis) (fim de semana/feriado). Confirme se o prazo conta dias úteis.`; }
        else { r.situacao = 'fora'; r.motivo = `Enviado ${r.corridos} dias após a consulta: fora do prazo.`; }
      }
      return r;
    });
    // o mesmo atestado reenviado várias vezes (leituras diferentes) vira um único alerta
    const grupos = {};
    for (const r of expirados) {
      const k = r.a.cpf + '|' + (r.a.data_consulta || '') + '|' + r.a.data_envio;
      if (!grupos[k]) { grupos[k] = { ...r, chaves: [r.a.chave], envios: r.a.qtd_envios || 1 }; continue; }
      const g = grupos[k]; g.chaves.push(r.a.chave); g.envios += r.a.qtd_envios || 1;
      g.resolvido = g.resolvido || r.resolvido; g.chamado = g.chamado || r.chamado;
    }
    const expiradosAgr = Object.values(grupos);
    const alertasPrazo = expiradosAgr.filter((r) => !r.resolvido && (r.situacao === 'chamado' || r.situacao === 'verificar'));

    // Aba 3 · recusados (exceto "tempo de envio expirado")
    const recusados = lista.filter((a) => a.classe === 'recusado').map((a) => ({ a, resolvido: temAbonado(a), trat: tratDe(a.chave, 'recusa')[0] || null }));

    // Aba 2 · monitoramento por colaborador (somente atestados abonados contam dias)
    const porCPF = {};
    for (const a of lista) {
      const p = porCPF[a.cpf] || (porCPF[a.cpf] = { cpf: a.cpf, nome: a.paciente, id_folha: a.id_folha, nome_ut: a.nome_ut, envios: 0, todos: [], abon: [] });
      if (String(a.paciente || '').length > String(p.nome || '').length && a.paciente === a.paciente.toUpperCase()) p.nome = a.paciente;
      p.envios += a.qtd_envios || 1; p.todos.push(a);
    }
    for (const g of Object.values(porConsulta)) {
      const ab = g.filter((x) => x.classe === 'abonado'); if (!ab.length) continue;
      const m = ab.reduce((x, y) => ((y.dias_afastamento || 0) > (x.dias_afastamento || 0) ? y : x));
      porCPF[m.cpf].abon.push({ data: m.data_consulta || m.data_envio, dias: Math.max(1, Math.round(m.dias_afastamento || 1)), cid: m.cid, chave: m.chave });
    }
    const pessoas = Object.values(porCPF).map((p) => monitorar(p)).sort((a, b) => b.peso - a.peso);
    return { abonados, expirados: expiradosAgr, alertasPrazo, recusados, pessoas };
  }

  function monitorar(p) {
    const ab = p.abon.sort((a, b) => a.data.localeCompare(b.data));
    const alertas = [];
    const add = (nivel, titulo, texto, base) => alertas.push({ nivel, titulo, texto, base });
    // 1) atestado único acima de 15 dias
    for (const x of ab) if (x.dias > 15) add('critica', 'Afastamento acima de 15 dias', `Atestado de ${x.dias} dias a partir de ${U.dataBR(x.data)}. A empresa paga os 15 primeiros dias; a partir do 16º dia o colaborador deve ser encaminhado ao INSS.`, 'Lei 8.213/1991, art. 60, § 3º; Decreto 3.048/1999, art. 75');
    // 2) soma pela mesma doença (grupo do CID) em 60 dias
    const grupos = {};
    for (const x of ab) if (x.cid) (grupos[grupoCID(x.cid)] = grupos[grupoCID(x.cid)] || []).push(x);
    let maxSoma = 0;
    for (const [g, xs] of Object.entries(grupos)) {
      for (let i = 0; i < xs.length; i++) {
        const jan = xs.filter((y) => y.data >= xs[i].data && dias(xs[i].data, y.data) <= 60);
        const soma = jan.reduce((s, y) => s + y.dias, 0);
        if (jan.length < 2) continue;
        maxSoma = Math.max(maxSoma, soma);
        if (soma > 15) { add('critica', 'Soma de atestados pela mesma doença acima de 15 dias em 60 dias', `${jan.length} atestados do grupo CID ${g} entre ${U.dataBR(jan[0].data)} e ${U.dataBR(jan[jan.length - 1].data)}, somando ${soma} dias. Os atestados pela mesma doença em até 60 dias são somados: encaminhar ao INSS.`, 'Decreto 3.048/1999, art. 75, §§ 4º e 5º'); break; }
        if (soma >= 10) { add('alta', 'Próximo do limite de 15 dias pela mesma doença', `${jan.length} atestados do grupo CID ${g} somam ${soma} dias em 60 dias. Mais ${16 - soma} dia(s) pela mesma doença exigem o encaminhamento ao INSS.`, 'Decreto 3.048/1999, art. 75, §§ 4º e 5º'); break; }
        if (jan.length >= 2) { add('media', 'Recorrência do mesmo CID', `${jan.length} atestados do grupo CID ${g} em até 60 dias (${soma} dias no total).`, 'Acompanhamento ocupacional (PCMSO, NR-7)'); break; }
      }
    }
    // 3) frequência de atestados
    for (let i = 0; i < ab.length; i++) {
      const em30 = ab.filter((y) => y.data >= ab[i].data && dias(ab[i].data, y.data) <= 30).length;
      if (em30 >= 3) { add('media', 'Frequência elevada de atestados', `${em30} atestados abonados em 30 dias (a partir de ${U.dataBR(ab[i].data)}).`, 'Acompanhamento ocupacional (PCMSO, NR-7)'); break; }
    }
    if (!alertas.some((x) => x.titulo.startsWith('Frequência')) && ab.length >= 4 && dias(ab[0].data, ab[ab.length - 1].data) <= 90) add('media', 'Frequência elevada de atestados', `${ab.length} atestados abonados em até 90 dias.`, 'Acompanhamento ocupacional (PCMSO, NR-7)');
    // 4) saúde mental (CID grupo F)
    const f = ab.filter((x) => /^F/.test(x.cid || ''));
    if (f.length) add(f.length >= 2 ? 'alta' : 'media', 'Atestado com CID do grupo F (saúde mental)', `${f.length} atestado(s) do grupo F, somando ${f.reduce((s, x) => s + x.dias, 0)} dia(s). Acione a medicina do trabalho e considere os fatores de risco psicossociais.`, 'NR-1 (riscos psicossociais no GRO, vigente desde 26/05/2026); NR-7');
    // 5) muitos reenvios
    const reenv = p.todos.filter((a) => (a.qtd_envios || 1) >= 5).length;
    if (reenv) add('baixa', 'Muitos reenvios do mesmo atestado', `${reenv} atestado(s) enviados 5 vezes ou mais. Oriente o colaborador sobre o uso do aplicativo.`, 'Orientação operacional');
    const peso = { critica: 1000, alta: 100, media: 10, baixa: 1 };
    alertas.sort((a, b) => peso[b.nivel] - peso[a.nivel]);
    const totalDias = ab.reduce((s, x) => s + x.dias, 0);
    const cids = {}; for (const x of ab) if (x.cid) cids[x.cid] = (cids[x.cid] || 0) + 1;
    return { ...p, ab, alertas, totalDias, maxSoma, cids, peso: alertas.reduce((s, x) => s + peso[x.nivel], 0) + totalDias / 1000,
      critico: alertas.some((x) => x.nivel === 'critica'), tratado: tratDe(p.cpf, 'afastamento')[0] || null };
  }

  // ------------------------------------------------------------ render
  async function carregar() {
    const [lista, trat] = await Promise.all([DB.atestados(), DB.tratativas()]);
    for (const a of lista) { a.classe = classe(a.status); a.id_folha = Number(a.id_folha); a.data_envio = a.data_envio && String(a.data_envio).slice(0, 10); a.data_consulta = a.data_consulta && String(a.data_consulta).slice(0, 10); a.data_termino = a.data_termino && String(a.data_termino).slice(0, 10); a.dias_afastamento = a.dias_afastamento === null ? null : Number(a.dias_afastamento); }
    dados = { lista, trat };
  }

  async function atualizarBadge(forcar) {
    const b = $('badgeAtestados'); if (!b) return;
    try {
      if (forcar || !dados.lista.length) await carregar();
      const R = analisar(dados.lista);
      const n = R.alertasPrazo.filter((r) => !r.chamado).length + R.pessoas.filter((p) => p.critico && !p.tratado).length;
      b.textContent = n; b.title = `${n} pendência(s): chamados a abrir e afastamentos a encaminhar`; b.classList.toggle('hidden', !n);
    } catch (e) { b.classList.add('hidden'); }
  }

  async function render() {
    const cont = $('conteudo');
    cont.innerHTML = '<div class="carregando"><div class="giro"></div>Carregando atestados…</div>';
    try { await carregar(); }
    catch (e) {
      console.error(e);
      cont.innerHTML = `<div class="card"><div class="vazio" style="min-height:220px"><b style="font-weight:600;color:#232323">A área de Atestados ainda não está ativa no banco de dados.</b>
        ${App.ehAdmin() ? 'Execute o arquivo <code>supabase/04_atestados.sql</code> no SQL Editor do Supabase (veja ATUALIZACAO-4.md).' : 'Avise a administração para concluir a atualização do sistema.'}<br><small>${U.esc(e.message || '')}</small></div></div>`;
      return;
    }
    if (!dados.lista.length) {
      cont.innerHTML = `<div class="card"><div class="vazio" style="min-height:260px"><b style="font-weight:600;color:#232323;font-size:16px">Nenhum atestado importado ainda</b>
        ${App.ehAdmin() ? 'Importe o relatório <b>Manserv Med</b> em <a href="#importar">Importar relatórios</a>.' : 'Assim que a administração importar o relatório do Manserv Med, os atestados das suas UTs aparecerão aqui.'}</div></div>`;
      return;
    }
    desenhar();
  }

  function desenhar() {
    const lista = filtrar();
    const R = analisar(lista);
    const escopo = App.escopoDe(est.geop, est.cart);
    const utsCom = [...new Map(dados.lista.filter((a) => !escopo || escopo.has(Number(a.id_folha))).map((a) => [String(a.id_folha), a.nome_ut || App.nomeUT(a.id_folha)])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    est.ut = (est.ut || []).filter((v) => utsCom.some(([f]) => f === String(v)));
    const coords = App.coordsDoGeop(est.geop);
    const pendPrazo = R.alertasPrazo.filter((r) => !r.chamado).length;
    const pendAfast = R.pessoas.filter((p) => p.critico && !p.tratado).length;
    const pendRec = R.recusados.filter((r) => !r.resolvido && !r.trat).length;
    const ultimaEnvio = dados.lista.reduce((m, a) => (a.data_envio > m ? a.data_envio : m), '');
    const kpi = (v, rot, d, cls = '') => `<div class="kpi ${cls}"><div class="v">${v}</div><div class="r">${rot}</div><div class="d">${d || ''}</div></div>`;

    $('conteudo').innerHTML = `
      ${pendPrazo || pendAfast ? `<div class="alerta-base alerta-forte" role="alert"><b>Atenção:</b>
        ${pendPrazo ? `<a href="#" data-ir="abonados"><b>${pendPrazo}</b> atestado(s) marcados como "tempo de envio expirado" precisam de verificação ou abertura de chamado</a>` : ''}
        ${pendPrazo && pendAfast ? ' · ' : ''}
        ${pendAfast ? `<a href="#" data-ir="monitoramento"><b>${pendAfast}</b> colaborador(es) com afastamento que exige encaminhamento ao INSS</a>` : ''}</div>` : ''}
      <section class="filtros-planos card filtros-atest">
        ${App.podeCarteira() && !App.ehGeop() && App.listaGeops().length ? `<label>GEOP<select id="aGeop"><option value="">Todos</option>${App.listaGeops().map((g) => `<option value="${U.esc(g.email)}">${U.esc(g.nome)}</option>`).join('')}</select></label>` : ''}
        ${App.podeCarteira() && App.listaCarteiras().length ? `<label>Carteira<select id="aCart"><option value="">Todas</option>${coords.map((c) => `<option value="${U.esc(c.email)}">${U.esc(c.nome)}</option>`).join('')}</select></label>` : ''}
        <div class="ms-rotulo"><span>UTs</span><div id="aUT" class="claro"></div></div>
        <label>Período (data de envio)<select id="aPer"><option value="30">Últimos 30 dias</option><option value="60">Últimos 60 dias</option><option value="90">Últimos 90 dias</option><option value="todos">Todo o período</option></select></label>
        <label class="cresce">Buscar colaborador<input id="aBusca" placeholder="Nome ou CPF" value="${U.esc(est.busca)}"></label>
        <span class="dica" style="align-self:center">Último envio importado: ${U.dataBR(ultimaEnvio)}</span>
      </section>
      <section class="kpis kpis-5">
        ${kpi(U.n0(R.abonados.length), 'Atestados abonados', 'um por consulta')}
        ${kpi(U.n0(R.abonados.reduce((s, a) => s + Math.max(1, Math.round(a.dias_afastamento || 1)), 0)), 'Dias de afastamento abonados')}
        ${kpi(U.n0(new Set(lista.map((a) => a.cpf)).size), 'Colaboradores com envio')}
        ${kpi(U.n0(lista.filter((a) => a.classe === 'pendente').length), 'Em análise no Manserv Med')}
        ${kpi(U.n0(pendPrazo), 'Chamados a abrir (48h)', '', pendPrazo ? 'kpi-alerta' : '')}
        ${kpi(U.n0(pendAfast), 'Afastamentos para o INSS', '', pendAfast ? 'kpi-alerta' : '')}
      </section>
      <div class="abas" role="tablist">
        <button type="button" role="tab" data-aba="abonados" class="${est.aba === 'abonados' ? 'on' : ''}">Abonados e prazo de 48h ${pendPrazo ? `<b class="pilula">${pendPrazo}</b>` : ''}</button>
        <button type="button" role="tab" data-aba="monitoramento" class="${est.aba === 'monitoramento' ? 'on' : ''}">Monitoramento de CID e frequência ${pendAfast ? `<b class="pilula">${pendAfast}</b>` : ''}</button>
        <button type="button" role="tab" data-aba="recusados" class="${est.aba === 'recusados' ? 'on' : ''}">Recusados ${pendRec ? `<b class="pilula cinza">${pendRec}</b>` : ''}</button>
      </div>
      <div id="painelAt"></div>`;
    const sel = (id, v, fn) => { const el = $(id); if (!el) return; el.value = v; el.onchange = (e) => { fn(e.target.value); desenhar(); }; };
    sel('aGeop', est.geop, (v) => { est.geop = v; est.cart = ''; est.ut = []; });
    sel('aCart', est.cart, (v) => { est.cart = v; est.ut = []; });
    U.multiSelect($('aUT'), { opcoes: utsCom, valores: est.ut, todos: 'Todas as UTs', rotuloPlural: 'UTs selecionadas', id: 'aUTbtn', onChange: (v) => { est.ut = v; desenhar(); } });
    sel('aPer', est.periodo, (v) => { est.periodo = v; });
    $('aBusca').oninput = (e) => { est.busca = e.target.value; clearTimeout(desenhar._t); desenhar._t = setTimeout(() => { desenhar(); const b = $('aBusca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 350); };
    document.querySelectorAll('[data-aba]').forEach((b) => b.onclick = () => { est.aba = b.dataset.aba; desenhar(); });
    document.querySelectorAll('[data-ir]').forEach((a) => a.onclick = (e) => { e.preventDefault(); est.aba = a.dataset.ir; desenhar(); });
    ({ abonados: abaAbonados, monitoramento: abaMonitor, recusados: abaRecusados })[est.aba](R);
    ligarAcoes(R); ligarNivel();
  }

  // ------------------------------------------------------------ aba 1
  function abaAbonados(R) {
    const ordem = { chamado: 0, verificar: 1 };
    const alertas = R.alertasPrazo.sort((a, b) => (a.chamado ? 1 : 0) - (b.chamado ? 1 : 0) || ordem[a.situacao] - ordem[b.situacao]);
    const fora = R.expirados.filter((r) => r.situacao === 'fora' && !r.resolvido);
    const resolv = R.expirados.filter((r) => r.resolvido);
    const linhaAlerta = (r) => `<tr class="${r.chamado ? 'tratado' : ''}">
      <td><b>${U.esc(nomeBonito(r.a.paciente))}</b><br><small>${mascaraCPF(r.a.cpf)} · ${U.esc(r.a.nome_ut || App.nomeUT(r.a.id_folha))}</small></td>
      <td>${U.dataBR(r.a.data_consulta) || '–'}</td><td>${U.dataBR(r.a.data_envio)}${r.envios > 1 ? `<br><small>${r.envios} envios</small>` : ''}</td>
      <td>${r.situacao === 'chamado' ? '<span class="chip u-critica">Abrir chamado</span>' : '<span class="chip u-media">Verificar</span>'}<br><small>${U.esc(r.motivo)}</small></td>
      <td style="white-space:nowrap">${r.chamado ? `<span class="chip s-concluido">Chamado ${U.esc(r.chamado.protocolo)}</span><br><small>${U.esc(r.chamado.autor_nome || '')} · ${U.dataBR(String(r.chamado.criado_em).slice(0, 10))}</small>`
        : `<button class="btn btn-primario btn-mini" data-chamado="${U.esc(r.a.chave)}" type="button">Registrar chamado</button> <button class="btn btn-linha btn-mini" data-copiar="${U.esc(r.a.chave)}" type="button" title="Copia os dados para colar no chamado">Copiar dados</button>`}</td></tr>`;
    $('painelAt').innerHTML = `
      <section class="card">
        <div class="card-topo"><div><h3>Notificações: "tempo de envio expirado" que pedem chamado</h3>
          <div class="ajuda">Atestados recusados por envio além das 48h, mas que foram enviados dentro do prazo ou têm data de consulta inconsistente. Abra um chamado no Manserv Med e registre o número aqui.</div></div></div>
        ${alertas.length ? `<div class="tabela-wrap" style="max-height:none"><table class="t"><thead><tr><th>Colaborador</th><th>Consulta</th><th>Envio</th><th>Análise</th><th>Chamado</th></tr></thead><tbody>${alertas.map(linhaAlerta).join('')}</tbody></table></div>`
          : '<div class="vazio ok-vazio">✓ Nenhum atestado expirado indevidamente no período.</div>'}
        ${fora.length || resolv.length ? `<details class="mais"><summary>${fora.length} expirado(s) confirmado(s) fora do prazo · ${resolv.length} resolvido(s) por reenvio abonado</summary>
          <table class="t"><tbody>${[...fora, ...resolv].map((r) => `<tr><td>${U.esc(nomeBonito(r.a.paciente))}</td><td>${U.esc(r.a.nome_ut || '')}</td><td>Consulta ${U.dataBR(r.a.data_consulta) || '–'} · envio ${U.dataBR(r.a.data_envio)}</td><td><small>${r.resolvido ? 'Outro envio da mesma consulta foi abonado.' : U.esc(r.motivo)}</small></td></tr>`).join('')}</tbody></table></details>` : ''}
      </section>
      <section class="card">
        <div class="card-topo"><div><h3>Atestados abonados</h3><div class="ajuda">${R.abonados.length} atestado(s) · um registro por consulta (reenvios agrupados)</div></div>
          <div class="ferr"><button type="button" id="csvAb">Exportar CSV</button></div></div>
        <div class="tabela-wrap"><table class="t"><thead><tr><th>Colaborador</th><th>UT</th><th>Consulta</th><th>Término</th><th class="num">Dias</th><th>CID</th><th>Tipo</th><th class="num">Envios</th><th>Enviado em</th></tr></thead><tbody>
          ${R.abonados.sort((a, b) => String(b.data_envio).localeCompare(String(a.data_envio))).map((a) => `<tr><td><b>${U.esc(nomeBonito(a.paciente))}</b><br><small>${mascaraCPF(a.cpf)}</small></td><td><small>${U.esc(a.nome_ut || App.nomeUT(a.id_folha))}</small></td>
            <td>${U.dataBR(a.data_consulta)}</td><td>${U.dataBR(a.data_termino)}</td><td class="num">${a.dias_afastamento ?? '–'}</td><td>${U.esc(a.cid || '–')}</td>
            <td><small>${/SUS/i.test(a.tipo_documento || '') ? 'SUS' : 'Particular/convênio'}</small></td><td class="num">${a.qtd_envios || 1}</td><td>${U.dataBR(a.data_envio)}</td></tr>`).join('')}
        </tbody></table></div>
      </section>`;
    $('csvAb').onclick = () => U.baixarCSV('atestados_abonados.csv', [['Colaborador', 'CPF', 'UT', 'Consulta', 'Término', 'Dias', 'CID', 'Tipo', 'Envios', 'Enviado em'],
      ...R.abonados.map((a) => [a.paciente, a.cpf, a.nome_ut, U.dataBR(a.data_consulta), U.dataBR(a.data_termino), a.dias_afastamento, a.cid, a.tipo_documento, a.qtd_envios, U.dataBR(a.data_envio)])]);
  }

  // ------------------------------------------------------------ aba 2
  function abaMonitor(R) {
    const NIVEIS = ['critica', 'alta', 'media', 'baixa'];
    const nivelDe = (p) => NIVEIS.find((n) => p.alertas.some((x) => x.nivel === n));
    const todosCom = R.pessoas.filter((p) => p.alertas.length);
    const contNivel = Object.fromEntries(NIVEIS.map((n) => [n, todosCom.filter((p) => nivelDe(p) === n).length]));
    const com = todosCom.filter((p) => !est.nivel || nivelDe(p) === est.nivel);
    const niv = { critica: ['Crítico', 'u-critica'], alta: ['Alto', 'u-alta'], media: ['Médio', 'u-media'], baixa: ['Baixo', 'u-baixa'] };
    const gruposCID = {};
    for (const p of R.pessoas) for (const x of p.ab) if (x.cid) { const g = grupoCID(x.cid); const o = gruposCID[g] || (gruposCID[g] = { n: 0, d: 0, p: new Set() }); o.n++; o.d += x.dias; o.p.add(p.cpf); }
    const topCID = Object.entries(gruposCID).sort((a, b) => b[1].d - a[1].d).slice(0, 12);
    const maxD = Math.max(1, ...topCID.map(([, v]) => v.d));
    $('painelAt').innerHTML = `
      <section class="grade g-21">
        <div class="card">
          <div class="card-topo"><div><h3>Pontos de atenção por colaborador</h3><div class="ajuda">Regras: afastamento acima de 15 dias, soma pela mesma doença (CID) em 60 dias, recorrência, frequência e saúde mental</div></div></div>
          <div class="seg" role="group" aria-label="Filtrar por nível">
            <button type="button" data-nivel="" class="${!est.nivel ? 'on' : ''}">Todos <b>${todosCom.length}</b></button>
            ${NIVEIS.map((n) => `<button type="button" data-nivel="${n}" class="${est.nivel === n ? 'on' : ''}"><i class="dot ${n}"></i>${niv[n][0]} <b>${contNivel[n]}</b></button>`).join('')}
          </div>
          ${com.length ? `<div class="lista-monit">${com.map((p) => `
            <article class="monit ${p.critico ? 'critico' : ''} ${p.tratado ? 'tratado' : ''}">
              <header><div><b>${U.esc(nomeBonito(p.nome))}</b><small>${mascaraCPF(p.cpf)} · ${U.esc(p.nome_ut || App.nomeUT(p.id_folha))}</small></div>
                <div class="monit-num"><span><b>${p.ab.length}</b> atestados</span><span><b>${p.totalDias}</b> dias</span><span><b>${p.envios}</b> envios</span></div></header>
              <ul>${p.alertas.map((x) => `<li><span class="chip ${niv[x.nivel][1]}">${niv[x.nivel][0]}</span> <b>${U.esc(x.titulo)}.</b> ${U.esc(x.texto)} <small class="base-legal">${U.esc(x.base)}</small></li>`).join('')}</ul>
              <div class="cids">${Object.entries(p.cids).map(([c, n]) => `<span class="tag">${U.esc(c)}${n > 1 ? ' ×' + n : ''}</span>`).join('')}</div>
              <div class="monit-acoes">
                ${p.tratado ? `<span class="chip s-concluido">Encaminhado: ${U.esc(p.tratado.protocolo || p.tratado.texto || '')}</span><small>${U.esc(p.tratado.autor_nome || '')} · ${U.dataBR(String(p.tratado.criado_em).slice(0, 10))}</small>` : ''}
                ${p.critico && !p.tratado ? `<button class="btn btn-primario btn-mini" data-afast="${U.esc(p.cpf)}" type="button">Registrar encaminhamento ao INSS</button>` : ''}
                ${!p.critico ? `<button class="btn btn-linha btn-mini" data-ciente="${U.esc(p.cpf)}" type="button">Registrar acompanhamento</button>` : ''}
                <button class="btn btn-linha btn-mini" data-email="${U.esc(p.cpf)}" type="button">✉ Notificar por e-mail</button>
              </div>
              ${tratDe(p.cpf).length ? `<details class="mais"><summary>Histórico de tratativas (${tratDe(p.cpf).length})</summary>${tratDe(p.cpf).map((t) => `<div class="ev"><small>${U.dataHoraBR(t.criado_em)} · ${U.esc(t.autor_nome || t.autor_email)}</small> ${U.esc([t.protocolo, t.texto].filter(Boolean).join(' · '))}</div>`).join('')}</details>` : ''}
            </article>`).join('')}</div>` : '<div class="vazio ok-vazio">✓ Nenhum ponto de atenção no período selecionado.</div>'}
        </div>
        <div class="card">
          <div class="card-topo"><div><h3>CIDs mais frequentes</h3><div class="ajuda">Por grupo de CID · dias de afastamento abonados</div></div></div>
          ${topCID.length ? `<table class="t"><thead><tr><th>Grupo CID</th><th class="num">Atest.</th><th class="num">Colab.</th><th class="num">Dias</th></tr></thead><tbody>
            ${topCID.map(([g, v]) => `<tr><td><b>${U.esc(g)}</b> <small>${U.esc(capituloCID(g))}</small></td><td class="num">${v.n}</td><td class="num">${v.p.size}</td><td class="num" style="white-space:nowrap">${v.d}<span class="barrinha" style="width:${Math.round(v.d / maxD * 50)}px"></span></td></tr>`).join('')}</tbody></table>` : '<div class="vazio">Sem CIDs informados.</div>'}
          <p class="aviso-legal" style="margin-top:10px">O CID é dado de saúde (dado pessoal sensível, LGPD art. 11). Use estas informações apenas para a gestão da saúde ocupacional, sem expor o colaborador. As regras seguem o art. 75 do Decreto 3.048/1999 (soma de atestados pela mesma doença em 60 dias) e o art. 60 da Lei 8.213/1991. Confirme os encaminhamentos com a medicina do trabalho.</p>
        </div>
      </section>`;
  }

  function ligarNivel() { document.querySelectorAll('[data-nivel]').forEach((b) => b.onclick = () => { est.nivel = b.dataset.nivel; desenhar(); }); }

  function capituloCID(g) {
    const l = g[0], n = +g.slice(1, 3);
    const C = { A: 'Infecciosas', B: 'Infecciosas', C: 'Neoplasias', D: n < 50 ? 'Neoplasias' : 'Sangue', E: 'Endócrinas', F: 'Saúde mental', G: 'Sistema nervoso', H: n < 60 ? 'Olhos' : 'Ouvidos', I: 'Circulatório', J: 'Respiratório', K: 'Digestivo', L: 'Pele', M: 'Osteomuscular', N: 'Geniturinário', O: 'Gravidez', R: 'Sintomas', S: 'Lesões', T: 'Lesões', Z: 'Contato c/ serviços de saúde' };
    return C[l] || '';
  }

  // ------------------------------------------------------------ aba 3
  const ORIENT = [
    [/imagem cortada/, 'Orientar o colaborador a reenviar com foto legível e completa.'],
    [/sem data/, 'Solicitar atestado com data de emissão.'],
    [/sem assinatura/, 'Documento sem identificação do profissional: solicitar novo atestado.'],
    [/cancelado/, 'Verificar com o setor administrativo o motivo do cancelamento (pode ser duplicidade).'],
    [/combinada/, 'Validar o local de atendimento/atestado digital com o setor administrativo.'],
    [/nao abonado/, 'O relatório não informa o motivo: consultar o detalhe no Manserv Med.']
  ];
  function abaRecusados(R) {
    const pend = R.recusados.filter((r) => !r.resolvido), res = R.recusados.filter((r) => r.resolvido);
    const porMotivo = {}; for (const r of pend) porMotivo[r.a.status] = (porMotivo[r.a.status] || 0) + 1;
    const lista = est.verResolvidos ? R.recusados : pend;
    $('painelAt').innerHTML = `
      <section class="card">
        <div class="card-topo"><div><h3>Atestados recusados (exceto "tempo de envio expirado")</h3>
          <div class="ajuda">${pend.length} pendente(s) de solução · ${res.length} já resolvido(s), porque outro envio da mesma consulta foi abonado</div></div>
          <div class="ferr"><label class="chk" style="font-size:12px"><input type="checkbox" id="verRes" ${est.verResolvidos ? 'checked' : ''}> Mostrar resolvidos</label><button type="button" id="csvRec">Exportar CSV</button></div></div>
        <div class="motivos">${Object.entries(porMotivo).sort((a, b) => b[1] - a[1]).map(([m, n]) => `<div class="motivo"><b>${n}</b><span>${U.esc(m)}</span><small>${U.esc((ORIENT.find(([re]) => re.test(U.norm(m))) || [0, ''])[1])}</small></div>`).join('')}</div>
        ${lista.length ? `<div class="tabela-wrap" style="max-height:620px"><table class="t"><thead><tr><th>Colaborador</th><th>UT</th><th>Consulta</th><th>Envio</th><th>Motivo da recusa</th><th class="num">Envios</th><th>Situação</th></tr></thead><tbody>
          ${lista.sort((a, b) => String(b.a.data_envio).localeCompare(String(a.a.data_envio))).map((r) => `<tr class="${r.resolvido || r.trat ? 'tratado' : ''}">
            <td><b>${U.esc(nomeBonito(r.a.paciente))}</b><br><small>${mascaraCPF(r.a.cpf)}</small></td><td><small>${U.esc(r.a.nome_ut || App.nomeUT(r.a.id_folha))}</small></td>
            <td>${U.dataBR(r.a.data_consulta) || '–'}</td><td>${U.dataBR(r.a.data_envio)}</td><td>${U.esc(r.a.status)}</td><td class="num">${r.a.qtd_envios || 1}</td>
            <td style="white-space:nowrap">${r.resolvido ? '<span class="chip s-concluido">Resolvido por reenvio</span>' : r.trat ? `<span class="chip s-concluido">Tratado</span><br><small>${U.esc(r.trat.texto || r.trat.protocolo || '')}</small>` : `<button class="btn btn-linha btn-mini" data-recusa="${U.esc(r.a.chave)}" type="button">Registrar tratativa</button>`}</td></tr>`).join('')}
        </tbody></table></div>` : '<div class="vazio ok-vazio">✓ Nenhuma recusa pendente no período.</div>'}
      </section>`;
    $('verRes').onchange = (e) => { est.verResolvidos = e.target.checked; desenhar(); };
    $('csvRec').onclick = () => U.baixarCSV('atestados_recusados.csv', [['Colaborador', 'CPF', 'UT', 'Consulta', 'Envio', 'Motivo', 'Envios', 'Situação'],
      ...R.recusados.map((r) => [r.a.paciente, r.a.cpf, r.a.nome_ut, U.dataBR(r.a.data_consulta), U.dataBR(r.a.data_envio), r.a.status, r.a.qtd_envios, r.resolvido ? 'Resolvido por reenvio' : r.trat ? 'Tratado' : 'Pendente'])]);
  }

  // ------------------------------------------------------------ ações
  function ligarAcoes(R) {
    const acharAt = (ch) => dados.lista.find((a) => a.chave === ch);
    const dlg = Planos.dialogo;
    document.querySelectorAll('[data-chamado]').forEach((b) => b.onclick = () => {
      const a = acharAt(b.dataset.chamado);
      dlg({ titulo: 'Registrar chamado', corpo: `<p style="margin:0 0 10px"><b>${U.esc(nomeBonito(a.paciente))}</b> · consulta ${U.dataBR(a.data_consulta) || '–'} · enviado em ${U.dataBR(a.data_envio)}</p>
          <div class="campo"><label>Número do chamado *</label><input id="dlgProt" placeholder="Ex.: INC-12345"></div><div class="campo"><label>Observação</label><textarea id="dlgTxt" rows="3"></textarea></div>`,
        ok: 'Registrar', acao: async () => { await DB.registrarTratativa('chamado', a.chave, a.id_folha, $('dlgProt').value, $('dlgTxt').value); U.toast('Chamado registrado.'); await recarregar(); } });
    });
    document.querySelectorAll('[data-copiar]').forEach((b) => b.onclick = async () => {
      const a = acharAt(b.dataset.copiar);
      const t = `Solicitação de revisão de atestado (status "tempo de envio expirado")\nColaborador: ${a.paciente}\nCPF: ${a.cpf}\nUT: ${a.nome_ut} (${a.id_folha})\nData da consulta: ${U.dataBR(a.data_consulta) || 'não identificada'}\nData de envio: ${U.dataBR(a.data_envio)}\nStatus atual: ${a.status}\nMotivo: atestado enviado dentro do prazo de 48h ou com data de consulta lida incorretamente. Solicitamos revisão e abono.`;
      try { await navigator.clipboard.writeText(t); U.toast('Dados copiados. Cole no chamado.'); } catch (e) { dlg({ titulo: 'Copie os dados', corpo: `<textarea rows="9" style="width:100%" readonly>${U.esc(t)}</textarea>`, ok: 'Fechar', acao: async () => {} }); }
    });
    document.querySelectorAll('[data-recusa]').forEach((b) => b.onclick = () => {
      const a = acharAt(b.dataset.recusa);
      dlg({ titulo: 'Registrar tratativa da recusa', corpo: `<p style="margin:0 0 10px"><b>${U.esc(nomeBonito(a.paciente))}</b> · ${U.esc(a.status)}</p>
          <div class="campo"><label>O que foi feito? *</label><textarea id="dlgTxt" rows="3" placeholder="Ex.: colaborador orientado a reenviar com foto legível em 22/12"></textarea></div>`,
        ok: 'Registrar', acao: async () => { const t = $('dlgTxt').value.trim(); if (!t) throw new Error('Descreva a tratativa.'); await DB.registrarTratativa('recusa', a.chave, a.id_folha, null, t); U.toast('Tratativa registrada.'); await recarregar(); } });
    });
    const tratPessoa = (tipo, titulo, rotProt) => (b) => {
      const p = R.pessoas.find((x) => x.cpf === (b.dataset.afast || b.dataset.ciente));
      dlg({ titulo, corpo: `<p style="margin:0 0 10px"><b>${U.esc(nomeBonito(p.nome))}</b> · ${U.esc(p.nome_ut || '')}</p>
          ${rotProt ? `<div class="campo"><label>${rotProt}</label><input id="dlgProt" placeholder="Ex.: protocolo do agendamento da perícia"></div>` : ''}
          <div class="campo"><label>Observação ${rotProt ? '' : '*'}</label><textarea id="dlgTxt" rows="3" placeholder="${rotProt ? 'Ex.: encaminhado ao INSS em 22/12; DP informado' : 'Ex.: colaborador encaminhado à medicina do trabalho'}"></textarea></div>`,
        ok: 'Registrar', acao: async () => { await DB.registrarTratativa(tipo, p.cpf, p.id_folha, rotProt ? $('dlgProt').value : null, $('dlgTxt').value); U.toast('Registro salvo.'); await recarregar(); } });
    };
    document.querySelectorAll('[data-afast]').forEach((b) => b.onclick = () => tratPessoa('afastamento', 'Encaminhamento ao INSS', 'Protocolo / referência')(b));
    document.querySelectorAll('[data-ciente]').forEach((b) => b.onclick = () => tratPessoa('atencao', 'Registrar acompanhamento', null)(b));
    document.querySelectorAll('[data-email]').forEach((b) => b.onclick = () => {
      const p = R.pessoas.find((x) => x.cpf === b.dataset.email);
      const destinos = (App.carteiras || []).filter((c) => !c.acesso_geral && c.folhas.map(Number).includes(Number(p.id_folha))).map((c) => c.email);
      const site = location.href.replace(/[^/]*([?#].*)?$/, '') + 'app.html#atestados';
      // por sigilo médico, o e-mail NÃO inclui o CID
      const corpo = `Olá,\n\nO monitoramento de atestados identificou pontos de atenção para o colaborador abaixo:\n\nColaborador: ${nomeBonito(p.nome)}\nUT: ${p.nome_ut || ''}\nAtestados abonados no período: ${p.ab.length} (${p.totalDias} dias)\n\n${p.alertas.map((x) => '• ' + x.titulo + (x.nivel === 'critica' ? ' (ação obrigatória)' : '')).join('\n')}\n\nOs detalhes (incluindo CID) estão disponíveis somente no sistema, por sigilo médico:\n${site}\n\nGestão de Ausências · Manserv`;
      location.href = `mailto:${destinos.map(encodeURIComponent).join(',')}?subject=${encodeURIComponent('[Atestados] Ponto de atenção: ' + nomeBonito(p.nome))}&body=${encodeURIComponent(corpo)}`;
    });
  }
  async function recarregar() { const y = window.scrollY; await carregar(); desenhar(); window.scrollTo(0, y); atualizarBadge(); }

  window.Atestados = { render, atualizarBadge, _analisar: (l) => analisar(l.map((a) => ({ ...a, classe: classe(a.status) }))) };
})();
