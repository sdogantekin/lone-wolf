# Lone Wolf

**Oyna: https://lone-wolf.serkandogantekin.com**

Tarayıcıda çalışan, 2. Dünya Savaşı denizaltı simülasyonu. Three.js / WebGL2. Bütün modeller, dokular ve sesler kodla üretilir. Ticari olmayan bir hobi projesidir.

    npm install
    npm run dev        # http://localhost:5199
    npm test           # senaryo testleri (tarayıcısız)
    npm run build      # dist/ klasörü herhangi bir statik siteye konabilir

- `src/game`: simülasyon (`sim.js`), senaryolar, birleştirme. `src/gfx`: gökyüzü, okyanus, optik, boya, efektler. `src/models`: gemiler ve kıyılar. `src/audio`: ses. `src/ui`: göstergeler ve menü.
- `docs/CONTRACT.md`: modül sözleşmesi. `dev/*.html`: her asset için ayrı test sayfası.
- `tools/play.mjs`: başsız Chrome'da adım adım oynatıp ekran görüntüsü alır.

Uyarlanan shader'lar ve lisansları `src/game/credits.js` dosyasında ve oyunun Krediler sayfasında yazar. Bazıları CC BY-NC-SA 3.0 olduğundan oyun ticari kullanılamaz ve bu lisansın paylaşım koşulu geçerlidir.

`src/gfx/env.js` ve `src/gfx/post.js` bu lisanslı kodu içerir, yalnızca aynı lisansla (CC BY-NC-SA 3.0) paylaşılabilir.

Görüntü çözünürlüğü makinenin hızına göre kendiliğinden ayarlanır (%60 ile %100 arası). `node tools/perf.mjs convoy` kare maliyetini, `node tools/govtest.mjs` bu ayarı, `N=16 npm test` zorluk dengesini ölçer. `perf.mjs` için `npm run dev` açık olmalı.
