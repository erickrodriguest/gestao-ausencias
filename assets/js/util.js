// Utilitários compartilhados
(function () {
  const U = {};

  U.norm = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

  U.esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Corrige textos com acentuação corrompida (ex.: "MACAÃ‰" → "MACAÉ")
  const CP1252 = { '€': 0x80, '‚': 0x82, 'ƒ': 0x83, '„': 0x84, '…': 0x85, '†': 0x86, '‡': 0x87, 'ˆ': 0x88, '‰': 0x89, 'Š': 0x8a, '‹': 0x8b, 'Œ': 0x8c, 'Ž': 0x8e, '‘': 0x91, '’': 0x92, '“': 0x93, '”': 0x94, '•': 0x95, '–': 0x96, '—': 0x97, '˜': 0x98, '™': 0x99, 'š': 0x9a, '›': 0x9b, 'œ': 0x9c, 'ž': 0x9e, 'Ÿ': 0x9f };
  U.fixTexto = (s) => {
    if (typeof s !== 'string') return s;
    s = s.trim();
    if (!/[ÃÂ][\u0080-\u00ff€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]/.test(s)) return s;
    try {
      const bytes = [];
      for (const ch of s) {
        const c = ch.charCodeAt(0);
        if (c < 256) bytes.push(c); else if (CP1252[ch] !== undefined) bytes.push(CP1252[ch]); else return s;
      }
      const out = new TextDecoder('utf-8', { fatal: true }).decode(new Uint8Array(bytes));
      return out;
    } catch (e) { return s; }
  };

  U.pad = (n) => String(n).padStart(2, '0');
  U.isoData = (y, m, d) => `${y}-${U.pad(m)}-${U.pad(d)}`;

  // Competência: período de ponto do dia 16 ao dia 15 → mês do dia 15
  U.competencia = (iso) => {
    const corte = (window.APP_CONFIG && APP_CONFIG.DIA_INICIO_COMPETENCIA) || 16;
    let [y, m, d] = iso.split('-').map(Number);
    if (d >= corte) { m += 1; if (m > 12) { m = 1; y += 1; } }
    return `${y}-${U.pad(m)}-01`;
  };
  const MESES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
  U.rotuloComp = (c) => { if (!c) return ''; const [y, m] = c.split('-'); return `${MESES[+m - 1]}/${y}`; };
  U.rotuloCompLongo = (c) => { const [y, m] = c.split('-'); return `${U.pad(m)}/${y}`; };
  U.periodoComp = (c) => {
    const corte = (window.APP_CONFIG && APP_CONFIG.DIA_INICIO_COMPETENCIA) || 16;
    let [y, m] = c.split('-').map(Number);
    let py = y, pm = m - 1; if (pm < 1) { pm = 12; py -= 1; }
    return `${U.pad(corte)}/${U.pad(pm)}/${py} a ${U.pad(corte - 1)}/${U.pad(m)}/${y}`;
  };
  U.diaSemana = (iso) => { const [y, m, d] = iso.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };
  U.dataBR = (iso) => { if (!iso) return ''; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
  U.dataHoraBR = (ts) => { if (!ts) return ''; const d = new Date(ts); return d.toLocaleDateString('pt-BR') + ' ' + d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }); };

  const nf0 = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 0 });
  const nf1 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const nf2 = new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  U.n0 = (v) => nf0.format(v || 0);
  U.n1 = (v) => nf1.format(v || 0);
  U.n2 = (v) => nf2.format(v || 0);
  U.horas = (v) => nf1.format(v || 0) + ' h';
  // Big numbers: 1.234 / 12,3 mil
  U.grande = (v) => (Math.abs(v) >= 100000 ? nf1.format(v / 1000) + ' mil' : nf0.format(Math.round(v || 0)));
  U.pct = (v) => nf1.format(v || 0) + '%';

  U.toast = (msg, erro) => {
    const t = document.createElement('div');
    t.className = 'toast' + (erro ? ' erro' : '');
    t.textContent = msg;
    document.body.appendChild(t);
    setTimeout(() => t.remove(), erro ? 7000 : 4000);
  };

  U.msg = (el, tipo, texto) => {
    if (!el) return;
    if (!texto) { el.className = 'hidden'; el.textContent = ''; return; }
    el.className = 'msg msg-' + tipo;
    el.textContent = texto;
  };

  U.senhaValida = (s) => typeof s === 'string' && s.length >= 8 && /[A-Za-z]/.test(s) && /\d/.test(s);
  U.emailValido = (e) => /^[^\s@]+@manserv\.com\.br$/i.test(String(e || '').trim());

  U.sha256 = async (txt) => {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(txt));
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  };

  U.baixarCSV = (nome, linhas) => {
    const csv = linhas.map((l) => l.map((c) => {
      const s = String(c ?? '');
      return /[;"\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
    }).join(';')).join('\n');
    const blob = new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = nome; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  // Categorias de ausência e cores (paleta do guia Manserv)
  U.CATEGORIAS = [
    { id: 'Falta injustificada', cor: '#ff460a' },
    { id: 'Atestado médico', cor: '#232323' },
    { id: 'Falta compensada (BH)', cor: '#ffa78b' },
    { id: 'Atraso', cor: '#9c3022' },
    { id: 'Saída antecipada', cor: '#416e7d' },
    { id: 'Outras ausências', cor: '#19365b' }
  ];
  U.corCat = (c) => (U.CATEGORIAS.find((x) => x.id === c) || { cor: '#9e708b' }).cor;

  U.SVG = {
    dash: '<svg viewBox="0 0 24 24"><path d="M3 21h18M5 17V10M10 17V5M15 17v-8M20 17v-4"/></svg>',
    sug: '<svg viewBox="0 0 24 24"><path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.8.8 1 1.6 1 2.5h6c0-.9.2-1.7 1-2.5A6 6 0 0 0 12 3z"/></svg>',
    imp: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7 10l5 5 5-5M4 17v4h16v-4"/></svg>',
    usu: '<svg viewBox="0 0 24 24"><path d="M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM2 21v-2a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v2M16 3.5a4 4 0 0 1 0 7M22 21v-2a5 5 0 0 0-3.5-4.8"/></svg>',
    hist: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM4 9h16M9 9v11"/></svg>',
    duv: '<svg viewBox="0 0 24 24"><path d="M3 4h18v13H8l-5 4zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5M12 14.5v.5"/></svg>',
    med: '<svg viewBox="0 0 24 24"><path d="M4 4h16v16H4zM12 8v8M8 12h8"/></svg>',
    plano: '<svg viewBox="0 0 24 24"><path d="M9 4h6v3H9zM7 5H5v16h14V5h-2M8.5 13l2.5 2.5 5-5"/></svg>',
    up: '<svg viewBox="0 0 48 48"><path d="M24 32V8M14 18l10-10 10 10M8 30v10h32V30"/></svg>'
  };

  window.U = U;
})();
