// iPhone "Açık Araçlar" widget'ı köprüsü (2026-12-30)
// Yönetici portalı açtığında, kendi n8n sunucusuna kısa ömürlü oturum jetonunu iletir; n8n araç
// listesini bu jetonla YALNIZCA OKUR ve widget tablosunu yeniler. Portal verisine dokunmaz.
// Kaldırmak için: bu dosyayı ve index.html'deki <script> satırını silmek yeterli.
(function() {
    'use strict';
    var ADRES = 'https://n8n.195-35-0-89.sslip.io/webhook/acik-araclar-yenile';
    if (location.hostname !== 'gumrukyazilim.github.io') return; // yerel/test ortamında çalışmaz
    var son = 0;
    function gonder(enAzMs) {
        try {
            var u = window._auth && window._auth.currentUser;
            if (!u || localStorage.getItem('gumruk_role') !== 'admin') return;
            if (Date.now() - son < enAzMs) return;
            son = Date.now();
            u.getIdToken().then(function(t) {
                return fetch(ADRES, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true, body: new URLSearchParams({ fbt: t }) });
            }).catch(function() { /* widget yenilenmezse portal etkilenmez */ });
        } catch (e) { /* portal etkilenmez */ }
    }
    // Giriş yapılınca ilk gönderim, sonra 15 dakikada bir; sekmeden çıkarken son değişiklikler
    setInterval(function() { if (!document.hidden) gonder(15 * 60 * 1000); }, 5000);
    document.addEventListener('visibilitychange', function() { if (document.hidden) gonder(60 * 1000); });
})();
