'use strict';
/* Missões — PWA estilo GTA. Dados no aparelho + nuvem (planilha do Apps Script).
   Repo público só com código: URL e senha ficam só no aparelho. */
var CHAVE = 'missoes-v1';
var estado = null;
var editandoId = null;
var mapa = null, camadaMarcadores = null;

function padrao() {
  return { versao: 1, missoes: [], eventos: [], concluidas: {}, xp: 0, dinheiro: 0,
           geo: {}, config: { url: '', senha: '' }, atualizadoEm: null };
}
function carregar() {
  try {
    var bruto = localStorage.getItem(CHAVE) || localStorage.getItem(CHAVE + '-backup');
    estado = bruto ? Object.assign(padrao(), JSON.parse(bruto)) : padrao();
  } catch (e) { estado = padrao(); }
  if (!estado.config) estado.config = { url: '', senha: '' };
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
  return manuais.concat(agenda).sort(function (a, b) {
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
  $('config-resumo').textContent = estado.config.url ? 'URL configurada ••• · senha definida •••' : 'URL não configurada';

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
}
function cardMissao(m) {
  var data = m.dia.split('-').reverse().slice(0, 2).join('/');
  var selos = '<span class="selo">' + (m.origem === 'agenda' ? '📅 Agenda' : '🎯 Missão') + '</span>' +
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
    (m.local ? '<button class="btn-ir">🧭 Ir</button><button class="btn-mapa">🗺️ Mapa</button>' : '') +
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
    if ((b = card.querySelector('.btn-ir'))) b.onclick = function () { abrirRota(m.local); };
    if ((b = card.querySelector('.btn-mapa'))) b.onclick = function () { irParaAba('mapa'); mostrarNoMapa(m); };
    if ((b = card.querySelector('.btn-editar'))) b.onclick = function () { abrirEditor(m.id); };
  });
}
function concluir(m) {
  estado.concluidas[m.id] = true;
  estado.dinheiro += m.dinheiro; estado.xp += m.xp;
  salvar(); render();
  $('concluida-nome').textContent = m.titulo;
  $('concluida-recompensa').textContent = '+$' + m.dinheiro + ' · +' + m.xp + ' XP';
  $('overlay-concluida').hidden = false;
}
function desfazer(m) {
  delete estado.concluidas[m.id];
  estado.dinheiro = Math.max(0, estado.dinheiro - m.dinheiro);
  estado.xp = Math.max(0, estado.xp - m.xp);
  salvar(); render();
}
function abrirRota(local) {
  window.open('https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(local), '_blank');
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
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
    attribution: '© OpenStreetMap © CARTO', maxZoom: 19
  }).addTo(mapa);
  camadaMarcadores = L.layerGroup().addTo(mapa);
  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(function (pos) {
      mapa.setView([pos.coords.latitude, pos.coords.longitude], 13);
      L.circleMarker([pos.coords.latitude, pos.coords.longitude],
        { radius: 8, color: '#fff', weight: 2, fillColor: '#2e9bff', fillOpacity: 1 })
        .addTo(mapa).bindPopup('Você está aqui');
      desenharMarcadores();
    }, function () { desenharMarcadores(); }, { timeout: 4000 });
  } else desenharMarcadores();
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
          '<br><a href="https://www.google.com/maps/dir/?api=1&destination=' +
          encodeURIComponent(m.local) + '" target="_blank">🧭 Ir (Google Maps)</a>');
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
        estado.config = config;
        salvar(false);
      }
      status('🟢 Agenda sincronizada às ' + new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }));
      render(); desenharMarcadores();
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
  if (nome === 'mapa') { iniciarMapa(); setTimeout(function () { if (mapa) { mapa.invalidateSize(); desenharMarcadores(); } }, 60); }
}
function relogio() {
  $('hud-relogio').textContent = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
}
document.addEventListener('DOMContentLoaded', function () {
  carregar(); render(); relogio(); setInterval(relogio, 30000);
  document.querySelectorAll('#rodape button').forEach(function (b) {
    b.onclick = function () { irParaAba(b.getAttribute('data-aba')); };
  });
  $('btn-nova').onclick = function () { abrirEditor(null); };
  $('btn-salvar-missao').onclick = salvarMissao;
  $('btn-apagar-missao').onclick = function () {
    if (!editandoId || !confirm('Apagar esta missão?')) return;
    estado.missoes = estado.missoes.filter(function (m) { return m.id !== editandoId; });
    salvar(); $('modal-missao').hidden = true; render();
  };
  $('btn-sync').onclick = sincronizar;
  $('btn-concluida-ok').onclick = function () { $('overlay-concluida').hidden = true; };
  document.querySelectorAll('[data-fechar]').forEach(function (b) {
    b.onclick = function () { b.closest('.modal-fundo').hidden = true; };
  });
  $('btn-configurar').onclick = function () {
    $('f-url').value = estado.config.url; $('f-senha').value = estado.config.senha;
    $('modal-conexao').hidden = false;
  };
  $('btn-salvar-conexao').onclick = function () {
    estado.config.url = $('f-url').value.trim();
    estado.config.senha = $('f-senha').value;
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
    a.href = URL.createObjectURL(blob); a.download = 'missoes-backup.json'; a.click();
  };
  $('input-importar').onchange = function (ev) {
    var arquivo = ev.target.files[0]; if (!arquivo) return;
    arquivo.text().then(function (texto) {
      var config = estado.config;
      estado = Object.assign(padrao(), JSON.parse(texto));
      estado.config = config;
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
