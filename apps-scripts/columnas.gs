/* ═══════════════════════════════════════════════════════════════════════
   columnas.js — aviso por mail cuando el panel no encuentra una columna
   (30-dic-2026: renombraron el horómetro en dos planillas y el panel quedó
   sin consumo de pesados y sin camionetas, sin que nadie se enterara).

   Cada _build*_ y la auditoría declaran con _exigir_() las columnas que
   necesitan. Al final de construirSnapshot, columnasRevisar_() manda UN mail
   por problema, recién cuando se repite en dos corridas seguidas (para no
   avisar por una falla pasajera de Google). Si se arregla y vuelve a pasar,
   avisa de nuevo.
═══════════════════════════════════════════════════════════════════════ */
var COLUMNAS_DEST  = ['marcoskatz@grupoingeco.com.ar'];
var COLUMNAS_KEY   = 'ALERTAS_COLUMNAS';   // { clave: { n: corridas seguidas, avisado: bool, desde: 'yyyy-MM-dd HH:mm' } }
var COLUMNAS_CORRIDAS = 2;
var _COLS_FALTAN = [];

/** Anota las columnas (nombre → índice) que no se encontraron en una planilla. */
function _exigir_(planilla, indices, header){
  Object.keys(indices).forEach(function(nombre){
    if(indices[nombre] < 0) _COLS_FALTAN.push({ planilla: planilla, falta: nombre,
      hay: (header || []).filter(function(x){ return String(x || '').trim(); }).join(' · ') });
  });
}

/** Junta columnas faltantes y pestañas que no se pudieron leer, sin repetir. */
function _columnasProblemas_(meta){
  var vistos = {}, out = [];
  var sumar = function(p){ var k = p.planilla + '|' + p.falta; if(!vistos[k]){ vistos[k] = 1; p.clave = k; out.push(p); } };
  _COLS_FALTAN.forEach(sumar);
  (meta || []).forEach(function(m){
    if(m.status === 'ERROR') sumar({ planilla: m.tab, falta: 'no se pudo leer la planilla', hay: '', detalle: m.detalle });
  });
  return out;
}

/** Decide qué avisar. Pura: recibe el estado anterior y devuelve el nuevo + lo que hay que mandar. */
function _columnasDecidir_(problemas, previo, ahora){
  var estado = {}, avisar = [];
  problemas.forEach(function(p){
    var a = previo[p.clave] || { n: 0, avisado: false, desde: ahora };
    var e = { n: Math.min(a.n + 1, 99), avisado: a.avisado, desde: a.desde };
    if(!e.avisado && e.n >= COLUMNAS_CORRIDAS){ avisar.push(p); e.avisado = true; }
    estado[p.clave] = e;
  });
  return { estado: estado, avisar: avisar };
}

function columnasRevisar_(meta){
  var props = PropertiesService.getScriptProperties(), previo = {};
  try{ previo = JSON.parse(props.getProperty(COLUMNAS_KEY) || '{}') || {}; }catch(e){ previo = {}; }
  var r = _columnasDecidir_(_columnasProblemas_(meta), previo,
    Utilities.formatDate(new Date(), 'America/Argentina/Buenos_Aires', 'yyyy-MM-dd HH:mm'));
  // El mail va antes de guardar: si falla el envío, se reintenta en la próxima corrida.
  if(r.avisar.length) _columnasMail_(r.avisar, '');
  props.setProperty(COLUMNAS_KEY, JSON.stringify(r.estado));
}

function _columnasMail_(problemas, prefijo){
  var esc = function(s){ return String(s == null ? '' : s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;'); };
  var uno = problemas.length === 1;
  var texto = 'El panel INGECOV no encuentra ' + (uno ? 'un dato' : problemas.length + ' datos') + ' en las planillas.\n'
    + 'Suele pasar cuando alguien le cambia el nombre a una columna o a una pestaña. Los datos no se pierden, '
    + 'pero el panel los deja de mostrar hasta que se corrija.\n\n'
    + problemas.map(function(p){ return '- ' + p.planilla + ': ' + p.falta + (p.detalle ? ' (' + p.detalle + ')' : '')
        + (p.hay ? '\n  Columnas que hay hoy: ' + p.hay : ''); }).join('\n\n');
  var html = '<div style="font-family:Arial,Helvetica,sans-serif;font-size:14px;color:#222;max-width:640px">'
    + '<p>El panel INGECOV no encuentra ' + (uno ? 'un dato' : problemas.length + ' datos') + ' en las planillas.</p>'
    + '<p>Suele pasar cuando alguien le cambia el nombre a una columna o a una pestaña. Los datos no se pierden, '
    + 'pero el panel los deja de mostrar hasta que se corrija.</p>'
    + problemas.map(function(p){ return '<div style="border-left:4px solid #0f766e;padding:6px 12px;margin:14px 0">'
        + '<b>' + esc(p.planilla) + '</b><br>Falta: <b>' + esc(p.falta) + '</b>'
        + (p.detalle ? '<br><span style="color:#555">' + esc(p.detalle) + '</span>' : '')
        + (p.hay ? '<br><span style="color:#555;font-size:12px">Columnas que hay hoy: ' + esc(p.hay) + '</span>' : '') + '</div>'; }).join('')
    + '</div>';
  MailApp.sendEmail({ to: COLUMNAS_DEST.join(','), name: 'Panel INGECO', body: texto, htmlBody: html,
    subject: (prefijo || '') + '[INGECO] El panel no encuentra ' + (uno ? problemas[0].falta + ' en ' + problemas[0].planilla : problemas.length + ' datos en las planillas') });
}

/** ?ep=columnas&key=… → estado guardado; con &probar=1 manda un mail de prueba. */
function columnasEstado(probar){
  if(probar) _columnasMail_([{ planilla: 'Ejemplo: combustible pesados', falta: 'horómetro', hay: 'FECHA · OPERARIO · CÓDIGO · CANTIDAD (L)' }], '[PRUEBA] ');
  return { estado: JSON.parse(PropertiesService.getScriptProperties().getProperty(COLUMNAS_KEY) || '{}'), destino: COLUMNAS_DEST, prueba: !!probar };
}
