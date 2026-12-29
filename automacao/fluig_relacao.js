// Roda na página http://fluig.manserv.com.br/portal/p/1/relacao-colaboradores (usuário já logado).
// Consulta a relação de cada UT, baixa o Excel único (igual à aba "Relação de Colaboradores")
// e prepara o botão que baixa o .csv enxuto do sistema (só RE, nome, cargo, UT, situação, admissão e demissão).
window.__relRes = null;
(async () => {
const UTS = "00.0177.098,00.0177.132,00.0177.214,00.0177.225,07.0269.040,07.0269.041,07.0269.185,07.0269.186,07.0291.011,07.0430.001,07.0430.003,07.0430.004,07.0430.005,07.0490.001,07.0494.001,07.0494.002,07.0538.003,07.0596.000,07.0599.001,07.0599.002,07.0599.003,07.0647.002,07.0647.003,07.0647.005,07.0647.007,07.0664.005,07.0664.006,07.0669.000,07.0669.001,07.0669.003,07.0689.000,07.0689.001,07.0716.000,07.0716.002,07.0716.003,07.0737.000,07.0764.000,07.0776.002,07.0776.005,07.0776.007,07.0790.003,07.0790.004,07.0790.005,07.0790.006,07.0793.000,07.0793.001,07.0804.004,07.0813.000,07.0814.000,07.0814.001,07.0827.000,07.0831.000,07.0850.000,07.0850.001,07.0854.000,07.0854.001,07.0860.000,07.0874.003,07.0874.004,07.0874.005,07.0874.006,07.0874.007,07.0883.000,07.0883.001,07.0883.002,07.0883.003,07.0889.000,07.0889.001".split(',');
const L = "CODCOLIGADA|CODIGO COLIGADA;NOMECODCOLIGADA|COLIGADA;RE|RE;NOMEFUNC|FUNCIONÁRIO;NOMEESTADOCIVIL|ESTADO CIVIL;NOMEFUNCAO|FUNÇAO;CPF|CPF;RG|RG;SALARIO|SALÁRIO;DATAADMISSAO|ADMISSAO;DATADEMISSAO|DEMISSÃO;NOMESITUACAO|SITUAÇÃO;RUA|RUA;NUMERO|NÚMERO;COMPLEMENTO|COMPLEMENTO;BAIRRO|BAIRRO;CEP|CEP;NOMEMUNICIPIOEND|MUNICÍPIO;UFEND|UF;NOMEESTADOEND|ESTADO;TELRESIDENCIAL|TEL RESIDÊNCIAL;TELCELULAR|TEL CELULAR;EMAIL|E-MAIL;CALCULOJORNADA|CALCULO JORNADA;CODSECAO|COD SECAO;NOMESECAO|SECAO;CODSINDICATO|COD SINDICATO;NOMESINDICATO|SINDICATO;NOMEGRAUINSTRUCAO|GRAU INSTRUÇÃO;PRAZOEXPER|PRAZO EXPER;EXPERIENCIA1|EXPERIENCIA1;EXPERIENCIA2|EXPERIENCIA2;FIMPRAZOCONTR|FIM PRAZO CONTR;NOMEHORARIO|HORARIO;PISPASEP|PISPASEP;CARTIDENTIDADE|CARTEIRA IDENTIDADE;DTNASCIMENTO|DATA NASCIMENTO;ASSISTENCIA_MEDICA|ASSISTENCIA MEDICA;ASSISTENCIA_ODONTOLOGICA|ASSISTENCIA ODONTOLOGICA;SEGVIDA|SEGURO DE VIDA;TIPOVRVA|VR/VA;TIPOVT|VT;PERICULOSIDADE|PERICULOSIDADE;INSALUBRIDADE|INSALUBRIDADE;DEFICIENTEAUDITIVO|DEFICIENTE AUDITIVO;DEFICIENTEFALA|DEFICIENTE FALA;DEFICIENTEFISICO|DEFICIENTE FISICO;DEFICIENTEMENTAL|DEFICIENTE MENTAL;DEFICIENTEMOBREDUZIDA|DEFICIENTE MOB REDUZIDA;DEFICIENTEVISUAL|DEFICIENTE VISUAL;DEFICIENTEINTELECTUAL|DEFICIENTE INTELECTUAL;CNH|CNH;TIPOCNH|TIPO CNH;DT_PRIMEIRA_CNH|DATA PRIMEIRA CNH;VENCIMENTO_CNH|VENCIMENTO CNH";
const COLS = L.split(';').map((s) => { const [f, t] = s.split('|'); return { f, t }; });
const C = (a, b) => DatasetFactory.createConstraint(a, b, b, ConstraintType.MUST);
const q = (ds, col, cc) => new Promise((res) => DatasetFactory.getDataset(ds, null, [C('CODCOLIGADA', col), C('CODCCUSTO', cc)], null, {
  success: (d) => res(d.columns.includes('ERRO') ? [] : d.values), error: () => res(null) }));
const rel = {}, dem = {}, falhas = [];
async function ut(cc) {
  for (const col of ['2', '7', '1', '3', '4', '5', '6', '8']) {
    const v = await q('ds_rm_wcm_relacao_colaboradores_ut', col, cc);
    if (v === null) { falhas.push(cc); return; }
    if (v.length) { rel[cc] = v; dem[cc] = (await q('ds_rm_wcm_relacao_colaboradores_ut_demitidos', col, cc)) || []; return; }
  }
  rel[cc] = [];
}
const t0 = Date.now(), fila = [...UTS];
await Promise.all([1, 2, 3, 4].map(async () => { while (fila.length) await ut(fila.shift()); }));
const hoje = new Date(Date.now() - 3 * 3600e3).toISOString().slice(0, 10);

// 1) Excel único, igual à aba "Relação de Colaboradores" (só ativos/afastados, como a consulta da tela)
const rows = [{ cells: [{ value: 'Nome da Origem', bold: true }, ...COLS.map((c) => ({ value: c.t, bold: true }))] }];
for (const [cc, vs] of Object.entries(rel)) for (const v of vs) rows.push({ cells: [{ value: 'UT ' + cc }, ...COLS.map((c) => ({ value: v[c.f] == null ? '' : v[c.f] }))] });
const wb = new kendo.ooxml.Workbook({ sheets: [{ name: 'Relação de Colaboradores', columns: [{ autoWidth: true }, ...COLS.map(() => ({ autoWidth: true }))], rows, filter: { from: 0, to: COLS.length } }] });
kendo.saveAs({ dataURI: wb.toDataURL(), fileName: 'Relacao de Colaboradores ' + hoje + '.xlsx' });

// 2) CSV enxuto do sistema: ativos + demitidos (ativos têm prioridade)
const esc = (s) => String(s == null ? '' : s).replace(/[;\r\n"]/g, ' ').trim();
const vistos = new Set(), csv = ['id_contratado;coligada;re;nome;cod_secao;situacao;admissao;demissao;ut_consultada;funcao'];
const add = (cc, v, sit) => {
  const re = String(v.RE || '').replace(/\D/g, '').padStart(6, '0'), id = String(v.CODCOLIGADA) + re;
  if (!v.NOMEFUNC || vistos.has(id)) return; vistos.add(id);
  csv.push([id, v.CODCOLIGADA, re, esc(v.NOMEFUNC), esc(v.CODSECAO), esc(sit || v.NOMESITUACAO), esc(v.DATAADMISSAO).slice(0, 10), esc(v.DATADEMISSAO).slice(0, 10), cc, esc(v.NOMEFUNCAO)].join(';'));
};
for (const [cc, vs] of Object.entries(rel)) vs.forEach((v) => add(cc, v));
for (const [cc, vs] of Object.entries(dem)) vs.forEach((v) => add(cc, v, v.NOMESITUACAO || 'Demitido'));
document.getElementById('__btnSistema')?.remove();
const b = document.createElement('button'); b.id = '__btnSistema'; b.textContent = 'BAIXAR ARQUIVO DO SISTEMA';
b.style.cssText = 'position:fixed;top:120px;left:300px;z-index:99999;padding:20px 40px;font-size:18px;background:#e8590c;color:#fff;border:0;border-radius:8px';
b.onclick = () => { const blob = new Blob(['\ufeff' + csv.join('\r\n')], { type: 'text/csv;charset=utf-8' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'relacao_colaboradores_sistema_' + hoje + '.csv'; document.body.appendChild(a); a.click(); a.remove(); b.textContent = 'OK'; };
document.body.appendChild(b);
window.__relRes = { segundos: Math.round((Date.now() - t0) / 1000), ativos: rows.length - 1, linhas_sistema: csv.length - 1,
   uts_com_gente: Object.values(rel).filter((v) => v.length).length, uts_vazias: Object.values(rel).filter((v) => !v.length).length, falhas: falhas.length, hoje };
})().catch((e) => { window.__relRes = { erro: String(e && e.message || e) }; });
'iniciado';
