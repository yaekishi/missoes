/* Missões — backend Apps Script.
   Lê o Google Calendar do dono e guarda o estado do app numa planilha.
   Troque a senha abaixo pela sua (a mesma que vai na Config do app). */
var SEGREDO = 'TROQUE_PELA_SENHA';

function doGet() {
  return ContentService.createTextOutput('ok');
}

function doPost(e) {
  try {
    var corpo = JSON.parse(e.postData.contents || '{}');
    if (!SEGREDO || SEGREDO === 'TROQUE_PELA_SENHA' || corpo.segredo !== SEGREDO) {
      return respostaJson({ ok: false, erro: 'segredo invalido' });
    }
    if (corpo.acao === 'eventos') return respostaJson({ ok: true, eventos: listarEventos() });
    if (corpo.acao === 'salvarEstado') return salvarEstado(corpo);
    if (corpo.acao === 'lerEstado') return lerEstado();
    if (corpo.acao === 'comando') return registrarComando(corpo);
    if (corpo.acao === 'conversa') return lerConversa();
    if (corpo.acao === 'responder') return registrarResposta(corpo);
    if (corpo.acao === 'financeiro') return lerFinanceiro(corpo);
    return respostaJson({ ok: false, erro: 'acao desconhecida' });
  } catch (err) {
    return respostaJson({ ok: false, erro: String(err) });
  }
}

function respostaJson(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

/* Próximos 14 dias, todos os calendários do dono. */
function listarEventos() {
  var agora = new Date();
  var fim = new Date(agora.getTime() + 14 * 24 * 60 * 60 * 1000);
  var eventos = [];
  CalendarApp.getAllCalendars().forEach(function (cal) {
    cal.getEvents(agora, fim).forEach(function (ev) {
      eventos.push({
        id: ev.getId(),
        titulo: ev.getTitle() || '(sem título)',
        inicio: ev.getStartTime().toISOString(),
        fim: ev.getEndTime().toISOString(),
        diaInteiro: ev.isAllDayEvent(),
        local: ev.getLocation() || '',
        descricao: ev.getDescription() || '',
        calendario: cal.getName()
      });
    });
  });
  eventos.sort(function (a, b) { return a.inicio < b.inicio ? -1 : 1; });
  return eventos;
}

/* Estado do app na planilha "Missões — dados", aba Estado (A2 = JSON, B2 = atualizadoEm). */
function obterPlanilha() {
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('PLANILHA_ID');
  if (id) {
    try { return SpreadsheetApp.openById(id); } catch (e) { /* recria abaixo */ }
  }
  var planilha = SpreadsheetApp.create('Missões — dados');
  props.setProperty('PLANILHA_ID', planilha.getId());
  return planilha;
}
function obterAbaEstado() {
  var planilha = obterPlanilha();
  var aba = planilha.getSheetByName('Estado');
  if (!aba) {
    aba = planilha.insertSheet('Estado');
    aba.getRange('A1:B1').setValues([['estado', 'atualizadoEm']]);
  }
  return aba;
}
function salvarEstado(corpo) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var aba = obterAbaEstado();
    var atual = String(aba.getRange('B2').getValue() || '');
    if (atual && corpo.atualizadoEm && corpo.atualizadoEm < atual) {
      return respostaJson({ ok: true, gravou: false, motivo: 'nuvem mais nova' });
    }
    aba.getRange('A2').setValue(JSON.stringify(corpo.estado || {}));
    aba.getRange('B2').setValue(corpo.atualizadoEm || new Date().toISOString());
    return respostaJson({ ok: true, gravou: true });
  } finally {
    lock.releaseLock();
  }
}
function lerEstado() {
  var aba = obterAbaEstado();
  var bruto = aba.getRange('A2').getValue();
  var atualizadoEm = String(aba.getRange('B2').getValue() || '');
  if (!bruto) return respostaJson({ ok: true, estado: null, atualizadoEm: null });
  return respostaJson({ ok: true, estado: JSON.parse(bruto), atualizadoEm: atualizadoEm });
}

/* ---------- agente diário: fila de comandos + conversa ----------
   Fluxo: app manda acao:'comando' -> linha na aba Fila (status 'pendente')
   e na aba Conversa (autor 'Sidney'). O Muse lê a Fila direto na planilha,
   executa e responde gravando na Conversa (autor 'Muse') — pode ser direto
   na planilha ou via acao:'responder' {id, texto}. O app lê acao:'conversa'. */
function obterAba(nome, cabecalho) {
  var planilha = obterPlanilha();
  var aba = planilha.getSheetByName(nome);
  if (!aba) {
    aba = planilha.insertSheet(nome);
    aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
  }
  return aba;
}
function registrarComando(corpo) {
  var texto = String(corpo.texto || '').trim();
  if (!texto) return respostaJson({ ok: false, erro: 'comando vazio' });
  var id = 'cmd-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  var agora = new Date().toISOString();
  obterAba('Fila', ['id', 'data', 'texto', 'status']).appendRow([id, agora, texto, 'pendente']);
  obterAba('Conversa', ['id', 'data', 'autor', 'texto']).appendRow([id, agora, 'Sidney', texto]);
  return respostaJson({ ok: true, id: id });
}
function lerConversa() {
  var aba = obterAba('Conversa', ['id', 'data', 'autor', 'texto']);
  var valores = aba.getDataRange().getValues();
  var mensagens = [];
  for (var i = 1; i < valores.length; i++) {
    if (!valores[i][3]) continue;
    mensagens.push({ id: String(valores[i][0]), data: String(valores[i][1]),
                     autor: String(valores[i][2]), texto: String(valores[i][3]) });
  }
  return respostaJson({ ok: true, mensagens: mensagens.slice(-100) });
}
/* Uso do Muse: grava a resposta e marca o comando como respondido. */
function registrarResposta(corpo) {
  var texto = String(corpo.texto || '').trim();
  if (!texto) return respostaJson({ ok: false, erro: 'resposta vazia' });
  var id = 'resp-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  obterAba('Conversa', ['id', 'data', 'autor', 'texto'])
    .appendRow([id, new Date().toISOString(), 'Muse', texto]);
  if (corpo.id) {
    var fila = obterAba('Fila', ['id', 'data', 'texto', 'status']);
    var valores = fila.getDataRange().getValues();
    for (var i = 1; i < valores.length; i++) {
      if (String(valores[i][0]) === String(corpo.id)) fila.getRange(i + 1, 4).setValue('respondido');
    }
  }
  return respostaJson({ ok: true, id: id });
}

/* ---------- integração com o app Finanças ----------
   acao:'financeiro' {planilhaFinancasId}: o ID vem da Config do SidOS
   (guardado só no aparelho, nunca no código público). O script abre a
   planilha do Finanças (mesma conta Google), lê o estado na aba Estado
   (A2 = JSON, B2 = atualizadoEm) e calcula o status do ciclo atual com
   as MESMAS regras do app Finanças:
   - ciclo pelo salário: dia 22; sábado -> 21; domingo -> 23
   - total do mês = fixas devidas no ciclo (SEK) + faturas SEK dos
     cartões + transferência pra Fernanda (Nubank/BRL fora das contas)
   - fatura digitada manda; zerada com compras reais usa a estimada
   - falta pagar = total - já pago (fixas, cartões, transferência)
   - sobra = salário imputado do ciclo - total do mês
   Somente leitura: nunca grava nada na planilha do Finanças. */
function lerFinanceiro(corpo) {
  var id = String(corpo.planilhaFinancasId || '').trim();
  var m = id.match(/[-\w]{25,}/); /* aceita ID puro ou URL colada */
  if (!m) return respostaJson({ ok: false, erro: 'ID da planilha do Finanças não configurado' });
  var planilha;
  try { planilha = SpreadsheetApp.openById(m[0]); }
  catch (e) { return respostaJson({ ok: false, erro: 'não consegui abrir a planilha do Finanças (confira o ID)' }); }
  var aba = planilha.getSheetByName('Estado');
  if (!aba) return respostaJson({ ok: false, erro: 'planilha sem aba Estado — é a planilha certa do Finanças?' });
  var bruto = aba.getRange('A2').getValue();
  if (!bruto) return respostaJson({ ok: false, erro: 'estado do Finanças vazio na planilha' });
  var fin;
  try { fin = JSON.parse(bruto); }
  catch (e) { return respostaJson({ ok: false, erro: 'estado do Finanças ilegível' }); }
  var atualizadoEm = String(aba.getRange('B2').getValue() || '') ||
    (fin.atualizadoEm ? new Date(fin.atualizadoEm).toISOString() : null);
  return respostaJson({ ok: true, financeiro: calcularFinanceiro(fin, atualizadoEm) });
}
function finNum(v) { var n = Number(v); return isNaN(n) ? 0 : n; }
function finRound(v) { return Math.round(v * 100) / 100; }
function finPayday(ano, mes) { /* mes 0-11, datas em UTC pra não depender de fuso */
  var d = new Date(Date.UTC(ano, mes, 22));
  var ds = d.getUTCDay();
  if (ds === 6) d = new Date(Date.UTC(ano, mes, 21));
  else if (ds === 0) d = new Date(Date.UTC(ano, mes, 23));
  return d;
}
function finChave(d) {
  return d.getUTCFullYear() + '-' + ('0' + (d.getUTCMonth() + 1)).slice(-2) +
    '-' + ('0' + d.getUTCDate()).slice(-2);
}
function finCicloAtual() {
  var tz = Session.getScriptTimeZone() || 'Europe/Stockholm';
  var hojeTxt = Utilities.formatDate(new Date(), tz, 'yyyy-MM-dd').split('-');
  var hoje = new Date(Date.UTC(+hojeTxt[0], +hojeTxt[1] - 1, +hojeTxt[2]));
  var salarioMes = finPayday(hoje.getUTCFullYear(), hoje.getUTCMonth());
  var inicio, proximo;
  if (hoje >= salarioMes) {
    inicio = salarioMes;
    proximo = finPayday(hoje.getUTCFullYear(), hoje.getUTCMonth() + 1);
  } else {
    inicio = finPayday(hoje.getUTCFullYear(), hoje.getUTCMonth() - 1);
    proximo = salarioMes;
  }
  return { inicio: inicio, proximo: proximo, chave: finChave(inicio),
           diasRestantes: Math.round((proximo - hoje) / 86400000) };
}
function finDevido(f, ciclo) {
  if (f.inicioCiclo && ciclo.chave < f.inicioCiclo) return false;
  if (f.frequencia !== 'trimestral') return true;
  var mes = ciclo.inicio.getUTCMonth();
  if (f.vencimento && f.vencimento <= 21) mes = (mes + 1) % 12;
  var ancora = (f.mesAncora === undefined ? 11 : f.mesAncora);
  return ((mes - ancora) % 3 + 3) % 3 === 0;
}
function finValorFixa(fin, f, ciclo) {
  var informados = (fin.valoresVariaveisPorCiclo || {})[ciclo.chave] || {};
  if (informados[f.id] !== undefined) return finNum(informados[f.id]);
  var doCiclo = (fin.fixasValoresPorCiclo || {})[ciclo.chave] || {};
  return doCiclo[f.id] !== undefined ? finNum(doCiclo[f.id]) : finNum(f.valor);
}
function finEhHistorico(c) {
  return c.historico || String(c.id).indexOf('dez-') === 0 ||
    (c.loja || '').indexOf('planilha antiga') >= 0;
}
function finFatura(fin, cartao, ciclo) {
  var doCiclo = (fin.cartoesValoresPorCiclo || {})[ciclo.chave] || {};
  var digitada = doCiclo[cartao.id] !== undefined
    ? finNum(doCiclo[cartao.id]) : finNum(cartao.fatura);
  var estimada = 0;
  (fin.compras || []).forEach(function (c) {
    if (c.cartaoId !== cartao.id || finEhHistorico(c)) return;
    var d = new Date(c.data);
    if (!isNaN(d) && d >= ciclo.inicio && d < ciclo.proximo) estimada += finNum(c.valor);
  });
  return digitada === 0 && estimada > 0 ? estimada : digitada;
}
function finVencimento(dia, ciclo) {
  if (!dia) return null;
  var d = new Date(Date.UTC(ciclo.inicio.getUTCFullYear(), ciclo.inicio.getUTCMonth(), dia));
  if (d < ciclo.inicio) d = new Date(Date.UTC(ciclo.inicio.getUTCFullYear(), ciclo.inicio.getUTCMonth() + 1, dia));
  return finChave(d);
}
function calcularFinanceiro(fin, atualizadoEm) {
  var ciclo = finCicloAtual();
  var pagosFixas = (fin.pagosPorCiclo || {})[ciclo.chave] || {};
  var pagosCartoes = (fin.cartoesPagosPorCiclo || {})[ciclo.chave] || {};
  var totalFixas = 0, fixasPagas = 0, totalFixasBrl = 0, proximas = [];
  (fin.fixas || []).forEach(function (f) {
    if (!finDevido(f, ciclo)) return;
    var v = finValorFixa(fin, f, ciclo);
    if (f.moeda === 'BRL') { totalFixasBrl += v; return; }
    totalFixas += v;
    if (pagosFixas[f.id]) fixasPagas += v;
    else if (v > 0) proximas.push({ nome: f.nome, valor: v, moeda: 'SEK',
      vencimento: finVencimento(f.vencimento, ciclo), tipo: 'fixa' });
  });
  var totalCartoes = 0, cartoesPagos = 0, totalBrl = 0;
  (fin.cartoes || []).forEach(function (c) {
    var v = finFatura(fin, c, ciclo);
    if (c.moeda === 'BRL') { totalBrl += v; return; } /* Nubank fora das contas */
    totalCartoes += v;
    if (pagosCartoes[c.id]) cartoesPagos += v;
    else if (v > 0) proximas.push({ nome: c.nome, valor: v, moeda: 'SEK',
      vencimento: finVencimento(c.vencimento, ciclo), tipo: 'cartao' });
  });
  var transferencia = Math.max(0, finNum((fin.transferenciaFernandaPorCiclo || {})[ciclo.chave]));
  var transferenciaConfirmada = !!((fin.transferenciaFernandaPagaPorCiclo || {})[ciclo.chave]);
  var transferenciaPaga = transferenciaConfirmada ? transferencia : 0;
  if (transferencia > 0 && !transferenciaConfirmada)
    proximas.push({ nome: 'Transferência pra Fernanda', valor: transferencia,
      moeda: 'SEK', vencimento: null, tipo: 'transferencia' });
  proximas.sort(function (a, b) {
    return String(a.vencimento || '9999').localeCompare(String(b.vencimento || '9999'));
  });
  var totalMes = totalFixas + totalCartoes + transferencia;
  var salarioBruto = (fin.salarioPorCiclo || {})[ciclo.chave];
  var salario = salarioBruto === undefined ? null : finNum(salarioBruto);
  return {
    ciclo: ciclo.chave, cicloInicio: finChave(ciclo.inicio),
    proximoSalario: finChave(ciclo.proximo), diasRestantes: ciclo.diasRestantes,
    salario: salario, totalMes: finRound(totalMes),
    totalFixas: finRound(totalFixas), fixasPagas: finRound(fixasPagas),
    totalCartoes: finRound(totalCartoes), cartoesPagos: finRound(cartoesPagos),
    faltaPagar: finRound((totalFixas - fixasPagas) + (totalCartoes - cartoesPagos) +
      (transferencia - transferenciaPaga)),
    sobra: salario === null ? null : finRound(salario - totalMes),
    transferenciaFernanda: transferencia,
    transferenciaConfirmada: transferenciaConfirmada,
    totalBrl: totalBrl, totalFixasBrl: totalFixasBrl,
    proximasContas: proximas.slice(0, 6),
    atualizadoEm: atualizadoEm, buscadoEm: new Date().toISOString()
  };
}
