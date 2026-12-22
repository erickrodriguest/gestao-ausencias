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
  const ABERTOS = ['Aberta', 'Aguardando documento', 'Documento divergente'];
  const COR = { 'Aberta': '#ff460a', 'Aguardando documento': '#e3a400', 'Documento divergente': '#9c3022', 'Concluída': '#2e7d32', 'Não aplicada': '#6b6b6b' };
  const MEDIDAS = ['Advertência escrita', 'Suspensão', 'Convocação formal de retorno'];
  let dados = null;
  let est = { aba: 'notificacoes', geop: '', cart: '', ut: [], comp: '', sit: 'abertas', busca: '', abertos: new Set() };

  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
  const atrasada = (n) => ABERTOS.includes(n.status) && n.prazo < hoje();
  const podeTratar = () => App.ehAdmin() || !App.ehGeop();
  const medidaTxt = (m, dias) => (m ? m + (dias ? ` (${dias} dia${dias > 1 ? 's' : ''})` : '') : '-');
  const nomeU = (e) => { if (App.perfil && e === App.perfil.email) return App.perfil.nome; const c = (App.carteiras || []).find((x) => x.email === e); return c ? c.nome : String(e || '').split('@')[0]; };
  const situacao = (n) => `<span class="sit" style="--c:${COR[n.status] || '#555'}">${U.esc(n.status)}</span>${atrasada(n) ? ' <span class="sit" style="--c:#c62828">Atrasada</span>' : ''}`;

  async function carregar() { dados = await DB.medidas(); for (const n of dados.n) { n.competencia = String(n.competencia).slice(0, 10); n.datas = (n.datas || []).map((d) => String(d).slice(0, 10)); } return dados; }

  async function atualizarBadge() {
    const b = $('badgeMedidas'); if (!b) return;
    try {
      const d = await DB.medidas();
      const abertas = d.n.filter((n) => ABERTOS.includes(n.status));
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
        (est.sit === 'abertas' && ABERTOS.includes(n.status)) || (est.sit === 'atrasadas' && atrasada(n)) || n.status === est.sit));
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
    if (App.ehAdmin()) {
      $('acoes').innerHTML = `<button class="btn btn-linha btn-peq" style="color:#fff;border-color:#555;background:transparent" id="btnAvisar" type="button">Enviar avisos por e-mail</button>
        <button class="btn btn-primario btn-peq" id="btnGerar" type="button">Gerar notificações</button>`;
      $('btnGerar').onclick = async (e) => {
        e.target.disabled = true;
        try { const r = await DB.gerarMedidas(null); U.toast(`${r.novas} notificação(ões) nova(s), ${r.atualizadas} atualizada(s).`); await desenhar(true); atualizarBadge(); }
        catch (err) { U.toast(err.message, true); } finally { e.target.disabled = false; }
      };
      $('btnAvisar').onclick = async (e) => {
        e.target.disabled = true;
        try { const r = await DB.avisarMedidas(); U.toast(`E-mails enviados: ${r && r.enviados != null ? r.enviados : 0}.`); }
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
    const abertas = todasN.filter((n) => ABERTOS.includes(n.status));
    const atr = abertas.filter(atrasada);
    const bibF = dados.b.filter((b) => (!escopo || escopo.has(Number(b.id_folha))));
    const kpi = (v, rot, d, cls = '') => `<div class="kpi ${cls}"><div class="v">${v}</div><div class="r">${rot}</div><div class="d">${d || ''}</div></div>`;
    const papel = App.ehAdmin() ? 'Administração: vê e trata todas as notificações, gera notificações e confere documentos.'
      : App.ehGeop() ? 'GEOP: acompanha as notificações da sua carteira. O tratamento é feito pelos coordenadores.'
        : 'Coordenador: registre se a medida foi aplicada, a data e anexe o documento assinado. O sistema lê o documento e conclui a notificação.';

    $('conteudo').innerHTML = `
      ${podeTratar() && !App.ehAdmin() && abertas.length ? `<div class="alerta-base alerta-forte" role="alert"><b>Você tem ${abertas.length} notificação(ões) de medida disciplinar para tratar${atr.length ? `, ${atr.length} com prazo vencido` : ''}.</b> Você recebe um lembrete diário por e-mail até concluir.</div>` : ''}
      <section class="filtros-planos card filtros-atest">
        ${App.podeCarteira() && !App.ehGeop() && App.listaGeops().length ? `<label>GEOP<select id="mGeop"><option value="">Todos</option>${App.listaGeops().map((g) => `<option value="${U.esc(g.email)}">${U.esc(g.nome)}</option>`).join('')}</select></label>` : ''}
        ${App.podeCarteira() && App.listaCarteiras().length ? `<label>Carteira<select id="mCart"><option value="">Todas</option>${coords.map((c) => `<option value="${U.esc(c.email)}">${U.esc(c.nome)}</option>`).join('')}</select></label>` : ''}
        <div class="ms-rotulo"><span>UTs</span><div id="mUT" class="claro"></div></div>
        <label>Competência<select id="mComp"><option value="">Todas</option>${comps.map((c) => `<option value="${c}">${U.rotuloCompLongo(c)}</option>`).join('')}</select></label>
        ${est.aba === 'notificacoes' ? `<label>Situação<select id="mSit"><option value="abertas">Em aberto</option><option value="atrasadas">Atrasadas</option><option value="Aberta">Aguardando o coordenador</option><option value="Aguardando documento">Aguardando documento</option><option value="Documento divergente">Documento divergente</option><option value="Concluída">Concluídas</option><option value="Não aplicada">Não aplicadas</option><option value="todas">Todas</option></select></label>` : ''}
        <label class="cresce">Buscar colaborador<input id="mBusca" placeholder="Nome ou RE" value="${U.esc(est.busca)}"></label>
      </section>
      <section class="kpis kpis-5">
        ${kpi(U.n0(todasN.length), 'Notificações geradas')}
        ${kpi(U.n0(abertas.length), 'Em aberto', '', abertas.length ? 'kpi-alerta' : '')}
        ${kpi(U.n0(atr.length), 'Com prazo vencido', 'prazo de 7 dias', atr.length ? 'kpi-alerta' : '')}
        ${kpi(U.n0(todasN.filter((n) => n.status === 'Concluída').length), 'Concluídas', 'documento confirmado')}
        ${kpi(U.n0(todasN.filter((n) => n.status === 'Não aplicada').length), 'Não aplicadas', 'com justificativa')}
        ${kpi(U.n0(new Set(bibF.map((b) => b.id_contratado)).size), 'Colaboradores na biblioteca', U.n0(bibF.length) + ' registro(s)')}
      </section>
      <p class="aviso-papel">${U.esc(papel)}</p>
      <div class="abas" role="tablist">
        <button type="button" role="tab" data-aba="notificacoes" class="${est.aba === 'notificacoes' ? 'on' : ''}">Notificações ${abertas.length ? `<b class="pilula">${abertas.length}</b>` : ''}</button>
        <button type="button" role="tab" data-aba="biblioteca" class="${est.aba === 'biblioteca' ? 'on' : ''}">Biblioteca por colaborador</button>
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
    ({ notificacoes: () => abaNotificacoes(lista), biblioteca: () => abaBiblioteca(bibF), painel: () => abaPainel(todasN) })[est.aba]();
  }

  // ------------------------------------------------------------ notificações
  function abaNotificacoes(lista) {
    const docsDe = (id) => dados.d.filter((d) => d.notificacao_id === id).sort((a, b) => String(b.enviado_em).localeCompare(String(a.enviado_em)));
    const regsDe = (id) => dados.r.filter((r) => r.notificacao_id === id).sort((a, b) => String(b.criado_em).localeCompare(String(a.criado_em)));
    const acoes = (n) => {
      const b = [];
      if (podeTratar() && n.status === 'Aberta') b.push(`<button class="btn btn-primario btn-mini" type="button" data-registrar="${n.id}">Registrar medida</button>`);
      if (podeTratar() && ['Aguardando documento', 'Documento divergente'].includes(n.status)) b.push(`<button class="btn btn-primario btn-mini" type="button" data-anexar="${n.id}">Anexar documento</button>`);
      if (App.ehAdmin() && n.status === 'Documento divergente') b.push(`<button class="btn btn-linha btn-mini" type="button" data-conferir="${n.id}">Conferir e confirmar</button>`);
      b.push(`<button class="btn btn-linha btn-mini" type="button" data-det="${n.id}">${est.abertos.has(n.id) ? 'Fechar' : 'Detalhes'}</button>`);
      return b.join(' ');
    };
    const detalhe = (n) => `<tr class="det"><td colspan="8"><div class="med-det">
      <div><h4>Por que esta medida</h4><p>${U.esc(n.fundamento || '')}</p>
        <p><b>Faltas injustificadas:</b> ${n.datas.map((d) => `<span class="tag">${U.dataBR(d)} · ${['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb'][U.diaSemana(d)]}</span>`).join('')} <span class="dica">(${U.n1(n.horas)} h)</span></p>
        <p><b>Coordenador(es) notificado(s):</b> ${n.responsaveis && n.responsaveis.length ? n.responsaveis.map((e) => U.esc(nomeU(e))).join(', ') : '<span style="color:#c62828">nenhum coordenador vinculado a esta UT. Vincule em Usuários e UTs.</span>'}</p>
        ${n.aplicada === true ? `<p><b>Medida aplicada:</b> ${U.esc(medidaTxt(n.medida_aplicada, n.dias_suspensao))} em ${U.dataBR(n.data_aplicacao)}</p>` : ''}
        ${n.observacao ? `<p><b>Observação:</b> ${U.esc(n.observacao)}</p>` : ''}
        ${docsDe(n.id).length ? `<h4>Documentos</h4>${docsDe(n.id).map((d) => `<div class="doc ${d.confirmado ? 'ok' : 'nok'}"><span>${d.confirmado ? '✓' : '✗'}</span><div><a href="#" data-doc="${U.esc(d.caminho)}">${U.esc(d.nome_arquivo || 'documento')}</a>
          <small>${U.dataBR(String(d.enviado_em).slice(0, 10))} · ${U.esc(nomeU(d.enviado_por))} · ${U.esc((d.leitura && d.leitura.metodo) || '')}</small>
          <small>${U.esc((d.leitura && d.leitura.resumo) || (d.confirmado ? 'Confirmado' : ''))}</small></div></div>`).join('')}` : ''}
      </div>
      <div><h4>Histórico</h4><ul class="linha-tempo">${regsDe(n.id).map((r) => `<li><b>${U.esc(r.autor_nome || 'Sistema')}</b> · ${U.dataBR(String(r.criado_em).slice(0, 10))} ${String(r.criado_em).slice(11, 16)}<br>${U.esc(r.texto || '')}</li>`).join('')}</ul>
        <div class="comentar"><input data-com="${n.id}" placeholder="Escrever um comentário"><button class="btn btn-linha btn-mini" type="button" data-comentar="${n.id}">Comentar</button></div></div>
    </div></td></tr>`;

    $('painelMed').innerHTML = `<section class="card">
      <div class="card-topo"><div><h3>Notificações de medida disciplinar</h3><div class="ajuda">${lista.length} notificação(ões) · uma por colaborador e competência · prazo de 7 dias para aplicar a medida (imediatidade)</div></div>
        <div class="ferr"><button type="button" id="mCsv">Exportar CSV</button></div></div>
      ${lista.length ? `<div class="tabela-wrap" style="max-height:none"><table class="t t-med"><thead><tr><th>Colaborador</th><th>UT</th><th>Comp.</th><th class="num">Faltas</th><th>Medida sugerida</th><th>Prazo</th><th>Situação</th><th></th></tr></thead><tbody>
        ${lista.map((n) => `<tr class="${atrasada(n) ? 'linha-alerta' : ''}"><td><b>${U.esc(n.nome || '-')}</b><br><small>RE ${n.id_contratado}${n.lote > 1 ? ` · ${n.lote}ª notificação na competência` : ''}</small></td>
          <td><small>${U.esc(n.folha || App.nomeUT(n.id_folha))}</small></td><td>${U.rotuloComp(n.competencia)}</td><td class="num"><b>${n.qtd_faltas}</b></td>
          <td>${U.esc(n.medida_sugerida)}${n.anteriores ? `<br><small>${n.anteriores} medida(s) nos últimos 12 meses</small>` : ''}</td>
          <td style="${atrasada(n) ? 'color:#c62828;font-weight:600' : ''}">${ABERTOS.includes(n.status) ? U.dataBR(n.prazo) : '-'}</td>
          <td>${situacao(n)}</td><td style="text-align:right;white-space:nowrap">${acoes(n)}</td></tr>${est.abertos.has(n.id) ? detalhe(n) : ''}`).join('')}
      </tbody></table></div>` : `<div class="vazio">${dados.n.length ? 'Nenhuma notificação para os filtros selecionados.' : 'Nenhuma notificação ainda. Elas são geradas automaticamente quando a administração importa relatórios de ponto com faltas injustificadas.'}</div>`}
    </section>`;

    const p = $('painelMed');
    const achar = (id) => dados.n.find((x) => x.id === Number(id));
    p.querySelectorAll('[data-det]').forEach((b) => b.onclick = () => { const id = +b.dataset.det; est.abertos.has(id) ? est.abertos.delete(id) : est.abertos.add(id); abaNotificacoes(lista); });
    p.querySelectorAll('[data-registrar]').forEach((b) => b.onclick = () => formRegistrar(achar(b.dataset.registrar)));
    p.querySelectorAll('[data-anexar]').forEach((b) => b.onclick = () => formAnexar(achar(b.dataset.anexar)));
    p.querySelectorAll('[data-conferir]').forEach((b) => b.onclick = () => formConferir(achar(b.dataset.conferir)));
    p.querySelectorAll('[data-doc]').forEach((a) => a.onclick = (e) => { e.preventDefault(); abrirDoc(a.dataset.doc); });
    p.querySelectorAll('[data-comentar]').forEach((b) => b.onclick = async () => {
      const t = p.querySelector(`[data-com="${b.dataset.comentar}"]`).value;
      try { await DB.comentarMedida(+b.dataset.comentar, t); U.toast('Comentário registrado.'); await desenhar(true); } catch (e) { U.toast(e.message, true); }
    });
    const csv = $('mCsv'); if (csv) csv.onclick = () => U.baixarCSV('medidas-disciplinares.csv', [['Colaborador', 'RE', 'UT', 'Competência', 'Faltas', 'Datas', 'Medida sugerida', 'Prazo', 'Situação', 'Medida aplicada', 'Data de aplicação', 'Coordenadores'],
      ...lista.map((n) => [n.nome, n.id_contratado, n.folha, U.rotuloComp(n.competencia), n.qtd_faltas, n.datas.map(U.dataBR).join(' '), n.medida_sugerida, U.dataBR(n.prazo), n.status + (atrasada(n) ? ' (atrasada)' : ''), medidaTxt(n.medida_aplicada, n.dias_suspensao), n.data_aplicacao ? U.dataBR(n.data_aplicacao) : '', (n.responsaveis || []).map(nomeU).join('; ')])]);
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
    <div style="margin-top:6px">${n.datas.map((d) => `<span class="tag">${U.dataBR(d)}</span>`).join('')}</div>
    <div class="sugerida"><span>Medida sugerida</span><b>${U.esc(n.medida_sugerida)}</b><small>${U.esc(n.fundamento || '')}</small></div></div>`;

  const campoArquivo = `<div class="campo"><label>Documento da medida, assinado pelo colaborador</label>
    <input type="file" id="gArq" accept=".pdf,.jpg,.jpeg,.png,.webp,.docx,application/pdf,image/*">
    <span class="dica">PDF, Word ou foto (até 10 MB). O sistema lê o documento e confere o <b>nome do colaborador</b>, o <b>tipo de medida</b> e a <b>data de aplicação</b>. Prefira o PDF gerado no computador.</span></div>`;

  function sugestaoForm(n) {
    const s = n.medida_sugerida || '';
    if (/^Suspens/i.test(s)) return { medida: 'Suspensão', dias: +(s.match(/(\d+)/) || [0, 1])[1] };
    if (/^Convoca/i.test(s)) return { medida: 'Convocação formal de retorno', dias: '' };
    return { medida: 'Advertência escrita', dias: '' };
  }

  function formRegistrar(n) {
    const sg = sugestaoForm(n);
    const g = gaveta('Registrar medida disciplinar', `${cabecalho(n)}
      <div class="campo"><label>A medida foi aplicada?</label>
        <div class="radios" role="radiogroup"><label><input type="radio" name="gAp" value="sim" checked> Sim, foi aplicada</label><label><input type="radio" name="gAp" value="nao"> Não foi aplicada</label></div></div>
      <div id="gSim">
        <div class="grade-form">
          <div class="campo"><label for="gData">Data em que foi aplicada *</label><input type="date" id="gData" max="${hoje()}" value="${hoje()}"></div>
          <div class="campo"><label for="gMed">Medida aplicada *</label><select id="gMed">${MEDIDAS.map((m) => `<option ${m === sg.medida ? 'selected' : ''}>${m}</option>`).join('')}</select></div>
          <div class="campo" id="gDiasC"><label for="gDias">Dias de suspensão *</label><input type="number" id="gDias" min="1" max="30" value="${sg.dias || 1}"><span class="dica">Máximo de 30 dias (CLT, art. 474).</span></div>
        </div>
        <div class="campo"><label for="gObs">Observação (opcional)</label><textarea id="gObs" rows="2"></textarea></div>
        ${campoArquivo}
        <p class="dica">Sem o documento, a notificação fica como <b>“Aguardando documento”</b> e os lembretes diários continuam. Você pode anexar depois.</p>
      </div>
      <div id="gNao" class="hidden"><div class="campo"><label for="gJust">Por que a medida não foi aplicada? *</label><textarea id="gJust" rows="3" placeholder="Ex.: a falta foi abonada depois (atestado entregue), colaborador desligado, erro no ponto"></textarea></div></div>
      <div id="gRes"></div>`, 'Salvar');
    const { q } = g;
    const alt = () => { const sim = q('input[name=gAp]:checked').value === 'sim'; q('#gSim').classList.toggle('hidden', !sim); q('#gNao').classList.toggle('hidden', sim); q('#gDiasC').style.display = q('#gMed').value === 'Suspensão' ? '' : 'none'; };
    g.raiz.querySelectorAll('input[name=gAp]').forEach((r) => r.onchange = alt); q('#gMed').onchange = alt; alt();
    q('[data-ok]').onclick = async (e) => {
      const btn = e.target; btn.disabled = true;
      const sim = q('input[name=gAp]:checked').value === 'sim';
      try {
        if (sim) {
          const med = q('#gMed').value, dias = med === 'Suspensão' ? +q('#gDias').value : null, data = q('#gData').value;
          const arq = q('#gArq').files[0];
          if (arq) validarArquivo(arq);
          await DB.registrarMedida(n.id, true, data, med, dias, q('#gObs').value);
          Object.assign(n, { aplicada: true, medida_aplicada: med, dias_suspensao: dias, data_aplicacao: data, status: 'Aguardando documento' });
          if (arq) { await processar(n, arq, g); return; }
          U.toast('Medida registrada. Anexe o documento assinado para concluir.');
        } else {
          await DB.registrarMedida(n.id, false, null, null, null, q('#gJust').value);
          U.toast('Registrado: medida não aplicada.');
        }
        g.fechar(); await desenhar(true); atualizarBadge();
      } catch (err) { U.msg(q('#gMsg'), 'erro', err.message); btn.disabled = false; }
    };
  }

  function formAnexar(n) {
    const g = gaveta('Anexar documento da medida', `${cabecalho(n)}
      <div class="med-inf">Medida informada: <b>${U.esc(medidaTxt(n.medida_aplicada, n.dias_suspensao))}</b> aplicada em <b>${U.dataBR(n.data_aplicacao)}</b>${n.status === 'Documento divergente' ? '<br><span style="color:#9c3022">O documento anterior não confirmou a medida. Veja o motivo em “Detalhes” e envie o documento correto.</span>' : ''}</div>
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
      <div class="med-inf">Medida informada: <b>${U.esc(medidaTxt(n.medida_aplicada, n.dias_suspensao))}</b> em <b>${U.dataBR(n.data_aplicacao)}</b></div>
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
        <ol>${g.map((b) => `<li><span class="quando">${U.dataBR(String(b.data_aplicacao).slice(0, 10))}</span><span class="o-que"><b>${U.esc(medidaTxt(b.medida, b.dias_suspensao))}</b><small>Competência ${U.rotuloComp(String(b.competencia).slice(0, 10))} · ${b.qtd_faltas || '-'} falta(s) · ${U.esc(b.origem)}</small></span>
          ${b.caminho ? `<a href="#" data-doc="${U.esc(b.caminho)}" class="btn btn-linha btn-mini">Documento</a>` : ''}</li>`).join('')}</ol></article>`).join('')}</div>`
        : '<div class="vazio">Nenhum registro na biblioteca ainda. Os registros entram aqui quando o documento da medida é lido e confirmado.</div>'}
    </section>`;
    $('painelMed').querySelectorAll('[data-doc]').forEach((a) => a.onclick = (e) => { e.preventDefault(); abrirDoc(a.dataset.doc); });
    $('bCsv').onclick = () => U.baixarCSV('biblioteca-medidas.csv', [['Colaborador', 'RE', 'UT', 'Data de aplicação', 'Medida', 'Dias', 'Competência', 'Faltas', 'Origem'],
      ...lista.map((b) => [b.nome, b.id_contratado, b.folha, U.dataBR(String(b.data_aplicacao).slice(0, 10)), b.medida, b.dias_suspensao || '', U.rotuloComp(String(b.competencia).slice(0, 10)), b.qtd_faltas, b.origem])]);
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
