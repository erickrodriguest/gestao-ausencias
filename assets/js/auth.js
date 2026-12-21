// Páginas de login, primeiro acesso, esqueci a senha e nova senha
(function () {
  const pagina = document.body.dataset.pagina;
  const $ = (id) => document.getElementById(id);
  const msg = $('msg');
  const form = $('form');
  const botao = form.querySelector('button[type=submit]');
  if (DB.modo === 'demo') $('selo-demo').classList.remove('hidden');

  const ocupado = (sim, texto) => { botao.disabled = sim; if (texto) botao.textContent = texto; };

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
