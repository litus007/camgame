# Llista de material gràfic (per dibuixar)

Aquest document diu què necessito per canviar els dibuixos actuals (fets amb codi) per art de més qualitat.
El joc funciona ara mateix sense aquests fitxers: quan arribin, els connecto jo i el codi actual queda de recanvi.

---

## 1. Com m'ho pots passar

- **Format preferit: SVG** (nítid a qualsevol mida, pes petit). Si no, **PNG amb fons transparent** a doble mida.
- **Fons:** JPG o WebP, 1920×1080, sense transparència.
- **Sense text dins de les imatges**, excepte els logotips i els títols grans. Els textos de la interfície els posa el joc (així es poden traduir i canviar).
- Si un SVG porta lletra, converteix-la a traçats (paths) perquè no depengui de cap tipus de lletra instal·lat.
- **Deixa marge de seguretat** als costats: a la TV la imatge es pot retallar una mica.
- Noms de fitxer exactes com a la taula. Posa'ls dins d'una carpeta `art/` (jo la connecto).
- Mida recomanada de dibuix: **1024×1024** per a personatges i objectes, **1600×900** per a il·lustracions, **1920×1080** per a fons.

### Estil actual (perquè hi lligui)

- Colors base: groc Pop `#FFD21F`, groc clar `#FFF07A`, taronja `#F2A900`, blau marí `#0B2B4A`, blau cel `#7FE0FF`, corall `#FF6B5A`, verd `#5EE08A`, lila `#8B5CF6`.
- Contorn fosc gruixut (`#0B2B4A`), cantonades arrodonides, degradats suaus, sense textures fotogràfiques.
- Mateixa alçada de línia que el Pop actual (el seu SVG és a `js/octopus.js`).
- Expressiu i simpàtic: el públic és infantil i familiar.

---

## 2. Personatges

| Fitxer | Què és | Mida | Notes |
|---|---|---|---|
| `pop-happy.svg` | En Pop content, ulls oberts, somriure | 1024×1024 | És el que surt més |
| `pop-cheer.svg` | En Pop celebrant (braços amunt, boca oberta) | 1024×1024 | Quan l'usuari encerta |
| `pop-wow.svg` | En Pop sorprès (ulls rodons, boca en O) | 1024×1024 | Quan falla o s'espanta |
| `pop-think.svg` | En Pop pensant (ull aixecat, tentacle a la barbeta) | 1024×1024 | Per instruccions |
| `pop-wave.svg` | En Pop saludant | 1024×1024 | Pantalla d'inici |
| `pop-sad.svg` | En Pop amb pena | 1024×1024 | Final amb pocs punts |
| `pop-avatar.svg` | Cara del Pop per a avatars i resultats | 512×512 | Cercle o quadrat |
| `enemy-grump.svg` | Pop enrabiat (enemic lila) | 512×512 | Defensa del Pop |
| `enemy-crab.svg` | Cranc (enemic taronja) | 512×512 | Defensa del Pop |
| `enemy-jelly.svg` | Medusa (enemic rosa) | 512×512 | Defensa del Pop |
| `pearl.svg` | Perla daurada que es defensa | 512×512 | Defensa, estira la corda |
| `fish-gold.svg` | Peix daurat | 512×512 | Atrapa el peix |
| `fish-silver.svg` | Peix petit platejat | 384×384 | Atrapa el peix |
| `ball.svg` | Pilota de colors | 512×512 | La pilota màgica |
| `soccer-ball.svg` | Pilota de futbol | 512×512 | Futbol amb el cap |
| `bubble.svg` | Bombolla transparent (per pintar de diferents colors) | 512×512 | Bombolles boges |
| `note.svg` | Nota musical | 384×384 | El ritme del Pop |
| `rope-knot.svg` | Nus de corda | 384×384 | Estira la corda |

---

## 3. Il·lustracions de la guia prèvia (una per joc)

Es veuen grans a la pantalla "abans de jugar". Ara són dibuixos senzills dins de `js/illustrations.js`.
Mida: **1600×900** (16:9), fons transparent o amb el color del joc.

| Fitxer | Escena que ha de mostrar |
|---|---|
| `demo-scrub.svg` | Un vidre brut i una mà amb drap fregant; se'n veu una part neta |
| `demo-bubbles.svg` | Bombolles de sabó que pugen i mans que les punxen |
| `demo-ball.svg` | Pilota a l'aire i mans a sota que la tornen a fer pujar |
| `demo-defend.svg` | Intrús (pop enrabiat, cranc o medusa) acostant-se a la perla |
| `demo-statue.svg` | Dues vinyetes: cos movent-se i cos congelat amb gel |
| `demo-mirror.svg` | Dianes girades i una fletxa de gir al voltant |
| `demo-soccer.svg` | Pilota volant cap a una porteria amb xarxa |
| `demo-fish.svg` | Peix daurat amb una mà a sobre i anell de progrés |
| `demo-rhythm.svg` | Tres carrils, notes baixant i línia brillant |
| `demo-sequence.svg` | Quatre bombolles de colors amb números d'ordre |
| `demo-tug.svg` | Corda amb perla al mig i en Pop estirant |

---

## 4. Fons de joc

Mida: **1920×1080**, JPG/WebP. Han de ser **poc contrastats al centre**, perquè a sobre s'hi dibuixen els objectes del joc i l'anell de progrés.

| Fitxer | Ambient |
|---|---|
| `bg-scrub.jpg` | Fons marí tèrbol que es va netejant |
| `bg-bubbles.jpg` | Cel blau amb bombolles difuses |
| `bg-ball.jpg` | Platja o cel càlid |
| `bg-defend.jpg` | Cova marina amb la perla al centre |
| `bg-statue.jpg` | Gel i neu amb llum blava |
| `bg-mirror.jpg` | Cambra de miralls lila |
| `bg-soccer.jpg` | Camp de futbol vist des de dalt |
| `bg-fish.jpg` | Aigua turquesa amb algues |
| `bg-rhythm.jpg` | Escenari fosc amb llums de concert |
| `bg-sequence.jpg` | Cova màgica amb bombolles lluminoses |
| `bg-tug.jpg` | Sorra i corda, capvespre |
| `bg-menu.jpg` | Fons del menú (pot ser el mateix estil que la resta) |

---

## 5. Logotips i lletres grans

| Fitxer | Què és | Mida |
|---|---|---|
| `logo-poptoy.svg` | Logotip "PopToy" amb en Pop | 1600×600, fons transparent |
| `logo-subtitle.svg` | "Minijocs amb en Pop" | 1200×200, transparent |
| `title-esports.svg` | "Esports Màgics" per al peu | 1200×200, transparent |
| `countdown-3.svg`, `countdown-2.svg`, `countdown-1.svg`, `countdown-go.svg` | Números i "JA!" | 800×800, transparent |

---

## 6. Pantalles

| Fitxer | Què és | Mida |
|---|---|---|
| `screen-tv-wait.svg` | TV esperant el mòbil (mòbil + TV + fletxes) | 1600×900 |
| `screen-results-win.svg` | Celebració (Pop amb trofeu) | 1200×800 |
| `screen-results-lose.svg` | Ànim (Pop encoratjant) | 1200×800 |
| `screen-results-tie.svg` | Empat (dos Pops xocant la mà) | 1200×800 |
| `guide-frame-1.svg` | Marc de càmera per a 1 jugador (silueta + zones de cap i mans) | 1920×1080, transparent |
| `guide-frame-2.svg` | Marc per a 2 jugadors (J1 esquerra, J2 dreta) | 1920×1080, transparent |
| `loading-pop.svg` | Petit dibuix per a la pantalla de càrrega | 800×800 |

---

## 7. Icones d'interfície

Mida **256×256**, SVG, traç gruixut i un sol color (es tenyeixen des del codi).
Noms: `ico-play.svg`, `ico-back.svg`, `ico-sound-on.svg`, `ico-sound-off.svg`, `ico-music.svg`, `ico-camera.svg`, `ico-help.svg`, `ico-photo.svg`, `ico-trophy.svg`, `ico-star.svg`, `ico-medal.svg`, `ico-replay.svg`, `ico-settings.svg`, `ico-wifi.svg`, `ico-users.svg`, `ico-user.svg`, `ico-pause.svg`.

També: `app-icon.svg` (1024×1024) per a la icona de l'APK de la TV.

---

## 8. Idea nova: perfil amb foto i competició de punts

Es pot fer en dues fases:

**Fase 1 (sense internet, funciona a la TV igual):**
- Cada jugador es fa una foto amb la càmera (o tria un avatar del Pop).
- Es desa al mateix aparell: nom + foto + rècords per joc.
- El menú i els resultats mostren la foto i el nom.
- Rànquing local: millors 10 puntuacions de cada joc i una suma total.

**Fase 2 (opcional, entre casals):**
- Un rànquing compartit necessita un servidor obert a internet (ara el servidor és només de casa).
- Es podria fer servir un servei de base de dades al núvol, o exposar el servidor del casal.

La foto s'ha de fer petita (uns 256×256) per no omplir la memòria de l'aparell. No surt mai d'allà si no hi ha la fase 2.
