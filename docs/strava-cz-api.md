# Strava.cz – průzkum rozhraní (SCRUM-75)

> Stav: ověřeno živými požadavky dne **2026-12-05**. Rozhraní `app.strava.cz/api/*` je **neoficiální / nedokumentované** (reverzně zjištěné z webové aplikace a komunitního klienta). Může se kdykoli změnit. Oficiální a podporovaný je pouze **XML jídelníček** (viz 1.1).

## 1. Shrnutí

| Co | Autentizace | Formát | Stabilita | Poznámka |
|---|---|---|---|---|
| XML jídelníček | ne | XML | oficiální (VIS Plzeň) | Nejjednodušší cesta pro veřejný jídelníček |
| Seznam jídelen `zarAMesta` | ne | JSON | neoficiální | 3 085 jídelen (2026-12-05), ~400 kB |
| Info o jídelně `s4Polozky` | ne | JSON | neoficiální | Verze SW, `urlwsdl_s` hash, GPS, kontakt |
| Veřejný jídelníček `jidelnicky` | ne | JSON | neoficiální | Bohatší než XML (alergeny jako pole, `chod`, `druh`) |
| Přihlášení `login` + `objednavky` atd. | **ano** (číslo jídelny + uživatel + heslo) | JSON | neoficiální | Osobní data, objednávky, platby; testováno jen chybové větve |

Základní závěr: **pro načtení jídelníčku není potřeba žádná autentizace** – stačí číslo jídelny (`zarizeni` / `jidelna` / `cislo`). Přihlášení je potřeba jen pro osobní data (objednávky, konto, historie).

## 2. Zdroje

- Oficiální: [Odkaz na XML jídelníček (VIS)](https://www.strava.cz/strava/napoveda/cz/prilohy/Odkaz_na_XML_jidelnicek.pdf), [Odkazy na systém Strava.cz](https://uloziste.visplzen.cz/technicke_listy/Odkazy_na_system_Strava_cz.pdf)
- Komunitní klient (Python, MIT): <https://github.com/kralicekgamer/strava.cz_api>

## 3. Veřejné endpointy (bez přihlášení)

Základ: `https://app.strava.cz`. Číslo jídelny je řetězec se zachovanými nulami (`"0004"`).

### 3.1 XML jídelníček (oficiální)

| Verze SW | URL |
|---|---|
| Stravné 5 | `https://app.strava.cz/api/jidelnickyXML?jidelna=<cislo>` (také `https://www.strava.cz/strava5/Jidelnicky/XML?zarizeni=<cislo>`) |
| Stravné 4 | `http://www.strava.cz/foxisapi/foxisapi.dll/istravne.istravne.process?xmljidelnickyA&zarizeni=<cislo>` (+ `&jazyk=CZ&httphlavicka=A` pro HTTP hlavičky) |

Ověřeno (jídelna `0004`, Stravné 5.15):

- `app.strava.cz/api/jidelnickyXML?jidelna=0004` → 200, `application/xml`, gzip, `ETag`, kořen `<jidelnicky datumMin= datumMax=>`, bohatší atributy (`Chod`, `PopisChodu`, `Druh2`, `Diety`, `AlergenyZkratka`, `CisloJidelnicku`…).
- `www.strava.cz/strava5/Jidelnicky/XML?zarizeni=0004` → 200, `text/xml`, kratší atributy (`nazev`, `druh`, `alergeny`).
- Datum má formát `DD-MM-YYYY`. Jídelníček pokrývá cca 2–3 týdny dopředu.
- Neexistující jídelna → HTTP 500, tělo `Jídelna nenalezena` (text/plain).
- Jídelna offline nebo bez dat (např. demo `0000`, `0009` přes XML) → HTTP 500, tělo `Ovládací software jídelny je mimo provoz…` (text/plain, **ne XML**).
- Stravné 4 (`foxisapi`) endpoint se z testovacího prostředí nepodařilo ověřit (nedostupné); berte jako neověřené.

### 3.2 Seznam jídelen

```
POST /api/zarAMesta
Content-Type: text/plain;charset=UTF-8
{"lang":"CZ"}
```

Odpověď: pole objektů, každá hodnota je pole o jednom prvku:

```json
[{"zarizeni":["0004"],"v_nazev":["Základní škola Žďár n/S Komenského 6"],"v_ulice":["Komenského 6"],"v_mesto":["Žďár nad Sázavou 3"]}]
```

### 3.3 Informace o jídelně

```
POST /api/s4Polozky
{"cislo":"0004","lang":"CZ","polozky":"V_NAZEV,V_ULICE,V_MESTO,V_PSC,V_TELEFON,V_UCET,V_EMAIL,V_URL,DATCAS_AKT,VERZE,URLWSDL_S,URLWSDL_S-URL,GPSDELKA,GPSSIRKA,IGN_CERT,TEXT_ANON,LOGO"}
```

Důležitá pole: `verze` (např. `5.15`, `4.64`), `urlwsdl_s` (**hash** – vstup pro `s5url`), `urlwsdl_s-url` (čitelná adresa backendu; **nepoužívat** jako `s5url`), `online`, `gpsdelka/gpssirka`.

### 3.4 Veřejný jídelníček v JSON

```
POST /api/jidelnicky
{"cislo":"0004","s5url":"<urlwsdl_s hash>","lang":"CZ","ignoreCert":false}
```

- Pro Stravné 5 musí být `s5url` hash z `s4Polozky.urlwsdl_s` (s čitelnou adresou: chyba 3002 „Invalid URL“; s prázdným: chyba 13201).
- Pro Stravné 4 je `s5url` prázdný řetězec (`0009` → 200).
- Odpověď: pole o 3 prvcích. Prvek `[0]` = objekt `table0…tableN`, **jeden klíč na den** (pořadí klíčů není chronologické – řadit podle `datum`). Prvky `[1]` a `[2]` jsou pole řetězců s nezjištěným významem (pravděpodobně interní serializace) – ignorovat.

Položka jídla (Stravné 5.15):

```json
{
  "id": 1, "datum": "07.12.2026", "chod": "C", "druh": "OB",
  "druh_popis": "Oběd ", "druh_chod": "Oběd", "cisloJidelnicku": "1",
  "nazev": "boloňské špagety s vepř. masem sypané sýrem, čaj ovocný",
  "delsiPopis": "boloňské špagety s vepř. masem sypané sýrem, čaj ovocný",
  "polevka": "N",
  "alergeny_text": "01 -Obiloviny obsahující lepek|03 -Vejce|…|",
  "alergeny": [["01","Obiloviny obsahující lepek"],["03","Vejce"]],
  "obrazky": [], "version": 5, "multipleNazev": "meal1"
}
```

Poznámky: datum `DD.MM.YYYY`; `druh` `PO` = polévka, `OB` = oběd; `polevka` `A/N`; `druh_popis` má koncové mezery (trimovat); ve Stravné 4 se pole liší (`alergjson`, `hmotjson`, `nhjson`, `alergeny_text` odděleno `\r\n`). **Cena není ve veřejném jídelníčku** (jen po přihlášení).

## 4. Autentizace a osobní data

```
POST /api/login
{"cislo":"0000","jmeno":"<uzivatel>","heslo":"<heslo>","zustatPrihlasen":true,"environment":"W","lang":"CZ"}
```

Podle komunitního klienta vrací `sid` (session ID) a `s5url`; další volání se posílají s `sid`, `s5url`, `cislo` a cookies (`NEXT_LOCALE=cs`, session cookie se obnovuje). Přihlášení vyprší po 2 hodinách (chyba 13410).

Ověřeno pouze chybovou větví: neexistující uživatel v `0000` → HTTP **555**, `{"state":"error","number":13404,"message":"Chybný uživatel",…}`. Úspěšné přihlášení **nebylo testováno** – vyžaduje účet (viz 7).

Autentizované endpointy (z klienta, neověřeno): `objednavky` (celý jídelníček s cenou a stavem objednávky, `table0…`), `getInfo`/`userInfo`, historie, platby, zprávy, QR platba, objednání (`postJidlo` → `postOrders`, dvoukrokové), odhlášení. Detailní payloady viz `strava_cz_api/strava.py` v klientu.

### Chybové odpovědi

Chyby chodí jako HTTP **555** (u `/api/*`) s tělem `{"state":"error","number":N,"message":"…"}`:

| Kód | Význam |
|---|---|
| 6 | jídelna nenalezena |
| 15 | neplatné SID |
| 30 | `s5url` nesouhlasí s jídelnou |
| 35 | nelze přihlásit |
| 3002 | backend jídelny nedostupný / endpoint ve verzi neexistuje |
| 10102 | chyba autentizace |
| 13201 | neplatné `s5url` / jídelna neexistuje |
| 13404 / 13405 | špatný uživatel / heslo |
| 13410 | vypršelé přihlášení |

## 5. Limity a rizika

- **Neoficiální API**: bez dokumentace a záruk; formát (např. 3 prvky pole, `tableN`) se liší mezi verzemi Stravné 4 / 5.14 / 5.15 / 5.16.
- **Dostupnost závisí na jídelně**: backend každé jídelny je zvlášť; demo `0000` (XML i JSON) je „mimo provoz“ (HTTP 500) a XML pro `0009` (Stravné 4) také; chyba 3002 u Stravné 5 se v testu objevila jen při špatném `s5url` (čitelná adresa místo hashe).
- Metody klienta: ve Stravné 4.51 nefungují `getJidelna`, `getProtokol`, `postJidlo`, `postDen`, `postOrders`, `resetChanges`; ve Stravné 5.14 chybí burza.
- Klient volá `GET` s JSON tělem – to prohlížeč neumí; **`POST` se stejným tělem funguje** (ověřeno pro `zarAMesta`, `s4Polozky`, `jidelnicky`, `login`).
- Rate limit není zdokumentován, v testu (~40 požadavků) se neprojevil; žádné `Retry-After` / `X-RateLimit-*` hlavičky. Doporučeno cachovat (XML posílá `ETag`) a nevolat častěji než pár minut.
- Jídelníček zahrnuje jen cca 2–3 týdny; historická data veřejně nejsou.
- Licence/podmínky: komunitní klient je MIT, ale data a služba patří VIS Plzeň; pro produkční použití ověřit podmínky nebo se domluvit s provozovatelem. Neukládat přihlašovací údaje uživatelů bez šifrování.
- `GET`/`POST` odpovědi `/api/*` v chybě mohou v `logMessage` odhalit interní adresy backendu – nelogovat/neposílat klientovi.

## 6. Ukázky

Soubory v `docs/samples/`:

- `strava-xml-0004.xml` – XML jídelníček (výřez, 3 dny)
- `strava-jidelnicky-0004.json` – JSON jídelníček (výřez, 1 den)
- `strava-s4polozky-0000.json` – informace o jídelně
- `fetch_menu.py` – skript: zjistí hash `s5url` a stáhne XML + JSON

```bash
# XML jídelníček (nejjednodušší)
curl -s 'https://app.strava.cz/api/jidelnickyXML?jidelna=0004'

# informace o jídelně (verze SW, s5url hash)
curl -s -X POST https://app.strava.cz/api/s4Polozky \
  -H 'Content-Type: text/plain;charset=UTF-8' \
  -d '{"cislo":"0004","lang":"CZ","polozky":"VERZE,URLWSDL_S,V_NAZEV"}'

# JSON jídelníček
curl -s -X POST https://app.strava.cz/api/jidelnicky \
  -H 'Content-Type: text/plain;charset=UTF-8' \
  -d '{"cislo":"0004","s5url":"<URLWSDL_S>","lang":"CZ","ignoreCert":false}'
```

## 7. Co chybí / potřebné přístupy

- **Testovací účet**: demo jídelna `0000` slouží k testu přihlášení (podle README klienta si lze účet vytvořit na strava.cz, smaže se začátkem měsíce). Registraci a heslo musí provést člověk; poté ověřit `login` → `objednavky` a zdokumentovat ceny/objednávky.
- Ověřit Stravné 4 XML (`foxisapi`) z prostředí s přístupem k `www.strava.cz`.
- Rozhodnout, o kterou jídelnu (číslo) jde v projektu – ukázky jsou z `0004` (veřejná data školní jídelny; v repozitáři ponechány jen krátké výřezy).
