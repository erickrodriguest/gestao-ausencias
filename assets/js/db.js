// =====================================================================
// Camada de dados: Supabase (produção) ou navegador (modo demonstração)
// =====================================================================
(function () {
  const CFG = window.APP_CONFIG || {};
  // Aceita os nomes novos (em português) e os antigos; ignora os textos de exemplo
  const limpo = (v) => (typeof v === 'string' && v.trim() && !/^COLE_AQUI/i.test(v.trim()) ? v.trim() : '');
  CFG.SUPABASE_URL = limpo(CFG.ENDERECO_SUPABASE) || limpo(CFG.SUPABASE_URL);
  CFG.SUPABASE_ANON_KEY = limpo(CFG.CHAVE_PUBLICA_SUPABASE) || limpo(CFG.SUPABASE_ANON_KEY);
  CFG.SUPABASE_URL = CFG.SUPABASE_URL.replace(/\/(rest\/v1\/?)?$/, '');
  const MODO = CFG.SUPABASE_URL && CFG.SUPABASE_ANON_KEY ? 'supabase' : 'demo';
  if (MODO === 'demo' && (limpo(CFG.ENDERECO_SUPABASE) || limpo(CFG.CHAVE_PUBLICA_SUPABASE))) {
    console.warn('config.js: preencha os DOIS campos (endereço e chave) para sair do modo demonstração.');
  }
  const base = location.href.replace(/[^/]*([?#].*)?$/, '');

  // --------------------------------------------------------------- Supabase
  function criarSupabase() {
    const sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_ANON_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });

    // Lê todas as linhas em páginas de 1.000. A ordenação por uma chave única é
    // OBRIGATÓRIA: sem ela o banco pode devolver linhas repetidas ou pular linhas
    // entre uma página e outra (correção da atualização 3).
    async function todas(tabela, colunas = '*', ordem) {
      const out = []; const passo = 1000;
      const ordens = Array.isArray(ordem) ? ordem : [ordem];
      if (!ordem) throw new Error('Leitura paginada de "' + tabela + '" sem ordenação.');
      for (let de = 0; ; de += passo) {
        let q = sb.from(tabela).select(colunas).range(de, de + passo - 1);
        for (const o of ordens) q = q.order(o, { ascending: true });
        const { data, error } = await q;
        if (error) throw error;
        out.push(...data);
        if (data.length < passo) break;
      }
      return out;
    }
    const ok = ({ data, error }) => { if (error) throw error; return data; };

    return {
      sb,
      async entrar(email, senha) {
        const { error } = await sb.auth.signInWithPassword({ email: email.trim().toLowerCase(), password: senha });
        if (error) {
          if (/confirm/i.test(error.message)) throw new Error('Seu e-mail ainda não foi confirmado. Abra o link enviado no primeiro acesso.');
          throw new Error('E-mail ou senha inválidos.');
        }
      },
      async sair() { await sb.auth.signOut(); },
      async sessao() { const { data } = await sb.auth.getSession(); return data.session ? { email: data.session.user.email } : null; },
      async emailAutorizado(email) { return ok(await sb.rpc('email_autorizado', { p_email: email })); },
      async ativarAcesso(email, codigo, senha) { return ok(await sb.rpc('ativar_acesso', { p_email: email.trim().toLowerCase(), p_codigo: codigo, p_senha: senha })); },
      async gerarCodigoAcesso(email) { return ok(await sb.rpc('gerar_codigo_acesso', { p_email: email })); },
      async codigosPendentes() { const { data, error } = await sb.rpc('codigos_pendentes'); if (error) return []; return data || []; },
      async primeiroAcesso(email, senha) {
        const { data, error } = await sb.auth.signUp({ email: email.trim().toLowerCase(), password: senha, options: { emailRedirectTo: base + 'index.html?confirmado=1' } });
        if (error) {
          if (/registered|exists/i.test(error.message)) return { status: 'existente' };
          if (/autorizado|database error/i.test(error.message)) throw new Error('Este e-mail não está autorizado a acessar a plataforma.');
          throw error;
        }
        if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) return { status: 'existente' };
        return { status: data.session ? 'ok' : 'confirmar' };
      },
      async esqueciSenha(email) {
        const { error } = await sb.auth.resetPasswordForEmail(email.trim().toLowerCase(), { redirectTo: base + 'redefinir-senha.html' });
        if (error) throw error;
      },
      async prepararRedefinicao() {
        // O link do e-mail cria uma sessão temporária de recuperação
        for (let i = 0; i < 20; i++) {
          const { data } = await sb.auth.getSession();
          if (data.session) return true;
          await new Promise((r) => setTimeout(r, 250));
        }
        return false;
      },
      async redefinirSenha(senha) { const { error } = await sb.auth.updateUser({ password: senha }); if (error) throw error; },
      async perfil() { return ok(await sb.rpc('meu_perfil')); },
      async ocorrencias() { return todas('ocorrencias', 'chave,id_folha,folha,id_contratado,nome,data,competencia,categoria,evento,justificativa,justificativa_descrita,horas', 'chave'); },
      async horasMensal() { return todas('vw_horas_mensal', '*', ['id_folha', 'id_contratado', 'competencia']); },
      async uts() { return todas('uts', '*', 'id_folha'); },
      async usuarios() { return ok(await sb.from('usuarios').select('*').order('perfil').order('nome')); },
      async usuarioUts() { return todas('usuario_uts', '*', ['email', 'id_folha']); },
      async importacoes() { return ok(await sb.from('importacoes').select('*').order('importado_em', { ascending: false }).limit(200)); },
      async criarImportacao(meta) { return ok(await sb.from('importacoes').insert(meta).select('id').single()).id; },
      async importarOcorrencias(id, linhas) { return ok(await sb.rpc('importar_ocorrencias', { p_importacao: id, p_linhas: linhas })); },
      async importarHoras(id, linhas) { return ok(await sb.rpc('importar_horas', { p_importacao: id, p_linhas: linhas })); },
      async importarUTs(linhas) { return ok(await sb.rpc('importar_uts', { p_linhas: linhas })); },
      async salvarUsuario(u, novo) {
        const reg = { email: u.email.toLowerCase(), nome: u.nome, perfil: u.perfil, acesso_geral: !!u.acesso_geral, ativo: !!u.ativo, aliases: u.aliases || [], gestor_planos: !u.adm_ut && (!!u.gestor_planos || !!u.geop), geop: !!u.geop && !u.adm_ut, adm_ut: !!u.adm_ut && u.perfil === 'usuario' && !u.acesso_geral };
        if (novo) ok(await sb.from('usuarios').insert(reg)); else ok(await sb.from('usuarios').update(reg).eq('email', reg.email));
      },
      async definirAcessoUT(email, id_folha, ativo) {
        ok(await sb.from('usuario_uts').upsert({ email, id_folha, ativo, origem: 'manual', atualizado_em: new Date().toISOString() }, { onConflict: 'email,id_folha' }));
      },
      async recalcularAcessos() { return ok(await sb.rpc('recalcular_acessos')); },
      async registrarDuvida(pergunta, resposta, fonte) {
        const s = await this.sessao();
        await sb.from('duvidas').insert({ email: s.email.toLowerCase(), pergunta, resposta, fonte });
      },
      async duvidas() { return ok(await sb.from('duvidas').select('*').order('criado_em', { ascending: false }).limit(300)); },
      async perguntarIA(pergunta, contexto) {
        const { data, error } = await sb.functions.invoke('assistente', { body: { pergunta, contexto } });
        if (error) throw error;
        if (!data || !data.resposta) throw new Error('Sem resposta');
        return data.resposta;
      },
      // ---------- carteiras (filtro por usuário) e plano de ação
      async carteiras() {
        const [us, uu] = await Promise.all([
          ok(await sb.from('usuarios').select('*').eq('perfil', 'usuario').eq('ativo', true).order('nome')),
          todas('usuario_uts', 'email,id_folha,ativo', ['email', 'id_folha'])
        ]);
        return us.map((u) => ({ ...u, folhas: uu.filter((v) => v.email === u.email && v.ativo).map((v) => Number(v.id_folha)) }));
      },
      async planos() {
        const d = ok(await sb.from('planos_acao').select('*, atividades:plano_atividades(*), registros:plano_registros(*)').order('criado_em', { ascending: false }));
        for (const p of d) { p.atividades.sort((a, b) => a.ordem - b.ordem); p.registros.sort((a, b) => a.id - b.id); p.id_folhas = (p.id_folhas || []).map(Number); }
        return d;
      },
      async criarPlano(p) { return ok(await sb.rpc('criar_plano', { p })); },
      async adicionarAtividade(plano, desc, urg, prazo) { return ok(await sb.rpc('adicionar_atividade', { p_plano: plano, p_desc: desc, p_urg: urg, p_prazo: prazo })); },
      async editarAtividade(id, desc, urg, prazo, motivo) { return ok(await sb.rpc('editar_atividade', { p_id: id, p_desc: desc, p_urg: urg, p_prazo: prazo, p_motivo: motivo || null })); },
      async atualizarAtividade(id, status, comentario) { return ok(await sb.rpc('atualizar_atividade', { p_id: id, p_status: status, p_comentario: comentario || null })); },
      async alterarStatusPlano(id, status, comentario) { return ok(await sb.rpc('alterar_status_plano', { p_plano: id, p_status: status, p_comentario: comentario || null })); },
      async comentarPlano(id, texto) { return ok(await sb.rpc('comentar_plano', { p_plano: id, p_texto: texto })); },
      async registrarNotificacao(id, para, meio) { return ok(await sb.rpc('registrar_notificacao', { p_plano: id, p_para: para, p_meio: meio })); },
      // ---------- medidas disciplinares (atualização 6)
      async medidas() {
        const [n, d, b, r] = await Promise.all([todas('medidas_notificacoes', '*', 'id'), todas('medidas_documentos', '*', 'id'), todas('medidas_biblioteca', '*', 'id'), todas('medidas_registros', '*', 'id')]);
        return { n, d, b, r };
      },
      async gerarMedidas(comp) { return ok(await sb.rpc('gerar_medidas', { p_competencia: comp || null })); },
      async registrarMedida(id, aplicada, data, medida, dias, obs) { return ok(await sb.rpc('registrar_medida', { p_id: id, p_aplicada: aplicada, p_data: data || null, p_medida: medida || null, p_dias: dias ? +dias : null, p_obs: obs || null })); },
      async enviarArquivoMedida(n, arquivo) {
        const limpo = U.norm(arquivo.name).replace(/[^a-z0-9.\-_]+/g, '-').slice(-80);
        const caminho = `${n.id_folha}/${n.id}/${Date.now()}-${limpo}`;
        const { error } = await sb.storage.from('medidas').upload(caminho, arquivo, { contentType: arquivo.type || 'application/octet-stream', upsert: false });
        if (error) throw new Error('Falha ao enviar o arquivo: ' + error.message);
        return caminho;
      },
      async registrarDocumentoMedida(id, caminho, arquivo, leitura, confirmado) { return ok(await sb.rpc('registrar_documento_medida', { p_id: id, p_caminho: caminho, p_nome: arquivo.name, p_tipo: arquivo.type || null, p_tamanho: arquivo.size, p_leitura: leitura, p_confirmado: !!confirmado })); },
      async urlDocumento(caminho) { const { data, error } = await sb.storage.from('medidas').createSignedUrl(caminho, 600); if (error) throw error; return data.signedUrl; },
      async confirmarMedidaManual(id, doc, motivo) { return ok(await sb.rpc('confirmar_medida_manual', { p_id: id, p_doc: doc, p_motivo: motivo })); },
      async comentarMedida(id, texto) { return ok(await sb.rpc('comentar_medida', { p_id: id, p_texto: texto })); },
      async registrarMedidaMatriz(id, aplicada, data, ocorrencia, medida, absenteismo, obs, justSevera, treinamento, justEmissao, motivoDoc, cidade) {
        return ok(await sb.rpc('registrar_medida_matriz', { p_id: id, p_aplicada: aplicada, p_data: data || null, p_ocorrencia: ocorrencia || null, p_medida: medida || null,
          p_absenteismo: absenteismo, p_obs: obs || null, p_justificativa_severa: justSevera || null, p_treinamento: treinamento == null ? null : !!treinamento,
          p_justificativa_emissao: justEmissao || null, p_motivo_documento: motivoDoc || null, p_cidade: cidade || null }));
      },
      async medidaDadosDocumento(id) { return ok(await sb.rpc('medida_dados_documento', { p_id: id })); },
      async emitirMedida(id, caminho, dataEmissao, cidade, inicio, retorno) {
        return ok(await sb.rpc('emitir_medida', { p_id: id, p_caminho: caminho, p_data_emissao: dataEmissao, p_cidade: cidade || null, p_inicio: inicio || null, p_retorno: retorno || null }));
      },
      async confirmarEnvioSupervisao(id) { return ok(await sb.rpc('confirmar_envio_supervisao', { p_id: id })); },
      async registrarChamadoJuridico(id, numero) { return ok(await sb.rpc('registrar_chamado_juridico', { p_id: id, p_numero: numero })); },
      async registrarDecisaoJC(id, aprovada, data, obs) { return ok(await sb.rpc('registrar_decisao_jc', { p_id: id, p_aprovada: aprovada, p_data: data || null, p_obs: obs || null })); },
      async avisarMedidas() { return { enviados: ok(await sb.rpc('enfileirar_avisos_novas')) }; },
      async emailTeste(para) { return ok(await sb.rpc('enfileirar_email_teste', { p_para: para })); },
      async enviarConvites(emails) { return ok(await sb.rpc('enviar_convites', { p_emails: emails })); },
      async registrarMedidaOutros(x) { return ok(await sb.rpc('registrar_medida_outros', { p: x })); },
      async finalizarImportacao(id, uts) { return ok(await sb.rpc('finalizar_importacao', { p_importacao: id, p_uts: uts })); },
      async relacaoIniciar() { return ok(await sb.rpc('relacao_colaboradores_iniciar')); },
      async relacaoLote(carga, linhas) { return ok(await sb.rpc('relacao_colaboradores_lote', { p_carga: carga, p: linhas })); },
      async relacaoFinalizar(carga) { return ok(await sb.rpc('relacao_colaboradores_finalizar', { p_carga: carga })); },
      async relacaoStatus() { return ok(await sb.rpc('relacao_colaboradores_status')); },
      async cobrancaDesde() { const { data, error } = await sb.rpc('cobranca_desde'); if (error) return null; return data ? String(data).slice(0, 10) : null; },
      async definirCobrancaDesde(d) { return ok(await sb.rpc('definir_cobranca_desde', { p_data: d })); },
      async lerDocumentoIA(caminho, ctx) { const { data, error } = await sb.functions.invoke('ler-documento', { body: { caminho, ...ctx } }); if (error) throw error; return data; },
      async excluirUsuario(email, motivo) { return ok(await sb.rpc('excluir_usuario', { p_email: email, p_motivo: motivo || null })); },
      async statusContas() { const { data, error } = await sb.rpc('status_contas'); if (error) { console.warn('status_contas indisponível', error); return []; } return data || []; },
      async confirmarEmail(email) { return ok(await sb.rpc('confirmar_email_usuario', { p_email: email })); },
      async complementarOcorrencias(id, linhas) { return ok(await sb.rpc('complementar_ocorrencias', { p_importacao: id, p_linhas: linhas })); },
      async complementarHoras(id, linhas) { return ok(await sb.rpc('complementar_horas', { p_importacao: id, p_linhas: linhas })); },
      async importarAtestados(id, linhas) { return ok(await sb.rpc('importar_atestados', { p_importacao: id, p_linhas: linhas })); },
      async atestados() { return todas('atestados_med', 'chave,cpf,paciente,id_folha,nome_ut,data_envio,data_consulta,data_termino,status,cid,medico,crm,dias_afastamento,tipo_documento,auditoria,verificado_por,data_verificacao,qtd_envios,atualizado_em', 'chave'); },
      async tratativas() { return todas('atestado_tratativas', '*', 'id'); },
      async registrarTratativa(tipo, referencia, id_folha, protocolo, texto) { return ok(await sb.rpc('registrar_tratativa', { p_tipo: tipo, p_referencia: referencia, p_folha: id_folha, p_protocolo: protocolo || null, p_texto: texto || null })); },
      async notificar(plano_id, tipo, mensagem) {
        const { data, error } = await sb.functions.invoke('notificar', { body: { plano_id, tipo, mensagem: mensagem || null } });
        if (error || !data || !data.enviado) throw new Error((data && data.erro) || (error && error.message) || 'Envio automático indisponível');
        return data;
      }
    };
  }

  // ------------------------------------------------------ Modo demonstração
  function criarDemo() {
    const CHAVE = 'gam_demo_v1';
    const SESS = 'gam_demo_sessao';
    let st = null;
    function carregar() {
      if (st) return st;
      try { st = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { st = null; }
      if (!st) {
        const S = window.SEED;
        st = { usuarios: S.usuarios, uts: S.uts, usuario_uts: [], contas: {}, importacoes: [], ocorrencias: {}, historico: [], horas: {}, nomes: {}, folhas: {}, duvidas: [] };
        recalc(st);
        salvar();
      }
      // atualização 5: associação coordenador → GEOP
      if (!st.geopOk) {
        const geops = st.usuarios.filter((u) => u.acesso_geral && u.perfil === 'usuario');
        for (const u of st.usuarios) {
          if (u.acesso_geral || u.perfil !== 'usuario' || u.geop_email) continue;
          const cont = {};
          for (const v of st.usuario_uts.filter((x) => x.email === u.email && x.ativo)) {
            const t = st.uts.find((x) => x.id_folha === v.id_folha); const g = t && geops.find((gu) => (gu.aliases || []).includes(String(t.geop || '').toUpperCase().trim()));
            if (g) cont[g.email] = (cont[g.email] || 0) + 1;
          }
          const melhor = Object.entries(cont).sort((a, b) => b[1] - a[1])[0]; if (melhor) u.geop_email = melhor[0];
        }
        st.geopOk = true; try { localStorage.setItem(CHAVE, JSON.stringify(st)); } catch (e) { /* ignora */ }
      }
      // atualização 6: GEOP por carteira e planilha de UTs de dez/2026
      if (!st.v6) {
        for (const u of st.usuarios) if (u.perfil === 'usuario' && (u.acesso_geral || ['celio.neves@manserv.com.br', 'tarso.lima@manserv.com.br'].includes(u.email)) && !u.geop) { u.geop = true; u.acesso_geral = false; u.gestor_planos = true; }
        for (const t of st.uts) if ([70599002, 70430003, 70430004, 70430005].includes(t.id_folha) && ['', 'EVALDO PIMENTA'].includes(t.coordenador || '')) t.coordenador = 'HUGO MARTINS';
        if (!st.uts.find((t) => t.id_folha === 70669003)) st.uts.push({ id_folha: 70669003, codigo_ut: '5070669003', nome: 'FERROPORT-LIMP.PRED-MS-RIO DE JANEIRO', coligada: 'LSI ADMINISTRACAO E SERVICOS S/A', status: 'ATIVA', geop: 'CELIO HOTZ', coordenador: 'JACKSON BARROS', supervisor: 'CAROLINA SOBRAL', administrativo: 'ERICK RODRIGUES' });
        recalc(st);
        st.med = st.med || { n: [], d: [], b: [], r: [], arq: {}, seq: { n: 0, d: 0, b: 0, r: 0 } };
        st.v6 = true; try { localStorage.setItem(CHAVE, JSON.stringify(st)); } catch (e) { /* ignora */ }
      }
      // atualização 7: novos usuários autorizados
      if (!st.v7) {
        const novos = [{ email: 'thamiris.andrade@manserv.com.br', nome: 'Thamiris Andrade', perfil: 'usuario', acesso_geral: false, ativo: true, aliases: [] },
          { email: 'rayssa.lourenco@manserv.com.br', nome: 'Rayssa Lourenço', perfil: 'usuario', acesso_geral: false, ativo: true, aliases: [] }];
        for (const u of novos) if (!st.usuarios.find((x) => x.email === u.email)) st.usuarios.push(u);
        for (const f of [70793000, 70793001, 70764000]) if (!st.usuario_uts.find((x) => x.email === 'rayssa.lourenco@manserv.com.br' && x.id_folha === f)) st.usuario_uts.push({ email: 'rayssa.lourenco@manserv.com.br', id_folha: f, ativo: true, origem: 'manual' });
        st.v7 = true; try { localStorage.setItem(CHAVE, JSON.stringify(st)); } catch (e) { /* ignora */ }
      }
      // atualização 9: Adm UT (coluna ADMINISTRATIVO da planilha de UTs)
      if (!st.v9) {
        const adms = [['mayara.s.fernandes@manserv.com.br', 'Mayara Fernandes'], ['patrick.azeredo@manserv.com.br', 'Patrick Azeredo'], ['gabriele.nunes@manserv.com.br', 'Gabriele Nunes'], ['lohanna.gomes@manserv.com.br', 'Lohanna Gomes']];
        for (const [email, nome] of adms) if (!st.usuarios.find((x) => x.email === email)) st.usuarios.push({ email, nome, perfil: 'usuario', acesso_geral: false, ativo: true, aliases: [nome.toUpperCase()], adm_ut: true, geop: false, gestor_planos: false });
        const r = st.usuarios.find((x) => x.email === 'rayssa.lourenco@manserv.com.br'); if (r) { r.adm_ut = true; r.aliases = ['RAYSSA LOURENCO']; }
        recalc(st);
        st.v9 = true; try { localStorage.setItem(CHAVE, JSON.stringify(st)); } catch (e) { /* ignora */ }
      }
      // atualização 2: plano de ação
      if (!st.planos) {
        st.planos = []; st.seq = { plano: 0, ativ: 0, reg: 0 };
        for (const u of st.usuarios) if (u.gestor_planos === undefined) u.gestor_planos = ['celio.neves@manserv.com.br', 'tarso.lima@manserv.com.br'].includes(u.email);
        salvar();
      }
      return st;
    }
    function salvar() {
      try { localStorage.setItem(CHAVE, JSON.stringify(st)); }
      catch (e) { throw new Error('O armazenamento do navegador está cheio (modo demonstração). Configure o Supabase para uso real.'); }
    }
    function recalc(s) {
      let n = 0;
      for (const u of s.usuarios) {
        if (u.acesso_geral || u.perfil !== 'usuario') continue;
        for (const t of s.uts) {
          const g = String(t.geop || '').toUpperCase().trim(), c = String(t.coordenador || '').toUpperCase().trim(), a = String(t.administrativo || '').toUpperCase().trim();
          const al = u.aliases || [];
          if (u.adm_ut ? al.includes(a) : (al.includes(g) || al.includes(c))) {
            if (!s.usuario_uts.find((x) => x.email === u.email && x.id_folha === t.id_folha)) { s.usuario_uts.push({ email: u.email, id_folha: t.id_folha, ativo: true, origem: 'planilha' }); n++; }
          }
        }
      }
      return n;
    }
    const sessao = () => { try { return JSON.parse(sessionStorage.getItem(SESS)); } catch (e) { return null; } };
    const eu = () => { const s = sessao(); return s && carregar().usuarios.find((u) => u.email === s.email && u.ativo); };
    const ehAdmin = () => { const u = eu(); return !!(u && u.perfil === 'admin'); };
    const geral = () => { const u = eu(); return !!(u && (u.perfil === 'admin' || u.acesso_geral)); };
    const visiveis = () => {
      const u = eu(); if (!u) return new Set();
      if (geral()) return null; // null = todas
      return new Set(carregar().usuario_uts.filter((x) => x.email === u.email && x.ativo).map((x) => x.id_folha));
    };
    const exigeAdmin = () => { if (!ehAdmin()) throw new Error('Apenas administradores podem realizar alterações.'); };
    const garantirUT = (id, nome) => { const s = carregar(); if (!s.uts.find((t) => t.id_folha === id)) s.uts.push({ id_folha: id, nome: nome || 'UT ' + id, status: 'NÃO MAPEADA' }); };
    const maisLongo = (a, b) => (String(b || '').length > String(a || '').length ? b : a);
    const gestor = () => { const u = eu(); return !!(u && !u.adm_ut && (u.perfil === 'admin' || u.gestor_planos || u.geop)); };
    const ehGeop = () => { const u = eu(); return !!(u && u.perfil === 'usuario' && u.geop); };
    // usuários com vínculo nas UTs da carteira do GEOP
    const visiveisUsuarios = () => { const v = visiveis(); if (!v) return null; if (!ehGeop()) return new Set([eu().email]); return new Set(carregar().usuario_uts.filter((x) => x.ativo && v.has(x.id_folha)).map((x) => x.email)); };
    const plano = (id) => { const p = carregar().planos.find((x) => x.id === Number(id)); if (!p) throw new Error('Plano não encontrado.'); return p; };
    const ativ = (id) => { for (const p of carregar().planos) { const a = p.atividades.find((x) => x.id === Number(id)); if (a) return { p, a }; } throw new Error('Atividade não encontrada.'); };
    const validarAtiv = (d, u, pz) => {
      if (!String(d || '').trim()) throw new Error('Descreva a atividade.');
      if (!['Baixa', 'Média', 'Alta', 'Crítica'].includes(u)) throw new Error('Urgência inválida: ' + u);
      if (!pz) throw new Error('Informe o prazo da atividade.');
    };
    // medidas disciplinares (demo)
    const MED_ABERTOS = ['Aberta', 'Aguardando documento', 'Documento divergente'];  // 'Aguardando emissão' não recebe faltas novas
    const maiorSeq = (ds) => { let m = 0, q = 0, ant = null; for (const d of [...ds].sort()) { q = ant && (new Date(d) - new Date(ant)) / 864e5 <= 3 ? q + 1 : 1; m = Math.max(m, q); ant = d; } return m; };
    const medidaSugerida = (f, ant, seq) => {
      if (seq >= 10) return { medida: 'Convocação formal de retorno (indício de abandono)', fundamento: `${seq} faltas seguidas. Enviar convocação formal de retorno com comprovante de recebimento. Persistindo a ausência, avaliar com o RH a justa causa por abandono de emprego (CLT, art. 482, "i"; Súmula 32 do TST).` };
      const n = ant + (f >= 3 ? 2 : f === 2 ? 1 : 0);
      return { medida: ['Advertência escrita', ant > 0 ? 'Advertência escrita (reincidência)' : 'Advertência escrita (faltas repetidas)', 'Suspensão de 1 dia', 'Suspensão de 3 dias', 'Suspensão de 5 dias'][Math.min(n, 4)],
        fundamento: `${f} falta(s) injustificada(s) na competência${ant > 0 ? ` e ${ant} medida(s) aplicada(s) nos últimos 12 meses` : ''}. Aplicação gradual e imediata da medida, proporcional à falta e à reincidência; a suspensão não pode passar de 30 dias (CLT, art. 474).${n >= 4 ? ' Reincidência elevada: avaliar com o RH/Jurídico a justa causa por desídia (CLT, art. 482, "e").' : ''}` };
    };
    const medReg = (n, tipo, texto) => { const s = carregar(); const u = eu(); s.med.r.push({ id: ++s.med.seq.r, notificacao_id: n.id, id_folha: n.id_folha, tipo, texto, autor_email: u ? u.email : null, autor_nome: u ? u.nome : 'Sistema', criado_em: new Date().toISOString() }); };
    const medTratar = (id) => {
      const s = carregar(); const n = s.med.n.find((x) => x.id === +id); if (!n) throw new Error('Notificação não encontrada.');
      const v = visiveis(); if (!(ehAdmin() || ((!v || v.has(n.id_folha)) && !ehGeop()))) throw new Error('Somente o coordenador da UT (ou um administrador) registra a medida.');
      if (['Concluída', 'Não aplicada', 'Coberta por atestado', 'Falta abonada'].includes(n.status)) throw new Error('Esta notificação já foi finalizada.');
      return n;
    };
    const medBib = (n, d, origem) => {
      const s = carregar(); if (s.med.b.find((b) => b.notificacao_id === n.id)) return;
      s.med.b.push({ id: ++s.med.seq.b, id_contratado: n.id_contratado, nome: n.nome, id_folha: n.id_folha, folha: n.folha, notificacao_id: n.id, documento_id: d.id, medida: n.medida_aplicada, dias_suspensao: n.dias_suspensao, data_aplicacao: n.data_aplicacao, competencia: n.competencia, qtd_faltas: n.qtd_faltas, caminho: d.caminho, origem, registrado_por: eu().email, registrado_em: new Date().toISOString() });
      const b = s.med.b[s.med.b.length - 1]; Object.assign(b, { ocorrencia: n.ocorrencia || null, medida_letra: n.medida_letra || null, absenteismo: n.absenteismo == null ? null : n.absenteismo, tipo: n.tipo || 'falta', motivo_fundamentacao: n.motivo_fundamentacao || null, motivo_conduta: n.motivo_conduta || null,
        justificativa_emissao: n.justificativa_emissao || null, decidido_por: n.decidido_por || null, suspensao_inicio: n.suspensao_inicio || null, suspensao_retorno: n.suspensao_retorno || null });
      n.status = 'Concluída'; n.concluido_em = new Date().toISOString();
      if (['C', 'D', 'T2'].includes(n.medida_letra) && !n.juridico_status) { n.juridico_status = 'Chamado pendente'; medReg(n, 'juridico', 'Marco para avaliação de justa causa: abrir chamado no Jurídico.'); }
    };
    const reg = (p, aid, tipo, texto) => { const s = carregar(); const u = eu(); const agora = new Date().toISOString(); p.registros.push({ id: ++s.seq.reg, plano_id: p.id, atividade_id: aid, autor_email: u.email, autor_nome: u.nome, tipo, texto, criado_em: agora }); p.atualizado_em = agora; };

    return {
      async entrar(email, senha) {
        email = email.trim().toLowerCase();
        const s = carregar();
        const conta = s.contas[email];
        if (!conta || conta.hash !== await U.sha256(email + '|' + senha)) throw new Error('E-mail ou senha inválidos.');
        if (!s.usuarios.find((u) => u.email === email && u.ativo)) throw new Error('Usuário inativo.');
        sessionStorage.setItem(SESS, JSON.stringify({ email }));
      },
      async sair() { sessionStorage.removeItem(SESS); },
      async sessao() { return sessao(); },
      async emailAutorizado(email) { return !!carregar().usuarios.find((u) => u.email === email.trim().toLowerCase() && u.ativo); },
      async ativarAcesso(email, codigo, senha) {
        email = email.trim().toLowerCase(); const s = carregar(); s.codigos = s.codigos || {};
        if (!s.usuarios.find((u) => u.email === email && u.ativo)) return 'nao_autorizado';
        const c = s.codigos[email]; if (!c || c.usado) return 'sem_codigo';
        if (c.tentativas >= 5) return 'codigo_bloqueado';
        if (c.expira < new Date().toISOString()) return 'codigo_expirado';
        if (c.hash !== await U.sha256(String(codigo).toUpperCase().replace(/[^A-Z0-9]/g, ''))) { c.tentativas++; salvar(); return 'codigo_invalido'; }
        if (!U.senhaValida(senha)) return 'senha_fraca';
        s.contas[email] = { hash: await U.sha256(email + '|' + senha), criado: new Date().toISOString() }; c.usado = true; salvar();
        return 'ok';
      },
      async gerarCodigoAcesso(email) {
        exigeAdmin(); const s = carregar(); s.codigos = s.codigos || {};
        if (!s.usuarios.find((u) => u.email === email && u.ativo)) throw new Error('Usuário não cadastrado ou inativo.');
        const alf = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; const b = crypto.getRandomValues(new Uint8Array(8)); const cod = [...b].map((x) => alf[x % 32]).join('');
        s.codigos[email] = { hash: await U.sha256(cod), expira: new Date(Date.now() + 7 * 864e5).toISOString(), tentativas: 0, usado: false }; salvar();
        return cod.slice(0, 4) + '-' + cod.slice(4);
      },
      async codigosPendentes() { const s = carregar(); return Object.entries(s.codigos || {}).map(([email, c]) => ({ email, expira_em: c.expira, usado_em: c.usado ? 'x' : null })); },
      async primeiroAcesso(email, senha) {
        email = email.trim().toLowerCase();
        const s = carregar();
        if (!s.usuarios.find((u) => u.email === email && u.ativo)) throw new Error('Este e-mail não está autorizado a acessar a plataforma.');
        if (s.contas[email]) return { status: 'existente' };
        s.contas[email] = { hash: await U.sha256(email + '|' + senha), criado: new Date().toISOString() };
        salvar();
        return { status: 'ok' };
      },
      async esqueciSenha(email) {
        email = email.trim().toLowerCase();
        sessionStorage.setItem('gam_demo_recuperacao', email);
      },
      async prepararRedefinicao() { return !!sessionStorage.getItem('gam_demo_recuperacao'); },
      async redefinirSenha(senha) {
        const email = sessionStorage.getItem('gam_demo_recuperacao');
        const s = carregar();
        if (!email || !s.usuarios.find((u) => u.email === email)) throw new Error('Link de recuperação inválido.');
        s.contas[email] = { hash: await U.sha256(email + '|' + senha), criado: new Date().toISOString() };
        salvar(); sessionStorage.removeItem('gam_demo_recuperacao');
      },
      async perfil() { const u = eu(); return u ? { email: u.email, nome: u.nome, perfil: u.perfil, acesso_geral: u.acesso_geral, ativo: u.ativo, gestor_planos: !u.adm_ut && (!!u.gestor_planos || u.perfil === 'admin' || !!u.geop), geop: !!u.geop, adm_ut: !!u.adm_ut } : null; },
      async ocorrencias() {
        const v = visiveis(); const s = carregar();
        return Object.values(s.ocorrencias).filter((o) => !v || v.has(o.id_folha));
      },
      async horasMensal() {
        const v = visiveis(); const s = carregar(); const ag = {};
        for (const [k, val] of Object.entries(s.horas)) {
          const [f, c, d] = k.split('|'); const folha = +f;
          if (v && !v.has(folha)) continue;
          const comp = U.competencia(d); const key = f + '|' + c + '|' + comp;
          const a = ag[key] || (ag[key] = { id_folha: folha, id_contratado: +c, competencia: comp, folha: s.folhas[f], nome: s.nomes[c], horas_trabalhadas: 0, horas_efetivas: 0, dias: 0 });
          a.horas_trabalhadas += val[0]; a.horas_efetivas += val[1]; a.dias++;
        }
        return Object.values(ag);
      },
      async uts() { const v = visiveis(); return carregar().uts.filter((t) => !v || v.has(t.id_folha)); },
      async usuarios() { exigeAdmin(); return carregar().usuarios; },
      async usuarioUts() { exigeAdmin(); return carregar().usuario_uts; },
      async importacoes() { return [...carregar().importacoes].reverse(); },
      async criarImportacao(meta) {
        exigeAdmin(); const s = carregar();
        const id = s.importacoes.length + 1;
        s.importacoes.push({ id, ...meta, inseridas: 0, atualizadas: 0, sem_alteracao: 0, importado_por: sessao().email, importado_em: new Date().toISOString() });
        salvar(); return id;
      },
      async importarOcorrencias(id, linhas) {
        exigeAdmin(); const s = carregar(); let ins = 0, upd = 0, same = 0;
        for (const r of linhas) {
          garantirUT(r.id_folha, r.folha);
          const o = s.ocorrencias[r.chave];
          if (!o) { s.ocorrencias[r.chave] = { ...r, competencia: U.competencia(r.data), importacao_id: id, versao: 1 }; ins++; continue; }
          const n = { categoria: r.categoria, evento: r.evento ?? o.evento, justificativa: r.justificativa || o.justificativa || null, justificativa_descrita: r.justificativa_descrita || o.justificativa_descrita || null, horas: r.horas ?? o.horas };
          if (n.categoria !== o.categoria || n.evento !== o.evento || n.justificativa !== o.justificativa || n.justificativa_descrita !== o.justificativa_descrita || Number(n.horas) !== Number(o.horas)) {
            s.historico.push({ chave: o.chave, dados_antes: { ...o }, alterado_por: sessao().email, alterado_em: new Date().toISOString() });
            Object.assign(o, n, { nome: maisLongo(o.nome, r.nome), folha: maisLongo(o.folha, r.folha), importacao_id: id, versao: (o.versao || 1) + 1 });
            upd++;
          } else same++;
        }
        const imp = s.importacoes.find((i) => i.id === id); if (imp) { imp.inseridas += ins; imp.atualizadas += upd; imp.sem_alteracao += same; }
        salvar(); return { inseridas: ins, atualizadas: upd, sem_alteracao: same };
      },
      async importarHoras(id, linhas) {
        exigeAdmin(); const s = carregar(); let ins = 0, upd = 0;
        for (const r of linhas) {
          garantirUT(r.id_folha, r.folha);
          const k = r.id_folha + '|' + r.id_contratado + '|' + r.data;
          if (s.horas[k]) upd++; else ins++;
          s.horas[k] = [Math.round(r.horas_trabalhadas * 100) / 100, Math.round(r.horas_efetivas * 100) / 100];
          s.nomes[r.id_contratado] = maisLongo(s.nomes[r.id_contratado], r.nome);
          s.folhas[r.id_folha] = maisLongo(s.folhas[r.id_folha], r.folha);
        }
        const imp = s.importacoes.find((i) => i.id === id); if (imp) { imp.inseridas += ins; imp.atualizadas += upd; }
        salvar(); return { inseridas: ins, atualizadas: upd, sem_alteracao: 0 };
      },
      async importarUTs(linhas) {
        exigeAdmin(); const s = carregar(); let ins = 0, upd = 0;
        for (const r of linhas) {
          const t = s.uts.find((x) => x.id_folha === r.id_folha);
          if (t) { for (const [k, v] of Object.entries(r)) if (v !== null && v !== undefined && v !== '') t[k] = v; upd++; }
          else { s.uts.push({ ...r }); ins++; }
        }
        const n = recalc(s); salvar();
        return { inseridas: ins, atualizadas: upd, novos_vinculos: n };
      },
      async salvarUsuario(u, novo) {
        exigeAdmin(); const s = carregar(); const email = u.email.toLowerCase();
        const atual = s.usuarios.find((x) => x.email === email);
        if (novo && atual) throw new Error('Este e-mail já está cadastrado.');
        const reg = { email, nome: u.nome, perfil: u.perfil, acesso_geral: !!u.acesso_geral, ativo: !!u.ativo, aliases: u.aliases || [], gestor_planos: !u.adm_ut && (!!u.gestor_planos || !!u.geop), geop: !!u.geop && !u.adm_ut, adm_ut: !!u.adm_ut && u.perfil === 'usuario' && !u.acesso_geral };
        if (atual) Object.assign(atual, reg); else s.usuarios.push(reg);
        salvar();
      },
      async definirAcessoUT(email, id_folha, ativo) {
        exigeAdmin(); const s = carregar();
        const x = s.usuario_uts.find((y) => y.email === email && y.id_folha === id_folha);
        if (x) { x.ativo = ativo; x.origem = 'manual'; } else s.usuario_uts.push({ email, id_folha, ativo, origem: 'manual' });
        salvar();
      },
      async recalcularAcessos() { exigeAdmin(); const n = recalc(carregar()); salvar(); return n; },
      async registrarDuvida(pergunta, resposta, fonte) { const s = carregar(); s.duvidas.push({ id: s.duvidas.length + 1, email: sessao().email, pergunta, resposta, fonte, criado_em: new Date().toISOString() }); salvar(); },
      async duvidas() { const s = carregar(); const u = eu(); return [...s.duvidas].reverse().filter((d) => ehAdmin() || d.email === u.email); },
      async perguntarIA() { throw new Error('IA indisponível no modo demonstração'); },
      // ---------- carteiras e plano de ação (mesmas regras do banco)
      async carteiras() {
        if (!geral() && !ehGeop()) throw new Error('Sem permissão.');
        const s = carregar(); const v = visiveis(); const vu = visiveisUsuarios();
        return s.usuarios.filter((u) => u.perfil === 'usuario' && u.ativo && (!vu || vu.has(u.email))).sort((a, b) => a.nome.localeCompare(b.nome))
          .map((u) => ({ email: u.email, nome: u.nome, perfil: u.perfil, acesso_geral: u.acesso_geral, geop: !!u.geop, ativo: u.ativo, gestor_planos: !!u.gestor_planos, adm_ut: !!u.adm_ut, aliases: u.aliases || [],
            folhas: s.usuario_uts.filter((x) => x.email === u.email && x.ativo && (!v || v.has(x.id_folha))).map((x) => x.id_folha) }));
      },
      async planos() {
        const u = eu(); const s = carregar();
        const vu = visiveisUsuarios();
        return JSON.parse(JSON.stringify(s.planos.filter((p) => geral() || p.responsavel_email === u.email || p.criado_por === u.email || (gestor() && vu && vu.has(p.responsavel_email))))).reverse();
      },
      async criarPlano(p) {
        const s = carregar(); if (!gestor()) throw new Error('Apenas administradores e GEOPs podem criar planos de ação.');
        const resp = String(p.responsavel_email || '').toLowerCase();
        const ru = s.usuarios.find((x) => x.email === resp && x.ativo && x.perfil === 'usuario');
        if (!ru) throw new Error('Responsável inválido: o plano deve ser designado a um usuário ativo que não seja administrador.');
        if (resp === eu().email) throw new Error('Escolha outro responsável para o plano.');
        { const vu = visiveisUsuarios(); if (vu && !vu.has(resp)) throw new Error('O responsável precisa ser coordenador de uma UT da sua carteira.'); }
        if (!String(p.titulo || '').trim()) throw new Error('Informe o título do plano.');
        if (!(p.atividades || []).length) throw new Error('Inclua pelo menos uma atividade.');
        p.atividades.forEach((a) => validarAtiv(a.descricao, a.urgencia, a.prazo));
        const id = ++s.seq.plano; const agora = new Date().toISOString();
        const plano = { id, titulo: p.titulo.trim(), diagnostico: p.diagnostico || null, responsavel_email: resp, responsavel_nome: ru.nome, criado_por: eu().email, criado_por_nome: eu().nome,
          id_folhas: (p.id_folhas || []).map(Number), origem: p.origem || null, status: 'Aberto', criado_em: agora, atualizado_em: agora, atividades: [], registros: [] };
        p.atividades.forEach((a, i) => plano.atividades.push({ id: ++s.seq.ativ, plano_id: id, ordem: i + 1, descricao: a.descricao.trim(), urgencia: a.urgencia, prazo: a.prazo, status: 'Pendente', concluida_em: null, criado_em: agora }));
        s.planos.push(plano); reg(plano, null, 'criacao', `Plano criado e designado a ${ru.nome} com ${p.atividades.length} atividade(s).`); salvar(); return id;
      },
      async adicionarAtividade(pid, desc, urg, prazo) {
        if (!gestor()) throw new Error('Apenas administradores e GEOPs podem incluir atividades.');
        const p = plano(pid); if (['Concluído', 'Cancelado'].includes(p.status)) throw new Error('Reabra o plano antes de incluir atividades.');
        validarAtiv(desc, urg, prazo); const s = carregar();
        const a = { id: ++s.seq.ativ, plano_id: pid, ordem: p.atividades.length + 1, descricao: desc.trim(), urgencia: urg, prazo, status: 'Pendente', concluida_em: null, criado_em: new Date().toISOString() };
        p.atividades.push(a); if (p.status === 'Aguardando validação') p.status = 'Em andamento';
        reg(p, a.id, 'edicao', `Nova atividade: "${a.descricao}" · urgência ${urg} · prazo ${U.dataBR(prazo)}.`); salvar(); return a.id;
      },
      async editarAtividade(id, desc, urg, prazo, motivo) {
        if (!gestor()) throw new Error('Apenas administradores e GEOPs podem alterar urgência e prazo.');
        const { p, a } = ativ(id); validarAtiv(desc, urg, prazo); let m = '';
        if (a.urgencia !== urg) m += ` urgência ${a.urgencia} → ${urg};`;
        if (a.prazo !== prazo) m += ` prazo ${U.dataBR(a.prazo)} → ${U.dataBR(prazo)};`;
        if (a.descricao !== desc.trim()) m += ' descrição alterada;';
        if (!m) return;
        const antes = a.descricao; Object.assign(a, { descricao: desc.trim(), urgencia: urg, prazo });
        reg(p, id, 'edicao', `Atividade "${antes}":${m}${motivo && motivo.trim() ? ' Motivo: ' + motivo.trim() : ''}`); salvar();
      },
      async atualizarAtividade(id, status, coment) {
        const { p, a } = ativ(id); const u = eu();
        if (!(p.responsavel_email === u.email || gestor())) throw new Error('Somente o responsável pelo plano pode atualizar esta atividade.');
        if (['Concluído', 'Cancelado'].includes(p.status)) throw new Error('Este plano está encerrado.');
        if (status === 'Cancelada' && !gestor()) throw new Error('Somente o gestor pode cancelar uma atividade.');
        if (status === 'Concluída' && !String(coment || '').trim()) throw new Error('Descreva o que foi feito para concluir a atividade.');
        const ant = a.status; a.status = status; a.concluida_em = status === 'Concluída' ? new Date().toISOString() : null;
        reg(p, id, 'status', `Atividade "${a.descricao}": ${ant} → ${status}.${coment && coment.trim() ? ' ' + coment.trim() : ''}`);
        const abertas = p.atividades.filter((x) => ['Pendente', 'Em andamento'].includes(x.status)).length;
        const novo = abertas === 0 ? 'Aguardando validação' : (['Aberto', 'Aguardando validação'].includes(p.status) ? 'Em andamento' : p.status);
        if (novo !== p.status) { reg(p, null, 'status', `Plano: ${p.status} → ${novo}.`); p.status = novo; }
        salvar(); return p.status;
      },
      async alterarStatusPlano(pid, status, coment) {
        if (!gestor()) throw new Error('Apenas administradores e GEOPs podem encerrar ou reabrir planos.');
        const p = plano(pid); const ant = p.status; p.status = status;
        reg(p, null, 'status', `Plano: ${ant} → ${status}.${coment && coment.trim() ? ' ' + coment.trim() : ''}`); salvar();
      },
      async comentarPlano(pid, texto) {
        const p = plano(pid); if (!String(texto || '').trim()) throw new Error('Escreva o comentário.');
        if (!(gestor() || p.responsavel_email === eu().email)) throw new Error('Sem permissão para comentar neste plano.');
        reg(p, null, 'comentario', texto.trim()); salvar();
      },
      async registrarNotificacao(pid, para, meio) { const p = plano(pid); const d = carregar().usuarios.find((x) => x.email === para); reg(p, null, 'notificacao', `Notificação enviada para ${d ? d.nome : para} (${meio}).`); salvar(); },
      async notificar() { throw new Error('Envio automático indisponível no modo demonstração'); },
      // ---------- atualização 4: APDATA x SIG e Manserv Med
      async complementarOcorrencias(id, linhas) {
        exigeAdmin(); const s = carregar(); let ins = 0;
        for (const r of linhas) { garantirUT(r.id_folha, r.folha); if (s.ocorrencias[r.chave]) continue; s.ocorrencias[r.chave] = { ...r, competencia: U.competencia(r.data), importacao_id: id, versao: 1 }; ins++; }
        salvar(); return { inseridas: ins, atualizadas: 0, sem_alteracao: linhas.length - ins };
      },
      async complementarHoras(id, linhas) {
        exigeAdmin(); const s = carregar(); let ins = 0;
        for (const r of linhas) {
          garantirUT(r.id_folha, r.folha); const k = r.id_folha + '|' + r.id_contratado + '|' + r.data; if (s.horas[k]) continue;
          s.horas[k] = [r.horas_trabalhadas, r.horas_efetivas]; s.nomes[r.id_contratado] = maisLongo(s.nomes[r.id_contratado], r.nome); s.folhas[r.id_folha] = maisLongo(s.folhas[r.id_folha], r.folha); ins++;
        }
        salvar(); return { inseridas: ins, atualizadas: 0, sem_alteracao: linhas.length - ins };
      },
      async importarAtestados(id, linhas) {
        exigeAdmin(); const s = carregar(); s.atestados = s.atestados || {}; let ins = 0, upd = 0, same = 0;
        for (const r of linhas) {
          garantirUT(r.id_folha, r.nome_ut);
          const o = s.atestados[r.chave];
          if (!o) { s.atestados[r.chave] = { ...r, versao: 1, atualizado_em: new Date().toISOString() }; ins++; }
          else if (o.status !== r.status || o.cid !== r.cid || o.dias_afastamento !== r.dias_afastamento || o.qtd_envios !== r.qtd_envios) { Object.assign(o, r, { versao: o.versao + 1, atualizado_em: new Date().toISOString() }); upd++; }
          else same++;
        }
        salvar(); return { inseridas: ins, atualizadas: upd, sem_alteracao: same };
      },
      async atestados() { const v = visiveis(); return Object.values(carregar().atestados || {}).filter((a) => !v || v.has(a.id_folha)); },
      async tratativas() { const v = visiveis(); return (carregar().tratativas || []).filter((t) => !v || v.has(t.id_folha)); },
      async excluirUsuario(email, motivo) {
        exigeAdmin(); const s = carregar(); email = email.toLowerCase();
        if (email === eu().email) throw new Error('Você não pode excluir o seu próprio usuário.');
        const u = s.usuarios.find((x) => x.email === email); if (!u) throw new Error('Usuário não encontrado.');
        if (u.perfil === 'admin' && !s.usuarios.some((x) => x.perfil === 'admin' && x.ativo && x.email !== email)) throw new Error('Não é possível excluir o último administrador ativo.');
        s.excluidos = s.excluidos || [];
        s.excluidos.push({ email, dados: { ...u, uts: s.usuario_uts.filter((v) => v.email === email && v.ativo).map((v) => v.id_folha) }, motivo: motivo || null, excluido_por: eu().email, excluido_em: new Date().toISOString() });
        s.usuarios = s.usuarios.filter((x) => x.email !== email);
        s.usuario_uts = s.usuario_uts.filter((x) => x.email !== email);
        s.usuarios.forEach((x) => { if (x.geop_email === email) x.geop_email = null; });
        delete s.contas[email]; salvar();
        return { excluido: true, conta_login_removida: true };
      },
      async statusContas() { exigeAdmin(); const s = carregar(); return s.usuarios.map((u) => ({ email: u.email, cadastrado: !!s.contas[u.email], confirmado: !!s.contas[u.email], ultimo_acesso: null })); },
      async confirmarEmail() { return true; },
      // ---------- medidas disciplinares (mesmas regras do banco)
      async medidas() {
        const s = carregar(); const v = visiveis(); const M = s.med; const ve = (x) => !v || v.has(x.id_folha);
        return JSON.parse(JSON.stringify({ n: M.n.filter(ve), d: M.d.filter(ve), b: M.b.filter(ve), r: M.r.filter(ve) }));
      },
      async gerarMedidas(comp) {
        exigeAdmin(); const s = carregar(); const M = s.med; const grupos = {};
        for (const o of Object.values(s.ocorrencias)) {
          if (o.categoria !== 'Falta injustificada' || (comp && o.competencia !== comp)) continue;
          (grupos[o.id_contratado + '|' + o.competencia] = grupos[o.id_contratado + '|' + o.competencia] || []).push(o);
        }
        let novas = 0, atual = 0;
        for (const lista of Object.values(grupos)) {
          lista.sort((a, b) => (a.data < b.data ? 1 : -1));
          const idc = lista[0].id_contratado, cp = lista[0].competencia, id_folha = lista[0].id_folha, folha = lista[0].folha;
          const nome = lista.reduce((m, o) => (String(o.nome || '').length > String(m || '').length ? o.nome : m), '');
          const exist = M.n.filter((n) => n.id_contratado === idc && n.competencia === cp);
          const cob = new Set(exist.flatMap((n) => n.datas));
          const nov = [...new Set(lista.map((o) => o.data))].filter((d) => !cob.has(d)).sort();
          if (!nov.length) continue;
          const lim = (+cp.slice(0, 4) - 1) + cp.slice(4);
          const ant = M.b.filter((b) => b.id_contratado === idc && b.data_aplicacao >= lim && !/^Convoca/i.test(b.medida)).length;
          const resp = [...new Set(s.usuario_uts.filter((x) => x.id_folha === id_folha && x.ativo).map((x) => x.email))]
            .filter((e) => { const u = s.usuarios.find((y) => y.email === e); return u && u.ativo && u.perfil === 'usuario' && !u.geop && !u.acesso_geral; });
          const horasDe = (ds) => lista.filter((o) => ds.includes(o.data)).reduce((t, o) => t + (+o.horas || 0), 0);
          const aberta = exist.filter((n) => MED_ABERTOS.includes(n.status)).sort((a, b) => b.lote - a.lote)[0];
          if (aberta) {
            const ds = [...aberta.datas, ...nov].sort(); const sg = medidaSugerida(ds.length, aberta.anteriores, maiorSeq(ds));
            Object.assign(aberta, { datas: ds, qtd_faltas: ds.length, horas: horasDe(ds), medida_sugerida: sg.medida, fundamento: sg.fundamento, responsaveis: resp.length ? resp : aberta.responsaveis, atualizado_em: new Date().toISOString() });
            medReg(aberta, 'atualizacao', `${nov.length} falta(s) nova(s) incluída(s) após importação.`); atual++;
          } else {
            const sg = medidaSugerida(nov.length, ant, maiorSeq(nov)); const agora = new Date();
            const n = { id: ++M.seq.n, id_contratado: idc, nome, id_folha, folha, competencia: cp, lote: exist.reduce((m, x) => Math.max(m, x.lote), 0) + 1, datas: nov, qtd_faltas: nov.length, horas: horasDe(nov), anteriores: ant,
              medida_sugerida: sg.medida, fundamento: sg.fundamento, responsaveis: resp, status: 'Aberta', prazo: new Date(agora.getTime() + 7 * 864e5).toISOString().slice(0, 10), criado_em: agora.toISOString(), atualizado_em: agora.toISOString() };
            M.n.push(n); medReg(n, 'criacao', `Notificação gerada: ${nov.length} falta(s) injustificada(s).`); novas++;
          }
        }
        for (const n of M.n) if (MED_ABERTOS.includes(n.status) && !(n.responsaveis || []).length) {
          n.responsaveis = [...new Set(s.usuario_uts.filter((x) => x.id_folha === n.id_folha && x.ativo).map((x) => x.email))]
            .filter((e) => { const u = s.usuarios.find((y) => y.email === e); return u && u.ativo && u.perfil === 'usuario' && !u.geop && !u.acesso_geral; });
        }
        salvar(); return { novas, atualizadas: atual };
      },
      async registrarMedida(id, aplicada, data, medida, dias, obs) {
        const n = medTratar(id);
        if (aplicada) {
          if (!data) throw new Error('Informe a data em que a medida foi aplicada.');
          if (data > new Date().toISOString().slice(0, 10)) throw new Error('A data de aplicação não pode ser futura.');
          if (!String(medida || '').trim()) throw new Error('Informe qual medida foi aplicada.');
          if (/^Suspens/i.test(medida) && !(+dias >= 1 && +dias <= 30)) throw new Error('Informe os dias de suspensão (1 a 30, CLT art. 474).');
          Object.assign(n, { aplicada: true, data_aplicacao: data, medida_aplicada: medida.trim(), dias_suspensao: /^Suspens/i.test(medida) ? +dias : null, observacao: obs || null, status: 'Aguardando documento', atualizado_em: new Date().toISOString() });
          medReg(n, 'aplicada', `Medida informada: ${medida} em ${U.dataBR(data)}. Aguardando o documento assinado.`);
        } else {
          if (String(obs || '').trim().length < 10) throw new Error('Explique por que a medida não foi aplicada (ex.: falta abonada depois, colaborador desligado).');
          Object.assign(n, { aplicada: false, observacao: obs.trim(), status: 'Não aplicada', concluido_em: new Date().toISOString(), atualizado_em: new Date().toISOString() });
          medReg(n, 'nao_aplicada', 'Medida não aplicada: ' + obs.trim());
        }
        salvar(); return n.status;
      },
      async enviarArquivoMedida(n, arquivo) {
        const s = carregar(); medTratar(n.id);
        const caminho = `${n.id_folha}/${n.id}/${Date.now()}-${U.norm(arquivo.name).replace(/[^a-z0-9.\-_]+/g, '-')}`;
        if (arquivo.size <= 1.5e6) s.med.arq[caminho] = await new Promise((ok2) => { const r = new FileReader(); r.onload = () => ok2(r.result); r.readAsDataURL(arquivo); });
        salvar(); return caminho;
      },
      async registrarDocumentoMedida(id, caminho, arquivo, leitura, confirmado) {
        const s = carregar(); const n = medTratar(id); const M = s.med;
        if (!['Aguardando documento', 'Documento divergente'].includes(n.status)) throw new Error('Informe primeiro que a medida foi aplicada e a data.');
        const d = { id: ++M.seq.d, notificacao_id: n.id, id_folha: n.id_folha, caminho, nome_arquivo: arquivo.name, tipo: arquivo.type, tamanho: arquivo.size, leitura, confirmado: !!confirmado, enviado_por: eu().email, enviado_em: new Date().toISOString() };
        M.d.push(d);
        if (confirmado) { medReg(n, 'documento', `Documento "${arquivo.name}" lido e confirmado. Registro incluído na biblioteca do colaborador.`); medBib(n, d, 'leitura automática'); }
        else { n.status = 'Documento divergente'; medReg(n, 'documento', `Documento "${arquivo.name}" não confirmou a medida: ${(leitura && leitura.resumo) || ''}`); }
        salvar(); return n.status;
      },
      async urlDocumento(caminho) { const u = carregar().med.arq[caminho]; if (!u) throw new Error('No modo demonstração só ficam guardados arquivos de até 1,5 MB.'); return u; },
      async confirmarMedidaManual(id, doc, motivo) {
        exigeAdmin(); const s = carregar(); const n = s.med.n.find((x) => x.id === +id); const d = s.med.d.find((x) => x.id === +doc && x.notificacao_id === +id);
        if (String(motivo || '').trim().length < 10) throw new Error('Descreva o que foi conferido no documento.');
        if (!n || !d || n.status !== 'Documento divergente') throw new Error('Só é possível confirmar notificações com documento divergente.');
        d.confirmado = true; medReg(n, 'conferencia', 'Documento conferido e confirmado pela administração: ' + motivo.trim()); medBib(n, d, 'conferência manual'); salvar(); return 'Concluída';
      },
      async comentarMedida(id, texto) {
        const s = carregar(); const n = s.med.n.find((x) => x.id === +id); const v = visiveis();
        if (!n || (v && !v.has(n.id_folha))) throw new Error('Sem acesso a esta notificação.');
        if (!String(texto || '').trim()) throw new Error('Escreva o comentário.');
        medReg(n, 'comentario', texto.trim()); salvar();
      },
      async avisarMedidas() { throw new Error('O envio de e-mails não funciona no modo demonstração.'); },
      async emailTeste() { throw new Error('O envio de e-mails não funciona no modo demonstração.'); },
      async enviarConvites() { throw new Error('O envio de e-mails não funciona no modo demonstração.'); },
      async cobrancaDesde() { return carregar().cobrancaDesde || '2026-12-01'; },
      async definirCobrancaDesde(d) { exigeAdmin(); const s = carregar(); s.cobrancaDesde = String(d).slice(0, 7) + '-01'; salvar(); return s.cobrancaDesde; },
      async registrarMedidaMatriz(id, aplicada, data, ocorrencia, medida, absenteismo, obs, justSevera, treinamento, justEmissao, motivoDoc, cidade) {
        const n = medTratar(id);
        if (n.status !== 'Aberta') throw new Error('Esta notificação já teve a decisão registrada.');
        const novo = justEmissao != null || !data;
        const me = eu();
        if (novo && me && me.perfil === 'usuario' && me.adm_ut) throw new Error('A decisão de aplicar ou não a medida é do coordenador. O Adm UT emite o aviso depois da decisão.');
        if (absenteismo != null && (isNaN(absenteismo) || absenteismo < 0 || absenteismo > 100)) throw new Error('O absenteísmo acumulado deve ser um número entre 0 e 100%.');
        const absTxt = absenteismo == null ? 'não informado' : absenteismo + '%';
        const agora = new Date().toISOString();
        if (!aplicada) {
          if (String(obs || '').trim().length < 10) throw new Error('Explique por que a medida não foi aplicada (ex.: falta abonada depois, colaborador desligado).');
          Object.assign(n, { aplicada: false, absenteismo, observacao: obs.trim(), status: 'Não aplicada', concluido_em: agora, atualizado_em: agora });
          medReg(n, 'nao_aplicada', `Medida não aplicada (absenteísmo acumulado: ${absTxt}): ${obs.trim()}`); salvar(); return n.status;
        }
        const LET = { 'Advertência verbal': 'A', 'Advertência escrita': 'B', 'Suspensão de 1 dia': 'C', 'Suspensão de 3 dias': 'D', 'Justa causa': 'E', '1º telegrama de convocação': 'T1', '2º telegrama de convocação': 'T2' };
        const MAT = { 1: 'A', 2: 'B', 3: 'B', 4: 'C', 5: 'D', 6: 'E' };
        const l = LET[medida]; if (!l) throw new Error('Medida inválida: escolha uma das medidas da matriz de consequências.');
        let severa = false;
        if (l.startsWith('T')) ocorrencia = null;
        else {
          if (!(ocorrencia >= 1 && ocorrencia <= 6)) throw new Error('Informe qual é a ocorrência do colaborador (1ª a 6ª), conforme o histórico dele.');
          if (l < MAT[ocorrencia]) throw new Error(`A ${ocorrencia}ª ocorrência exige no mínimo a medida ${MAT[ocorrencia]} da matriz.`);
          if (l > MAT[ocorrencia]) { severa = true; if (String(justSevera || '').trim().length < 10) throw new Error('Medida mais severa que a matriz: justifique (Obs. 1 da matriz).'); }
        }
        if (novo && String(justEmissao || '').trim().length < 20) throw new Error('Justifique a decisão de aplicar a medida (pelo menos 20 caracteres). A justificativa fica nos detalhes e na biblioteca.');
        Object.assign(n, { aplicada: true, ocorrencia, medida_letra: l, medida_aplicada: medida, dias_suspensao: l === 'C' ? 1 : l === 'D' ? 3 : null, absenteismo,
          observacao: obs || null, medida_mais_severa: severa, justificativa_severa: justSevera || null, treinamento_reciclagem: treinamento, atualizado_em: agora,
          justificativa_emissao: justEmissao ? String(justEmissao).trim() : null, decidido_por: me && me.email, decidido_em: agora });
        if (novo && ['A', 'B', 'C', 'D'].includes(l)) {
          Object.assign(n, { data_aplicacao: null, status: 'Aguardando emissão', motivo_documento: motivoDoc || null, cidade_emissao: cidade || 'Rio de Janeiro' });
          medReg(n, 'decisao', `${ocorrencia}ª ocorrência: decidido aplicar ${medida} (absenteísmo acumulado: ${absTxt}). Justificativa: ${String(justEmissao).trim()}. Aguardando a emissão do aviso pelo Adm UT.`);
          salvar(); return n.status;
        }
        if (l === 'E') { Object.assign(n, { data_aplicacao: null, status: 'Encaminhada ao Jurídico', juridico_status: 'Chamado pendente' }); medReg(n, 'juridico', `${ocorrencia}ª ocorrência: justa causa proposta. Abrir chamado no Jurídico.`); salvar(); return n.status; }
        if (!data) throw new Error('Informe a data em que a medida foi aplicada.');
        if (data > new Date().toISOString().slice(0, 10)) throw new Error('A data de aplicação não pode ser futura.');
        Object.assign(n, { data_aplicacao: data, status: 'Aguardando documento' });
        medReg(n, 'aplicada', `${ocorrencia ? ocorrencia + 'ª ocorrência: ' : ''}${medida} em ${U.dataBR(data)} (absenteísmo acumulado: ${absTxt}). Aguardando o documento assinado.`); salvar(); return n.status;
      },
      async finalizarImportacao() { return { faltas_regularizadas: 0, notificacoes_retiradas: 0, notificacoes_ajustadas: 0 }; },
      async medidaDadosDocumento(id) {
        const s = carregar(); const n = s.med.n.find((x) => x.id === +id); if (!n) throw new Error('Notificação não encontrada.');
        const c = String(n.id_contratado); return { nome: n.nome, re: c.slice(-6), funcao: null, coligada: +c[0], coligada_nome: c[0] === '2' ? 'LSI ADMINISTRAÇÃO E SERVIÇOS S/A' : 'MANSERV FACILITIES LTDA', ut: n.folha || '' };
      },
      async emitirMedida(id, caminho, dataEmissao, cidade, inicio, retorno) {
        const n = medTratar(id);
        if (n.status !== 'Aguardando emissão') throw new Error('Esta notificação não está aguardando emissão.');
        if (['C', 'D'].includes(n.medida_letra)) {
          if (!inicio || !retorno) throw new Error('Informe a data de início e a data de retorno da suspensão.');
          const min = new Date(new Date(inicio + 'T12:00').getTime() + n.dias_suspensao * 864e5).toISOString().slice(0, 10);
          if (retorno < min) throw new Error(`O retorno deve ser pelo menos ${n.dias_suspensao} dia(s) depois do início.`);
        }
        Object.assign(n, { documento_emitido: caminho, emitido_em: new Date().toISOString(), emitido_por: eu().email, data_aplicacao: dataEmissao, cidade_emissao: cidade || n.cidade_emissao,
          suspensao_inicio: ['C', 'D'].includes(n.medida_letra) ? inicio : null, suspensao_retorno: ['C', 'D'].includes(n.medida_letra) ? retorno : null });
        medReg(n, 'emissao', `Aviso de ${String(n.medida_aplicada).toLowerCase()} gerado em PDF (${U.dataBR(dataEmissao)}).`); salvar(); return n.status;
      },
      async confirmarEnvioSupervisao(id) {
        const n = medTratar(id);
        if (n.status !== 'Aguardando emissão' || !n.documento_emitido) throw new Error('Gere o aviso em PDF antes de confirmar o envio.');
        Object.assign(n, { status: 'Aguardando documento', enviado_supervisao_em: new Date().toISOString(), enviado_supervisao_por: eu().email });
        medReg(n, 'envio', 'Aviso enviado à supervisão para assinatura do colaborador. Aguardando o documento assinado.'); salvar(); return n.status;
      },
      async relacaoIniciar() { return 1; },
      async relacaoLote(c, l) { return l.length; },
      async relacaoFinalizar() { return { linhas: 0, novos: 0, transferidos: 0, desligados: 0, nomes_corrigidos: 0, finalizado_em: new Date().toISOString() }; },
      async relacaoStatus() { return { ultima: null, ativos: 0, transferencias: [] }; },
      async registrarMedidaOutros(x) {
        const s = carregar(); const M = s.med; const v = visiveis();
        if (!(ehAdmin() || ((!v || v.has(x.id_folha)) && !ehGeop()))) throw new Error('Somente o coordenador ou o Adm UT da UT (ou um administrador) registra a medida.');
        if (!x.id_contratado) throw new Error('Escolha o colaborador.');
        if (!x.conduta) throw new Error('Escolha a conduta da matriz.');
        if (String(x.descricao || '').trim().length < 20) throw new Error('Descreva o fato com pelo menos 20 caracteres.');
        const MC = window.MATRIZ_CONSEQ; const cd = MC.CONDUTAS.find((c) => c.conduta === x.conduta && c.fund === x.fundamentacao);
        if (!cd) throw new Error('Conduta não encontrada na matriz.');
        const minimo = MC.medidaDa(cd, x.ocorrencia).letra;
        if (x.letra < minimo) throw new Error(`A ${x.ocorrencia}ª ocorrência desta fundamentação exige no mínimo a medida ${minimo} da matriz.`);
        const severa = x.letra > minimo; if (severa && String(x.justificativa_severa || '').trim().length < 10) throw new Error('Medida mais severa que a matriz: justifique (Obs. 1 da matriz).');
        const novo = 'justificativa_emissao' in x;
        if (novo && String(x.justificativa_emissao || '').trim().length < 20) throw new Error('Justifique a decisão de aplicar a medida (pelo menos 20 caracteres). A justificativa fica nos detalhes e na biblioteca.');
        if (!novo && x.letra !== 'E' && !x.data_aplicacao) throw new Error('Informe a data em que a medida foi aplicada.');
        const agora = new Date().toISOString();
        const resp = [...new Set(s.usuario_uts.filter((v2) => v2.id_folha === x.id_folha && v2.ativo).map((v2) => v2.email))].filter((e) => { const u = s.usuarios.find((y) => y.email === e); return u && u.ativo && u.perfil === 'usuario' && !u.geop && !u.acesso_geral; });
        const n = { id: ++M.seq.n, tipo: 'outros', id_contratado: x.id_contratado, nome: x.nome, id_folha: x.id_folha, folha: x.folha, competencia: x.competencia, lote: 1,
          datas: [], qtd_faltas: 0, horas: 0, anteriores: 0, responsaveis: resp, prazo: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), criado_em: agora, atualizado_em: agora,
          motivo_base: x.base, motivo_fundamentacao: x.fundamentacao, motivo_conduta: x.conduta, data_fato: x.data_fato, descricao_fato: x.descricao,
          aplicada: true, ocorrencia: x.ocorrencia, medida_letra: x.letra, medida_aplicada: x.medida, dias_suspensao: x.letra === 'C' ? 1 : x.letra === 'D' ? 3 : null,
          medida_mais_severa: severa, justificativa_severa: x.justificativa_severa, treinamento_reciclagem: x.treinamento, avisado_em: agora };
        if (x.letra === 'E') Object.assign(n, { status: 'Encaminhada ao Jurídico', juridico_status: 'Chamado pendente', data_aplicacao: null });
        else if (novo) Object.assign(n, { status: 'Aguardando emissão', data_aplicacao: null, motivo_documento: x.motivo_documento || null, cidade_emissao: x.cidade || 'Rio de Janeiro' });
        else Object.assign(n, { status: 'Aguardando documento', data_aplicacao: x.data_aplicacao });
        if (novo) Object.assign(n, { justificativa_emissao: String(x.justificativa_emissao).trim(), decidido_por: eu().email, decidido_em: agora });
        M.n.push(n);
        medReg(n, 'criacao', `Medida por outro motivo registrada: ${x.fundamentacao} · ${x.conduta}. ${x.ocorrencia}ª ocorrência: ${x.medida}${x.letra === 'E' ? ' proposta (abrir chamado no Jurídico)' : novo ? ' decidida (aguardando a emissão do aviso)' : ' em ' + U.dataBR(x.data_aplicacao)}. Fato em ${U.dataBR(x.data_fato)}.`);
        salvar(); return { id: n.id, status: n.status };
      },
      async registrarChamadoJuridico(id, numero) {
        const s = carregar(); const n = s.med.n.find((x) => x.id === +id); const v = visiveis();
        if (!n || !(ehAdmin() || ((!v || v.has(n.id_folha)) && !ehGeop()))) throw new Error('Somente o coordenador da UT (ou um administrador) registra o chamado.');
        if (n.juridico_status !== 'Chamado pendente') throw new Error('Não há chamado jurídico pendente nesta notificação.');
        if (String(numero || '').trim().length < 3) throw new Error('Informe o número do chamado aberto no Jurídico.');
        Object.assign(n, { juridico_status: 'Aguardando parecer', chamado_numero: numero.trim(), chamado_em: new Date().toISOString() });
        s.med.b.filter((b) => b.notificacao_id === n.id).forEach((b) => Object.assign(b, { juridico_status: 'Aguardando parecer', chamado_numero: numero.trim() }));
        medReg(n, 'juridico', 'Chamado aberto no Jurídico: nº ' + numero.trim() + '.'); salvar(); return n.juridico_status;
      },
      async registrarDecisaoJC(id, aprovada, data, obs) {
        const s = carregar(); const n = s.med.n.find((x) => x.id === +id); const v = visiveis();
        if (!n || !(ehAdmin() || ((!v || v.has(n.id_folha)) && !ehGeop()))) throw new Error('Somente o coordenador da UT (ou um administrador) registra o parecer.');
        if (n.juridico_status !== 'Aguardando parecer') throw new Error('Registre antes o número do chamado no Jurídico.');
        const st = aprovada ? 'JC aprovada' : 'JC não aprovada';
        if (n.status === 'Encaminhada ao Jurídico') {
          if (aprovada) {
            if (!data || data > new Date().toISOString().slice(0, 10)) throw new Error('Informe a data da dispensa por justa causa (não pode ser futura).');
            Object.assign(n, { data_aplicacao: data, status: 'Concluída', concluido_em: new Date().toISOString() });
            s.med.b.push({ id: ++s.med.seq.b, id_contratado: n.id_contratado, nome: n.nome, id_folha: n.id_folha, folha: n.folha, notificacao_id: n.id, medida: 'Justa causa', data_aplicacao: data, competencia: n.competencia, qtd_faltas: n.qtd_faltas, origem: 'aprovação do Jurídico', registrado_por: eu().email, registrado_em: new Date().toISOString(), ocorrencia: n.ocorrencia, medida_letra: 'E', absenteismo: n.absenteismo, chamado_numero: n.chamado_numero, juridico_status: st });
          } else Object.assign(n, { status: 'Aberta', aplicada: null, medida_aplicada: null, medida_letra: null, ocorrencia: null });
        } else s.med.b.filter((b) => b.notificacao_id === n.id).forEach((b) => { b.juridico_status = st; });
        Object.assign(n, { juridico_status: st, jc_obs: obs || null, jc_decisao_em: new Date().toISOString() });
        medReg(n, 'juridico', st + (obs ? ': ' + obs : '')); salvar(); return st;
      },
      async lerDocumentoIA() { throw new Error('Leitura por IA indisponível no modo demonstração.'); },
      async registrarTratativa(tipo, referencia, id_folha, protocolo, texto) {
        const s = carregar(); const v = visiveis(); const u = eu();
        if (v && !v.has(Number(id_folha))) throw new Error('Você não tem acesso a esta UT.');
        if (tipo === 'chamado' && !String(protocolo || '').trim()) throw new Error('Informe o número do chamado.');
        if (!String(protocolo || '').trim() && !String(texto || '').trim()) throw new Error('Descreva a tratativa.');
        s.tratativas = s.tratativas || [];
        const t = { id: s.tratativas.length + 1, tipo, referencia, id_folha: Number(id_folha), protocolo: (protocolo || '').trim() || null, texto: (texto || '').trim() || null, autor_email: u.email, autor_nome: u.nome, criado_em: new Date().toISOString() };
        s.tratativas.push(t); salvar(); return t.id;
      }
    };
  }

  window.DB = MODO === 'supabase' ? criarSupabase() : criarDemo();
  window.DB.modo = MODO;
})();
