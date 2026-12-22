// Páginas de login, primeiro acesso, esqueci a senha e nova senha
(function () {
  const pagina = document.body.dataset.pagina;
  const $ = (id) => document.getElementById(id);
  const msg = $('msg');
  const form = $('form');
  const botao = form.querySelector('button[type=submit]');
  if (DB.modo === 'demo') $('selo-demo').classList.remove('hidden');

  const ocupado = (sim, texto) => { botao.disabled = sim; botao.classList.toggle('carregando-btn', !!sim); if (texto) botao.textContent = texto; };

  // ---- melhorias de usabilidade (não alteram a autenticação) ----
  // mostrar/ocultar senha
  document.querySelectorAll('input[type=password]').forEach((inp) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'olho'; b.setAttribute('aria-label', 'Mostrar senha'); b.title = 'Mostrar senha';
    b.innerHTML = '<svg viewBox="0 0 24 24"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
    b.onclick = () => { const ver = inp.type === 'password'; inp.type = ver ? 'text' : 'password'; b.classList.toggle('on', ver); b.setAttribute('aria-label', ver ? 'Ocultar senha' : 'Mostrar senha'); b.title = b.getAttribute('aria-label'); inp.focus(); };
    inp.parentNode.appendChild(b);
  });
  // aviso de Caps Lock
  const caps = $('caps');
  if (caps) document.querySelectorAll('input[type=password]').forEach((inp) => ['keyup', 'keydown'].forEach((ev) => inp.addEventListener(ev, (e) => { if (e.getModifierState) caps.classList.toggle('hidden', !e.getModifierState('CapsLock')); })));
  // checklist da senha em tempo real
  const regras = $('regras');
  if (regras) {
    const s1 = $('senha'), s2 = $('senha2');
    const checar = () => {
      const v = s1.value, ok = { tam: v.length >= 8, letra: /[A-Za-z]/.test(v), num: /\d/.test(v), igual: !!v && v === s2.value };
      regras.querySelectorAll('li').forEach((li) => li.classList.toggle('ok', !!ok[li.dataset.r]));
    };
    s1.addEventListener('input', checar); s2.addEventListener('input', checar);
  }
  // e-mail: completa o domínio ao sair do campo (ex.: "nome.sobrenome" → "nome.sobrenome@manserv.com.br")
  const em = $('email');
  if (em) em.addEventListener('blur', () => { const v = em.value.trim(); if (v && !v.includes('@')) em.value = v + '@manserv.com.br'; });

  async function login() {
    const params = new URLSearchParams(location.search);
    if (params.get('confirmado')) U.msg(msg, 'ok', 'E-mail confirmado! Agora é só entrar com sua senha.');
    if (params.get('saiu')) U.msg(msg, 'info', 'Você saiu da plataforma.');
    if (await DB.sessao() && !params.get('saiu')) { location.replace('app.html'); return; }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('email').value.trim(), senha = $('senha').value;
      if (!U.emailValido(email)) return U.msg(msg, 'erro', 'Informe seu e-mail corporativo (@manserv.com.br).');
      if (!senha) return U.msg(msg, 'erro', 'Informe sua senha.');
      const txt = botao.textContent; ocupado(true, 'Entrando…'); U.msg(msg);
      try { await DB.entrar(email, senha); location.replace('app.html'); }
      catch (err) { U.msg(msg, 'erro', err.message + ' Ainda não tem senha ou não consegue entrar? Peça um código de acesso à administração e use "Primeiro acesso".'); ocupado(false, txt); }
    });
  }

  async function primeiro() {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('email').value.trim().toLowerCase(), s1 = $('senha').value, s2 = $('senha2').value;
      const codigo = ($('codigo') ? $('codigo').value : '').trim();
      if (!U.emailValido(email)) return U.msg(msg, 'erro', 'Informe seu e-mail corporativo (@manserv.com.br).');
      if (!U.senhaValida(s1)) return U.msg(msg, 'erro', 'A senha precisa ter pelo menos 8 caracteres, com letras e números.');
      if (s1 !== s2) return U.msg(msg, 'erro', 'As senhas não conferem.');
      const txt = botao.textContent; ocupado(true, 'Verificando…'); U.msg(msg);
      try {
        if (codigo) {
          // Caminho principal: código da administração → conta liberada na hora, sem e-mail
          const st = await DB.ativarAcesso(email, codigo, s1);
          const M = {
            nao_autorizado: 'Este e-mail não está autorizado. Confira se digitou certo ou procure a administração (Camila Mendes ou Erick Rodrigues).',
            sem_codigo: 'Não há código válido para este e-mail (ele já foi usado ou não foi gerado). Peça um novo código à administração.',
            codigo_invalido: 'Código incorreto. Confira as letras e números (sem a letra O e sem o número 1/0 confundidos).',
            codigo_expirado: 'Este código venceu (vale 7 dias). Peça um novo código à administração.',
            codigo_bloqueado: 'Código bloqueado após 5 tentativas erradas. Peça um novo código à administração.',
            senha_fraca: 'A senha precisa ter pelo menos 8 caracteres, com letras e números.',
            erro_conta: 'Não foi possível criar a conta agora. Avise a administração (veja o guia da Atualização 7, plano B).'
          };
          if (st !== 'ok') { U.msg(msg, 'erro', M[st] || 'Não foi possível concluir: ' + st); return ocupado(false, txt); }
          U.msg(msg, 'ok', 'Acesso liberado! Entrando…');
          try { await DB.entrar(email, s1); location.replace('app.html'); }
          catch (e2) { U.msg(msg, 'ok', 'Acesso liberado! Entre com seu e-mail e a senha que você criou.'); setTimeout(() => location.replace('index.html'), 1800); }
          return;
        }
        if (!(await DB.emailAutorizado(email))) { U.msg(msg, 'erro', 'Este e-mail não está autorizado a acessar a plataforma. Procure a administração (Camila Mendes ou Erick Rodrigues).'); return ocupado(false, txt); }
        let r;
        try { r = await DB.primeiroAcesso(email, s1); }
        catch (e1) {
          if (/sending|send|mail|rate|limit/i.test(e1.message || '')) throw new Error('Não foi possível enviar o e-mail de confirmação. Peça à administração um código de acesso e preencha o campo "Código de acesso".');
          throw e1;
        }
        if (r.status === 'existente') U.msg(msg, 'info', 'Este e-mail já possui cadastro. Se não lembrar a senha ou não conseguir entrar, peça um código de acesso à administração e preencha o campo "Código de acesso".');
        else if (r.status === 'confirmar') { U.msg(msg, 'ok', 'Cadastro realizado! Enviamos um link de confirmação para ' + email + '. Se o e-mail não chegar em alguns minutos, peça um código de acesso à administração.'); form.reset(); }
        else { U.msg(msg, 'ok', 'Senha cadastrada! Redirecionando para o login…'); setTimeout(() => location.replace('index.html'), 1500); }
      } catch (err) { U.msg(msg, 'erro', err.message || 'Não foi possível concluir o cadastro.'); }
      ocupado(false, txt);
    });
  }

  async function esqueci() {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('email').value.trim().toLowerCase();
      if (!U.emailValido(email)) return U.msg(msg, 'erro', 'Informe seu e-mail corporativo (@manserv.com.br).');
      const txt = botao.textContent; ocupado(true, 'Enviando…'); U.msg(msg);
      try {
        await DB.esqueciSenha(email);
        if (DB.modo === 'demo') {
          U.msg(msg, 'info', 'Modo demonstração: nenhum e-mail é enviado. Abrindo a tela de nova senha…');
          setTimeout(() => location.replace('redefinir-senha.html'), 1200);
        } else {
          // Mensagem neutra: não revela se o e-mail existe
          U.msg(msg, 'ok', 'Se o e-mail estiver cadastrado, você receberá em instantes um link para criar uma nova senha. Verifique também a caixa de spam.');
        }
      } catch (err) { U.msg(msg, 'erro', 'Não foi possível enviar agora. Tente novamente em alguns minutos.'); }
      ocupado(false, txt);
    });
  }

  async function redefinir() {
    const valido = await DB.prepararRedefinicao();
    if (!valido) { U.msg(msg, 'erro', 'Link inválido ou expirado. Solicite um novo em "Esqueci a senha".'); ocupado(true); return; }
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const s1 = $('senha').value, s2 = $('senha2').value;
      if (!U.senhaValida(s1)) return U.msg(msg, 'erro', 'A senha precisa ter pelo menos 8 caracteres, com letras e números.');
      if (s1 !== s2) return U.msg(msg, 'erro', 'As senhas não conferem.');
      const txt = botao.textContent; ocupado(true, 'Salvando…');
      try {
        await DB.redefinirSenha(s1);
        await DB.sair();
        U.msg(msg, 'ok', 'Senha alterada com sucesso! Redirecionando para o login…');
        setTimeout(() => location.replace('index.html'), 1500);
      } catch (err) { U.msg(msg, 'erro', err.message); ocupado(false, txt); }
    });
  }

  ({ login, primeiro, esqueci, redefinir })[pagina]();
})();
