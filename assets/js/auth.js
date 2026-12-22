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
      catch (err) { U.msg(msg, 'erro', err.message); ocupado(false, txt); }
    });
  }

  async function primeiro() {
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const email = $('email').value.trim().toLowerCase(), s1 = $('senha').value, s2 = $('senha2').value;
      if (!U.emailValido(email)) return U.msg(msg, 'erro', 'Informe seu e-mail corporativo (@manserv.com.br).');
      if (!U.senhaValida(s1)) return U.msg(msg, 'erro', 'A senha precisa ter pelo menos 8 caracteres, com letras e números.');
      if (s1 !== s2) return U.msg(msg, 'erro', 'As senhas não conferem.');
      const txt = botao.textContent; ocupado(true, 'Verificando…'); U.msg(msg);
      try {
        if (!(await DB.emailAutorizado(email))) { U.msg(msg, 'erro', 'Este e-mail não está autorizado a acessar a plataforma. Procure a administração (Camila Mendes ou Erick Rodrigues).'); return ocupado(false, txt); }
        const r = await DB.primeiroAcesso(email, s1);
        if (r.status === 'existente') U.msg(msg, 'info', 'Este e-mail já possui cadastro. Use "Esqueci a senha" se não lembrar a senha.');
        else if (r.status === 'confirmar') { U.msg(msg, 'ok', 'Cadastro realizado! Enviamos um link de confirmação para ' + email + '. Abra o e-mail e clique no link para ativar seu acesso.'); form.reset(); }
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
