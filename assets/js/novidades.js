// =====================================================================
// Novidades: aviso de atualização mostrado uma vez a cada usuário, no
// primeiro login depois da atualização. Pode ser revisto no menu Ajuda.
// =====================================================================
(function () {
  const ATUAL = {
    versao: '2027-01',
    titulo: 'Novidades no Gestão de Ausências',
    data: 'Janeiro de 2027',
    itens: [
      ['+', 'Medida por outro motivo', 'Novo botão em Medidas disciplinares para aplicar advertência, suspensão ou justa causa por motivos que não são faltas (insubordinação, segurança do trabalho, LGPD, entre outros), seguindo a Matriz de Consequências.'],
      ['✓', 'Falta abonada ou com atestado sai da notificação', 'Se o dia da falta tiver atestado no Manserv Med ou for abonado no ponto, ele sai da notificação automaticamente.'],
      ['↻', 'Marcação de ponto regularizada', 'Se a marcação do ponto for registrada depois e a falta sumir do relatório reimportado, a notificação daquela falta é retirada do sistema.'],
      ['%', 'Absenteísmo do SIG opcional', 'O campo continua no formulário como apoio à decisão, mas não é mais obrigatório.'],
      ['▣', 'Indicadores clicáveis', 'Clique nos números do topo da tela de Medidas para abrir a lista já filtrada.']
    ]
  };
  const chave = () => 'novidades-' + ATUAL.versao + '|' + ((App.perfil && App.perfil.email) || '');
  const viu = () => { try { return localStorage.getItem(chave()) === '1'; } catch (e) { return false; } };
  const marcar = () => { try { localStorage.setItem(chave(), '1'); } catch (e) { /* navegador sem armazenamento */ } };

  function abrir(forcar) {
    if (!App.perfil || (!forcar && viu()) || document.querySelector('.nov-fundo')) return false;
    const itens = ATUAL.itens;
    const f = document.createElement('div'); f.className = 'fundo-modal centro nov-fundo';
    f.innerHTML = `<div class="nov" role="dialog" aria-modal="true" aria-labelledby="novT">
      <div class="nov-topo"><span class="nov-selo">Atualização</span><h3 id="novT">${U.esc(ATUAL.titulo)}</h3><small>${U.esc(ATUAL.data)}</small></div>
      <ul class="nov-lista">${itens.map(([ic, t, d]) => `<li><span class="nov-ic" aria-hidden="true">${ic}</span><div><b>${U.esc(t)}</b><p>${U.esc(d)}</p></div></li>`).join('')}</ul>
      <div class="nov-bot"><button type="button" class="btn btn-linha" data-tut>Ver o tutorial</button><span style="flex:1"></span><button type="button" class="btn btn-primario" data-ok>Entendi</button></div></div>`;
    document.body.appendChild(f);
    const fechar = () => { marcar(); f.remove(); };
    f.querySelector('[data-ok]').onclick = fechar;
    f.querySelector('[data-tut]').onclick = () => { fechar(); if (window.Tutorial) Tutorial.abrir(true); };
    f.addEventListener('click', (e) => { if (e.target === f) fechar(); });
    document.addEventListener('keydown', function esc(e) { if (e.key === 'Escape') { fechar(); document.removeEventListener('keydown', esc); } });
    f.querySelector('[data-ok]').focus();
    return true;
  }
  window.Novidades = { abrir, ATUAL };
})();
