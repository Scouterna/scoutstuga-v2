# Scoutstuga på webservices-v2

Sidan körs på Scouternas gemensamma Kubernetes-kluster, [webservices-v2](https://github.com/Scouterna/azure-webservices). ArgoCD läser in det som finns i den här mappen på `main`. Den skarpa miljön kopplas in först när sidan flyttar hit, genom att `prod` läggs till i `gitops.yaml` i azure-webservices.

| | Test | Skarp |
|---|---|---|
| Mapp | [dev/](dev/) | [prod/](prod/) |
| Namespace | `proj-scoutstuga-dev` | `proj-scoutstuga-prod` |
| Adress | https://scoutstuga-dev.app.ws.scouterna.net | https://scoutstuga.se |
| Inloggning | ScoutID Dev1 | ScoutID produktion |
| Data | Egen databas och egen lagring för foton | De skarpa |
| Version | Taggen i `dev/kustomization.yaml` | Taggen i `prod/kustomization.yaml` |

Infrastrukturgruppen ansvarar för namespaces, behörigheter och kopplingen till ArgoCD. De ställs in i `k8s/projects/proj-scoutstuga/` i azure-webservices.

## Släppa en ny version

Varje commit till `main` byggs som `ghcr.io/scouterna/scoutstuga-v2:sha-<commit>`, och även som `:dev`.

- **Test:** ändra `newTag` i `dev/kustomization.yaml` till den version du vill prova, och gör en commit. ArgoCD byter version inom några minuter.
- **Skarp:** gör samma sak i `prod/kustomization.yaml`, med en version som du har testat.

Vill du backa sätter du tillbaka den förra versionen. Vänta tills kontrollerna för commiten är gröna innan du byter, för då finns bygget.

## Hemligheter

Sidan läser sina hemligheter när den startar. Har du ändrat någon behöver du därför byta `newTag` också, i en egen commit några minuter senare, så att den startar om.

Varje miljö behöver en Secret som heter `scoutstuga` med de här värdena:

| Nyckel | Var den finns |
|---|---|
| `COSMOS_KEY` | Azure: databaskontot → Keys → Primary key (read-write) |
| `STORAGE_KEY` | Azure: lagringskontot → Access keys |
| `SCOUTID_CLIENT_SECRET` | Keycloak: Clients → scoutstuga → Credentials |
| `SESSION_SECRET` | Skapa en egen: `openssl rand -hex 32` |
| `MAPS_API_KEY` | Google Cloud. Begränsa den till miljöns adress |

Spara den krypterad i repot, som en SealedSecret, så att den finns kvar om klustret byggs om. Lägg värdena i en fil som heter `secret.env`, med en `NYCKEL=värde` per rad, **utanför repot**.

Hämta först klustrets publika certifikat. Det går att göra med [kubeconfig-filen i azure-webservices](https://github.com/Scouterna/azure-webservices/tree/main/k8s/access) för alla som är med i Scouterna på GitHub. Infrastrukturgruppen kommer att lägga certifikatet i azure-webservices, och då slutar det här kommandot att fungera:

```
kubeseal --controller-namespace sealed-secrets --fetch-cert > pub-cert.pem
```

Kryptera sedan med certifikatet. Det steget behöver ingen åtkomst till klustret:

```
kubectl create secret generic scoutstuga -n proj-scoutstuga-dev --from-env-file=secret.env --dry-run=client -o yaml \
  | kubeseal --cert pub-cert.pem --format yaml > k8s/dev/sealedsecret.yaml
```

Lägg till `sealedsecret.yaml` under `resources` i miljöns `kustomization.yaml`, gör en commit med båda och ta bort `secret.env`. En krypterad hemlighet fungerar bara i det namespace den skapades för, så gör samma sak igen för `proj-scoutstuga-prod`.

Starta om appen när du har ändrat en hemlighet: `kubectl rollout restart deployment/scoutstuga -n <namespace>`

## Kontrollera en ändring

```
kubectl kustomize k8s/dev
```
