# Strona główna kazeapp.pl: skąd co się bierze

- `teksty.py`: wszystkie teksty w 5 językach (pl, en, cs, sk, de). `szablon.html`: układ strony.
- Po każdej zmianie: `python3 _src/zbuduj.py`. Skrypt składa `index.html` i `js/teksty.js` i podbija `?v=` (GitHub Pages trzyma pliki w pamięci).
- `css/strona.css`, `js/strona.js` (przewijanie, ekipa, zbiórka, film, pora roku, zapis), `js/gora.js` (silnik 3D, czyste WebGL2). Ręcznie.
- Podstrony (`prywatnosc.html`, `pomoc/`, `dane/`, `aplikacja/`) dalej korzystają z `css/site.css`.

## Góra (Blender 5.3, `pip install bpy`)
Dane: `kaze-app/tests/fixtures/wow-szczyrk.json` (trasy, wyciągi, wysokości) i `osm-rower.json` (Otik, Bestyja, Skrzyczne), ODbL.
1. `teren.py` (rzeźba; `gcc -O3 erode.c -o erode -lm`), 2. `dane.py` (stoki, las, domy, lampy), 3. `scena.py swiatlo 2048 32 ABCDSL` (sześć map światła z Cycles, ok. 25 min na 2 rdzeniach),
4. `widok.c` (widoczność słońc dla drzew), 5. `eksport.py` (pliki w `gora/`). Kadry: `kadr.py`, telefony w śniegu: `telefony.py` + `zloz.py` (ekrany z podglądu aplikacji), znak w śniegu: `znak.py`.
Po zmianie map światła przepisz „skale” z `eksport.py` do `api.sc` w `js/gora.js`.

## Test bez karty graficznej
`/?kadr` zatrzymuje pętlę i daje `window.__kaze` (step, full, set), więc każdą scenę da się sfotografować klatka po klatce.
