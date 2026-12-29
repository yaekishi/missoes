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
