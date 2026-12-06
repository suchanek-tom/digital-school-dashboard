# Bakaláři – průzkum rozhraní (SCRUM-75)

> Stav: ověřeno živými požadavky dne **2026-12-05** proti veřejné instanci `truhla.bakalari.cz` (Bakaláři API 3.55.0, aplikace 2.3.1130.2) a veřejné službě `sluzby.bakalari.cz`. Rozhraní „API v3“ je **neoficiální** (reverzně zdokumentované komunitou, slouží mobilní aplikaci Bakaláři OnLine). **Oficiální** je placený *Datový konektor*.

## 1. Shrnutí

| Přístup | Autentizace | Formát | Status |
|---|---|---|---|
| Seznam měst a škol `sluzby.bakalari.cz/api/v1/municipality` | ne | JSON / XML | ověřeno |
| Info o verzi `GET <škola>/api`, `/api/3` | ne | JSON | ověřeno |
| Veřejný rozvrh `GET <škola>/Timetable/Public/{Actual,Permanent,Next}/{Class,Teacher,Room}/<id>` | ne (pokud ji škola zapnula) | **HTML** s vloženým JSON | ověřeno |
| API v3 `/api/3/*` (rozvrh `timetable/actual`, suplování `substitutions`, známky, …) | **ano** – Bearer token z `/api/login` | JSON | neověřeno (chybí přihlašovací údaje), bez tokenu → 401 |
| Datový konektor (oficiální) | **ano** – HTTP Basic, smlouva s Bakaláři | XML / JSON | placený, neověřeno |

Závěr: **bez přihlašovacích údajů lze získat jen veřejný rozvrh (parsováním HTML/JSON)** a metadata škol. **Suplování a rozvrh přes API v3 vyžadují uživatelský účet na konkrétní škole** (jméno + heslo žáka/rodiče/učitele). Každá škola má vlastní server a vlastní adresu.

## 2. Zdroje

- Oficiální: [Datový konektor](https://www.bakalari.cz/Static/konektor)
- Neoficiální dokumentace API v3: <https://github.com/bakalari-api/bakalari-api-v3> (`login.md`, `endpoints.md`, `moduly/*`)
- Starší API v1: <https://github.com/bakalari-api/bakalari-api> (`login.aspx`, token `hx`, XML odpovědi; Bakaláři přechází na v3)
- Odkaz z PDF `napoveda.bakalari.cz/elt_generovani_api.htm` **není o tomto API**: popisuje generování tokenu pro předávání dat na MŠMT (Matrika), ne přístup k rozvrhu.

## 3. Veřejné endpointy

### 3.1 Seznam měst a škol (`sluzby.bakalari.cz`)

```
GET https://sluzby.bakalari.cz/api/v1/municipality
Accept: application/json
```
Odpověď (2026-12-05): 1 254 měst, 2 817 škol celkem. Bez `Accept: application/json` vrací XML.

```
GET https://sluzby.bakalari.cz/api/v1/municipality/<město>     # URL-encoded
```
```json
{"name":"beroun","schools":[{"id":"SYHKTAAAAB","name":"Mateřská škola Montessori Beroun a Základní škola s.r.o.","schoolUrl":"https://montessori-beroun.bakalari.cz"}]}
```
`schoolUrl` je základ pro všechny další volání (může obsahovat port, např. `:1211`). Dokumentace uvádí, že u měst s tečkou v názvu server vrací 404 (nutno použít část před tečkou); v testu `Ostrava` a `Beroun` fungovaly. Odpověď nemá hlavičku CORS – z prohlížeče volat přes backend.

### 3.2 Verze API

```
GET <schoolUrl>/api      -> [{"ApiVersion":"3.55.0","ApplicationVersion":"2.3.1130.2","BaseUrl":"api/3"}]
GET <schoolUrl>/api/3    -> {"ApiVersion":"3.55.0","ApplicationVersion":"2.3.1130.2","BaseUrl":"api/3"}
```

### 3.3 Veřejný rozvrh (bez přihlášení)

```
GET <schoolUrl>/Timetable/Public/Actual/Class/<id>       # aktuální týden
GET <schoolUrl>/Timetable/Public/Next/Class/<id>         # příští týden
GET <schoolUrl>/Timetable/Public/Permanent/Class/<id>    # stálý rozvrh
```
`Class` lze nahradit `Teacher` / `Room`. ID jsou krátké kódy ze `<select>` na stránce `…/Timetable/Public/Next/Room/<libovolné id>` (`#selectedClass`, `#selectedTeacher`, `#selectedRoom`); u `truhla.bakalari.cz`: 36 tříd, 106 učitelů, 33 místností (třída `G1A` = id `31`).

**Důležité (rozdíl proti dokumentaci):** odpověď je HTML (~240 kB) a v nové verzi (2.3) se rozvrh **nevykresluje v HTML** (Knockout.js), ale je vložen jako JavaScript `const timetableData = {…};`. Selektory z dokumentace (`.day-item-hover[data-detail]`) už nenajdou nic. Spolehlivější je z HTML vyříznout objekt za `const timetableData = ` a naparsovat ho jako JSON (viz `docs/samples/bakalari_public_timetable.py`).

Struktura `timetableData`:

- `Days[]` (5 pracovních dnů): `DayAbbrev`, `Date` (`"7.12."`; u stálého rozvrhu prázdné), `DayOff`, `DayOffName`, `Hours[]`
- `Hours[]` ve dni: `Index`, `Begin`, `End`, `Type`, `Atoms[]` (jedna položka = jedna vyučovací jednotka / skupina)
- `Atoms[]`: `SubjectAbbrev`, `SubjectText`, `Room`, `RoomFullName`, `GroupsNames`, `Teacher`, `TeacherFullname`, `HasChanged`, `ChangeType`, `ChangeInfo`, `Begin`, `End`, `Theme`, …
- `Hours[]` na nejvyšší úrovni: definice zvonění (`Caption`, `BeginTime`, `EndTime`)

Pozorované hodnoty `ChangeType`: `0` stálý rozvrh, `1` běžná hodina, `6` přidáno do rozvrhu (`ChangeInfo` např. „Přidáno do rozvrhu: …“; jazyk podle `Accept-Language`). V testu měl aktuální týden 78 změn ve všech třídách, což zahrnuje i suplování zveřejněné v rozvrhu. Ostatní kódy nebyly ověřeny.

**Suplování:** veřejný rozvrh zobrazuje změny (`HasChanged`, `ChangeInfo`). Oddělený veřejný endpoint pro suplování v API v3 neexistuje; `/api/3/substitutions` vyžaduje token.

## 4. Autentizace (API v3)

```
POST <schoolUrl>/api/login
Content-Type: application/x-www-form-urlencoded

client_id=ANDR&grant_type=password&username=<jméno>&password=<heslo>
```
Úspěch: `access_token` (platnost ~1 h, `expires_in` 3599), `refresh_token` (při nepoužití zhruba měsíc), `token_type: Bearer`, `bak:UserId`, `bak:ApiVersion`. Obnova: `client_id=ANDR&grant_type=refresh_token&refresh_token=<token>`.

Chybná data (ověřeno): HTTP **400**
```json
{"error":"invalid_grant","error_description":"Špatný login nebo heslo","error_uri":"https://documentation.openiddict.com/errors/ID2024","bak:ApiVersion":"3.55.0","bak:AppVersion":"2.3.1130.2"}
```
Bez tokenu: HTTP **401** `{"Message":"Authorization has been denied for this request."}` (ověřeno pro `timetable/actual`, `substitutions`, `events/public`). `POST` na GET-endpoint → 405.

Úspěšné přihlášení **nebylo testováno** (žádné přihlašovací údaje k dispozici).

## 5. Endpointy pro rozvrh a suplování (po přihlášení)

| Endpoint | Popis |
|---|---|
| `GET /api/3/timetable/actual?date=YYYY-MM-dd` | rozvrh na týden obsahující datum; změny v `Change`/`ChangeType` (`Canceled`, `Added`, `Removed`, `RoomChanged`, `Substitution`) |
| `GET /api/3/timetable/permanent` | stálý rozvrh |
| `GET /api/3/substitutions[?from=YYYY-MM-dd]` | změny/zastupování, 14 dní od `from` (jinak od pondělí aktuálního týdne) |
| `GET /api/3/user`, `/marks`, `/absence/student`, `/komens/*`, `/homeworks`, `/events/*`, … | další moduly (viz `endpoints.md` v dokumentaci) |

Hlavička: `Authorization: Bearer <access_token>`. Dokumentace tyto formáty popisuje podle starších verzí; hodnoty v API 3.55 mohou být rozšířené (ověřit s účtem).

## 6. Limity a rizika

- **Neoficiální API**: používá ho mobilní aplikace; bez záruky stability (verze už 3.55). Oficiální cesta je placený Datový konektor.
- **Datový konektor**: placený; přístup mají externí firmy se smlouvou (jméno + heslo od Bakalářů); výjimky pro školní vlastní aplikace; studentské projekty vyžadují **písemný souhlas školy** (ideálně s doložkou o osobních údajích/GDPR). Auth = HTTP Basic, bezstavový, 401/403 při chybě přístupu. Veřejná část konektoru: verze, veřejné události, veřejné suplování pro daný den.
- **Každá škola = jiný server a jiné účty**: neexistuje centrální API ani univerzální demo účet; veřejný rozvrh musí škola zapnout.
- **Osobní údaje**: veřejný rozvrh obsahuje jména učitelů (v ukázkách anonymizováno). Pro API v3 jde o přihlašovací údaje žáků/rodičů/učitelů – neukládat v čitelné podobě, nelogovat, nezadávat cizí.
- Veřejný rozvrh je HTML a jeho struktura se mění (2.3 vs. dokumentace) – křehké parsování.
- Rate limit není zdokumentován; v testu (~20 požadavků) se neprojevil. Příliš častá volání škole zbytečně zatěžují vlastní server.
- Lokalizace: názvy dnů a texty změn se vrací podle `Accept-Language` (v testu ukrajinsky) – posílat `Accept-Language: cs`.

## 7. Ukázky

`docs/samples/`:
- `bakalari-public-timetable-next.json` – výřez příštího týdne (1 den, jména učitelů anonymizována)
- `bakalari-public-timetable-permanent.json` – výřez stálého rozvrhu (1 den)
- `bakalari-municipality-beroun.json` – seznam škol města
- `bakalari_public_timetable.py` – skript: vyřízne `timetableData` z veřejné stránky a vypíše rozvrh

```bash
curl -s https://truhla.bakalari.cz/api
curl -s -H 'Accept: application/json' 'https://sluzby.bakalari.cz/api/v1/municipality/Beroun'
curl -s -H 'Accept-Language: cs' https://truhla.bakalari.cz/Timetable/Public/Next/Class/31 -o next.html

# po získání účtu
curl -s -X POST https://<škola>/api/login -H 'Content-Type: application/x-www-form-urlencoded' \
  -d 'client_id=ANDR&grant_type=password&username=<jmeno>&password=<heslo>'
curl -s -H 'Authorization: Bearer <access_token>' 'https://<škola>/api/3/timetable/actual?date=2026-12-07'
curl -s -H 'Authorization: Bearer <access_token>' 'https://<škola>/api/3/substitutions'
```

## 8. Co chybí / potřebné přístupy

- **Uživatelský účet na konkrétní škole** (jméno + heslo žáka/rodiče/učitele) a **adresa serveru školy** – nutné k ověření `login`, `timetable/actual` a `substitutions`. Vytvořit/předat musí škola nebo držitel účtu; heslo nesdílet v chatu ani v repozitáři.
- Nebo **smlouva / písemný souhlas školy** pro Datový konektor (oficiální cesta; u studentského projektu písemný souhlas školy).
- Rozhodnout, o kterou školu jde (veřejný rozvrh jsem ověřil jen na `truhla.bakalari.cz`).
