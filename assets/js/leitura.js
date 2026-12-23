// =====================================================================
// Leitura do documento da medida disciplinar
//  • PDF gerado no computador: o texto é lido no próprio navegador (pdf.js)
//  • Word (.docx): o texto é lido no próprio navegador
//  • Foto ou PDF digitalizado: usa a função "ler-documento" (IA), se
//    estiver publicada no Supabase
// O documento é confirmado quando traz o NOME do colaborador, o TIPO da
// medida informada e a DATA de aplicação informada.
// =====================================================================
(function () {
  const MESES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const IGNORAR = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  let pdfPronto = null;

  function carregarPdf() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    if (pdfPronto) return pdfPronto;
    pdfPronto = new Promise((ok, erro) => {
      const s = document.createElement('script');
      s.src = 'assets/vendor/pdfjs/pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'assets/vendor/pdfjs/pdf.worker.min.js'; ok(window.pdfjsLib); };
      s.onerror = () => erro(new Error('Não foi possível carregar o leitor de PDF.'));
      document.head.appendChild(s);
    });
    return pdfPronto;
  }

  async function textoPdf(buf) {
    const pdfjs = await carregarPdf();
    const doc = await pdfjs.getDocument({ data: new Uint8Array(buf) }).promise;
    let t = '';
    for (let i = 1; i <= Math.min(doc.numPages, 10); i++) {
      const pg = await doc.getPage(i);
      const c = await pg.getTextContent();
      t += c.items.map((x) => x.str).join(' ') + '\n';
    }
    return t;
  }

  function textoDocx(buf) {
    const zip = XLSX.CFB.read(new Uint8Array(buf), { type: 'array' });
    const ent = XLSX.CFB.find(zip, 'word/document.xml') || XLSX.CFB.find(zip, '/word/document.xml');
    if (!ent) return '';
    const xml = new TextDecoder('utf-8').decode(ent.content);
    return xml.replace(/<\/w:p>/g, '\n').replace(/<w:tab\/>/g, ' ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
  }

  async function extrairTexto(arquivo) {
    const buf = await arquivo.arrayBuffer();
    const nome = arquivo.name.toLowerCase();
    if (arquivo.type === 'application/pdf' || nome.endsWith('.pdf')) return { texto: await textoPdf(buf), tipo: 'pdf' };
    if (nome.endsWith('.docx')) return { texto: textoDocx(buf), tipo: 'docx' };
    return { texto: '', tipo: 'imagem' };
  }

  // Datas no texto: 05/12/2026, 5-12-26, "5 de dezembro de 2026"
  function datasNoTexto(t) {
    const out = new Set();
    const pad = (n) => String(n).padStart(2, '0');
    for (const m of t.matchAll(/\b(\d{1,2})\s*[\/.\-]\s*(\d{1,2})\s*[\/.\-]\s*(\d{2,4})\b/g)) {
      let a = +m[3]; if (a < 100) a += 2000;
      if (+m[2] >= 1 && +m[2] <= 12 && +m[1] >= 1 && +m[1] <= 31) out.add(`${a}-${pad(m[2])}-${pad(m[1])}`);
    }
    const n = U.norm(t);
    for (const m of n.matchAll(/\b(\d{1,2})\s*(?:o|º)?\s*de\s+([a-z]+)\s+de\s+(\d{4})\b/g)) {
      const mes = MESES.indexOf(m[2]); if (mes >= 0) out.add(`${m[3]}-${pad(mes + 1)}-${pad(m[1])}`);
    }
    return [...out];
  }

  const familia = (m) => { const n = U.norm(m); return n.includes('suspens') ? 'suspensao' : n.includes('advert') ? 'advertencia' : n.includes('telegrama') || n.includes('convoca') || n.includes('abandono') ? 'convocacao' : n.includes('justa causa') ? 'justa causa' : 'outra'; };

  // Compara o texto do documento com o que o coordenador informou
  function conferir(texto, n, informado) {
    const t = ' ' + U.norm(texto).replace(/[^a-z0-9]+/g, ' ') + ' ';
    const tokens = U.norm(n.nome || '').split(/\s+/).filter((x) => x.length > 2 && !IGNORAR.has(x));
    const achados = tokens.filter((x) => t.includes(' ' + x + ' '));
    const re = String(n.id_contratado || '');
    const temRE = re.length >= 4 && (t.includes(' ' + re + ' ') || t.includes(' ' + re.replace(/^0+/, '') + ' '));
    const nomeOk = temRE || (tokens.length > 0 && achados.includes(tokens[0]) && achados.length >= Math.min(2, tokens.length));

    const fam = familia(informado.medida);
    const termos = { advertencia: ['advertencia'], suspensao: ['suspensao', 'suspenso', 'suspensa'], convocacao: ['telegrama', 'convocacao', 'convocamos', 'abandono', 'retorno'], 'justa causa': ['justa causa'], outra: [] }[fam];
    const medidaOk = termos.some((x) => t.includes(' ' + x));
    let diasOk = true;
    if (fam === 'suspensao' && informado.dias) {
      const d = +informado.dias;
      const ext = ['', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez'][d] || '';
      diasOk = new RegExp(`\\b0?${d}\\s*(\\(\\s*[a-z]+\\s*\\)\\s*)?dias?\\b`).test(t) || (ext && new RegExp(`\\b${ext}\\s+dias?\\b`).test(t)) || (d === 1 && /\bum\s+dia\b|\b1\s+dia\b/.test(t));
    }
    const datas = datasNoTexto(texto);
    const dataOk = !!informado.data && datas.includes(informado.data);
    const confirmado = nomeOk && medidaOk && dataOk && diasOk;
    const faltas = [];
    if (!nomeOk) faltas.push('nome do colaborador não encontrado');
    if (!medidaOk) faltas.push(`tipo de medida (${informado.medida}) não encontrado`);
    if (!diasOk) faltas.push(`quantidade de dias de suspensão (${informado.dias}) não encontrada`);
    if (!dataOk) faltas.push(datas.length ? `data informada (${U.dataBR(informado.data)}) não aparece no documento (datas encontradas: ${datas.slice(0, 4).map(U.dataBR).join(', ')})` : 'nenhuma data encontrada no documento');
    return {
      confirmado,
      nome: { ok: nomeOk, encontrados: achados, re: temRE },
      medida: { ok: medidaOk, familia: fam },
      dias: { ok: diasOk },
      data: { ok: dataOk, encontradas: datas.slice(0, 10) },
      resumo: confirmado ? 'Documento confere com a medida informada.' : 'Não confere: ' + faltas.join('; ') + '.'
    };
  }

  // Lê o arquivo; se não houver texto (imagem/digitalização), tenta a leitura por IA
  async function ler(arquivo, n, informado, caminho) {
    let texto = '', tipo = '', metodo = '';
    try { ({ texto, tipo } = await extrairTexto(arquivo)); metodo = tipo === 'pdf' ? 'texto do PDF' : tipo === 'docx' ? 'texto do Word' : ''; }
    catch (e) { console.warn('Leitura local falhou', e); }
    if (String(texto).replace(/\s+/g, '').length >= 40) {
      return { ...conferir(texto, n, informado), metodo, caracteres: texto.length };
    }
    // Imagem ou PDF digitalizado
    if (caminho && DB.lerDocumentoIA) {
      try {
        const r = await DB.lerDocumentoIA(caminho, { nome: n.nome, re: n.id_contratado, medida: informado.medida, data: informado.data, dias: informado.dias });
        if (r && r.texto) return { ...conferir(r.texto, n, informado), metodo: 'leitura por IA (imagem/digitalização)', caracteres: r.texto.length };
      } catch (e) { console.warn('Leitura por IA indisponível', e); }
    }
    return {
      confirmado: false, metodo: tipo === 'imagem' ? 'imagem' : 'PDF sem texto (digitalizado)',
      nome: { ok: false }, medida: { ok: false }, dias: { ok: false }, data: { ok: false, encontradas: [] },
      resumo: 'Não foi possível ler o texto do arquivo (foto ou digitalização). Envie o PDF gerado no computador ou peça à administração a conferência do documento.'
    };
  }

  window.Leitura = { ler, conferir, datasNoTexto, familia };
})();
