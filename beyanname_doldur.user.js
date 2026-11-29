// ==UserScript==
// @name         GümrükPortal — Beyanname No Otomatik Doldur
// @namespace    gumrukportal
// @version      1.0
// @description  Portaldaki "Sorgula" ile açılan Bakanlık Beyanname Durum Sorgulama sayfasına beyanname numarasını yazar ve imleci güvenlik kodu kutusuna getirir. Güvenlik kodunu siz girersiniz.
// @match        https://uygulama.gtb.gov.tr/BeyannameSorgulama/*
// @grant        none
// @run-at       document-idle
// @downloadURL  https://gumrukyazilim.github.io/GumrukPortal/beyanname_doldur.user.js
// @updateURL    https://gumrukyazilim.github.io/GumrukPortal/beyanname_doldur.user.js
// ==/UserScript==
(function () {
  'use strict';
  var m = location.hash.match(/bn=([0-9A-Za-z]{8,18})/);
  if (!m) return;
  var no = m[1].toUpperCase();
  var inp = document.getElementById('txtBeyannameNo');
  if (!inp) return;
  inp.value = no;
  inp.dispatchEvent(new Event('input', { bubbles: true }));
  inp.dispatchEvent(new Event('change', { bubbles: true }));
  var kod = document.getElementById('txtDogrulamaKodu');
  if (kod) { kod.focus(); }
  // Numara adres çubuğunda kalmasın
  try { history.replaceState(null, '', location.pathname + location.search); } catch (e) {}
})();
