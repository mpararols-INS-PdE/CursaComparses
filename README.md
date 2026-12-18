# La cursa de les comparses

Web estàtica en català per projectar durant la reunió de festa major. Les comparses que vénen a la reunió fan la volta a la plaça major segons el temps de paraula acumulat de cadascuna. Funciona sense internet i no té servidor d’aplicació, comptes ni dependències de JavaScript.

## Fer-la servir en qualsevol ordinador, sense instal·lar res

Hi ha tres maneres, de la més còmoda a la més tècnica:

1. **La web publicada**: https://mpararols-ins-pde.github.io/CursaComparses/. Funciona a qualsevol navegador modern i, si s’obre un cop amb connexió, també sense internet (vegeu més avall).
2. **Un sol fitxer HTML**: https://mpararols-ins-pde.github.io/CursaComparses/cursa-comparses.html. Desa’l a l’ordinador (clic dret → *Desa la pàgina com a…*, o `Ctrl/Cmd + S`, format *només HTML*), copia’l en un llapis USB si cal, i obre’l amb doble clic. Porta a dins el codi, els estils, les fonts, el logo i les figures, així que no necessita servidor, Python ni connexió. Va bé a Windows, Mac i Linux, amb Chrome, Edge, Firefox o Safari.
3. **Des del codi**, amb el servidor local de Python (secció següent). Només cal per treballar en el projecte.

Els temps i la configuració es desen al navegador, separats per a cada manera d’obrir-la: el que es fa a la web publicada no surt al fitxer HTML i al revés. Per passar la configuració d’una a l’altra, fes servir **Exporta / Importa**.

Amb el fitxer HTML, el service worker no s’activa (no cal, perquè ja ho porta tot a dins) i, en alguns navegadors, sobretot Safari, les figures pujades des de la configuració poden no quedar desades en tancar. Les del projecte hi són sempre.

### Generar el fitxer HTML

El workflow de GitHub Pages el genera sol a cada publicació. Per fer-lo a mà, amb Node.js 22 o posterior:

```sh
npm run un-sol-fitxer
```

Queda a `_site/cursa-comparses.html`. L’script és a `tools/un-sol-fitxer.mjs`: ajunta els mòduls en un únic script i incrusta els estils, les fonts i les imatges. No cal tocar-lo per afegir figures: agafa totes les de `assets/comparses/`.

## Obrir en local per desenvolupar

Cal Python 3 per al servidor local:

```sh
npm run dev
```

Obre http://localhost:5173. També pots executar directament `python3 -m http.server 5173 --bind 127.0.0.1`. Cal servir la pàgina per HTTP perquè utilitza mòduls de JavaScript.

## Fer servir la cursa

Cada fila de la llista és alhora el botó de la seva comparsa. Es pot fer tot amb el ratolí, però durant la reunió és més còmode el teclat:

| Tecla | Què fa |
| --- | --- |
| `1` … `9`, `0` | Dona la paraula a les deu primeres comparses presents |
| `Q` … `P`, `A` … `L`, `Z` … `M` | Dona la paraula a les següents, fila per fila (sense la `F`) |
| `Espai` | Pausa el torn i, si ja està en pausa, el reprèn |
| `Retrocés` o `Cmd/Ctrl + Z` | Desfà l’últim canvi |
| `F` | Pantalla completa |

- La tecla de cada comparsa surt al costat del seu nom, a la llista. Prémer la comparsa que ja té la paraula també la posa en pausa.
- Les dreceres funcionen sempre, encara que s’hagi clicat abans un altre botó.
- **Desfés** serveix per corregir una comparsa premuda per error: el temps que hagi passat torna a qui parlava abans. També desfà un reinici, mentre no es tanqui la pàgina.
- Les comparses fan el ball de passada: una volta a la plaça major. Cada volta val 2 minuts de paraula, o els que es triïn a la configuració. Quan una comparsa en completa una, en comença una altra i la llista mostra quantes en porta. Les que encara no han parlat esperen en fila abans de la sortida.
- **El tema que es tracta**: clica el text del mig de la plaça, escriu-lo i prem Retorn (Esc per deixar-ho com estava). A sota surt el temps de paraula d’aquest tema, que torna a zero quan el tema canvia.
- Mentre la pàgina és visible, la pantalla no s’apaga (Wake Lock). La barra inferior indica si el navegador ho permet.

Els temps es desen al navegador cada segon. En tornar a obrir la pàgina, la cursa es recupera **en pausa**: el temps amb la pàgina tancada no compta. Fes servir una sola pestanya per controlar la reunió.

Si cal connectar un comandament o una botonera USB, n’hi ha prou que enviï aquestes mateixes tecles.

## Configurar la reunió

L’engranatge de la capçalera obre la pàgina de configuració. Els canvis s’apliquen a l’instant i es desen sols en aquest navegador; la cursa no s’atura mentre s’hi treballa.

- **Assisteix**: desmarca les comparses que no vénen. No surten ni a la plaça ni a la llista, i les tecles es tornen a repartir per ordre entre les que hi són.
- **Figura**: clica-la per pujar-ne una de nova (millor un PNG retallat, amb el fons transparent). Es guarda al navegador, a IndexedDB.
- **Nom, color, mida** i si a la foto la figura **mira a l’esquerra**. La mida és relativa: 100 % és la normal.
- **Ordre**: amb les fletxes. És l’ordre de la llista i de les tecles.
- **Afegeix una comparsa o entitat** i **Esborra**: qualsevol comparsa es pot esborrar. Si només no ve a una reunió, n’hi ha prou de desmarcar-la.
- **Minuts per volta** i **avís de torn llarg**: si algú parla seguit més minuts dels indicats, la capçalera es posa en vermell. Amb 0 no avisa.
- **Exporta / Importa**: un fitxer JSON amb la configuració i les figures pujades, per passar-la a un altre ordinador o guardar-la per a l’any vinent.
- **Restaura els valors inicials**: torna a les 17 comparses inicials. Els temps de la reunió es conserven sempre.

Els valors inicials són a `config.js`.

## Fer-la servir sense internet

La primera vegada que s’obre la web amb connexió, el navegador en guarda una còpia completa (fitxer `sw.js`). A partir d’aquí, la pàgina carrega igual encara que no hi hagi wifi a la sala. Recomanació per al dia de la reunió:

1. Obre la web amb connexió uns minuts abans, o el dia anterior, amb el mateix ordinador i navegador.
2. Si vols, instal·la-la com a aplicació: a Chrome o Edge, icona d’instal·lar de la barra d’adreces; a Safari, **Fitxer → Afegeix al Dock**.
3. Durant la reunió ja no cal connexió.

Quan es publica una versió nova, el navegador la descarrega en segon pla i la fa servir la vegada següent que s’obre la pàgina.

## Publicar a GitHub Pages

1. Puja aquests fitxers a un repositori de GitHub, a la branca `main`.
2. A **Settings → Pages → Build and deployment → Source**, selecciona **GitHub Actions**.
3. Executa el workflow **Publica a GitHub Pages** des de la pestanya **Actions**, o fes un nou `push` a `main`.
4. El workflow comprova la lògica i publica la web. L’adreça apareixerà a **Settings → Pages** i al desplegament.

Tots els camins d’assets són relatius, de manera que funcionen també sota `https://usuari.github.io/nom-del-repositori/`. També pots publicar directament des de la branca `main`, carpeta `/ (root)`, perquè no cal compilació.

Tots els recursos, fonts incloses, són dins del projecte. No hi ha analítica ni enviament de dades.

## Afegir les figures de les comparses

Cada comparsa es passeja per la plaça amb la seva figura. Les figures són a `assets/comparses/` i es diuen igual que l’identificador de la comparsa a `config.js`, per exemple `drac.png` o `cairuts-i-rodons.png`. Si una comparsa encara no té figura, surt una carpa de l’Estany pintada del seu color. La carpa és a `assets/carpa/`: `carpa.png` és la foto amb les escates en grisos i `carpa-color.png`, la màscara de la part que es pinta. Per afegir-ne una no cal tocar codi: només cal deixar el fitxer amb el nom correcte.

Han de ser **PNG retallats, amb el fons transparent**, d’uns 360 píxels pel costat llarg. Els originals grans es poden guardar a `docs/Fotos/`, que no es publica.

Els valors inicials de les comparses (nom, color, mida i cap on mira la foto) són a `config.js`. Una figura pujada des de la configuració té prioritat sobre la de la carpeta.

## Comprovacions

Amb Node.js 22 o posterior, sense instal·lar dependències:

```sh
npm test
npm run check
```

Les proves cobreixen el canvi de torn, l’acumulació, la pausa i la represa, el desfer, la restauració, el reinici, el càlcul de voltes, la geometria del recorregut i la lectura i correcció de la configuració.
