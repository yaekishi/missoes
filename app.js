'use strict';
/* SidOS — app pessoal do Sidney (antes Missões). Dados no aparelho + nuvem
   (planilha do Apps Script). Repo público só com código: URL e senha só no aparelho.
   A chave de dados continua 'missoes-v1' pra não perder nada na troca de nome. */
var CHAVE = 'missoes-v1';
var estado = null;
var editandoId = null;
var mapa = null, camadaMarcadores = null;
var marcadorJogador = null, posicaoJogador = null, anguloJogador = 0;

function vidaPadrao() {
  return {
    metas: [
      { id: 'emergencia', nome: 'Emergência', icone: '🛟', guardado: 0, meta: 0, aporte: 0 },
      { id: 'pc-gamer', nome: 'PC gamer', icone: '🎮', guardado: 0, meta: 0, aporte: 0 }
    ],
    trabalho: { turno: '', nota: '' },
    projeto: { status: 'Aguardando pagamento (conferir 10/01)', nota: '' }
  };
}
function padrao() {
  return { versao: 1, missoes: [], eventos: [], concluidas: {}, xp: 0, dinheiro: 0,
           geo: {}, financeiro: null, vida: vidaPadrao(), retornoSuecia2027: false,
           config: { url: '', senha: '', planilhaFinancasId: '' }, atualizadoEm: null };
}
function garantirVida() {
  var v = vidaPadrao();
  if (!estado.vida || typeof estado.vida !== 'object') estado.vida = v;
  if (!Array.isArray(estado.vida.metas) || !estado.vida.metas.length) estado.vida.metas = v.metas;
  if (!estado.vida.trabalho) estado.vida.trabalho = v.trabalho;
  if (!estado.vida.projeto) estado.vida.projeto = v.projeto;
}
/* Migração única (v11): missões de retorno pra Suécia — férias no Brasil
   até 20/01/2027. IDs fixos retorno-* + flag estado.retornoSuecia2027:
   injeta só as que faltam e nunca duplica em reaberturas. Se ele apagar
   uma missão depois, a flag impede que ela volte. */
function migrarRetornoSuecia() {
  if (estado.retornoSuecia2027) return false;
  if (!Array.isArray(estado.missoes)) estado.missoes = [];
  var novas = [
    { id: 'retorno-contas-swedbank', dia: '2026-12-30', hora: '09:00', dinheiro: 150, xp: 75, dificuldade: 'normal',
      titulo: 'Conferir leasing 01/01 e eletricidade 30/12 pagos no Swedbank' },
    { id: 'retorno-leonardo-pendencia', dia: '2027-01-05', hora: '09:00', dinheiro: 200, xp: 100, dificuldade: 'dificil',
      titulo: 'Resolver pendência do projeto do Leonardo (pagamento/equipamento)' },
    { id: 'retorno-console-tunado', dia: '2027-01-08', hora: '09:00', dinheiro: 100, xp: 50, dificuldade: 'facil',
      titulo: 'Conferir encomenda Console Tunado (chega antes da volta?)' },
    { id: 'retorno-leonardo-pagamento', dia: '2027-01-10', hora: '09:00', dinheiro: 150, xp: 75, dificuldade: 'normal',
      titulo: 'Conferir pagamento do Leonardo' },
    { id: 'retorno-compras-brasil', dia: '2027-01-12', hora: '10:00', dinheiro: 150, xp: 75, dificuldade: 'normal',
      titulo: 'Comprar o que só tem no Brasil (+ pedidos da Fernanda)' },
    { id: 'retorno-nubank-pix', dia: '2027-01-14', hora: '09:00', dinheiro: 150, xp: 75, dificuldade: 'normal',
      titulo: 'Pagar fatura do Nubank e organizar Pix/real que sobrou' },
    { id: 'retorno-documentos', dia: '2027-01-16', hora: '09:00', dinheiro: 100, xp: 50, dificuldade: 'facil',
      titulo: 'Conferir passaporte e residence permit' },
    { id: 'retorno-despedida-malas', dia: '2027-01-18', hora: '10:00', dinheiro: 200, xp: 100, dificuldade: 'dificil',
      titulo: 'Despedida da família / última visita; pesar malas' },
    { id: 'retorno-checkin', dia: '2027-01-19', hora: '09:00', dinheiro: 100, xp: 50, dificuldade: 'facil',
      titulo: 'Check-in do voo' },
    { id: 'retorno-voo', dia: '2027-01-20', hora: '08:00', dinheiro: 300, xp: 150, dificuldade: 'epica',
      titulo: 'Voo de volta pra Suécia ✈️' },
    { id: 'retorno-ravena-andre', dia: '2027-01-21', hora: '10:00', dinheiro: 200, xp: 100, dificuldade: 'normal',
      titulo: 'Buscar a Ravena com o André e acertar o pet sitter' },
    { id: 'retorno-mercado-semana', dia: '2027-01-21', hora: '11:00', dinheiro: 100, xp: 50, dificuldade: 'facil',
      titulo: 'Mercado da primeira semana' },
    { id: 'retorno-bitiba', dia: '2027-01-22', hora: '09:00', dinheiro: 100, xp: 50, dificuldade: 'facil',
      titulo: 'Pedido bitiba (selos vencem hoje, 120 SEK)' },
    { id: 'retorno-kamiq', dia: '2027-01-22', hora: '10:00', dinheiro: 150, xp: 75, dificuldade: 'normal',
      titulo: 'Conferir o Kamiq: bateria, pneus de inverno, aquecimento' },
    { id: 'retorno-scania', dia: '2027-01-23', hora: '08:00', dinheiro: 200, xp: 100, dificuldade: 'normal',
      titulo: 'Voltar à rotina Scania: turno, crachá, marmita' }
  ];
  novas.forEach(function (m) {
    var existe = estado.missoes.some(function (x) { return x.id === m.id; });
    if (!existe) estado.missoes.push(Object.assign({ local: '' }, m));
  });
  estado.retornoSuecia2027 = true;
  return true;
}
function carregar() {
  try {
    var bruto = localStorage.getItem(CHAVE) || localStorage.getItem(CHAVE + '-backup');
    estado = bruto ? Object.assign(padrao(), JSON.parse(bruto)) : padrao();
  } catch (e) { estado = padrao(); }
  if (!estado.config) estado.config = { url: '', senha: '', planilhaFinancasId: '' };
  if (estado.config.planilhaFinancasId === undefined) estado.config.planilhaFinancasId = '';
  garantirVida();
  if (migrarRetornoSuecia()) salvar(false);
}
function salvar(carimbar) {
  if (carimbar !== false) estado.atualizadoEm = new Date().toISOString();
  var texto = JSON.stringify(estado);
  try { localStorage.setItem(CHAVE, texto); localStorage.setItem(CHAVE + '-backup', texto); } catch (e) {}
  if (carimbar !== false) agendarEnvio();
}
function $(id) { return document.getElementById(id); }
function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
  return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
function hojeISO(offset) {
  var d = new Date(); d.setDate(d.getDate() + (offset || 0));
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
}
function nivel() { return Math.floor(Math.sqrt(estado.xp / 100)) + 1; }
function xpNoNivel() { var n = nivel() - 1; return { atual: estado.xp - n * n * 100, total: (n + 1) * (n + 1) * 100 - n * n * 100 }; }

/* ---------- missões unificadas (manuais + agenda) ---------- */
function todasMissoes() {
  var manuais = estado.missoes.map(function (m) {
    return { id: m.id, titulo: m.titulo, dia: m.dia, hora: m.hora || '', local: m.local || '',
             dinheiro: m.dinheiro || 0, xp: m.xp || 0, dificuldade: m.dificuldade || 'normal',
             origem: 'manual', feita: !!estado.concluidas[m.id] };
  });
  var agenda = (estado.eventos || []).map(function (ev) {
    var inicio = new Date(ev.inicio);
    var dia = inicio.getFullYear() + '-' + String(inicio.getMonth() + 1).padStart(2, '0') + '-' + String(inicio.getDate()).padStart(2, '0');
    var hora = ev.diaInteiro ? '' : String(inicio.getHours()).padStart(2, '0') + ':' + String(inicio.getMinutes()).padStart(2, '0');
    var id = 'ev-' + ev.id;
    return { id: id, titulo: ev.titulo, dia: dia, hora: hora, local: ev.local || '',
             dinheiro: 150, xp: 75, dificuldade: 'normal', origem: 'agenda',
             feita: !!estado.concluidas[id] };
  });
  return manuais.concat(agenda).concat(missoesSistema()).sort(function (a, b) {
    return (a.dia + a.hora).localeCompare(b.dia + b.hora);
  });
}
function atrasada(m) {
  if (m.feita) return false;
  var limite = new Date(m.dia + 'T' + (m.hora || '23:59') + ':00');
  return limite < new Date();
}
function estrelas() {
  var n = todasMissoes().filter(atrasada).length;
  return Math.min(5, n);
}

function render() {
  $('hud-dinheiro').textContent = '$' + estado.dinheiro.toLocaleString('pt-BR');
  $('hud-nivel').textContent = 'Nv ' + nivel();
  var e = estrelas();
  $('hud-estrelas').textContent = e ? '★'.repeat(e) + '☆'.repeat(5 - e) : '';
  var x = xpNoNivel();
  $('hud-xp-barra').style.width = Math.min(100, x.total ? (x.atual / x.total) * 100 : 0) + '%';
  $('config-resumo').textContent = estado.config.url
    ? 'URL configurada ••• · senha definida •••' +
      (estado.config.planilhaFinancasId ? ' · Finanças conectado 💰' : ' · Finanças não conectado')
    : 'URL não configurada';

  var lista = todasMissoes();
  var grupos = [
    { nome: '⭐ Procurado — atrasadas', filtro: function (m) { return atrasada(m); } },
    { nome: 'Hoje', filtro: function (m) { return !atrasada(m) && m.dia === hojeISO(0); } },
    { nome: 'Amanhã', filtro: function (m) { return m.dia === hojeISO(1); } },
    { nome: 'Esta semana', filtro: function (m) { return m.dia > hojeISO(1) && m.dia <= hojeISO(7); } },
    { nome: 'Depois', filtro: function (m) { return m.dia > hojeISO(7); } },
    { nome: 'Concluídas', filtro: function (m) { return m.feita && m.dia < hojeISO(0); } }
  ];
  var usados = {}, html = '';
  grupos.forEach(function (g) {
    var itens = lista.filter(function (m) { return !usados[m.id] && g.filtro(m); });
    if (!itens.length) return;
    html += '<div class="grupo-titulo">' + esc(g.nome) + '</div>';
    itens.forEach(function (m) { usados[m.id] = true; html += cardMissao(m); });
  });
  $('lista-missoes').innerHTML = html ||
    '<div class="vazio">🎯 Nenhuma missão por aqui.<br>Crie uma missão ou sincronize sua agenda na Config.</div>';
  ligarCards();
  renderHoje();
  renderVida();
}
function cardMissao(m) {
  var data = m.dia.split('-').reverse().slice(0, 2).join('/');
  var selos = '<span class="selo">' + (m.origem === 'agenda' ? '📅 Agenda' :
    m.origem === 'sistema' ? '⚙️ SidOS' : '🎯 Missão') + '</span>' +
    '<span class="selo">' + esc(m.dificuldade) + '</span>' +
    (atrasada(m) ? '<span class="selo atrasada">ATRASADA ⭐</span>' : '');
  return '<article class="missao ' + m.origem + (atrasada(m) ? ' atrasada' : '') + (m.feita ? ' feita' : '') + '" data-id="' + esc(m.id) + '">' +
    '<div class="missao-topo"><div><div class="missao-nome">' + esc(m.titulo) + '</div>' +
    '<div class="missao-meta">' + selos + '<br>🗓️ ' + data + (m.hora ? ' às ' + esc(m.hora) : '') +
    (m.local ? '<br>📍 ' + esc(m.local) : '') + '</div></div>' +
    '<div class="missao-recompensa">$' + m.dinheiro + '<br><small>+' + m.xp + ' XP</small></div></div>' +
    '<div class="missao-acoes">' +
    (m.feita
      ? '<button class="btn-desfazer">↩ Desfazer</button>'
      : '<button class="btn-concluir">✓ Concluir missão</button>') +
    (m.local ? '<button class="btn-navegar">🧭 Navegar</button><button class="btn-ir btn-icone-ext btn-google-icone" title="Google Maps" aria-label="Google Maps">G</button>' +
      '<button class="btn-waze btn-icone-ext btn-waze-icone" title="Waze" aria-label="Waze">W</button><button class="btn-mapa">🗺️</button>' : '') +
    (m.origem === 'manual' ? '<button class="btn-editar">✏️</button>' : '') +
    '</div></article>';
}
function ligarCards() {
  document.querySelectorAll('.missao').forEach(function (card) {
    var id = card.getAttribute('data-id');
    var m = todasMissoes().filter(function (x) { return x.id === id; })[0];
    if (!m) return;
    var b;
    if ((b = card.querySelector('.btn-concluir'))) b.onclick = function () { concluir(m); };
    if ((b = card.querySelector('.btn-desfazer'))) b.onclick = function () { desfazer(m); };
    if ((b = card.querySelector('.btn-navegar'))) b.onclick = function () { abrirNavegacao(m); };
    if ((b = card.querySelector('.btn-ir'))) b.onclick = function () { abrirRota(m.local); };
    if ((b = card.querySelector('.btn-waze'))) b.onclick = function () { abrirWaze(m.local); };
    if ((b = card.querySelector('.btn-mapa'))) b.onclick = function () { irParaAba('mapa'); mostrarNoMapa(m); };
    if ((b = card.querySelector('.btn-editar'))) b.onclick = function () { abrirEditor(m.id); };
  });
}
function concluir(m) {
  estado.concluidas[m.id] = true;
  if (!estado.concluidasEm) estado.concluidasEm = {};
  estado.concluidasEm[m.id] = new Date().toISOString();
  estado.dinheiro += m.dinheiro; estado.xp += m.xp;
  salvar(); render();
  $('concluida-nome').textContent = m.titulo;
  $('concluida-recompensa').textContent = '+$' + m.dinheiro + ' · +' + m.xp + ' XP';
  $('overlay-concluida').hidden = false;
}
function desfazer(m) {
  delete estado.concluidas[m.id];
  if (estado.concluidasEm) delete estado.concluidasEm[m.id];
  estado.dinheiro = Math.max(0, estado.dinheiro - m.dinheiro);
  estado.xp = Math.max(0, estado.xp - m.xp);
  salvar(); render();
}
function abrirRota(local) {
  window.open('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(local), '_blank');
}
function abrirWaze(local) {
  geocodificar(local).then(function (p) {
    var url = p ? 'https://waze.com/ul?ll=' + p.lat + ',' + p.lng + '&navigate=yes'
                : 'https://waze.com/ul?q=' + encodeURIComponent(local) + '&navigate=yes';
    window.open(url, '_blank');
  });
}

/* ---------- editor ---------- */
function abrirEditor(id) {
  editandoId = id || null;
  var m = id ? estado.missoes.filter(function (x) { return x.id === id; })[0] : null;
  $('modal-missao-titulo').textContent = m ? 'Editar missão' : 'Nova missão';
  $('f-titulo').value = m ? m.titulo : '';
  $('f-dia').value = m ? m.dia : hojeISO(0);
  $('f-hora').value = m ? (m.hora || '') : '';
  $('f-local').value = m ? (m.local || '') : '';
  $('f-dinheiro').value = m ? m.dinheiro : 100;
  $('f-xp').value = m ? m.xp : 50;
  $('f-dificuldade').value = m ? m.dificuldade : 'normal';
  $('btn-apagar-missao').hidden = !m;
  $('modal-missao').hidden = false;
}
function salvarMissao() {
  var titulo = $('f-titulo').value.trim();
  if (!titulo) { alert('Dê um título pra missão.'); return; }
  var dados = { titulo: titulo, dia: $('f-dia').value || hojeISO(0), hora: $('f-hora').value,
    local: $('f-local').value.trim(), dinheiro: Math.max(0, Number($('f-dinheiro').value) || 0),
    xp: Math.max(0, Number($('f-xp').value) || 0), dificuldade: $('f-dificuldade').value };
  if (editandoId) {
    var m = estado.missoes.filter(function (x) { return x.id === editandoId; })[0];
    if (m) Object.assign(m, dados);
  } else {
    dados.id = 'm-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    estado.missoes.push(dados);
  }
  salvar(); $('modal-missao').hidden = true; render();
}

/* ---------- mapa estilo GTA ---------- */
function iniciarMapa() {
  if (mapa || typeof L === 'undefined') return;
  mapa = L.map('mapa', { zoomControl: false }).setView([-23.55, -46.63], 12);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    attribution: '© OpenStreetMap', maxZoom: 19
  }).addTo(mapa);
  camadaMarcadores = L.layerGroup().addTo(mapa);
  if (navigator.geolocation) {
    var centrou = false, tratouErro = false;
    navigator.geolocation.watchPosition(function (pos) {
      var anterior = posicaoJogador;
      posicaoJogador = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      if (pos.coords.heading != null && !isNaN(pos.coords.heading)) anguloJogador = pos.coords.heading;
      else if (anterior && haversine(anterior, posicaoJogador) > 5) anguloJogador = rumo(anterior, posicaoJogador);
      if (!marcadorJogador) {
        marcadorJogador = L.marker([posicaoJogador.lat, posicaoJogador.lng],
          { icon: iconeJogador(anguloJogador), zIndexOffset: 1000 })
          .addTo(mapa).bindPopup('Você está aqui');
      } else {
        marcadorJogador.setLatLng([posicaoJogador.lat, posicaoJogador.lng]);
        marcadorJogador.setIcon(iconeJogador(anguloJogador));
      }
      if (!centrou) {
        centrou = true;
        mapa.setView([posicaoJogador.lat, posicaoJogador.lng], 13);
        desenharMarcadores();
      }
    }, function () {
      if (!tratouErro) { tratouErro = true; desenharMarcadores(); }
    }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 });
  } else desenharMarcadores();
}
/* Posição do jogador estilo GTA: seta branca de contorno preto, apontando
   pra cima (norte) e girando conforme heading/rumo. SVG inline, sem imagem. */
function iconeJogador(angulo) {
  return L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 17],
    html: '<div class="jogador-gta">' +
      '<svg viewBox="0 0 34 34" style="transform:rotate(' + (angulo || 0) + 'deg)" aria-hidden="true">' +
      '<path d="M17 3 L29 29 L17 22.5 L5 29 Z" fill="#ffffff" stroke="#000000" ' +
      'stroke-width="3" stroke-linejoin="round"/></svg></div>' });
}
function iconeMarcador(cor, emoji) {
  return L.divIcon({ className: '', iconSize: [34, 34], iconAnchor: [17, 32],
    html: '<div class="marcador-gta" style="background:' + cor + '"><span>' + emoji + '</span></div>' });
}
function geocodificar(local) {
  if (estado.geo[local]) return Promise.resolve(estado.geo[local]);
  return fetch('https://nominatim.openstreetmap.org/search?format=json&limit=1&q=' + encodeURIComponent(local))
    .then(function (r) { return r.json(); })
    .then(function (j) {
      if (!j || !j.length) return null;
      var ponto = { lat: Number(j[0].lat), lng: Number(j[0].lon) };
      estado.geo[local] = ponto; salvar(false);
      return ponto;
    }).catch(function () { return null; });
}
function desenharMarcadores() {
  if (!mapa) return;
  camadaMarcadores.clearLayers();
  todasMissoes().filter(function (m) { return m.local && !m.feita; }).forEach(function (m) {
    geocodificar(m.local).then(function (p) {
      if (!p || !mapa) return;
      var cor = atrasada(m) ? '#ff5252' : (m.origem === 'agenda' ? '#00a8cc' : '#a259ff');
      L.marker([p.lat, p.lng], { icon: iconeMarcador(cor, m.origem === 'agenda' ? '📅' : '🎯') })
        .addTo(camadaMarcadores)
        .bindPopup('<b>' + esc(m.titulo) + '</b><br>' + esc(m.local) +
          '<div class="popup-acoes">' +
          '<button class="pop-navegar" onclick="navegarPorId(\'' + esc(m.id) + '\')">🧭 Navegar</button>' +
          '<a href="https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(m.local) +
          '" target="_blank" class="icone-ext" title="Google Maps" aria-label="Google Maps" style="color:#8ab4f8">G</a>' +
          '<a href="https://waze.com/ul?ll=' + p.lat + ',' + p.lng + '&navigate=yes" target="_blank" class="icone-ext" title="Waze" aria-label="Waze" style="color:#33ccff">W</a></div>');
    });
  });
}
function mostrarNoMapa(m) {
  iniciarMapa();
  setTimeout(function () { if (mapa) mapa.invalidateSize(); }, 60);
  if (!m.local) return;
  geocodificar(m.local).then(function (p) {
    if (p && mapa) { mapa.setView([p.lat, p.lng], 15); desenharMarcadores(); }
  });
}

/* ---------- sincronização (Apps Script) ---------- */
function chamarScript(corpo) {
  return fetch(estado.config.url, { method: 'POST', body: JSON.stringify(corpo) })
    .then(function (r) { return r.text(); })
    .then(function (t) {
      try { return JSON.parse(t); }
      catch (e) { throw new Error('resposta inesperada do script'); }
    });
}
function status(txt) { $('hud-status').textContent = txt || ''; }
/* Status real do app Finanças: o script lê a planilha dele (ID guardado
   só neste aparelho) e calcula o ciclo. Sem ID, não busca nada. */
var financeiroBuscando = false;
function buscarFinanceiro() {
  if (!estado.config.url || !estado.config.senha || !estado.config.planilhaFinancasId ||
      financeiroBuscando) return Promise.resolve(false);
  financeiroBuscando = true;
  return chamarScript({ segredo: estado.config.senha, acao: 'financeiro',
                        planilhaFinancasId: estado.config.planilhaFinancasId })
    .then(function (resp) {
      financeiroBuscando = false;
      if (!resp.ok) throw new Error(resp.erro || 'erro ao ler o Finanças');
      estado.financeiro = resp.financeiro;
      salvar(false); renderHoje(); renderVida();
      return true;
    })
    .catch(function (err) {
      financeiroBuscando = false;
      status('🔴 Finanças: ' + err.message);
      return false;
    });
}
function fmtFin(v) { /* número vira kr; texto antigo passa direto */
  if (v == null) return '';
  return typeof v === 'number' ? kr(v) : String(v);
}
function horaFin(f) {
  var iso = f && (f.buscadoEm || f.atualizadoEm);
  if (!iso) return '';
  var d = new Date(iso);
  if (isNaN(d)) return String(iso);
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' }) + ' às ' +
    d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
function htmlFinanceiro(f) {
  if (!f) return null;
  var h = '';
  if (f.faltaPagar != null) h += '<p>Falta pagar: <b>' + esc(fmtFin(f.faltaPagar)) + '</b></p>';
  if (f.sobra != null) h += '<p>Sobra do ciclo: <b>' + esc(fmtFin(f.sobra)) + '</b></p>';
  else if (f.salario === null) h += '<p class="muted pequeno">Salário do ciclo ainda não imputado no Finanças.</p>';
  if (f.totalMes != null) h += '<p>Total do mês: <b>' + esc(fmtFin(f.totalMes)) + '</b></p>';
  if (f.proximasContas && f.proximasContas.length) {
    h += '<p class="muted pequeno">Próximas contas:</p>' + f.proximasContas.map(function (c) {
      return '<p class="pequeno">• ' + esc(c.nome) + ' — <b>' + esc(fmtFin(c.valor)) + '</b>' +
        (c.vencimento ? ' · vence ' + esc(c.vencimento.split('-').reverse().slice(0, 2).join('/')) : '') + '</p>';
    }).join('');
  } else if (f.faltaPagar === 0) h += '<p>✅ Tudo pago neste ciclo.</p>';
  if (horaFin(f)) h += '<p class="muted pequeno">Status do Finanças · atualizado ' + esc(horaFin(f)) + '</p>';
  return h;
}
function htmlSemFinanceiro() {
  if (!estado.config.planilhaFinancasId)
    return '<p class="muted">Conecte o app Finanças pra ver o status real aqui: ' +
      'Config → Configurar → cole o ID da planilha “Finanças — compras Apple Pay” ' +
      '(é o código na URL dela, entre /d/ e /edit).</p>';
  return '<p class="muted">Buscando status do Finanças… se não aparecer, ' +
    'confira o ID em Config e reimplante o script novo.</p>';
}
function sincronizar() {
  if (!estado.config.url || !estado.config.senha) { status('Configure a agenda em Config ⚙️'); return Promise.resolve(); }
  status('Sincronizando agenda…');
  return chamarScript({ segredo: estado.config.senha, acao: 'eventos' })
    .then(function (resp) {
      if (!resp.ok) throw new Error(resp.erro || 'erro no script');
      estado.eventos = resp.eventos || [];
      salvar(false);
      return chamarScript({ segredo: estado.config.senha, acao: 'lerEstado' });
    })
    .then(function (resp) {
      if (resp && resp.ok && resp.estado && resp.atualizadoEm &&
          (!estado.atualizadoEm || resp.atualizadoEm > estado.atualizadoEm)) {
        var config = estado.config;
        estado = Object.assign(padrao(), resp.estado);
        estado.config = config; garantirVida();
        if (migrarRetornoSuecia()) salvar(); else salvar(false);
      }
      status('🟢 Agenda sincronizada às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      render(); desenharMarcadores();
      return buscarFinanceiro();
    })
    .catch(function (err) { status('🔴 ' + err.message); });
}
var envioTimer = null;
function agendarEnvio() {
  if (!estado.config.url || !estado.config.senha) return;
  clearTimeout(envioTimer);
  envioTimer = setTimeout(function () {
    var copia = JSON.parse(JSON.stringify(estado));
    delete copia.config; delete copia.eventos;
    chamarScript({ segredo: estado.config.senha, acao: 'salvarEstado',
                   estado: copia, atualizadoEm: estado.atualizadoEm })
      .catch(function () {});
  }, 2000);
}

/* ---------- navegação e eventos ---------- */
function irParaAba(nome) {
  document.querySelectorAll('.aba').forEach(function (s) { s.classList.toggle('ativa', s.id === 'aba-' + nome); });
  document.querySelectorAll('#rodape button').forEach(function (b) {
    b.classList.toggle('ativo', b.getAttribute('data-aba') === nome);
  });
  if (nome === 'hoje') { renderHoje(); buscarClima(); buscarFinanceiro(); }
  if (nome === 'agente') carregarConversa();
  if (nome === 'mapa') { iniciarMapa(); setTimeout(function () { if (mapa) { mapa.invalidateSize(); desenharMarcadores(); } }, 60); }
}
function relogio() {
  var hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  $('hud-relogio').textContent = hora;
  if ($('hoje-relogio-grande')) $('hoje-relogio-grande').textContent = hora;
  atualizarAgora();
}
function streakDias() {
  var dias = {};
  Object.keys(estado.concluidasEm || {}).forEach(function (id) {
    dias[String(estado.concluidasEm[id]).slice(0, 10)] = true;
  });
  var streak = 0, cursor = new Date();
  if (!dias[hojeISO(0)]) cursor.setDate(cursor.getDate() - 1);
  while (true) {
    var iso = cursor.getFullYear() + '-' + String(cursor.getMonth() + 1).padStart(2, '0') +
      '-' + String(cursor.getDate()).padStart(2, '0');
    if (!dias[iso]) break;
    streak++; cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}
function atualizarAgora() {
  var caixa = $('hoje-agora');
  if (!caixa || !estado) return;
  var prox = proximaMissao();
  if (!prox) { caixa.innerHTML = ''; return; }
  var alvo = new Date(prox.dia + 'T' + (prox.hora || '23:59') + ':00');
  var diff = alvo - new Date();
  var quando;
  if (diff < 0) quando = 'atrasada ⭐ — bora resolver';
  else if (diff < 3600000) quando = 'em ' + Math.max(1, Math.round(diff / 60000)) + ' min';
  else if (diff < 86400000) quando = 'em ' + Math.floor(diff / 3600000) + 'h' +
    String(Math.round((diff % 3600000) / 60000)).padStart(2, '0');
  else quando = 'em ' + Math.ceil(diff / 86400000) + ' dia(s)';
  caixa.innerHTML = '<div class="card agora-card"><div class="agora-rotulo">⏱️ AGORA · próximo compromisso</div>' +
    '<div class="agora-titulo">' + esc(prox.titulo) + '</div>' +
    '<div class="agora-quando">' + quando + (prox.hora ? ' · ' + esc(prox.hora) : '') +
    (prox.local ? ' · 📍 ' + esc(prox.local) : '') + '</div></div>';
}
document.addEventListener('DOMContentLoaded', function () {
  carregar(); render(); relogio(); setInterval(relogio, 30000);
  document.querySelectorAll('#rodape button').forEach(function (b) {
    b.onclick = function () { irParaAba(b.getAttribute('data-aba')); };
  });
  $('btn-nova').onclick = function () { abrirEditor(null); };
  document.querySelectorAll('[data-ir]').forEach(function (b) {
    b.onclick = function () { irParaAba(b.getAttribute('data-ir')); };
  });
  $('atalho-nova').onclick = function () { abrirEditor(null); };
  $('btn-salvar-trabalho').onclick = function () {
    garantirVida();
    estado.vida.trabalho.turno = $('vida-turno').value.trim();
    estado.vida.trabalho.nota = $('vida-trabalho-nota').value.trim();
    salvar(); status('🏭 Trabalho salvo');
  };
  $('btn-salvar-projeto').onclick = function () {
    garantirVida();
    estado.vida.projeto.status = $('vida-leonardo-status').value.trim();
    estado.vida.projeto.nota = $('vida-leonardo-nota').value.trim();
    salvar(); status('🔧 Projeto salvo');
  };
  $('btn-nova-meta').onclick = function () {
    var nome = prompt('Nome da nova meta:');
    if (!nome || !nome.trim()) return;
    garantirVida();
    estado.vida.metas.push({ id: 'meta-' + Date.now().toString(36), nome: nome.trim(),
      icone: '🎯', guardado: 0, meta: 0, aporte: 0 });
    salvar(); renderVida();
  };
  $('btn-salvar-missao').onclick = salvarMissao;
  $('btn-apagar-missao').onclick = function () {
    if (!editandoId || !confirm('Apagar esta missão?')) return;
    estado.missoes = estado.missoes.filter(function (m) { return m.id !== editandoId; });
    salvar(); $('modal-missao').hidden = true; render();
  };
  $('btn-sync').onclick = sincronizar;
  $('btn-agente-enviar').onclick = function () { enviarComando($('agente-input').value); };
  $('agente-input').addEventListener('keydown', function (ev) {
    if (ev.key === 'Enter') enviarComando($('agente-input').value);
  });
  document.querySelectorAll('.btn-rapido').forEach(function (b) {
    b.onclick = function () { enviarComando(b.getAttribute('data-comando')); };
  });
  buscarClima();
  setInterval(function () { if (!document.hidden && estado.config.url) carregarConversa(true); }, 60000);
  $('btn-nav-encerrar').onclick = encerrarNavegacao;
  $('btn-nav-voz').onclick = function () {
    nav.voz = !nav.voz;
    $('btn-nav-voz').textContent = nav.voz ? '🔊' : '🔇';
    if (!nav.voz && window.speechSynthesis) speechSynthesis.cancel();
  };
  $('btn-concluida-ok').onclick = function () { $('overlay-concluida').hidden = true; };
  document.querySelectorAll('[data-fechar]').forEach(function (b) {
    b.onclick = function () { b.closest('.modal-fundo').hidden = true; };
  });
  $('btn-configurar').onclick = function () {
    $('f-url').value = estado.config.url; $('f-senha').value = estado.config.senha;
    $('f-planilha-financas').value = estado.config.planilhaFinancasId || '';
    $('modal-conexao').hidden = false;
  };
  $('btn-salvar-conexao').onclick = function () {
    estado.config.url = $('f-url').value.trim();
    estado.config.senha = $('f-senha').value;
    var idFin = $('f-planilha-financas').value.trim().match(/[-\w]{25,}/);
    estado.config.planilhaFinancasId = idFin ? idFin[0] : '';
    salvar(false); render();
    $('conexao-status').textContent = 'Sincronizando…';
    sincronizar().then(function () { $('modal-conexao').hidden = true; });
  };
  $('btn-atualizar').onclick = function () {
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (reg) reg.update();
        setTimeout(function () { location.reload(); }, 600);
      });
    } else location.reload();
  };
  $('btn-exportar').onclick = function () {
    var copia = JSON.parse(JSON.stringify(estado)); delete copia.config;
    var blob = new Blob([JSON.stringify(copia, null, 2)], { type: 'application/json' });
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = 'sidos-backup.json'; a.click();
  };
  $('input-importar').onchange = function (ev) {
    var arquivo = ev.target.files[0]; if (!arquivo) return;
    arquivo.text().then(function (texto) {
      var config = estado.config;
      estado = Object.assign(padrao(), JSON.parse(texto));
      estado.config = config; garantirVida(); migrarRetornoSuecia();
      salvar(); render(); alert('Dados importados ✓');
    }).catch(function () { alert('Arquivo inválido.'); });
  };
  if (estado.config.url) sincronizar();
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').then(function (reg) { reg.update(); }).catch(function () {});
    var recarregou = false;
    navigator.serviceWorker.addEventListener('controllerchange', function () {
      if (recarregou) return; recarregou = true; location.reload();
    });
  }
});


/* ---------- painel Hoje + agente ---------- */
var climaCache = null, climaBuscando = false;
function saudacao() {
  var h = new Date().getHours();
  return h < 6 ? 'Boa madrugada, Sidney' : h < 12 ? 'Bom dia, Sidney' : h < 18 ? 'Boa tarde, Sidney' : 'Boa noite, Sidney';
}
function proximaMissao() {
  var agora = new Date();
  var futuras = todasMissoes().filter(function (m) {
    return !m.feita && new Date(m.dia + 'T' + (m.hora || '23:59') + ':00') >= agora;
  });
  if (futuras.length) return futuras[0];
  return todasMissoes().filter(function (m) { return !m.feita; })[0] || null;
}
function renderHoje() {
  if (!$('lista-hoje')) return;
  var hoje = hojeISO(0);
  var doDia = todasMissoes().filter(function (m) { return m.dia === hoje; });
  var pendentes = doDia.filter(function (m) { return !m.feita; });
  var atrasadas = todasMissoes().filter(atrasada);
  $('hoje-data').textContent = new Date().toLocaleDateString('pt-BR',
    { weekday: 'long', day: 'numeric', month: 'long' });
  $('hoje-saudacao').textContent = saudacao();
  if ($('hoje-contexto')) $('hoje-contexto').textContent = contextoSidney();
  var partes = [];
  partes.push(doDia.length ? doDia.length + (doDia.length === 1 ? ' missão hoje' : ' missões hoje') +
    ' (' + pendentes.length + ' pendente' + (pendentes.length === 1 ? '' : 's') + ')' : 'Nenhuma missão pra hoje');
  if (atrasadas.length) partes.push(atrasadas.length + ' atrasada' + (atrasadas.length === 1 ? '' : 's') + ' ⭐');
  var prox = proximaMissao();
  if (prox) partes.push('próxima: ' + prox.titulo + (prox.hora ? ' às ' + prox.hora : '') +
    (prox.dia !== hoje ? ' (' + prox.dia.split('-').reverse().slice(0, 2).join('/') + ')' : ''));
  $('hoje-resumo').textContent = partes.join(' · ') + '.';
  var pct = doDia.length ? Math.round((doDia.length - pendentes.length) / doDia.length * 100) : 0;
  if ($('anel-pct')) {
    $('anel-pct').textContent = pct + '%';
    var circ = 2 * Math.PI * 36;
    $('anel-progresso').style.strokeDasharray = circ;
    $('anel-progresso').style.strokeDashoffset = circ * (1 - pct / 100);
  }
  if ($('chip-streak')) {
    var st = streakDias();
    $('chip-streak').textContent = '🔥 ' + st + (st === 1 ? ' dia' : ' dias') + ' de streak';
    $('chip-nivel').textContent = '⭐ Nv ' + nivel() + ' · ' + estado.xp + ' XP';
    $('chip-dinheiro').textContent = '💵 $' + estado.dinheiro.toLocaleString('pt-BR');
  }
  atualizarAgora();
  renderAtencoes();
  $('hoje-proxima').innerHTML = prox
    ? '<div class="grupo-titulo">Próxima missão</div>' + cardMissao(prox) : '';
  var f = estado.financeiro;
  $('hoje-financeiro').innerHTML = '<div class="card"><h2>💰 Finanças do ciclo</h2>' +
    (f ? htmlFinanceiro(f) : htmlSemFinanceiro()) + '</div>';
  $('lista-hoje').innerHTML = doDia.length ? doDia.map(cardMissao).join('')
    : '<div class="vazio">☀️ Dia livre por aqui.<br>Crie uma missão ou sincronize a agenda.</div>';
  ligarCards();
}
var CLIMA_CODIGOS = { 0: 'céu limpo ☀️', 1: 'quase limpo 🌤️', 2: 'parcialmente nublado ⛅', 3: 'nublado ☁️',
  45: 'neblina 🌫️', 48: 'neblina 🌫️', 51: 'garoa 🌦️', 53: 'garoa 🌦️', 55: 'garoa 🌦️',
  61: 'chuva 🌧️', 63: 'chuva 🌧️', 65: 'chuva forte 🌧️', 71: 'neve ❄️', 73: 'neve ❄️', 75: 'neve forte ❄️',
  80: 'pancadas de chuva 🌦️', 81: 'pancadas de chuva 🌦️', 82: 'pancadas fortes 🌧️',
  95: 'trovoada ⛈️', 96: 'trovoada ⛈️', 99: 'trovoada ⛈️' };
function buscarClima() {
  if (climaBuscando) return;
  if (climaCache && Date.now() - climaCache.quando < 30 * 60 * 1000) { mostrarClima(); return; }
  var buscar = function (lat, lng) {
    climaBuscando = true;
    fetch('https://api.open-meteo.com/v1/forecast?latitude=' + lat + '&longitude=' + lng +
          '&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min&timezone=auto&forecast_days=1')
      .then(function (r) { return r.json(); })
      .then(function (j) {
        climaBuscando = false;
        if (!j || !j.current) throw new Error('sem clima');
        climaCache = { quando: Date.now(), temp: Math.round(j.current.temperature_2m),
          codigo: j.current.weather_code, vento: Math.round(j.current.wind_speed_10m),
          max: j.daily ? Math.round(j.daily.temperature_2m_max[0]) : null,
          min: j.daily ? Math.round(j.daily.temperature_2m_min[0]) : null };
        mostrarClima();
      }).catch(function () {
        climaBuscando = false;
        if ($('hoje-clima')) $('hoje-clima').textContent = '🌤️ Clima indisponível no momento.';
      });
  };
  if (posicaoJogador) buscar(posicaoJogador.lat, posicaoJogador.lng);
  else if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(function (pos) {
      posicaoJogador = { lat: pos.coords.latitude, lng: pos.coords.longitude };
      buscar(posicaoJogador.lat, posicaoJogador.lng);
    }, function () {
      if ($('hoje-clima')) $('hoje-clima').textContent = '🌤️ Libere a localização pra ver o clima aqui.';
    }, { timeout: 8000, maximumAge: 600000 });
  }
}
function mostrarClima() {
  if (!climaCache || !$('hoje-clima')) return;
  $('hoje-clima').textContent = '🌤️ ' + climaCache.temp + '°C, ' +
    (CLIMA_CODIGOS[climaCache.codigo] || 'tempo variável') +
    (climaCache.max != null ? ' · máx ' + climaCache.max + '° / mín ' + climaCache.min + '°' : '') +
    ' · vento ' + climaCache.vento + ' km/h';
}

/* conversa com o Muse via fila do backend */
var conversaServidor = [], conversaLocal = [];
function renderConversa() {
  var ids = {};
  conversaServidor.forEach(function (m) { ids[m.id] = true; });
  var todas = conversaServidor.concat(conversaLocal.filter(function (m) { return !ids[m.id]; }));
  todas.sort(function (a, b) { return String(a.data).localeCompare(String(b.data)); });
  $('agente-conversa').innerHTML = todas.length ? todas.map(function (m) {
    var meu = m.autor !== 'Muse';
    return '<div class="msg ' + (meu ? 'msg-meu' : 'msg-muse') + '">' +
      '<div class="msg-autor">' + (meu ? 'Você' : '🤖 Muse') + '</div>' +
      '<div>' + esc(m.texto) + '</div>' +
      (m.status ? '<div class="msg-status">' + esc(m.status) + '</div>' : '') + '</div>';
  }).join('') : '<div class="vazio">🤖 Nenhuma conversa ainda.<br>Mande um comando ou toque num botão rápido.</div>';
  var caixa = $('agente-conversa');
  caixa.scrollTop = caixa.scrollHeight;
}
function agenteStatus(txt) { if ($('agente-status')) $('agente-status').textContent = txt || ''; }
function carregarConversa(silencioso) {
  if (!estado.config.url || !estado.config.senha) {
    if (!silencioso) agenteStatus('Configure a conexão em Config ⚙️ pra falar comigo pelo app.');
    renderConversa(); return Promise.resolve();
  }
  return chamarScript({ segredo: estado.config.senha, acao: 'conversa' })
    .then(function (resp) {
      if (!resp.ok) throw new Error(resp.erro || 'erro no script');
      conversaServidor = resp.mensagens || [];
      renderConversa();
      var aguardando = conversaLocal.some(function (m) { return m.status; }) &&
        conversaServidor.length && conversaServidor[conversaServidor.length - 1].autor !== 'Muse';
      agenteStatus(aguardando ? '⏳ Aguardando resposta do Muse…' : '');
    }).catch(function (err) {
      if (!silencioso) agenteStatus('🔴 ' + err.message + ' (o script precisa da versão nova — reimplante o Code.gs)');
      renderConversa();
    });
}
function enviarComando(texto) {
  texto = String(texto || '').trim();
  if (!texto) return;
  if (!estado.config.url || !estado.config.senha) {
    agenteStatus('Configure a conexão em Config ⚙️ primeiro — é por ela que o comando chega em mim.');
    return;
  }
  $('agente-input').value = '';
  var local = { id: 'local-' + Date.now(), data: new Date().toISOString(), autor: 'Sidney',
                texto: texto, status: 'enviando…' };
  conversaLocal.push(local); renderConversa();
  agenteStatus('⏳ Enviando comando…');
  chamarScript({ segredo: estado.config.senha, acao: 'comando', texto: texto })
    .then(function (resp) {
      if (!resp.ok) throw new Error(resp.erro || 'erro no script');
      local.id = resp.id || local.id;
      local.status = '✓ enviado · aguardando resposta';
      renderConversa();
      agenteStatus('⏳ Comando na fila. Eu respondo aqui em alguns minutos.');
      setTimeout(function () { carregarConversa(true); }, 15000);
    }).catch(function (err) {
      local.status = '🔴 não enviou: ' + err.message;
      renderConversa();
      agenteStatus('🔴 ' + err.message);
    });
}

/* ---------- navegação interna (OSRM + GPS) ---------- */
var nav = { ativa: false, mapa: null, missao: null, destino: null, watchId: null,
  posicao: null, marcadorEu: null, marcadorDestino: null, linhaRota: null,
  rota: null, passos: [], buscandoRota: false, ultimoRecalculo: 0, angulo: 0,
  voz: true, falado: {}, chegou: false, primeiraPosicao: true };

function navegarPorId(id) {
  var m = todasMissoes().filter(function (x) { return x.id === id; })[0];
  if (m) abrirNavegacao(m);
}
function navAviso(txt) {
  var el = $('nav-aviso');
  if (!txt) { el.hidden = true; el.textContent = ''; return; }
  el.hidden = false; el.textContent = txt;
}
function fmtDistancia(m) {
  if (m == null || isNaN(m)) return '—';
  if (m < 950) return Math.max(0, Math.round(m / 10) * 10) + ' m';
  return (m / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' km';
}
function fmtTempo(seg) {
  if (seg == null || isNaN(seg)) return '';
  var min = Math.round(seg / 60);
  if (min < 60) return min + ' min';
  return Math.floor(min / 60) + ' h ' + String(min % 60).padStart(2, '0') + ' min';
}
function haversine(a, b) {
  var R = 6371000, rad = Math.PI / 180;
  var dLat = (b.lat - a.lat) * rad, dLng = (b.lng - a.lng) * rad;
  var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.asin(Math.sqrt(h));
}
function rumo(a, b) {
  var rad = Math.PI / 180;
  var y = Math.sin((b.lng - a.lng) * rad) * Math.cos(b.lat * rad);
  var x = Math.cos(a.lat * rad) * Math.sin(b.lat * rad) -
          Math.sin(a.lat * rad) * Math.cos(b.lat * rad) * Math.cos((b.lng - a.lng) * rad);
  return (Math.atan2(y, x) / rad + 360) % 360;
}
/* distância do ponto ao traçado + quanto já andou ao longo da rota */
function progressoNaRota(pos) {
  if (!nav.rota || nav.rota.length < 2) return null;
  var melhor = { dist: Infinity, aoLongo: 0 }, acumulado = 0;
  for (var i = 0; i < nav.rota.length - 1; i++) {
    var a = nav.rota[i], b = nav.rota[i + 1];
    var seg = haversine(a, b);
    /* projeção simples em graus (suficiente pra trechos curtos) */
    var dx = b.lng - a.lng, dy = b.lat - a.lat;
    var t = (dx * dx + dy * dy) ? ((pos.lng - a.lng) * dx + (pos.lat - a.lat) * dy) / (dx * dx + dy * dy) : 0;
    t = Math.max(0, Math.min(1, t));
    var proj = { lat: a.lat + dy * t, lng: a.lng + dx * t };
    var d = haversine(pos, proj);
    if (d < melhor.dist) melhor = { dist: d, aoLongo: acumulado + seg * t };
    acumulado += seg;
  }
  melhor.total = acumulado;
  return melhor;
}
function instrucaoPasso(passo) {
  var man = passo.maneuver || {}, tipo = man.type || '', mod = man.modifier || '';
  var rua = passo.name ? ' na ' + passo.name : '';
  var seta = '⬆️', texto;
  if (tipo === 'arrive') { texto = 'Você chegou ao destino'; seta = '🏁'; }
  else if (tipo === 'depart') texto = 'Siga em frente' + rua;
  else if (tipo === 'roundabout' || tipo === 'rotary') {
    texto = 'Na rotatória, pegue a ' + (man.exit || 1) + 'ª saída' + rua; seta = '🔄';
  } else if (mod.indexOf('left') >= 0) {
    texto = (mod === 'slight left' ? 'Mantenha-se à esquerda' :
             mod === 'sharp left' ? 'Vire bem à esquerda' : 'Vire à esquerda') + rua;
    seta = mod === 'slight left' ? '↖️' : '⬅️';
  } else if (mod.indexOf('right') >= 0) {
    texto = (mod === 'slight right' ? 'Mantenha-se à direita' :
             mod === 'sharp right' ? 'Vire bem à direita' : 'Vire à direita') + rua;
    seta = mod === 'slight right' ? '↗️' : '➡️';
  } else if (mod === 'uturn') { texto = 'Faça o retorno' + rua; seta = '↩️'; }
  else texto = 'Siga em frente' + rua;
  return { texto: texto, seta: seta };
}
function falar(texto) {
  if (!nav.voz || !window.speechSynthesis) return;
  try {
    var u = new SpeechSynthesisUtterance(texto);
    u.lang = 'pt-BR';
    speechSynthesis.speak(u);
  } catch (e) {}
}
function abrirNavegacao(m) {
  if (!m.local) return;
  nav.missao = m; nav.ativa = true; nav.chegou = false; nav.falado = {};
  nav.rota = null; nav.passos = []; nav.posicao = null; nav.primeiraPosicao = true;
  nav.angulo = anguloJogador;
  $('tela-nav').hidden = false;
  $('nav-destino').textContent = '🎯 ' + m.titulo + ' · ' + m.local;
  $('nav-instrucao').textContent = 'Localizando destino…';
  $('nav-distancia-curva').textContent = '—';
  $('nav-km').textContent = '—'; $('nav-tempo').textContent = '';
  $('btn-nav-voz').textContent = nav.voz ? '🔊' : '🔇';
  navAviso('');
  if (typeof L === 'undefined') { navAviso('Mapa não carregou. Verifique a internet e tente de novo.'); return; }
  if (!nav.mapa) {
    nav.mapa = L.map('mapa-nav', { zoomControl: false }).setView([-23.55, -46.63], 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '© OpenStreetMap', maxZoom: 19
    }).addTo(nav.mapa);
  }
  setTimeout(function () { if (nav.mapa) nav.mapa.invalidateSize(); }, 60);
  geocodificar(m.local).then(function (p) {
    if (!nav.ativa) return;
    if (!p) {
      navAviso('Não encontrei esse local no mapa: "' + m.local + '". Confira o endereço da missão ou use o Google Maps/Waze.');
      $('nav-instrucao').textContent = 'Destino não encontrado';
      return;
    }
    nav.destino = p;
    if (nav.marcadorDestino) nav.mapa.removeLayer(nav.marcadorDestino);
    nav.marcadorDestino = L.marker([p.lat, p.lng], { icon: iconeMarcador('#a259ff', '🎯') })
      .addTo(nav.mapa);
    nav.mapa.setView([p.lat, p.lng], 15);
    iniciarGPS();
  });
}
function iniciarGPS() {
  if (!navigator.geolocation) {
    navAviso('Este aparelho/navegador não oferece GPS. Use o Google Maps ou Waze.');
    return;
  }
  $('nav-instrucao').textContent = 'Procurando GPS…';
  if (nav.watchId != null) navigator.geolocation.clearWatch(nav.watchId);
  nav.watchId = navigator.geolocation.watchPosition(aoMover, function (err) {
    if (!nav.ativa) return;
    if (err.code === 1) navAviso('Permissão de localização negada. Libere o GPS pro app nos Ajustes e tente de novo.');
    else if (err.code === 3) navAviso('GPS demorando pra responder. Vá pra um lugar aberto e aguarde.');
    else navAviso('Sem sinal de GPS no momento. A navegação continua quando o sinal voltar.');
  }, { enableHighAccuracy: true, maximumAge: 3000, timeout: 20000 });
}
function aoMover(pos) {
  if (!nav.ativa) return;
  var anterior = nav.posicao;
  nav.posicao = { lat: pos.coords.latitude, lng: pos.coords.longitude };
  navAviso('');
  if (pos.coords.heading != null && !isNaN(pos.coords.heading)) nav.angulo = pos.coords.heading;
  else if (anterior && haversine(anterior, nav.posicao) > 5) nav.angulo = rumo(anterior, nav.posicao);
  anguloJogador = nav.angulo;
  var icone = iconeJogador(nav.angulo);
  if (!nav.marcadorEu) nav.marcadorEu = L.marker([nav.posicao.lat, nav.posicao.lng], { icon: icone, zIndexOffset: 1000 }).addTo(nav.mapa);
  else { nav.marcadorEu.setLatLng([nav.posicao.lat, nav.posicao.lng]); nav.marcadorEu.setIcon(icone); }
  if (nav.primeiraPosicao) {
    nav.primeiraPosicao = false;
    nav.mapa.setView([nav.posicao.lat, nav.posicao.lng], 17);
    buscarRota();
  } else {
    nav.mapa.panTo([nav.posicao.lat, nav.posicao.lng]);
  }
  atualizarHUD();
}
function buscarRota() {
  if (!nav.posicao || !nav.destino || nav.buscandoRota) return;
  nav.buscandoRota = true;
  nav.ultimoRecalculo = Date.now();
  var url = 'https://router.project-osrm.org/route/v1/driving/' +
    nav.posicao.lng + ',' + nav.posicao.lat + ';' + nav.destino.lng + ',' + nav.destino.lat +
    '?steps=true&geometries=geojson&overview=full';
  fetch(url).then(function (r) { return r.json(); }).then(function (j) {
    nav.buscandoRota = false;
    if (!nav.ativa) return;
    if (!j || j.code !== 'Ok' || !j.routes || !j.routes.length) {
      navAviso('Não achei rota de carro até esse destino. Tente o Google Maps ou Waze.');
      return;
    }
    var rota = j.routes[0];
    nav.rota = rota.geometry.coordinates.map(function (c) { return { lat: c[1], lng: c[0] }; });
    nav.duracaoTotal = rota.duration;
    nav.distanciaTotal = rota.distance;
    var acumulado = 0;
    nav.passos = (rota.legs[0].steps || []).map(function (passo) {
      var item = { passo: passo, inicio: acumulado };
      acumulado += passo.distance || 0;
      return item;
    });
    nav.falado = {};
    if (nav.linhaRota) nav.mapa.removeLayer(nav.linhaRota);
    nav.linhaRota = L.polyline(nav.rota.map(function (p) { return [p.lat, p.lng]; }),
      { color: '#a259ff', weight: 8, opacity: 0.9, lineJoin: 'round' }).addTo(nav.mapa);
    atualizarHUD();
  }).catch(function () {
    nav.buscandoRota = false;
    if (nav.ativa) navAviso('Sem internet pra calcular a rota. Verifique a conexão — tento de novo ao recalcular.');
  });
}
function atualizarHUD() {
  if (!nav.ativa || !nav.posicao || !nav.destino) return;
  var distDestino = haversine(nav.posicao, nav.destino);
  if (distDestino < 40 && !nav.chegou) {
    nav.chegou = true;
    $('nav-seta').textContent = '🏁';
    $('nav-distancia-curva').textContent = 'Chegou!';
    $('nav-instrucao').textContent = 'Missão no local — você chegou ao destino 🎯';
    $('nav-km').textContent = '0 m'; $('nav-tempo').textContent = '';
    falar('Você chegou ao destino.');
    return;
  }
  if (!nav.rota) { $('nav-instrucao').textContent = 'Calculando rota…'; return; }
  var prog = progressoNaRota(nav.posicao);
  if (!prog) return;
  /* saiu da rota: recalcula com throttle de 15s */
  if (prog.dist > 60 && Date.now() - nav.ultimoRecalculo > 15000 && !nav.buscandoRota) {
    $('nav-instrucao').textContent = 'Recalculando rota…';
    buscarRota();
    return;
  }
  var restante = Math.max(0, prog.total - prog.aoLongo);
  var tempoRestante = nav.distanciaTotal ? nav.duracaoTotal * (restante / nav.distanciaTotal) : null;
  $('nav-km').textContent = fmtDistancia(restante);
  $('nav-tempo').textContent = tempoRestante ? fmtTempo(tempoRestante) + ' restantes' : '';
  /* próxima manobra: primeiro passo que começa depois de onde estamos */
  var proximo = null;
  for (var i = 0; i < nav.passos.length; i++) {
    if (nav.passos[i].inicio > prog.aoLongo + 10) { proximo = nav.passos[i]; proximo.indice = i; break; }
  }
  if (!proximo) proximo = nav.passos[nav.passos.length - 1];
  if (!proximo) return;
  var distCurva = Math.max(0, proximo.inicio - prog.aoLongo);
  var inst = instrucaoPasso(proximo.passo);
  $('nav-seta').textContent = inst.seta;
  $('nav-distancia-curva').textContent = fmtDistancia(distCurva);
  $('nav-instrucao').textContent = inst.texto;
  /* voz ao aproximar da curva (200m e 50m, uma vez cada) */
  [200, 50].forEach(function (limiar) {
    var chave = proximo.indice + '-' + limiar;
    if (distCurva <= limiar && distCurva > limiar - 120 && !nav.falado[chave]) {
      nav.falado[chave] = true;
      falar('Em ' + fmtDistancia(distCurva) + ', ' + inst.texto.charAt(0).toLowerCase() + inst.texto.slice(1) + '.');
    }
  });
}
function encerrarNavegacao() {
  nav.ativa = false;
  if (nav.watchId != null && navigator.geolocation) navigator.geolocation.clearWatch(nav.watchId);
  nav.watchId = null;
  if (window.speechSynthesis) speechSynthesis.cancel();
  $('tela-nav').hidden = true;
}


/* ---------- SidOS: vida do Sidney ---------- */
function fmtData(d) {
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' }).replace('.', '');
}
function diasAte(d) {
  var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  var alvo = new Date(d); alvo.setHours(0, 0, 0, 0);
  return Math.round((alvo - hoje) / 86400000);
}
function textoDias(n) {
  return n === 0 ? 'hoje' : n === 1 ? 'amanhã' : 'em ' + n + ' dias';
}
/* Salário: dia 22; sábado -> 21, domingo -> 23. */
function diaSalario(ano, mes) {
  var d = new Date(ano, mes, 22);
  if (d.getDay() === 6) d.setDate(21);
  else if (d.getDay() === 0) d.setDate(23);
  return d;
}
function proximoSalario() {
  var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  var d = diaSalario(hoje.getFullYear(), hoje.getMonth());
  if (d < hoje) d = diaSalario(hoje.getFullYear(), hoje.getMonth() + 1);
  return d;
}
function proximoDia1() {
  var hoje = new Date(); hoje.setHours(0, 0, 0, 0);
  var d = new Date(hoje.getFullYear(), hoje.getMonth(), 1);
  if (d < hoje) d = new Date(hoje.getFullYear(), hoje.getMonth() + 1, 1);
  return d;
}
/* Seguro da Ravena: trimestral, meses dez/mar/jun/set. */
function proximoSeguroRavena() {
  var meses = [11, 2, 5, 8]; /* dez, mar, jun, set (0-based) */
  var hoje = new Date();
  for (var ano = hoje.getFullYear(); ano <= hoje.getFullYear() + 1; ano++) {
    var ordenados = meses.slice().sort(function (a, b) { return a - b; });
    for (var i = 0; i < ordenados.length; i++) {
      var fimDoMes = new Date(ano, ordenados[i] + 1, 0);
      if (fimDoMes >= hoje) return { ano: ano, mes: ordenados[i],
        nesteMes: hoje.getFullYear() === ano && hoje.getMonth() === ordenados[i] };
    }
  }
  return null;
}
function contextoSidney() {
  var partes = [];
  var fimFerias = new Date(2027, 0, 20);
  var diasFerias = diasAte(fimFerias);
  if (diasFerias >= 0) partes.push('🏖️ Férias no Brasil até 20/01 (' + textoDias(diasFerias) + ')');
  else partes.push('🇸🇪 Suécia · Södertälje');
  var sal = proximoSalario();
  partes.push('💰 Salário ' + fmtData(sal) + ' (' + textoDias(diasAte(sal)) + ')');
  return partes.join(' · ');
}
function kr(v) {
  return Number(v || 0).toLocaleString('sv-SE', { maximumFractionDigits: 0 }) + ' kr';
}
function renderVida() {
  if (!$('vida-financas')) return;
  var ativo = document.activeElement;
  if (ativo && ativo.closest && ativo.closest('#aba-vida') &&
      /INPUT|TEXTAREA|SELECT/.test(ativo.tagName)) return; /* não apagar o que ele digita */
  garantirVida();
  var f = estado.financeiro;
  var sal = proximoSalario();
  $('vida-financas').innerHTML = '<div class="card vida-card"><h2>💰 Finanças</h2>' +
    '<p class="muted pequeno">Ciclo do salário · próximo salário ' + fmtData(sal) +
    ' (' + textoDias(diasAte(sal)) + ')</p>' +
    (f ? htmlFinanceiro(f) : htmlSemFinanceiro()) +
    '<a class="btn-link-app" href="https://yaekishi.github.io/financas-/" target="_blank" rel="noopener">Abrir app Finanças ›</a>' +
    acoesCard('O que falta pagar neste ciclo?', 'Conferir contas do ciclo') + '</div>';

  $('vida-fernanda').innerHTML = '<div class="card vida-card"><h2>💗 Fernanda</h2>' +
    (f && f.transferenciaFernanda != null
      ? '<p>Transferência deste ciclo: <b>' + esc(fmtFin(f.transferenciaFernanda)) + '</b>' +
        (f.transferenciaConfirmada ? ' · confirmada ✓' : ' · ainda não confirmada') + '</p>'
      : '<p class="muted">Transferência do ciclo aparece aqui com o Finanças conectado (Config).</p>') +
    '<p class="muted pequeno">Plano celular dela: 220 kr/mês nas fixas. Compras do Wallet dela no SAS contam no Finanças.</p>' +
    acoesCard('Quanto vou transferir pra Fernanda neste ciclo?', 'Transferir pra Fernanda') + '</div>';

  var seg = proximoSeguroRavena();
  var nomeMes = seg ? new Date(seg.ano, seg.mes, 1).toLocaleDateString('pt-BR', { month: 'long' }) : '';
  $('vida-ravena').innerHTML = '<div class="card vida-card"><h2>🐶 Ravena</h2>' +
    '<p>Seguro trimestral (dez · mar · jun · set)</p>' +
    (seg ? '<p>Próxima cobrança: <b>' + esc(nomeMes) + '/' + seg.ano + '</b>' +
      (seg.nesteMes ? ' — é neste mês ⚠️' : '') + '</p>' : '') +
    '<p class="muted pequeno">Pet sitter: André. Selos da bitiba vencem 22/01/2027 (120 SEK).</p>' +
    acoesCard('Como está o seguro da Ravena?', 'Cuidar da Ravena') + '</div>';

  var leasing = proximoDia1();
  $('vida-carro').innerHTML = '<div class="card vida-card"><h2>🚗 Carro — Škoda Kamiq</h2>' +
    '<p>Leasing Volkswagen Finans · DinBil Södertälje</p>' +
    '<p>Próximo vencimento: <b>' + fmtData(leasing) + '</b> (' + textoDias(diasAte(leasing)) + ')</p>' +
    '<p class="muted pequeno">4.079 kr/mês nas fixas do Finanças, pago a partir do salário.</p>' +
    acoesCard('O leasing do Kamiq está selecionado pra pagamento?', 'Pagar leasing do Kamiq') + '</div>';

  if ($('vida-turno')) {
    $('vida-turno').value = estado.vida.trabalho.turno || '';
    $('vida-trabalho-nota').value = estado.vida.trabalho.nota || '';
    $('vida-leonardo-status').value = estado.vida.projeto.status || '';
    $('vida-leonardo-nota').value = estado.vida.projeto.nota || '';
  }

  $('vida-metas').innerHTML = estado.vida.metas.map(function (m) {
    var pct = m.meta > 0 ? Math.min(100, Math.round((m.guardado / m.meta) * 100)) : 0;
    var falta = Math.max(0, (m.meta || 0) - (m.guardado || 0));
    var meses = (m.aporte > 0 && falta > 0) ? Math.ceil(falta / m.aporte) : null;
    return '<div class="card vida-card meta" data-meta="' + esc(m.id) + '">' +
      '<div class="meta-topo"><h2>' + esc(m.icone || '🎯') + ' ' + esc(m.nome) + '</h2>' +
      '<button class="meta-remover" title="Remover meta">✕</button></div>' +
      '<div class="meta-barra"><div style="width:' + pct + '%"></div></div>' +
      '<p class="muted pequeno">' + kr(m.guardado) + ' de ' + (m.meta > 0 ? kr(m.meta) : 'meta a definir') +
      (m.meta > 0 ? ' · ' + pct + '% · faltam ' + kr(falta) : '') +
      (meses ? ' · ~' + meses + ' meses no ritmo atual' : '') + '</p>' +
      '<div class="grade3">' +
      '<label class="vida-label">Guardado (kr)<input type="number" inputmode="numeric" min="0" data-campo="guardado" value="' + (m.guardado || 0) + '"></label>' +
      '<label class="vida-label">Meta (kr)<input type="number" inputmode="numeric" min="0" data-campo="meta" value="' + (m.meta || 0) + '"></label>' +
      '<label class="vida-label">Aporte/mês<input type="number" inputmode="numeric" min="0" data-campo="aporte" value="' + (m.aporte || 0) + '"></label>' +
      '</div></div>';
  }).join('');
  document.querySelectorAll('#vida-metas .meta').forEach(function (card) {
    var id = card.getAttribute('data-meta');
    var meta = estado.vida.metas.filter(function (m) { return m.id === id; })[0];
    if (!meta) return;
    card.querySelectorAll('input[data-campo]').forEach(function (input) {
      input.onchange = function () {
        meta[input.getAttribute('data-campo')] = Math.max(0, Number(input.value) || 0);
        salvar(); renderVida();
      };
    });
    var remover = card.querySelector('.meta-remover');
    if (remover) remover.onclick = function () {
      if (!confirm('Remover a meta "' + meta.nome + '"?')) return;
      estado.vida.metas = estado.vida.metas.filter(function (m) { return m.id !== id; });
      salvar(); renderVida();
    };
  });
  ligarAcoesVida();
}


/* ---------- SidOS: módulos integrados + automações ----------
   Conceito: sistema operacional pessoal. Cada módulo da vida (Finanças,
   Fernanda, Ravena, Carro, Trabalho, Metas, Projetos) alimenta os outros:
   vencimentos viram missões automáticas, o Hoje agrega atenções de todos
   os módulos e qualquer card pode pedir algo ao Agente ou virar missão. */
function isoDe(d) {
  return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' +
    String(d.getDate()).padStart(2, '0');
}
/* Missões geradas pelo sistema a partir dos módulos (sem duplicar agenda):
   leasing dia 1, salário, seguro da Ravena no mês de cobrança, bitiba. */
function missoesSistema() {
  var lista = [];
  var leasing = proximoDia1();
  lista.push({ id: 'sys-leasing-' + isoDe(leasing), titulo: 'Pagar leasing do Kamiq (4.079 kr)',
    dia: isoDe(leasing), hora: '', local: '', dinheiro: 200, xp: 100,
    dificuldade: 'normal', origem: 'sistema', feita: !!estado.concluidas['sys-leasing-' + isoDe(leasing)] });
  var sal = proximoSalario();
  lista.push({ id: 'sys-salario-' + isoDe(sal), titulo: 'Salário cai — conferir ciclo no Finanças',
    dia: isoDe(sal), hora: '', local: '', dinheiro: 100, xp: 50,
    dificuldade: 'facil', origem: 'sistema', feita: !!estado.concluidas['sys-salario-' + isoDe(sal)] });
  var seg = proximoSeguroRavena();
  if (seg && seg.nesteMes) {
    var idSeg = 'sys-ravena-' + seg.ano + '-' + (seg.mes + 1);
    lista.push({ id: idSeg, titulo: 'Seguro trimestral da Ravena vence neste mês',
      dia: isoDe(new Date(seg.ano, seg.mes, 15)), hora: '', local: '', dinheiro: 150, xp: 75,
      dificuldade: 'normal', origem: 'sistema', feita: !!estado.concluidas[idSeg] });
  }
  var bitiba = new Date(2027, 0, 22);
  if (diasAte(bitiba) >= 0 && diasAte(bitiba) <= 45) {
    lista.push({ id: 'sys-bitiba-2027-01', titulo: 'Selos bitiba vencem — pedido da Ravena (120 SEK)',
      dia: '2027-01-18', hora: '', local: '', dinheiro: 100, xp: 50,
      dificuldade: 'facil', origem: 'sistema', feita: !!estado.concluidas['sys-bitiba-2027-01'] });
  }
  return lista;
}
/* Atenções: o Hoje enxerga todos os módulos e avisa o que merece olho. */
function renderAtencoes() {
  var caixa = $('hoje-atencoes');
  if (!caixa) return;
  var avisos = [];
  var leasing = proximoDia1();
  if (diasAte(leasing) <= 7) avisos.push('🚗 Leasing do Kamiq vence ' + textoDias(diasAte(leasing)));
  var sal = proximoSalario();
  if (diasAte(sal) <= 3) avisos.push('💰 Salário cai ' + textoDias(diasAte(sal)));
  var seg = proximoSeguroRavena();
  if (seg && seg.nesteMes) avisos.push('🐶 Seguro da Ravena vence neste mês');
  var atrasadas = todasMissoes().filter(atrasada);
  if (atrasadas.length) avisos.push('⭐ ' + atrasadas.length + ' missão(ões) atrasada(s)');
  garantirVida();
  estado.vida.metas.forEach(function (m) {
    if (m.meta > 0 && m.guardado >= m.meta) avisos.push('🎉 Meta "' + m.nome + '" batida!');
  });
  caixa.innerHTML = avisos.length
    ? '<div class="card atencoes-card"><div class="agora-rotulo">👀 MERECE SUA ATENÇÃO</div>' +
      avisos.map(function (a) { return '<p>' + esc(a) + '</p>'; }).join('') + '</div>'
    : '';
}
/* Ações rápidas dos cards: pedir ao Agente ou transformar em missão. */
function pedirAoAgente(texto) {
  irParaAba('agente');
  $('agente-input').value = texto;
  $('agente-input').focus();
}
function missaoRapida(titulo, diaISO) {
  abrirEditor(null);
  $('f-titulo').value = titulo;
  if (diaISO) $('f-dia').value = diaISO;
}
function acoesCard(comando, tituloMissao) {
  return '<div class="vida-acoes">' +
    '<button class="btn-discreto" data-pedir="' + esc(comando) + '">🤖 Pedir ao Muse</button>' +
    '<button class="btn-discreto" data-missao="' + esc(tituloMissao) + '">🎯 Virar missão</button></div>';
}
function ligarAcoesVida() {
  document.querySelectorAll('#aba-vida [data-pedir]').forEach(function (b) {
    b.onclick = function () { pedirAoAgente(b.getAttribute('data-pedir')); };
  });
  document.querySelectorAll('#aba-vida [data-missao]').forEach(function (b) {
    b.onclick = function () { missaoRapida(b.getAttribute('data-missao')); };
  });
}
