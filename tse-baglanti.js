// ==================== TSE BAĞLANTI JS (v2.0 — 3'lü Paket Destekli) ====================
// MEVCUT SİSTEMİ BOZMAMA KURALI: Tüm orijinal fonksiyonlar (api_url, firmaIdBul, butonOlustur, baslat)
// %100 aynen korunmuştur. Sadece yeni 3'lü evrak paketi modülü eklenmiştir.

window.TSE = {
    // Siyah ekranda yazan adresin birebir aynısı (Orijinal)
    api_url: 'https://aloof-overlabor-jailer.ngrok-free.dev',

    firmaIdBul: function(firmaAdi) {
        if (!firmaAdi) return "1";
        const f = firmaAdi.toUpperCase();
        if (f.includes("ŞAMNU")) return "1";
        if (f.includes("FF OTOMOTİV")) return "2";
        if (f.includes("SANDIKÇI")) return "3";
        if (f.includes("MASKAR")) return "4";
        return "1";
    },

    // Orijinal TSE Butonu (Aynen korundu)
    butonOlustur: function(params) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'icon-btn';
        btn.style.cssText = 'background:#10b981; color:white; border:none; padding:4px 8px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer;';
        btn.innerHTML = '🚗 TSE';
        
        btn.onclick = function(e) {
            e.stopImmediatePropagation();
            window.TSE.baslat(
                params.sasi_no,
                params.firma_id || window.TSE.firmaIdBul(params.firma || ''),
                params.gelis_tarihi || '',
                params.ozet_beyan || '',
                params.atr || 'YOK'
            );
        };
        return btn;
    },

    // Orijinal TSE Başlatma Fonksiyonu (Aynen korundu)
    baslat: async function(sasi, firmaId, gelisTarihi, ozetBeyan, atr = 'YOK') {
        if (!sasi) {
            alert("Şasi numarası bulunamadı!");
            return;
        }

        const onay = confirm(`TSE Başvurusu (Merkez PC) başlatılsın mı?\n\nŞasi: ${sasi}\nFirma ID: ${firmaId}`);
        if (!onay) return;

        try {
            const response = await fetch(`${this.api_url}/basvuru`, {
                method: 'POST',
                headers: { 
                    'Content-Type': 'application/json',
                    'ngrok-skip-browser-warning': 'true'
                },
                body: JSON.stringify({
                    firma_id: firmaId,
                    sasi_no: sasi,
                    gelis_tarihi: gelisTarihi,
                    ozet_beyan: ozetBeyan,
                    atr: atr
                })
            });

            const result = await response.json();

            if (result.success) {
                alert("✅ TSE başvurusu merkez bilgisayarda başlatıldı!\n\nLütfen laptop ekranını kontrol edin.");
            } else {
                alert("❌ Hata: " + (result.error || "Bilinmeyen hata"));
            }
        } catch (err) {
            alert("❌ Merkez bilgisayara bağlanılamadı!\n\nLaptopta hem API_BASLAT hem de TUNEL_BASLAT dosyalarının açık olduğundan emin olun.");
            console.error(err);
        }
    },

    // =========================================================================
    // YENİ EKLENEN MODÜL: TEK TIKLA 3'LÜ TSE EVRAK PAKETİ
    // (APM Excel + TSE Tutanağı + ULM Raporu)
    // =========================================================================
    tse3LuPaketButonOlustur: function(arac) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'icon-btn tse-paket-btn';
        btn.style.cssText = 'background:#2563eb; color:white; border:none; padding:4px 8px; border-radius:6px; font-size:11px; font-weight:700; cursor:pointer; margin-left:4px;';
        btn.innerHTML = '📄 4\'lü Paket';
        btn.title = 'APM Excel + TSE Tutanağı + ULM Raporu + Egzoz PDF Üret';

        btn.onclick = function(e) {
            e.stopImmediatePropagation();
            window.TSE.tse3LuPaketUret(arac);
        };
        return btn;
    },

    tse3LuPaketUret: async function(arac) {
        if (!arac || !/^[A-HJ-NPR-Z0-9]{17}$/.test(String(arac.sasi || '').trim().toUpperCase())) {
            alert('Geçerli 17 haneli şasi gerekli.'); return;
        }
        if (!arac.evrakLink) { alert('Aracın Drive evrak klasörü kayıtlı değil.'); return; }
        if (!arac.firma) { alert('İthalatçı firma boş.'); return; }
        const key = String(arac.sasi).trim().toUpperCase();
        this._paketBekleyen = this._paketBekleyen || new Map();
        if (this._paketBekleyen.has(key)) return this._paketBekleyen.get(key);
        const task = (async () => {
            tsePaketSonucGoster({message:'CoC bulutta okunuyor; 4 evrak hazırlanıyor…'});
            try {
                const result = await tsePaketJsonp(arac);
                if (!result || !result.success) throw new Error(result && result.error || 'Bulut işlemi tamamlanamadı.');
                if (!Array.isArray(result.files) || !['apm','tse','ulm','egzoz'].every(type=>result.files.some(file=>file.type===type&&file.url))) throw new Error('Bulut yanıtında zorunlu APM, TSE Tutanağı, ULM ve Egzoz PDF belgelerinden biri eksik.');
                if (result.imalTarihi) tseImalTarihiPortalYaz_(key, result.imalTarihi);
                tsePaketSonucGoster(result);
                return result;
            } catch (err) {
                tsePaketSonucGoster({error:err.message});
                console.error('TSE bulut paket hatası:', err);
            } finally { this._paketBekleyen.delete(key); }
        })();
        this._paketBekleyen.set(key,task);
        return task;
    }
};

console.log("✓ TSE Bot ve 3'lü Evrak Paketi Modülü BAĞLI");


// Google Apps Script JSONP: CORS kaynaklı POST sorunlarından bağımsız.
window.TSE_GAS_URL = window.TSE_GAS_URL || 'https://script.google.com/macros/s/AKfycbw9UtTf7JryxFczgvyoW9zIXHk0GAO2SdSQ8tJ72zFaCcjuR5_jioocYvVBYZR3P5Fzlw/exec';
function tsePaketJsonp(arac) {
    return new Promise(function(resolve,reject) {
        const cb = '__tse3_' + Date.now() + '_' + Math.random().toString(36).slice(2);
        const script = document.createElement('script');
        const params = new URLSearchParams({action:'createTse3LuPaket',callback:cb,
            sasi:String(arac.sasi).trim().toUpperCase(),evrakLink:arac.evrakLink,
            firma:arac.firma,marka:arac.marka||'',model:arac.model||'',renk:arac.renk||'',
            antrepoAdi:'Y.O.İ.G.M',uretildigiUlke:arac.uretildigiUlke||arac.menseUlke||'',
            ithalatinYapildigiUlke:arac.cikisUlke||arac.ithalatUlkesi||arac.ithalatinYapildigiUlke||'',
            gonderici:arac.gonderici||arac.ihracatci||'',
            basvuruNo:arac.basvuruNo||arac.tseBasvuruNo||'',basvuruTarihi:arac.basvuruTarihi||arac.tseBasvuruTarihi||'',
            raporNo:arac.raporNo||arac.tseRaporNo||'',raporTarihi:arac.raporTarihi||'',
            motorNo:arac.motorNo||arac.motorNumarasi||'',yetkili:arac.yetkili||arac.imzaYetkilisi||'',unvan:arac.unvan||'',
            art44:(arac.art44===true||(arac.evrakler&&arac.evrakler.ART44===true))?'1':'',
            art45:(arac.art45===true||(arac.evrakler&&arac.evrakler.ART45===true))?'1':'',basvuruTuru:arac.basvuruTuru||''});
        let settled=false;
        function finish(error,result) {
            if(settled)return;settled=true;clearTimeout(timer);script.remove();
            window[cb]=function(){};
            setTimeout(function(){delete window[cb];},60000);
            if(error)reject(error);else resolve(result);
        }
        const timer=setTimeout(function(){finish(new Error('Bulut işlemi zaman aşımına uğradı. Yeniden tıklamadan önce Drive klasörünü kontrol edin.'));},300000);
        window[cb]=function(result){finish(null,result);};
        script.onerror=function(){finish(new Error('Apps Script bağlantısı kurulamadı.'));};
        script.src=window.TSE_GAS_URL+'?'+params.toString();
        document.head.appendChild(script);
    });
}
function tseImalTarihiIso_(val) {
    const s = String(val || '').trim();
    if (!s) return '';
    const iso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (iso) return s;
    const tr = s.match(/^(\d{2})\.(\d{2})\.(\d{4})$/);
    if (tr) return tr[3] + '-' + tr[2] + '-' + tr[1];
    const mmyy = s.match(/^(0?[1-9]|1[0-2])\s*[\/-]\s*(2\d|3[0-5])$/);
    if (mmyy) return '20' + mmyy[2] + '-' + ('0' + Number(mmyy[1])).slice(-2) + '-01';
    return '';
}
function tseImalTarihiPortalYaz_(sasi, trTarih) {
    const iso = tseImalTarihiIso_(trTarih);
    const tr = iso ? (iso.slice(8, 10) + '.' + iso.slice(5, 7) + '.' + iso.slice(0, 4)) : '';
    const vin = String(sasi || '').trim().toUpperCase();
    if (!iso || !vin) return false;
    let degisti = false;
    const inp = typeof document !== 'undefined' && document.getElementById ? document.getElementById('tse-imalTarihi') : null;
    if (inp && !String(inp.value || '').trim()) { inp.value = iso; degisti = true; }
    const guncelle = function(arr) {
        if (!Array.isArray(arr)) return;
        arr.forEach(function(r) {
            if (!r || String(r.sasi || '').trim().toUpperCase() !== vin) return;
            r.tseSablon = r.tseSablon || {};
            if (!String(r.tseSablon['tse-imalTarihi'] || '').trim()) { r.tseSablon['tse-imalTarihi'] = iso; degisti = true; }
            if (!String(r.imalTarihi || '').trim()) { r.imalTarihi = tr; degisti = true; }
        });
    };
    guncelle(window.declarationsData);
    if (window.firmData && typeof window.firmData === 'object') {
        Object.keys(window.firmData).forEach(function(k) { guncelle(window.firmData[k]); });
    }
    if (degisti) {
        try { if (typeof window.saveData === 'function') window.saveData(); } catch (_) {}
    }
    return degisti;
}
window.tseImalTarihiPortalYaz_ = tseImalTarihiPortalYaz_;

function tsePaketSonucGoster(result) {
    let box=document.getElementById('tse-3lu-paket-sonuc');
    if(!box) {
        box=document.createElement('div');box.id='tse-3lu-paket-sonuc';
        box.style.cssText='margin-top:12px;padding:12px;border-radius:10px;background:#eff6ff;color:#0f172a;font-size:13px;line-height:1.5;overflow-wrap:anywhere;';
        const anchor=document.getElementById('tse-3lu-paket-box');
        if(anchor)anchor.appendChild(box);
        else {
            const overlay=document.createElement('div');
            overlay.style.cssText='position:fixed;inset:0;z-index:1000000;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.65);padding:20px;';
            const panel=document.createElement('div');panel.style.cssText='background:white;padding:20px;border-radius:16px;width:100%;max-width:520px;max-height:85vh;overflow:auto;';
            const close=document.createElement('button');close.type='button';close.textContent='Kapat';close.onclick=function(){overlay.remove();};
            panel.appendChild(close);panel.appendChild(box);overlay.appendChild(panel);document.body.appendChild(overlay);
        }
    }
    box.replaceChildren();
    const title=document.createElement('strong');title.textContent=result.error?'Paket oluşturulamadı: '+result.error:result.message||`${(result.files||[]).length} evrak Drive klasörüne kaydedildi.`;box.appendChild(title);
    (result.files||[]).forEach(function(file){
        const url=new URL(file.url);if(url.protocol!=='https:'||!['drive.google.com','docs.google.com'].includes(url.hostname))throw new Error('Geçersiz belge bağlantısı.');
        const a=document.createElement('a');a.href=url.href;a.target='_blank';a.rel='noopener noreferrer';a.textContent=file.name;a.style.cssText='display:block;margin-top:8px;color:#1d4ed8;font-weight:700;';box.appendChild(a);
    });
    if(result.cocTr&&result.cocTr.url&&result.cocTr.name){
        try{
            const u=new URL(result.cocTr.url);
            if(u.protocol==='https:'&&['drive.google.com','docs.google.com'].includes(u.hostname)){
                const a=document.createElement('a');a.href=u.href;a.target='_blank';a.rel='noopener noreferrer';
                a.textContent=(result.cocTr.yenidenUretildi?'🇹🇷 Üretilen Türkçe CoC: ':'🇹🇷 Hazır Türkçe CoC: ')+result.cocTr.name;
                a.style.cssText='display:block;margin-top:8px;color:#0f766e;font-weight:700;';box.appendChild(a);
            }
        }catch(_){}
    }
    if(result.fuel){const p=document.createElement('div');p.textContent='Yakıt: '+result.fuel+(result.yakitTahrik?' ('+result.yakitTahrik+')':'')+' · GTİP: '+result.gtip+(result.imalTarihi?' · İmal Tarihi: '+result.imalTarihi:'');box.appendChild(p);}
    // Orijinal CoC ↔ CoC_TR çapraz kontrolü: uyumsuzluk kırmızı kutuda, kontrol yapılamadıysa gri bilgi satırı.
    (result.caprazUyarilar||[]).forEach(function(u){
        const uyumsuz=result.caprazKontrol&&result.caprazKontrol.durum==='uyumsuz'&&/^⚠️/.test(u);
        const p=document.createElement('div');p.textContent=u;
        p.style.cssText=uyumsuz?'margin-top:10px;padding:10px;border:2px solid #dc2626;border-radius:8px;background:#fef2f2;color:#991b1b;font-weight:700;':'margin-top:8px;color:#64748b;';
        box.appendChild(p);
    });
    if(result.caprazKontrol&&result.caprazKontrol.durum==='dogrulandi'){const p=document.createElement('div');p.textContent='✅ Orijinal CoC ile CoC_TR çapraz doğrulandı ('+(result.caprazKontrol.dogrulanan||[]).length+' alan).';p.style.cssText='margin-top:8px;color:#15803d;font-weight:600;';box.appendChild(p);}
    if(result.warnings&&result.warnings.length){const p=document.createElement('div');p.textContent=result.warnings.join(' · ');box.appendChild(p);}
}

// ==================== TSE AKILLI MENÜ BUTON ENTEGRASYONU ====================
(function () {
  "use strict";
  function butonuEkle(arac) {
    const modal = document.getElementById("tse-akilli-modal");
    if (!modal || !arac || modal.querySelector("#tse-3lu-paket-box")) return;
    const panel = modal.firstElementChild;
    const body = panel && panel.children[1];
    if (!body) return;
    // Sonuç bağlantıları küçük ekranlarda da kaydırılarak erişilebilir kalsın.
    panel.style.maxHeight = "calc(100vh - 32px)";
    if (CSS.supports("height", "100dvh")) panel.style.maxHeight = "calc(100dvh - 32px)";
    panel.style.overflowY = "auto";
    const box = document.createElement("div");
    box.id = "tse-3lu-paket-box";
    box.style.cssText = "margin-bottom:18px;padding:14px;background:#eff6ff;border:2px solid #2563eb;border-radius:14px;";
    const btn = document.createElement("button");
    btn.id = "btn-tse-3lu-action";
    btn.type = "button";
    btn.textContent = "📄 TEK TIKLA 4'LÜ PAKET ÜRET (APM + TSE Tutanağı + ULM + Egzoz)";
    btn.style.cssText = "width:100%;padding:14px;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;border:0;border-radius:10px;font-size:14px;font-weight:800;cursor:pointer;";
    btn.addEventListener("click", async function (event) {
      event.stopPropagation();
      if (btn.disabled) return;
      btn.disabled = true;
      try {
        await window.TSE.tse3LuPaketUret(arac);
      } catch (err) {
        console.error("TSE paket işlemi başarısız:", err);
        alert("TSE paketi oluşturulamadı: " + err.message);
      } finally {
        btn.disabled = false;
      }
    });
    box.appendChild(btn);
    body.insertBefore(box, body.firstChild);
  }
  function entegreEt() {
    const original = window.openTseAkilliMenu;
    if (typeof original !== "function" || original._has3LuHook) return;
    function wrapped(idx, ctx) {
      const selected = ctx === "firm"
        ? ((window.firmData || {})[window.currentFirm] || [])[idx]
        : (window.declarationsData || [])[idx];
      const arac = selected && Object.assign({}, selected, {
        firma: selected.firma || (ctx === "firm" ? window.currentFirm : "")
      });
      const result = original.apply(this, arguments);
      if (arac) {
        butonuEkle(arac);
        requestAnimationFrame(function () { butonuEkle(arac); });
      }
      return result;
    }
    wrapped._has3LuHook = true;
    window.openTseAkilliMenu = wrapped;
  }
  entegreEt();
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", entegreEt, { once: true });
  }
  setInterval(entegreEt, 800);
})();

// ==================== ⚡ HIZLI 4'LÜ PAKET (DRIVE'DAN — PORTALA KAYIT YOK) ====================
// Portala araç eklemeden seçilen Drive klasöründeki CoC ile mevcut 4'lü paket motorunu
// (createTse3LuPaket, tsePaketJsonp) çalıştırır; 4 belge o klasöre kaydedilir.
// Birincil yol: firma seç → firmanın GÜMRÜK ARŞİVİ'ndeki araç klasörlerinden tıklayarak seç.
// Link/ID yapıştırma ve tüm Drive'da arama da desteklenir.
// SIFIR VERİTABANI: bu modül Firebase'e, Gelen/Gelecek Araçlar listelerine, gümrük ambarı
// 20 gün sayacına veya alarmlara HİÇBİR şey yazmaz; yalnız Apps Script'i JSONP ile çağırır.
(function () {
  "use strict";
  const VIN_RE = /^[A-HJ-NPR-Z0-9]{17}$/;
  const TURLER = [["apm", "APM Şablonu"], ["tse", "TSE Tutanağı"], ["ulm", "ULM Raporu"], ["egzoz", "Egzoz Raporu"]];
  const VARSAYILAN_FIRMA = "MASKAR";
  // GÜMRÜK ARŞİVİ kökündeki firma olmayan klasörler; firma listesinde gösterilmez (norm anahtarıyla).
  const FIRMA_DISI_KLASORLER = ["GENEL", "GUMRUKYEDEK", "TSEEVRAKLARI", "BAZILIKACAFE"];
  // Firma klasörü kısa adı (norm anahtarı) → TSE belgelerindeki tam resmi ticaret unvanı (onaylı ULM raporundaki yazım).
  const RESMI_UNVANLAR = { MASKAR: "MASKAR INSAAT OTOMOTIV TEKSTIL MAKINA SANAYI TIC.LTD.ŞTİ" };
  // İthalat / menşe ülkesi seçim listesi (APM'nin kabul ettiği TSE yazımı).
  const ULKELER = ["ALMANYA", "AVUSTURYA", "BELÇİKA", "BİRLEŞİK ARAP EMİRLİKLERİ", "ÇEK CUMHURİYETİ", "DANİMARKA", "FRANSA", "HOLLANDA",
    "İNGİLTERE", "İSPANYA", "İSVEÇ", "İSVİÇRE", "İTALYA", "LÜKSEMBURG", "MACARİSTAN", "POLONYA", "PORTEKİZ", "SLOVAKYA", "SLOVENYA",
    "AMERİKA", "KANADA", "JAPONYA", "G.KORE", "ÇİN", "GÜRCİSTAN", "BULGARİSTAN", "ROMANYA", "YUNANİSTAN"];
  // Karşılaştırma anahtarı: büyük harf, Türkçe harfler sadeleşir (audi = AUDİ = AUDI), yalnız harf/rakam.
  // VPS TSE botu (7/24): portal → n8n webhook → Drive evrakları + Gemini Türkçe CoC + TSE taslak başvurusu.
  // Başvuru ASLA e-imzalanmaz; normalde "Kaydet ve Anasayfaya Dön" ile taslak kalır, test modunda iptal edilir.
  const VPS_TSE_WEBHOOK = "https://195-35-0-89.sslip.io/webhook/tse-basvuru";
  // Örnek TEST aracı (yalnız bu modülde; Firebase'e/listelere yazılmaz). Drive: ŞAMNU GT / LAND ROVER / TESTLRV0000000001.
  // Eksik APM/Egzoz VPS'te kaynak araçtan kopyalanır; TEST şasilerinde bot her zaman test modunda çalışır (sonunda İPTAL).
  const TEST_ARACI = window.TSE_TEST_ARACI = {
    sasi: "TESTLRV0000000001", kaynakSasi: "SALKABB9XTA373311", firma: "ŞAMNU GT", marka: "LAND ROVER",
    gelis: "2026-11-18", ozetBeyan: "26GB000060QQA9SLK4",
    aciklama: "Land Rover Range Rover SALKABB9XTA373311 evraklarından hazırlanmış test aracı"
  };
  const norm = function (s) {
    const tr = { "Ç": "C", "Ğ": "G", "İ": "I", "Ö": "O", "Ş": "S", "Ü": "U" };
    return String(s || "").toLocaleUpperCase("tr").replace(/[ÇĞİÖŞÜ]/g, function (c) { return tr[c]; }).replace(/[^A-Z0-9]/g, "");
  };
  const H = window.HIZLI_PAKET = {
    // Girdi türü: klasör linki/ID'si, 17 haneli şasi ya da klasör adı parçası.
    girdiCozumle: function (girdi) {
      const q = String(girdi || "").trim();
      const m = q.match(/folders\/([A-Za-z0-9_-]{10,})/) || q.match(/[?&]id=([A-Za-z0-9_-]{10,})/);
      if (m) return { tur: "klasor", id: m[1], q: q };
      if (VIN_RE.test(q.toUpperCase())) return { tur: "sasi", sasi: q.toUpperCase(), q: q.toUpperCase() };
      if (/^[A-Za-z0-9_-]{25,}$/.test(q)) return { tur: "klasor", id: q, q: q };
      return { tur: "metin", q: q };
    },
    klasorLinki: function (id) { return "https://drive.google.com/drive/folders/" + encodeURIComponent(id); },
    // Kayıtlı firma adları ve kullanım sayıları yalnız bellekteki listelerden OKUNUR.
    firmaSayilari: function () {
      const say = new Map();
      const ekle = function (f, n) { f = String(f || "").trim(); if (!f || /\.\.\./.test(f)) return; f = f.toLocaleUpperCase("tr"); say.set(f, (say.get(f) || 0) + n); };
      const fy = window.FIRMA_YETKILI || {};
      Object.keys(fy).forEach(function (k) { if (k !== "_DEFAULT") ekle(fy[k] && fy[k].resmiUnvan, 0); });
      (window.declarationsData || []).forEach(function (d) { ekle(d && d.firma, 1); });
      (window.gelecekData || []).forEach(function (d) { ekle(d && d.firma, 1); });
      Object.keys(window.firmData || {}).forEach(function (f) { ekle(f, 0); });
      return say;
    },
    firmaListesi: function () {
      return Array.from(H.firmaSayilari().keys()).sort(function (a, b) { return a.localeCompare(b, "tr"); });
    },
    // Drive firma klasörü adı (örn. "MASKAR") → belgelerde yazacak tam firma adı.
    // Kayıtlı adlardan klasör adıyla başlayan en çok kullanılanı (eşitlikte en kısası); yoksa klasör adı.
    firmaEslestir: function (klasorAdi) {
      const n = norm(klasorAdi);
      if (!n) return "";
      const resmi = Object.keys(RESMI_UNVANLAR).filter(function (k) { return n.indexOf(k) === 0; })[0];
      if (resmi) return RESMI_UNVANLAR[resmi];
      const say = H.firmaSayilari();
      const aday = Array.from(say.keys()).filter(function (f) { return norm(f).indexOf(n) === 0; })
        .sort(function (a, b) { return say.get(b) - say.get(a) || a.length - b.length; });
      return aday[0] || String(klasorAdi).trim().toLocaleUpperCase("tr");
    },
    varsayilanFirmaIndeksi: function (firmalar) {
      const i = (firmalar || []).findIndex(function (f) { return norm(f.ad).indexOf(VARSAYILAN_FIRMA) >= 0; });
      return i >= 0 ? i : 0;
    },
    // Araç listesi süzgeci: klasör adı, marka veya şasi içinde geçen her kelime.
    aracFiltrele: function (araclar, q) {
      const kelimeler = String(q || "").trim().split(/\s+/).map(norm).filter(Boolean);
      if (!kelimeler.length) return (araclar || []).slice();
      return (araclar || []).filter(function (a) {
        const metin = norm(a.ad) + " " + norm(a.marka) + " " + (a.sasiler || []).map(norm).join(" ");
        return kelimeler.every(function (k) { return metin.indexOf(k) >= 0; });
      });
    },
    jsonp: function (params, sureMs) {
      return new Promise(function (resolve, reject) {
        const cb = "__hizliPaket_" + Date.now() + "_" + Math.random().toString(36).slice(2);
        const script = document.createElement("script");
        let bitti = false;
        function bitir(err, res) {
          if (bitti) return; bitti = true; clearTimeout(timer); script.remove();
          window[cb] = function () {}; setTimeout(function () { delete window[cb]; }, 60000);
          if (err) reject(err); else resolve(res);
        }
        const timer = setTimeout(function () { bitir(new Error("Apps Script yanıt vermedi (zaman aşımı).")); }, sureMs || 60000);
        window[cb] = function (res) { bitir(null, res); };
        script.onerror = function () { bitir(new Error("Apps Script bağlantısı kurulamadı.")); };
        script.src = window.TSE_GAS_URL + "?" + new URLSearchParams(Object.assign({ callback: cb }, params)).toString();
        document.head.appendChild(script);
      });
    },
    firmalariGetir: async function () {
      const res = await H.jsonp({ action: "hizliFirmalar" }, 60000);
      if (!res || !res.success) throw new Error((res && res.error) || "Firma klasörleri okunamadı.");
      return H.firmaKlasorleriSuz(res.firmalar);
    },
    firmaKlasorleriSuz: function (firmalar) {
      return (firmalar || []).filter(function (f) { return f && FIRMA_DISI_KLASORLER.indexOf(norm(f.ad)) < 0; });
    },
    araclariGetir: async function (firmaId) {
      const res = await H.jsonp({ action: "hizliAracKlasorleri", firmaId: firmaId }, 90000);
      if (!res || !res.success) throw new Error((res && res.error) || "Araç klasörleri okunamadı.");
      const araclar = res.araclar || [];
      if (res.sinirda) araclar.sinirda = true; // liste yarım: ekranda söylenir
      return araclar;
    },
    // Link/ID/şasi/ad ile tüm Drive'da arama. Şasi Drive adlarında yoksa portalın salt okunur
    // arşiv araması (köprü klasorAra) denenir; klasör OLUŞTURULMAZ.
    adaylariGetir: async function (girdi) {
      const g = H.girdiCozumle(girdi);
      if (g.q.length < 3) throw new Error("Klasör linki, ID, şasi veya klasör adı girin.");
      const res = await H.jsonp({ action: "hizliKlasorBul", q: g.tur === "klasor" ? g.id : g.q }, 60000);
      if (!res || !res.success) throw new Error((res && res.error) || "Drive klasörü aranamadı.");
      let adaylar = res.adaylar || [];
      if (!adaylar.length && g.tur === "sasi" && typeof window.gelecekKlasorAraSasi === "function") {
        const kopru = await window.gelecekKlasorAraSasi(g.sasi);
        adaylar = (kopru || []).filter(function (a) { return a && a.url; }).map(function (a) {
          const id = (String(a.url).match(/folders\/([A-Za-z0-9_-]+)/) || [])[1] || "";
          const ds = a.dosyalar || [];
          const yol = String(a.yol || "").split("/").map(function (s) { return s.trim(); }).filter(Boolean);
          return { id: id, ad: a.yol || a.ad || a.url, url: a.url, sasiler: [g.sasi], firma: yol.length > 1 ? yol[0] : "",
            pdfSayisi: ds.filter(function (n) { return /\.pdf$/i.test(n); }).length,
            cocSayisi: ds.filter(function (n) { return /\.pdf$/i.test(n) && /coc|conformity|uygunluk|bereinstimmung/i.test(n); }).length };
        }).filter(function (a) { return a.id; });
      }
      // Şasiyle aranmışsa o şasi her adayda ilk öneri olur; CoC'lu klasörler öne alınır.
      if (g.tur === "sasi") adaylar.forEach(function (a) { a.sasiler = [g.sasi].concat((a.sasiler || []).filter(function (s) { return s !== g.sasi; })); });
      return adaylar.slice().sort(function (a, b) { return (b.cocSayisi || 0) - (a.cocSayisi || 0) || (b.pdfSayisi || 0) - (a.pdfSayisi || 0); });
    },
    // Firma adı asla boş gitmez: boşsa seçilen klasörün firma (üst) klasör adı kullanılır ve uyarı döner.
    firmaBelirle: function (form) {
      const yazilan = String(form.firma || "").trim();
      // Yalnız kısa ad yazılmışsa (ör. "Maskar") tam resmi unvana çevrilir.
      if (yazilan) return { firma: RESMI_UNVANLAR[norm(yazilan)] || yazilan.toLocaleUpperCase("tr"), uyari: "" };
      const ust = String(form.ustKlasorFirma || "").trim();
      if (ust) {
        const firma = H.firmaEslestir(ust);
        return { firma: firma, uyari: "⚠️ Başvuran firma adı boştu; aracın üst klasör adından \"" + firma + "\" kullanıldı." };
      }
      throw new Error("Başvuran firma adı boş ve klasörün üst klasöründen de bulunamadı; firmayı seçin.");
    },
    // Motorun beklediği alanlar; yalnız bu nesne Apps Script'e gider, hiçbir yere kaydedilmez.
    paketParametreleri: function (form) {
      const t = function (v) { return String(v || "").trim(); };
      const sasi = t(form.sasi).toUpperCase();
      if (!t(form.klasorId)) throw new Error("Önce listeden aracın Drive klasörünü seçin.");
      if (!VIN_RE.test(sasi)) throw new Error("Geçerli 17 haneli şasi gerekli (klasör adında bulunamadıysa elle yazın).");
      const f = H.firmaBelirle(form);
      return { sasi: sasi, evrakLink: H.klasorLinki(t(form.klasorId)), firma: f.firma,
        basvuruNo: t(form.basvuruNo), basvuruTarihi: t(form.basvuruTarihi), marka: t(form.marka), renk: t(form.renk),
        uretildigiUlke: t(form.uretildigiUlke), cikisUlke: t(form.cikisUlke), basvuruTuru: H.basvuruTuruKodu(form.basvuruTuru) };
    },
    // Elle seçilen başvuru türü: yalnız bu üç kod geçer; boş = otomatik tespit.
    basvuruTuruKodu: function (v) {
      const k = String(v || "").trim().toUpperCase();
      return ["AT_TIP", "ARTICLE_44", "ARTICLE_45"].indexOf(k) >= 0 ? k : "";
    },
    sonucDogrula: function (res) {
      if (!res || !res.success) {
        const hata = new Error((res && res.error) || "Bulut işlemi tamamlanamadı.");
        hata.kod = (res && res.kod) || "";
        throw hata;
      }
      const files = Array.isArray(res.files) ? res.files : [];
      const eksik = TURLER.filter(function (t) { return !files.some(function (f) { return f && f.type === t[0] && f.url; }); });
      if (eksik.length) throw new Error("Bulut yanıtında eksik belge: " + eksik.map(function (t) { return t[1]; }).join(", "));
      files.forEach(function (f) {
        const u = new URL(f.url);
        if (u.protocol !== "https:" || ["drive.google.com", "docs.google.com"].indexOf(u.hostname) < 0) throw new Error("Geçersiz belge bağlantısı: " + f.name);
      });
      return res;
    },
    indirmeLinki: function (file) {
      return file && /^[A-Za-z0-9_-]+$/.test(String(file.id || "")) ? "https://drive.google.com/uc?export=download&id=" + file.id : "";
    },
    uret: async function (form) {
      const arac = H.paketParametreleri(form);
      if (typeof window.tsePaketJsonp !== "function") throw new Error("TSE paket motoru yüklenemedi; sayfayı yenileyin.");
      return H.sonucDogrula(await window.tsePaketJsonp(arac));
    },

    // ---------- Arayüz ----------
    ac: function () {
      H.kapat();
      const ov = document.createElement("div");
      ov.id = "hizli-paket-modal";
      ov.style.cssText = "position:fixed;inset:0;z-index:100000;display:flex;align-items:center;justify-content:center;background:rgba(2,6,23,.6);padding:16px;";
      const girdi = "padding:9px 10px;border-radius:8px;border:1px solid var(--border,#cbd5e1);background:var(--input-bg,#fff);color:inherit;min-width:0;";
      const etiket = "display:grid;gap:4px;font-size:12px;font-weight:700;";
      const soluk = "font-weight:400;color:var(--text-muted,#64748b);";
      ov.innerHTML =
        '<div style="background:var(--bg-surface,#fff);color:var(--text-primary,#0f172a);border:1px solid var(--border,#e2e8f0);border-radius:16px;width:100%;max-width:600px;max-height:calc(100vh - 32px);overflow:auto;box-shadow:0 20px 50px rgba(0,0,0,.35);">' +
        '<div style="display:flex;align-items:center;justify-content:space-between;padding:16px 18px;border-bottom:1px solid var(--border,#e2e8f0);">' +
        '<div><div style="font-size:16px;font-weight:800;">⚡ Hızlı 4\'lü Paket (Drive\'dan)</div><div style="font-size:12px;color:var(--text-muted,#64748b);margin-top:2px;">Portala araç kaydedilmez · belgeler seçilen klasöre yazılır</div></div>' +
        '<button type="button" data-hp="kapat" aria-label="Kapat" style="background:none;border:0;font-size:22px;cursor:pointer;color:var(--text-secondary,#475569);">×</button></div>' +
        '<div style="padding:16px 18px;display:grid;gap:12px;">' +
        '<label style="' + etiket + '">1. Firma<select data-hp="firmaKlasor" style="' + girdi + '"><option value="">Firma klasörleri yükleniyor…</option></select></label>' +
        '<label style="' + etiket + '">2. Araç klasörü <span style="' + soluk + '">listeden tıklayarak seçin</span>' +
        '<div style="display:flex;gap:6px;"><input data-hp="ara" type="search" autocomplete="off" placeholder="Şasi, marka veya klasör adıyla süz…" style="flex:1;' + girdi + '">' +
        '<button type="button" data-hp="genelAra" title="Tüm Drive\'da ara" style="padding:9px 12px;border-radius:8px;border:1px solid var(--border,#cbd5e1);background:var(--bg-elevated,#f1f5f9);color:inherit;font-weight:700;cursor:pointer;white-space:nowrap;">🔎 Tüm Drive</button></div></label>' +
        '<div data-hp="liste" role="listbox" style="display:grid;gap:6px;max-height:260px;overflow:auto;padding:2px;"></div>' +
        '<details data-hp="linkKutu" style="font-size:12px;"><summary style="cursor:pointer;font-weight:700;">Link / ID yapıştır</summary>' +
        '<div style="display:flex;gap:6px;margin-top:8px;"><input data-hp="kaynak" type="text" autocomplete="off" placeholder="https://drive.google.com/drive/folders/…" style="flex:1;' + girdi + '">' +
        '<button type="button" data-hp="bul" style="padding:9px 12px;border-radius:8px;border:1px solid var(--border,#cbd5e1);background:var(--bg-elevated,#f1f5f9);color:inherit;font-weight:700;cursor:pointer;">Bul</button></div></details>' +
        '<div data-hp="secili" style="font-size:12px;color:var(--text-secondary,#475569);"></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
        '<label style="' + etiket + '">Şasi No<input data-hp="sasi" type="text" maxlength="17" autocomplete="off" style="' + girdi + 'font-family:var(--font-mono,monospace);text-transform:uppercase;"></label>' +
        '<label style="' + etiket + '">Belgelerdeki firma adı<input data-hp="firma" type="text" list="hizli-paket-firmalar" autocomplete="off" style="' + girdi + '"><datalist id="hizli-paket-firmalar"></datalist></label></div>' +
        '<div data-hp="mense" style="margin-top:-6px;"></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
        '<label style="' + etiket + '"><span>3. Başvuru No <span style="' + soluk + '">(isteğe bağlı)</span></span><input data-hp="basvuruNo" type="text" autocomplete="off" style="' + girdi + '"></label>' +
        '<label style="' + etiket + '"><span>Başvuru Tarihi <span style="' + soluk + '">(isteğe bağlı)</span></span><input data-hp="basvuruTarihi" type="date" style="' + girdi + '"></label></div>' +
        '<div style="font-size:11px;color:var(--text-muted,#64748b);margin-top:-6px;">Başvuru no boş bırakılırsa belgeler taslak olarak üretilir.</div>' +
        '<label style="' + etiket + '"><span>Başvuru Türü <span style="' + soluk + '">(otomatik: onay belgesinin içeriğinden)</span></span><select data-hp="basvuruTuru" style="' + girdi + '">' +
        '<option value="">Otomatik tespit (CoC / TÜV içeriği)</option><option value="AT_TIP">AT Tip Onaylı (Münferit)</option>' +
        '<option value="ARTICLE_44">Münferit Araç Onaylı (AT) — Art. 44</option><option value="ARTICLE_45">Münferit Araç Onaylı (Ulusal) — Art. 45</option></select></label>' +
        '<details style="font-size:12px;"><summary style="cursor:pointer;font-weight:700;">Ek bilgiler (isteğe bağlı)</summary><div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:8px;">' +
        ["marka:Marka", "renk:Renk", "uretildigiUlke:Menşe ülke", "cikisUlke:İthalat (çıkış) ülkesi"].map(function (x) {
          const p = x.split(":");
          const liste = /Ulke$/.test(p[0]) ? ' list="hizli-paket-ulkeler"' : "";
          return '<label style="display:grid;gap:4px;font-weight:600;">' + p[1] + '<input data-hp="' + p[0] + '" type="text" autocomplete="off"' + liste + ' style="' + girdi + '"></label>';
        }).join("") + '<datalist id="hizli-paket-ulkeler">' + ULKELER.map(function (u) { return '<option value="' + u + '">'; }).join("") + '</datalist>' +
        '</div><div style="color:var(--text-muted,#64748b);margin-top:6px;">Boş bırakılan alanlar CoC ve şasiden okunur.</div></details>' +
        '<button type="button" data-hp="uret" style="padding:13px;border:0;border-radius:10px;background:linear-gradient(135deg,#2563eb,#1d4ed8);color:#fff;font-size:14px;font-weight:800;cursor:pointer;">⚡ Paketi Üret</button>' +
        '<div data-hp="sonuc" aria-live="polite" style="font-size:13px;line-height:1.5;overflow-wrap:anywhere;"></div>' +
        '<div style="border:1px dashed #7c3aed;border-radius:12px;padding:12px;display:grid;gap:10px;">' +
        '<div><div style="font-size:14px;font-weight:800;">🚀 TSE Başvurusu — VPS botu <span style="font-size:11px;font-weight:700;color:#7c3aed;">7/24 · canlı izleme</span></div>' +
        '<div style="font-size:11px;color:var(--text-muted,#64748b);margin-top:2px;">Paket + Türkçe CoC (Gemini, kaşeli, COC_DE_TR) + TSE başvurusu. E-imza ATILMAZ: normalde taslak kaydedilir, test modunda iptal edilir.</div></div>' +
        '<div style="display:grid;grid-template-columns:1fr 1fr;gap:8px;">' +
        '<label style="' + etiket + '">Geliş tarihi<input data-hp="gelis" type="date" style="' + girdi + '"></label>' +
        '<label style="' + etiket + '">Özet beyan no<input data-hp="ozetBeyan" type="text" autocomplete="off" style="' + girdi + 'font-family:var(--font-mono,monospace);text-transform:uppercase;"></label></div>' +
        '<div data-hp="beyanDurum" style="font-size:11px;color:var(--text-muted,#64748b);min-height:14px;"></div>' +
        '<label style="display:flex;gap:8px;align-items:center;font-size:12px;"><input data-hp="vpsPaket" type="checkbox" checked> Önce 4\'lü paketi üret (APM / Egzoz klasöre yazılır)</label>' +
        '<label style="display:flex;gap:8px;align-items:center;font-size:12px;"><input data-hp="vpsTest" type="checkbox"> Test modu — tüm adımlar yapılır, sonunda başvuru İPTAL edilir</label>' +
        '<div style="display:flex;gap:8px;flex-wrap:wrap;">' +
        '<button type="button" data-hp="testArac" style="padding:10px 12px;border-radius:10px;border:1px solid #7c3aed;background:transparent;color:#7c3aed;font-weight:700;cursor:pointer;">🧪 Örnek test aracı</button>' +
        '<button type="button" data-hp="vpsBaslat" style="flex:1;min-width:220px;padding:12px;border:0;border-radius:10px;background:linear-gradient(135deg,#7c3aed,#5b21b6);color:#fff;font-size:14px;font-weight:800;cursor:pointer;">🚀 Paket + CoC + TSE Başvurusu (VPS)</button></div>' +
        '<div data-hp="vpsSonuc" aria-live="polite" style="font-size:13px;line-height:1.5;overflow-wrap:anywhere;"></div></div>' +
        "</div></div>";
      document.body.appendChild(ov);
      const el = function (k) { return ov.querySelector('[data-hp="' + k + '"]'); };
      const dl = ov.querySelector("#hizli-paket-firmalar");
      H.firmaListesi().forEach(function (f) { const o = document.createElement("option"); o.value = f; dl.appendChild(o); });
      H._durum = { klasorId: "", otomatikSasi: "", otomatikFirma: "", otomatikGelis: "", otomatikOzetBeyan: "", otomatikCikisUlke: "", otomatikUretildigiUlke: "", ustFirma: "", firmalar: [], araclar: [], bilgiIstek: 0 };
      ov.addEventListener("click", function (e) { if (e.target === ov || e.target === el("kapat")) H.kapat(); });
      el("firmaKlasor").addEventListener("change", function () { H._firmaDegisti(ov); });
      el("ara").addEventListener("input", function () { H._listeCiz(ov); });
      el("ara").addEventListener("keydown", function (e) {
        if (e.key !== "Enter") return;
        e.preventDefault();
        const s = H.aracFiltrele(H._durum.araclar, el("ara").value);
        if (s.length === 1) H._sec(ov, s[0]); else if (!s.length) H._bul(ov, el("ara").value);
      });
      el("genelAra").addEventListener("click", function () { H._bul(ov, el("ara").value); });
      el("bul").addEventListener("click", function () { H._bul(ov, el("kaynak").value); });
      el("kaynak").addEventListener("keydown", function (e) { if (e.key === "Enter") H._bul(ov, el("kaynak").value); });
      el("uret").addEventListener("click", function () { H._uretTikla(ov); });
      el("sasi").addEventListener("input", function () { H._menseGoster(ov); H._beyanDoldur(ov); });
      el("testArac").addEventListener("click", function () { H._testAraciYukle(ov); });
      el("vpsBaslat").addEventListener("click", function () { H._vpsBaslat(ov); });
      el("uretildigiUlke").addEventListener("input", function () { H._menseGoster(ov); });
      H._firmalariYukle(ov);
    },
    kapat: function () { const m = document.getElementById("hizli-paket-modal"); if (m) m.remove(); },
    _mesaj: function (ov, metin, tur) {
      const box = ov.querySelector('[data-hp="sonuc"]');
      box.replaceChildren();
      if (!metin) return;
      const d = document.createElement("div");
      d.textContent = metin;
      d.style.cssText = "padding:10px 12px;border-radius:10px;" + (tur === "hata" ? "background:#fef2f2;color:#991b1b;border:1px solid #fecaca;" : tur === "uyari" ? "background:#fffbeb;color:#92400e;border:1px solid #fde68a;" : "background:#eff6ff;color:#1e3a8a;border:1px solid #bfdbfe;");
      box.appendChild(d);
    },
    // Firma alanı yalnız boşken ya da önceki otomatik değerken doldurulur; elle yazılan ezilmez.
    _firmaYaz: function (ov, firma) {
      const f = ov.querySelector('[data-hp="firma"]');
      if (!firma || (f.value && f.value !== H._durum.otomatikFirma)) return;
      f.value = firma; H._durum.otomatikFirma = firma;
    },
    _firmalariYukle: async function (ov) {
      const sel = ov.querySelector('[data-hp="firmaKlasor"]');
      let firmalar = [];
      try { firmalar = await H.firmalariGetir(); }
      catch (err) { H._mesaj(ov, "Firma klasörleri okunamadı (" + err.message + "). Link yapıştırabilir veya Tüm Drive araması yapabilirsiniz.", "uyari"); }
      if (!document.body.contains(ov)) return;
      H._durum.firmalar = firmalar;
      sel.replaceChildren();
      if (!firmalar.length) {
        // Drive listesi gelmezse kayıtlı firmalar seçenek olur (yalnız ad; araç listesi yok).
        H.firmaListesi().forEach(function (f) { const o = document.createElement("option"); o.value = ""; o.textContent = f; o.dataset.ad = f; sel.appendChild(o); });
        const i = Math.max(0, Array.from(sel.options).findIndex(function (o) { return norm(o.dataset.ad).indexOf(VARSAYILAN_FIRMA) === 0; }));
        if (sel.options[i]) { sel.selectedIndex = i; H._firmaYaz(ov, sel.options[i].dataset.ad); }
        return;
      }
      firmalar.forEach(function (f) { const o = document.createElement("option"); o.value = f.id; o.textContent = f.ad; o.dataset.ad = f.ad; sel.appendChild(o); });
      sel.selectedIndex = H.varsayilanFirmaIndeksi(firmalar);
      H._firmaDegisti(ov);
    },
    _firmaDegisti: async function (ov) {
      const sel = ov.querySelector('[data-hp="firmaKlasor"]');
      const o = sel.options[sel.selectedIndex];
      if (!o) return;
      H._firmaYaz(ov, H.firmaEslestir(o.dataset.ad));
      H._durum.ustFirma = o.dataset.ad;
      if (!o.value) return;
      const liste = ov.querySelector('[data-hp="liste"]');
      H._durum.araclar = [];
      liste.replaceChildren();
      const y = document.createElement("div"); y.textContent = "⏳ " + o.dataset.ad + " araç klasörleri yükleniyor…"; y.style.cssText = "font-size:12px;color:var(--text-muted,#64748b);padding:6px;"; liste.appendChild(y);
      const istek = H._durum.istek = o.value;
      try {
        const araclar = await H.araclariGetir(o.value);
        if (H._durum.istek !== istek) return; // bu arada başka firma seçildi
        H._durum.araclar = araclar;
        H._listeCiz(ov);
        if (araclar.sinirda) H._mesaj(ov, "Bu firmada klasör çok olduğu için liste tamamlanamadı; aradığınız araç yoksa şasiyi yazıp \"🔎 Tüm Drive\" ile arayın.", "uyari");
      } catch (err) {
        if (H._durum.istek !== istek) return;
        liste.replaceChildren();
        H._mesaj(ov, "Araç klasörleri okunamadı: " + err.message, "hata");
      }
    },
    _satir: function (ov, a) {
      const k = document.createElement("button");
      k.type = "button"; k.setAttribute("data-hp-aday", a.id); k.setAttribute("role", "option");
      k.style.cssText = "text-align:left;padding:8px 11px;border-radius:10px;border:1px solid var(--border,#e2e8f0);background:var(--bg-elevated,#f8fafc);color:inherit;cursor:pointer;";
      const ad = document.createElement("div"); ad.textContent = "📁 " + a.ad; ad.style.cssText = "font-weight:700;font-family:var(--font-mono,inherit);";
      const alt = document.createElement("div"); alt.style.cssText = "font-size:11px;color:var(--text-muted,#64748b);";
      const parca = [];
      if (a.firma) parca.push(a.firma);
      if (a.marka) parca.push(a.marka);
      if (a.cocSayisi !== undefined) parca.push(a.cocSayisi ? a.cocSayisi + " CoC PDF" : "⚠️ CoC adlı PDF yok");
      if (a.tarih) parca.push(new Date(a.tarih).toLocaleDateString("tr-TR"));
      if (!(a.sasiler || []).length) parca.push("şasi adda yok");
      if (a.durum) parca.push("⚠️ " + a.durum);
      alt.textContent = parca.join(" · ");
      k.appendChild(ad); k.appendChild(alt);
      k.addEventListener("click", function () { H._sec(ov, a); });
      if (a.id === H._durum.klasorId) { k.style.borderColor = "#2563eb"; k.style.boxShadow = "0 0 0 2px rgba(37,99,235,.25)"; }
      return k;
    },
    _listeCiz: function (ov, liste) {
      const kutu = ov.querySelector('[data-hp="liste"]');
      const q = ov.querySelector('[data-hp="ara"]').value;
      const gos = liste || H.aracFiltrele(H._durum.araclar, q);
      kutu.replaceChildren();
      if (!gos.length) {
        const d = document.createElement("div");
        d.textContent = H._durum.araclar.length ? "Bu firmada eşleşen klasör yok — Enter ya da \"🔎 Tüm Drive\" ile her yerde arayın." : "Bu firma klasöründe araç klasörü yok.";
        d.style.cssText = "font-size:12px;color:var(--text-muted,#64748b);padding:6px;";
        kutu.appendChild(d); return;
      }
      gos.slice(0, 150).forEach(function (a) { kutu.appendChild(H._satir(ov, a)); });
      if (gos.length > 150) { const d = document.createElement("div"); d.textContent = "… " + (gos.length - 150) + " klasör daha; süzgece şasi veya marka yazın."; d.style.cssText = "font-size:11px;color:var(--text-muted,#64748b);padding:4px 6px;"; kutu.appendChild(d); }
    },
    _sec: function (ov, aday) {
      H._durum.klasorId = aday.id;
      if (H._durum.testArac) {   // gerçek araca geçildi: test aracı kilidi kalkar
        H._durum.testArac = null;
        const tm = ov.querySelector('[data-hp="vpsTest"]'); tm.disabled = false; tm.checked = false;
        ov.querySelector('[data-hp="vpsPaket"]').checked = true;
        ov.querySelector('[data-hp="sasi"]').value = "";
      }
      if (aday.firma) { H._durum.ustFirma = aday.firma; H._firmaYaz(ov, H.firmaEslestir(aday.firma)); }
      const sasiEl = ov.querySelector('[data-hp="sasi"]');
      const oneri = (aday.sasiler || [])[0] || "";
      // Kullanıcı şasiyi elle yazdıysa ezilmez; yalnız boş ya da önceki otomatik değer değiştirilir.
      if (!sasiEl.value || sasiEl.value === H._durum.otomatikSasi) { sasiEl.value = oneri; H._durum.otomatikSasi = oneri; }
      H._durum.seciliAday = aday;
      H._menseGoster(ov);
      H._beyanDoldur(ov, true, aday);
      ov.querySelectorAll("[data-hp-aday]").forEach(function (k) {
        const secili = k.getAttribute("data-hp-aday") === aday.id;
        k.style.borderColor = secili ? "#2563eb" : "var(--border,#e2e8f0)";
        k.style.boxShadow = secili ? "0 0 0 2px rgba(37,99,235,.25)" : "none";
      });
      ov.querySelector('[data-hp="secili"]').textContent = "✅ Seçilen klasör: " + [aday.firma, aday.marka, aday.ad].filter(Boolean).join(" / ");
      H._mesaj(ov, oneri ? "" : "Klasör adında şasi yok" + (aday.durum ? " (" + aday.durum + ")" : "") + "; Şasi No alanına elle yazın.", oneri ? "" : "uyari");
    },
    // Tüm Drive'da (link/ID/şasi/ad) arama; sonuçlar aynı listede gösterilir.
    _bul: async function (ov, kaynak) {
      const g = H.girdiCozumle(kaynak);
      if (g.tur === "sasi") { const s = ov.querySelector('[data-hp="sasi"]'); if (!s.value || s.value === H._durum.otomatikSasi) { s.value = g.sasi; H._durum.otomatikSasi = g.sasi; } H._menseGoster(ov); }
      H._mesaj(ov, "🔎 Drive'da aranıyor…");
      try {
        const adaylar = await H.adaylariGetir(kaynak);
        if (!adaylar.length) throw new Error("Eşleşen Drive klasörü bulunamadı.");
        H._listeCiz(ov, adaylar);
        H._sec(ov, adaylar[0]);
        if (adaylar.length > 1) H._mesaj(ov, adaylar.length + " klasör bulundu; doğru olanı listeden seçin.");
        return adaylar;
      } catch (err) { H._mesaj(ov, "Klasör bulunamadı: " + err.message, "hata"); return null; }
    },
    _uretTikla: async function (ov) {
      const btn = ov.querySelector('[data-hp="uret"]');
      if (btn.disabled) return;
      const v = function (k) { const e = ov.querySelector('[data-hp="' + k + '"]'); return e ? e.value : ""; };
      btn.disabled = true; btn.style.opacity = ".6";
      try {
        if (!H._durum.klasorId && v("kaynak").trim() && !(await H._bul(ov, v("kaynak")))) return;
        const form = { klasorId: H._durum.klasorId, sasi: v("sasi"), firma: v("firma"), ustKlasorFirma: H._durum.ustFirma,
          basvuruNo: v("basvuruNo"), basvuruTarihi: v("basvuruTarihi"), marka: v("marka"), renk: v("renk"),
          uretildigiUlke: v("uretildigiUlke"), cikisUlke: v("cikisUlke"), basvuruTuru: v("basvuruTuru") };
        const p = H.paketParametreleri(form); // eksik alan varsa buluta gitmeden uyar
        const firmaUyari = H.firmaBelirle(form).uyari;
        if (firmaUyari) { const f = ov.querySelector('[data-hp="firma"]'); f.value = p.firma; H._durum.otomatikFirma = p.firma; }
        H._mesaj(ov, (firmaUyari ? firmaUyari + " " : "") + "⏳ CoC bulutta okunuyor, çapraz kontrol yapılıyor; 4 belge klasöre yazılıyor… (1-3 dk)", firmaUyari ? "uyari" : "");
        H._sonucGoster(ov, await H.uret(form), !String(form.basvuruNo).trim(), firmaUyari);
      } catch (err) {
        H._mesaj(ov, "Paket oluşturulamadı: " + err.message, "hata");
        // Ülke kesin tespit edilemedi: varsayım yapılmaz, kullanıcı ilgili alandan seçer.
        if (err.kod === "ITHALAT_ULKESI") H._ulkeSor(ov, "cikisUlke", "Faturadaki satıcı ülkesini seçin");
        if (err.kod === "URETIM_ULKESI") H._ulkeSor(ov, "uretildigiUlke", "Üretim (menşe) ülkesini seçin");
      } finally { btn.disabled = false; btn.style.opacity = ""; }
    },
    // Şasi fabrika koduna göre menşe rozeti (portaldaki window.menseRozetHtml). Çok fabrikalı markada kod
    // bilinmiyorsa ve menşe boşsa Menşe ülke alanı kırmızıyla işaretlenir; motor da üretmeden durur.
    _menseGoster: function (ov) {
      const kutu = ov.querySelector('[data-hp="mense"]');
      if (!kutu || typeof window.menseRozetHtml !== "function") return;
      const v = function (k) { return String(ov.querySelector('[data-hp="' + k + '"]').value || "").trim(); };
      const sasi = v("sasi").toUpperCase();
      kutu.innerHTML = VIN_RE.test(sasi) ? window.menseRozetHtml(sasi, "", v("uretildigiUlke")) : "";
      const fb = VIN_RE.test(sasi) && window.menseFabrikaCoz(sasi);
      if (fb && fb.belirsiz && !v("uretildigiUlke")) H._ulkeSor(ov, "uretildigiUlke", "Üretim (menşe) ülkesini seçin");
    },
    _ulkeSor: function (ov, alanAdi, ipucu) {
      const alan = ov.querySelector('[data-hp="' + alanAdi + '"]');
      if (!alan) return;
      const kutu = alan.closest("details");
      if (kutu) kutu.open = true;
      alan.style.borderColor = "#dc2626";
      alan.style.boxShadow = "0 0 0 3px rgba(220,38,38,.2)";
      alan.placeholder = ipucu;
      alan.addEventListener("input", function () { alan.style.borderColor = ""; alan.style.boxShadow = ""; }, { once: true });
      alan.focus();
    },
    _sonucGoster: function (ov, res, taslak, firmaUyari) {
      const box = ov.querySelector('[data-hp="sonuc"]');
      box.replaceChildren();
      const bas = document.createElement("div");
      bas.textContent = "✅ 4 belge Drive klasörüne kaydedildi" + (taslak ? " (taslak — başvuru no yok)" : "") + ".";
      bas.style.cssText = "font-weight:800;color:#15803d;margin-bottom:8px;";
      box.appendChild(bas);
      if (firmaUyari) { const u = document.createElement("div"); u.textContent = firmaUyari; u.style.cssText = "margin-bottom:8px;color:#92400e;font-weight:600;"; box.appendChild(u); }
      TURLER.forEach(function (t) {
        const f = res.files.find(function (x) { return x.type === t[0]; });
        const satir = document.createElement("div");
        satir.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;margin-top:6px;border:1px solid var(--border,#e2e8f0);border-radius:10px;";
        const ad = document.createElement("div"); ad.style.cssText = "flex:1;min-width:160px;";
        const b = document.createElement("strong"); b.textContent = t[1]; ad.appendChild(b);
        const n = document.createElement("div"); n.textContent = f.name; n.style.cssText = "font-size:11px;color:var(--text-muted,#64748b);"; ad.appendChild(n);
        satir.appendChild(ad);
        const link = function (href, metin, renk) {
          const a = document.createElement("a"); a.href = href; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = metin;
          a.style.cssText = "padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;text-decoration:none;color:#fff;background:" + renk + ";";
          return a;
        };
        satir.appendChild(link(new URL(f.url).href, "Drive'da Aç", "#2563eb"));
        const ind = H.indirmeLinki(f);
        if (ind) satir.appendChild(link(ind, "⬇ İndir", "#0f766e"));
        box.appendChild(satir);
      });
      if (res.imalTarihi && res.sasi) tseImalTarihiPortalYaz_(res.sasi, res.imalTarihi);
      if (res.cocTr && res.cocTr.url && res.cocTr.name) {
        try {
          const cu = new URL(res.cocTr.url);
          if (cu.protocol === "https:" && ["drive.google.com", "docs.google.com"].includes(cu.hostname)) {
            const cSatir = document.createElement("div");
            cSatir.style.cssText = "display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:8px 10px;margin-top:6px;border:1px solid #99f6e4;background:#f0fdfa;border-radius:10px;";
            const cAd = document.createElement("div"); cAd.style.cssText = "flex:1;min-width:160px;";
            const cb = document.createElement("strong"); cb.textContent = res.cocTr.yenidenUretildi ? "🇹🇷 Türkçe CoC / Çeviri (Üretildi)" : "🇹🇷 Türkçe CoC / Çeviri (Hazır Dosya)"; cAd.appendChild(cb);
            const cn = document.createElement("div"); cn.textContent = res.cocTr.name; cn.style.cssText = "font-size:11px;color:#0f766e;"; cAd.appendChild(cn);
            cSatir.appendChild(cAd);
            const ca = document.createElement("a"); ca.href = cu.href; ca.target = "_blank"; ca.rel = "noopener noreferrer"; ca.textContent = "Drive'da Aç";
            ca.style.cssText = "padding:6px 10px;border-radius:8px;font-size:12px;font-weight:700;text-decoration:none;color:#fff;background:#0f766e;";
            cSatir.appendChild(ca);
            box.appendChild(cSatir);
          }
        } catch (_) {}
      }
      if (res.folderUrl) { const a = document.createElement("a"); a.href = res.folderUrl; a.target = "_blank"; a.rel = "noopener noreferrer"; a.textContent = "📁 Klasörü aç"; a.style.cssText = "display:inline-block;margin-top:10px;font-weight:700;color:#2563eb;"; box.appendChild(a); }
      if (res.fuel) { const p = document.createElement("div"); p.textContent = "Yakıt: " + res.fuel + (res.yakitTahrik ? " (" + res.yakitTahrik + ")" : "") + " · GTİP: " + (res.gtip || "-") + (res.imalTarihi ? " · İmal Tarihi: " + res.imalTarihi : ""); p.style.marginTop = "8px"; box.appendChild(p); }
      // Orijinal CoC ↔ CoC_TR çapraz kontrolü — Gelen Araçlar paketindeki gösterimle aynı.
      (res.caprazUyarilar || []).forEach(function (u) {
        const uyumsuz = res.caprazKontrol && res.caprazKontrol.durum === "uyumsuz" && /^⚠️/.test(u);
        const p = document.createElement("div"); p.textContent = u;
        p.style.cssText = uyumsuz ? "margin-top:10px;padding:10px;border:2px solid #dc2626;border-radius:8px;background:#fef2f2;color:#991b1b;font-weight:700;" : "margin-top:8px;color:var(--text-muted,#64748b);";
        box.appendChild(p);
      });
      if (res.caprazKontrol && res.caprazKontrol.durum === "dogrulandi") { const p = document.createElement("div"); p.textContent = "✅ Orijinal CoC ile CoC_TR çapraz doğrulandı (" + (res.caprazKontrol.dogrulanan || []).length + " alan)."; p.style.cssText = "margin-top:8px;color:#15803d;font-weight:600;"; box.appendChild(p); }
      if (res.warnings && res.warnings.length) { const p = document.createElement("div"); p.textContent = res.warnings.join(" · "); p.style.cssText = "margin-top:8px;color:var(--text-secondary,#475569);font-size:12px;"; box.appendChild(p); }
    },

    // ---------- VPS TSE botu ----------
    ulkeTemizle: function (v) {
      const ham = String(v || "").replace(/^\s*\d{2,4}\s*[-—–:]\s*/, "").trim();
      if (!ham) return "";
      const hedef = norm(ham);
      const es = ULKELER.find(function (u) { return norm(u) === hedef; });
      return es || ham;
    },
    _tarihIso: function (t) {
      if (t instanceof Date || (typeof t === "number" && isFinite(t) && t > 100000000000)) {
        const dt = t instanceof Date ? t : new Date(t);
        if (!isNaN(dt.getTime())) {
          return dt.getFullYear() + "-" + ("0" + (dt.getMonth() + 1)).slice(-2) + "-" + ("0" + dt.getDate()).slice(-2);
        }
      }
      const s = String(t || "").trim();
      if (!s) return "";
      const iso = s.match(/^(\d{4})[./-](\d{1,2})[./-](\d{1,2})/);
      if (iso) return iso[1] + "-" + ("0" + iso[2]).slice(-2) + "-" + ("0" + iso[3]).slice(-2);
      const tr = s.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/);
      if (tr) return tr[3] + "-" + ("0" + tr[2]).slice(-2) + "-" + ("0" + tr[1]).slice(-2);
      return "";
    },
    // Açık İşlemler (declarationsData), Firma kayıtları (firmData) ve Gelecek Araçlar (gelecekData) içinde
    // şasi veya klasör ID ile eşleşen araçlardan geliş tarihi, özet beyan no ve çıkış/menşe ülkesini okur.
    beyanBul: function (sasi, klasorId) {
      const s = String(sasi || "").trim().toUpperCase();
      const kid = String(klasorId || "").trim();
      const sasiGecerli = VIN_RE.test(s);
      if (!sasiGecerli && !kid) return null;
      const g = typeof globalThis !== "undefined" ? globalThis : window;
      const decl = window.declarationsData || (g && g.declarationsData);
      const firm = window.firmData || (g && g.firmData);
      const gel = window.gelecekData || (g && g.gelecekData);
      const havuz = [];
      if (Array.isArray(decl)) havuz.push.apply(havuz, decl);
      if (firm && typeof firm === "object") {
        Object.keys(firm).forEach(function (k) {
          if (Array.isArray(firm[k])) havuz.push.apply(havuz, firm[k]);
        });
      }
      if (Array.isArray(gel)) havuz.push.apply(havuz, gel);
      const eslesen = havuz.filter(function (x) {
        if (!x || typeof x !== "object") return false;
        const xs = String(x.sasi || x.sasiNo || "").trim().toUpperCase();
        if (sasiGecerli && xs === s) return true;
        if (kid && String(x.evrakLink || "").indexOf(kid) >= 0) return true;
        return false;
      });
      if (!eslesen.length) return null;
      let gelis = "", ozetBeyan = "", cikisUlke = "", uretildigiUlke = "";
      eslesen.forEach(function (d) {
        if (!gelis) gelis = H._tarihIso(d.gelisTarihi || d.tarih || d.girisTarihi || "");
        if (!ozetBeyan) {
          const ham = String(d.ozetBeyan || d.ozetBeyanNo || d.mrnNo || d.mrn || d.t2No || d.tasimaSenetNo || d.tasimaBelgeNo || "").replace(/\s+/g, "").toUpperCase();
          if (/^[A-Z0-9]{8,30}$/.test(ham)) ozetBeyan = ham;
        }
        const ts = d.tseSablon || {};
        if (!cikisUlke) cikisUlke = H.ulkeTemizle(d.cikisUlke || d.ithalatUlkesi || d.ithalatinYapildigiUlke || ts["tse-ithalatUlkesi"] || "");
        if (!uretildigiUlke) uretildigiUlke = H.ulkeTemizle(d.uretildigiUlke || d.menseUlke || ts["tse-uretildigiUlke"] || "");
      });
      if (!gelis && !ozetBeyan && !cikisUlke && !uretildigiUlke) return null;
      const sonuc = { gelis: gelis, ozetBeyan: ozetBeyan };
      if (cikisUlke) sonuc.cikisUlke = cikisUlke;
      if (uretildigiUlke) sonuc.uretildigiUlke = uretildigiUlke;
      return sonuc;
    },
    klasorBilgiGetir: async function (klasorId, sasi) {
      const kid = String(klasorId || "").trim();
      if (!kid) return null;
      const res = await H.jsonp({ action: "hizliKlasorBilgi", klasorId: kid, sasi: String(sasi || "").trim().toUpperCase() }, 60000);
      if (!res || !res.success) return null;
      return {
        gelis: H._tarihIso(res.gelisIso || res.gelisTarihi || ""),
        ozetBeyan: String(res.ozetBeyan || "").replace(/\s+/g, "").toUpperCase(),
        cikisUlke: H.ulkeTemizle(res.cikisUlke || ""),
        kaynak: res.kaynak || {},
      };
    },
    _otomatikAlanYaz: function (ov, key, durumKey, yeniDeger, temizleBosIse) {
      const alan = ov.querySelector('[data-hp="' + key + '"]');
      if (!alan) return false;
      const mevcut = String(alan.value || "");
      const oncekiOto = String((H._durum && H._durum[durumKey]) || "");
      if (mevcut && mevcut !== oncekiOto) return false; // kullanıcı elle düzenledi → ezme
      if (yeniDeger) {
        alan.value = yeniDeger;
        if (H._durum) H._durum[durumKey] = yeniDeger;
        return true;
      }
      if (temizleBosIse && mevcut && mevcut === oncekiOto) {
        alan.value = "";
        if (H._durum) H._durum[durumKey] = "";
      }
      return false;
    },
    _beyanDurumYaz: function (ov, metin, renk) {
      const d = ov.querySelector('[data-hp="beyanDurum"]');
      if (!d) return;
      d.textContent = metin || "";
      d.style.color = renk || "var(--text-muted,#64748b)";
    },
    _beyanDoldur: async function (ov, secimDegisti, aday) {
      const el = function (k) { return ov.querySelector('[data-hp="' + k + '"]'); };
      const sasi = el("sasi") ? el("sasi").value : "";
      const kid = (H._durum && H._durum.klasorId) || "";
      const seciliAday = aday || (H._durum && H._durum.seciliAday) || null;
      const b = H.beyanBul(sasi, kid) || {};
      const klasorTarihIso = seciliAday && seciliAday.tarih ? H._tarihIso(seciliAday.tarih) : "";
      const ilkGelis = b.gelis || klasorTarihIso || "";
      const klasorTarihiKullanildi = !b.gelis && !!klasorTarihIso;
      const portalDoldu = [];
      if (H._otomatikAlanYaz(ov, "gelis", "otomatikGelis", ilkGelis, !!secimDegisti)) portalDoldu.push("Geliş tarihi");
      if (H._otomatikAlanYaz(ov, "ozetBeyan", "otomatikOzetBeyan", b.ozetBeyan || "", !!secimDegisti)) portalDoldu.push("Özet beyan");
      if (H._otomatikAlanYaz(ov, "cikisUlke", "otomatikCikisUlke", b.cikisUlke || "", !!secimDegisti)) portalDoldu.push("İthalat ülkesi");
      if (b.uretildigiUlke) H._otomatikAlanYaz(ov, "uretildigiUlke", "otomatikUretildigiUlke", b.uretildigiUlke, false);
      const eksikGelis = !(el("gelis") && el("gelis").value) || klasorTarihiKullanildi;
      const eksikOzet = !(el("ozetBeyan") && el("ozetBeyan").value);
      const eksikUlke = !(el("cikisUlke") && el("cikisUlke").value);
      if (!kid || (!eksikGelis && !eksikOzet && !eksikUlke)) {
        H._beyanDurumYaz(ov, portalDoldu.length ? "✅ Portal kaydından dolduruldu: " + portalDoldu.join(", ") : "", portalDoldu.length ? "#15803d" : "");
        return;
      }
      if (!H._durum) H._durum = { bilgiIstek: 0 };
      const istek = ++H._durum.bilgiIstek;
      H._beyanDurumYaz(ov, "⏳ Drive (Ordino / T2 / CMR) belgelerinden geliş tarihi ve özet beyan okunuyor…", "#1d4ed8");
      try {
        const dr = await H.klasorBilgiGetir(kid, sasi);
        if (H._durum.bilgiIstek !== istek || (typeof document !== "undefined" && document.body && document.body.contains && !document.body.contains(ov))) return;
        const driveDoldu = [];
        if (dr && dr.gelis && H._otomatikAlanYaz(ov, "gelis", "otomatikGelis", dr.gelis, false)) driveDoldu.push("Geliş tarihi");
        if (dr && dr.ozetBeyan && H._otomatikAlanYaz(ov, "ozetBeyan", "otomatikOzetBeyan", dr.ozetBeyan, false)) driveDoldu.push("Özet beyan");
        if (dr && dr.cikisUlke && H._otomatikAlanYaz(ov, "cikisUlke", "otomatikCikisUlke", dr.cikisUlke, false)) driveDoldu.push("İthalat ülkesi");
        if (driveDoldu.length) {
          H._beyanDurumYaz(ov, "✅ Drive'dan otomatik dolduruldu: " + driveDoldu.join(", ") + " (düzenleyebilirsiniz).", "#15803d");
        } else if (portalDoldu.length) {
          H._beyanDurumYaz(ov, "✅ Otomatik dolduruldu: " + portalDoldu.join(", "), "#15803d");
        } else {
          H._beyanDurumYaz(ov, "", "");
        }
      } catch (_) {
        if (H._durum.bilgiIstek === istek) {
          H._beyanDurumYaz(ov, portalDoldu.length ? "✅ Otomatik dolduruldu: " + portalDoldu.join(", ") : "", portalDoldu.length ? "#15803d" : "");
        }
      }
    },
    _vpsMesaj: function (ov, metin, tur, link) {
      const box = ov.querySelector('[data-hp="vpsSonuc"]');
      box.replaceChildren();
      if (!metin) return;
      const d = document.createElement("div");
      d.textContent = metin;
      d.style.cssText = "padding:10px 12px;border-radius:10px;" + (tur === "hata" ? "background:#fef2f2;color:#991b1b;border:1px solid #fecaca;" : tur === "ok" ? "background:#f0fdf4;color:#166534;border:1px solid #bbf7d0;" : "background:#f5f3ff;color:#4c1d95;border:1px solid #ddd6fe;");
      if (link) {
        const a = document.createElement("a"); a.href = link; a.target = "_blank"; a.rel = "noopener";
        a.textContent = "📺 Canlı izleme ekranını aç";
        a.style.cssText = "display:inline-block;margin-top:8px;padding:8px 12px;border-radius:8px;background:#7c3aed;color:#fff;font-weight:800;text-decoration:none;";
        d.appendChild(document.createElement("br")); d.appendChild(a);
      }
      box.appendChild(d);
    },
    _testAraciYukle: function (ov) {
      const el = function (k) { return ov.querySelector('[data-hp="' + k + '"]'); };
      const t = TEST_ARACI;
      H._durum.testArac = t.sasi;
      el("sasi").value = t.sasi; H._durum.otomatikSasi = t.sasi;
      el("firma").value = t.firma; H._durum.otomatikFirma = t.firma; H._durum.ustFirma = t.firma;
      el("gelis").value = t.gelis; H._durum.otomatikGelis = t.gelis;
      el("ozetBeyan").value = t.ozetBeyan; H._durum.otomatikOzetBeyan = t.ozetBeyan;
      el("vpsTest").checked = true; el("vpsTest").disabled = true;
      el("vpsPaket").checked = false;
      el("secili").textContent = "🧪 Test aracı: " + t.sasi + " — " + t.aciklama + " (Drive: " + t.firma + " / " + t.marka + " / " + t.sasi + ")";
      H._menseGoster(ov);
      H._vpsMesaj(ov, "🧪 Test aracı yüklendi. Eksik APM/Egzoz VPS'te kaynak araçtan (" + t.kaynakSasi + ") kopyalanır; TSE'de tüm adımlar yapılır ve sonunda başvuru İPTAL edilir.");
    },
    // Gövde: yalnız bu nesne n8n'e gider (portal oturum jetonu fbt ile; VPS Firebase'de onay === true denetler).
    vpsGovde: function (form) {
      const t = function (v) { return String(v || "").trim(); };
      const sasi = t(form.sasi).toUpperCase();
      if (!VIN_RE.test(sasi)) throw new Error("Geçerli 17 haneli şasi gerekli.");
      const g = t(form.gelis).match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!g) throw new Error("Geliş tarihini seçin.");
      const ozet = t(form.ozetBeyan).toUpperCase();
      if (!/^[A-Z0-9]{8,30}$/.test(ozet)) throw new Error("Özet beyan numarasını yazın.");
      const test = sasi.indexOf("TEST") === 0;
      return { sasi: sasi, kaynak_sasi: test ? TEST_ARACI.kaynakSasi : "", firma_adi: t(form.firma),
        gelis_tarihi: g[3] + "." + g[2] + "." + g[1], ozet_beyan: ozet, test_modu: test || !!form.test, kaynak: "portal-hizli-paket",
        basvuru_turu: H.basvuruTuruKodu(form.basvuruTuru) };
    },
    _vpsBaslat: async function (ov) {
      const btn = ov.querySelector('[data-hp="vpsBaslat"]');
      if (btn.disabled) return;
      const v = function (k) { const e = ov.querySelector('[data-hp="' + k + '"]'); return e ? (e.type === "checkbox" ? e.checked : e.value) : ""; };
      // Açılır pencere engeline takılmamak için izleme sekmesi tıklama anında açılır, link sonra verilir.
      let sekme = null;
      try { sekme = window.open("", "_blank"); if (sekme) sekme.document.write("<p style='font:16px system-ui;padding:24px'>⏳ TSE işi hazırlanıyor…</p>"); } catch (e) { sekme = null; }
      btn.disabled = true; btn.style.opacity = ".6";
      try {
        const firma = String(v("firma") || H._durum.ustFirma || "").trim();
        const govde = H.vpsGovde({ sasi: v("sasi"), firma: firma, gelis: v("gelis"), ozetBeyan: v("ozetBeyan"), test: v("vpsTest"), basvuruTuru: v("basvuruTuru") });
        if (!govde.firma_adi) throw new Error("Firma adı boş; firmayı seçin.");
        if (v("vpsPaket") && H._durum.testArac !== govde.sasi) {
          H._vpsMesaj(ov, "⏳ 1/2 — 4'lü paket üretiliyor (APM / TSE / ULM / Egzoz)… (1-3 dk)");
          const form = { klasorId: H._durum.klasorId, sasi: govde.sasi, firma: firma, ustKlasorFirma: H._durum.ustFirma,
            basvuruNo: v("basvuruNo"), basvuruTarihi: v("basvuruTarihi"), marka: v("marka"), renk: v("renk"),
            uretildigiUlke: v("uretildigiUlke"), cikisUlke: v("cikisUlke"), basvuruTuru: v("basvuruTuru") };
          H._sonucGoster(ov, await H.uret(form), !String(form.basvuruNo).trim(), "");
        }
        H._vpsMesaj(ov, "⏳ " + (v("vpsPaket") && H._durum.testArac !== govde.sasi ? "2/2 — " : "") + "VPS TSE botuna gönderiliyor…");
        govde.fbt = typeof window.gasJetonAl === "function" ? await window.gasJetonAl() : "";
        if (!govde.fbt) throw new Error("Portal oturumu bulunamadı; yeniden giriş yapın.");
        const r = await fetch(VPS_TSE_WEBHOOK, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(govde) });
        const res = await r.json().catch(function () { return {}; });
        if (!r.ok || !res.success || !res.izle_url) throw new Error(res.error || ("VPS yanıtı HTTP " + r.status));
        const u = new URL(res.izle_url);
        if (u.protocol !== "https:" || u.hostname !== "195-35-0-89.sslip.io") throw new Error("Beklenmeyen izleme adresi.");
        if (sekme && !sekme.closed) sekme.location.href = u.href;
        H._vpsMesaj(ov, "✅ VPS işi başladı (" + govde.sasi + (res.test_modu ? " · TEST MODU — sonunda iptal" : " · taslak kaydedilecek") +
          "). Drive evrakları → Türkçe CoC → TSE adımları canlı izleme ekranında.", "ok", u.href);
      } catch (err) {
        if (sekme && !sekme.closed) sekme.close();
        H._vpsMesaj(ov, "VPS başvurusu başlatılamadı: " + err.message, "hata");
      } finally { btn.disabled = false; btn.style.opacity = ""; }
    }
  };
})();
