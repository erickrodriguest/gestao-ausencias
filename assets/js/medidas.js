// =====================================================================
// Medidas disciplinares (produto principal a partir da atualização 6)
//  • Notificações: faltas injustificadas da competência → coordenador da UT
//  • Acompanhamento: medida aplicada? quando? documento anexado e lido
//  • Biblioteca: registro permanente das medidas confirmadas, por colaborador
//  • Painel: geradas, finalizadas e em aberto por coordenador e competência
// Perfis: coordenador trata as notificações das suas UTs; GEOP acompanha a
// carteira (somente leitura); administrador vê e trata tudo.
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const ABERTOS = ['Aberta', 'Aguardando emissão', 'Aguardando documento', 'Documento divergente', 'Encaminhada ao Jurídico'];
  const COR = { 'Aberta': '#ff460a', 'Aguardando emissão': '#7b4fb3', 'Aguardando documento': '#e3a400', 'Documento divergente': '#9c3022', 'Encaminhada ao Jurídico': '#19365b', 'Concluída': '#2e7d32', 'Não aplicada': '#6b6b6b', 'Coberta por atestado': '#1f6f8b', 'Falta abonada': '#2e7d32' };
  // Matriz de consequências Manserv (D-00348-0175.151) · faltas injustificadas (desídia)
  const MATRIZ = { 1: ['A', 'Advertência verbal'], 2: ['B', 'Advertência escrita'], 3: ['B', 'Advertência escrita'], 4: ['C', 'Suspensão de 1 dia'], 5: ['D', 'Suspensão de 3 dias'], 6: ['E', 'Justa causa'] };
  const ESCALA = [['A', 'Advertência verbal'], ['B', 'Advertência escrita'], ['C', 'Suspensão de 1 dia'], ['D', 'Suspensão de 3 dias'], ['E', 'Justa causa']];
  const TELEGRAMAS = ['1º telegrama de convocação', '2º telegrama de convocação'];
  const JUR = { 'Chamado pendente': ['Abrir chamado no Jurídico', '#b26a00'], 'Aguardando parecer': ['Aguardando parecer do Jurídico', '#19365b'], 'JC aprovada': ['JC aprovada', '#232323'], 'JC não aprovada': ['JC não aprovada', '#6b6b6b'] };
  const juridicoPend = (n) => ['Chamado pendente', 'Aguardando parecer'].includes(n.juridico_status);
  let dados = null;
  let est = { aba: 'notificacoes', geop: '', cart: '', ut: [], comp: '', sit: 'abertas', busca: '', abertos: new Set() };

  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
  const atrasada = (n) => ABERTOS.includes(n.status) && n.prazo < hoje();
  const podeTratar = () => App.ehAdmin() || !App.ehGeop();
  const medidaTxt = (m, dias) => (m ? m + (dias && !/dia/.test(m) ? ` (${dias} dia${dias > 1 ? 's' : ''})` : '') : '-');
  const medidaOc = (x) => (x.ocorrencia ? `${x.ocorrencia}ª ocorrência · ` : '') + medidaTxt(x.medida_aplicada || x.medida, x.dias_suspensao);
  const nomeU = (e) => { if (App.perfil && e === App.perfil.email) return App.perfil.nome; const c = (App.carteiras || []).find((x) => x.email === e); return c ? c.nome : String(e || '').split('@')[0]; };
  const situacao = (n) => `<span class="sit" style="--c:${COR[n.status] || '#555'}">${U.esc(n.status)}</span>${atrasada(n) ? ' <span class="sit" style="--c:#c62828">Atrasada</span>' : ''}${n.juridico_status ? ` <span class="sit" style="--c:${JUR[n.juridico_status][1]}" title="Etapa jurídica">${U.esc(JUR[n.juridico_status][0])}${n.chamado_numero ? ' · ' + U.esc(n.chamado_numero) : ''}</span>` : ''}`;

  async function carregar() { dados = await DB.medidas(); for (const n of dados.n) { n.competencia = String(n.competencia).slice(0, 10); n.datas = (n.datas || []).map((d) => String(d).slice(0, 10)); } return dados; }

  async function atualizarBadge() {
    const b = $('badgeMedidas'); if (!b) return;
    try {
      const d = await DB.medidas();
      const abertas = d.n.filter((n) => ABERTOS.includes(n.status) || juridicoPend(n));
      const n = podeTratar() && !App.ehAdmin() ? abertas.length : abertas.filter(atrasada).length;
      b.textContent = n; b.title = podeTratar() && !App.ehAdmin() ? `${n} notificação(ões) para tratar` : `${n} notificação(ões) atrasada(s)`;
      b.classList.toggle('hidden', !n);
    } catch (e) { b.classList.add('hidden'); }
  }

  // ------------------------------------------------------------ filtros
  function filtrar(lista, ignorarSit) {
    const fs = App.escopoDe(est.geop, est.cart);
    const us = new Set((est.ut || []).map(String));
    const q = U.norm(est.busca);
    return lista.filter((n) =>
      (!fs || fs.has(Number(n.id_folha))) && (!us.size || us.has(String(n.id_folha))) &&
      (!est.comp || String(n.competencia).slice(0, 10) === est.comp) &&
      (!q || U.norm(n.nome + ' ' + n.id_contratado + ' ' + (n.folha || '')).includes(q)) &&
      (ignorarSit || est.sit === 'todas' ||
        (est.sit === 'abertas' && (ABERTOS.includes(n.status) || juridicoPend(n))) || (est.sit === 'atrasadas' && atrasada(n)) || (est.sit === 'juridico' && juridicoPend(n)) || n.status === est.sit));
  }

  // ------------------------------------------------------------ página
  async function render() {
    const cont = $('conteudo');
    cont.innerHTML = '<div class="carregando"><div class="giro"></div>Carregando medidas disciplinares…</div>';
    try { await carregar(); }
    catch (e) {
      console.error(e);
      cont.innerHTML = `<div class="card"><div class="vazio" style="min-height:220px"><b style="font-weight:600;color:#232323">As medidas disciplinares ainda não estão ativas no banco de dados.</b>
        ${App.ehAdmin() ? 'Execute o arquivo <code>supabase/06_medidas_geop_desempenho.sql</code> no SQL Editor do Supabase (veja o guia da Atualização 6).' : 'Avise a administração para concluir a atualização do sistema.'}<br><small>${U.esc(e.message || '')}</small></div></div>`;
      return;
    }
    const btnOutros = podeTratar() ? '<button class="btn btn-primario btn-peq" id="btnOutros" type="button" title="Advertência, suspensão ou justa causa por outros motivos da Matriz de Consequências">+ Medida por outro motivo</button>' : '';
    if (!App.ehAdmin()) $('acoes').innerHTML = btnOutros;
    const ligarOutros = () => { const b = $('btnOutros'); if (b) b.onclick = () => formOutros(); };
    ligarOutros();
    if (App.ehAdmin()) {
      $('acoes').innerHTML = btnOutros + ` <button class="btn btn-linha btn-peq" style="color:#fff;border-color:#555;background:transparent" id="btnCobranca" type="button" title="A partir de qual competência os e-mails cobram as notificações">Cobrança por e-mail</button>
        <button class="btn btn-linha btn-peq" style="color:#fff;border-color:#555;background:transparent" id="btnTeste" type="button">E-mail de teste</button>
        <button class="btn btn-linha btn-peq" style="color:#fff;border-color:#555;background:transparent" id="btnAvisar" type="button">Enviar avisos por e-mail</button>
        <button class="btn btn-linha btn-peq" style="color:#fff;border-color:#555;background:transparent" id="btnGerar" type="button">Gerar notificações</button>`;
      ligarOutros();
      $('btnGerar').onclick = async (e) => {
        e.target.disabled = true;
        try { const r = await DB.gerarMedidas(null); U.toast(`${r.novas} notificação(ões) nova(s), ${r.atualizadas} atualizada(s).`); await desenhar(true); atualizarBadge(); }
        catch (err) { U.toast(err.message, true); } finally { e.target.disabled = false; }
      };
      $('btnCobranca').onclick = async () => {
        const atual = (await DB.cobrancaDesde()) || '2026-12-01';
        const comps = [...new Set(dados.n.map((n) => String(n.competencia).slice(0, 10)))].sort();
        if (!comps.includes(atual)) comps.push(atual);
        const qtd = (c) => dados.n.filter((n) => String(n.competencia).slice(0, 10) >= c && (ABERTOS.includes(n.status) || juridicoPend(n))).length;
        Planos.dialogo({
          titulo: 'Cobrança por e-mail', ok: 'Salvar',
          corpo: `<p style="font-size:13.5px;margin:0 0 8px">Os avisos, os lembretes diários e o relatório semanal só incluem notificações <b>desta competência em diante</b>. As anteriores continuam no site, mas não são cobradas por e-mail.</p>
            <div class="campo"><label for="cobDesde">Cobrar a partir da competência</label><select id="cobDesde">${comps.sort().map((c) => `<option value="${c}" ${c === atual ? 'selected' : ''}>${U.rotuloCompLongo(c)} (${qtd(c)} em aberto)</option>`).join('')}</select></div>
            <p class="dica" style="margin:6px 0 0">Na primeira cobrança, o prazo de 7 dias de cada notificação passa a contar da data do e-mail.</p>`,
          acao: async () => { const v = document.getElementById('cobDesde').value; await DB.definirCobrancaDesde(v); U.toast('Cobrança por e-mail a partir de ' + U.rotuloCompLongo(v) + '.'); }
        });
      };
      $('btnTeste').onclick = async (e) => {
        e.target.disabled = true;
        try { await DB.emailTeste(App.perfil.email); U.toast('E-mail de teste na fila. Ele chega em até 10 minutos, se o envio pelo Gmail estiver ligado.'); }
        catch (err) { U.toast('Não foi possível: ' + err.message, true); } finally { e.target.disabled = false; }
      };
      $('btnAvisar').onclick = async (e) => {
        e.target.disabled = true;
        try { const r = await DB.avisarMedidas(); U.toast(`Avisos colocados na fila para ${r && r.enviados != null ? r.enviados : 0} coordenador(es).`); }
        catch (err) { U.toast('Envio não realizado: ' + err.message, true); } finally { e.target.disabled = false; }
      };
    }
    desenhar();
  }

  async function desenhar(recarregarDados) {
    if (recarregarDados) await carregar();
    const todasN = filtrar(dados.n, true);
    const lista = filtrar(dados.n).sort((a, b) => (ABERTOS.includes(b.status) - ABERTOS.includes(a.status)) || (atrasada(b) - atrasada(a)) || String(a.prazo).localeCompare(String(b.prazo)) || b.qtd_faltas - a.qtd_faltas);
    const escopo = App.escopoDe(est.geop, est.cart);
    const utsCom = [...new Map(dados.n.filter((n) => !escopo || escopo.has(Number(n.id_folha))).map((n) => [String(n.id_folha), n.folha || App.nomeUT(n.id_folha)])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    est.ut = (est.ut || []).filter((v) => utsCom.some(([f]) => f === String(v)));
    const comps = [...new Set(dados.n.map((n) => n.competencia))].sort().reverse();
    const coords = App.coordsDoGeop(est.geop);
    const abertas = todasN.filter((n) => ABERTOS.includes(n.status) || juridicoPend(n));
    const atr = abertas.filter(atrasada);
    const bibF = dados.b.filter((b) => (!escopo || escopo.has(Number(b.id_folha))));
    // cada indicador é um atalho: abre a aba de notificações já filtrada pela situação
    const kpi = (v, rot, d, cls = '', sit = '') => sit
      ? `<button type="button" class="kpi kpi-link ${cls} ${est.aba === 'notificacoes' && est.sit === sit ? 'kpi-on' : ''}" data-kpi="${U.esc(sit)}" title="Ver: ${U.esc(rot)}" aria-pressed="${est.aba === 'notificacoes' && est.sit === sit}"><div class="v">${v}</div><div class="r">${rot}</div><div class="d">${d || ''}</div></button>`
      : `<div class="kpi ${cls}"><div class="v">${v}</div><div class="r">${rot}</div><div class="d">${d || ''}</div></div>`;
    const papel = App.ehAdmin() ? 'Administração: vê e trata todas as notificações, gera notificações e confere documentos.'
      : App.ehGeop() ? 'GEOP: acompanha as notificações da sua carteira. O tratamento é feito pelos coordenadores.'
        : App.ehAdmUT() ? 'Adm UT: depois da decisão do coordenador, emita o aviso em PDF (na suspensão, informe início e retorno), envie à supervisão e anexe o documento assinado.'
        : 'Coordenador: registre a decisão (aplicar ou não) com a justificativa. O Adm UT emite o aviso, envia à supervisão e anexa o documento assinado.';

    $('conteudo').innerHTML = `
      ${podeTratar() && !App.ehAdmin() && abertas.length ? `<div class="alerta-base alerta-forte" role="alert"><b>Você tem ${abertas.length} notificação(ões) de medida disciplinar para tratar${atr.length ? `, ${atr.length} com prazo vencido` : ''}.</b> Você recebe um lembrete diário por e-mail até concluir.</div>` : ''}
      <section class="filtros-planos card filtros-atest">
        ${App.podeCarteira() && !App.ehGeop() && App.listaGeops().length ? `<label>GEOP<select id="mGeop"><option value="">Todos</option>${App.listaGeops().map((g) => `<option value="${U.esc(g.email)}">${U.esc(g.nome)}</option>`).join('')}</select></label>` : ''}
        ${App.podeCarteira() && App.listaCarteiras().length ? `<label>Carteira<select id="mCart"><option value="">Todas</option>${coords.map((c) => `<option value="${U.esc(c.email)}">${U.esc(c.nome)}</option>`).join('')}</select></label>` : ''}
        <div class="ms-rotulo"><span>UTs</span><div id="mUT" class="claro"></div></div>
        <label>Competência<select id="mComp"><option value="">Todas</option>${comps.map((c) => `<option value="${c}">${U.rotuloCompLongo(c)}</option>`).join('')}</select></label>
        ${est.aba === 'notificacoes' ? `<label>Situação<select id="mSit"><option value="abertas">Em aberto</option><option value="atrasadas">Atrasadas</option><option value="juridico">Pendências jurídicas</option><option value="Aberta">Aguardando o coordenador</option><option value="Aguardando emissão">Aguardando emissão (Adm UT)</option><option value="Aguardando documento">Aguardando documento</option><option value="Documento divergente">Documento divergente</option><option value="Concluída">Concluídas</option><option value="Não aplicada">Não aplicadas</option><option value="Coberta por atestado">Cobertas por atestado</option><option value="Falta abonada">Faltas abonadas</option><option value="todas">Todas</option></select></label>` : ''}
        <label class="cresce">Buscar colaborador<input id="mBusca" placeholder="Nome ou RE" value="${U.esc(est.busca)}"></label>
      </section>
      <section class="kpis kpis-5">
        ${kpi(U.n0(todasN.length), 'Notificações geradas', '', '', 'todas')}
        ${kpi(U.n0(abertas.length), 'Em aberto', '', abertas.length ? 'kpi-alerta' : '', 'abertas')}
        ${kpi(U.n0(atr.length), 'Com prazo vencido', 'prazo de 7 dias', atr.length ? 'kpi-alerta' : '', 'atrasadas')}
        ${kpi(U.n0(todasN.filter((n) => n.status === 'Concluída').length), 'Concluídas', 'documento confirmado', '', 'Concluída')}
        ${kpi(U.n0(todasN.filter((n) => n.status === 'Não aplicada').length), 'Não aplicadas', 'com justificativa', '', 'Não aplicada')}
        ${kpi(U.n0(todasN.filter(juridicoPend).length), 'Pendências jurídicas', 'chamado ou parecer', todasN.some((n) => n.juridico_status === 'Chamado pendente') ? 'kpi-alerta' : '', 'juridico')}
      </section>
      <p class="aviso-papel">${U.esc(papel)}</p>
      <div class="abas" role="tablist">
        <button type="button" role="tab" data-aba="notificacoes" class="${est.aba === 'notificacoes' ? 'on' : ''}">Notificações ${abertas.length ? `<b class="pilula">${abertas.length}</b>` : ''}</button>
        <button type="button" role="tab" data-aba="biblioteca" class="${est.aba === 'biblioteca' ? 'on' : ''}">Biblioteca por colaborador <b class="pilula" style="background:#e2e2e2;color:#232323">${new Set(bibF.map((b) => b.id_contratado)).size}</b></button>
        <button type="button" role="tab" data-aba="painel" class="${est.aba === 'painel' ? 'on' : ''}">Acompanhamento</button>
      </div>
      <div id="painelMed"></div>`;

    const sel = (id, v, fn) => { const el = $(id); if (!el) return; el.value = v; el.onchange = (e) => { fn(e.target.value); desenhar(); }; };
    sel('mGeop', est.geop, (v) => { est.geop = v; est.cart = ''; est.ut = []; });
    sel('mCart', est.cart, (v) => { est.cart = v; est.ut = []; });
    sel('mComp', est.comp, (v) => { est.comp = v; });
    sel('mSit', est.sit, (v) => { est.sit = v; });
    U.multiSelect($('mUT'), { opcoes: utsCom, valores: est.ut, todos: 'Todas as UTs', rotuloPlural: 'UTs selecionadas', id: 'mUTbtn', onChange: (v) => { est.ut = v; desenhar(); } });
    $('mBusca').oninput = (e) => { est.busca = e.target.value; clearTimeout(desenhar._t); desenhar._t = setTimeout(() => { desenhar(); const b = $('mBusca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 350); };
    document.querySelectorAll('[data-aba]').forEach((b) => b.onclick = () => { est.aba = b.dataset.aba; desenhar(); });
    document.querySelectorAll('[data-kpi]').forEach((b) => b.onclick = () => {
      est.aba = 'notificacoes'; est.sit = b.dataset.kpi; desenhar();
      const alvo = document.getElementById('painelMed'); if (alvo && alvo.scrollIntoView) alvo.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    ({ notificacoes: () => abaNotificacoes(lista), biblioteca: () => abaBiblioteca(bibF), painel: () => abaPainel(todasN) })[est.aba]();
  }

  // ------------------------------------------------------------ notificações
  function abaNotificacoes(lista) {
    const docsDe = (id) => dados.d.filter((d) => d.notificacao_id === id).sort((a, b) => String(b.enviado_em).localeCompare(String(a.enviado_em)));
    const regsDe = (id) => dados.r.filter((r) => r.notificacao_id === id).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
    const acoes = (n) => {
      const b = [];
      if (podeTratar() && n.status === 'Aberta' && (App.ehAdmin() || !App.ehAdmUT())) b.push(`<button class="btn btn-primario btn-mini" type="button" data-registrar="${n.id}">Registrar decisão</button>`);
      if (podeTratar() && n.status === 'Aguardando emissão') b.push(`<button class="btn btn-primario btn-mini" type="button" data-emitir="${n.id}">Emitir aviso</button>`);
      if (podeTratar() && ['Aguardando documento', 'Documento divergente'].includes(n.status)) b.push(`<button class="btn btn-primario btn-mini" type="button" data-anexar="${n.id}">Anexar documento</button>`);
      if (podeTratar() && n.juridico_status === 'Chamado pendente') b.push(`<button class="btn btn-primario btn-mini" type="button" data-chamado="${n.id}">Registrar chamado</button>`);
      if (podeTratar() && n.juridico_status === 'Aguardando parecer') b.push(`<button class="btn btn-primario btn-mini" type="button" data-parecer="${n.id}">Registrar parecer</button>`);
      if (App.ehAdmin() && n.status === 'Documento divergente') b.push(`<button class="btn btn-linha btn-mini" type="button" data-conferir="${n.id}">Conferir e confirmar</button>`);
      b.push(`<button class="btn btn-linha btn-mini" type="button" data-det="${n.id}">${est.abertos.has(n.id) ? 'Fechar' : 'Detalhes'}</button>`);
      return b.join(' ');
    };
    const detalhe = (n) => `<tr class="det"><td colspan="8"><div class="med-det">
      <div>${n.tipo === 'outros' ? `<h4>Motivo da medida</h4>
        <p><b>${U.esc(n.motivo_fundamentacao || '')}</b> · ${U.esc(n.motivo_base || '')}<br>${U.esc(n.motivo_conduta || '')}</p>
        <p><b>Data do fato:</b> ${n.data_fato ? U.dataBR(String(n.data_fato).slice(0, 10)) : '-'}</p>
        <p><b>Descrição do fato:</b> ${U.esc(n.descricao_fato || '')}</p>` : `<h4>Faltas da notificação</h4>
        <p><b>Faltas injustificadas:</b> ${n.datas.map((d) => `<span class="tag">${U.dataBR(d)} · ${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][U.diaSemana(d)]}</span>`).join('')} <span class="dica">(${U.n1(n.horas)} h)</span></p>`}
        ${n.datas_atestado && n.datas_atestado.length ? `<div class="msg msg-info" style="margin:8px 0">${n.status === 'Coberta por atestado' ? '<b>Não entra em medida disciplinar.</b> ' : ''}Atestado no Manserv Med para ${n.datas_atestado.map((d) => U.dataBR(String(d).slice(0, 10))).join(', ')}. Esses dias foram retirados da notificação: o atestado apenas não foi ajustado no prazo.</div>` : ''}
        ${n.datas_abonadas && n.datas_abonadas.length ? `<div class="msg msg-info" style="margin:8px 0">${n.status === 'Falta abonada' ? '<b>Não entra em medida disciplinar.</b> ' : ''}Falta abonada no ponto em ${n.datas_abonadas.map((d) => U.dataBR(String(d).slice(0, 10))).join(', ')}. ${n.status === 'Falta abonada' ? 'A notificação foi encerrada automaticamente.' : 'Esses dias saíram da notificação; os demais continuam em aberto.'}</div>` : ''}
        <p><b>Responsáveis notificados (coordenador e Adm UT):</b> ${n.responsaveis && n.responsaveis.length ? n.responsaveis.map((e) => U.esc(nomeU(e))).join(', ') : '<span style="color:#c62828">nenhum coordenador vinculado a esta UT. Vincule em Usuários e UTs.</span>'}</p>
        ${n.aplicada === true ? `<p><b>Medida${n.status === 'Encaminhada ao Jurídico' ? ' proposta' : ' aplicada'}:</b> ${U.esc(medidaOc(n))}${n.medida_letra && n.medida_letra.length === 1 ? ` (${n.medida_letra})` : ''}${n.data_aplicacao ? ' em ' + U.dataBR(n.data_aplicacao) : ''}${n.medida_mais_severa ? ' · <b>mais severa que a matriz</b>: ' + U.esc(n.justificativa_severa || '') : ''}</p>` : ''}
        ${n.justificativa_emissao ? `<p><b>Decisão do coordenador${n.decidido_por ? ' (' + U.esc(nomeU(n.decidido_por)) + (n.decidido_em ? ', ' + U.dataBR(String(n.decidido_em).slice(0, 10)) : '') + ')' : ''}:</b> ${U.esc(n.justificativa_emissao)}</p>` : ''}
        ${n.status === 'Aguardando emissão' ? `<div class="msg msg-info" style="margin:8px 0">${['C', 'D'].includes(n.medida_letra) ? 'Aguardando o <b>Adm UT</b> informar o início e o retorno da suspensão para gerar o aviso.' : 'Aviso pronto para o <b>Adm UT</b> baixar e enviar à supervisão.'}</div>` : ''}
        ${n.documento_emitido ? `<p><b>Aviso emitido:</b> <a href="#" data-doc="${U.esc(n.documento_emitido)}">baixar PDF</a>${n.emitido_em ? ' · ' + U.dataBR(String(n.emitido_em).slice(0, 10)) : ''}${n.emitido_por ? ' · ' + U.esc(nomeU(n.emitido_por)) : ''}${n.suspensao_inicio ? ` · suspensão a partir de ${U.dataBR(String(n.suspensao_inicio).slice(0, 10))}, retorno em ${U.dataBR(String(n.suspensao_retorno).slice(0, 10))}` : ''}${n.enviado_supervisao_em ? ` · enviado à supervisão em ${U.dataBR(String(n.enviado_supervisao_em).slice(0, 10))}` : ''}</p>` : ''}
        ${n.absenteismo != null ? `<p><b>Absenteísmo acumulado (SIG):</b> ${U.n1(n.absenteismo)}%</p>` : ''}
        ${n.juridico_status ? `<p><b>Jurídico:</b> ${U.esc(n.juridico_status)}${n.chamado_numero ? ' · chamado ' + U.esc(n.chamado_numero) : ''}${n.jc_obs ? ' · ' + U.esc(n.jc_obs) : ''}</p>` : ''}
        ${n.observacao ? `<p><b>Observação:</b> ${U.esc(n.observacao)}</p>` : ''}
        ${docsDe(n.id).length ? `<h4>Documentos</h4>${docsDe(n.id).map((d) => `<div class="doc ${d.confirmado ? 'ok' : 'nok'}"><span>${d.confirmado ? '✓' : '✗'}</span><div><a href="#" data-doc="${U.esc(d.caminho)}">${U.esc(d.nome_arquivo || 'documento')}</a>
          <small>${U.dataBR(String(d.enviado_em).slice(0, 10))} · ${U.esc(nomeU(d.enviado_por))} · ${U.esc((d.leitura && d.leitura.metodo) || '')}</small>
          <small>${U.esc((d.leitura && d.leitura.resumo) || (d.confirmado ? 'Confirmado' : ''))}</small></div></div>`).join('')}` : ''}
      </div>
      <div><h4>Histórico</h4><ul class="linha-tempo">${regsDe(n.id).map((r) => `<li><b>${U.esc(r.autor_nome || 'Sistema')}</b> · ${U.dataBR(String(r.criado_em).slice(0, 10))} ${String(r.criado_em).slice(11, 16)}<br>${U.esc(String(r.texto || '').replace(/\s*Medida sugerida:.*$/s, ''))}</li>`).join('')}</ul>
        <div class="comentar"><input data-com="${n.id}" placeholder="Escrever um comentário"><button class="btn btn-linha btn-mini" type="button" data-comentar="${n.id}">Comentar</button></div></div>
    </div></td></tr>`;

    $('painelMed').innerHTML = `<section class="card">
      <div class="card-topo"><div><h3>Notificações de medida disciplinar</h3><div class="ajuda">${lista.length} notificação(ões) · uma por colaborador e competência · prazo de 7 dias para aplicar a medida (imediatidade)</div></div>
        <div class="ferr"><button type="button" id="mCsv">Exportar CSV</button></div></div>
      ${lista.length ? `<div class="tabela-wrap" style="max-height:none"><table class="t t-med"><thead><tr><th>Colaborador</th><th>UT</th><th>Comp.</th><th class="num">Faltas</th><th>Prazo</th><th>Situação</th><th></th></tr></thead><tbody>
        ${lista.map((n) => `<tr class="${atrasada(n) ? 'linha-alerta' : ''}"><td><b>${U.esc(n.nome || '-')}</b><br><small>RE ${n.id_contratado}${n.tipo === 'outros' ? ` · <span title="${U.esc(n.motivo_conduta || '')}">${U.esc(n.motivo_fundamentacao || 'Outro motivo')}</span>` : n.lote > 1 ? ` · ${n.lote}ª notificação na competência` : ''}</small></td>
          <td><small>${U.esc(n.folha || App.nomeUT(n.id_folha))}</small></td><td>${U.rotuloComp(n.competencia)}</td><td class="num">${n.tipo === 'outros' ? '<span class="tag tag-outro">Outro motivo</span>' : `<b>${n.qtd_faltas}</b>`}</td>
          <td style="${atrasada(n) ? 'color:#c62828;font-weight:600' : ''}">${ABERTOS.includes(n.status) ? U.dataBR(n.prazo) : '-'}</td>
          <td>${situacao(n)}</td><td style="text-align:right;white-space:nowrap">${acoes(n)}</td></tr>${est.abertos.has(n.id) ? detalhe(n) : ''}`).join('')}
      </tbody></table></div>` : `<div class="vazio">${dados.n.length ? 'Nenhuma notificação para os filtros selecionados.' : 'Nenhuma notificação ainda. Elas são geradas automaticamente quando a administração importa relatórios de ponto com faltas injustificadas.'}</div>`}
    </section>`;

    const p = $('painelMed');
    const achar = (id) => dados.n.find((x) => x.id === Number(id));
    p.querySelectorAll('[data-det]').forEach((b) => b.onclick = () => { const id = +b.dataset.det; est.abertos.has(id) ? est.abertos.delete(id) : est.abertos.add(id); abaNotificacoes(lista); });
    p.querySelectorAll('[data-registrar]').forEach((b) => b.onclick = () => formRegistrar(achar(b.dataset.registrar)));
    p.querySelectorAll('[data-anexar]').forEach((b) => b.onclick = () => formAnexar(achar(b.dataset.anexar)));
    p.querySelectorAll('[data-emitir]').forEach((b) => b.onclick = () => formEmitir(achar(b.dataset.emitir)));
    p.querySelectorAll('[data-chamado]').forEach((b) => b.onclick = () => formChamado(achar(b.dataset.chamado)));
    p.querySelectorAll('[data-parecer]').forEach((b) => b.onclick = () => formParecer(achar(b.dataset.parecer)));
    p.querySelectorAll('[data-conferir]').forEach((b) => b.onclick = () => formConferir(achar(b.dataset.conferir)));
    p.querySelectorAll('[data-doc]').forEach((a) => a.onclick = (e) => { e.preventDefault(); abrirDoc(a.dataset.doc); });
    p.querySelectorAll('[data-comentar]').forEach((b) => b.onclick = async () => {
      const t = p.querySelector(`[data-com="${b.dataset.comentar}"]`).value;
      try { await DB.comentarMedida(+b.dataset.comentar, t); U.toast('Comentário registrado.'); await desenhar(true); } catch (e) { U.toast(e.message, true); }
    });
    const csv = $('mCsv'); if (csv) csv.onclick = () => U.baixarCSV('medidas-disciplinares.csv', [['Colaborador', 'RE', 'UT', 'Competência', 'Faltas', 'Datas', 'Prazo', 'Situação', 'Ocorrência', 'Medida aplicada', 'Data de aplicação', 'Absenteísmo acumulado (%)', 'Jurídico', 'Chamado', 'Coordenadores'],
      ...lista.map((n) => [n.nome, n.id_contratado, n.folha, U.rotuloComp(n.competencia), n.qtd_faltas, n.datas.map(U.dataBR).join(' '), U.dataBR(n.prazo), n.status + (atrasada(n) ? ' (atrasada)' : ''), n.ocorrencia ? n.ocorrencia + 'ª' : '', medidaTxt(n.medida_aplicada, n.dias_suspensao), n.data_aplicacao ? U.dataBR(n.data_aplicacao) : '', n.absenteismo != null ? String(n.absenteismo).replace('.', ',') : '', n.juridico_status || '', n.chamado_numero || '', (n.responsaveis || []).map(nomeU).join('; ')])]);
  }

  async function abrirDoc(caminho) {
    try {
      const url = await DB.urlDocumento(caminho);
      if (url.startsWith('data:')) { const b = await (await fetch(url)).blob(); window.open(URL.createObjectURL(b), '_blank'); }
      else window.open(url, '_blank', 'noopener');
    } catch (e) { U.toast(e.message, true); }
  }

  // ------------------------------------------------------------ formulários
  function gaveta(titulo, corpo, botao) {
    const fundo = document.createElement('div'); fundo.className = 'fundo-modal';
    fundo.innerHTML = `<div class="drawer" role="dialog" aria-modal="true" aria-label="${U.esc(titulo)}"><button class="fechar" type="button" aria-label="Fechar">×</button>
      <h3>${U.esc(titulo)}</h3><div id="gMsg"></div>${corpo}
      <div class="g-bot" style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto;padding-top:12px;border-top:1px solid #eee"><button class="btn btn-linha" type="button" data-x>Cancelar</button><button class="btn btn-primario" type="button" data-ok>${U.esc(botao)}</button></div></div>`;
    document.body.appendChild(fundo);
    const fechar = () => fundo.remove();
    fundo.querySelector('.fechar').onclick = fechar; fundo.querySelector('[data-x]').onclick = fechar;
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
    return { raiz: fundo, q: (s) => fundo.querySelector(s), fechar };
  }

  const cabecalho = (n) => `<div class="med-cab"><b>${U.esc(n.nome || '')}</b> · RE ${n.id_contratado}<br><small>${U.esc(n.folha || App.nomeUT(n.id_folha))} · competência ${U.rotuloComp(n.competencia)}</small>
    <div style="margin-top:6px">${n.tipo === 'outros' ? `<span class="tag">${U.esc(n.motivo_fundamentacao || 'Outro motivo')}</span>` : n.datas.map((d) => `<span class="tag">${U.dataBR(d)}</span>`).join('')}</div>
    </div>`;

  const campoArquivo = `<div class="campo"><label>Documento da medida, assinado pelo colaborador</label>
    <input type="file" id="gArq" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,application/pdf,image/*">
    <span class="dica">PDF, Word ou foto (até 10 MB). O sistema lê o documento e confere o <b>nome do colaborador</b>, o <b>tipo de medida</b> e a <b>data de aplicação</b>. Prefira o PDF gerado no computador.</span></div>`;

  // Histórico do colaborador na biblioteca (referência para escolher a ocorrência)
  const historico = (n) => dados.b.filter((b) => String(b.id_contratado) === String(n.id_contratado) && b.tipo !== 'outros').sort((a, b) => String(a.data_aplicacao).localeCompare(String(b.data_aplicacao)));
  const proximaOc = (n) => Math.min(6, historico(n).filter((b) => b.ocorrencia).reduce((m, b) => Math.max(m, b.ocorrencia), 0) + 1);

  function formRegistrar(n) {
    const hist = historico(n);
    const g = gaveta('Registrar decisão da medida', `${cabecalho(n)}
      <div class="med-hist"><b>Histórico na biblioteca:</b> ${hist.length ? hist.map((b) => `<span class="tag">${U.esc(medidaOc(b))} · ${U.dataBR(String(b.data_aplicacao).slice(0, 10))}</span>`).join('') : 'nenhuma medida registrada no sistema. Confira o histórico do colaborador antes de escolher a ocorrência.'}</div>
      <div class="campo"><label for="gAbs">Absenteísmo acumulado do colaborador (SIG) <span style="font-weight:400;color:#6b6b6b">· opcional</span></label><div style="display:flex;align-items:center;gap:6px;max-width:180px"><input type="text" inputmode="decimal" id="gAbs" maxlength="6" placeholder="Ex.: 12,5"><span>%</span></div>
        <span class="dica">Informativo, para apoiar a decisão: consulte o SIG antes de decidir. Um absenteísmo alto reforça a medida; um baixo pode indicar caso isolado. Recomendamos informar sempre, porque o valor fica no histórico do colaborador e ajuda a sustentar a decisão.</span></div>
      <div class="campo"><label>Decisão do coordenador</label>
        <div class="radios" role="radiogroup"><label><input type="radio" name="gAp" value="sim" checked> Aplicar a medida</label><label><input type="radio" name="gAp" value="nao"> Não aplicar</label></div></div>
      <div id="gSim">
        <div class="campo"><label>Tipo de caso</label>
          <div class="radios" role="radiogroup"><label><input type="radio" name="gTipo" value="falta" checked> Faltas injustificadas (desídia)</label><label><input type="radio" name="gTipo" value="abandono"> Abandono de emprego (telegrama)</label></div></div>
        <div id="gFalta">
          <div class="grade-form">
            <div class="campo"><label for="gOc">Ocorrência do colaborador *</label><select id="gOc">${[1, 2, 3, 4, 5, 6].map((o) => `<option value="${o}" ${o === proximaOc(n) ? 'selected' : ''}>${o}ª ocorrência</option>`).join('')}</select>
              <span class="dica">Conte as medidas já aplicadas a ele por faltas.</span></div>
            <div class="campo"><label>Medida pela matriz</label><div id="gMatriz" class="matriz-res"></div></div>
          </div>
          <label class="chk"><input type="checkbox" id="gSevera"> Aplicar medida mais severa que a matriz (Obs. 1)</label>
          <div id="gSeveraC" class="hidden"><div class="grade-form">
            <div class="campo"><label for="gMedS">Medida mais severa *</label><select id="gMedS"></select></div>
            <div class="campo"><label for="gJustS">Justificativa *</label><input id="gJustS" placeholder="Por que a medida mais severa"></div></div></div>
          <label class="chk" id="gTreC"><input type="checkbox" id="gTre"> Treinamento específico refeito (Obs. 3)</label>
        </div>
        <div id="gAband" class="hidden"><div class="campo"><label for="gTel">Telegrama enviado *</label><select id="gTel">${TELEGRAMAS.map((t) => `<option>${t}</option>`).join('')}</select>
          <span class="dica">Abandono: faltas por pelo menos 30 dias. O histórico de telegramas deve ser comunicado ao RH a cada envio.</span></div></div>
        <div class="campo"><label for="gJustE">Justificativa da decisão de aplicar *</label><textarea id="gJustE" rows="3" placeholder="Por que a medida será aplicada: histórico do colaborador, orientações anteriores, impacto na operação"></textarea>
          <span class="dica">Fica registrada nos detalhes da medida e na biblioteca do colaborador.</span></div>
        <div id="gEmi">
          <div class="campo"><label for="gMot">Motivo que vai no aviso *</label><textarea id="gMot" rows="3"></textarea>
            <span class="dica">Texto do campo “motivo(s)” do aviso em PDF. Revise antes de salvar.</span></div>
          <div class="campo"><label for="gCid">Local da prestação do serviço (cidade)</label><input id="gCid" value="Rio de Janeiro" maxlength="60"></div>
          <div id="gEmiInfo"></div></div>
        <div id="gAplic"><div class="grade-form">
          <div class="campo"><label for="gData">Data em que foi aplicada *</label><input type="date" id="gData" max="${hoje()}" value="${hoje()}"></div></div>
          ${campoArquivo}
          <p class="dica">Sem o documento, a notificação fica como <b>“Aguardando documento”</b> e os lembretes diários continuam.</p></div>
        <div id="gJC" class="hidden"><div class="leitura nok" style="margin-top:0"><b>Justa causa: precisa de aprovação do Jurídico</b><p>Ao salvar, a notificação fica como <b>“Encaminhada ao Jurídico”</b> e você recebe o alerta para abrir o chamado. A dispensa só é registrada depois do parecer “JC aprovada”.</p></div></div>
        <div class="campo"><label for="gObs">Observação (opcional)</label><textarea id="gObs" rows="2"></textarea></div>
        <div id="gAviso"></div>
      </div>
      <div id="gNao" class="hidden"><div class="campo"><label for="gJust">Por que a medida não foi aplicada? *</label><textarea id="gJust" rows="3" placeholder="Ex.: a falta foi abonada depois (atestado entregue), colaborador desligado, erro no ponto"></textarea></div></div>
      <div id="gRes"></div>`, 'Salvar');
    const { q } = g;
    const medidaEscolhida = () => {
      if (q('input[name=gTipo]:checked').value === 'abandono') return { medida: q('#gTel').value, letra: q('#gTel').value.startsWith('2') ? 'T2' : 'T1', oc: null };
      const oc = +q('#gOc').value; const [l, m] = MATRIZ[oc];
      if (q('#gSevera').checked && q('#gMedS').value) { const [l2, m2] = ESCALA.find(([x]) => x === q('#gMedS').value); return { medida: m2, letra: l2, oc, severa: true }; }
      return { medida: m, letra: l, oc };
    };
    const alt = () => {
      const sim = q('input[name=gAp]:checked').value === 'sim';
      q('#gSim').classList.toggle('hidden', !sim); q('#gNao').classList.toggle('hidden', sim);
      const ab = q('input[name=gTipo]:checked').value === 'abandono';
      q('#gFalta').classList.toggle('hidden', ab); q('#gAband').classList.toggle('hidden', !ab);
      const oc = +q('#gOc').value; const [l, m] = MATRIZ[oc];
      q('#gMatriz').innerHTML = `<b>${l}</b> · ${U.esc(m)}`;
      const atual = q('#gMedS').value;
      q('#gMedS').innerHTML = ESCALA.filter(([x]) => x > l).map(([x, mm]) => `<option value="${x}">${x} · ${mm}</option>`).join('') || '<option value="">Não há medida mais severa</option>';
      if (atual && [...q('#gMedS').options].some((o) => o.value === atual)) q('#gMedS').value = atual;
      q('#gSeveraC').classList.toggle('hidden', !q('#gSevera').checked);
      const esc = medidaEscolhida();
      const emite = ['A', 'B', 'C', 'D'].includes(esc.letra);
      q('#gJC').classList.toggle('hidden', esc.letra !== 'E'); q('#gAplic').classList.toggle('hidden', esc.letra === 'E' || emite);
      q('#gEmi').classList.toggle('hidden', !emite);
      q('#gEmiInfo').innerHTML = !emite ? '' : ['C', 'D'].includes(esc.letra)
        ? `<div class="msg msg-info">Ao salvar, o <b>Adm UT</b> da UT recebe o aviso para informar a <b>data de início</b> e a <b>data de retorno</b> da suspensão (${esc.letra === 'C' ? '1 dia' : '3 dias'}). O sistema gera o aviso em PDF e ele envia à supervisão.</div>`
        : '<div class="msg msg-info">Ao salvar, o sistema gera o <b>aviso de advertência em PDF</b> e avisa o <b>Adm UT</b> para enviar à supervisão. Depois, o documento assinado é anexado para concluir.</div>';
      q('#gTreC').style.display = ['A', 'B', 'C', 'D'].includes(esc.letra) ? '' : 'none';
      q('#gAviso').innerHTML = ['C', 'D', 'T2'].includes(esc.letra)
        ? `<div class="aviso-jur"><b>${esc.letra === 'T2' ? '2º telegrama' : esc.letra === 'C' ? '1ª suspensão' : '2ª suspensão'}:</b> depois do documento confirmado, você recebe um alerta por e-mail para abrir chamado no Jurídico e avaliar a justa causa.</div>` : '';
    };
    q('#gMot').value = AvisoPDF.motivoPadrao(n);
    g.raiz.querySelectorAll('input[name=gAp], input[name=gTipo]').forEach((r) => r.onchange = alt);
    ['#gOc', '#gSevera', '#gMedS', '#gTel'].forEach((s2) => q(s2).onchange = alt); alt();
    q('[data-ok]').onclick = async (e) => {
      const btn = e.target; btn.disabled = true;
      const sim = q('input[name=gAp]:checked').value === 'sim';
      try {
        const abs = q('#gAbs').value.replace(',', '.');
        if (abs.trim() !== '' && (isNaN(+abs) || +abs < 0 || +abs > 100)) throw new Error('O absenteísmo acumulado deve ser um número entre 0 e 100%.');
        const absV = abs.trim() === '' ? null : +abs;
        if (sim) {
          const esc = medidaEscolhida();
          if (esc.severa && q('#gJustS').value.trim().length < 10) throw new Error('Justifique a medida mais severa que a matriz (Obs. 1).');
          const justE = q('#gJustE').value.trim();
          if (justE.length < 20) throw new Error('Justifique a decisão de aplicar a medida (pelo menos 20 caracteres).');
          const emite = ['A', 'B', 'C', 'D'].includes(esc.letra);
          if (emite && q('#gMot').value.trim().length < 20) throw new Error('Escreva o motivo que vai no aviso (pelo menos 20 caracteres).');
          const arq = esc.letra === 'E' || emite ? null : q('#gArq').files[0];
          if (arq) validarArquivo(arq);
          const data = esc.letra === 'E' || emite ? null : q('#gData').value;
          const st = await DB.registrarMedidaMatriz(n.id, true, data, esc.oc, esc.medida, absV, q('#gObs').value, esc.severa ? q('#gJustS').value : null, emite ? q('#gTre').checked : null,
            justE, emite ? q('#gMot').value.trim() : null, emite ? q('#gCid').value.trim() : null);
          Object.assign(n, { aplicada: true, ocorrencia: esc.oc, medida_aplicada: esc.medida, medida_letra: esc.letra, dias_suspensao: esc.letra === 'C' ? 1 : esc.letra === 'D' ? 3 : null, data_aplicacao: data, status: st,
            justificativa_emissao: justE, motivo_documento: emite ? q('#gMot').value.trim() : null, cidade_emissao: emite ? q('#gCid').value.trim() || 'Rio de Janeiro' : null });
          if (st === 'Aguardando emissão' && ['A', 'B'].includes(esc.letra)) {
            try { const r = await gerarEmitir(n, {}); U.toast('Decisão registrada e aviso gerado. O Adm UT foi avisado para enviar à supervisão.'); baixarBlob(r.blob, r.nome); }
            catch (e2) { console.error(e2); U.toast('Decisão registrada, mas o PDF não foi gerado agora: ' + e2.message + ' O Adm UT pode gerar em “Emitir aviso”.', true); }
          } else if (st === 'Aguardando emissão') U.toast('Decisão registrada. O Adm UT foi avisado para informar as datas da suspensão e emitir o aviso.');
          else if (st === 'Encaminhada ao Jurídico') U.toast('Encaminhada ao Jurídico. Abra o chamado e registre o número no sistema.');
          else if (arq) { await processar(n, arq, g); return; }
          else U.toast('Medida registrada. Anexe o documento assinado para concluir.');
        } else {
          await DB.registrarMedidaMatriz(n.id, false, null, null, null, absV, q('#gJust').value, null, null);
          U.toast('Registrado: medida não aplicada.');
        }
        g.fechar(); await desenhar(true); atualizarBadge();
      } catch (err) { U.msg(q('#gMsg'), 'erro', err.message); btn.disabled = false; }
    };
  }

  // ------------------------------------------------------------ medida por outro motivo (Matriz de Consequências)
  const compDe = (d) => { const [y, m, dd] = d.split('-').map(Number); const dt = new Date(y, m - 1 + (dd >= 16 ? 1 : 0), 1); return `${dt.getFullYear()}-${U.pad(dt.getMonth() + 1)}-01`; };
  function colaboradores() {
    const m = new Map();
    const add = (re, nome, id_folha, folha, data) => {
      if (!re) return; const k = String(re); const x = m.get(k);
      if (!x) m.set(k, { re: k, nome: nome || '', id_folha, folha, data: data || '' });
      else { if (String(nome || '').length > x.nome.length) x.nome = nome; if ((data || '') >= x.data && id_folha) { x.id_folha = id_folha; x.folha = folha; x.data = data || x.data; } }
    };
    for (const o of App.oc || []) add(o.id_contratado, o.nome, o.id_folha, o.folha, o.data);
    for (const n of dados.n) add(n.id_contratado, n.nome, n.id_folha, n.folha, String(n.criado_em || '').slice(0, 10));
    // os dados já chegam filtrados pelas UTs do usuário (regras do banco)
    return [...m.values()].sort((a, b) => a.nome.localeCompare(b.nome));
  }

  function formOutros() {
    const MC = window.MATRIZ_CONSEQ; const lista = colaboradores();
    const funds = [...new Set(MC.CONDUTAS.map((c) => c.fund))];
    const g = gaveta('Medida disciplinar por outro motivo', `
      <p class="dica" style="margin:0">Para advertências, suspensões ou justa causa que <b>não</b> são por faltas. A medida segue a <b>Matriz de Consequências</b> (D-00348-0175.151). Faltas injustificadas e abandono de emprego continuam pelas notificações automáticas.</p>
      <div class="campo"><label for="oColab">Colaborador *</label>
        <input id="oColab" list="oColabs" placeholder="Digite o nome ou o RE" autocomplete="off">
        <datalist id="oColabs">${lista.map((c) => `<option value="${U.esc(c.nome)} · RE ${c.re}"></option>`).join('')}</datalist>
        <div id="oColabInfo" class="dica"></div></div>
      <div class="grade-form">
        <div class="campo"><label for="oFund">Fundamentação *</label><select id="oFund"><option value="">Selecione</option>${funds.map((f) => `<option>${U.esc(f)}</option>`).join('')}</select></div>
        <div class="campo"><label for="oData">Data do fato *</label><input type="date" id="oData" max="${hoje()}" value="${hoje()}"></div>
      </div>
      <div class="campo"><label for="oCond">Comportamento / conduta *</label><select id="oCond" disabled><option value="">Escolha a fundamentação primeiro</option></select></div>
      <div id="oProg"></div>
      <div id="oHist" class="med-hist hidden"></div>
      <div class="grade-form">
        <div class="campo"><label for="oOc">Ocorrência nesta fundamentação *</label><select id="oOc">${[1, 2, 3, 4, 5, 6].map((o) => `<option value="${o}">${o}ª ocorrência</option>`).join('')}</select>
          <span class="dica">Conte as medidas já aplicadas ao colaborador por esta mesma fundamentação (ex.: só insubordinação). Medidas por faltas não entram na conta.</span></div>
        <div class="campo"><label>Medida pela matriz</label><div id="oMatriz" class="matriz-res">-</div></div>
      </div>
      <label class="chk"><input type="checkbox" id="oSevera"> Aplicar medida mais severa que a matriz (Obs. 1)</label>
      <div id="oSeveraC" class="hidden"><div class="grade-form">
        <div class="campo"><label for="oMedS">Medida mais severa *</label><select id="oMedS"></select></div>
        <div class="campo"><label for="oJustS">Justificativa *</label><input id="oJustS" placeholder="Por que a medida mais severa"></div></div></div>
      <div class="campo"><label for="oDesc">Descrição do fato *</label><textarea id="oDesc" rows="3" placeholder="O que aconteceu, onde, quem presenciou e quais evidências existem (relato, foto, B.O., registro do sistema)"></textarea></div>
      <div class="campo"><label for="oJustE">Justificativa da decisão de aplicar *</label><textarea id="oJustE" rows="2" placeholder="Por que a medida será aplicada: gravidade, histórico, orientações anteriores"></textarea>
        <span class="dica">Fica registrada nos detalhes da medida e na biblioteca do colaborador.</span></div>
      <div id="oAplic">
        <label class="chk" id="oTreC"><input type="checkbox" id="oTre"> Treinamento específico refeito (Obs. 3)</label>
        <div class="campo"><label for="oMot">Motivo que vai no aviso *</label><textarea id="oMot" rows="3"></textarea>
          <span class="dica">Montado a partir da conduta e da descrição do fato. Revise antes de registrar.</span></div>
        <div class="campo"><label for="oCid">Local da prestação do serviço (cidade)</label><input id="oCid" value="Rio de Janeiro" maxlength="60"></div>
        <div id="oEmiInfo"></div></div>
      <div id="oJC" class="hidden"><div class="leitura nok" style="margin-top:0"><b>Justa causa: precisa de aprovação do Jurídico</b><p>Ao salvar, a medida fica como <b>“Encaminhada ao Jurídico”</b> e você recebe o alerta para abrir o chamado. A dispensa só é registrada depois do parecer “JC aprovada”. Os desligamentos por justa causa devem ter evidências comprobatórias.</p></div></div>
      <div id="oObsG"></div>
      <div id="gRes"></div>`, 'Registrar medida');
    g.raiz.querySelector('.drawer').classList.add('drawer-largo');
    const { q } = g;
    const colab = () => { const v = q('#oColab').value; const re = (v.match(/RE\s*(\d+)/) || [])[1] || (/^\d+$/.test(v.trim()) ? v.trim() : ''); return lista.find((c) => c.re === re) || null; };
    const conduta = () => MC.porId(q('#oCond').value);
    // a ocorrência é contada por fundamentação: insubordinação conta só insubordinação; faltas seguem o fluxo próprio
    const histConduta = (c, cd) => (c && cd ? dados.b.filter((b) => String(b.id_contratado) === c.re && b.tipo === 'outros' && b.motivo_fundamentacao === cd.fund) : []);
    const escolha = () => {
      const cd = conduta(); if (!cd) return null;
      const oc = +q('#oOc').value; const base = MC.medidaDa(cd, oc);
      if (q('#oSevera').checked && q('#oMedS').value) return { ...base, letra: q('#oMedS').value, medida: MC.MEDIDA[q('#oMedS').value], severa: true, oc, cd };
      return { ...base, oc, cd };
    };
    const alt = (mudouConduta) => {
      const c = colab();
      q('#oColabInfo').innerHTML = c ? `UT: <b>${U.esc(c.folha || App.nomeUT(c.id_folha))}</b>` : (q('#oColab').value ? '<span style="color:#9c3022">Escolha um colaborador da lista.</span>' : '');
      const f = q('#oFund').value;
      if (mudouConduta === 'fund') {
        const cs = MC.CONDUTAS.filter((x) => x.fund === f);
        q('#oCond').innerHTML = cs.length ? (cs.length > 1 ? '<option value="">Selecione</option>' : '') + cs.map((x) => `<option value="${x.id}">${U.esc(x.conduta)}</option>`).join('') : '<option value="">Escolha a fundamentação primeiro</option>';
        q('#oCond').disabled = !cs.length;
      }
      const cd = conduta();
      if (mudouConduta && cd && c) { const h = histConduta(c, cd); q('#oOc').value = String(Math.min(6, h.reduce((m, b) => Math.max(m, b.ocorrencia || 0), 0) + 1)); }
      q('#oProg').innerHTML = cd ? `<div class="prog-matriz"><span class="pm-rot">${U.esc(cd.base)} · progressão da matriz</span>${[1, 2, 3, 4, 5, 6].map((o) => { const l = cd.prog[o - 1]; return `<span class="pm ${l ? 'pm-' + l : 'pm-vazio'} ${o === +q('#oOc').value ? 'pm-on' : ''}"><small>${o}ª</small><b>${l || '·'}</b></span>`; }).join('')}<span class="pm-leg">A advertência verbal · B escrita · C suspensão 1 dia · D suspensão 3 dias · E justa causa</span></div>` : '';
      const h = histConduta(c, cd);
      q('#oHist').classList.toggle('hidden', !(c && cd));
      q('#oHist').innerHTML = c && cd ? `<b>Histórico em ${U.esc(cd.fund)}:</b> ${h.length ? h.map((b) => `<span class="tag">${U.esc(medidaOc(b))} · ${U.dataBR(String(b.data_aplicacao).slice(0, 10))}</span>`).join('') : 'nenhuma medida por esta fundamentação registrada no sistema.'}` : '';
      const e = escolha();
      q('#oMatriz').innerHTML = e ? `<b>${MC.medidaDa(e.cd, e.oc).letra}</b> · ${U.esc(MC.medidaDa(e.cd, e.oc).medida)}` : '-';
      const lb = e ? MC.medidaDa(e.cd, e.oc).letra : 'E'; const atual = q('#oMedS').value;
      q('#oMedS').innerHTML = ESCALA.filter(([x]) => x > lb).map(([x, mm]) => `<option value="${x}">${x} · ${mm}</option>`).join('') || '<option value="">Não há medida mais severa</option>';
      if (atual && [...q('#oMedS').options].some((o) => o.value === atual)) q('#oMedS').value = atual;
      q('#oSeveraC').classList.toggle('hidden', !q('#oSevera').checked);
      const letra = e ? e.letra : '';
      q('#oJC').classList.toggle('hidden', letra !== 'E'); q('#oAplic').classList.toggle('hidden', letra === 'E');
      q('#oTreC').style.display = ['A', 'B', 'C', 'D'].includes(letra) ? '' : 'none';
      if (!q('#oMot').dataset.editado) q('#oMot').value = cd ? AvisoPDF.motivoPadrao({ tipo: 'outros', motivo_conduta: cd.conduta, motivo_fundamentacao: cd.fund, data_fato: q('#oData').value, descricao_fato: q('#oDesc').value.trim() }) : '';
      q('#oEmiInfo').innerHTML = !letra || letra === 'E' ? '' : ['C', 'D'].includes(letra)
        ? '<div class="msg msg-info">Ao registrar, o <b>Adm UT</b> recebe o aviso para informar o início e o retorno da suspensão e gerar o aviso em PDF.</div>'
        : '<div class="msg msg-info">Ao registrar, o sistema gera o <b>aviso de advertência em PDF</b> e avisa o <b>Adm UT</b> para enviar à supervisão.</div>';
      q('#oObsG').innerHTML = (cd && cd.obs ? `<div class="aviso-jur"><b>Atenção:</b> ${U.esc(cd.obs)}</div>` : '')
        + (['C', 'D'].includes(letra) ? `<div class="aviso-jur"><b>${letra === 'C' ? 'Suspensão de 1 dia' : 'Suspensão de 3 dias'}:</b> depois do documento confirmado, você recebe um alerta por e-mail para abrir chamado no Jurídico, como nas faltas.</div>` : '');
    };
    q('#oMot').oninput = () => { q('#oMot').dataset.editado = '1'; };
    q('#oDesc').oninput = () => alt(false); q('#oData').onchange = () => alt(false);
    q('#oColab').oninput = () => alt(true);
    q('#oFund').onchange = () => alt('fund');
    q('#oCond').onchange = () => alt(true);
    ['#oOc', '#oSevera', '#oMedS'].forEach((x) => q(x).onchange = () => alt(false));
    alt(false);
    q('[data-ok]').onclick = async (ev) => {
      const btn = ev.target; btn.disabled = true;
      try {
        const c = colab(); if (!c) throw new Error('Escolha o colaborador na lista (nome ou RE).');
        const e = escolha(); if (!e) throw new Error('Escolha a fundamentação e a conduta da matriz.');
        if (!q('#oData').value) throw new Error('Informe a data do fato.');
        if (q('#oDesc').value.trim().length < 20) throw new Error('Descreva o fato com pelo menos 20 caracteres (o que, onde, evidências).');
        if (e.severa && q('#oJustS').value.trim().length < 10) throw new Error('Justifique a medida mais severa que a matriz (Obs. 1).');
        if (q('#oJustE').value.trim().length < 20) throw new Error('Justifique a decisão de aplicar a medida (pelo menos 20 caracteres).');
        if (e.letra !== 'E' && q('#oMot').value.trim().length < 20) throw new Error('Escreva o motivo que vai no aviso (pelo menos 20 caracteres).');
        const r = await DB.registrarMedidaOutros({
          id_contratado: +c.re, nome: c.nome, id_folha: c.id_folha, folha: c.folha, competencia: compDe(q('#oData').value),
          base: e.cd.base, fundamentacao: e.cd.fund, conduta: e.cd.conduta, data_fato: q('#oData').value, descricao: q('#oDesc').value.trim(),
          ocorrencia: e.oc, medida: e.medida, letra: e.letra, justificativa_severa: e.severa ? q('#oJustS').value.trim() : null,
          treinamento: ['A', 'B', 'C', 'D'].includes(e.letra) ? q('#oTre').checked : null,
          justificativa_emissao: q('#oJustE').value.trim(), motivo_documento: e.letra === 'E' ? null : q('#oMot').value.trim(), cidade: q('#oCid').value.trim() });
        if (r.status === 'Encaminhada ao Jurídico') U.toast('Encaminhada ao Jurídico. Abra o chamado e registre o número no sistema.');
        else if (r.status === 'Aguardando emissão' && ['A', 'B'].includes(e.letra)) {
          await carregar(); const n = dados.n.find((x) => x.id === r.id);
          try { if (!n) throw new Error('notificação não encontrada.'); const rr = await gerarEmitir(n, {}); baixarBlob(rr.blob, rr.nome); U.toast('Medida registrada e aviso gerado. O Adm UT foi avisado para enviar à supervisão.'); }
          catch (e2) { console.error(e2); U.toast('Medida registrada, mas o PDF não foi gerado agora: ' + e2.message + ' O Adm UT pode gerar em “Emitir aviso”.', true); }
        } else U.toast('Medida registrada. O Adm UT foi avisado para informar as datas da suspensão e emitir o aviso.');
        g.fechar(); await desenhar(true); atualizarBadge();
      } catch (err) { U.msg(q('#gMsg'), 'erro', err.message); btn.disabled = false; }
    };
  }

  // ------------------------------------------------------------ emissão do aviso (PDF)
  const somaDias = (iso, d) => { const [a, m, dd] = iso.split('-').map(Number); const x = new Date(a, m - 1, dd + d); return `${x.getFullYear()}-${U.pad(x.getMonth() + 1)}-${U.pad(x.getDate())}`; };
  function baixarBlob(blob, nome) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nome; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
  // Gera o PDF com os dados do colaborador, guarda no armazenamento e registra a emissão
  async function gerarEmitir(n, x) {
    const dd = await DB.medidaDadosDocumento(n.id);
    const d = { letra: n.medida_letra, nome: dd.nome || n.nome, re: dd.re, ut: dd.ut, cargo: dd.funcao || '', coligada_nome: dd.coligada_nome,
      motivo: n.motivo_documento || AvisoPDF.motivoPadrao(n), cidade: x.cidade || n.cidade_emissao || 'Rio de Janeiro', data: hoje(),
      inicio: x.inicio || null, retorno: x.retorno || null, dias: n.dias_suspensao };
    const blob = await AvisoPDF.gerar(d);
    const nome = AvisoPDF.nomeArquivo(d);
    const arq = new File([blob], nome, { type: 'application/pdf' });
    const caminho = await DB.enviarArquivoMedida(n, arq);
    await DB.emitirMedida(n.id, caminho, d.data, d.cidade, d.inicio, d.retorno);
    Object.assign(n, { documento_emitido: caminho, emitido_em: new Date().toISOString(), data_aplicacao: d.data, cidade_emissao: d.cidade, suspensao_inicio: d.inicio, suspensao_retorno: d.retorno });
    return { blob, nome, caminho };
  }

  function formEmitir(n) {
    const susp = ['C', 'D'].includes(n.medida_letra);
    const g = gaveta('Emitir aviso da medida', `${cabecalho(n)}
      <div class="med-inf"><b>${U.esc(medidaOc(n))}</b>${n.decidido_por ? ` · decidida por ${U.esc(nomeU(n.decidido_por))}` : ''}${n.justificativa_emissao ? `<br><small>Justificativa: ${U.esc(n.justificativa_emissao)}</small>` : ''}</div>
      <div class="campo"><label>Motivo no aviso</label><div class="med-hist" style="margin:0">${U.esc(n.motivo_documento || AvisoPDF.motivoPadrao(n))}</div></div>
      ${susp ? `<div class="grade-form">
        <div class="campo"><label for="eIni">Início da suspensão *</label><input type="date" id="eIni" min="${hoje()}" value="${n.suspensao_inicio ? String(n.suspensao_inicio).slice(0, 10) : somaDias(hoje(), 1)}"></div>
        <div class="campo"><label for="eRet">Data de retorno *</label><input type="date" id="eRet" value="${n.suspensao_retorno ? String(n.suspensao_retorno).slice(0, 10) : somaDias(hoje(), 1 + n.dias_suspensao)}"></div></div>
        <p class="dica" style="margin-top:0">Suspensão de <b>${n.dias_suspensao} dia${n.dias_suspensao > 1 ? 's' : ''}</b>, conforme a medida decidida. O retorno é o dia em que o colaborador volta ao serviço (se cair em folga, use o próximo dia de trabalho).</p>` : ''}
      <div class="campo"><label for="eCid">Local da prestação do serviço (cidade)</label><input id="eCid" maxlength="60" value="${U.esc(n.cidade_emissao || 'Rio de Janeiro')}"></div>
      <div id="ePdf" style="margin:6px 0 10px">${n.documento_emitido ? `<div class="leitura ok" style="margin:0"><b>Aviso gerado</b><p><a href="#" data-doc="${U.esc(n.documento_emitido)}">Baixar o aviso em PDF</a>${susp ? ' · se precisar corrigir as datas, gere de novo.' : ''}</p></div>` : ''}</div>
      <button class="btn btn-linha" type="button" id="eGerar">${n.documento_emitido ? 'Gerar o aviso de novo' : 'Gerar aviso em PDF'}</button>
      <p class="dica">Envie o aviso à <b>supervisão</b> para colher a assinatura do colaborador (e das testemunhas, se ele se recusar) e confirme o envio. Depois anexe o documento assinado para concluir.</p>`, 'Confirmar envio à supervisão');
    const { q } = g;
    const ligarDocs = () => g.raiz.querySelectorAll('[data-doc]').forEach((a) => a.onclick = (e) => { e.preventDefault(); abrirDoc(a.dataset.doc); });
    ligarDocs();
    if (susp) q('#eIni').onchange = () => { if (q('#eIni').value) q('#eRet').value = somaDias(q('#eIni').value, n.dias_suspensao); };
    const ok = q('[data-ok]'); ok.disabled = !n.documento_emitido;
    q('#eGerar').onclick = async (e) => {
      const b = e.target; b.disabled = true; b.textContent = 'Gerando…';
      try {
        let x = { cidade: q('#eCid').value.trim() };
        if (susp) {
          x.inicio = q('#eIni').value; x.retorno = q('#eRet').value;
          if (!x.inicio || !x.retorno) throw new Error('Informe a data de início e a data de retorno da suspensão.');
          if (x.inicio < hoje()) throw new Error('A suspensão não pode começar antes de hoje (data de emissão do aviso).');
          if (x.retorno < somaDias(x.inicio, n.dias_suspensao)) throw new Error(`O retorno deve ser pelo menos ${n.dias_suspensao} dia(s) depois do início.`);
        }
        const r = await gerarEmitir(n, x);
        baixarBlob(r.blob, r.nome);
        q('#ePdf').innerHTML = `<div class="leitura ok" style="margin:0"><b>Aviso gerado e baixado</b><p><a href="#" data-doc="${U.esc(r.caminho)}">Abrir o aviso em PDF</a> · ${U.esc(r.nome)}</p></div>`;
        ligarDocs(); ok.disabled = false; b.textContent = 'Gerar o aviso de novo';
      } catch (err) { U.msg(q('#gMsg'), 'erro', err.message); b.textContent = n.documento_emitido ? 'Gerar o aviso de novo' : 'Gerar aviso em PDF'; }
      b.disabled = false;
    };
    ok.onclick = async (e) => {
      e.target.disabled = true;
      try { await DB.confirmarEnvioSupervisao(n.id); U.toast('Envio confirmado. Agora anexe o documento assinado para concluir.'); g.fechar(); await desenhar(true); atualizarBadge(); }
      catch (err) { U.msg(q('#gMsg'), 'erro', err.message); e.target.disabled = false; }
    };
  }

  function formChamado(n) {
    const g = gaveta('Registrar chamado no Jurídico', `${cabecalho(n)}
      <div class="med-inf">Marco atingido: <b>${U.esc(medidaOc(n))}</b>${n.data_aplicacao ? ' em ' + U.dataBR(n.data_aplicacao) : ''} · absenteísmo acumulado ${n.absenteismo != null ? U.n1(n.absenteismo) + '%' : '-'}</div>
      <p class="dica">Abra um chamado para o setor Jurídico avaliar a dispensa por justa causa (CLT, art. 482) e informe o número abaixo.</p>
      <div class="campo"><label for="gCham">Número do chamado *</label><input id="gCham" placeholder="Ex.: JUR-2026-0123"></div>`, 'Salvar chamado');
    g.q('[data-ok]').onclick = async (e) => {
      e.target.disabled = true;
      try { await DB.registrarChamadoJuridico(n.id, g.q('#gCham').value); U.toast('Chamado registrado. Agora aguarde o parecer do Jurídico.'); g.fechar(); await desenhar(true); atualizarBadge(); }
      catch (err) { U.msg(g.q('#gMsg'), 'erro', err.message); e.target.disabled = false; }
    };
  }

  function formParecer(n) {
    const jc = n.status === 'Encaminhada ao Jurídico';
    const g = gaveta('Registrar parecer do Jurídico', `${cabecalho(n)}
      <div class="med-inf">Chamado <b>${U.esc(n.chamado_numero || '')}</b> · ${U.esc(medidaOc(n))}</div>
      <div class="campo"><label>Parecer do Jurídico *</label>
        <div class="radios" role="radiogroup"><label><input type="radio" name="gJc" value="sim"> JC aprovada</label><label><input type="radio" name="gJc" value="nao"> JC não aprovada</label></div></div>
      ${jc ? `<div class="campo" id="gDataJcC"><label for="gDataJc">Data da dispensa por justa causa *</label><input type="date" id="gDataJc" max="${hoje()}" value="${hoje()}"></div>
        <p class="dica">Se a JC não for aprovada, a notificação volta para você registrar outra medida da matriz.</p>` : ''}
      <div class="campo"><label for="gObsJc">Observação do parecer</label><textarea id="gObsJc" rows="2"></textarea></div>`, 'Salvar parecer');
    g.q('[data-ok]').onclick = async (e) => {
      e.target.disabled = true;
      try {
        const r = g.q('input[name=gJc]:checked'); if (!r) throw new Error('Escolha o parecer: JC aprovada ou não aprovada.');
        const st = await DB.registrarDecisaoJC(n.id, r.value === 'sim', jc && r.value === 'sim' ? g.q('#gDataJc').value : null, g.q('#gObsJc').value);
        U.toast(st === 'JC aprovada' ? 'Parecer registrado: JC aprovada.' : jc ? 'JC não aprovada: registre outra medida da matriz.' : 'Parecer registrado: JC não aprovada.');
        g.fechar(); await desenhar(true); atualizarBadge();
      } catch (err) { U.msg(g.q('#gMsg'), 'erro', err.message); e.target.disabled = false; }
    };
  }

  function formAnexar(n) {
    const g = gaveta('Anexar documento da medida', `${cabecalho(n)}
      <div class="med-inf">Medida informada: <b>${U.esc(medidaOc(n))}</b> aplicada em <b>${U.dataBR(n.data_aplicacao)}</b>${n.status === 'Documento divergente' ? '<br><span style="color:#9c3022">O documento anterior não confirmou a medida. Veja o motivo em “Detalhes” e envie o documento correto.</span>' : ''}</div>
      ${campoArquivo}<div id="gRes"></div>`, 'Enviar e ler documento');
    g.q('[data-ok]').onclick = async (e) => {
      const btn = e.target; btn.disabled = true;
      try { const arq = g.q('#gArq').files[0]; if (!arq) throw new Error('Escolha o arquivo do documento.'); validarArquivo(arq); await processar(n, arq, g); }
      catch (err) { U.msg(g.q('#gMsg'), 'erro', err.message); btn.disabled = false; }
    };
  }

  function validarArquivo(arq) {
    if (arq.size > 10 * 1024 * 1024) throw new Error('O arquivo passa de 10 MB. Reduza o tamanho ou envie em PDF.');
    if (!/\.(pdf|jpe?g|png|webp|docx)$/i.test(arq.name)) throw new Error('Formato não aceito. Envie PDF, Word (.docx) ou foto (JPG, PNG).');
  }

  // Envia, lê e registra o documento; mostra o resultado da leitura
  async function processar(n, arq, g) {
    const res = g.q('#gRes');
    res.innerHTML = '<div class="msg msg-info">Enviando e lendo o documento…</div>';
    const caminho = await DB.enviarArquivoMedida(n, arq);
    const leitura = await Leitura.ler(arq, n, { medida: n.medida_aplicada, data: String(n.data_aplicacao).slice(0, 10), dias: n.dias_suspensao }, caminho);
    const status = await DB.registrarDocumentoMedida(n.id, caminho, arq, leitura, leitura.confirmado);
    const item = (ok, txt) => `<li class="${ok ? 'ok' : 'nok'}"><span>${ok ? '✓' : '✗'}</span>${txt}</li>`;
    res.innerHTML = `<div class="leitura ${leitura.confirmado ? 'ok' : 'nok'}">
      <b>${leitura.confirmado ? 'Documento confirmado' : 'O documento não confirmou a medida'}</b>
      <ul>${item(leitura.nome.ok, 'Nome do colaborador')}${item(leitura.medida.ok, 'Tipo de medida: ' + U.esc(n.medida_aplicada))}${/^Suspens/i.test(n.medida_aplicada) ? item(leitura.dias.ok, `Dias de suspensão: ${n.dias_suspensao}`) : ''}${item(leitura.data.ok, 'Data de aplicação: ' + U.dataBR(String(n.data_aplicacao).slice(0, 10)))}</ul>
      <small>Leitura: ${U.esc(leitura.metodo || '-')}. ${U.esc(leitura.resumo)}</small>
      ${leitura.confirmado ? `<p>Registro incluído na <b>biblioteca</b> de ${U.esc(n.nome)}. Notificação concluída.</p>` : '<p>A notificação ficou como <b>“Documento divergente”</b>. Envie o documento correto ou peça à administração a conferência.</p>'}</div>`;
    const ok = g.q('[data-ok]'); ok.textContent = 'Fechar'; ok.disabled = false;
    ok.onclick = async () => { g.fechar(); await desenhar(true); atualizarBadge(); };
    g.q('[data-x]').classList.add('hidden');
    U.toast(status === 'Concluída' ? 'Documento confirmado e registrado na biblioteca.' : 'Documento enviado, mas não confirmou a medida.', status !== 'Concluída');
  }

  function formConferir(n) {
    const docs = dados.d.filter((d) => d.notificacao_id === n.id).sort((a, b) => String(b.enviado_em).localeCompare(String(a.enviado_em)));
    const g = gaveta('Conferir documento (administração)', `${cabecalho(n)}
      <div class="med-inf">Medida informada: <b>${U.esc(medidaOc(n))}</b> em <b>${U.dataBR(n.data_aplicacao)}</b></div>
      <div class="campo"><label>Documento conferido</label>${docs.map((d, i) => `<label class="chk"><input type="radio" name="gDoc" value="${d.id}" ${i === 0 ? 'checked' : ''}> <a href="#" data-doc="${U.esc(d.caminho)}">${U.esc(d.nome_arquivo)}</a> <small>(${U.esc((d.leitura && d.leitura.resumo) || '')})</small></label>`).join('')}</div>
      <div class="campo"><label for="gMot">O que foi conferido *</label><textarea id="gMot" rows="3" placeholder="Ex.: documento digitalizado legível, assinado pelo colaborador, com a medida e a data informadas"></textarea></div>
      <p class="dica">Use só quando a leitura automática não conseguir ler um documento correto (por exemplo, foto ou digitalização). A confirmação fica registrada com o seu nome.</p>`, 'Confirmar medida');
    g.raiz.querySelectorAll('[data-doc]').forEach((a) => a.onclick = (e) => { e.preventDefault(); abrirDoc(a.dataset.doc); });
    g.q('[data-ok]').onclick = async (e) => {
      e.target.disabled = true;
      try { const d = g.q('input[name=gDoc]:checked'); await DB.confirmarMedidaManual(n.id, +(d && d.value), g.q('#gMot').value); U.toast('Medida confirmada e registrada na biblioteca.'); g.fechar(); await desenhar(true); atualizarBadge(); }
      catch (err) { U.msg(g.q('#gMsg'), 'erro', err.message); e.target.disabled = false; }
    };
  }

  // ------------------------------------------------------------ biblioteca
  function abaBiblioteca(bib) {
    const q = U.norm(est.busca); const us = new Set((est.ut || []).map(String));
    const lista = bib.filter((b) => (!us.size || us.has(String(b.id_folha))) && (!est.comp || String(b.competencia).slice(0, 10) === est.comp) && (!q || U.norm(b.nome + ' ' + b.id_contratado).includes(q)));
    const grupos = {};
    for (const b of lista) (grupos[b.id_contratado] = grupos[b.id_contratado] || []).push(b);
    const cols = Object.values(grupos).map((g) => g.sort((a, b) => String(b.data_aplicacao).localeCompare(String(a.data_aplicacao)))).sort((a, b) => b.length - a.length || String(b[0].data_aplicacao).localeCompare(String(a[0].data_aplicacao)));
    const ano = (g) => g.filter((b) => String(b.data_aplicacao) >= new Date(Date.now() - 365 * 864e5).toISOString().slice(0, 10)).length;
    $('painelMed').innerHTML = `<section class="card">
      <div class="card-topo"><div><h3>Biblioteca de medidas por colaborador</h3><div class="ajuda">Registro permanente das medidas confirmadas pela leitura do documento (ou pela conferência da administração). ${cols.length} colaborador(es) · ${lista.length} registro(s)</div></div>
        <div class="ferr"><button type="button" id="bCsv">Exportar CSV</button></div></div>
      ${cols.length ? `<div class="biblioteca">${cols.map((g) => `<article class="bib">
        <header><div><b>${U.esc(g[0].nome || '')}</b><small>RE ${g[0].id_contratado} · ${U.esc(g[0].folha || App.nomeUT(g[0].id_folha))}</small></div>
          <div class="bib-num"><span><b>${g.length}</b> medida(s)</span><span><b>${ano(g)}</b> nos últimos 12 meses</span></div></header>
        <ol>${g.map((b) => `<li><span class="quando">${U.dataBR(String(b.data_aplicacao).slice(0, 10))}</span><span class="o-que"><b>${U.esc(medidaOc(b))}</b>${b.medida_letra && b.medida_letra.length === 1 ? ` <span class="tag">${b.medida_letra}</span>` : ''}<small>${b.motivo_conduta ? `${U.esc(b.motivo_fundamentacao || '')}: ${U.esc(b.motivo_conduta)} · ` : `Competência ${U.rotuloComp(String(b.competencia).slice(0, 10))} · ${b.qtd_faltas || '-'} falta(s)`}${b.absenteismo != null ? ` · absenteísmo ${U.n1(b.absenteismo)}%` : ''} · ${U.esc(b.origem)}${b.juridico_status ? ` · Jurídico: ${U.esc(b.juridico_status)}${b.chamado_numero ? ' (' + U.esc(b.chamado_numero) + ')' : ''}` : ''}</small>${b.justificativa_emissao ? `<small class="bib-just"><b>Decisão${b.decidido_por ? ' de ' + U.esc(nomeU(b.decidido_por)) : ''}:</b> ${U.esc(b.justificativa_emissao)}</small>` : ''}${b.suspensao_inicio ? `<small>Suspensão a partir de ${U.dataBR(String(b.suspensao_inicio).slice(0, 10))}, retorno em ${U.dataBR(String(b.suspensao_retorno).slice(0, 10))}</small>` : ''}</span>
          ${b.caminho ? `<a href="#" data-doc="${U.esc(b.caminho)}" class="btn btn-linha btn-mini">Documento</a>` : ''}</li>`).join('')}</ol></article>`).join('')}</div>`
        : '<div class="vazio">Nenhum registro na biblioteca ainda. Os registros entram aqui quando o documento da medida é lido e confirmado.</div>'}
    </section>`;
    $('painelMed').querySelectorAll('[data-doc]').forEach((a) => a.onclick = (e) => { e.preventDefault(); abrirDoc(a.dataset.doc); });
    $('bCsv').onclick = () => U.baixarCSV('biblioteca-medidas.csv', [['Colaborador', 'RE', 'UT', 'Data de aplicação', 'Ocorrência', 'Medida', 'Letra', 'Dias', 'Absenteísmo (%)', 'Competência', 'Faltas', 'Origem', 'Jurídico', 'Chamado', 'Justificativa da decisão'],
      ...lista.map((b) => [b.nome, b.id_contratado, b.folha, U.dataBR(String(b.data_aplicacao).slice(0, 10)), b.ocorrencia ? b.ocorrencia + 'ª' : '', b.medida, b.medida_letra || '', b.dias_suspensao || '', b.absenteismo != null ? String(b.absenteismo).replace('.', ',') : '', U.rotuloComp(String(b.competencia).slice(0, 10)), b.qtd_faltas, b.origem, b.juridico_status || '', b.chamado_numero || '', b.justificativa_emissao || ''])]);
  }

  // ------------------------------------------------------------ acompanhamento
  function abaPainel(lista) {
    const porResp = {};
    for (const n of lista) {
      const rs = n.responsaveis && n.responsaveis.length ? n.responsaveis : ['(sem coordenador)'];
      for (const r of rs) {
        const x = (porResp[r] = porResp[r] || { geradas: 0, abertas: 0, atrasadas: 0, concluidas: 0, nao: 0, noPrazo: 0 });
        x.geradas++; if (ABERTOS.includes(n.status)) x.abertas++; if (atrasada(n)) x.atrasadas++;
        if (n.status === 'Concluída') { x.concluidas++; if (String(n.concluido_em).slice(0, 10) <= n.prazo) x.noPrazo++; }
        if (n.status === 'Não aplicada') x.nao++;
      }
    }
    const porComp = {};
    for (const n of lista) { const x = (porComp[n.competencia] = porComp[n.competencia] || { geradas: 0, abertas: 0, fin: 0, faltas: 0 }); x.geradas++; x.faltas += n.qtd_faltas; if (ABERTOS.includes(n.status)) x.abertas++; else x.fin++; }
    const linhas = Object.entries(porResp).sort((a, b) => b[1].abertas - a[1].abertas || b[1].geradas - a[1].geradas);
    $('painelMed').innerHTML = `<div class="grade-2">
      <section class="card"><div class="card-topo"><div><h3>Por coordenador</h3><div class="ajuda">Notificações dos filtros atuais. Finalizadas = concluídas + não aplicadas.</div></div></div>
        ${linhas.length ? `<div class="tabela-wrap"><table class="t"><thead><tr><th>Coordenador</th><th class="num">Geradas</th><th class="num">Em aberto</th><th class="num">Atrasadas</th><th class="num">Concluídas</th><th class="num">Não aplicadas</th><th class="num">No prazo</th></tr></thead><tbody>
        ${linhas.map(([e, x]) => `<tr><td><b>${U.esc(e.includes('@') ? nomeU(e) : e)}</b></td><td class="num">${x.geradas}</td><td class="num">${x.abertas}</td><td class="num" style="${x.atrasadas ? 'color:#c62828;font-weight:600' : ''}">${x.atrasadas}</td><td class="num">${x.concluidas}</td><td class="num">${x.nao}</td><td class="num">${x.concluidas ? U.n0(x.noPrazo / x.concluidas * 100) + '%' : '-'}</td></tr>`).join('')}</tbody></table></div>` : '<div class="vazio">Sem notificações.</div>'}</section>
      <section class="card"><div class="card-topo"><div><h3>Por competência</h3><div class="ajuda">O GEOP recebe este resumo por e-mail toda segunda-feira.</div></div></div>
        ${Object.keys(porComp).length ? `<div class="tabela-wrap"><table class="t"><thead><tr><th>Competência</th><th class="num">Faltas</th><th class="num">Geradas</th><th class="num">Finalizadas</th><th class="num">Em aberto</th></tr></thead><tbody>
        ${Object.entries(porComp).sort((a, b) => b[0].localeCompare(a[0])).map(([c, x]) => `<tr><td>${U.rotuloCompLongo(c)}</td><td class="num">${x.faltas}</td><td class="num">${x.geradas}</td><td class="num">${x.fin}</td><td class="num">${x.abertas}</td></tr>`).join('')}</tbody></table></div>` : '<div class="vazio">Sem notificações.</div>'}</section>
    </div>`;
  }

  window.Medidas = { render, atualizarBadge };
})();
