// =====================================================================
// Novidades: aviso de atualização mostrado uma vez a cada usuário, no
// primeiro login depois da atualização. Pode ser revisto no menu Ajuda.
// =====================================================================
(function () {
  const ATUAL = {
    versao: '2027-01b',
    titulo: 'Novidades em Medidas disciplinares',
    data: 'Janeiro de 2027',
    itens: [
      ['✓', 'O coordenador registra a decisão', 'Em “Registrar decisão”, o coordenador escolhe aplicar ou não a medida e justifica a decisão. A justificativa fica nos detalhes da medida e na biblioteca do colaborador.'],
      ['▤', 'Aviso pronto em PDF', 'Ao decidir aplicar uma advertência, o sistema gera o aviso no modelo oficial (F-00429), já preenchido. Na suspensão, o aviso (F-00428) é gerado quando o Adm UT informa as datas.'],
      ['➜', 'Adm UT emite e envia à supervisão', 'O Adm UT recebe um e-mail, abre “Emitir aviso”, informa o início e o retorno da suspensão (quando houver), baixa o PDF, envia à supervisão e confirma o envio. Depois, o documento assinado é anexado para concluir.'],
      ['Aa', 'Nomes completos dos colaboradores', 'Os nomes cortados do relatório de ponto agora aparecem completos, a partir da Relação de Colaboradores do Fluig, atualizada toda semana. Transferências de UT ficam registradas.']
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
