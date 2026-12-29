/*
 * GÜMRÜKPORTAL — EVRAK ALAN ÇIKARICI (Faz 2.1)
 * ---------------------------------------------------------------------------
 * OCR metninden denetim motorunun (denetim-motoru.js) ihtiyaç duyduğu alanları okur.
 * Saf fonksiyonlar; DOM/Firebase/ağ YOK. Portal <script src>, Node require().
 *
 * Gerçek evraklardan öğrenilenler (2026-11-08, 6 araç):
 *  - Tek PDF birden çok belge taşır ("Ordino cmr t1": ordino + CMR + T2) → önce BÖLÜNÜR.
 *  - Alman A.TR formunda kutular 9/10/11 numaralı ("Rohmasse" = brüt) → kutu NO'su değil ETİKET okunur.
 *  - Taranmış formlarda etiket ve değer ayrı sütunlarda gelir → ağırlıkta makullük (≥300 kg) ve
 *    "tek başına satır / kg birimi" şartı; ordinoda etiket listesi ile ":" değer listesi sırayla eşlenir.
 *  - OCR şasiyi bozabilir (W1K… → WIR…): şasi DÜZELTİLMEZ, karttaki şasiye en yakın aday ham hâliyle alınır.
 *
 *   EvrakCikarici.cikar(metin, { ipucu, refSasi, dosya:{dosyaId, ad} })
 *     → [{ tur, alanlar: { alan: { deger, ham, guven, kaynak } } }]
 *   EvrakCikarici.birlestir(mevcutEvrakAlanlari, [cikarSonuclari...]) → yeni evrakAlanlari
 */
(function (kok, fabrika) {
  if (typeof module === 'object' && module.exports) module.exports = fabrika(require('./denetim-motoru.js'));
  else kok.EvrakCikarici = fabrika(kok.DenetimMotoru);
})(typeof window !== 'undefined' ? window : this, function (DM) {
  'use strict';

  var SURUM = '2026-12-29-c6';
  var GUVEN_PUAN = { yuksek: 3, orta: 2, dusuk: 1 };

  function U(s) { return String(s == null ? '' : s).toLocaleUpperCase('tr').replace(/İ/g, 'I'); }
  // OCR'daki form alan kodları: [18 04], (11 07], [1302], (16 15 074) → boşluk
  function kodTemizle(s) { return String(s).replace(/[\[(]\s*\d{2}\s?\d{2}(?:\s?\d{3})?\s*[\])]/g, ' '); }
  function kes(s, i, n) { return String(s).slice(Math.max(0, i), i + (n || 80)).replace(/\s+/g, ' ').trim(); }
  function alan(deger, ham, guven) { return { deger: deger, ham: String(ham || '').slice(0, 120), guven: guven || 'orta' }; }

  // ── Giriş gümrük kapısı: T1/T2 51. kutu (NCTS 17 04, geçiş gümrük idaresi) ──
  // Yalnız geçiş idaresi başlığının altındaki TR kodu okunur; varış (53. kutu), hareket ve çıkış idareleri alınmaz.
  var GECIS_BASLIK = /DURCHGANGSZOLL?ST\w*|OFFICES?\s*(?:\(S\))?\s*OF\s+TRANSIT|TRANSIT\s+OFFICES?|TRANS[I]T\s+(?:G[UÜ]MR[UÜ]K\s+)?(?:[I]DARE(?:S[I]|LER[I])|M[UÜ]D[UÜ]RL[UÜ][GĞ][UÜ])|GE[CÇ][I][SŞ]\s+G[UÜ]MR[UÜ]K\s+(?:[I]DARE(?:S[I]|LER[I])|M[UÜ]D[UÜ]RL[UÜ][GĞ][UÜ])|ТРМУ|МУ\s+НА\s+ТРАНЗИТ|UFFICIO\s+DI\s+PASSAGGIO|BUREAU\s+DE\s+PASSAGE/g;
  var BOLUM_SONU = /ABGANGSZOL|AUSGANGSZOL|BEST[I]MMUNGSZOL|HAREKET\s+G[UÜ]M|VAR[I][SŞ]\s+G[UÜ]M|[CÇ][I]K[I][SŞ]\s+(?:G[UÜ]M|KAPIS)|OFF[I]CE\s+OF\s+(?:DEPARTURE|DEST[I]NAT[I]ON|EX[I]T)|DEST[I]NAT[I]ON|DEPARTURE|ОМУ|ПМУ|МУ\s+НА\s+НАПУСКАНЕ|KONTROL/;
  function girisGumrugu(metin) {
    var M = U(metin), sonuc = { kod: '', adaylar: [], belge: '', disGiden: false }, m;
    // Türkiye'den çıkan beyan (hareket idaresi TR): 51. kutudaki TR kodu giriş kapısı değil, çıkıştır
    sonuc.disGiden = /HAREKET\s+G[UÜ]MR[UÜ]K\s+[I]DARES[I][^\n]{0,20}(?:\n\s*){0,3}TR\s?\d{6}/.test(M);
    if (sonuc.disGiden) return sonuc;
    GECIS_BASLIK.lastIndex = 0;
    while ((m = GECIS_BASLIK.exec(M))) {
      var parca = M.slice(m.index + m[0].length, m.index + m[0].length + 160);
      var son = parca.search(BOLUM_SONU);
      if (son > -1) parca = parca.slice(0, son);
      var re = /(?:^|[^A-Z0-9])TR\s*[:\-]?\s*(\d{6})(?!\d)/g, k;
      while ((k = re.exec(parca))) if (sonuc.adaylar.indexOf(k[1]) === -1) sonuc.adaylar.push(k[1]);
    }
    if (sonuc.adaylar.length === 1) sonuc.kod = sonuc.adaylar[0];
    if (sonuc.adaylar.length) sonuc.belge = /(?:^|[^A-Z0-9])T\s?2(?![A-Z0-9])/.test(M) ? 'T2' : /(?:^|[^A-Z0-9])T\s?1(?![A-Z0-9])/.test(M) ? 'T1' : 'T1/T2';
    return sonuc;
  }

  // ── Belge bölme ──────────────────────────────────────────────────────
  var ISARET = [
    ['cmr', /INTERNATIONAL CONSIGNMENT NOTE|ULUSLARARASI HAMULE SENED|INTERNATIONALER FRACHTBRIEF|LETTRE DE VOITURE INTERNATIONAL/],
    // mrn = transit (T1/T2); ihracat = ihracat beyannamesi (Ausfuhrbegleitdokument). İlk harfi düşen OCR da tanınır.
    ['mrn', /ERSANDBEGLEITDOK|TRANSIT[- ]?BEGLEITDOKUMENT|TRANSIT ACCOMPANYING|TRANSIT REFAKAT/],
    ['ihracat', /A[UN]S[FP]UHRBEGLEITDOK|EXPORT ACCOMPANYING|CDS EXPORT/],
    ['ordino', /TA[SŞ]IMA SENET NO|AMBARA G[I]R[I][SŞ] TAR[I]H|\bORD[I]NO\b/],
    ['ozet', /G[I]R[I][SŞ] [OÖ]ZET BEYAN|[OÖ]ZET BEYAN (?:FORMU|NO\b|NUMARASI)/],
    ['atr', /WARENVERKEHRSBESCHEINIGUNG|MOVEMENT CERTIFICATE|DOLA[SŞ]IM BELGES/],
    ['coc', /CERTIFICATE OF CONFORMITY|[UÜ]BEREINSTIMMUNGSBESCHEINIGUNG|\bAT UYGUNLUK BELGES|EINZELGENEHMIGUNG/],
    ['ulm', /M[UÜ]NFER[I]T [I]THAL ARA[CÇ]|ULM-03-FR/],
    ['fatura', /\bRECHNUNG\b|COMMERCIAL INVOICE|\bINVOICE\b/]
  ];
  var IPUCU_TUR = { atr: 'atr', coc: 'coc', fatura: 'fatura', rapor: 'ulm', mrn: 'mrn', ihracat: 'ihracat', tse: '', navlun: '' };
  var IHRACAT_DOSYA = /[I]HRACAT[ _\-]*(?:BEYAN|ABD|EAD|MRN|\.PDF)|AUSFUHR|EXPORT[ _\-]*(?:DECL|ACC|MRN)/;
  // Gümrük beyan formunun kendi sayfası ("In Rechnung gestellter Gesamtbetrag" kutusu yüzünden fatura sanılmasın)
  var BEYAN_FORMU = /ART DER ANMELDUNG|AUS[FP]UHRZOLLSTELLE|WARENN?UMMER|ROHMASSE/;

  function belgeleriBol(metin, ipucu, dosyaAdi) {
    var t = String(metin || ''), M = U(t);
    var bulunan = [];
    ISARET.forEach(function (x) {
      if (x[0] === 'fatura') return;
      var m = x[1].exec(M);
      if (m) bulunan.push({ tur: x[0], i: m.index });
    });
    if (!bulunan.length) {
      var tur = IPUCU_TUR[ipucu] !== undefined ? IPUCU_TUR[ipucu] : '';
      if ((!tur || tur === 'mrn' || tur === 'fatura') && IHRACAT_DOSYA.test(U(dosyaAdi))) tur = 'ihracat';
      if (!tur && ISARET[ISARET.length - 1][1].test(M)) tur = 'fatura';
      return tur ? [{ tur: tur, metin: t }] : [];
    }
    bulunan.sort(function (a, b) { return a.i - b.i; });
    var parcalar = bulunan.map(function (b, k) {
      var bas = k === 0 ? 0 : b.i, son = k + 1 < bulunan.length ? bulunan[k + 1].i : t.length;
      return { tur: b.tur, metin: t.slice(bas, son) };
    });
    // Noter tasdikli fatura + ihracat belgesi: ilk işaretten önceki kısım faturaysa ayrı belge
    var on = M.slice(0, bulunan[0].i);
    if (bulunan[0].i > 200 && ISARET[ISARET.length - 1][1].test(on) && !BEYAN_FORMU.test(on)) {
      parcalar[0].metin = t.slice(bulunan[0].i, parcalar.length > 1 ? bulunan[1].i : t.length);
      parcalar.unshift({ tur: 'fatura', metin: t.slice(0, bulunan[0].i) });
    }
    return parcalar;
  }

  // ── Şasi ─────────────────────────────────────────────────────────────
  function hamming(a, b) { var d = 0; for (var i = 0; i < 17; i++) if (a[i] !== b[i]) d++; return d; }
  function sasiBul(metin, refSasi) {
    var M0 = U(metin);
    var T = M0.replace(/[^A-Z0-9]+/g, ' ');
    var ham = T.match(/\b[A-Z0-9]{17}\b/g) || [];
    // Etiketten sonra boşluklu yazılmış şasi: "FIN# WUA ZZZ GYX TA5 002 59"
    var etRe = /(?:\bFIN\b|\bVIN\b|FAHRGESTELL\w*|CHASSIS|[SŞ]AS[I]\s*NO|SASE-?NO)\W{0,6}((?:[A-Z0-9]{1,8}[ \-]){1,8}[A-Z0-9]{1,8})/g, em;
    while ((em = etRe.exec(M0))) {
      var bitisik = em[1].replace(/[ \-]/g, '');
      if (bitisik.length >= 17) ham.push(bitisik.slice(0, 17));
    }
    var adaylar = ham.filter(function (v, i) {
      return ham.indexOf(v) === i && !/^[A-Z]{2}\d{15}$/.test(v) && /\d/.test(v) && /[A-Z]/.test(v);
    });
    var ref = refSasi ? U(refSasi).replace(/[^A-Z0-9]/g, '') : '';
    if (ref.length === 17) {
      var en = null;
      adaylar.forEach(function (v) { var d = hamming(v, ref); if (d <= 6 && (!en || d < en.d)) en = { v: v, d: d }; });
      if (en) return { sasi: en.v, uzaklik: en.d, sayi: adaylar.length };
      return { sasi: '', sayi: adaylar.length };
    }
    var ilk = adaylar.find(function (v) { return /^[A-HJ-NPR-Z0-9]{17}$/.test(v); }) || adaylar[0] || '';
    return { sasi: ilk, sayi: adaylar.length };
  }
  function sasiAlani(metin, refSasi) {
    var s = sasiBul(metin, refSasi);
    if (!s.sasi) return null;
    return alan(s.sasi, s.sasi, s.uzaklik === 0 ? 'yuksek' : (s.uzaklik === undefined ? 'orta' : 'dusuk'));
  }

  // ── Sayılar ──────────────────────────────────────────────────────────
  var SAYI_RE = /\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d+(?:[.,]\d{1,2})?/g;
  // Etiketten sonraki pencerede makul brüt ağırlık: 300-80000 kg; "kg" birimi ya da tek başına satır şartı
  function brutBul(metin, etiketRe, pencere) {
    var t = kodTemizle(metin), M = U(t);
    var re = new RegExp(etiketRe.source, 'g'), m, asim = null;
    while ((m = re.exec(M))) {
      var bas = m.index + m[0].length, parca = t.slice(bas, bas + (pencere || 260));
      var sm, r2 = new RegExp(SAYI_RE.source, 'g');
      while ((sm = r2.exec(parca))) {
        var n = DM.kgAyristir(sm[0]);
        // Sınırı aşan "… KG" değeri aranmaya devam edilir; başka ağırlık yoksa birlestir() yazmadan uyarı üretsin diye döner
        if (n !== null && n > 0 && !DM.kiloGecerli(sm[0])) { if (!asim && /^\s*KG\b/i.test(parca.slice(sm.index + sm[0].length))) asim = alan(n, sm[0] + ' KG', 'dusuk'); continue; }
        if (n === null || n < 300) continue;
        var sonra = parca.slice(sm.index + sm[0].length, sm.index + sm[0].length + 6);
        var satirBas = parca.lastIndexOf('\n', sm.index) + 1, satirSon = parca.indexOf('\n', sm.index);
        var satir = parca.slice(satirBas, satirSon < 0 ? parca.length : satirSon).trim();
        var kgVar = /^\s*KG\b/i.test(sonra);
        var tekBasina = /^\d[\d.,]*\s*(?:KG)?(?:\s+\d{1,2})?$/i.test(satir);
        if (!kgVar && !tekBasina) continue;
        if (!kgVar && n >= 2015 && n <= 2035) continue; // yıl olabilir
        return alan(n, kes(t, m.index, 60) + ' … ' + satir, kgVar ? 'yuksek' : 'orta');
      }
    }
    return asim;
  }
  function kapAdetDesen(metin) {
    var M = DM.tarihSil(U(metin)); // "21.12.26 ADET" → tarih, adet değil
    var m = M.match(/\b(\d{1,3})\s*[X×]\s*(?:NEU\w*\s+|NEW\s+)?(?:PKW|FAHRZEUG|VEHICLE|CAR\b|KFZ|ARA[CÇ]|OTO|ADET|UNIT|STK|ST[UÜ]CK)/);
    if (m) return alan(parseInt(m[1], 10), kes(M, m.index, 40), 'yuksek');
    m = M.match(/\b(\d{1,3})\s*(?:-\s*)?(?:ADET|STK\.?|ST[UÜ]CK|UNITS?\b|PCS\b)/);
    if (m) return alan(parseInt(m[1], 10), kes(M, m.index, 40), 'orta');
    return null;
  }
  function kapEtiket(metin, etiketRe) {
    var t = kodTemizle(metin), M = DM.tarihSil(U(t));
    var m = etiketRe.exec(M);
    if (!m) return null;
    var parca = M.slice(m.index + m[0].length, m.index + m[0].length + 120);
    var s = parca.match(/(?:^|[^\d.,])(\d{1,3})(?![\d.,])/);
    if (!s) return null;
    var n = parseInt(s[1], 10);
    return n >= 1 && n <= 999 ? alan(n, kes(M, m.index, 70), 'orta') : null;
  }
  // OCR iki etiketi tek satırda birleştirebilir ("TAŞIMA SENET NO AMBARA GİRİŞ TARİHİ"); ayrılmazsa bütün
  // değerler bir satır kayar ve giriş tarihi KAP ADEDİ'ne düşer.
  var ORDINO_ETIKET = /TA[SŞ]IMA SENE[DT] NO|AMBARA G[I]R[I][SŞ] TAR[I]H[I]|KAP (?:ADED[I]|SAYISI)|E[SŞ]YANIN K[I]LOSU|E[SŞ]YA C[I]NS[I]|[SŞ]AS[I] NO|PLAKA ÇEK[I]C[I](?: DORSE)?|G[I]R[I][SŞ] KAPISI|F[I]RMA ADI/g;
  function etiketAyir(satir) {
    var M = U(satir).replace(/\s+/g, ' ').trim(), p = M.match(ORDINO_ETIKET) || [];
    return p.length > 1 && !M.replace(ORDINO_ETIKET, '').trim() ? p : [M];
  }
  // Ordinoda kap değeri: "1- ADET", "2 ADET", "1". Tarih, taşıma senet no ya da ağırlık kap sayılmaz.
  function ordinoKap(v) {
    var s = DM.tarihSil(U(v)).trim();
    if (!/\d/.test(s)) return DM.kapAyristir(s);
    var m = s.match(/^[^\dA-ZÇĞÖŞÜ]*(\d{1,3})(?:\s*[-–]?\s*(?:ADET|KAP|KOL[I]|PAKET|PCS|STK|ARA[CÇ])|\s*$)/);
    return m ? parseInt(m[1], 10) : null;
  }
  // Ordino düzeni: etiket satırları alt alta, sonra ":" ile başlayan değer satırları aynı sırayla
  function etiketDegerEsle(metin) {
    var satirlar = String(metin).split(/\r?\n/).map(function (s) { return s.trim(); }).filter(Boolean);
    var sonuc = {}, blok = [], degerler = null;
    for (var i = 0; i < satirlar.length; i++) {
      var s = satirlar[i];
      var inline = s.match(/^([A-ZÇĞİÖŞÜ .\/]{3,40}?)\s*:\s*(\S.*)$/);
      if (inline && /[A-ZÇĞİÖŞÜ]{3}/.test(inline[1])) { sonuc[U(inline[1]).trim()] = inline[2].trim(); continue; }
      if (/^:/.test(s)) {
        if (degerler === null) degerler = [];
        degerler.push(s.replace(/^:\s*/, ''));
        continue;
      }
      if (degerler !== null) break; // değer bloğu bitti
      if (/^[A-ZÇĞİÖŞÜ .\/]{4,40}$/.test(s)) blok = blok.concat(etiketAyir(s));
      else blok = []; // etiket bloğu yalnız değerlerin hemen öncesindeki kesintisiz satırlar
    }
    if (degerler) blok.slice(0, degerler.length).forEach(function (e, k) { if (!(e in sonuc)) sonuc[e] = degerler[k]; });
    return sonuc;
  }

  // ── Fatura no / tutar / GTİP (ihracat beyannamesi, T2, A.TR, araç faturası) ──────────────
  var TUTAR_DESEN = '(\\d{1,3}(?:[.,\' ]\\d{3})+(?:[.,]\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)';
  // "116.180,00" · "535.000,-" · "102000" · "215000.00" → sayı
  function paraOku(s) {
    var n = DM.paraAyristir(s);
    return n !== null && n >= 500 && n <= 5000000 ? n : null;
  }
  var TARIH_GIBI = /^\d{1,2}[.\/\-]\d{1,2}[.\/\-]\d{2,4}$/;
  function faturaNoTemiz(s) {
    var v = String(s || '').replace(/^[\s:#]+/, '').replace(/[\/\-.,;:]+$/, '');
    return /\d/.test(v) && v.length <= 30 && !TARIH_GIBI.test(v) ? v : '';
  }
  // "[N380] 2026/12-8330" · "N380/2026-11-033//" · "Z|380|MCAMAS-03"
  function n380Bul(M) {
    var re = /(?:\bN\s?380\s*[\])}]?|\bZ\|380)[\s|\/:]*([A-Z0-9][A-Z0-9\/\-.]*)(?:[ ]+([A-Z0-9\/\-.]*\d[A-Z0-9\/\-.]*))?/g, m;
    while ((m = re.exec(M))) {
      var v = faturaNoTemiz(m[1]) || (m[2] ? faturaNoTemiz(m[1] + ' ' + m[2]) : ''); // "RE 1234"
      if (v) return { v: v, ham: kes(M, m.index, 50) };
    }
    return null;
  }
  function faturaNoEtiket(M) {
    var re = /(?:INVOICE|RECHNUNGS?|FATURA|FACTURE|FATTURA)[ \t\-]*(?:NO|NR|NUMBER|NUMMER|N°|#)\.?[ \t]*[:#]?\s*([A-Z0-9][A-Z0-9\/\-.]*)/g, m;
    while ((m = re.exec(M))) { var v = faturaNoTemiz(m[1]); if (v) return { v: v, ham: kes(M, m.index, 60) }; }
    return null;
  }
  function etiketliTutar(M, etiket) {
    var re = new RegExp('(?:' + etiket + ')[^\\d\\n]{0,25}(?:\\n\\s*)?(?:€|EUR)?\\s*' + TUTAR_DESEN + '(?!\\d|[.,]\\d)', 'g'), m;
    while ((m = re.exec(M))) { var n = paraOku(m[1]); if (n !== null) return { v: n, ham: kes(M, m.index, 70) }; }
    return null;
  }
  function eurTutar(M) {
    var re = new RegExp('(?:^|[^\\d.,])' + TUTAR_DESEN + '(?:,-|,–)?\\s*(?:€|EUR\\b)', 'g'), m, bul = [];
    while ((m = re.exec(M))) { var n = paraOku(m[1]); if (n !== null && bul.every(function (x) { return x.v !== n; })) bul.push({ v: n, ham: kes(M, m.index, 40) }); }
    return bul.length === 1 ? bul[0] : null; // birden çok farklı EUR tutarı varsa tahmin edilmez
  }
  // 8 haneli araç GTİP'i: "87038090", "8703 80 90", "870333 19", "8703.80.90"
  function gtipleri(M) {
    var re = /(^|[^\d.,\/\-])(87(?:0[1-5]|11|16)[ .]?\d{2}[ .]?\d{2})(?![\d,])/g, m, l = [];
    while ((m = re.exec(M))) l.push({ v: m[2].replace(/\D/g, ''), i: m.index + m[1].length, son: m.index + m[0].length });
    return l;
  }
  function tanimOku(d) {
    var r = {};
    var n = d.match(/(?:^|[^A-ZÄÖÜ])(NEU(?:ER|ES|EN|E|WAGEN|FAHRZEUG)?|NEW|NEUF)(?![A-ZÄÖÜ])|(?:^|[^А-Я])НОВ(?![А-Я])/), g = d.match(/GEBRAUCHT\w*|\bUSED\b|УПОТРЕБЯВАН(?=[^А-Я])/);
    if (g && !/НЕУПОТРЕБЯВАН/.test(d)) r.durum = alan('KULLANILMIS', kes(d, g.index, 40), 'orta');
    else if (n) r.durum = alan('YENI', kes(d, n.index, 40), 'yuksek');
    var e = /ELE[KC]TRO|ELECTRIC/.test(d), b = /BENZIN|PETROL|FREMDZ[UÜ]NDUNG/.test(d), z = /DIESEL|SELBSTZ[UÜ]NDUNG/.test(d);
    var y = /HYBRID|PLUG-?IN/.test(d) || (e && (b || z)) ? 'Hibrit' : (e ? 'Elektrikli' : (z ? 'Dizel' : (b ? 'Benzin' : '')));
    if (y) r.yakit = alan(y, 'eşya tanımı', 'orta');
    return r;
  }
  // Kalemdeki ağırlıklar: tek başına duran sayılar. İki kez geçen değer kesin (Rohmasse = Eigenmasse); "4099" rejim kodudur.
  function kalemKilo(p, ondalikSart) {
    var temiz = p.replace(/[\[(|]?\b(?:Y\d{3}|\d[A-Z]{3}|N\d{3}|C\d{3})[\])]?[\/ ]*[\d.,]*/g, ' ');
    var l = temiz.split(/\s+/).filter(function (x) { return /^\d+(?:[.,]\d+)*$/.test(x); }).map(function (x) { return { h: x, n: DM.kgAyristir(x) }; })
      .filter(function (x) { return x.n !== null && x.n >= 400 && x.n <= 9999 && x.h !== '4099' && x.h !== '1000' && (!ondalikSart || /[.,]\d{3,}$/.test(x.h)); });
    var cift = l.find(function (x, i) { return l.some(function (y, k) { return k > i && y.n === x.n; }); });
    if (cift) return { brut: alan(cift.n, cift.h + ' (iki kez)', 'yuksek'), net: alan(cift.n, cift.h + ' (iki kez)', 'yuksek') };
    l = l.filter(function (x) { return !(/^\d{4}$/.test(x.h) && x.n >= 2015 && x.n <= 2035); }); // yıl olabilir
    if (l.length === 2 && Math.abs(l[0].n - l[1].n) / Math.max(l[0].n, l[1].n) <= 0.2)
      return { brut: alan(Math.max(l[0].n, l[1].n), l[0].h + ' / ' + l[1].h, 'orta'), net: alan(Math.min(l[0].n, l[1].n), l[0].h + ' / ' + l[1].h, 'orta') };
    return l.length === 1 ? { brut: alan(l[0].n, l[0].h, 'orta') } : {};
  }
  // Beyannamede aracın kendi kalemi: şasiden başlar, başka bir aracın şasisinde biter (T2 birden çok araç taşır)
  function kalemBul(M, refSasi) {
    var s = sasiBul(M, refSasi).sasi;
    if (!s) return null;
    var re = /\b[A-Z0-9]{17}\b/g, m, hep = [];
    while ((m = re.exec(M))) if (/\d/.test(m[0]) && /[A-Z]/.test(m[0]) && !/^[A-Z]{2}\d{15}$/.test(m[0])) hep.push({ v: m[0], i: m.index });
    var ayni = hep.filter(function (x) { return hamming(x.v, s) <= 6; }), baska = hep.filter(function (x) { return hamming(x.v, s) > 6; });
    if (!ayni.length) return null;
    var g = gtipleri(M), sec = null;
    ayni.forEach(function (x) {
      var son = baska.map(function (b) { return b.i; }).filter(function (i) { return i > x.i; })[0] || M.length;
      if (g.some(function (k) { return k.i > x.i && k.i < son; }) || !sec) sec = { i: x.i, son: son };
    });
    var on = Math.max(0, sec.i - 400);
    baska.forEach(function (b) { if (b.i < sec.i) on = Math.max(on, b.i + 17); });
    g.forEach(function (k) { if (k.i < sec.i) on = Math.max(on, k.son); });
    return { tanim: M.slice(on, sec.i), kalem: M.slice(sec.i, sec.son), tekArac: !baska.length };
  }
  function kalemAlanlari(M, refSasi) {
    var a = {}, k = kalemBul(M, refSasi);
    if (!k) return { a: a, k: null };
    var g = gtipleri(k.kalem)[0], tum = gtipleri(M);
    if (!g && k.tekArac && tum.length && tum.every(function (x) { return x.v === tum[0].v; })) a.gtip = alan(tum[0].v, tum[0].v, 'orta');
    if (g) a.gtip = alan(g.v, kes(k.kalem, g.i, 12), 'yuksek');
    var kilo = kalemKilo(g ? k.kalem.slice(g.son) : k.kalem);
    if (!kilo.brut && k.tekArac) kilo = kalemKilo(M, true);
    if (kilo.brut) a.brut = kilo.brut;
    if (kilo.net) a.net = kilo.net;
    var t = tanimOku(k.tanim + ' ' + k.kalem.slice(0, 160));
    if (t.durum) a.durum = t.durum;
    if (t.yakit) a.yakit = t.yakit;
    return { a: a, k: k };
  }
  // MRN kontrol hanesi (ISO 6346 yöntemi): OCR'ın bozduğu "28DE80010231998480" ile doğru "26DE800102319984B0" ayrılır
  function mrnGecerli(v) {
    var t = 0;
    for (var i = 0; i < 17; i++) {
      var c = v.charCodeAt(i), n = c < 58 ? c - 48 : 10 + (c - 65) + Math.floor((c - 65 + 9) / 10);
      t += n * Math.pow(2, i);
    }
    return String(t % 11 % 10) === v[17];
  }
  function mrnNoBul(M, dosyaAdi) {
    var l = (M + ' ' + U(dosyaAdi).replace(/[^A-Z0-9]+/g, ' ')).match(/\b\d{2}[A-Z]{2}[A-Z0-9]{14}\b/g) || [];
    var b = M.match(/MRN\s*:?\s*(\d{2}[A-Z]{2}(?: [A-Z0-9]{4}){3} [A-Z0-9]{2})\b/);
    if (b) l.push(b[1].replace(/ /g, ''));
    var iyi = l.find(mrnGecerli);
    return iyi ? alan(iyi, iyi, 'yuksek') : (l[0] ? alan(l[0], l[0], 'orta') : null);
  }

  // ── Belge türüne göre alanlar ─────────────────────────────────────────
  var BRUT_ETIKET = /ROHMA\w*|GROSS (?:WEIGHT|MASS)|BRUTTO\s*GEWICHT|BRUTTOMASSE|BR[UÜ]T (?:A[GĞ]IRLIK|K[UÜ]TLE)|E[SŞ]YANIN K[I]LOSU|MASSE BRUTE|POIDS BRUT/;

  function atrAlanlari(t, sec) {
    var a = {};
    var s = sasiAlani(t, sec.refSasi); if (s) a.sasi = s;
    var k = kapAdetDesen(t);
    if (!k) { var sb = sasiBul(t, ''); if (sb.sayi) k = alan(sb.sayi, 'kap adedi yazmıyor; şasi sayısından (' + sb.sayi + ')', 'dusuk'); }
    if (k) a.kap = k;
    // 14. kutudan sonrası matbu açıklama metnidir ("8703…" / "kg" örneği okunmaz)
    var form = t.slice(0, (function (i) { return i < 0 ? t.length : i; })(U(t).search(/ERL[AÄ]UTERUNGEN ZUR|EXPLANATORY NOTES|BELGES[I]N[I]N DOLDURULMASI/)));
    var b = brutBul(t, BRUT_ETIKET);
    if (!b || b.guven !== 'yuksek') { // Birimi yazan tek değer ("3130kg"), etiketin yanındaki birimsiz sayıdan (mühür "940") üstündür
      var kgler = [], km, kr = /(?:^|[^\d.,])(\d{1,3}(?:[.,]\d{3})+(?:[.,]\d{1,2})?|\d{3,5}(?:[.,]\d{1,3})?)\s*KG\b/g;
      while ((km = kr.exec(U(form)))) { var kn = DM.kgAyristir(km[1]); if (kn !== null && kn >= 300 && kn <= 80000 && kgler.indexOf(kn) < 0) kgler.push(kn); }
      if (kgler.length === 1) b = alan(kgler[0], kgler[0] + ' kg (etiketten uzak)', 'orta');
    }
    if (b) a.brut = b;
    var F = U(form), no = F.match(/A\.?\s?TR\.?\s*(?:N[RO°º]|№)\.?\s*[:.]?\s*([A-Z]{1,2}\s?\d{5,8})\b/);
    if (no) a.atrNo = alan(no[1].replace(/\s/g, ''), no[0], 'yuksek');
    var g = gtipleri(F)[0]; if (g) a.gtip = alan(g.v, g.v, 'orta'); // A.TR'de GTİP zorunlu değildir: yoksa uyarı çıkmaz
    if (s) {
      var kal = kalemBul(F, sec.refSasi), tn = kal ? tanimOku(kal.tanim + ' ' + kal.kalem.slice(0, 160)) : {};
      if (tn.durum) a.durum = tn.durum;
      if (tn.yakit) a.yakit = tn.yakit;
    }
    return a;
  }
  function cmrAlanlari(t, sec) {
    var a = {};
    var s = sasiAlani(t, sec.refSasi); if (s) a.sasi = s;
    var k = kapAdetDesen(t); if (k) { a.kap = k; if (k.deger > 1) a.aracSayisi = alan(k.deger, k.ham, k.guven); }
    var b = brutBul(t, /GROSS WEIGHT|BR[UÜ]T A[GĞ]IRLIK|BRUTTOGEWICHT|POIDS BRUT/, 320); if (b) a.brut = b;
    return a;
  }
  function mrnAlanlari(t, sec) {
    var a = {};
    var M = U(t), m = mrnNoBul(M); if (m) a.mrnNo = m;
    var k = kapEtiket(t, /PACKST(?:[UÜ]CKE)?\.?\s*INSG(?:ESAMT|ES)?\.?|TOTAL NUMBER OF PACKAGES|TOPLAM KAP SAYISI/);
    if (k) { a.kap = k; if (k.deger > 1) a.aracSayisi = alan(k.deger, k.ham, k.guven); }
    var b = brutBul(t, /GESAMTROHMA\w*|ROHMA\w*|TOTAL GROSS MASS|GROSS MASS|BR[UÜ]T K[UÜ]TLE/); if (b) a.brut = b;
    var s = sasiAlani(t, sec.refSasi); if (s) a.sasi = s;
    // T1/T2'deki aracın kendi kalemi: GTİP ve ağırlık (gönderinin toplamı değil). Kalemdeki fatura no yalnız başka belgelerle karışmasın diye alınmaz.
    var k = kalemAlanlari(M, sec.refSasi).a;
    if (k.gtip) a.gtip = k.gtip;
    if (k.brut && k.brut.guven === 'yuksek') a.aracBrut = k.brut;
    if (k.durum) a.durum = k.durum;
    if (k.yakit) a.yakit = k.yakit;
    return a;
  }
  // İhracat beyannamesi (Ausfuhrbegleitdokument / EAD): şasi, GTİP [18 09], fatura no [N380], fatura tutarı, brüt [18 04], net [18 01]
  function ihracatAlanlari(t, sec) {
    var M = U(t), r = kalemAlanlari(M, sec.refSasi), a = r.a, k = r.k;
    var m = mrnNoBul(M, sec.dosya && sec.dosya.ad); if (m) a.mrnNo = m;
    var s = sasiAlani(t, sec.refSasi); if (s) a.sasi = s;
    var kap = kapEtiket(t, /PACKST(?:[UÜ]CKE)?\.?\s*INSG(?:ESAMT|ES)?\.?|TOTAL NUMBER OF PACKAGES|TOTAL PACKAGES/);
    if (kap) { a.kap = kap; if (kap.deger > 1) a.aracSayisi = alan(kap.deger, kap.ham, kap.guven); }
    if (!a.brut) { var b = brutBul(t, /GESAMTROHMA\w*|ROHMA\w*|TOTAL GROSS MASS|GROSS MASS/); if (b) a.brut = b; }
    if (!a.net) { var n = brutBul(t, /EIGENMA\w*|NET MASS/); if (n) a.net = n; }
    // Bulgar formunda N380 satırı bölünerek okunuyor: tahmin edilmez, elle girilir
    var kiril = /ИЗНОС|СТОКИ/.test(M), P = k ? k.tanim + ' ' + k.kalem : M;
    if (!kiril) {
      var f1 = n380Bul(k ? k.kalem : M) || (!k || k.tekArac ? n380Bul(M) : null), f2 = faturaNoEtiket(P);
      if (f1 || f2) a.faturaNo = alan((f1 || f2).v, (f1 || f2).ham, f1 && f2 && f1.v === f2.v ? 'yuksek' : 'orta');
      if (f1 && f2 && f1.v !== f2.v) a.faturaNoTanim = alan(f2.v, f2.ham, 'orta');
    }
    var et = etiketliTutar(P, 'RECHNUNGS(?:SUMME|PREIS|BETRAG|WERT)|WARENWERT|KAUFPREIS|INVOICE (?:TOTAL|AMOUNT|VALUE)') || eurTutar(P);
    if (!et && (!k || k.tekArac)) et = etiketliTutar(M, 'INVOICE TOTAL(?: \\[[\\d\\/]+\\])*|\\[?14 ?06\\]?') || eurTutar(M);
    if (et) a.faturaTutar = alan(et.v, et.ham, 'yuksek');
    return a;
  }
  function ordinoAlanlari(t) {
    var a = {}, e = etiketDegerEsle(t);
    Object.keys(e).forEach(function (k) {
      if (/KAP ADED|KAP SAYISI/.test(k)) { var n = ordinoKap(e[k]); if (n !== null) a.kap = alan(n, k + ': ' + e[k], 'orta'); }
      if (/E[SŞ]YANIN K[I]LOSU|BR[UÜ]T (?:K[UÜ]TLE|A[GĞ]IRLIK)/.test(k)) {
        // Bozuk el yazısı okuması ("2.4.2.5...KG") ağırlık sayılmaz
        var kg = /\d[.,]\d{1,2}[.,]\d/.test(e[k]) ? null : DM.kgAyristir(e[k]);
        if (kg !== null && kg >= 300) a.brut = alan(kg, k + ': ' + e[k], 'orta');
      }
    });
    // Sütun karışan ordinoda etiket→sayı tahmini YAPILMAZ ("261€ 7458…" kap sanılmasın); yalnız satır içi brüt
    if (!a.brut) { var b = brutBul(t, /BR[UÜ]T K[UÜ]TLE|BR[UÜ]T A[GĞ]IRLIK/); if (b) a.brut = b; }
    // Çok araçlı ordino: "KAP ADEDİ: 2-ADET", "ŞASİ NO: R239138 /R239142"
    if (a.kap && a.kap.deger >= 1) a.aracSayisi = alan(a.kap.deger, a.kap.ham, a.kap.guven);
    return a;
  }
  function cocAlanlari(t, sec) {
    var a = {};
    var duz = t.replace(/\r/g, '');
    var m = duz.match(/0\.10\.?\s*(?:Ara[cç] kimlik numaras[ıi]|Fahrzeug-?Identifizierungsnummer|Vehicle identification number)[^:\n]{0,20}[:.]?\s*([A-Z0-9 ]{17,21})/i);
    if (m) { var v = U(m[1]).replace(/\s/g, '').slice(0, 17); if (v.length === 17) a.sasi = alan(v, m[0], 'yuksek'); }
    if (!a.sasi) { var s = sasiAlani(duz, sec.refSasi); if (s) a.sasi = s; }
    var tip = (duz.match(/0\.2\.?\s*(?:T[İIi]p|Typ|Type)\s*[:.]?\s*([^\n]+?)(?=\s*(?:Varyant|Variante|Variant|Versiyon|Version|\n|$))/i) || [])[1];
    var vary = (duz.match(/(?:Varyant|Variante|Variant)(?:\s*\([^)]*\))?\s*[:.]?\s*([A-Za-z0-9][A-Za-z0-9 \-]{0,30}?)(?=\s*(?:Versiyon|Version|\n|$))/i) || [])[1];
    var vers = (duz.match(/(?:Versiyon|Version)(?:\s*\([^)]*\))?\s*[:.]?\s*([A-Za-z0-9][A-Za-z0-9\-]{0,60})/i) || [])[1];
    var parcalar = [tip, vary, vers].map(function (x) { return x ? x.trim() : ''; });
    if (parcalar.some(Boolean)) a.tvv = alan(parcalar.join('/'), 'Tip: ' + parcalar[0] + ' Varyant: ' + parcalar[1] + ' Versiyon: ' + parcalar[2], parcalar.every(Boolean) ? 'yuksek' : 'orta');
    m = duz.match(/(?:^|\s)13\.?\s+(?:[ÇC]al[ıi][şs][ıi]r durumdaki k[üu]tle|Kullan[ıi]ma haz[ıi]r[^\d\n]*k[üu]tle|Masse des Fahrzeugs in fahrbereitem Zustand|Mass (?:of the vehicle )?in running order)[^\d\n]{0,60}?(\d[\d.,]*)/i);
    if (m) { var k13 = DM.kgAyristir(m[1]); if (k13 !== null && k13 >= 300) a.kutle13 = alan(k13, m[0], 'yuksek'); }
    m = duz.match(/13\.2\.?\s*(?:Arac[ıi]n ger[çc]ek k[üu]tlesi|Ger[çc]ek k[üu]tle|Tats[äa]chliche Masse|Actual mass)[^\d\n]{0,60}?(\d[\d.,]*)/i);
    if (m) { var k132 = DM.kgAyristir(m[1]); if (k132 !== null && k132 >= 300) a.kutle132 = alan(k132, m[0], 'yuksek'); }
    m = duz.match(/(?:^|\s)21\.?\s+(?:Motorda yaz[ıi]l[ıi] kod|Motor kodu|Herstellercode des Motors|Engine code|Manufacturer.s engine code)[^:\n]{0,40}[:.]?\s*([A-Za-z0-9][A-Za-z0-9 \-]{0,14}?)(?=\s*(?:\n|$|2[2-9]\.|Kraftstoff|Yak[ıi]t))/i);
    if (m) a.motorKodu = alan(m[1].trim(), m[0], 'yuksek');
    m = duz.match(/0\.8\.?\s*(?:Montaj|Fertigungsst|Name\(n\) und Anschrift\(en\) der Fertigung|Address(?:es)? of (?:the )?assembly|Assembly plant|[İI]malat yer)[^\n:]{0,60}[:.]?\s*([\s\S]{0,220}?)(?=\s0\.9\.?|\s0\.10\.?|$)/i);
    if (m) {
      var adres = m[1].replace(/\s+/g, ' ').trim();
      var ulke = DM.ulkeAdresten(adres);
      if (adres) a.montajAdresi = alan(adres, m[0], 'orta');
      if (ulke) a.montajUlkesi = alan(ulke, adres, 'orta');
    }
    return a;
  }
  function ulmAlanlari(t, sec) {
    var a = {};
    var s = sasiAlani(t, sec.refSasi); if (s) a.sasi = s;
    var duz = t.replace(/\r/g, '');
    var tip = (duz.match(/\bT[İIi]p\s*[:.]\s*([^\n]+?)(?=\s*(?:Varyant|\n|$))/i) || [])[1];
    var vary = (duz.match(/Varyant\s*[:.]\s*([A-Za-z0-9][A-Za-z0-9 \-]{0,30}?)(?=\s*(?:Versiyon|\n|$))/i) || [])[1];
    var vers = (duz.match(/Versiyon\s*[:.]\s*([A-Za-z0-9][A-Za-z0-9\-]{0,60})/i) || [])[1];
    var p = [tip, vary, vers].map(function (x) { return x ? x.trim() : ''; });
    if (p.some(Boolean)) a.tvv = alan(p.join('/'), 'Tip: ' + p[0] + ' Varyant: ' + p[1] + ' Versiyon: ' + p[2], p.every(Boolean) ? 'yuksek' : 'orta');
    var m = duz.match(/Motor\s*(?:Seri\s*)?No\.?\s*[:.]\s*([A-Za-z0-9][A-Za-z0-9\-]{4,20})/i); if (m) a.motorNo = alan(m[1], m[0], 'orta');
    m = duz.match(/Motor\s*(?:Tip\s*)?Kodu\s*[:.]\s*([A-Za-z0-9][A-Za-z0-9 \-]{0,14})/i); if (m) a.motorKodu = alan(m[1].trim(), m[0], 'orta');
    return a;
  }
  function faturaAlanlari(t, sec) {
    var a = {};
    var s = sasiAlani(t, sec.refSasi); if (s) a.sasi = s;
    var m = U(t).match(/(?:MOTORNUMMER|MOTOR-?NR\.?|ENGINE (?:NO|NUMBER)|MOTOR NO)\s*[:.]?\s*([A-Z0-9][A-Z0-9\-]{4,20})/);
    if (m) a.motorNo = alan(m[1], m[0], 'orta');
    // Fatura no / tutar yalnız ARAÇ faturasından: şasi okunmuş olmalı, navlun faturası olmamalı
    var M = U(t);
    if (!s || sec.ipucu === 'navlun' || /NAVLUN|NAKL[I]YE BEDEL|S[I]GORTA BEDEL|FREIGHT CHARGE|FRACHTKOSTEN/.test(M)) return a;
    var fn = faturaNoEtiket(M); if (fn) a.faturaNo = alan(fn.v, fn.ham, 'orta');
    var tu = etiketliTutar(M, 'ZUM PREIS VON(?: NETTO)?|RECHNUNGS(?:BETRAG|SUMME|PREIS|ENDBETRAG)|GESAMT(?:BETRAG|SUMME|PREIS)|ENDBETRAG|KAUFPREIS|INVOICE (?:TOTAL|AMOUNT)|TOTAL AMOUNT|GRAND TOTAL') || eurTutar(M);
    if (tu) a.tutar = alan(tu.v, tu.ham, 'orta');
    return a;
  }
  var CIKARICI = { atr: atrAlanlari, cmr: cmrAlanlari, mrn: mrnAlanlari, ihracat: ihracatAlanlari, ordino: ordinoAlanlari, ozet: ordinoAlanlari,
    coc: cocAlanlari, ulm: ulmAlanlari, fatura: faturaAlanlari };

  function cikar(metin, secenek) {
    secenek = secenek || {};
    var dosya = secenek.dosya ? { dosyaId: String(secenek.dosya.dosyaId || ''), ad: String(secenek.dosya.ad || '') } : { dosyaId: '', ad: '' };
    var sonuc = [];
    belgeleriBol(metin, secenek.ipucu, dosya.ad).forEach(function (b) {
      var f = CIKARICI[b.tur];
      if (!f) return;
      var alanlar = {};
      try { alanlar = f(b.metin, secenek) || {}; } catch (e) { alanlar = {}; }
      Object.keys(alanlar).forEach(function (k) { if (alanlar[k]) alanlar[k].kaynak = dosya; else delete alanlar[k]; });
      if (Object.keys(alanlar).length) sonuc.push({ tur: b.tur, alanlar: alanlar });
    });
    return sonuc;
  }

  // Aynı tür + alan için: daha güvenilir okuma kazanır; eşitse yeni okuma (aynı dosyanın yeniden okunması) kazanır.
  // Elle girilen / kabul edilen değerler (guven 'elle') hiçbir yeniden taramada ezilmez.
  // secenek.sifirla: "Tümünü Yeniden Oku" → elle olmayan eski okumalar atılır.
  // secenek.uyarilar (dizi) verilirse yazılmayan kilolar oraya eklenir
  var KILO_ALANLARI = { brut: 1, net: 1, aracBrut: 1, kutle13: 1, kutle132: 1 };
  function birlestir(mevcut, sonuclar, zaman, secenek) {
    var sifirla = !!(secenek && secenek.sifirla);
    var ea = {};
    Object.keys(mevcut || {}).forEach(function (t) {
      if (t.charAt(0) === '_' || !mevcut[t] || typeof mevcut[t] !== 'object') return;
      ea[t] = {};
      Object.keys(mevcut[t]).forEach(function (k) {
        var v = mevcut[t][k];
        if (DM.tarihtenKap(k, v)) return; // eski sürümün tarihten türettiği kap / araç sayısı
        if (!sifirla || (v && v.guven === 'elle')) ea[t][k] = v;
      });
      if (!Object.keys(ea[t]).length) delete ea[t];
    });
    (sonuclar || []).forEach(function (liste) {
      (liste || []).forEach(function (b) {
        ea[b.tur] = ea[b.tur] || {};
        Object.keys(b.alanlar).forEach(function (k) {
          var yeni = b.alanlar[k], eski = ea[b.tur][k];
          if (KILO_ALANLARI[k] && !DM.kiloGecerli(yeni.deger)) {
            if (secenek && secenek.uyarilar) secenek.uyarilar.push('Kilo yazılmadı: "' + yeni.deger + '" ' + (k === 'net' ? 'net' : 'brüt') + ' ağırlık olamaz (en çok 50.000 kg, 6 hane)' + (yeni.kaynak && yeni.kaynak.ad ? ' (' + yeni.kaynak.ad + ')' : '') + '.');
            return;
          }
          if (eski && eski.guven === 'elle') return;
          if (!eski || (GUVEN_PUAN[yeni.guven] || 0) >= (GUVEN_PUAN[eski.guven] || 0)) ea[b.tur][k] = yeni;
        });
      });
    });
    ea._surum = SURUM;
    if (zaman) ea._zaman = zaman;
    return JSON.parse(JSON.stringify(ea));
  }

  // Satır içi elle giriş. deger null/'' → o alanın elle değeri silinir (alan boşalır, sonraki taramada OCR doldurabilir).
  // not: 'ocr' → tek tık OCR önerisi kabulü; ham değer korunur.
  function elleYaz(mevcut, belge, alanAdi, deger, secenek) {
    secenek = secenek || {};
    if (!/^[a-z][A-Za-z0-9]{0,30}$/.test(String(belge)) || !/^[a-z][A-Za-z0-9]{0,30}$/.test(String(alanAdi))) throw new Error('Geçersiz alan');
    var ea = JSON.parse(JSON.stringify(mevcut || {}));
    ea[belge] = ea[belge] || {};
    var eski = ea[belge][alanAdi];
    if (deger === null || deger === undefined || String(deger).trim() === '') {
      // OCR kabulü geri alınırsa belgedeki ham okuma geri gelir
      if (eski && eski.not === 'ocr' && eski.ham) { ea[belge][alanAdi] = { deger: eski.ham, ham: eski.ham, guven: 'dusuk', kaynak: { dosyaId: (eski.kaynak && eski.kaynak.dosyaId) || '', ad: 'OCR (geri alındı)' } }; return ea; }
      delete ea[belge][alanAdi];
      if (!Object.keys(ea[belge]).length) delete ea[belge];
      return ea;
    }
    var o = { deger: deger, guven: 'elle', ham: String(secenek.ham != null ? secenek.ham : (eski && eski.deger != null ? eski.deger : '')).slice(0, 120),
      kaynak: { dosyaId: (eski && eski.kaynak && eski.kaynak.dosyaId) || '', ad: secenek.not === 'ocr' ? 'OCR önerisi kabul' : 'Elle giriş' } };
    if (secenek.not) o.not = String(secenek.not);
    if (secenek.kim) o.kim = String(secenek.kim).slice(0, 60);
    if (secenek.zaman) o.zaman = String(secenek.zaman);
    ea[belge][alanAdi] = o;
    return ea;
  }

  return { girisGumrugu: girisGumrugu,  SURUM: SURUM, cikar: cikar, birlestir: birlestir, elleYaz: elleYaz, belgeleriBol: belgeleriBol, sasiBul: sasiBul,
    brutBul: brutBul, etiketDegerEsle: etiketDegerEsle, mrnGecerli: mrnGecerli };
});
