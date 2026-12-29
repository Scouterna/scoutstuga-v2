# Scoutstuga.se

Scouternas samlingspunkt för hajkstugor, scoutlokaler och lägerplatser som går att hyra.

- `src/`: webbplatsen (React).
- `server/`: servern (Node). Den levererar webbplatsen och ett API, förvarar alla nycklar, sköter inloggningen med ScoutID och avgör vem som får ändra vad.
- `k8s/`: hur sidan körs på Scouternas Kubernetes-kluster.
- Anläggningar och användare sparas i Azure Cosmos DB, foton i Azure Blob Storage.

**Lägg aldrig en nyckel i `src/` eller i en inställning som börjar med `REACT_APP_`.** Allt där skickas till alla som besöker sidan.

## Vem får göra vad

| | Besökare | Inloggad | Ägare | Administratör |
|---|---|---|---|---|
| Se godkända och aktiva anläggningar | ✓ | ✓ | ✓ | ✓ |
| Skapa en anläggning (måste godkännas) | | ✓ | ✓ | ✓ (syns direkt) |
| Ändra, pausa eller ta bort en anläggning och lägga till medägare | | | ✓ sina egna | ✓ alla |
| Godkänna och se alla anläggningar | | | | ✓ |

När en ägare ändrar en anläggning måste den godkännas igen innan den syns.

Administratörer är de som har rollen `employee_expanded` i organisation 692 i ScoutID, och de vars medlemsnummer står i `ADMIN_USER_IDS`. Fältet `isAdmin` i databasen är kvar från en tidigare version och har ingen effekt.

## Inloggning

Inloggningen går genom [ScoutID](https://github.com/Scouterna/scoutid-keycloak/wiki) (Keycloak, OpenID Connect). Servern sköter hela inloggningen, och webbläsaren får bara en krypterad kaka. Användare känns igen på sitt medlemsnummer, eftersom varken `sub` eller e-postadressen säkert är permanent eller unik i ScoutID.

En inloggning gäller i 8 timmar. Om någon får en ny roll börjar den gälla vid nästa inloggning.

Så här är klienten i ScoutID inställd:

| Inställning | Värde |
|---|---|
| Client ID | `scoutstuga` |
| Client authentication | On |
| Authentication flow | Bara Standard flow |
| PKCE method | `S256` |
| Valid redirect URIs | `<PUBLIC_URL>/auth/callback` |
| Client scopes | Lägg till `scoutnet-memberships` som Default. Därifrån läses administratörsrollen |

ScoutID utelämnar roller i organisationer för den som har väldigt många roller. Om det drabbar en administratör kan medlemsnumret läggas till i `ADMIN_USER_IDS`.

## Inställningar

| Inställning | Krävs | |
|---|---|---|
| `PUBLIC_URL` | ja | Sidans egen adress, till exempel `https://scoutstuga.se` |
| `SESSION_SECRET` | ja | Minst 32 slumpade tecken. Krypterar inloggningskakan, så alla instanser av appen måste ha samma |
| `SCOUTID_CLIENT_SECRET` | ja | Från klienten i ScoutID |
| `SCOUTID_ISSUER` | | Förvalt: `https://id.scouterna.se/realms/scoutid`. För test: `https://dev1.id.scouterna.se/realms/scoutid` |
| `SCOUTID_CLIENT_ID` | | Förvalt: `scoutstuga` |
| `COSMOS_ENDPOINT`, `COSMOS_KEY` | ja | Databasen |
| `STORAGE_ACCOUNT`, `STORAGE_KEY` | ja | Lagringen för foton |
| `MAPS_API_KEY` | för kartor | Google Maps. Nyckeln är alltid synlig för besökare, så begränsa den till sidans adresser i Google Cloud |
| `ADMIN_USER_IDS` | | Fler administratörer: medlemsnummer med kommatecken emellan |
| `ADMIN_ROLES` | | Roller i ScoutID som gör någon till administratör, skrivna som `<typ>:<id>:<roll>`. Förvalt: `organisation:692:employee_expanded` |
| `HIDE_FROM_SEARCH_ENGINES` | | `true` på testsidor, så att sökmotorer inte visar dem. Förvalt: `false` |
| `PORT` | | Förvalt: `8080` |

## Utveckling

Du behöver Node 22.18 eller senare.

```
npm ci --ignore-scripts
npm ci --prefix server
npm run build
```

Kopiera `.env.example` till `.env` och fyll i klienthemligheten (client secret) från ScoutID. Starta sedan sidan med påhittade anläggningar och riktig inloggning med ScoutID:

```
npm run demo
```

Sidan finns då på http://localhost:8080. Ingenting i Azure används, och alla ändringar försvinner när du stoppar den.

För att köra mot en riktig databas fyller du i resten av `.env` och kör `node --env-file=.env server/src/index.ts`. Testa inte mot den skarpa databasen.

Serverns tester körs med `npm test`.

Dependabot föreslår nya versioner av biblioteken varje måndag. Ingenting ändras förrän någon godkänner förslaget. Webbsidans stora versionshopp görs för hand, se ärende #2 till #5.

## Drift

`docker build --tag scoutstuga .` bygger en containeravbildning med allt. Den lyssnar på port 8080, körs utan root-rättigheter och sparar ingenting på disk.

- `/healthz` svarar så länge processen är igång (liveness).
- `/readyz` kontrollerar även databasen (readiness).

Listan med anläggningar mellanlagras i 30 sekunder. Om flera instanser körs kan det därför ta så lång tid innan en ändring syns överallt.

Hur sidan körs på klustret och hur en ny version släpps står i [k8s/README.md](k8s/README.md).

## Licens

Koden har [MIT-licens](LICENSE). Scouternas logotyper och symboler ingår inte i licensen. Typsnitten Season Mix och Inter hämtas från Scouternas CDN och finns inte i repot.
