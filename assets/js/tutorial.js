// =====================================================================
// Tutorial guiado: abre sozinho no primeiro acesso de cada usuário e
// pode ser reaberto pelo menu "Tutorial do sistema". Os passos mudam
// conforme o perfil (Administrador, GEOP, Coordenador, Adm UT).
// =====================================================================
(function () {
  const VERSAO = 'v9';
  const chave = () => 'tutorial-' + VERSAO + '|' + ((App.perfil && App.perfil.email) || '');
  const jaViu = () => { try { return localStorage.getItem(chave()) === '1'; } catch (e) { return false; } };
  const marcarVisto = () => { try { localStorage.setItem(chave(), '1'); } catch (e) { /* navegador sem armazenamento */ } };

  const nav = (r) => `#nav a[data-rota="${r}"]`;

  function passos() {
    const p = App.perfil || {};
    const admin = App.ehAdmin(), geop = App.ehGeop(), admUT = App.ehAdmUT();
    const nome = String(p.nome || '').split(' ')[0];
    const L = [];
    L.push({ titulo: `Bem-vindo(a), ${U.esc(nome)}!`, texto: `Você entrou como <b>${U.esc(App.tipoPerfil())}</b>. Este tour leva 1 minuto e mostra onde fica cada coisa. Use <b>Próximo</b> ou as setas do teclado; <b>Esc</b> fecha.`
      + (admUT ? '<br><br>Como <b>Adm UT</b>, você trabalha nas telas de <b>Medidas disciplinares</b> e <b>Atestados</b> das UTs em que aparece como administrativo, com as mesmas regras do coordenador.' : '') });
    L.push({ alvo: '#nav', titulo: 'Menu', texto: admUT ? 'Seu menu tem os dois aplicativos que você usa. O número laranja ao lado mostra quantas pendências estão esperando por você.'
      : 'Todos os aplicativos ficam aqui. O número laranja ao lado de cada item mostra as pendências.' });
    L.push({ rota: 'medidas', alvo: nav('medidas'), titulo: 'Medidas disciplinares', texto: 'Cada notificação é um colaborador com <b>falta injustificada</b> na competência. O sistema cria as notificações sozinho a partir dos relatórios de ponto.' });
    if (geop && !admin) {
      L.push({ rota: 'medidas', alvo: '#conteudo', titulo: 'Acompanhe a sua carteira', texto: 'Você vê as notificações das UTs da sua carteira e quem está tratando cada uma. Use os filtros de <b>Carteira</b> e <b>UT</b> para focar em um coordenador. Toda segunda-feira chega um <b>relatório semanal</b> por e-mail.' });
    } else {
      L.push({ rota: 'medidas', alvo: '#conteudo', titulo: 'Como tratar uma notificação', texto: admUT
        ? 'O <b>coordenador</b> registra a decisão. Quando ele decide aplicar uma advertência ou suspensão, você recebe um e-mail e a notificação fica como <b>Aguardando emissão</b>:<br>1. Clique em <b>Emitir aviso</b>. Na suspensão, informe a <b>data de início</b> e a <b>data de retorno</b>.<br>2. Baixe o <b>aviso em PDF</b>, já preenchido no modelo oficial, e envie à <b>supervisão</b> para a assinatura do colaborador.<br>3. Clique em <b>Confirmar envio à supervisão</b>. Quando o aviso voltar assinado, use <b>Anexar documento</b>: o sistema lê e conclui a notificação.'
        : 'Clique em <b>Registrar decisão</b> e preencha:<br>1. O <b>absenteísmo acumulado</b> (SIG), opcional mas recomendado.<br>2. <b>Aplicar</b> ou <b>não aplicar</b> a medida. Para aplicar, escolha a <b>ocorrência</b> pela Matriz de Consequências (1ª = advertência verbal, 2ª e 3ª = advertência escrita, 4ª = suspensão de 1 dia, 5ª = suspensão de 3 dias, 6ª = justa causa) e escreva a <b>justificativa</b> da decisão.<br>3. Na advertência, o sistema gera o <b>aviso em PDF</b> na hora. Na suspensão, o <b>Adm UT</b> informa as datas e gera o aviso. O Adm UT envia à supervisão e, com o aviso assinado anexado, a notificação é concluída.' });
      L.push({ rota: 'medidas', alvo: '#conteudo', titulo: 'Prazo e lembretes', texto: 'Você tem <b>7 dias</b> a partir do primeiro e-mail. Enquanto houver pendência, chega um <b>lembrete por e-mail</b> todo dia útil de manhã. Notificações vencidas aparecem em vermelho.<br><br>Se houver <b>atestado no Manserv Med</b> para o dia da falta, ou se a falta for <b>abonada no ponto</b> depois, esse dia sai da notificação automaticamente e não entra em medida. Os dias não abonados continuam em aberto.' });
      L.push({ rota: 'medidas', alvo: '#btnOutros', titulo: 'Medida por outro motivo', texto: 'Para advertência, suspensão ou justa causa que não seja por faltas, use <b>+ Medida por outro motivo</b>. Escolha a fundamentação e a conduta da <b>Matriz de Consequências</b>: o sistema mostra a progressão e a medida mínima. A ocorrência é contada por fundamentação.' });
      L.push({ rota: 'medidas', alvo: '#conteudo', titulo: 'Quando o Jurídico entra', texto: 'Ao confirmar a <b>1ª suspensão</b>, a <b>2ª suspensão</b>, o <b>2º telegrama</b> ou a <b>justa causa</b>, você recebe um <b>alerta por e-mail</b>. Abra um chamado para o Jurídico e registre o <b>número do chamado</b> na notificação. Depois, registre o parecer: <b>JC aprovada</b> ou <b>não aprovada</b>.' });
    }
    L.push({ rota: 'atestados', alvo: nav('atestados'), titulo: 'Atestados', texto: 'Lista os atestados médicos do Manserv Med das suas UTs. Abra um atestado para ver os detalhes e registrar a tratativa.' });
    if (!admUT) {
      L.push({ alvo: nav('planos'), titulo: 'Plano de Ação', texto: geop || admin ? 'Crie planos com atividades, urgência e prazo e designe a um coordenador. O andamento fica registrado.' : 'Os planos de ação designados a você aparecem aqui. Atualize cada atividade conforme avança.' });
      L.push({ alvo: nav('dashboard'), titulo: 'Análises', texto: 'O <b>Dashboard</b> mostra o índice de absenteísmo, as faltas e os afastamentos. Em <b>Sugestões e dúvidas</b> há recomendações baseadas na legislação.' });
    }
    if (admin) {
      L.push({ alvo: nav('importar'), titulo: 'Importar relatórios', texto: 'Importe os relatórios de ponto (APDATA) e do Manserv Med. Ao importar, as notificações de medida são geradas.' });
      L.push({ alvo: nav('acessos'), titulo: 'Usuários e UTs', texto: 'Cadastre usuários (Coordenador, GEOP, Adm UT ou Administrador), atualize a relação de UTs e use <b>Enviar convites por e-mail</b> para mandar o código de primeiro acesso.' });
      L.push({ rota: 'medidas', alvo: '#acoes', titulo: 'Envios por e-mail', texto: 'Em <b>Cobrança por e-mail</b> você escolhe a partir de qual competência os avisos e lembretes cobram as notificações. Hoje: a partir de 12/2026.' });
    }
    L.push({ alvo: '#btnTutorial', titulo: 'Pronto!', texto: 'Você pode rever este tutorial quando quiser em <b>Tutorial do sistema</b>, no menu. Bom trabalho!' });
    return L;
  }

  let i = 0, lista = [], camada = null, rotaInicial = '';

  function fechar() {
    marcarVisto();
    if (camada) camada.remove();
    camada = null;
    document.removeEventListener('keydown', teclas);
    window.removeEventListener('resize', posicionar);
    if (rotaInicial && location.hash !== rotaInicial) location.hash = rotaInicial;
  }
  function teclas(e) {
    if (!camada) return;
    if (e.key === 'Escape') fechar();
    else if (e.key === 'ArrowRight') ir(i + 1);
    else if (e.key === 'ArrowLeft') ir(i - 1);
  }

  function posicionar() {
    if (!camada) return;
    const s = lista[i]; const foco = camada.querySelector('.tut-foco'); const card = camada.querySelector('.tut-card');
    const el = s.alvo && document.querySelector(s.alvo);
    const vis = el && el.offsetParent !== null;
    if (!vis) {
      foco.style.cssText = 'left:50%;top:40%;width:0;height:0';
      card.style.cssText = 'left:50%;top:50%;transform:translate(-50%,-50%)';
      return;
    }
    if (el.scrollIntoView) el.scrollIntoView({ block: 'nearest' });
    const r = el.getBoundingClientRect(); const m = 6;
    const alto = Math.min(r.height, window.innerHeight - r.top - 10);
    foco.style.cssText = `left:${r.left - m}px;top:${r.top - m}px;width:${r.width + 2 * m}px;height:${alto + 2 * m}px`;
    const cw = Math.min(380, window.innerWidth - 24); const ch = card.offsetHeight || 220;
    let left, top;
    if (r.right + cw + 24 < window.innerWidth) { left = r.right + 16; top = r.top; }           // à direita (menu)
    else if (r.bottom + ch + 24 < window.innerHeight) { left = r.left; top = r.bottom + 14; }  // abaixo
    else { left = Math.max(12, r.left + r.width / 2 - cw / 2); top = Math.max(12, r.top + 20); }
    left = Math.max(12, Math.min(left, window.innerWidth - cw - 12));
    top = Math.max(12, Math.min(top, window.innerHeight - ch - 12));
    card.style.cssText = `left:${left}px;top:${top}px;width:${cw}px`;
  }

  async function ir(n) {
    if (n < 0 || n >= lista.length) { if (n >= lista.length) fechar(); return; }
    i = n; const s = lista[i];
    if (s.rota && location.hash !== '#' + s.rota) { location.hash = s.rota; await new Promise((ok) => setTimeout(ok, 450)); }
    if (!camada) return;
    camada.querySelector('.tut-card').innerHTML = `
      <div class="tut-passo">Passo ${i + 1} de ${lista.length}</div>
      <h4>${s.titulo}</h4><p>${s.texto}</p>
      <div class="tut-pontos">${lista.map((_, k) => `<span class="${k === i ? 'on' : ''}"></span>`).join('')}</div>
      <div class="tut-bot"><button type="button" class="btn btn-linha btn-peq" data-t="pular">${i === lista.length - 1 ? 'Fechar' : 'Pular tutorial'}</button>
        <span style="flex:1"></span>
        ${i > 0 ? '<button type="button" class="btn btn-linha btn-peq" data-t="voltar">Voltar</button>' : ''}
        <button type="button" class="btn btn-primario btn-peq" data-t="prox">${i === lista.length - 1 ? 'Concluir' : 'Próximo'}</button></div>`;
    camada.querySelector('[data-t="pular"]').onclick = fechar;
    camada.querySelector('[data-t="prox"]').onclick = () => ir(i + 1);
    const v = camada.querySelector('[data-t="voltar"]'); if (v) v.onclick = () => ir(i - 1);
    camada.querySelector('[data-t="prox"]').focus();
    posicionar();
  }

  function abrir(forcar) {
    if (!App.perfil || camada) return;
    if (!forcar && jaViu()) return;
    lista = passos(); i = 0; rotaInicial = location.hash || '#medidas';
    camada = document.createElement('div');
    camada.className = 'tut-camada';
    camada.setAttribute('role', 'dialog'); camada.setAttribute('aria-modal', 'true'); camada.setAttribute('aria-label', 'Tutorial do sistema');
    camada.innerHTML = '<div class="tut-foco"></div><div class="tut-card"></div>';
    document.body.appendChild(camada);
    document.addEventListener('keydown', teclas);
    window.addEventListener('resize', posicionar);
    ir(0);
  }

  window.Tutorial = { abrir, passos };
})();
