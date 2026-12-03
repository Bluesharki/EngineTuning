# Motorhangolás alapjai · Engine Tuning Basics

Animált, interaktív motorhangolás-tanfolyam kezdőknek, magyarul és angolul. 11 fejezet a négyütemű ciklustól a teljes ECU-hangolásig, a végén egy fékpados és úton vezethető gyakorlótérrel (Hangolópad).

Tisztán statikus oldal: nincs build-lépés, szerveroldali kód vagy npm-függőség. Bármelyik statikus tárhely kiszolgálja.

## Szerkezet

```
index.html          nyelvválasztó: a mentett vagy a böngésző nyelvére irányít (hu/ vagy en/)
hu/index.html       magyar tananyag
en/index.html       angol tananyag (ugyanazok az elemazonosítók, mint a magyarban)
css/style.css       közös stílus, világos és sötét téma
js/i18n.js          LANG, DEC (tizedesjel), T() fordítófüggvény, nyelvváltó
js/i18n/en.js       angol szótár (kulcs = a magyar forrásszöveg)
js/engine.js        motormodell (1–10. fejezet)
js/course.js        navigáció, kvízek, 1–10. fejezet animációi és grafikonjai
js/pad.js           Hangolópad (11. fejezet), saját motormodell-példánnyal egy IIFE-ben
tools/check-i18n.mjs  fordítás-ellenőrző
halado/hu/, halado/en/ haladó tanfolyam (1–17. fejezet és a bónusz)
js/advanced.js        haladó tanfolyam: navigáció, kvízek, fejezetek
js/model/spec.js      haladó tanfolyam: motorleírások (EngineSpec)
js/model/engine.js    haladó tanfolyam: stacionárius modell a leírásból
js/model/sim.js       haladó tanfolyam: időlépéses szimuláció és napló
js/model/ecu.js       haladó tanfolyam: VE-táblás ECU zárt hurokkal, tranziens kompenzációval
js/model/knock.js     hengerenkénti kopogás és kopogásszabályzó
js/model/ctrl.js      nyomatékalapú ECU (e-gáz), alapjárat-szabályzó, hidegindítási dúsítás
js/model/hw.js        injektorok (holtidő, rövid impulzus) és szívó-/kipufogó-rezonancia
js/model/maps.js      Hangolópad Pro: motoronkénti rossz alaptérképek, feladatok
js/model/dyno.js      fékpados mérések: zajos mérőműszer, teljes gázos futás, gyújtássöprés
js/padpro.js          Hangolópad Pro (17. fejezet): táblaszerkesztő, élő fékpad, vezetési kör, logelemző, saját CSV
js/log/gen.js         mintalog-generátor (vezetési ciklusok, beépített hibák)
js/log/analyze.js     logelemző: cellakorrekció, szűrők, CSV-beolvasás
halado/dev.html       fejlesztői próbapad az új modellhez (nincs belinkelve)
tools/check-model.mjs modell-ellenőrző
```

## Helyi futtatás

A `file://` megnyitás is működik, de egy helyi szerver jobban hasonlít az éles környezetre:

```sh
cd motorhangolas
python3 -m http.server 8000
# majd: http://localhost:8000/
```

## Hostolás

- **GitHub Pages:** töltsd fel a mappát egy repóba, majd Settings → Pages → Deploy from a branch → `main` / root.
- **Netlify / Cloudflare Pages:** húzd be a mappát (Netlify Drop), vagy kösd be a repót. Build command nincs, a publish directory a gyökér.
- **Vercel:** importáld a repót, Framework preset: Other, build command nélkül.

Minden hivatkozás relatív, így alkönyvtárba (pl. `example.com/motor/`) is telepíthető.

## Fordítás

A JS-ben minden látható szöveg `T("magyar szöveg {0}", érték)` formában szerepel. Magyar oldalon a `T()` a forrásszöveget adja vissza, angol oldalon a `js/i18n/en.js` szótárból fordít. A hosszabb tananyag-szövegek nyelvenként a `hu/index.html` és az `en/index.html` fájlban vannak.

Új vagy módosított szöveg után futtasd:

```sh
node tools/check-i18n.mjs
```

Kilistázza a szótárból hiányzó kulcsokat és a `{0}` helyőrzők eltéréseit.

A motormodell módosítása után futtasd:

```sh
node tools/check-model.mjs
```

Ellenőrzi, hogy az új modell stacionárius állapotban egyezik-e a régivel, és hogy az átmenetek (falfilm, szondakésés, melegedés, kopogás) a várt irányba mozognak-e.

**Új nyelv hozzáadása:** másold az `en/` mappát és a `js/i18n/en.js` fájlt (pl. `de/`, `de.js`), fordítsd le őket, a HTML-ben állítsd át a `lang` attribútumot és a szótár `<script>` útvonalát, majd vedd fel a nyelvet a nyelvváltóba és a gyökér `index.html` átirányításába.

## Adattárolás

A haladás, a kvízválaszok és a hangolt táblák a böngésző `localStorage`-ében vannak, eszközönként és böngészőnként külön. A két nyelv ugyanazt a haladást látja.

## Külső függőség

Csak a Google Fonts (Barlow Condensed, IBM Plex Sans, IBM Plex Mono). Ha nem tölt be, a böngésző rendszerbetűt használ. Teljesen offline működéshez a betűtípusok letölthetők és a `css/` mellé tehetők.

---

## English summary

A static, bilingual (Hungarian/English) interactive engine tuning course. No build step: serve the folder from any static host (GitHub Pages, Netlify, Cloudflare Pages, Vercel). Strings in JS go through `T()` with Hungarian source keys; English lives in `js/i18n/en.js`. Run `node tools/check-i18n.mjs` after changing text. The simulation is a simplified model for learning and must not be used to tune a real engine.
