// =====================================================================
// Aplicação: sessão, menu, filtros e roteamento
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const App = {
    perfil: null, oc: [], hb: [], uts: [], utMap: {}, nomes: {}, carteiras: [],
    f: { cart: '', comp: '', ut: '', colab: '', cat: '' },
    ehAdmin() { return this.perfil && this.perfil.perfil === 'admin'; },
    // filtro por usuário (carteira): administradores, Célio e Tarso
    podeCarteira() { return this.perfil && (this.perfil.perfil === 'admin' || this.perfil.acesso_geral); },
    // quem cria planos de ação: Célio e Tarso
    ehGestor() { return this.perfil && this.perfil.perfil === 'usuario' && !!this.perfil.gestor_planos; }
  };
  window.App = App;

  const ROTAS = {
    dashboard: { titulo: 'Gestão de Ausências - Visão Geral', icone: 'dash', rotulo: 'Dashboard', filtros: true, render: () => Dashboard.render() },
    sugestoes: { titulo: 'Sugestões de Ação e Dúvidas', icone: 'sug', rotulo: 'Sugestões e dúvidas', filtros: true, render: () => Sugestoes.render() },
    planos: { titulo: 'Plano de Ação', icone: 'plano', rotulo: 'Plano de Ação', render: () => Planos.render() },
    atestados: { titulo: 'Atestados Médicos · Manserv Med', icone: 'med', rotulo: 'Atestados', render: () => Atestados.render() },
    importar: { titulo: 'Importar Relatórios', icone: 'imp', rotulo: 'Importar relatórios', admin: true, render: () => Admin.importar() },
    acessos: { titulo: 'Usuários e Unidades de Trabalho', icone: 'usu', rotulo: 'Usuários e UTs', admin: true, render: () => Admin.acessos() },
    historico: { titulo: 'Histórico de Importações', icone: 'hist', rotulo: 'Histórico', admin: true, render: () => Admin.historico() },
    duvidas: { titulo: 'Dúvidas Registradas', icone: 'duv', rotulo: 'Dúvidas registradas', admin: true, render: () => Admin.duvidas() }
  };

  App.carregarDados = async function () {
    const [oc, hb, uts, carteiras] = await Promise.all([DB.ocorrencias(), DB.horasMensal(), DB.uts(),
      App.podeCarteira() ? DB.carteiras().catch((e) => { console.warn('Carteiras indisponíveis (rode o 03_plano_acao.sql).', e); return []; }) : Promise.resolve([])]);
    App.carteiras = carteiras;
    App.uts = uts; App.utMap = {};
    for (const t of uts) App.utMap[t.id_folha] = t;
    App.nomes = {};
    const nomeMaior = (id, n) => { if (n && String(n).length > String(App.nomes[id] || '').length) App.nomes[id] = n; };
    for (const o of oc) { o.horas = Number(o.horas) || 0; o.competencia = String(o.competencia).slice(0, 10); o.data = String(o.data).slice(0, 10); nomeMaior(o.id_contratado, o.nome); }
    for (const h of hb) { h.horas_trabalhadas = Number(h.horas_trabalhadas) || 0; h.horas_efetivas = Number(h.horas_efetivas) || 0; h.competencia = String(h.competencia).slice(0, 10); nomeMaior(h.id_contratado, h.nome); }
    // Proteção: descarta linhas repetidas (mesma UT + colaborador + competência / mesma chave)
    const unico = (lista, chave) => { const vistos = new Set(); return lista.filter((x) => { const k = chave(x); if (vistos.has(k)) return false; vistos.add(k); return true; }); };
    App.oc = unico(oc, (o) => o.chave);
    App.hb = unico(hb, (h) => h.id_folha + '|' + h.id_contratado + '|' + h.competencia);
    if (App.oc.length !== oc.length || App.hb.length !== hb.length) console.warn('Linhas repetidas descartadas na leitura:', oc.length - App.oc.length, hb.length - App.hb.length);
    App.montarFiltros();
  };

  App.nomeUT = (id) => { const t = App.utMap[id]; if (t && t.nome) return t.nome; const o = App.oc.find((x) => x.id_folha === id) || App.hb.find((x) => x.id_folha === id); return (o && o.folha) || 'UT ' + id; };
  App.nomeColab = (id) => App.nomes[id] || 'RE ' + id;

  // ------------------------------------------------------------ filtros
  // Carteiras do filtro: usuários sem acesso geral (coordenadores)
  App.listaCarteiras = () => App.carteiras.filter((c) => !c.acesso_geral && !c.gestor_planos);
  App.carteiraSel = () => App.f.cart ? App.carteiras.find((c) => c.email === App.f.cart) : null;
  App.folhasCarteira = () => { const c = App.carteiraSel(); return c ? new Set(c.folhas.map(Number)) : null; };

  App.montarFiltros = function () {
    const bloco = $('fCartBloco');
    if (bloco) {
      bloco.classList.toggle('hidden', !App.podeCarteira() || !App.listaCarteiras().length);
      const el = $('fCart');
      el.innerHTML = '<option value="">Todas as carteiras</option>' + App.listaCarteiras().map((c) => `<option value="${U.esc(c.email)}">${U.esc(c.nome)} (${c.folhas.length} UT${c.folhas.length === 1 ? '' : 's'})</option>`).join('');
      el.value = App.listaCarteiras().some((c) => c.email === App.f.cart) ? App.f.cart : '';
      App.f.cart = el.value;
    }
    const comps = [...new Set([...App.oc.map((o) => o.competencia), ...App.hb.map((h) => h.competencia)])].sort().reverse();
    const sel = (el, opcoes, valor, todos) => {
      el.innerHTML = `<option value="">${todos}</option>` + opcoes.map(([v, t]) => `<option value="${U.esc(v)}">${U.esc(t)}</option>`).join('');
      el.value = opcoes.some(([v]) => String(v) === String(valor)) ? valor : '';
    };
    sel($('fComp'), comps.map((c) => [c, U.rotuloCompLongo(c)]), App.f.comp, 'Todas');
    App.f.comp = $('fComp').value;
    const fc = App.folhasCarteira();
    const folhas = [...new Set([...App.oc.map((o) => o.id_folha), ...App.hb.map((h) => h.id_folha), ...(fc ? [...fc] : [])])].filter((f) => !fc || fc.has(Number(f)));
    sel($('fUT'), folhas.map((id) => [id, App.nomeUT(id)]).sort((a, b) => a[1].localeCompare(b[1])), App.f.ut, 'Todas as UTs');
    App.f.ut = $('fUT').value;
    App.montarColab();
    sel($('fCat'), U.CATEGORIAS.filter((c) => App.oc.some((o) => o.categoria === c.id)).map((c) => [c.id, c.id]), App.f.cat, 'Todos');
    App.f.cat = $('fCat').value;
  };
  App.montarColab = function () {
    const fc = App.folhasCarteira();
    const base = App.oc.filter((o) => (!App.f.ut || String(o.id_folha) === String(App.f.ut)) && (!fc || fc.has(Number(o.id_folha))));
    const ids = [...new Set(base.map((o) => o.id_contratado))];
    const opts = ids.map((id) => [id, App.nomeColab(id) + ' · RE ' + id]).sort((a, b) => a[1].localeCompare(b[1]));
    const el = $('fColab');
    el.innerHTML = '<option value="">Todos os colaboradores</option>' + opts.map(([v, t]) => `<option value="${v}">${U.esc(t)}</option>`).join('');
    el.value = opts.some(([v]) => String(v) === String(App.f.colab)) ? App.f.colab : '';
    App.f.colab = el.value;
  };

  App.filtrado = function (ignorar = {}) {
    const f = App.f;
    const fc = ignorar.cart ? null : (ignorar.folhas || App.folhasCarteira());
    const oc = App.oc.filter((o) =>
      (!fc || fc.has(Number(o.id_folha))) &&
      (ignorar.comp || !f.comp || o.competencia === f.comp) &&
      (!f.ut || String(o.id_folha) === String(f.ut)) &&
      (!f.colab || String(o.id_contratado) === String(f.colab)) &&
      (!f.cat || o.categoria === f.cat));
    const hb = App.hb.filter((h) =>
      (!fc || fc.has(Number(h.id_folha))) &&
      (ignorar.comp || !f.comp || h.competencia === f.comp) &&
      (!f.ut || String(h.id_folha) === String(f.ut)) &&
      (!f.colab || String(h.id_contratado) === String(f.colab)));
    return { oc, hb };
  };

  App.definirFiltro = function (campo, valor) {
    App.f[campo] = valor == null ? '' : String(valor);
    if (campo === 'ut') { App.montarColab(); $('fUT').value = App.f.ut; }
    if (campo === 'colab') $('fColab').value = App.f.colab;
    App.render();
  };

  function ligarFiltros() {
    $('fCart').addEventListener('change', (e) => { App.f.cart = e.target.value; App.f.ut = ''; App.f.colab = ''; App.montarFiltros(); App.render(); });
    $('fComp').addEventListener('change', (e) => { App.f.comp = e.target.value; App.render(); });
    $('fUT').addEventListener('change', (e) => { App.f.ut = e.target.value; App.montarColab(); App.render(); });
    $('fColab').addEventListener('change', (e) => { App.f.colab = e.target.value; App.render(); });
    $('fCat').addEventListener('change', (e) => { App.f.cat = e.target.value; App.render(); });
    $('fLimpar').addEventListener('click', () => { App.f = { cart: '', comp: '', ut: '', colab: '', cat: '' }; App.montarFiltros(); App.render(); });
  }

  // ------------------------------------------------------------ layout
  function montarMenu() {
    const p = App.perfil;
    const item = (id) => `<a class="item" href="#${id}" data-rota="${id}">${U.SVG[ROTAS[id].icone]}<span>${ROTAS[id].rotulo}</span>${id === 'planos' ? '<b class="badge hidden" id="badgePlanos"></b>' : id === 'atestados' ? '<b class="badge hidden" id="badgeAtestados"></b>' : ''}</a>`;
    let html = item('dashboard') + item('atestados') + item('sugestoes') + item('planos');
    if (App.ehAdmin()) html += '<div class="grupo">Administração</div>' + item('importar') + item('acessos') + item('historico') + item('duvidas');
    $('nav').innerHTML = html;
    const tipo = p.perfil === 'admin' ? 'Administrador' : p.gestor_planos ? 'Gestor · acesso geral' : (p.acesso_geral ? 'Acesso geral' : 'Usuário');
    const iniciais = String(p.nome || p.email).split(/\s+/).filter(Boolean).map((x) => x[0]).slice(0, 2).join('').toUpperCase();
    $('usuario').innerHTML = `<span class="avatar" aria-hidden="true">${U.esc(iniciais)}</span><strong>${U.esc(p.nome)}</strong><span>${U.esc(p.email)}</span>
      <div class="perfis"><span class="perfil">${tipo}</span>${DB.modo === 'demo' ? '<span class="perfil" style="background:#9c3022">Demonstração</span>' : ''}</div><button id="sair" type="button">Sair</button>`;
    $('sair').addEventListener('click', async () => { await DB.sair(); location.replace('index.html?saiu=1'); });
  }

  App.atualizarPeriodo = function () {
    const comps = App.f.comp ? [App.f.comp] : [...new Set(App.oc.map((o) => o.competencia))].sort();
    let t = 'Sem dados importados';
    if (comps.length === 1) t = 'Competência ' + U.rotuloCompLongo(comps[0]) + ' · ' + U.periodoComp(comps[0]);
    else if (comps.length > 1) t = 'Período: ' + U.rotuloCompLongo(comps[0]) + ' a ' + U.rotuloCompLongo(comps[comps.length - 1]);
    const cs = App.carteiraSel();
    const escopo = App.f.ut ? App.nomeUT(+App.f.ut) : cs ? `Carteira de ${cs.nome} (${cs.folhas.length} UTs)` : (App.perfil.perfil === 'admin' || App.perfil.acesso_geral ? 'Todas as UTs' : App.uts.length + ' UT(s) sob sua responsabilidade');
    $('periodo').textContent = t + ' · ' + escopo;
  };

  App.rota = 'dashboard';
  App.render = function () {
    const r = ROTAS[App.rota];
    document.title = r.rotulo + ' · Gestão de Ausências · Manserv';
    $('titulo').textContent = r.titulo;
    $('filtros').classList.toggle('hidden', !r.filtros);
    $('acoes').innerHTML = '';
    document.querySelectorAll('#nav a.item').forEach((a) => a.classList.toggle('ativo', a.dataset.rota === App.rota));
    App.atualizarPeriodo();
    Dashboard.destruir();
    const falha = (e) => { console.error(e); $('conteudo').innerHTML = `<div class="card"><div class="vazio">Erro ao montar a página: ${U.esc(e.message)}</div></div>`; };
    try { Promise.resolve(r.render()).catch(falha); } catch (e) { falha(e); }
  };

  function navegar() {
    let id = (location.hash || '#dashboard').slice(1);
    if (!ROTAS[id] || (ROTAS[id].admin && !App.ehAdmin())) id = 'dashboard';
    App.rota = id;
    App.render();
    window.scrollTo(0, 0);
  }

  App.recarregar = async function () { await App.carregarDados(); App.render(); };

  async function iniciar() {
    const s = await DB.sessao();
    if (!s) { location.replace('index.html'); return; }
    try { App.perfil = await DB.perfil(); } catch (e) { App.perfil = null; }
    if (!App.perfil || !App.perfil.ativo) {
      await DB.sair();
      document.body.innerHTML = '<div class="carregando">Seu usuário não está autorizado ou foi desativado. <a href="index.html">Voltar</a></div>';
      return;
    }
    montarMenu();
    ligarFiltros();
    try { await App.carregarDados(); }
    catch (e) { console.error(e); U.toast('Não foi possível carregar os dados: ' + e.message, true); }
    const ultima = App.oc.reduce((m, o) => (o.data > m ? o.data : m), '');
    $('fonte').textContent = 'Fonte: Relatórios de ponto' + (ultima ? ' | Último registro: ' + U.dataBR(ultima) : '') + ' | Gerado em: ' + U.dataHoraBR(new Date());
    window.addEventListener('hashchange', navegar);
    navegar();
    Planos.atualizarBadge();
    Atestados.atualizarBadge();
  }
  document.addEventListener('DOMContentLoaded', iniciar);
})();
