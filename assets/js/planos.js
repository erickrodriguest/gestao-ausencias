// =====================================================================
// Plano de Ação
//  • Gestores (administradores e GEOPs Célio e Tarso): criam planos, definem urgência e prazo,
//    acompanham, validam e enviam lembretes. Recebem "casos sugeridos"
//    calculados a partir dos dados de cada carteira.
//  • Responsáveis (coordenadores): acompanham e atualizam as atividades.
//  • Administradores: também criam e gerenciam planos (atualização 5).
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const URG = ['Crítica', 'Alta', 'Média', 'Baixa'];
  const PESO_URG = { 'Crítica': 0, 'Alta': 1, 'Média': 2, 'Baixa': 3 };
  const ATIVOS = ['Aberto', 'Em andamento', 'Aguardando validação'];
  const ABERTAS = ['Pendente', 'Em andamento'];
  let planos = [];
  let estado = { aba: 'planos', resp: '', sit: 'ativos', urg: '', busca: '', abertos: new Set(), compCasos: null };

  const hoje = () => { const d = new Date(); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
  const maisDias = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${U.pad(d.getMonth() + 1)}-${U.pad(d.getDate())}`; };
  const atrasada = (a, p) => ABERTAS.includes(a.status) && ATIVOS.includes(p.status) && a.prazo < hoje();
  const diasPara = (iso) => Math.round((Date.parse(iso) - Date.parse(hoje())) / 86400000);
  const chipUrg = (u) => `<span class="chip u-${U.norm(u)}">${U.esc(u)}</span>`;
  const chipSit = (s) => `<span class="chip s-${U.norm(s).replace(/\s+/g, '-')}">${U.esc(s)}</span>`;
  const souResp = (p) => App.perfil && p.responsavel_email === App.perfil.email;

  // ------------------------------------------------------------ casos de apoio (modelos)
  // Atividades sugeridas para cada tipo de caso: [descrição, urgência, prazo em dias]
  const MODELOS = {
    meta: { nome: 'Absenteísmo da UT acima da meta', ativs: [
      ['Reunir coordenação e supervisão da UT para levantar as causas das ausências (escala, transporte, liderança, clima)', 'Alta', 7],
      ['Apresentar diagnóstico com as principais causas e os colaboradores mais envolvidos', 'Alta', 10],
      ['Definir e comunicar à equipe a meta mensal de absenteísmo da UT', 'Média', 15],
      ['Reforçar com a equipe as regras de ponto, de apresentação de atestados e de compensação por banco de horas', 'Média', 15],
      ['Acompanhar o índice no painel e reportar a evolução na próxima competência', 'Baixa', 30]] },
    reincidencia: { nome: 'Reincidência de faltas injustificadas', ativs: [
      ['Realizar conversa individual, registrada e assinada, com cada colaborador reincidente', 'Alta', 5],
      ['Aplicar medida disciplinar proporcional (advertência escrita → suspensão), com apoio do RH', 'Alta', 10],
      ['Identificar causas recorrentes (transporte, saúde, família) e propor ajuste de escala ou banco de horas', 'Média', 15],
      ['Conferir com a folha o desconto dos dias e do DSR', 'Média', 10],
      ['Acompanhar a frequência desses colaboradores nos próximos 60 dias', 'Baixa', 60]] },
    abandono: { nome: 'Indício de abandono de emprego', ativs: [
      ['Confirmar com o RH que não há atestado, afastamento pelo INSS ou outra justificativa pendente', 'Crítica', 2],
      ['Enviar convocação formal de retorno (telegrama ou carta com AR) e arquivar o comprovante', 'Crítica', 3],
      ['Reenviar a convocação caso não haja resposta', 'Alta', 10],
      ['Encaminhar ao Jurídico/RH a avaliação de rescisão por justa causa (art. 482, "i", CLT) após cerca de 30 dias de ausência', 'Alta', 30]] },
    inss: { nome: 'Atestados acima de 15 dias (INSS)', ativs: [
      ['Validar com a medicina do trabalho se os atestados se referem à mesma doença', 'Crítica', 3],
      ['Encaminhar o colaborador ao INSS a partir do 16º dia de afastamento', 'Crítica', 5],
      ['Registrar o afastamento no eSocial (evento S-2230) junto ao DP', 'Alta', 5]] },
    atestados: { nome: 'Atestados frequentes', ativs: [
      ['Encaminhar os colaboradores ao médico do trabalho (PCMSO, NR-7)', 'Alta', 10],
      ['Avaliar condições de trabalho e ergonomia da função', 'Média', 20],
      ['Controlar a soma de atestados da mesma doença em 60 dias', 'Média', 30]] },
    cid: { nome: 'Atestados recusados por CID', ativs: [
      ['Revisar as faltas registradas com atestado recusado por CID', 'Alta', 5],
      ['Verificar a regra da Convenção Coletiva da categoria sobre atestados', 'Média', 7],
      ['Abonar as faltas com atestado válido e corrigir o ponto', 'Alta', 10],
      ['Orientar a liderança: em caso de dúvida, validar com o emissor ou o médico do trabalho, sem recusar automaticamente', 'Média', 15]] },
    atrasos: { nome: 'Atrasos e saídas antecipadas recorrentes', ativs: [
      ['Orientar os colaboradores sobre a tolerância de 5 minutos por marcação (máximo de 10 minutos por dia)', 'Média', 7],
      ['Aplicar medida disciplinar em caso de reincidência', 'Média', 15],
      ['Avaliar ajuste de escala ou horário quando houver causa estrutural (ex.: transporte)', 'Baixa', 30]] },
    falecimento: { nome: 'Faltas por falecimento sem abono', ativs: [
      ['Verificar o grau de parentesco e solicitar a certidão de óbito', 'Média', 5],
      ['Abonar a falta quando houver enquadramento no art. 473, I, da CLT ou na CCT, e corrigir o ponto', 'Média', 10]] },
    necessidade: { nome: 'Faltas por necessidade pessoal', ativs: [
      ['Divulgar o procedimento de solicitação prévia de folga ou compensação', 'Baixa', 15],
      ['Formalizar acordo de banco de horas quando aplicável', 'Baixa', 30]] },
    saude: { nome: 'Faltas por saúde sem atestado', ativs: [
      ['Orientar sobre a apresentação de atestado e a ordem de validade dos atestados', 'Baixa', 10],
      ['Encaminhar ao médico do trabalho em caso de repetição', 'Média', 15]] },
    segsex: { nome: 'Faltas concentradas às segundas e sextas', ativs: [
      ['Acompanhar individualmente os colaboradores com faltas às segundas e sextas', 'Média', 15],
      ['Comunicar à equipe o impacto da falta injustificada no DSR', 'Baixa', 15]] },
    branco: { nome: 'Plano em branco', ativs: [['', 'Média', 15]] }
  };

  // ------------------------------------------------------------ dados
  async function carregar() { planos = await DB.planos(); return planos; }

  function resumo(lista) {
    const ativos = lista.filter((p) => ATIVOS.includes(p.status));
    const todasAtiv = ativos.flatMap((p) => p.atividades.map((a) => ({ a, p })));
    const abertas = todasAtiv.filter(({ a }) => ABERTAS.includes(a.status));
    const concl = lista.flatMap((p) => p.atividades).filter((a) => a.status === 'Concluída');
    const noPrazo = concl.filter((a) => a.concluida_em && String(a.concluida_em).slice(0, 10) <= a.prazo).length;
    return {
      ativos: ativos.length, abertas: abertas.length,
      atrasadas: abertas.filter(({ a, p }) => atrasada(a, p)).length,
      urgentes: abertas.filter(({ a }) => ['Crítica', 'Alta'].includes(a.urgencia)).length,
      validar: lista.filter((p) => p.status === 'Aguardando validação').length,
      noPrazo: concl.length ? noPrazo / concl.length * 100 : null
    };
  }

  async function atualizarBadge() {
    const b = $('badgePlanos'); if (!b) return;
    try {
      const lista = await DB.planos();
      let n = 0, t = '';
      if (App.ehGestor()) { const r = resumo(lista); n = r.atrasadas + r.validar; t = `${r.atrasadas} atividade(s) atrasada(s) · ${r.validar} plano(s) aguardando validação`; }
      else if (!App.ehAdmin()) { n = lista.filter((p) => souResp(p) && ATIVOS.includes(p.status)).flatMap((p) => p.atividades).filter((a) => ABERTAS.includes(a.status)).length; t = `${n} atividade(s) pendente(s)`; }
      b.textContent = n; b.title = t; b.classList.toggle('hidden', !n);
    } catch (e) { b.classList.add('hidden'); }
  }

  // ------------------------------------------------------------ render
  async function render() {
    const cont = $('conteudo');
    cont.innerHTML = '<div class="carregando"><div class="giro"></div>Carregando planos…</div>';
    try { await carregar(); }
    catch (e) {
      console.error(e);
      cont.innerHTML = `<div class="card"><div class="vazio" style="min-height:220px"><b style="font-weight:600;color:#232323">O Plano de Ação ainda não está ativo no banco de dados.</b>
        ${App.ehAdmin() ? 'Execute o arquivo <code>supabase/03_plano_acao.sql</code> no SQL Editor do Supabase (veja o guia da atualização).' : 'Avise a administração para concluir a atualização do sistema.'}<br><small>${U.esc(e.message || '')}</small></div></div>`;
      return;
    }
    const G = App.ehGestor();
    if (G) {
      $('acoes').innerHTML = `<button class="btn btn-primario btn-peq" id="btnNovoPlano" type="button">+ Novo plano de ação</button>`;
      $('btnNovoPlano').onclick = () => formulario({});
    }
    const r = resumo(planos);
    const kpi = (v, rot, d, alerta) => `<div class="kpi"><div class="v" ${alerta ? 'style="color:#9c3022"' : ''}>${v}</div><div class="r">${rot}</div><div class="d">${d || ''}</div></div>`;
    const papel = G ? (App.ehAdmin() ? 'Como administrador, você vê todos os planos e também pode criar planos, definir urgências e prazos e validar a conclusão.' : 'Você pode criar planos, definir urgências e prazos e validar a conclusão.')
      : App.ehAdmin() ? 'Consulta de todos os planos (somente leitura).'
        : 'Planos designados a você. Atualize o andamento de cada atividade.';
    cont.innerHTML = `
      <section class="kpis kpis-5">
        ${kpi(r.ativos, 'Planos ativos')}
        ${kpi(r.abertas, 'Atividades em aberto')}
        ${kpi(r.atrasadas, 'Atividades atrasadas', '', r.atrasadas > 0)}
        ${kpi(r.urgentes, 'Urgência alta ou crítica', 'em aberto')}
        ${kpi(r.validar, 'Aguardando validação', G ? 'conclusões para validar' : '')}
        ${kpi(r.noPrazo === null ? '–' : U.n0(r.noPrazo) + '<small>%</small>', 'Concluídas no prazo')}
      </section>
      <p class="aviso-papel">${U.esc(papel)}</p>
      ${G ? `<div class="abas" role="tablist">
        <button type="button" data-aba="planos" class="${estado.aba === 'planos' ? 'on' : ''}">Planos de ação</button>
        <button type="button" data-aba="casos" class="${estado.aba === 'casos' ? 'on' : ''}">Casos sugeridos por carteira</button></div>` : ''}
      <div id="painelPlanos"></div>`;
    cont.querySelectorAll('[data-aba]').forEach((b) => b.onclick = () => { estado.aba = b.dataset.aba; render(); });
    if (G && estado.aba === 'casos') renderCasos(); else renderLista();
  }

  // ------------------------------------------------------------ lista de planos
  function renderLista() {
    const G = App.ehGestor(), A = App.ehAdmin();
    const resps = [...new Map(planos.map((p) => [p.responsavel_email, p.responsavel_nome])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
    const filtrados = planos.filter((p) =>
      (!estado.resp || p.responsavel_email === estado.resp) &&
      (estado.sit === 'todos' || (estado.sit === 'ativos' ? ATIVOS.includes(p.status) : p.status === estado.sit)) &&
      (!estado.urg || p.atividades.some((a) => a.urgencia === estado.urg && ABERTAS.includes(a.status))) &&
      (!estado.busca || U.norm(p.titulo + ' ' + p.responsavel_nome + ' ' + (p.diagnostico || '')).includes(U.norm(estado.busca))))
      .sort((a, b) => ordemPlano(a) - ordemPlano(b));
    $('painelPlanos').innerHTML = `
      <section class="card">
        <div class="filtros-planos">
          ${(G || A) ? `<label>Responsável<select id="pfResp"><option value="">Todos</option>${resps.map(([e, n]) => `<option value="${U.esc(e)}">${U.esc(n)}</option>`).join('')}</select></label>` : ''}
          <label>Situação<select id="pfSit">
            <option value="ativos">Ativos</option><option value="Aguardando validação">Aguardando validação</option><option value="Concluído">Concluídos</option><option value="Cancelado">Cancelados</option><option value="todos">Todos</option></select></label>
          <label>Urgência em aberto<select id="pfUrg"><option value="">Todas</option>${URG.map((u) => `<option>${u}</option>`).join('')}</select></label>
          <label class="cresce">Buscar<input id="pfBusca" placeholder="Título, responsável ou diagnóstico" value="${U.esc(estado.busca)}"></label>
        </div>
        <div class="lista-planos">${filtrados.length ? filtrados.map(cartaoPlano).join('') : `<div class="vazio">${planos.length ? 'Nenhum plano para os filtros selecionados.' : G ? 'Nenhum plano criado ainda. Use “+ Novo plano de ação” ou a aba “Casos sugeridos por carteira”.' : 'Nenhum plano de ação designado a você.'}</div>`}</div>
      </section>`;
    const pr = $('pfResp'); if (pr) { pr.value = estado.resp; pr.onchange = () => { estado.resp = pr.value; renderLista(); }; }
    $('pfSit').value = estado.sit; $('pfSit').onchange = (e) => { estado.sit = e.target.value; renderLista(); };
    $('pfUrg').value = estado.urg; $('pfUrg').onchange = (e) => { estado.urg = e.target.value; renderLista(); };
    $('pfBusca').oninput = (e) => { estado.busca = e.target.value; clearTimeout(renderLista._t); renderLista._t = setTimeout(() => { renderLista(); const b = $('pfBusca'); b.focus(); b.setSelectionRange(b.value.length, b.value.length); }, 350); };
    ligarCartoes();
  }

  function ordemPlano(p) {
    const ab = p.atividades.filter((a) => ABERTAS.includes(a.status));
    const atr = ab.some((a) => atrasada(a, p)) ? 0 : 1;
    const urg = ab.length ? Math.min(...ab.map((a) => PESO_URG[a.urgencia])) : 9;
    const st = { 'Aguardando validação': 0, 'Em andamento': 1, 'Aberto': 1, 'Concluído': 5, 'Cancelado': 6 }[p.status];
    return st * 1000 + atr * 100 + urg * 10;
  }

  function cartaoPlano(p) {
    const G = App.ehGestor(), R = souResp(p), ativo = ATIVOS.includes(p.status);
    const total = p.atividades.filter((a) => a.status !== 'Cancelada').length;
    const feitas = p.atividades.filter((a) => a.status === 'Concluída').length;
    const ab = p.atividades.filter((a) => ABERTAS.includes(a.status));
    const maxUrg = ab.length ? ab.map((a) => a.urgencia).sort((a, b) => PESO_URG[a] - PESO_URG[b])[0] : null;
    const prox = ab.map((a) => a.prazo).sort()[0];
    const nAtr = ab.filter((a) => atrasada(a, p)).length;
    const aberto = estado.abertos.has(p.id);
    const opcoesStatus = (a) => ['Pendente', 'Em andamento', 'Concluída'].concat(G ? ['Cancelada'] : []).map((s) => `<option ${s === a.status ? 'selected' : ''}>${s}</option>`).join('');
    const podeAtualizar = ativo && (R || G);
    return `<article class="plano ${aberto ? 'aberto' : ''} ${nAtr ? 'tem-atraso' : ''}" data-plano="${p.id}">
      <header class="plano-cab" data-toggle="${p.id}" tabindex="0" role="button" aria-expanded="${aberto}">
        <div class="plano-tit">
          <div class="linha1"><b>#${p.id} · ${U.esc(p.titulo)}</b></div>
          <div class="linha2">Responsável: <b>${U.esc(p.responsavel_nome)}</b> · criado por ${U.esc(p.criado_por_nome)} em ${U.dataBR(String(p.criado_em).slice(0, 10))}
            ${p.id_folhas && p.id_folhas.length ? ' · ' + p.id_folhas.length + ' UT(s)' : ''}</div>
        </div>
        <div class="plano-meta">
          ${chipSit(p.status)} ${maxUrg ? chipUrg(maxUrg) : ''}
          ${nAtr ? `<span class="chip s-atrasada">${nAtr} atrasada${nAtr > 1 ? 's' : ''}</span>` : ''}
          <div class="prog" title="${feitas} de ${total} atividades concluídas"><i style="width:${total ? feitas / total * 100 : 0}%"></i></div>
          <small>${feitas}/${total} concluídas${prox && ativo ? ` · próximo prazo ${U.dataBR(prox)}` : ''}</small>
        </div>
      </header>
      ${aberto ? `<div class="plano-corpo">
        ${p.diagnostico ? `<div class="diag"><b>Diagnóstico</b><p>${U.esc(p.diagnostico)}</p></div>` : ''}
        ${p.id_folhas && p.id_folhas.length ? `<div style="margin:4px 0 10px">${p.id_folhas.map((f) => `<span class="tag">${U.esc(App.nomeUT(Number(f)))}</span>`).join('')}</div>` : ''}
        <div class="tabela-wrap" style="max-height:none"><table class="t ativs"><thead><tr><th>#</th><th>Atividade</th><th>Urgência</th><th>Prazo</th><th>Situação</th>${podeAtualizar ? '<th>Atualizar</th>' : ''}</tr></thead><tbody>
          ${p.atividades.map((a) => {
            const atr = atrasada(a, p), d = diasPara(a.prazo);
            return `<tr class="${a.status === 'Cancelada' ? 'cancelada' : ''}">
              <td>${a.ordem}</td>
              <td style="min-width:260px">${U.esc(a.descricao)}${a.concluida_em ? `<br><small style="color:#2e7d4f">Concluída em ${U.dataBR(String(a.concluida_em).slice(0, 10))}</small>` : ''}</td>
              <td>${chipUrg(a.urgencia)}</td>
              <td style="white-space:nowrap" class="${atr ? 'atrasada' : ''}">${U.dataBR(a.prazo)}${ABERTAS.includes(a.status) && ativo ? `<br><small>${atr ? `atrasada há ${-d} dia(s)` : d === 0 ? 'vence hoje' : `faltam ${d} dia(s)`}</small>` : ''}</td>
              <td>${chipSit(a.status)}</td>
              ${podeAtualizar ? `<td style="white-space:nowrap">${a.status !== 'Cancelada' ? `<select data-st="${a.id}" aria-label="Nova situação">${opcoesStatus(a)}</select>
                <button class="btn btn-escuro btn-mini" data-salvar="${a.id}" type="button">Salvar</button>` : ''}
                ${G ? `<button class="btn btn-linha btn-mini" data-editar="${a.id}" type="button" title="Alterar urgência, prazo ou descrição">Editar</button>` : ''}</td>` : ''}
            </tr>`; }).join('')}
        </tbody></table></div>
        ${G && ativo ? `<details class="nova-ativ"><summary>+ Adicionar atividade</summary>
          <div class="linha-ativ"><input data-nd="${p.id}" placeholder="Descrição da atividade"><select data-nu="${p.id}">${URG.map((u) => `<option ${u === 'Média' ? 'selected' : ''}>${u}</option>`).join('')}</select>
          <input type="date" data-np="${p.id}" value="${maisDias(15)}" min="${hoje()}"><button class="btn btn-primario btn-mini" data-add="${p.id}" type="button">Incluir</button></div></details>` : ''}
        <div class="plano-acoes">
          ${G && p.status === 'Aguardando validação' ? `<button class="btn btn-primario btn-peq" data-pst="${p.id}" data-v="Concluído" type="button">✓ Validar e concluir</button><button class="btn btn-linha btn-peq" data-pst="${p.id}" data-v="Em andamento" type="button">Devolver ao responsável</button>` : ''}
          ${G && ['Aberto', 'Em andamento'].includes(p.status) ? `<button class="btn btn-linha btn-peq" data-pst="${p.id}" data-v="Concluído" type="button">Concluir plano</button>` : ''}
          ${G && ativo ? `<button class="btn btn-linha btn-peq" data-pst="${p.id}" data-v="Cancelado" type="button">Cancelar plano</button><button class="btn btn-linha btn-peq" data-notif="${p.id}" data-tipo="lembrete" type="button">✉ Enviar lembrete</button>` : ''}
          ${G && !ativo ? `<button class="btn btn-linha btn-peq" data-pst="${p.id}" data-v="Em andamento" type="button">Reabrir plano</button>` : ''}
          ${R && !G ? `<button class="btn btn-linha btn-peq" data-notif="${p.id}" data-tipo="atualizacao" type="button">✉ Avisar ${U.esc(String(p.criado_por_nome || 'gestor').split(' ')[0])} por e-mail</button>` : ''}
        </div>
        <div class="timeline"><b>Histórico</b>
          ${[...p.registros].reverse().map((g) => `<div class="ev ev-${g.tipo}"><span class="quando">${U.dataHoraBR(g.criado_em)}</span><span class="quem">${U.esc(g.autor_nome || g.autor_email)}</span><span class="oque">${U.esc(g.texto)}</span></div>`).join('')}
        </div>
        ${(G || R) ? `<div class="comentar"><textarea data-com="${p.id}" rows="2" placeholder="Escreva um comentário ou atualização sobre o plano…"></textarea><button class="btn btn-escuro btn-peq" data-comentar="${p.id}" type="button">Comentar</button></div>` : ''}
      </div>` : ''}
    </article>`;
  }

  function ligarCartoes() {
    const raiz = $('painelPlanos');
    raiz.querySelectorAll('[data-toggle]').forEach((h) => {
      const alterna = () => { const id = Number(h.dataset.toggle); if (estado.abertos.has(id)) estado.abertos.delete(id); else estado.abertos.add(id); renderLista(); };
      h.onclick = alterna; h.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); alterna(); } };
    });
    raiz.querySelectorAll('[data-salvar]').forEach((b) => b.onclick = () => {
      const id = Number(b.dataset.salvar); const novo = raiz.querySelector(`[data-st="${id}"]`).value;
      const { p, a } = acharAtiv(id);
      if (novo === a.status) return U.toast('Escolha a nova situação antes de salvar.');
      const exige = novo === 'Concluída';
      dialogo({
        titulo: `Atividade: ${novo}`,
        corpo: `<p style="margin:0 0 8px">${U.esc(a.descricao)}</p><div class="campo"><label>${exige ? 'O que foi feito? (obrigatório)' : 'Comentário (opcional)'}</label><textarea id="dlgTxt" rows="4" placeholder="${exige ? 'Descreva a ação realizada, datas e resultados' : 'Ex.: reunião agendada para…'}"></textarea></div>
          ${souResp(p) && !App.ehGestor() ? `<label class="chk"><input type="checkbox" id="dlgAvisar" ${exige ? 'checked' : ''}> Avisar ${U.esc(String(p.criado_por_nome || 'o gestor').split(' ')[0])} por e-mail</label>` : ''}`,
        ok: 'Salvar',
        acao: async () => {
          const txt = $('dlgTxt').value.trim(); const avisar = $('dlgAvisar') && $('dlgAvisar').checked;
          if (exige && !txt) throw new Error('Descreva o que foi feito para concluir a atividade.');
          await DB.atualizarAtividade(id, novo, txt);
          U.toast('Atividade atualizada.');
          await recarregar();
          if (avisar) notificar(planos.find((x) => x.id === p.id), 'atualizacao');
        }
      });
    });
    raiz.querySelectorAll('[data-editar]').forEach((b) => b.onclick = () => {
      const { a } = acharAtiv(Number(b.dataset.editar));
      dialogo({
        titulo: 'Editar atividade',
        corpo: `<div class="campo"><label>Descrição</label><textarea id="dlgD" rows="3">${U.esc(a.descricao)}</textarea></div>
          <div style="display:flex;gap:10px"><div class="campo" style="flex:1"><label>Urgência</label><select id="dlgU">${URG.map((u) => `<option ${u === a.urgencia ? 'selected' : ''}>${u}</option>`).join('')}</select></div>
          <div class="campo" style="flex:1"><label>Prazo para solução</label><input type="date" id="dlgP" value="${a.prazo}"></div></div>
          <div class="campo"><label>Motivo da alteração (opcional)</label><input id="dlgM" placeholder="Ex.: caso agravado, novo prazo acordado"></div>`,
        ok: 'Salvar alterações',
        acao: async () => { await DB.editarAtividade(a.id, $('dlgD').value, $('dlgU').value, $('dlgP').value, $('dlgM').value); U.toast('Atividade alterada.'); await recarregar(); }
      });
    });
    raiz.querySelectorAll('[data-add]').forEach((b) => b.onclick = async () => {
      const id = Number(b.dataset.add);
      try {
        await DB.adicionarAtividade(id, raiz.querySelector(`[data-nd="${id}"]`).value, raiz.querySelector(`[data-nu="${id}"]`).value, raiz.querySelector(`[data-np="${id}"]`).value);
        U.toast('Atividade incluída.'); await recarregar();
      } catch (e) { U.toast(e.message, true); }
    });
    raiz.querySelectorAll('[data-pst]').forEach((b) => b.onclick = () => {
      const id = Number(b.dataset.pst), v = b.dataset.v;
      const rot = { 'Concluído': 'Concluir o plano', 'Cancelado': 'Cancelar o plano', 'Em andamento': 'Reabrir / devolver o plano' }[v];
      dialogo({
        titulo: rot, corpo: `<div class="campo"><label>Comentário ${v === 'Cancelado' ? '(informe o motivo)' : '(opcional)'}</label><textarea id="dlgTxt" rows="3"></textarea></div>`,
        ok: rot,
        acao: async () => {
          const t = $('dlgTxt').value.trim();
          if (v === 'Cancelado' && !t) throw new Error('Informe o motivo do cancelamento.');
          await DB.alterarStatusPlano(id, v, t); U.toast('Plano atualizado.'); await recarregar();
        }
      });
    });
    raiz.querySelectorAll('[data-comentar]').forEach((b) => b.onclick = async () => {
      const id = Number(b.dataset.comentar); const t = raiz.querySelector(`[data-com="${id}"]`).value;
      try { await DB.comentarPlano(id, t); U.toast('Comentário registrado.'); await recarregar(); } catch (e) { U.toast(e.message, true); }
    });
    raiz.querySelectorAll('[data-notif]').forEach((b) => b.onclick = () => {
      const p = planos.find((x) => x.id === Number(b.dataset.notif));
      notificar(p, b.dataset.tipo);
    });
  }

  function acharAtiv(id) { for (const p of planos) { const a = p.atividades.find((x) => x.id === id); if (a) return { p, a }; } throw new Error('Atividade não encontrada'); }
  async function recarregar() { const y = window.scrollY; await render(); window.scrollTo(0, y); atualizarBadge(); }

  // ------------------------------------------------------------ casos sugeridos por carteira
  function renderCasos() {
    const comps = [...new Set(App.oc.map((o) => o.competencia))].sort().reverse();
    if (estado.compCasos === null) estado.compCasos = comps[0] || '';
    const carts = App.coordsDoGeop(App.f.geop);
    const blocos = carts.map((c) => {
      const fs = new Set(c.folhas.map(Number));
      const oc = App.oc.filter((o) => fs.has(Number(o.id_folha)) && (!estado.compCasos || o.competencia === estado.compCasos));
      const hb = App.hb.filter((h) => fs.has(Number(h.id_folha)) && (!estado.compCasos || h.competencia === estado.compCasos));
      const A = Dashboard.agregar(oc, hb);
      const casos = Sugestoes.gerar(oc, hb, A).filter((s) => s.id !== 'descontos');
      const ativos = planos.filter((p) => p.responsavel_email === c.email && ATIVOS.includes(p.status));
      return { c, A, casos, ativos, peso: casos.filter((s) => s.prio === 'alta').length * 100 + casos.length * 10 + A.totalH / 1000 };
    }).sort((a, b) => b.peso - a.peso);
    $('painelPlanos').innerHTML = `
      <section class="card">
        <div class="card-topo"><div><h3>Casos sugeridos por carteira</h3><div class="ajuda">${App.geopSel() ? `Mostrando as carteiras do GEOP <b>${U.esc(App.geopSel().nome)}</b> (filtro do topo). ` : ''}O sistema analisa as ausências das UTs de cada coordenador e aponta situações que pedem um plano de ação. Clique em “Criar plano” para abrir um plano já preenchido com diagnóstico, atividades, urgências e prazos sugeridos, que você pode ajustar.</div></div>
          <label class="ferr" style="align-items:center;gap:6px;font-size:13px">Competência <select id="compCasos" style="border:1px solid #d4d4d4;border-radius:4px;padding:5px 8px"><option value="">Todas</option>${comps.map((x) => `<option value="${x}">${U.rotuloCompLongo(x)}</option>`).join('')}</select></label></div>
        ${!carts.length ? '<div class="vazio">Nenhuma carteira encontrada. Confira se o arquivo 03_plano_acao.sql foi executado e se os coordenadores têm UTs vinculadas.</div>' : ''}
        <div class="carteiras">${blocos.map(({ c, A, casos, ativos }) => `
          <div class="carteira">
            <div class="cart-cab"><div><b>${U.esc(c.nome)}</b><small>${c.folhas.length} UT(s) · ${ativos.length} plano(s) ativo(s)</small></div>
              <div class="cart-num"><span><b>${U.n1(A.totalH)}</b> h ausência</span><span><b>${A.n}</b> ocorr.</span><span><b>${A.indice === null ? '–' : U.pct(A.indice)}</b> absent.</span></div></div>
            ${casos.length ? casos.map((s) => {
              const existe = ativos.find((p) => p.origem === s.id);
              return `<div class="caso ${s.prio}"><span class="prio-dot" title="${s.prio}"></span><div class="caso-txt"><b>${U.esc(s.titulo)}</b><small>${U.esc(s.base)}</small></div>
                ${existe ? `<a href="#" data-verplano="${existe.id}" class="ja">Plano #${existe.id} em andamento</a>` : ''}
                <button class="btn ${existe ? 'btn-linha' : 'btn-primario'} btn-mini" type="button" data-caso="${U.esc(c.email)}|${s.id}">${existe ? 'Criar outro' : 'Criar plano'}</button></div>`;
            }).join('') : '<div class="caso-vazio">Nenhum caso identificado nesta competência.</div>'}
            <button class="btn btn-linha btn-mini" type="button" data-livre="${U.esc(c.email)}" style="margin-top:6px">+ Plano livre para ${U.esc(c.nome.split(' ')[0])}</button>
          </div>`).join('')}</div>
      </section>`;
    $('compCasos').value = estado.compCasos;
    $('compCasos').onchange = (e) => { estado.compCasos = e.target.value; renderCasos(); };
    const mapa = Object.fromEntries(blocos.map((b) => [b.c.email, b]));
    $('painelPlanos').querySelectorAll('[data-caso]').forEach((b) => b.onclick = () => {
      const [email, id] = b.dataset.caso.split('|'); const bl = mapa[email]; const s = bl.casos.find((x) => x.id === id);
      const per = estado.compCasos ? 'competência ' + U.rotuloCompLongo(estado.compCasos) : 'todas as competências importadas';
      formulario({
        responsavel: email, modelo: MODELOS[id] ? id : 'branco', origem: id, titulo: `${s.titulo.replace(/\s*\(.*\)$/, '')} · ${bl.c.nome}`,
        diagnostico: `${s.texto}\n\nPeríodo analisado: ${per}. Carteira: ${bl.A.n} ocorrências, ${U.n1(bl.A.totalH)} h de ausência${bl.A.indice !== null ? `, absenteísmo de ${U.pct(bl.A.indice)}` : ''}.${s.pessoas.length ? '\n\nEnvolvidos:\n• ' + s.pessoas.join('\n• ') : ''}\n\nBase legal: ${s.base}`,
        folhas: id === 'meta' ? bl.c.folhas.filter((f) => { const a = bl.A.absUT[f]; return a && a.trab && a.aus / (a.trab + a.aus) * 100 > APP_CONFIG.META_ABSENTEISMO; }) : []
      });
    });
    $('painelPlanos').querySelectorAll('[data-livre]').forEach((b) => b.onclick = () => formulario({ responsavel: b.dataset.livre }));
    $('painelPlanos').querySelectorAll('[data-verplano]').forEach((a) => a.onclick = (e) => { e.preventDefault(); estado.aba = 'planos'; estado.sit = 'todos'; estado.abertos.add(Number(a.dataset.verplano)); render(); });
  }

  // ------------------------------------------------------------ formulário de novo plano
  function formulario(pre) {
    const eu = App.perfil.email;
    const resps = App.carteiras.filter((c) => c.email !== eu && c.ativo !== false);
    const fundo = document.createElement('div'); fundo.className = 'fundo-modal';
    fundo.innerHTML = `<div class="drawer drawer-largo" role="dialog" aria-modal="true" aria-label="Novo plano de ação">
      <button class="fechar" type="button" aria-label="Fechar">×</button>
      <h3>Novo plano de ação</h3>
      <div id="fMsg" class="hidden"></div>
      <div class="grade-form">
        <div class="campo"><label>Responsável *</label><select id="fResp"><option value="">Selecione…</option>${resps.map((c) => `<option value="${U.esc(c.email)}">${U.esc(c.nome)}${c.folhas.length ? ` (${c.folhas.length} UTs)` : ''}</option>`).join('')}</select>
          <span class="dica">Administradores não recebem planos. O responsável é avisado por e-mail.</span></div>
        <div class="campo"><label>Caso / modelo de atividades</label><select id="fMod">${Object.entries(MODELOS).map(([k, m]) => `<option value="${k}">${U.esc(m.nome)}</option>`).join('')}</select>
          <span class="dica">Preenche atividades, urgências e prazos sugeridos. Tudo pode ser ajustado.</span></div>
      </div>
      <div class="campo"><label>Título *</label><input id="fTit" maxlength="160" placeholder="Ex.: Reduzir faltas injustificadas na UT Record"></div>
      <div class="campo"><label>Diagnóstico / situação a reverter</label><textarea id="fDiag" rows="5" placeholder="Descreva o quadro atual, números e colaboradores envolvidos"></textarea></div>
      <div class="campo"><label>UTs envolvidas (opcional)</label><div class="lista-uts" id="fUTs" style="max-height:150px"><small style="color:#8a8a8a">Selecione o responsável para listar as UTs da carteira.</small></div></div>
      <div class="campo"><label>Atividades *</label>
        <div class="ativ-cab"><span>Descrição</span><span>Urgência</span><span>Prazo para solução</span><span></span></div>
        <div id="fAtivs"></div>
        <button class="btn btn-linha btn-mini" type="button" id="fMais" style="align-self:flex-start;margin-top:6px">+ Adicionar atividade</button></div>
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:auto;padding-top:12px;border-top:1px solid #eee">
        <button class="btn btn-linha" type="button" id="fCanc">Cancelar</button><button class="btn btn-primario" type="button" id="fSalvar">Criar plano e notificar</button></div>
    </div>`;
    document.body.appendChild(fundo);
    const q = (id) => fundo.querySelector('#' + id);
    const fechar = () => fundo.remove();
    fundo.querySelector('.fechar').onclick = fechar; q('fCanc').onclick = fechar;
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });

    const linha = (d = '', u = 'Média', pz = maisDias(15)) => {
      const div = document.createElement('div'); div.className = 'linha-ativ';
      div.innerHTML = `<input class="aD" value="${U.esc(d)}" placeholder="O que deve ser feito"><select class="aU">${URG.map((x) => `<option ${x === u ? 'selected' : ''}>${x}</option>`).join('')}</select>
        <input class="aP" type="date" value="${pz}" min="${hoje()}"><button type="button" class="rem" title="Remover atividade" aria-label="Remover atividade">×</button>`;
      div.querySelector('.rem').onclick = () => { if (q('fAtivs').children.length > 1) div.remove(); };
      q('fAtivs').appendChild(div);
    };
    const aplicarModelo = (k) => { q('fAtivs').innerHTML = ''; MODELOS[k].ativs.forEach(([d, u, n]) => linha(d, u, maisDias(n))); };
    const listarUTs = (marcadas = []) => {
      const c = App.carteiras.find((x) => x.email === q('fResp').value);
      const folhas = c ? c.folhas : [];
      q('fUTs').innerHTML = folhas.length ? folhas.map((f) => `<label><input type="checkbox" value="${f}" ${marcadas.includes(f) ? 'checked' : ''}><span>${U.esc(App.nomeUT(Number(f)))} <small>${f}</small></span></label>`).join('')
        : `<small style="color:#8a8a8a">${c ? 'Este usuário não tem UTs vinculadas.' : 'Selecione o responsável para listar as UTs da carteira.'}</small>`;
    };
    q('fMod').onchange = () => aplicarModelo(q('fMod').value);
    q('fResp').onchange = () => listarUTs();
    q('fMais').onclick = () => linha();

    q('fResp').value = pre.responsavel || '';
    q('fMod').value = pre.modelo || 'branco';
    q('fTit').value = pre.titulo || '';
    q('fDiag').value = pre.diagnostico || '';
    aplicarModelo(q('fMod').value);
    listarUTs((pre.folhas || []).map(Number));

    q('fSalvar').onclick = async () => {
      const atividades = [...q('fAtivs').querySelectorAll('.linha-ativ')].map((l) => ({ descricao: l.querySelector('.aD').value.trim(), urgencia: l.querySelector('.aU').value, prazo: l.querySelector('.aP').value })).filter((a) => a.descricao);
      const dados = { responsavel_email: q('fResp').value, titulo: q('fTit').value.trim(), diagnostico: q('fDiag').value.trim(), origem: pre.origem || (q('fMod').value !== 'branco' ? q('fMod').value : null),
        id_folhas: [...q('fUTs').querySelectorAll('input:checked')].map((i) => Number(i.value)), atividades };
      const erro = !dados.responsavel_email ? 'Selecione o responsável.' : !dados.titulo ? 'Informe o título do plano.' : !atividades.length ? 'Inclua pelo menos uma atividade com descrição.'
        : atividades.some((a) => !a.prazo) ? 'Informe o prazo de todas as atividades.' : null;
      if (erro) return U.msg(q('fMsg'), 'erro', erro);
      q('fSalvar').disabled = true; q('fSalvar').textContent = 'Criando…';
      try {
        const id = await DB.criarPlano(dados);
        fechar(); U.toast('Plano de ação #' + id + ' criado.');
        estado.aba = 'planos'; estado.sit = 'ativos'; estado.abertos.add(Number(id));
        await render(); atualizarBadge();
        const p = planos.find((x) => x.id === Number(id));
        if (p) notificar(p, 'novo');
      } catch (e) { U.msg(q('fMsg'), 'erro', e.message); q('fSalvar').disabled = false; q('fSalvar').textContent = 'Criar plano e notificar'; }
    };
  }

  // ------------------------------------------------------------ notificação por e-mail
  function textoEmail(p, tipo) {
    const site = location.href.replace(/[^/]*([?#].*)?$/, '') + 'app.html#planos';
    const eu = App.perfil.nome;
    const paraNome = tipo === 'atualizacao' ? p.criado_por_nome : p.responsavel_nome;
    const assunto = tipo === 'novo' ? `[Plano de Ação] Novo plano designado: ${p.titulo}`
      : tipo === 'lembrete' ? `[Plano de Ação] Lembrete de pendências: ${p.titulo}` : `[Plano de Ação] Atualização: ${p.titulo} (${p.status})`;
    const intro = tipo === 'novo' ? `${eu} designou a você o plano de ação abaixo. Acesse o sistema para acompanhar e atualizar as atividades.`
      : tipo === 'lembrete' ? `${eu} enviou um lembrete sobre as atividades pendentes do plano abaixo.` : `${eu} atualizou o plano de ação abaixo. Situação atual: ${p.status}.`;
    let lista = p.atividades.filter((a) => a.status !== 'Cancelada').map((a, i) => `${i + 1}. ${a.descricao}\n   Urgência: ${a.urgencia} | Prazo: ${U.dataBR(a.prazo)} | Situação: ${a.status}${atrasada(a, p) ? ' (ATRASADA)' : ''}`).join('\n');
    if (lista.length > 1100) lista = lista.slice(0, 1100) + '\n(…veja a lista completa no sistema)';
    const corpo = `Olá, ${String(paraNome || '').split(' ')[0]}!\n\n${intro}\n\nPLANO #${p.id}: ${p.titulo}\n\nATIVIDADES:\n${lista}\n\nAcesse: ${site}\n\nGestão de Ausências · Manserv`;
    return { assunto, corpo };
  }

  async function notificar(p, tipo) {
    const para = tipo === 'atualizacao' ? (souResp(p) ? p.criado_por : p.responsavel_email) : p.responsavel_email;
    const paraNome = para === p.criado_por ? p.criado_por_nome : p.responsavel_nome;
    try {
      const r = await DB.notificar(p.id, tipo);
      U.toast(`E-mail enviado para ${paraNome} (${r.para}).`);
      recarregar();
      return;
    } catch (e) { console.info('Envio automático indisponível, usando o e-mail do computador:', e.message); }
    const { assunto, corpo } = textoEmail(p, tipo);
    const href = `mailto:${encodeURIComponent(para)}?subject=${encodeURIComponent(assunto)}&body=${encodeURIComponent(corpo)}`;
    dialogo({
      titulo: 'Notificar por e-mail',
      corpo: `<p style="margin-top:0">Clique no botão abaixo para abrir a mensagem <b>já pronta</b> no seu e-mail (Outlook). Confira e clique em <b>Enviar</b>.</p>
        <p><b>Para:</b> ${U.esc(paraNome)} &lt;${U.esc(para)}&gt;<br><b>Assunto:</b> ${U.esc(assunto)}</p>
        <a class="btn btn-primario" id="dlgMail" href="${href}" style="margin:4px 0 12px">✉ Abrir e-mail pronto</a>
        <details style="font-size:12px;color:#5b5b5b"><summary>O e-mail não abriu?</summary><p>Copie o texto abaixo e envie manualmente para ${U.esc(para)}.</p><textarea rows="8" style="width:100%;font-size:12px" readonly>${U.esc(assunto + '\n\n' + corpo)}</textarea></details>
        <p class="dica" style="margin-top:10px">Para que os avisos saiam automaticamente, sem abrir o Outlook, veja o guia da atualização (envio automático).</p>`,
      ok: 'Já enviei', cancelar: 'Agora não',
      acao: async () => { await DB.registrarNotificacao(p.id, para, 'e-mail enviado pelo Outlook'); await recarregar(); }
    });
  }

  // ------------------------------------------------------------ diálogo genérico
  function dialogo({ titulo, corpo, ok = 'OK', cancelar = 'Cancelar', acao }) {
    const fundo = document.createElement('div'); fundo.className = 'fundo-modal centro';
    fundo.innerHTML = `<div class="dlg" role="dialog" aria-modal="true" aria-label="${U.esc(titulo)}"><h3>${U.esc(titulo)}</h3><div id="dlgErro" class="hidden"></div>${corpo}
      <div class="dlg-bot"><button class="btn btn-linha" type="button" data-x>${U.esc(cancelar)}</button><button class="btn btn-primario" type="button" data-ok>${U.esc(ok)}</button></div></div>`;
    document.body.appendChild(fundo);
    const fechar = () => fundo.remove();
    fundo.querySelector('[data-x]').onclick = fechar;
    fundo.addEventListener('click', (e) => { if (e.target === fundo) fechar(); });
    const bOk = fundo.querySelector('[data-ok]');
    bOk.onclick = async () => {
      bOk.disabled = true;
      try { await acao(); fechar(); } catch (e) { U.msg(fundo.querySelector('#dlgErro'), 'erro', e.message); bOk.disabled = false; }
    };
    const f = fundo.querySelector('textarea,input,select'); if (f) f.focus();
  }

  window.Planos = { render, atualizarBadge, MODELOS, dialogo };
})();
