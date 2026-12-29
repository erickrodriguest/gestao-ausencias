// =====================================================================
// Aplicação: sessão, menu, filtros e roteamento
// =====================================================================
(function () {
  const $ = (id) => document.getElementById(id);
  const App = {
    perfil: null, oc: [], hb: [], uts: [], utMap: {}, nomes: {}, carteiras: [],
    f: { geop: '', cart: '', comp: '', ut: [], colab: '', cat: '' },
    ehAdmin() { return this.perfil && this.perfil.perfil === 'admin'; },
    // filtros GEOP e carteira: administradores e GEOPs (Célio e Tarso)
    podeCarteira() { return this.perfil && (this.perfil.perfil === 'admin' || this.perfil.acesso_geral || !!this.perfil.geop); },
    ehGeop() { return this.perfil && this.perfil.perfil === 'usuario' && !!this.perfil.geop; },
    // Adm UT: só Medidas disciplinares e Atestados, com as mesmas regras do coordenador
    ehAdmUT() { return this.perfil && this.perfil.perfil === 'usuario' && !!this.perfil.adm_ut; },
    tipoPerfil(p) { p = p || this.perfil; return !p ? '' : p.perfil === 'admin' ? 'Administrador' : p.geop ? 'GEOP' : p.adm_ut ? 'Adm UT' : p.acesso_geral ? 'Acesso geral' : 'Coordenador'; },
    // quem cria planos de ação: administradores e GEOPs
    ehGestor() { return this.perfil && !this.perfil.adm_ut && (this.perfil.perfil === 'admin' || !!this.perfil.gestor_planos); }
  };
  window.App = App;

  const ROTAS_ADM_UT = ['medidas', 'atestados'];
  const ROTAS = {
    medidas: { titulo: 'Medidas Disciplinares', icone: 'medida', rotulo: 'Medidas disciplinares', render: () => Medidas.render() },
    dashboard: { titulo: 'Dashboard de Ausências', icone: 'dash', rotulo: 'Dashboard de ausências', filtros: true, render: () => Dashboard.render() },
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
  // GEOPs: usuários de acesso geral (Célio e Tarso). Carteiras: coordenadores.
  App.listaGeops = () => App.carteiras.filter((c) => c.geop);
  App.listaCarteiras = () => App.carteiras.filter((c) => !c.acesso_geral && !c.geop && !c.adm_ut);
  // Carteira do GEOP = UTs vinculadas a ele (as UTs em que aparece na coluna GEOP da planilha)
  App.folhasDoGeop = (email) => { const g = App.carteiras.find((c) => c.email === email); return new Set((g ? g.folhas : []).map(Number)); };
  // Coordenadores do GEOP = quem tem ao menos uma UT dessa carteira (um coordenador pode estar em dois GEOPs);
  // as UTs mostradas são só as que pertencem à carteira do GEOP
  App.coordsDoGeop = (email) => {
    if (!email) return App.listaCarteiras();
    const fg = App.folhasDoGeop(email);
    return App.listaCarteiras().map((c) => ({ ...c, folhas: c.folhas.filter((f) => fg.has(Number(f))) })).filter((c) => c.folhas.length);
  };
  App.geopsDoCoord = (c) => App.listaGeops().map((g) => { const fg = App.folhasDoGeop(g.email); return { g, n: c.folhas.filter((f) => fg.has(Number(f))).length }; }).filter((x) => x.n);
  // Escopo de UTs definido por GEOP e/ou carteira (null = sem restrição)
  App.escopoDe = (geop, cart) => {
    let s = geop ? App.folhasDoGeop(geop) : null;
    if (cart) { const c = App.carteiras.find((x) => x.email === cart); const fc = new Set((c ? c.folhas : []).map(Number)); s = s ? new Set([...s].filter((f) => fc.has(f))) : fc; }
    return s;
  };
  App.carteiraSel = () => App.f.cart ? App.carteiras.find((c) => c.email === App.f.cart) : null;
  App.geopSel = () => App.f.geop ? App.carteiras.find((c) => c.email === App.f.geop) : null;
  App.folhasCarteira = () => App.escopoDe(App.f.geop, App.f.cart);
  const utsSel = () => new Set((App.f.ut || []).map(String));

  App.montarFiltros = function () {
    const pode = App.podeCarteira();
    // GEOP
    const bG = $('fGeopBloco');
    if (bG) {
      bG.classList.toggle('hidden', !pode || App.ehGeop() || App.listaGeops().length < 1);
      const el = $('fGeop');
      el.innerHTML = '<option value="">Todos os GEOPs</option>' + App.listaGeops().map((g) => `<option value="${U.esc(g.email)}">${U.esc(g.nome)} (${App.coordsDoGeop(g.email).length} coord.)</option>`).join('');
      el.value = App.listaGeops().some((g) => g.email === App.f.geop) ? App.f.geop : '';
      App.f.geop = el.value;
    }
    // Carteira (só os coordenadores do GEOP escolhido)
    const bloco = $('fCartBloco');
    if (bloco) {
      const lista = App.coordsDoGeop(App.f.geop);
      bloco.classList.toggle('hidden', !pode || !App.listaCarteiras().length);
      const el = $('fCart');
      el.innerHTML = `<option value="">${App.f.geop ? 'Todas as carteiras do GEOP' : 'Todas as carteiras'}</option>` + lista.map((c) => `<option value="${U.esc(c.email)}">${U.esc(c.nome)} (${c.folhas.length} UT${c.folhas.length === 1 ? '' : 's'})</option>`).join('');
      el.value = lista.some((c) => c.email === App.f.cart) ? App.f.cart : '';
      App.f.cart = el.value;
    }
    const comps = [...new Set([...App.oc.map((o) => o.competencia), ...App.hb.map((h) => h.competencia)])].sort().reverse();
    const sel = (el, opcoes, valor, todos) => {
      el.innerHTML = `<option value="">${todos}</option>` + opcoes.map(([v, t]) => `<option value="${U.esc(v)}">${U.esc(t)}</option>`).join('');
      el.value = opcoes.some(([v]) => String(v) === String(valor)) ? valor : '';
    };
    sel($('fComp'), comps.map((c) => [c, U.rotuloCompLongo(c)]), App.f.comp, 'Todas');
    App.f.comp = $('fComp').value;
    // UTs (seleção múltipla)
    const fc = App.folhasCarteira();
    const folhas = [...new Set([...App.oc.map((o) => o.id_folha), ...App.hb.map((h) => h.id_folha), ...(fc ? [...fc] : [])])].filter((f) => !fc || fc.has(Number(f)));
    const opts = folhas.map((id) => [String(id), App.nomeUT(id)]).sort((a, b) => a[1].localeCompare(b[1]));
    App.f.ut = (App.f.ut || []).filter((v) => opts.some(([o]) => o === String(v)));
    App.msUT = U.multiSelect($('fUT'), { opcoes: opts, valores: App.f.ut, todos: 'Todas as UTs', rotuloPlural: 'UTs selecionadas', id: 'fUTbtn',
      onChange: (v) => { App.f.ut = v; App.montarColab(); App.render(); } });
    App.montarColab();
    sel($('fCat'), U.CATEGORIAS.filter((c) => App.oc.some((o) => o.categoria === c.id)).map((c) => [c.id, c.id]), App.f.cat, 'Todos');
    App.f.cat = $('fCat').value;
  };
  App.montarColab = function () {
    const fc = App.folhasCarteira(); const us = utsSel();
    const base = App.oc.filter((o) => (!us.size || us.has(String(o.id_folha))) && (!fc || fc.has(Number(o.id_folha))));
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
    const us = utsSel();
    const oc = App.oc.filter((o) =>
      (!fc || fc.has(Number(o.id_folha))) &&
      (ignorar.comp || !f.comp || o.competencia === f.comp) &&
      (!us.size || us.has(String(o.id_folha))) &&
      (!f.colab || String(o.id_contratado) === String(f.colab)) &&
      (!f.cat || o.categoria === f.cat));
    const hb = App.hb.filter((h) =>
      (!fc || fc.has(Number(h.id_folha))) &&
      (ignorar.comp || !f.comp || h.competencia === f.comp) &&
      (!us.size || us.has(String(h.id_folha))) &&
      (!f.colab || String(h.id_contratado) === String(f.colab)));
    return { oc, hb };
  };

  App.definirFiltro = function (campo, valor) {
    if (campo === 'ut') { App.f.ut = valor == null || valor === '' ? [] : [String(valor)]; if (App.msUT) App.msUT.set(App.f.ut); App.montarColab(); }
    else App.f[campo] = valor == null ? '' : String(valor);
    if (campo === 'colab') $('fColab').value = App.f.colab;
    App.render();
  };

  function ligarFiltros() {
    $('fGeop').addEventListener('change', (e) => { App.f.geop = e.target.value; App.f.cart = ''; App.f.ut = []; App.f.colab = ''; App.montarFiltros(); App.render(); });
    $('fCart').addEventListener('change', (e) => { App.f.cart = e.target.value; App.f.ut = []; App.f.colab = ''; App.montarFiltros(); App.render(); });
    $('fComp').addEventListener('change', (e) => { App.f.comp = e.target.value; App.render(); });
    $('fColab').addEventListener('change', (e) => { App.f.colab = e.target.value; App.render(); });
    $('fCat').addEventListener('change', (e) => { App.f.cat = e.target.value; App.render(); });
    $('fLimpar').addEventListener('click', () => { App.f = { geop: '', cart: '', comp: '', ut: [], colab: '', cat: '' }; App.montarFiltros(); App.render(); });
  }

  // Texto do escopo atual (cabeçalho e assistente)
  App.descreverEscopo = function () {
    const us = App.f.ut || [];
    if (us.length === 1) return App.nomeUT(+us[0]);
    if (us.length > 1) return `${us.length} UTs selecionadas`;
    const cs = App.carteiraSel(); if (cs) return `Carteira de ${cs.nome} (${cs.folhas.length} UTs)`;
    const g = App.geopSel(); if (g) return `GEOP ${g.nome} (${App.coordsDoGeop(g.email).length} coordenadores, ${App.folhasDoGeop(g.email).size} UTs)`;
    if (App.ehGeop()) return `Sua carteira de GEOP (${App.uts.length} UTs)`;
    return App.perfil.perfil === 'admin' || App.perfil.acesso_geral ? 'Todas as UTs' : App.uts.length + ' UT(s) sob sua responsabilidade';
  };

  // ------------------------------------------------------------ layout
  function montarMenu() {
    const p = App.perfil;
    const item = (id) => `<a class="item" href="#${id}" data-rota="${id}">${U.SVG[ROTAS[id].icone]}<span>${ROTAS[id].rotulo}</span>${id === 'medidas' ? '<b class="badge hidden" id="badgeMedidas"></b>' : id === 'planos' ? '<b class="badge hidden" id="badgePlanos"></b>' : id === 'atestados' ? '<b class="badge hidden" id="badgeAtestados"></b>' : ''}</a>`;
    let html = App.ehAdmUT() ? item('medidas') + item('atestados')
      : item('medidas') + item('atestados') + item('planos') + '<div class="grupo">Análises</div>' + item('dashboard') + item('sugestoes');
    if (App.ehAdmin()) html += '<div class="grupo">Administração</div>' + item('importar') + item('acessos') + item('historico') + item('duvidas');
    html += `<div class="grupo">Ajuda</div><a class="item" href="#" id="btnTutorial" data-tutorial>${U.SVG.duv || ''}<span>Tutorial do sistema</span></a><a class="item" href="#" id="btnNovidades">${U.SVG.duv || ''}<span>Novidades</span></a>`;
    $('nav').innerHTML = html;
    $('btnTutorial').addEventListener('click', (e) => { e.preventDefault(); if (window.Tutorial) Tutorial.abrir(true); });
    $('btnNovidades').addEventListener('click', (e) => { e.preventDefault(); if (window.Novidades) Novidades.abrir(true); });
    const tipo = App.tipoPerfil(p);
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
    $('periodo').textContent = t + ' · ' + App.descreverEscopo();
  };

  App.rota = 'medidas';
  App.render = function () {
    const r = ROTAS[App.rota];
    document.title = r.rotulo + ' · Gestão de Ausências · Manserv';
    $('titulo').textContent = r.titulo;
    $('filtros').classList.toggle('hidden', !r.filtros);
    $('acoes').innerHTML = '';
    document.querySelectorAll('#nav a.item').forEach((a) => a.classList.toggle('ativo', a.dataset.rota === App.rota));
    App.atualizarPeriodo();
    Dashboard.destruir();
    if (App.erroCarga && ['dashboard', 'sugestoes'].includes(App.rota)) {
      $('conteudo').innerHTML = `<div class="card"><div class="vazio" style="min-height:220px"><b style="font-weight:600;color:#232323">Não foi possível carregar os dados.</b>
        <span>${U.esc(App.erroCarga.message || String(App.erroCarga))}</span>
        <span style="font-size:13px">Se a mensagem fala em "statement timeout", a administração precisa rodar o arquivo <code>06_medidas_geop_desempenho.sql</code> no Supabase.</span>
        <button class="btn btn-primario btn-peq" type="button" id="btnTentar">Tentar de novo</button></div></div>`;
      $('btnTentar').onclick = async () => { try { await App.carregarDados(); App.erroCarga = null; } catch (e) { App.erroCarga = e; } App.render(); };
      return;
    }
    const falha = (e) => { console.error(e); $('conteudo').innerHTML = `<div class="card"><div class="vazio">Erro ao montar a página: ${U.esc(e.message)}</div></div>`; };
    try { Promise.resolve(r.render()).catch(falha); } catch (e) { falha(e); }
  };

  function navegar() {
    let id = (location.hash || '#medidas').slice(1);
    if (!ROTAS[id] || (ROTAS[id].admin && !App.ehAdmin()) || (App.ehAdmUT() && !ROTAS_ADM_UT.includes(id))) { id = 'medidas'; try { history.replaceState(null, '', '#medidas'); } catch (e) { /* ignora */ } }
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
    try { await App.carregarDados(); App.erroCarga = null; }
    catch (e) { console.error(e); App.erroCarga = e; U.toast('Não foi possível carregar os dados: ' + (e.message || e), true); }
    const ultima = App.oc.reduce((m, o) => (o.data > m ? o.data : m), '');
    $('fonte').textContent = 'Fonte: Relatórios de ponto' + (ultima ? ' | Último registro: ' + U.dataBR(ultima) : '') + ' | Gerado em: ' + U.dataHoraBR(new Date());
    window.addEventListener('hashchange', navegar);
    navegar();
    if (!App.ehAdmUT()) Planos.atualizarBadge();
    // Primeiro acesso: tutorial. Quem já usa o sistema: aviso de novidades (uma vez por atualização)
    setTimeout(() => {
      let tutVisto = true; try { tutVisto = localStorage.getItem('tutorial-v9|' + App.perfil.email) === '1'; } catch (e) { /* ignora */ }
      if (!tutVisto && window.Tutorial) Tutorial.abrir(false);
      else if (window.Novidades) Novidades.abrir(false);
    }, 600);
    Atestados.atualizarBadge();
    Medidas.atualizarBadge();
  }
  document.addEventListener('DOMContentLoaded', iniciar);
})();
