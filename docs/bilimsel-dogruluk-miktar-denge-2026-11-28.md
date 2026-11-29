# Bilimsel doğruluk denetimi: miktar ve denge

**Tarih:** 28.11.2026
**Kapsam:** `js/data.js` içindeki 36 tepkime çifti ve bunları kullanan `js/particle-models.js` ile `js/explanation-model.js`
**Dayanak:** Öğretmenin "Bilimsel doğruluk: miktar ve denge" önerisi. Buna göre her deney koşula bağlı ele alınmalı, sınırlayıcı tepken, denge ve kalan iyonlar gösterilmeli.
**Durum:** Yalnızca rapor. Sitede hiçbir değişiklik yapılmadı.

---

## 0. Başlangıç miktarları (koddan)

| Tür | Miktar | Mol |
|---|---|---|
| Her çözelti | 50 mL × 0,10 M | **5,00 mmol** |
| NaHCO₃ (katı) | 1 g ÷ 84,01 | **11,90 mmol** |
| CaCO₃ (katı) | 1 g ÷ 100,09 | **9,99 mmol** |
| Na₂CO₃ (katı) | 1 g ÷ 105,99 | **9,43 mmol** |

İki çözelti karıştırıldığında oran her zaman **1 : 1 mol** olur. Toplam hacim 100 mL'dir. Katı + çözelti karışımında hacim 50 mL'dir.

---

## 1. Sistemik (tüm deneyleri etkileyen) hatalar

**G1. Metinler sınırlayıcı tepkeni yok sayıyor.**
`particle-models.js` aslında sınırlayıcıyı doğru hesaplıyor (`cycles = min(...)`). Ama `eq`, `macroProductsText`, `pedagogicalNote` ve `obs` alanları her deneyi tam dönüşüm gibi anlatıyor. 36 deneyin **23'ünde** tepkenlerden biri artıyor ve metinde bu hiç geçmiyor.
→ *Düzeltme:* Her tepkime için "sınırlayıcı / en çok ürün / artan" bilgisi aynı başlangıç miktarlarından hesaplanmalı ve metinlerde gösterilmeli.

**G2. "Artan tepken" rolü yok.**
`explanation-model.js` tepkimeye giren her türü yalnızca `reactant` olarak işaretliyor. Örneğin KI + Pb(NO₃)₂ deneyinde Pb²⁺ iyonlarının yarısı çözeltide kalıyor, ama model kartında bu görünmüyor. Yardım metni "artan tepkeni ayırt et" diyor, oysa arayüzde böyle bir kategori yok.
→ *Düzeltme:* `excess` (artan tepken) rolü eklenmeli. Seyirci iyon, artan tepken ve katalizör üç ayrı grupta gösterilmeli.

**G3. Denge bayrağı hiç kullanılmıyor.**
`particle-models.js` içindeki `equilibrium:true` bayrağı (H₂O₂+NaOH, HCl+Cu²⁺, NH₃+Ag⁺, NH₃+Cu²⁺) kodun hiçbir yerinde okunmuyor. Ayrıca `data.js` dosyasında Cu²⁺ + NH₃ denklemi "→" ile yazılmış, model ise denge olarak tanımlanmış.
→ *Düzeltme:* Denge tepkimelerinde "⇌" kullanılmalı. Denge sonunda kalan iyonlar (serbest Cu²⁺, Ag⁺, NH₃ vb.) görünür olmalı.

**G4. Sıcaklık değerleri miktardan bağımsız sabit sayılar.**
Yalnızca HCl+NaOH ve HCl+NaHCO₃ hesaplanıyor. Diğer değerler elle yazılmış ve 5 mmol ölçeğiyle uyuşmuyor. Kod, kuvvetli asit + kuvvetli baz için +0,7 °C hesaplarken HCl+NH₃ için **+14 °C** gösteriyor (bkz. Bölüm 4).
→ *Düzeltme:* Tüm sıcaklıklar `estimateCalorimetryFinalTemp` ile, sınırlayıcı tepken üzerinden hesaplanmalı.

**G5. Gözlem cevap anahtarı (`obs`) koşula bağlı değil.**
Öğrencinin gözlem seçimi `obs` dizisine göre değerlendiriliyor. Miktar yüzünden gerçekleşmeyen gözlemler (gaz, renk, "belirgin değişim yok") doğru cevap olarak kabul ediliyor.
→ *Düzeltme:* `obs` dizisi seçilen koşula (sınırlı / fazla) göre ayrı tanımlanmalı.

---

## 2. Kritik: kompleksleşme deneyleri (öğretmenin doğrudan işaret ettiği yer)

### 2.1 Cu(NO₃)₂ + NH₃ (`Cu(NO3)2|NH3`)
- **Gereken oran:** Cu²⁺ : NH₃ = 1 : 4. **Mevcut oran:** 5 : 5 mmol, yani 1 : 1.
- **En çok kompleks:** 1,25 mmol [Cu(NH₃)₄]²⁺. **Kalan Cu²⁺:** ≥ 3,75 mmol.
- **Hatalar:**
  1. `macroProductsText` "hiçbir çökelti oluşmaz, koyu safir" diyor. 1:1 oranda gerçekte açık mavi Cu(OH)₂ (bazik tuz) çökeltisi beklenir.
  2. `pedagogicalNote` "önce Cu(OH)₂ çöker" diyor ve gözlem metniyle **çelişiyor**.
  3. `obs: ['color']` alanında `precipitate` yok. Öğrenci doğru gözlemi (çökelti) seçerse yanlış sayılır.
  4. Denklem "→" ile yazılmış, denge olarak gösterilmemiş.
  5. Parçacık modeli 3 kompleks ve 9 serbest Cu²⁺ gösteriyor ama Cu(OH)₂ ara ürününü hiç göstermiyor.
- **Düzeltme:** İki sanal koşul olmalı:
  - **Sınırlı NH₃:** Cu²⁺ + 2NH₃ + 2H₂O → Cu(OH)₂↓ + 2NH₄⁺. Açık mavi çökelti oluşur, çözeltide Cu²⁺ kalır. `obs: ['precipitate']`
  - **Fazla NH₃ (≥ 4 kat, pratikte daha fazla):** Cu(OH)₂ + 4NH₃ ⇌ [Cu(NH₃)₄]²⁺ + 2OH⁻. Çökelti çözünür ve koyu mavi renk oluşur. `obs: ['precipitate','color']` (iki evre)
  - Fazla NH₃ koşulu seçilmedikçe koyu mavi son görünüm gösterilmemeli.

### 2.2 AgNO₃ + NH₃ (`AgNO3|NH3`)
- **Gereken oran:** Ag⁺ : NH₃ = 1 : 2. **Mevcut oran:** 1 : 1.
- **En çok kompleks:** 2,5 mmol [Ag(NH₃)₂]⁺. **Kalan Ag⁺:** 2,5 mmol.
- **Hatalar:**
  1. `obs: ['none']` ve "tamamen berrak ve renksiz kalır" ifadesi yanlış. Bu oranda kahverengi Ag₂O çökeltisi oluşur ve kalır.
  2. `pedagogicalNote` geçici Ag₂O evresini anlatıyor, ancak gözlem ve cevap anahtarı bunu yok sayıyor (**çelişki**).
  3. Parçacık modelinde 6 kompleks ve 6 serbest Ag⁺ var, Ag₂O hiç yok.
- **Düzeltme:**
  - **Sınırlı NH₃:** 2Ag⁺ + 2NH₃ + H₂O → Ag₂O↓ (kahverengi) + 2NH₄⁺. `obs: ['precipitate','color']`
  - **Fazla NH₃:** Ag₂O + 4NH₃ + H₂O ⇌ 2[Ag(NH₃)₂]⁺ + 2OH⁻. Çözelti berraklaşır.
  - Geçici çökelti ile berrak son hâl iki ayrı evre olarak gösterilmeli.

### 2.3 Cu(NO₃)₂ + HCl (`Cu(NO3)2|HCl`)
- **Gereken oran:** Cu²⁺ : Cl⁻ = 1 : 4. **Mevcut oran:** 1 : 1, karışım sonrası [Cl⁻] = 0,05 M.
- **Hata:** Bu derişimde [CuCl₄]²⁻ oluşumu ihmal edilebilir düzeydedir. Mavi renk değişmez. Buna rağmen `obs: ['color']` ve "maviden yeşile kayar" deniyor. Model `fraction:.6` ile yine de 1 adet [CuCl₄]²⁻ çiziyor. Kodda koşul notu var, fakat görünüm ve cevap anahtarı notu uygulamıyor.
- **Düzeltme:**
  - **0,10 M koşulu:** "Belirgin değişim yok", `obs: ['none']`. Çözeltide Cu²⁺ ve Cl⁻ ayrı ayrı kalır.
  - **Derişik HCl / yüksek Cl⁻ koşulu (isteğe bağlı):** Yeşil-sarı renk, denge "⇌" ile gösterilir. Bu koşulda maviye dönüşün (seyreltince geri dönme) de gösterilmesi önerilir.

---

## 3. Deney deney bulgular

Sütunlar: **Sınırlayıcı** tepken · **Ürün (en çok)** · **Artan** · **Hata** · **Düzeltme**.
Öncelik: 🔴 yanlış gözlem / yanlış cevap anahtarı · 🟠 eksik veya yanıltıcı metin · 🟢 küçük.

### 3a. Gözlem veya kavram hatası içerenler

| # | Çift | Sınırlayıcı · Ürün · Artan | Hata | Düzeltme |
|---|---|---|---|---|
| 🔴 1 | **HCl + Na₂CO₃** | HCl · HCO₃⁻ 5,0 mmol · CO₃²⁻ 4,43 mmol | Karbonat fazlada olduğu için H⁺ yalnızca CO₃²⁻ → HCO₃⁻ dönüşümünü yapar; **net CO₂ çıkışı yok denecek kadar azdır**. "Şiddetli köpürme" ve 38,5 °C yanlış. | Koşul 1 (asit sınırlı): CO₃²⁻ + H⁺ → HCO₃⁻, gaz yok veya çok az. Koşul 2 (asit fazlası, ≥ 2 kat): CO₃²⁻ + 2H⁺ → CO₂↑ + H₂O. Sıcaklık ≈ +1,5 °C. |
| 🔴 2 | **CaCO₃ + HCl** | HCl · CO₂ 2,5 mmol · **CaCO₃ 7,5 mmol (0,75 g) katı kalır** | "Kireçtaşı cızırdayarak erir" metni katının tamamen bittiğini ima ediyor. 33,5 °C yanlış (beklenen ≈ +0,2 °C). | Gaz çıkışı durduktan sonra dipte katı kaldığı gösterilmeli. Sıcaklık hesaplanmalı ve `obs` alanından `temp` çıkarılmalı. |
| 🔴 3 | **Cu(NO₃)₂ + Na₂CO₃** | Cu²⁺ · Cu₂CO₃(OH)₂ 2,5 mmol · CO₃²⁻ 4,43 mmol | Karbonat fazlası CO₂'yi HCO₃⁻ olarak tutar, gaz çıkışı beklenmez. `obs` içindeki `gas` yanlış. | Denklem: 2Cu²⁺ + 3CO₃²⁻ + H₂O → Cu₂CO₃(OH)₂↓ + 2HCO₃⁻. `obs: ['precipitate','color']`. |
| 🔴 4 | **H₂O₂ + HCl** | HCl · Cl₂ ≤ 2,5 mmol · H₂O₂ 2,5 mmol | 0,10 M HCl ve 0,10 M H₂O₂ ile Cl₂ çıkışı pratikte gözlenmez (kinetik olarak çok yavaştır). Ayrıca zehirli gaz yanlış bir algı yaratıyor. | Bu koşulda "E: belirgin tepkime gözlenmez" olmalı. Cl₂ yalnızca derişik HCl koşuluna ait bir not olarak kalmalı. |
| 🔴 5 | **AgNO₃ + H₂O₂** | Ag⁺ · Ag 5,0 mmol, O₂ 2,5 mmol · H₂O₂ 2,5 mmol | Nötr ve asidik ortamda Ag⁺'nın H₂O₂ ile indirgenmesi çok yavaştır ve oluşan H⁺ tepkimeyi kendiliğinden durdurur. Ag⁺ indirgenmesi esasen bazik ortamda (Ag₂O + H₂O₂) gerçekleşir. | Koşula bağlanmalı: nötr ortamda "belirgin değişim yok / çok yavaş". Bazik ortamda Ag₂O + H₂O₂ → 2Ag + O₂ + H₂O. Artan H₂O₂ belirtilmeli. |
| 🔴 6 | **CaCl₂ + NaHCO₃** | Ca²⁺ · CaCO₃ ≤ 5,0 mmol · HCO₃⁻ 1,9 mmol | Tepkime 2HCO₃⁻ ⇌ CO₃²⁻ + CO₂ + H₂O dengesine bağlı. Seyreltik ortamda anında yoğun çökelti oluşmaz; zamanla bulanıklık ve az gaz görülür. | "⇌" ile denge olarak yazılmalı. Gözlem "yavaş bulanıklık" olmalı, artan HCO₃⁻ gösterilmeli. |
| 🔴 7 | **H₂O₂ + KI** | Katalitik · O₂ 2,5 mmol · I⁻ değişmez | 0,10 M (≈ %0,34) H₂O₂ ile **54,5 °C imkânsız**; beklenen ≈ +1,2 °C. `temp` "belirgin" sayılamaz. | Sıcaklık hesaplanmalı. Yüksek ısınma ancak derişik H₂O₂ (ör. %30) koşulunda gösterilmeli. |
| 🔴 8 | **HCl + NH₃** | Tam (1:1) · NH₄⁺ 5,0 mmol · – | 36,0 °C (+14 °C) yanlış. Aynı ölçekte HCl + NaOH için kod +0,7 °C hesaplıyor; zayıf bazın daha fazla ısıtması **iç çelişki**. | Hesap: ΔH ≈ −52 kJ/mol → ≈ 22,6 °C. |
| 🔴 9 | **Cu(NO₃)₂ + NH₃** | Bölüm 2.1 | Bölüm 2.1 | Bölüm 2.1 |
| 🔴 10 | **AgNO₃ + NH₃** | Bölüm 2.2 | Bölüm 2.2 | Bölüm 2.2 |
| 🔴 11 | **Cu(NO₃)₂ + HCl** | Bölüm 2.3 | Bölüm 2.3 | Bölüm 2.3 |

### 3b. Sınırlayıcı tepken ve kalan iyonlar eksik (metin tam dönüşüm anlatıyor)

| # | Çift | Sınırlayıcı | En çok ürün | Artan (gösterilmeli) | Not |
|---|---|---|---|---|---|
| 🟠 12 | KI + Pb(NO₃)₂ | I⁻ | PbI₂ 2,5 mmol | **Pb²⁺ 2,5 mmol** | 2:1 oran gerekir; Pb²⁺ iyonlarının yarısı kalır. |
| 🟠 13 | Cu(NO₃)₂ + KI | I⁻ | CuI 2,5 mmol + I₂ 1,25 mmol | **Cu²⁺ 2,5 mmol** | Artan Cu²⁺ mavisi ile I₂ kahvesi karışır. Fazla I⁻ olmadığı için I₃⁻ oluşmaz; I₂ çözünürlüğü sınırlıdır. |
| 🟠 14 | Cu(NO₃)₂ + NaOH | OH⁻ | Cu(OH)₂ 2,5 mmol | **Cu²⁺ 2,5 mmol** | "Berrak sıvı tümüyle jele dönüşür" yanlış. Üstte mavi çözelti kalır. |
| 🟠 15 | NaOH + Pb(NO₃)₂ | OH⁻ | Pb(OH)₂ 2,5 mmol | Pb²⁺ 2,5 mmol | Fazla NaOH koşulunda çökelti [Pb(OH)₄]²⁻ olarak çözünür (isteğe bağlı ikinci koşul). |
| 🟠 16 | NH₃ + Pb(NO₃)₂ | NH₃ | Pb(OH)₂ 2,5 mmol | Pb²⁺ 2,5 mmol | – |
| 🟠 17 | HCl + Pb(NO₃)₂ | Cl⁻ | PbCl₂ ≤ 2,5 mmol; **Ksp dengesiyle ≈ 1,4 mmol** | Pb²⁺ ≈ 3,6 · Cl⁻ ≈ 2,2 mmol | PbCl₂ kısmen çözünür (Ksp ≈ 1,7·10⁻⁵). Kısmi çökelme dengesi gösterilmeli. Modeldeki `fraction .65` hesapla (≈ 0,56) yakın ama hesaptan türetilmeli. |
| 🟠 18 | CaCl₂ + Pb(NO₃)₂ | Tam (Cl⁻ 10 : Pb²⁺ 5) | PbCl₂ ≤ 5,0; **dengede ≈ 3,4 mmol** | Pb²⁺ ≈ 1,6 · Cl⁻ ≈ 3,2 mmol | Ksp dengesi. `fraction .65` ≈ hesap (0,68). |
| 🟠 19 | CaCl₂ + NaOH | OH⁻ | Ca(OH)₂ ≤ 2,5; **dengede ≈ 1,8 mmol** | Ca²⁺ ≈ 3,2 · OH⁻ ≈ 1,4 mmol | Ksp ≈ 5,5·10⁻⁶. Hafif bulanıklık olarak gösterilmeli, "belirgin çökelti" denmemeli. |
| 🟠 20 | AgNO₃ + CaCl₂ | Ag⁺ | AgCl 5,0 mmol | Cl⁻ 5,0 mmol | – |
| 🟠 21 | HCl + NaHCO₃ | H⁺ | CO₂ 5,0 mmol | NaHCO₃ 6,9 mmol (0,58 g, çözünür) | Çözelti hafif bazik kalır. |
| 🟠 22 | NaHCO₃ + NaOH | OH⁻ | CO₃²⁻ 5,0 mmol | HCO₃⁻ 6,9 mmol | Son çözelti HCO₃⁻/CO₃²⁻ tamponudur. 25,5 °C yanlış: nötrleşme ısısı ile NaHCO₃ çözünme soğuması birbirini yaklaşık götürür (≈ 0 °C). `obs: ['temp']` yerine `['none']` önerilir. |
| 🟠 23 | AgNO₃ + NaHCO₃ | Ag⁺ | Ag₂CO₃ 2,5 mmol | HCO₃⁻ 6,9 mmol | – |
| 🟠 24 | Cu(NO₃)₂ + NaHCO₃ | Cu²⁺ | Cu₂CO₃(OH)₂ 2,5 mmol | HCO₃⁻ 1,9 mmol | "Anında yoğun köpürme" abartılı; hafif gaz yeterli. |
| 🟠 25 | NaHCO₃ + Pb(NO₃)₂ | Pb²⁺ | PbCO₃ 5,0 mmol | HCO₃⁻ 1,9 mmol | – |
| 🟠 26 | Na₂CO₃ + Pb(NO₃)₂ | Pb²⁺ | PbCO₃ 5,0 mmol | CO₃²⁻ 4,43 mmol | – |
| 🟠 27 | CaCl₂ + Na₂CO₃ | Ca²⁺ | CaCO₃ 5,0 mmol | CO₃²⁻ 4,43 mmol | – |
| 🟠 28 | AgNO₃ + Na₂CO₃ | Ag⁺ | Ag₂CO₃ 2,5 mmol | CO₃²⁻ 6,93 mmol | – |
| 🟠 29 | AgNO₃ + CaCO₃ | Ag⁺ | Ag₂CO₃ ≤ 2,5 mmol | CaCO₃ 7,5 mmol (katı) | Termodinamik olarak uygun (K ≈ 400), ama yüzey kaplanması nedeniyle yavaş ve kısmi. "Yüzey dengesi" diye anlatılmalı. |
| 🟠 30 | CaCO₃ + Cu(NO₃)₂ | Cu²⁺ | Cu₂CO₃(OH)₂ 2,5 mmol | CaCO₃ 5,0 mmol (katı) | Katı karbonat fazlası CO₂'yi büyük ölçüde tutar; "hafif kabarcık" iddiası zayıf. Yavaş yüzey tepkimesi. |
| 🟠 31 | H₂O₂ + NaOH | Denge | HO₂⁻ ≈ 3,75 mmol (%75) | H₂O₂ ≈ 1,25 · OH⁻ ≈ 1,25 mmol | `fraction .75` hesapla **uyumlu** (K = Ka/Kw ≈ 250). Ancak 27,5 °C yanlış (beklenen < 1 °C). Bazik ortam H₂O₂'yi yavaşça bozar ve az O₂ çıkar; bu not eklenmeli. |
| 🟠 32 | Cu(NO₃)₂ + H₂O₂ | Katalitik | O₂ ≤ 2,5 mmol | Cu²⁺ değişmez | Nötr pH'ta Cu²⁺ katalizi yavaştır, az kabarcık çıkar. 28,0 °C yanlış (beklenen ≤ +1,2 °C). |

### 3c. Doğru veya yalnız küçük düzeltme gerekenler

| # | Çift | Durum |
|---|---|---|
| 🟢 33 | HCl + NaOH | Oran tam 1:1, sıcaklık hesaplanıyor (≈ 22,7 °C). Doğru. |
| 🟢 34 | AgNO₃ + HCl | Oran tam 1:1. Doğru. |
| 🟢 35 | AgNO₃ + KI | Oran tam 1:1. Doğru. |
| 🟢 36 | AgNO₃ + NaOH | Oran tam (2:2). 26,5 °C yanlış; beklenen ≈ +0,4 °C. |

---

## 4. Sıcaklık değerleri: koddaki değer ve miktara göre beklenen

Varsayım: 4,18 J/g·K, 1 g/mL, ısı kaybı yok (kodun HCl+NaOH için kullandığı model).

| Çift | Koddaki son sıcaklık | Beklenen (yaklaşık) | Gerekçe |
|---|---|---|---|
| H₂O₂ + KI | 54,5 °C | **≈ 23,2 °C** | 5 mmol × 98 kJ/mol ÷ 418 J/K |
| HCl + Na₂CO₃ | 38,5 °C | **≈ 23,6 °C** | HCO₃⁻ oluşumu + Na₂CO₃ çözünme ısısı |
| HCl + NH₃ | 36,0 °C | **≈ 22,6 °C** | 5 mmol × 52 kJ/mol |
| CaCO₃ + HCl | 33,5 °C | **≈ 22,2 °C** | 2,5 mmol × 15 kJ/mol ÷ 209 J/K |
| Cu²⁺ + H₂O₂ | 28,0 °C | **≤ 23,2 °C** | Tam bozunma varsayımıyla üst sınır |
| H₂O₂ + NaOH | 27,5 °C | **< 23 °C** | Kısmi denge, küçük entalpi |
| AgNO₃ + NaOH | 26,5 °C | **≈ 22,4 °C** | ≈ −34 kJ/mol Ag⁺ |
| NaHCO₃ + NaOH | 25,5 °C | **≈ 22 °C** | Nötrleşme ısısı ≈ çözünme soğuması |
| Ag⁺ + H₂O₂, Cu²⁺ + NH₃, Cu²⁺ + KI vb. | 24,5–25,0 °C | ≈ 22–22,5 °C | Küçük etkiler |

**Sonuç:** 0,10 M ölçeğinde hiçbir deneyde sıcaklık 2 °C'den fazla değişmez. `obs` içindeki `temp` gözlemi ya kaldırılmalı ya da "küçük artış/azalış (termometreyle)" olarak yeniden tanımlanmalı. Bunun alternatifi, sıcaklığın belirgin olduğu ayrı bir "derişik koşul" sunmaktır.

---

## 5. Önerilen düzeltme yaklaşımı (uygulanmadı)

1. **Tek kaynak hesap:** `data.js` dosyasına `stoichiometry(pair, condition)` fonksiyonu eklenmeli. Bu fonksiyon sınırlayıcıyı, en çok ürünü, artanları ve (Ksp/K verilen yerlerde) denge miktarını döndürmeli. Parçacık modeli, metinler ve sıcaklık aynı sonuçtan beslenmeli.
2. **Koşul seçici:** Koşula duyarlı deneylerde (NH₃ + Cu²⁺/Ag⁺, HCl + Na₂CO₃, HCl + Cu²⁺, H₂O₂ + HCl/Ag⁺, NaOH + Pb²⁺) "sınırlı" ve "fazla" olmak üzere iki sanal örnek sunulmalı. Varsayılan koşul her zaman koddaki gerçek 1:1 miktar olmalı.
3. **İki evreli gözlem:** Geçici çökelti ve son hâl ayrı adımlarda gözlenmeli. `obs` dizisi koşul ve evre bazında tanımlanmalı.
4. **Model kartı:** "Seyirci", "artan tepken" ve "katalizör" ayrı gruplarda gösterilmeli. Denge tepkimelerinde "⇌" kullanılmalı ve kalan iyonlar gösterilmeli.
5. **Sıcaklık:** Elle yazılmış `tempFinal` değerleri kaldırılmalı; hepsi entalpi × sınırlayıcı mol ÷ ısı kapasitesi formülüyle hesaplanmalı.
6. **Görsel 2 tarzı kart:** Her deneyde "Başlangıç koşulu (mmol, oran, en çok ürün)" ile "Öğretim modeli (gereken oran)" yan yana gösterilmeli.

### Öncelik sırası
1. Bölüm 2'deki kompleksleşme deneyleri (öğretmenin doğrudan tespiti)
2. Bölüm 3a'daki 🔴 gözlem ve cevap anahtarı hataları
3. Sıcaklıkların hesaplanması (Bölüm 4)
4. Bölüm 3b'deki artan tepken metinleri ve model kartı rolü

---

## 6. Ek inceleme: HCl + NaHCO₃ (sıcaklık ve enerji düzeltmesi sonrası)

**Dayanak:** Öğretmenin "Bilimsel doğruluk: sıcaklık ve enerji" tespiti (önceki değer 22,0 → 36,5 °C idi ve ısı ürünlere eklenmişti). Düzeltme Codex ile yapıldı. Henüz commit edilmedi.

### 6.1 Doğru uygulananlar
- `eq` ve `products` alanlarından "Isı" çıkarılmış.
- Son sıcaklık hesaplanıyor: 5 mmol × 28 kJ/mol ÷ (50 mL × 4,18 J/g·K) → ΔT ≈ −0,7 °C, yani **21,3 °C**. `hasTempRise: false`, `temperatureEstimated: true`.
- `macroProductsText` öğretmenin önerdiği cümleyle birebir aynı. `pedagogicalNote` endotermik süreci anlatıyor.
- Termometre 21,3 °C'ye iniyor. Kartta "Son (tahmini)" yazıyor. Tahmin ve gözlem adımında "sıcaklık düşmesi" doğru kabul ediliyor. Isınma animasyonu kapalı.
- `scripts/verify-experiment.cjs` 132 çiftin hepsinde geçiyor.

### 6.2 Kalan eksikler

| # | Öncelik | Tespit | Düzeltme |
|---|---|---|---|
| 1 | 🟠 | **Hesap yalnızca tepkimeye giren 5 mmol'ü içeriyor.** Artan 6,9 mmol NaHCO₃ da 50 mL suda tamamen çözünüyor (çözünürlük ≈ 96 g/L) ve bu çözünme endotermik (ΔH_çöz ≈ +19 kJ/mol). Ek soğuma: 6,9 mmol × 19 kJ/mol ÷ 209 J/K ≈ **−0,6 °C**. | Toplam ΔT ≈ −1,3 °C, yani son sıcaklık **≈ 20,7 °C**. `estimateCalorimetryFinalTemp` fonksiyonuna artan katının çözünme ısısı eklenmeli. Bu, öğretmenin "uygun ısı hesabı" isteğini tam karşılar. |
| 2 | 🟠 | **Net iyon denkleminde hal gösterimi hatalı.** `HCO₃⁻(katı) + H⁺(suda)` yazılmış; bir iyon "katı" olarak yazılamaz. | **Düzeltilmiş öneri:** NaHCO₃ suda çözünen bir tuzdur (1 g, 50 mL suda tamamen çözünür) ve parçacık modeli de önce çözünmeyi gösteriyor. Bu yüzden doğru yazım `HCO₃⁻(suda) + H⁺(suda) → CO₂(gaz)↑ + H₂O(sıvı)` olur ve Na⁺ seyirci olarak kalır. Bu yazım NaHCO₃ + Pb²⁺/Ca²⁺ deneyleriyle de tutarlıdır. (İlk öneri olan `NaHCO₃(katı)` yazımı yalnızca CaCO₃ gibi çözünmeyen katılar için uygundur.) Aynı düzeltme NaHCO₃ + NaOH (`HCO₃⁻(suda)`) ve HCl + Na₂CO₃ (`CO₃²⁻(suda)`) deneylerinde de yapılmalı. |
| 3 | 🟢 | **"İdeal model" notu eksik.** HCl + NaOH deneyinde `temperatureModelNote: 'Isı kaybı ihmal edilmiştir'` ve "ΔT ≈ … (ideal model)" etiketi görünüyor. Bu deneyde tahmini sıcaklık gösterildiği halde not tanımlı değil. | `temperatureModelNote` alanı eklenmeli (ör. "Isı kaybı ihmal edilmiştir; artan katının çözünmesi dahil"). |
| 4 | 🟢 | **Artan tepken söylenmiyor.** HCl sınırlayıcı tepken. Yaklaşık 6,9 mmol (0,58 g) NaHCO₃ çözeltide kalıyor ve çözelti hafif bazik oluyor. Metinlerde bu geçmiyor (Bölüm 1, G1 ile aynı sorun). | Gözlem ve açıklama metnine şu eklenmeli: "Asit tükenince fazla NaHCO₃ çözeltide kalır; gaz çıkışı durur." Model kartında Na⁺/HCO₃⁻ "artan tepken" olarak gösterilmeli (G2). |

### 6.3 Uygulama durumu (28.11.2026)
Bu dört eksiğin hepsi `js/data.js` dosyasında düzeltildi:
1. `estimateCalorimetryFinalTemp` fonksiyonuna artan katının çözünme ısısı eklendi (isteğe bağlı parametre). HCl + NaHCO₃ için son sıcaklık **20,7 °C**, ΔT ≈ −1,3 °C.
2. Üç deneyin net iyon denkleminde `(katı)` yazılan iyonlar `(suda)` olarak düzeltildi.
3. `temperatureModelNote: 'Isı kaybı ihmal edilmiştir'` eklendi. Kartta "ΔT ≈ -1,3 °C (ideal model)" etiketi görünüyor.
4. Gözlem metnine ve açıklamaya artan NaHCO₃ bilgisi eklendi. `scenarioNote` çözünme entalpisini de belirtiyor.

Doğrulama: `scripts/verify-experiment.cjs` güncellendi (20,7 °C, model notu, `(katı)` iyon yazımı kontrolü) ve geçiyor. Henüz commit edilmedi.

**Not:** Hesaplanan ΔT değerleri (−0,7 °C ya da −1,3 °C) küçük ama termometreyle ölçülebilir. Bu değerler HCl + NaOH için hesaplanan +0,7 °C ile aynı ölçekte olduğu için tutarlıdır.

---

*Kaynak değerler: Ksp(PbCl₂) ≈ 1,7·10⁻⁵, Ksp(Ca(OH)₂) ≈ 5,5·10⁻⁶, Ksp(CaCO₃) ≈ 3,4·10⁻⁹, Ksp(Ag₂CO₃) ≈ 8,5·10⁻¹², pKa(H₂O₂) ≈ 11,6; standart oluşum entalpileri (25 °C). Denge hesapları aktivite katsayısı ihmal edilerek yapılmış yaklaşık değerlerdir.*
