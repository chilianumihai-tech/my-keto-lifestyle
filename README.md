# My Keto Lifestyle — MVP 0.1.0

Aplicație web progresivă local-first, în limba română, cu unități metrice. HTML, CSS și module JavaScript native, fără dependențe runtime, fără compilare și fără servicii externe. Codul din acest dosar este complet pentru funcțiile MVP 0.1; catalogul se importă separat, prin JSON. Nu încărca date reale într-un repository public.

## Pornire locală pe Windows (opțional)

1. Instalează Python 3 dacă nu este deja disponibil. Deschide Terminal / PowerShell în acest dosar (cel care conține `index.html`).
2. Rulează `py -m http.server 8080 --bind 127.0.0.1` (sau `python -m http.server 8080 --bind 127.0.0.1`). Alternativ rulează `Porneste_Windows.bat`.
3. Deschide `http://localhost:8080/` în Edge sau Chrome. Nu deschide `index.html` prin dublu clic: `file://` nu oferă condițiile necesare PWA.
4. Importă local fișierul catalogului JSON, prin butonul Importă catalog.
5. În Date & backup, verifică Service worker activ, apoi testează fără internet. Închide serverul cu Ctrl+C după test.

Originea localhost este diferită de adresa GitHub Pages: după publicare, importă catalogul sau restaurează backupul în noua origine. Un IP LAN HTTP nu este echivalent cu localhost pe iPhone.

## Publicare gratuită prin GitHub Pages (fără Node, build sau Git CLI)

1. Deschide https://github.com/ și autentifică-te sau creează un cont gratuit. Activează autentificarea în doi pași pentru protecția contului.
2. Alege **New repository**, nume `my-keto-lifestyle`, vizibilitate **Public**. Nu adăuga template sau date personale. Creează repository-ul.
3. În repository, folosește **Add file → Upload files** (sau linkul *uploading an existing file* dacă repo este gol). Selectează **conținutul** acestui dosar, nu dosarul privat și nu arhiva ZIP. `index.html`, `styles.css`, `sw.js`, `manifest.webmanifest` trebuie să fie la rădăcina repo; dosarele `src/` și `icons/` trebuie păstrate. Poți publica și `tests/`, README și fișierele auxiliare generice, dar nu sunt necesare la runtime. `.nojekyll` este inclus pentru publicare statică. Verifică lista de fișiere înainte de commit. Dacă încărcarea web nu păstrează dosarele, folosește GitHub Desktop sau creează structura folosind Git; nu aplatiza fișierele.
4. Apasă **Commit changes** pe ramura `main`. Mergi la **Settings → Pages → Build and deployment → Source: Deploy from a branch → main → /(root) → Save**.
5. După ce deploy-ul este raportat ca reușit, folosește adresa afișată de GitHub (de forma `https://NUME.github.io/my-keto-lifestyle/`). Verifică **Enforce HTTPS** în Pages, dacă setarea este disponibilă. Nu există adresă activă în această livrare, deoarece nu este publicată în contul tău.
6. Deschide URL-ul și verifică ecranul inițial. Site-ul nu conține catalogul real. Îl imporți din dispozitiv. Verifică dacă `Service worker` devine activ după încărcare; dacă nu, reîncarcă online și verifică HTTPS și căile fișierelor.

Găzduirea este gratuită pentru repository public în condițiile GitHub Free. Codul public nu conține rețete personale, preferințe sau date de sănătate. Nu publica niciodată dosarul `private-data`, backupurile ori arhiva completă. Ștergerea unui fișier privat din ultimul commit nu îl elimină neapărat din istoricul Git. GitHub servește codul, nu baza ta de date; ca orice gazdă web, poate procesa date tehnice de acces (IP etc.).

Referințe: https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site și https://docs.github.com/en/pages/getting-started-with-github-pages/securing-your-github-pages-site-with-https.

## Instalare pe iPhone

1. Salvează **doar catalogul JSON** în Files → On My iPhone / Pe iPhone-ul meu dacă dorești stocare strict locală. Nu este necesar iCloud.
2. Deschide adresa HTTPS publicată în Safari, nu în browserul încorporat al altei aplicații. Partajare → Adaugă la ecranul principal → activează Open as Web App dacă apare → Adaugă.
3. Deschide din pictograma My Keto; importă catalogul în această instanță (Safari și Home Screen pot folosi stocări separate). Alege JSON din Files. Confirmă previzualizarea, așteaptă confirmarea salvării.
4. Intră în Date & backup, verifică service worker activ. Închide aplicația, activează modul avion, deschide din pictogramă, caută `G01`, verifică 200 g = ~125 kcal / 6,7 g carbohidrați neți. Testează exportul JSON. Dacă nu se deschide offline, revino online, reîncarcă și retestează.
5. Exportă un backup și verifică fișierul în Files. Alege o locație locală, nu iCloud Drive, dacă dorești stocare exclusiv pe dispozitiv. Comportamentul descărcării depinde de Safari/iOS.

Apple: https://support.apple.com/en-lb/guide/iphone/iphea86e5236/27/ios/27

## Instalare pe Windows

Deschide aceeași adresă HTTPS în Edge/Chrome. În Edge: meniul … → Apps → Install this site as an app (sau pictograma de instalare din bară). În Chrome: pictograma instalare ori meniul Cast, save and share → Install page as app, dacă este oferit. Denumirile variază între versiuni. Deschide aplicația instalată, importă catalogul și repetă testele offline. Nu presupune sincronizare între dispozitive.

## Utilizare și backup

- Acasă: indicatorii catalogului și acces rapid. Rețetar: căutare tolerantă la diacritice; filtre categorie, aparat, prioritate, stadiu; favorite persistente. Fișele incomplete sunt marcate și nu primesc valori zero.
- Într-o rețetă detaliată, ajustează gramajul de produs finit; lista ingredientelor se scalează după randament. Selectează tranșa întreagă sau porția standard. Apa de proces și timpii nu se multiplică automat. Bifele ingredientelor și pașilor sunt temporare pentru sesiunea curentă, nu jurnal.
- Calculator: selectează rețetă și gramaj. Calcule bazate pe valori validate matematic la import; datele rămân estimative. G05B este afișată drept variantă în fișa G05, nu ca intrare suplimentară în catalog sau calculator.
- Date & backup: import catalog cu previzualizare, apoi commit atomic; versiuni mai vechi, revizii conflictuale și fișiere invalide sunt refuzate. Lipsa unei rețete dintr-o versiune nouă nu o șterge. Modificările fișelor existente necesită revizie incrementată. MVP nu permite editarea locală a rețetelor.
- Exportă backup complet, **necriptat**. Mesajul indică inițierea descărcării, nu verificarea scrierii pe disc. Copiază fișierul pe un suport privat. Restaurează din Date & backup doar după exportul stării curente; confirmarea înlocuiește toate datele. Nu folosi import catalog pentru backup sau invers.
- Recomandare: iPhone drept dispozitiv principal. Transferă manual backupul pe Windows printr-un canal local de încredere. Nu edita simultan pe ambele dispozitive: MVP nu fuzionează copii divergente. Nu există sincronizare automată.
- IndexedDB poate fi șters de browser, resetarea dispozitivului sau utilizator. Solicitarea stocării persistente nu garantează păstrarea. Păstrează backupuri regulate și înainte de actualizare.

## Dezvoltare și actualizări

`src/domain.js`: validare, căutare, calcul, plan de import; `src/db.js`: IndexedDB cu trei object stores (catalog, runtime, meta); `src/app.js`: UI. `sw.js`: precache strict pentru shell, fără stocare fișiere importate în cache. `manifest.webmanifest`: scope/start URL relative, iconuri 192/512 + maskable. Codul nu conține CDN, analytics sau apeluri API. Store-urile operaționale sunt rezervate, goale; favoritele sunt funcția personală activă.

Pentru o nouă versiune de cod, mărește `APP_VERSION`, `package.json` și identificatorul CACHE din `sw.js` împreună, actualizează lista SHELL dacă apar fișiere noi, rulează testele, apoi publică fișierele. Oferă actualizarea când service worker a terminat precache; butonul activează worker-ul și reîncarcă. Înainte de confirmare termină prepararea și exportă backup. Nu schimba originea sau numele repository-ului fără plan de migrare a datelor. Nu modifica schema IndexedDB fără migrare testată.

## Teste

- Node.js 20+ (doar pentru testele automate, nu pentru aplicație): `npm test` sau `node --test tests/domain.test.js`. Nu sunt necesare `npm install` sau biblioteci runtime. Dacă dosarul privat se află alături de public-app, se testează catalogul real; altfel se folosește fixture sintetic. Testele cu cantități specifice catalogului real sunt condiționale.
- E2E opțional: `python -m pip install playwright`, `python -m playwright install chromium`, `python tests/browser_test.py`. Necesită catalogul privat în dosarul vecin; deschide server temporar localhost pe o subcale ca Pages, testează import, filtrare, calculator, favorite, offline și restaurare. Nu rula pe un profil cu date reale. Poți indica executabil Chromium cu `CHROMIUM_EXECUTABLE`. Acest test a fost blocat în mediul de livrare de politica browserului (ERR_BLOCKED_BY_ADMINISTRATOR); nu este raportat ca trecut.

## Limitele MVP 0.1

Nu sunt implementate constructorul de mese, inventarul, jurnalul, cumpărăturile, postul, treadmill-ul, progresul, criptarea sau sincronizarea. Nu sunt confirmate pe iPhone/Windows real instalarea, persistența, accesul offline, descărcarea sau actualizările worker-ului. Testele unitare validează logica, nu înlocuiesc testele de browser. Nu se dau ținte nutriționale sau medicale. Rețetele nu au fost testate culinar, iar valorile și randamentele sunt estimate. Cost software/găzduire țintă: 0 €/lună în limitele actuale GitHub Free; internetul, dispozitivele și energia nu sunt incluse.
