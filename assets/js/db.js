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

    async function todas(tabela, colunas = '*', ordem) {
      const out = []; const passo = 1000;
      for (let de = 0; ; de += passo) {
        let q = sb.from(tabela).select(colunas).range(de, de + passo - 1);
        if (ordem) q = q.order(ordem, { ascending: true });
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
      async horasMensal() { return todas('vw_horas_mensal', '*'); },
      async uts() { return todas('uts', '*', 'id_folha'); },
      async usuarios() { return ok(await sb.from('usuarios').select('*').order('perfil').order('nome')); },
      async usuarioUts() { return todas('usuario_uts', '*'); },
      async importacoes() { return ok(await sb.from('importacoes').select('*').order('importado_em', { ascending: false }).limit(200)); },
      async criarImportacao(meta) { return ok(await sb.from('importacoes').insert(meta).select('id').single()).id; },
      async importarOcorrencias(id, linhas) { return ok(await sb.rpc('importar_ocorrencias', { p_importacao: id, p_linhas: linhas })); },
      async importarHoras(id, linhas) { return ok(await sb.rpc('importar_horas', { p_importacao: id, p_linhas: linhas })); },
      async importarUTs(linhas) { return ok(await sb.rpc('importar_uts', { p_linhas: linhas })); },
      async salvarUsuario(u, novo) {
        const reg = { email: u.email.toLowerCase(), nome: u.nome, perfil: u.perfil, acesso_geral: !!u.acesso_geral, ativo: !!u.ativo, aliases: u.aliases || [] };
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
          const g = String(t.geop || '').toUpperCase().trim(), c = String(t.coordenador || '').toUpperCase().trim();
          if ((u.aliases || []).includes(g) || (u.aliases || []).includes(c)) {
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
      async perfil() { const u = eu(); return u ? { email: u.email, nome: u.nome, perfil: u.perfil, acesso_geral: u.acesso_geral, ativo: u.ativo } : null; },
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
        const reg = { email, nome: u.nome, perfil: u.perfil, acesso_geral: !!u.acesso_geral, ativo: !!u.ativo, aliases: u.aliases || [] };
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
      async perguntarIA() { throw new Error('IA indisponível no modo demonstração'); }
    };
  }

  window.DB = MODO === 'supabase' ? criarSupabase() : criarDemo();
  window.DB.modo = MODO;
})();
