# Deney efektleri: gerçekçi dökme ve madde etkileşimi modelleme planı

**Tarih:** 28.11.2026
**Durum:** Uygulandı (28.11.2026). Uygulama notları ve açık kalan konular için Bölüm 8'e bakın.
**Kapsam:**
- Sıvı ve katı dökme efektleri
- 36 tepkime ve 30 tepkimesiz çiftte gaz, kabarcık, çökelti, renk, çözünme ve bulanıklık davranışı

---

## 1. Mevcut durum: bu site ile Tepkimenin Üç Yüzü karşılaştırması

| Bileşen | Tepkime Arenası (bu site) | Tepkimenin Üç Yüzü | Sonuç |
|---|---|---|---|
| Sıvı dökme akışı | `lab-scene.js:291` — Üç Yüzü'nün `LabGlassware.setPourProgress` kodundan uyarlanmış düz silindir, 3 halka, 4 damla | Aynı kod (`glassware.js:192`) | **Dökme akışı iki projede neredeyse aynı.** İkisi de düz, sabit kalınlıklı bir silindir; parabol yok, akış hızına bağlı incelme yok. |
| Katı dökme | `powder-motion.js` eğim ve yığın modeli (iyi) + düşen 180 tane düz çizgide ilerliyor | Katı dökme yok (katı yalnızca sabit kapta) | Bu sitenin katı yatağı daha ileri. Düşüş yörüngesi ve çarpma basit. |
| Gaz kabarcıkları | 56 kabarcık sonsuz döngüde aynı yolu tekrar ediyor; gözlem bitince de durmuyor | `reaction-gas-effects.js`: doğum bölgesi (karışma bölgesi / hacim / katı yüzeyi), başla-sür-sön zarfı, boyut dağılımı, son hıza ivmelenme, yalpalama, birleşme, yüzeyde kubbe, patlama ve halka | **Asıl fark burada.** Üç Yüzü'nün kabarcık motoru taşınmalı. |
| Çökelti | 80 pul döngüde düşüp yeniden yukarıdan başlıyor; tortu yüksekliği bütün tepkimelerde aynı | Taneler bir kez düşüp yerleşiyor, tortu yatağı büyüyor, miktar parametresi var | Üç Yüzü daha doğru, ama çökelti türlerinin görünümü orada da ayrışmıyor. |
| Katının tükenmesi | Toz `reactionProgress` ile doğrusal olarak yok oluyor; CaCO₃ yalnızca %90 küçülüyor | CaCO₃ parçaları süreye bağlı küçülüyor ve gaz bu yüzeylerden çıkıyor | Üç Yüzü'nün "katı yüzeyinden gaz" fikri taşınmalı, ama katı miktarı sınırlayıcı tepkene bağlanmalı. |
| Renk değişimi | Bütün beher 1,2 saniyede tek renge geçiyor | Sabit oranlı renk geçişi | İkisinde de yerel renk bulutu (döküm noktasından yayılma) yok. |
| Veri kaynağı | `obs` dizisi açık/kapalı bayrak gibi kullanılıyor | `REACTION_EFFECT_PROFILES`: tepkime başına nitel efekt profili | Profil yaklaşımı alınmalı ve miktar hesabına bağlanmalı. |

**Özet:** "Üç Yüzü'ndeki gibi" gerçekçilik büyük ölçüde **tepkime efektlerinde** (kabarcık motoru, çökelti yatağı, katı yüzeyi) bulunuyor; dökme akışı iki projede aynı. Bu planda Üç Yüzü'nün efekt motoru taşınıyor ve iki projenin de eksiği olan dökme fiziği ekleniyor.

---

## 2. Temel tasarım ilkesi: anlık stokiyometri

Bu sitede ikinci beher, birinci behere **kademeli** dökülüyor (`experiment.transfer`, 0'dan 1'e). Gerçekte gözlenen şey o anda kapta hangi maddenin fazla olduğuna bağlı. Bu yüzden efektler sabit "tepkime sonucu"ndan değil, **her karede ana beherdeki birikmiş miktarlardan** hesaplanmalı:

```
ana beherdeki miktar(t) = 1. beher (tamamı) + 2. beher × transfer(t)
→ sınırlayıcı tepken, oluşan ürün, artan iyonlar, faz (çökelti var/yok, kompleks, gaz)
```

Bunun kendiliğinden doğru davranışa yol açtığı örnekler:

| Durum | Dökme sırası | Anlık stokiyometrinin verdiği doğru gözlem |
|---|---|---|
| NH₃ → Cu²⁺ | Amonyak bakıra dökülüyor | Önce açık mavi Cu(OH)₂ çökeltisi. NH₃ 4 katı aşarsa çözünüp koyu maviye döner. 1:1'de çökelti kalır. |
| Cu²⁺ → NH₃ | Bakır amonyağa dökülüyor | İlk damlalarda NH₃ fazla olduğu için koyu mavi renk, Cu²⁺ arttıkça çökelti belirir. |
| HCl → Na₂CO₃(k) | Asit katıya dökülüyor | Karbonat fazla: H⁺ yalnızca HCO₃⁻ oluşturur, gaz yok denecek kadar az. |
| Na₂CO₃(k) → HCl | Katı aside dökülüyor | Asit fazla olduğu için ilk taneler köpürür. Asit bitince köpürme durur, kalan katı çözünür. |
| Ag⁺ → NH₃ / NH₃ → Ag⁺ | Her iki yön | Kahverengi Ag₂O ancak Ag⁺ fazlayken görülür. Berrak çözelti için NH₃ en az 2 kat olmalı. |

Bu motor önceki rapordaki (`bilimsel-dogruluk-miktar-denge-2026-11-28.md`, Bölüm 5) `stoichiometry()` önerisinin genişletilmiş hâlidir. Parçacık modeli, metinler, sıcaklık ve görsel efektler aynı hesaptan beslenir.

---

## 3. Gerçekçi dökme planı

### 3.1 Sıvı akışı
1. **Parabolik akış:** Düz silindir yerine, ağız ucundan başlayan ve yerçekimiyle eğilen bir eğri boyunca tüp (`TubeGeometry` + her karede güncellenen eğri). Çıkış hızı, eğim açısı ve kalan sıvı yüksekliğinden hesaplanır (Torricelli yaklaşımı: v ≈ √(2gh)).
2. **Akış hızına bağlı kalınlık:** Kesit alanı Q / v ile orantılı. Akış başlarken ince, tam eğimde kalın, biterken incelir.
3. **Düşerken incelme ve kopma:** Hızlanan akış düşerken incelir (kütle korunumu). Akış zayıflayınca Plateau–Rayleigh kararsızlığıyla damlalara bölünür. Son anda 3–6 damla ve ağız ucunda asılı kalan bir son damla oluşur.
4. **Malzeme:** Kenarları parlak, ortası saydam Fresnel kenar gölgelendiricisi (Üç Yüzü'nün kabarcık gölgelendiricisindeki kenar ve parlama mantığı). Akışın rengi kaynak çözeltiden alınır; Cu²⁺ için mavi tonlu olur.
5. **Çarpma noktası:**
   - Çarpma halkası ve kısa sıçrama damlacıkları (akış hızıyla orantılı, en fazla 12 tane).
   - Sıvıya sürüklenen hava kabarcıkları. Bunlar tepkime gazı **değil**, kısa ömürlüdür ve tepkimesiz çiftlerde de görülür.
   - Yüzeyde dışa yayılan, sönümlenen dalga halkaları.
6. **Ana beherde karışma:** Yoğunluk farkıyla akış izi (schlieren benzeri kırılma bozulması) ve renkli çözeltiler için döküm noktasından yayılan renk bulutu (bkz. 4.3).
7. **Seviye eşlemesi:** Ana beherdeki yükselme ve ikinci beherdeki azalma, aktarılan hacimle birebir eşleşir. Bu bağlantı zaten var, korunacak.

### 3.2 Katı dökme
1. **Ağızdan kayma:** Mevcut `powder-motion.js` yığın modeli korunur. Taneler ağız ucuna kayıp oradan **tek tek** kopar; eğim, durma açısını (≈ 35°) aşınca küçük çığlar hâlinde akış gelir.
2. **Balistik yörünge:** Her tane ağızdan yatay hız ve rastgele saçılımla çıkar, yerçekimiyle parabol çizer. Akış yayılır ve dalgalanır; düz bir çizgi değildir.
3. **Kuru yüzeye düşme:** Taneler zıplamadan yığılır. Ana beherde koni biçimli bir yığın oluşur ve durma açısını aşınca yayılır.
4. **Sıvıya düşme:**
   - Yüzeyde kısa bir saçılma; taneler sürtünmeyle yavaşlayarak batar (Stokes yaklaşımıyla nitel hız).
   - **Çözünen katılar** (NaHCO₃, Na₂CO₃): Batarken çevrelerinde kırılma bozulması oluşur ve taneler küçülür. Dipte kalan yığın zamanla erir. Tepkime yoksa da çözünür.
   - **Çözünmeyen katı** (CaCO₃): İnce kısım geçici bir bulanıklık yapar ve çöker, iri taneler dipte kalır. Tepkime yoksa hiç küçülmez.
5. **Toz bulutu yok:** Bu ölçekte görünür toz dumanı oluşmaz, bu yüzden eklenmez.

---

## 4. Madde etkileşimi efekt motoru

### 4.1 Gaz (Üç Yüzü `reaction-gas-effects.js` taşınır ve miktara bağlanır)
- **Doğum bölgesi:**
  - `mixing-zone`: Döküm noktasındaki karışma bölgesi; karışma ilerledikçe hacme yayılır.
  - `volume`: Hacme dağılmış; çözünmüş katalizörlü tepkimeler için.
  - `solid-surface`: Katı tanelerin yüzeyinden; CaCO₃ ve dökülen karbonat taneleri için.
  - `wall-nucleation`: Cam yüzeyinde yavaş büyüyen kabarcıklar; çok yavaş bozunmalar için.
- **Toplam miktar:** Kabarcık sayısı ve süresi, anlık stokiyometriden gelen **mmol gaz** değerinden türetilir (1 mmol ≈ 24 mL, 22 °C). Gazın bir kısmı önce çözeltide çözünür (CO₂ için 50 mL'de ≈ 1,5 mmol, O₂ için çok az), bu yüzden görünür kabarcık gecikir ve azalır.
- **Zaman profili:** Başla-sür-sön zarfı. Gaz üreten tepken bitince çıkış durur ve gözlem adımında kabarcıklar **son bulur**.
- **Kabarcık fiziği:** Boyut dağılımı, son hıza ivmelenme, yükseldikçe büyüme, yalpalama, birleşme, yüzeyde kubbe, patlama ve halka (Üç Yüzü'nde hazır).
- **Köpük yok:** Deterjan olmadığı için kalıcı köpük gösterilmez (Üç Yüzü'nün kararıyla aynı).

### 4.2 Çökelti (türüne göre görünüm)

| Tür | Örnek | Çekirdeklenme | Görünüm | Çökme hızı (nitel) | Tortu |
|---|---|---|---|---|---|
| **Pıhtılı (curdy)** | AgCl, AgI | Döküm noktasında anında, iplik ve bulut gibi | Opak, topaklanan beyaz/krem kümeler | Hızlı (≈ 1–2 dk) | Yoğun, ince |
| **Kristal pul** | PbI₂ | Anında, ince sarı bulut | Parlak altın sarısı, ışıkta yer yer parlayan pullar | Orta (birkaç dk) | Kompakt |
| **İğne kristali** | PbCl₂ | Kısa gecikmeyle (aşırı doygunluk düşük), kısmi | Beyaz ince iğneler | Orta | Az (Ksp dengesi) |
| **Jelatinsi** | Cu(OH)₂, Pb(OH)₂ | Anında, akış izini izleyen pelte | Yarı saydam, hacimli | Yavaş | Yüksek, gevşek |
| **İnce toz / süt bulanıklığı** | CaCO₃, PbCO₃, Ag₂CO₃, Ca(OH)₂ | Anında (Ca(OH)₂ için hafif) | Bütün hacmi saran süt beyazı bulanıklık | Yavaş (dakikalar) | İnce, yoğun |
| **Koyu ince** | Ag₂O, Ag(k) | Anında / yavaş | Kahverengi–gri koyu bulut | Orta | İnce, koyu |
| **Redoks çamuru** | CuI + I₂ | Anında | Önce kahverengi bulanık karışım; CuI kirli beyaz olarak çöker, üstte kahverengi çözelti kalır | Orta | Kirli beyaz |

- **Tortu miktarı:** Oluşan ürün mmol × molar hacim × tür hacim katsayısı (jelatinsi tortu en yüksek).
- **Ksp dengesi:** PbCl₂ ve Ca(OH)₂ gibi kısmi çökelmelerde çökelti miktarı denge hesabından gelir (önceki rapor, Bölüm 3b).
- **Üst sıvı:** Çökelti dibe indikçe üstteki çözelti berraklaşır. Rengi kalan iyonlardan gelir; örneğin artan Cu²⁺ mavi kalır.

### 4.3 Renk alanı
- **Yerel başlangıç:** Renk değişimi döküm noktasında yerel bir bulut olarak başlar, akış ve karışmayla yayılır (2–4 saniye). Bütün beher aynı anda renk değiştirmez.
- **Son renk:** Kalan türlerin karışımından hesaplanır:
  - Cu²⁺ (açık mavi)
  - [Cu(NH₃)₄]²⁺ (koyu mavi)
  - I₂/I₃⁻ (sarı–kahverengi, derişime göre)
  - [CuCl₄]²⁻ (yalnızca derişik Cl⁻ koşulunda yeşil)
- **Bulanıklık:** Çökelti, rengin üstüne ayrı bir saçılma katmanı olarak eklenir; renk ve bulanıklık ayrı parametrelerdir.

### 4.4 Katının tükenmesi ve kalması
- Katı kütlesi sınırlayıcı tepkene göre azalır.
- Örnek: CaCO₃ + HCl'de 0,75 g katı **kalır**; gaz da bu kalan katının yüzeyinden çıkar ve asit bitince durur.
- Örnek: HCl + NaHCO₃'te artan NaHCO₃ çözünerek kaybolur, ama bu tepkime değil çözünmedir: kabarcık üretmez.

### 4.5 Zaman ölçeği
Gerçekte dakikalar ya da saatler süren süreçler (çökme, yavaş bozunma, yüzey kaplanması) sahnede 10–30 saniyeye sıkıştırılır. Ekranda **"Zaman hızlandırıldı ×N"** etiketi gösterilir ve hızlandırma oranı her tepkimenin profilinde yazılır. Böylece öğrenciye yavaş süreç hızlı süreç gibi sunulmaz.

---

## 5. Tepkime bazında hedef gözlemler

Varsayılan koşul: 50 mL × 0,10 M çözelti; katılarda 1 g. İkinci beher birinciye dökülür. Gaz miktarları üst sınırdır; bir kısmı çözeltide kalır.

### 5.1 Gaz çıkışı olan tepkimeler

| Çift | Hedef görünüm | Gaz kaynağı ve miktarı | Diğer |
|---|---|---|---|
| HCl + NaHCO₃(k) | Dökülen tanelerin ve dipteki yığının çevresinde canlı köpürme. HCl bitince azalarak durur. | `solid-surface` + `mixing-zone`, CO₂ ≤ 5 mmol (≈ 120 mL) | Kalan katı sessizce çözünür. ΔT ≈ −1,3 °C. |
| CaCO₃(k) + HCl | Katı yüzeyinden sürekli, giderek azalan kabarcık. Ara sıra kalkan ince toz bulanıklığı. | `solid-surface`, CO₂ ≤ 2,5 mmol | **0,75 g katı dipte kalır.** |
| NaHCO₃ + Pb²⁺ | Beyaz süt bulanıklığı ve hafif, seyrek kabarcık | `mixing-zone`, CO₂ ≤ 5 mmol, büyük kısmı çözünür | Beyaz tortu. Artan HCO₃⁻. |
| NaHCO₃ + Ag⁺ | Soluk sarımsı-beyaz bulanıklık, çok hafif gaz | Az | Ag₂CO₃ ışıkta yavaşça koyulaşabilir. |
| NaHCO₃ + Cu²⁺ | Mavi-yeşil jelatinsi çökelti, orta düzeyde köpürme. Mavi renk solar. | `mixing-zone` | Artan HCO₃⁻. |
| Na₂CO₃(k) → HCl (katı aside) | İlk taneler köpürür, asit bitince durur. | `solid-surface`, ≤ 2,5 mmol | Sıraya bağlı (Bölüm 2). |
| HCl → Na₂CO₃(k) (asit katıya) | Taneler çözünür, gaz yok veya çok kısa ve yerel. | ≈ 0 | **Mevcut "şiddetli köpürme" yanlış.** |
| CaCl₂ + NaHCO₃(k) | Yavaş gelişen bulanıklık, seyrek kabarcık | `wall-nucleation`, zaman hızlandırmalı | Denge. |

### 5.2 Çökelti oluşan tepkimeler

| Çift | Hedef görünüm | Çökelti türü | Kalan (üst sıvı) |
|---|---|---|---|
| KI + Pb²⁺ | Anında parlak sarı bulut, birkaç saniyede pul pul çökme | Kristal pul | Pb²⁺ (renksiz) |
| AgNO₃ + KI | Anında krem-sarı pıhtılı bulut | Pıhtılı | – |
| AgNO₃ + HCl / CaCl₂ | Anında süt beyazı pıhtılar, hızlı topaklanıp çökme. İsteğe bağlı: ışıkta gri-mor koyulaşma | Pıhtılı | – / Cl⁻ |
| Cu²⁺ + KI | Anında çamur-kahve bulanıklık. Kirli beyaz CuI çöker, üstte yeşilimsi kahverengi çözelti kalır | Redoks çamuru | Cu²⁺ (mavi) + I₂ |
| HCl + Pb²⁺ | Kısa gecikmeyle beyaz iğneler, kısmi çökelme | İğne | Pb²⁺, Cl⁻ |
| CaCl₂ + Pb²⁺ | Beyaz iğneler, daha belirgin | İğne | Pb²⁺, Cl⁻ (az) |
| NaOH / NH₃ + Pb²⁺ | Beyaz pelte | Jelatinsi | Pb²⁺ |
| Na₂CO₃(k) + Pb²⁺ / Ca²⁺ / Ag⁺ | Çözünen tanelerin çevresinde beyaz (Ag⁺ için soluk sarı) bulut halkası, sonra hacme yayılan süt bulanıklığı | İnce toz | CO₃²⁻ |
| CaCl₂ + NaOH | Hafif süt bulanıklığı, yoğun çökelti değil | İnce toz (az) | Ca²⁺, OH⁻ |
| AgNO₃ + NaOH | Anında kahverengi bulut, orta hızda çökme | Koyu ince | – |
| Cu²⁺ + NaOH | Akış izini izleyen açık mavi pelte. Üst sıvı mavi kalır | Jelatinsi | **Cu²⁺** |
| Cu²⁺ + Na₂CO₃(k) | Mavi-yeşil çökelti, **gaz yok** | Jelatinsi / ince | CO₃²⁻ |
| AgNO₃ + CaCO₃(k) | Katı tanelerin yüzeyi zamanla soluk sarıya döner, gaz yok | Yüzey kaplaması (yavaş) | 0,75 g CaCO₃ |
| Cu²⁺ + CaCO₃(k) | Tanelerde mavi-yeşil kaplama, çözelti mavisi kısmen solar | Yüzey kaplaması (yavaş) | CaCO₃ |

### 5.3 Kompleksleşme (iki koşullu)

| Çift | Sınırlı NH₃ (varsayılan 1:1) | Fazla NH₃ (sanal koşul) |
|---|---|---|
| Cu²⁺ + NH₃ | Açık mavi toz-pelte çökelti, açık mavi üst sıvı | Çökelti çözünür, "mürekkep mavisi" berrak çözelti |
| Ag⁺ + NH₃ | Kahverengi Ag₂O çökeltisi kalır | Çökelti çözünür, berrak ve renksiz çözelti |
| Cu²⁺ + HCl | Görünür değişim yok, mavi kalır | Derişik HCl koşulunda yeşil-sarı renk |

### 5.4 Görünür değişim olmayanlar (gerçek koşulda)

| Çift | Hedef görünüm |
|---|---|
| HCl + NaOH, HCl + NH₃ | Yalnızca karışma izi. Termometrede +0,6 / +0,7 °C. Kabarcık, ses veya bulut yok. |
| NaHCO₃(k) + NaOH | Katı çözünür, başka değişim yok |
| H₂O₂ + KI | 0,05 M KI ile yarılanma süresi ≈ 20 dk. Cam yüzeyinde yavaş büyüyen tek tük O₂ kabarcığı ve çok soluk sarı ton (zaman hızlandırmalı). Mevcut hızlı köpürme ve 54,5 °C yanlış. |
| H₂O₂ + Cu²⁺, H₂O₂ + NaOH | Çok yavaş, seyrek kabarcık. Görünüm büyük ölçüde değişmez. |
| H₂O₂ + HCl, H₂O₂ + Ag⁺ (nötr) | Görünür değişim yok veya çok yavaş |
| 30 tepkimesiz çift | Çözünen katı: kırılma izi ve küçülen taneler. CaCO₃: çöken bulanıklık. Kuru + kuru: yığın. Tepkime efekti yok. |

---

## 6. Mimari

```
js/
  reaction-effects-data.js   tepkime başına profil (gaz kaynağı, çökelti türü, renk modeli, zaman ölçeği, kaynak URL)
  stoichiometry.js           anlık miktar → sınırlayıcı, ürün, artan, faz (rapordaki öneriyle ortak)
  effects/
    pour-stream.js           parabolik sıvı akışı, damla kopması, çarpma ve sıçrama
    powder-pour.js           tane yörüngesi, çarpma, sıvıda batma ve çözünme
    gas-emitter.js           Üç Yüzü reaction-gas-effects.js uyarlaması (ES modülü, three.module)
    precipitate.js           çekirdeklenme bulutu, tür morfolojisi, çökme, tortu yatağı
    color-field.js           yerel renk bulutu ve son renk karışımı
```

- `lab-scene.js` içindeki döngüsel `bubbles`, `flakes` ve `gasSurfaceRings` kaldırılır; yerlerine bu modüller gelir.
- `MebiChemistry.mixture()` yalnızca hacim ve rengi değil, anlık stokiyometri sonucunu da döndürür.
- **Performans bütçesi:**
  - En fazla 150 kabarcık, 120 çökelti tanesi, 200 düşen tane.
  - Hepsi `InstancedMesh` ve havuz kullanır; hareket saniyeye bağlıdır.
  - Mobilde sayılar yarıya iner. `prefers-reduced-motion` açıksa sabit son durum gösterilir.
- **Açıklama ve tekrar gösterimi:** Efektler `reactionProgress` ile deterministik (sabit tohumlu) çalışır. Böylece "Açıkla" adımındaki tekrar oynatma ile parçacık incelemesi aynı görüntüyü verir.

---

## 7. Uygulama aşamaları

| Aşama | İçerik | Bağımlılık | Doğrulama |
|---|---|---|---|
| **1** | `stoichiometry.js` (anlık miktar, Ksp ve kompleks dengesi) | – | 36 çift × iki dökme yönü × 0–1 aktarım için birim testleri |
| **2** | Gaz motorunun taşınması ve miktara bağlanması; döngüsel kabarcıkların kaldırılması | 1 | Gaz yoksa kabarcık yok; gaz bitince kabarcık sonlanıyor; Na₂CO₃ sıra testi |
| **3** | Çökelti modülü (7 tür), tortu miktarı, üst sıvı rengi | 1 | Tür–renk eşlemesi; Cu²⁺ + NaOH'ta mavi üst sıvı; tortu miktarı ürünle orantılı |
| **4** | Sıvı dökme fiziği (parabol, incelme, damla, çarpma, sürüklenen hava) | – (1–3'ten bağımsız) | Ekran görüntüsü karşılaştırması; düşük FPS'te tutarlılık |
| **5** | Katı dökme yörüngesi, sıvıda batma ve çözünme | 1 (çözünme miktarı için) | NaHCO₃ çözünür, CaCO₃ kalır; kuru + kuru yığın |
| **6** | Renk alanı ve kompleksleşme iki koşul seçici | 1, 3 | NH₃ sınırlı/fazla; Ag⁺ geçici çökelti |
| **7** | Zaman hızlandırma etiketi, mobil/azaltılmış hareket ve performans | 2–6 | Mobil FPS, tarayıcı testleri |

Aşama 4 diğerlerinden bağımsızdır; istenirse önce dökme görselleri iyileştirilebilir.

---

## 8. Uygulama durumu

### 8.1 Dosyalar
| Dosya | Görev |
|---|---|
| `js/stoichiometry.js` | Anlık miktar motoru: karışma ve çözünme gecikmesi, sınırlayıcı tepken, Ksp (PbCl₂, PbI₂, Ca(OH)₂), karbonatın iki basamağı, amin kompleksleri, gaz çözünürlüğü, çökme süresi, zaman hızlandırma oranı, renk karışımı |
| `js/pour-stream.js`, `js/powder-pour.js` | Sıvı ve katı dökme |
| `js/gas-emitter.js` | Üç Yüzü kabarcık motorunun uyarlaması; hız, motorun mmol/s gaz çıkışından gelir |
| `js/precipitate.js` | 7 tür çökelti, bulanıklık hacmi (yukarıdan berraklaşır), miktarla orantılı tortu |
| `js/color-field.js` | Döküm noktasından başlayan yerel renk bulutu |
| `scripts/verify-stoichiometry.cjs` | 132 sıralı çift ve beklenen miktarlar için test |

### 8.2 Miktar ve denge düzenlemeleri için kural
- Bütün miktar ve denge sayıları yalnızca `js/stoichiometry.js` içindedir: `PROFILES` tablosu ve dosyanın başındaki sabitler. Örnek: `GAS_SOLUBILITY`, `LOCAL_ESCAPE`, `SETTLE`, `BED_VOLUME`.
- Görsel modüller yalnızca motorun çıktısını okur.
- Bir düzenlemeden sonra `verify-stoichiometry.cjs` içindeki beklenen sayılar birlikte güncellenmelidir. Örnek: 0,75 g CaCO₃ kalması, Na₂CO₃ sıra testi.
- Gaz, çökelti ve rengin **var olup olmadığı** şimdilik tepkime kartındaki `obs` bayraklarından gelir. Böylece gözlem cevap anahtarıyla çelişki oluşmaz. Motor yalnızca miktarı, zamanlamayı ve dökme sırasının etkisini belirler.
- Kart ile gerçek 1:1 kimya ayrıştığında efekt, gözlenebilir en zayıf hâliyle gösterilir.

### 8.3 Kart ile 1:1 kimyanın ayrıştığı çiftler
Bu çiftler `MebiStoichiometry.discrepancies()` ile listelenir:

| Çift | Not |
|---|---|
| H₂O₂ + KI | Yarılanma ≈ 20 dk (×60 hızlandırılmış gösterilir). Kart hızlı köpürme ve 54,5 °C gösteriyor. |
| H₂O₂ + HCl | 0,10 M HCl ile Cl₂ çıkışı pratikte gözlenmez. Seyrek cam yüzeyi kabarcığı gösterilir. |
| H₂O₂ + Ag⁺, H₂O₂ + Cu²⁺ | Çok yavaş. Seyrek kabarcık gösterilir. |
| NaHCO₃ + Pb²⁺, Cu²⁺ + Na₂CO₃ | CO₂'nin büyük kısmı çözeltide kalır. |
| CaCl₂ + NaHCO₃ | Yavaş denge (×20). |
| HCl + Na₂CO₃ | Dökme sırası gaz miktarını değiştirir. Asit katıya dökülünce yalnızca yerel ve kısa köpürme olur. |
| Cu²⁺ + NH₃, Ag⁺ + NH₃, Cu²⁺ + HCl | Kart "fazla ligand / derişik HCl" koşulunu anlatır. Ayarlar panelindeki **Tepkime Koşulu (sanal)** seçicisi 1:1 gerçek koşulu da gösterir. Bu seçici yalnızca 3B efekti değiştirir; kart metinleri değişmez. |

### 8.4 Uygulanmayanlar
- Çözünen tanelerin ve yoğunluk farkının oluşturduğu ışık kırılması (schlieren). Ek bir kırılma geçişi gerektirdiği için performans bütçesine sığmadı. Yerine renk bulutu ve CaCO₃ ince toz bulanıklığı kullanıldı.
- Sıcaklıklar artık `stoichiometry.js` içindeki tek ısı modelinden (`thermal`, `REACTION_H`, `DISSOLUTION_H`) gelir. "Belirgin değişim" eşiği (|ΔT| ≥ 1,0 °C, termometre ±0,5 °C) `data.js` içindeki `TEMPERATURE` ayarındadır. Gaz, çökelti ve renk dışındaki kart metinleri miktar ve denge aşamasında ele alınacak.

---

## 9. Kaynaklar

- Tepkimenin Üç Yüzü: `js/scene3d/reaction-gas-effects.js`, `particle-system.js`, `TEPKIME-GAZ-PROFILLERI.md`
- [BU — Precipitation of silver chloride](https://people.bu.edu/straub/courses/demomaster/agclcloud.html), [Harvard — Precipitation of silver chloride](https://sciencedemonstrations.fas.harvard.edu/presentations/precipitation-silver-chloride): AgCl pıhtılı beyaz çökelti
- [RSC — The chemistry of silver](https://edu.rsc.org/resources/the-chemistry-of-silver/516.article): AgCl ve AgBr'nin ışıkta koyulaşması, AgI'nin daha kararlı olması
- [RSC — Golden rain](https://edu.rsc.org/exhibition-chemistry/golden-rain/2000048.article), [Compound Interest — Golden rain](https://www.compoundchem.com/2015/04/23/golden-rain/): PbI₂ altın sarısı pullar, sıcaklığa bağlı çözünürlük
- [Chemguide — Copper](https://chemguide.co.uk/inorganic/transition/copper.html), [Wikipedia — Copper compounds](https://en.wikipedia.org/wiki/Copper_compounds): Cu²⁺ + I⁻ → kirli beyaz CuI ve üstte kahverengi iyot
- [UOregon CIDER — copper ammonia](https://cider.uoregon.edu/node/394): toz görünümlü açık mavi Cu(OH)₂, fazla NH₃ ile koyu mavi kompleks
- [BU — Tollens test](https://people.bu.edu/straub/courses/demomaster/tollenstest.html), [Wikipedia — Tollens' reagent](https://en.wikipedia.org/wiki/Tollens%27_reagent): Ag₂O kahverengi çökelti, NH₃ fazlasında çözünme
- [UW — Bicarbonate fizz](https://chem.washington.edu/lecture-demos/bicarbonate-fizz): asit ve bikarbonatta karışma bölgesinden CO₂
- H₂O₂ + I⁻ hızı (k ≈ 0,0115 L·mol⁻¹·s⁻¹, 25 °C) ve karbonatın iki basamaklı protonlanması: standart genel kimya verisi
