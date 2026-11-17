# La cursa de les comparses

Web estàtica en català per projectar durant la reunió de festa major. Els 17 camells avancen segons el temps de paraula acumulat de cada comparsa. Sense servidor d’aplicació, comptes ni dependències de JavaScript.

## Obrir en local

Cal Python 3 per al servidor local:

```sh
npm run dev
```

Obre http://localhost:5173. També pots executar directament `python3 -m http.server 5173 --bind 127.0.0.1`. Cal servir la pàgina per HTTP perquè utilitza mòduls de JavaScript.

## Fer servir la cursa

- Prem una de les 17 comparses per activar el cronòmetre. El seu selector i el seu carril queden ressaltats i el camell es mou.
- Prem una altra comparsa per canviar de torn. Es conserva tot el temps anterior.
- Torna a prémer la comparsa activa, prem **Pausa el torn** o prem la barra d’espai fora dels botons per pausar.
- **Pantalla completa** amaga la interfície del navegador quan és compatible. `Esc` permet sortir-ne.
- L’interruptor amb icones de **sol i lluna** a la capçalera permet alternar entre tema clar i fosc. També funciona amb el teclat. La preferència es desa al navegador i es recupera en tornar a obrir la web.
- **Reinicia la cursa** demana confirmació abans d’esborrar els temps.
- L’escala temporal comença en 3 minuts i s’amplia automàticament. No hi ha una meta ni un límit de temps.

Els temps s’acumulen encara que la pestanya estigui en segon pla. Es desen localment cada segon i en sortir de la pàgina. En tornar a obrir o recarregar la web, la cursa es recupera **en pausa** amb els últims temps desats. El període amb la pàgina tancada no s’afegeix. El desament depèn del navegador i no sincronitza dispositius o pestanyes: fes servir una sola pestanya per controlar la reunió. La web mostra un avís si el navegador no permet desar.

## Publicar a GitHub Pages

1. Puja aquests fitxers a un repositori de GitHub, a la branca `main`.
2. A **Settings → Pages → Build and deployment → Source**, selecciona **GitHub Actions**.
3. Executa el workflow **Publica a GitHub Pages** des de la pestanya **Actions**, o fes un nou `push` a `main`.
4. El workflow comprova la lògica i publica la web. L’adreça apareixerà a **Settings → Pages** i al desplegament.

Tots els camins d’assets són relatius, de manera que funcionen també sota `https://usuari.github.io/nom-del-repositori/`. També pots publicar directament des de la branca `main`, carpeta `/ (root)`, perquè no cal compilació.

Les fonts de Google són opcionals: si no hi ha connexió es fan servir les fonts del sistema. La resta de recursos són locals. No hi ha analítica ni enviament de dades.

## Afegir les imatges de les comparses

Desa les imatges a `assets/` i edita `COMPARSES` a `race.js`. Cada comparsa té un camp `image`, inicialment `null`: substitueix-lo per un camí relatiu, com ara `./assets/tabaleres.png`. La imatge apareixerà tant al selector com a la pista. És preferible PNG o WebP amb fons transparent i mida quadrada. Els noms, les inicials i els colors també es defineixen al mateix fitxer.

## Comprovacions

Amb Node.js 22 o posterior, sense instal·lar dependències:

```sh
npm test
npm run check
```

Les proves cobreixen el canvi de torn, l’acumulació, la pausa, la restauració, el reinici i l’escala automàtica.
