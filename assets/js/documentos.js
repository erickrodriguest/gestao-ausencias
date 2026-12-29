// =====================================================================
// Avisos de medida disciplinar em PDF (modelos F-00429 advertência e F-00428 suspensão)
// Gera no navegador com jsPDF (carregado só quando necessário).
// =====================================================================
(function () {
  const LOGO = 'data:image/png;base64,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';
  const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const EXT = ['zero', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'];
  let carregando = null;
  function carregar() {
    if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
    if (!carregando) carregando = new Promise((ok, erro) => {
      const s = document.createElement('script'); s.src = 'assets/vendor/jspdf.umd.min.js?v=1';
      s.onload = () => ok(window.jspdf.jsPDF); s.onerror = () => erro(new Error('Não foi possível carregar o gerador de PDF. Verifique a conexão e tente de novo.'));
      document.head.appendChild(s);
    });
    return carregando;
  }
  const dataExtenso = (iso) => { const [a, m, d] = String(iso).slice(0, 10).split('-').map(Number); return `${d} de ${MESES[m - 1]} de ${a}`; };
  const limpa = (s) => String(s == null ? '' : s).replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

  // Texto do motivo, montado a partir da notificação (o coordenador pode editar)
  function motivoPadrao(n) {
    const br = (d) => { const [a, m, dd] = String(d).slice(0, 10).split('-'); return `${dd}/${m}/${a}`; };
    if (n.tipo === 'outros') {
      return `${n.motivo_conduta || n.motivo_fundamentacao || 'Conduta irregular'}${n.motivo_fundamentacao ? ` (${n.motivo_fundamentacao})` : ''}, ocorrida em ${n.data_fato ? br(n.data_fato) : '-'}: ${n.descricao_fato || ''}`;
    }
    const ds = (n.datas || []).map(br);
    const lista = ds.length > 1 ? ds.slice(0, -1).join(', ') + ' e ' + ds[ds.length - 1] : ds[0] || '';
    return `Falta${ds.length > 1 ? 's' : ''} injustificada${ds.length > 1 ? 's' : ''} ao trabalho ${ds.length > 1 ? 'nos dias' : 'no dia'} ${lista}, sem apresentação de justificativa ou documento que ${ds.length > 1 ? 'as abone' : 'a abone'}, caracterizando desídia no desempenho das funções (art. 482, alínea "e", da CLT).`;
  }

  // d: { letra, nome, re, ut, cargo, coligada_nome, motivo, cidade, data, inicio, retorno, dias }
  async function gerar(d) {
    const jsPDF = await carregar();
    const susp = d.letra === 'C' || d.letra === 'D';
    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const X0 = 18, X1 = 192, W = X1 - X0;
    const codigo = susp ? ['F-00428-0171.006', 'Vs. 06'] : ['F-00429-0171.006', 'Vs. 09'];
    let pagina = 1; const totalPag = susp ? null : 2;
    doc.setLineWidth(0.25); doc.setTextColor(30, 30, 30);

    const cabecalho = () => {
      doc.setDrawColor(40); doc.rect(15, 10, 180, 17);
      doc.line(52, 10, 52, 27); doc.line(150, 10, 150, 27);
      doc.addImage(LOGO, 'PNG', 20, 14.5, 27, 9.4);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(12.5);
      doc.text(susp ? 'AVISO DE SUSPENSÃO' : 'AVISO DE ADVERTÊNCIA', 101, 20.3, { align: 'center' });
      doc.setFont('helvetica', 'normal'); doc.setFontSize(8);
      const ls = [...codigo]; if (!susp) ls.push(`Pág. ${pagina}/${totalPag}`);
      ls.forEach((l, i) => doc.text(l, 172.5, (susp ? 16.2 : 14.8) + i * 3.6, { align: 'center' }));
      if (!susp) { doc.setFontSize(8); doc.text(`${codigo[0]} ${codigo[1]} Página ${pagina} de ${totalPag}`, 15, 288); }
    };
    const caixa = (x, y, marcada) => { doc.rect(x, y - 2.9, 3.2, 3.2); if (marcada) { doc.line(x + 0.5, y - 2.4, x + 2.7, y - 0.2); doc.line(x + 2.7, y - 2.4, x + 0.5, y - 0.2); } };
    const campo = (rot, valor, x, y, xLinha, xFim) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text(rot, x, y);
      doc.line(xLinha, y + 0.8, xFim, y + 0.8);
      doc.setFont('helvetica', 'bold');
      const t = limpa(valor); let tam = 9.5;
      while (tam > 6.5 && doc.setFontSize(tam).getTextWidth(t) > xFim - xLinha - 1) tam -= 0.5;
      doc.setFontSize(tam); doc.text(doc.splitTextToSize(t, xFim - xLinha - 1)[0] || '', xLinha + 0.8, y);
      doc.setFontSize(9.5);
    };
    // parágrafo justificado (última linha alinhada à esquerda); recuo só na 1ª linha
    const paragrafo = (txt, y, tam = 9.5, recuo = 0) => {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(tam);
      const palavras = limpa(txt).split(' '); const linhas = []; let atual = [];
      const larg = (ws) => doc.getTextWidth(ws.join(' '));
      for (const w of palavras) {
        const lim = W - (linhas.length === 0 ? recuo : 0);
        if (atual.length && larg([...atual, w]) > lim) { linhas.push(atual); atual = [w]; } else atual.push(w);
      }
      if (atual.length) linhas.push(atual);
      const alt = tam * 0.43, esp = doc.getTextWidth(' ');
      linhas.forEach((ws, i) => {
        const x = X0 + (i === 0 ? recuo : 0), lim = W - (i === 0 ? recuo : 0), yy = y + i * alt;
        if (i === linhas.length - 1 || ws.length === 1) { doc.text(ws.join(' '), x, yy); return; }
        const soma = ws.reduce((a, w) => a + doc.getTextWidth(w), 0);
        const gap = (lim - soma) / (ws.length - 1);
        if (gap > esp * 3) { doc.text(ws.join(' '), x, yy); return; }
        let cx = x; ws.forEach((w) => { doc.text(w, cx, yy); cx += doc.getTextWidth(w) + gap; });
      });
      return y + linhas.length * alt;
    };
    const novaPaginaSe = (y, precisa) => { if (y + precisa <= 280) return y; doc.addPage(); pagina++; cabecalho(); return 36; };

    cabecalho();
    // unidades de negócio
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    const un = susp ? [['MANUTENÇÃO', 18], ['FACILITIES', 56], ['SERVIÇOS', 92], ['LOGÍSTICA', 125], ['HOLDING', 160]]
                    : [['INDUSTRIAL', 18], ['FACILITIES', 58], ['LOGÍSTICA', 98], ['ENERGIA', 132], ['HOLDING', 164], ['ÓLEO & GÁS', 18, 1], ['MINERAÇÃO', 58, 1]];
    un.forEach(([t, x, l2]) => { const y = 35 + (l2 ? 5.5 : 0); caixa(x, y, t === 'FACILITIES'); doc.text(t, x + 4.6, y); });
    let y = susp ? 46 : 52;
    campo('A(o) Sr(a)', d.nome, X0, y, 40, 172); y += 8;
    campo('RE:', d.re, X0, y, 27, 55); campo('UT:', d.ut, 58, y, 66, 128); campo('CARGO:', d.cargo || '', 131, y, 144, X1); y += 9;

    if (!susp) {
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
      doc.text('TIPO ADVERTÊNCIA:', 46, y); caixa(80, y, d.letra === 'A'); doc.text('VERBAL (Registro)', 84.6, y); caixa(117, y, d.letra === 'B'); doc.text('ESCRITA', 121.6, y);
      y += 8;
      y = paragrafo('Em caso de advertência verbal, esta será considerada apenas para registro e arquivo no prontuário do colaborador, sem necessidade da ciência do mesmo. Pelo presente, fica V.Sa., advertido pelo(s) motivo(s) abaixo discriminado(s):', y) + 4;
    } else {
      const dd = +d.dias;
      const ini = dataExtenso(d.inicio), ret = dataExtenso(d.retorno);
      y = paragrafo(`Comunicamos que a partir de ${ini}, fica V.Sa. suspenso do exercício de suas funções, pelo prazo de (${String(dd).padStart(2, '0')}) ${EXT[dd] || dd} ${dd === 1 ? 'dia' : 'dias'}, pelo(s) motivo(s) abaixo discriminado(s), devendo portanto, apresentar-se novamente ao serviço no horário usual, do dia ${ret}, e, assim pedimos a devolução do presente com o seu "ciente".`, y + 2, 9.5, 8) + 5;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.text('Motivo(s):', X0 + 2, y); y += 1.5;
    }
    // motivo sobre linhas pontilhadas
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    const ml = doc.splitTextToSize(limpa(d.motivo), W - 6);
    const nLin = Math.max(5, ml.length);
    doc.setLineDashPattern([0.4, 0.8], 0);
    for (let i = 0; i < nLin; i++) {
      const yy = y + 6 + i * 6.2;
      if (ml[i]) doc.text(ml[i], X0 + 3, yy - 1);
      doc.line(X0 + 2, yy, X1 - 2, yy);
    }
    doc.setLineDashPattern([], 0);
    y += 6 + nLin * 6.2 + 3;

    y = novaPaginaSe(y, 30);
    y = paragrafo('Não só esperamos que V. Sa. tome as necessárias providências a fim de que não se repitam as irregularidades acima discriminadas, como também aproveitamos para esclarecer-lhe que a reincidência ou a prática de outras irregularidades tais como aquelas que contrariem nossos regulamentos internos, ordens de serviço, comunicações, etc., sem prejuízo de outras, poderá acarretar a aplicação de medidas disciplinares mais severas, podendo ensejar a rescisão de seu contrato de trabalho por justa causa consoante as disposições do Artigo 482 e suas alíneas da CLT - Consolidação das Leis do Trabalho.', y, 9, susp ? 8 : 0) + 3;
    if (!susp) {
      y = novaPaginaSe(y, 20);
      y = paragrafo('O(a) colaborador(a) está ciente de que essas informações serão armazenadas exclusivamente para fins de registro do prontuário do(a) colaborador(a) e não poderão ser utilizadas para outras finalidades, conforme disposto na Lei Federal nº 13.709/18 - Lei Geral de Proteção de Dados Pessoais (LGPD). Caso haja dúvida sobre o tratamento de seus dados pessoais, será necessário entrar em contato com o time de Privacidade e Proteção de Dados Pessoais, por meio do e-mail: privacidade@manserv.com.br', y, 9) + 3;
    }
    y = novaPaginaSe(y, 40);
    y = paragrafo(`Conforme item da Norma SA8000 e Política da Responsabilidade Social da empresa, não é permitido apoiar ou aplicar práticas disciplinares abusivas ou qualquer tipo de discriminação (sexo, raça, classe social, deficientes, etc.), portanto, caso considere esta ${susp ? 'suspensão' : 'advertência'} indevida ou abusiva, poderá entrar com queixa na Ouvidoria através dos seguintes canais:`, y, 9, susp ? 8 : 0) + 3;
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9);
    ['Telefone DDG (Discagem Direta Gratuita): 0800 721 9567', 'Formulário Eletrônico: www.manserv.com.br (menu Fale conosco/Canal de Conduta Ética)', 'E-mail: manserv@condutaetica.com.br', 'Caixa Postal: 00521']
      .forEach((l) => { doc.text(l, X0 + (susp ? 8 : 0), y); y += 4.6; });
    y += 4;
    y = novaPaginaSe(y, 14);
    doc.setFontSize(9.5);
    doc.text(`${limpa(d.cidade || 'Rio de Janeiro')}, ${dataExtenso(d.data)}.`, X0 + 1, y);
    doc.line(X0, y + 1.2, 130, y + 1.2);
    doc.setFontSize(8.5); doc.text('Local da prestação do serviço', X0 + 1, y + 5); y += 14;

    if (!susp) { doc.addPage(); pagina++; cabecalho(); y = 38; }
    y = novaPaginaSe(y, 62);
    doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5);
    doc.text('Atenciosamente.', X0 + 4, y); doc.text(susp ? 'Ciente:' : 'Ciente', 118, y); y += 14;
    doc.line(X0, y, 100, y); doc.line(112, y, X1, y);
    doc.setFontSize(9); doc.text(limpa(d.coligada_nome || 'MANSERV FACILITIES LTDA'), X0 + 1, y + 4.2);
    doc.text(limpa(d.nome), 113, y + 4.2);
    doc.text('Data: ______/______/________', 113, y + 10); y += 24;
    doc.setFontSize(9); doc.text('Testemunhas:', X0, y); y += 12;
    doc.line(X0, y, 100, y); doc.line(112, y, X1, y);
    doc.setFontSize(8.5); doc.text('Nome:', X0 + 1, y + 4); doc.text('Nome:', 113, y + 4); doc.text('RG:', X0 + 1, y + 9); doc.text('RG:', 113, y + 9);

    doc.setProperties({ title: `${susp ? 'Aviso de suspensão' : 'Aviso de advertência'} - ${limpa(d.nome)}`, subject: 'Medida disciplinar', creator: 'Gestão de Ausências' });
    return doc.output('blob');
  }

  const nomeArquivo = (d) => `${d.letra === 'C' || d.letra === 'D' ? 'Aviso de suspensao' : 'Aviso de advertencia'} - ${U.norm(d.nome).replace(/[^a-z0-9]+/gi, ' ').trim().toUpperCase()} - RE ${d.re}.pdf`;

  window.AvisoPDF = { gerar, motivoPadrao, nomeArquivo, dataExtenso };
})();
