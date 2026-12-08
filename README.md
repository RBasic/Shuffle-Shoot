# Shuffle & Shoot sur Cloudflare

Jeu de cartes western jouable dans le navigateur, contre l’IA ou à deux en ligne.
Le projet utilise Cloudflare Workers Static Assets pour la page, Cloudflare Realtime TURN pour les connexions relayées et Turnstile pour protéger la génération des accès TURN.
La mise en relation reste assurée par le service PeerJS ; le questionnaire Google Forms et les polices Google Fonts restent externes.

Une fois l’intégration GitHub connectée, chaque push sur `main` déclenche le déploiement à la même adresse.

## Fichiers

```text
.gitignore
README.md
package.json
package-lock.json
wrangler.jsonc
worker.mjs
public/
  index.html
  network.js
```

`public/index.html` contient le jeu et son intégration Cloudflare. `public/network.js` demande les accès temporaires ; `worker.mjs` valide Turnstile et contacte l’API TURN. Les clés privées restent dans les secrets du Worker et ne doivent pas être ajoutées au dépôt.

Le parcours ci-dessous se fait dans les interfaces GitHub et Cloudflare, sans installation locale obligatoire.

# Connecter GitHub à Cloudflare

1. Connectez-vous au compte Cloudflare de l’étudiant.
2. Ouvrez **Workers & Pages → Create application → GitHub**.
3. Installez ou autorisez l’intégration GitHub Cloudflare en donnant accès au dépôt **Shuffle-Shoot**. Si vous pouvez sélectionner les dépôts autorisés, limitez l’accès à celui-ci.
4. Choisissez `michtouille34/Shuffle-Shoot`.
5. Configurez les valeurs ci-dessous, puis cliquez sur **Save and Deploy**.

| Réglage | Valeur |
| --- | --- |
| Nom du Worker | `western-deckbuilding`, comme dans `wrangler.jsonc` |
| Branche de production | `main` |
| Dossier racine | Racine du dépôt |
| Commande de build | Laisser vide |
| Commande de déploiement | `npx wrangler deploy` |
| Déploiements des autres branches | Désactivés pour commencer |

Il n’y a pas de compilation à lancer pour ce jeu HTML. Cloudflare installe les dépendances du projet. Si vous changez le nom du Worker, changez aussi le champ `name` dans `wrangler.jsonc` : les deux doivent correspondre. [Liaison GitHub](https://developers.cloudflare.com/workers/ci-cd/builds/), [paramètres de build](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)

Copiez l’adresse HTTPS de production affichée, par exemple `https://western-deckbuilding.votre-compte.workers.dev`. Vous n’avez besoin d’acheter aucun domaine. Le jeu et le mode IA peuvent déjà s’ouvrir ; le multijoueur attend les prochaines étapes.

Si un Worker existe déjà au moment de suivre le guide, utilisez plutôt **votre Worker → Settings → Builds → Connect** pour le relier au dépôt et conserver son adresse.

# Configurer TURN et Turnstile

## Créer la clé TURN

Dans Cloudflare, ouvrez **Realtime → TURN Server**, créez une clé `shuffle-shoot` et conservez son **Key ID** et son **secret**. Ce secret peut n’être affiché qu’à sa création. La clé reste côté serveur ; les navigateurs reçoivent uniquement des accès temporaires. [Créer la clé TURN](https://developers.cloudflare.com/realtime/turn/generate-credentials/)

## Créer le widget Turnstile

1. Dans Cloudflare, ouvrez **Turnstile → Add widget**.
2. Nommez-le `shuffle-shoot`.
3. Autorisez le nom d’hôte exact de production, sans `https://` ni chemin : par exemple `western-deckbuilding.votre-compte.workers.dev`.
4. Choisissez **Managed** et créez le widget.
5. Conservez la **Site Key** publique et la **Secret Key** privée.

Si vous changez ensuite de domaine, ajoutez le nouvel hôte au widget. [Gestion des noms d’hôtes](https://developers.cloudflare.com/turnstile/additional-configuration/hostname-management/)

## Ajouter les secrets au Worker

Ouvrez **Workers & Pages → western-deckbuilding → Settings → Variables and Secrets**. Ajoutez ces trois valeurs avec le type **Secret**, puis enregistrez et déployez les paramètres si l’interface le demande :

| Nom exact | Valeur |
| --- | --- |
| `TURN_KEY_ID` | Identifiant de la clé créée dans Realtime |
| `TURN_KEY_API_TOKEN` | Secret associé à cette clé TURN, pas un jeton API global du compte |
| `TURNSTILE_SECRET_KEY` | Secret du widget Turnstile |

Ces valeurs sont nécessaires **à l’exécution du Worker**. Les ajouter uniquement dans les variables du build ne suffit pas. Ne les copiez ni dans le dépôt GitHub ni dans `public/`. Le Worker valide les jetons Turnstile avant de demander des identifiants TURN. [Variables et secrets](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/), [validation Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/)

## Renseigner la Site Key publique

Sur GitHub, ouvrez `wrangler.jsonc`, cliquez sur le crayon, puis remplissez :

```json
"TURNSTILE_SITE_KEY": ""
```

Collez la **Site Key publique** entre les guillemets. Faites un commit sur `main` : Cloudflare doit lancer automatiquement un nouveau déploiement. La Site Key est publique ; la Secret Key reste dans les secrets du Worker.

# Tester les connexions

## Vérifier le jeu

Ouvrez la nouvelle adresse et faites ces essais :

1. Lancez une partie contre l’IA.
2. Sur un premier appareil, créez une partie.
3. Sur un second appareil, ouvrez la même adresse et rejoignez avec le code.
4. Jouez plusieurs tours et testez une revanche.
5. Testez aussi **Partie rapide** avec les deux appareils disponibles en même temps.

Une fenêtre de vérification peut apparaître avant la première connexion multijoueur. En usage normal, le jeu privilégie une connexion directe quand elle fonctionne et utilise TURN lorsque nécessaire.

## Vérifier réellement le relais TURN

Un test sur le même Wi-Fi peut fonctionner sans utiliser TURN. Pour tester le nouveau relais, ouvrez sur **les deux appareils** l’adresse du jeu en ajoutant `?relay=1` :

```text
https://western-deckbuilding.votre-compte.workers.dev/?relay=1
```

Créez puis rejoignez une partie avec un code et jouez plusieurs tours. Cette option force WebRTC à passer par un relais TURN. Refaites le test sur le réseau interne qui posait problème, puis idéalement avec un appareil sur le Wi-Fi et l’autre sur un réseau mobile.

Vérifiez également l’activité dans **Realtime → TURN Server**. Pour l’utilisation habituelle, partagez ensuite l’adresse **sans** `?relay=1`.

TURN sur TLS au port 443 peut aider sur des réseaux filtrés. Certains proxys d’entreprise ou d’établissement bloquent néanmoins ce trafic : il faut tester depuis le réseau concerné. [Ports TURN et vérification](https://developers.cloudflare.com/realtime/turn/generate-credentials/)

## Résoudre les problèmes

| Symptôme | Vérification |
| --- | --- |
| « Le multijoueur attend la configuration Cloudflare » | Site Key dans le fichier de configuration, trois secrets enregistrés, puis nouveau déploiement |
| Vérification Turnstile impossible ou refusée | Nom d’hôte exact autorisé, bonne paire de clés, absence de blocage de `challenges.cloudflare.com` |
| « Relais TURN indisponible » | Key ID et secret de la même clé Realtime, service actif ; le jeton API global ne remplace pas le secret TURN |
| « Bibliothèque réseau non chargée » | Le réseau doit autoriser le chargement de PeerJS depuis `unpkg.com` |
| Partie introuvable | Les deux joueurs utilisent la nouvelle version, le bon code et un accès au service PeerJS |
| Connexion directe possible mais test forcé impossible | Vérifier TURN, les ports et les filtrages réseau |
| Ancienne version affichée | Rechargement complet avec Ctrl + F5 |

La route `/api/turn` refuse les appels sans vérification valide : l’ouvrir directement dans la barre d’adresse n’est pas un test de panne.

# Mettre à jour le jeu depuis GitHub

Modifiez désormais `public/index.html` dans le dépôt. Conservez `public/network.js` et l’intégration réseau Cloudflare : ne remettez pas à sa place l’ancien HTML Netlify contenant les accès Metered.

Depuis l’interface GitHub, un clic sur le crayon puis **Commit changes** sur `main` suffit. Depuis une copie locale du dépôt déjà clonée et autorisée :

```powershell
git add public/index.html
git commit -m "Mettre à jour le jeu"
git push origin main
```

Dans Cloudflare, vérifiez l’historique des builds : le commit publié doit être celui envoyé sur GitHub et le déploiement doit être réussi. Rechargez la même adresse de jeu. Aucun envoi manuel vers Cloudflare n’est ensuite nécessaire.

Pour travailler sans publier immédiatement, utilisez une autre branche ; seuls les changements arrivant sur `main` doivent déclencher la production dans cette configuration.

# Quotas et fin de migration

| Service | Enveloppe actuelle |
| --- | --- |
| Workers Static Assets | Requêtes de fichiers statiques gratuites et illimitées |
| Exécution du Worker Free | 100 000 requêtes par jour et 10 ms de CPU par invocation |
| Workers Builds Free | 3 000 minutes de build par mois |
| TURN et SFU Realtime réunis | 1 000 Go sortants par mois gratuits, puis 0,05 $/Go |

Les quotas d’hébergement, de build et de TURN sont distincts. Restez sur **Workers Free** pour cette configuration. Realtime comporte une franchise gratuite et des dépassements facturables : vérifiez les conditions d’activation et le suivi de facturation dans le compte étudiant. La franchise TURN n’est pas un plafond bloquant les dépenses. [Tarifs Workers](https://developers.cloudflare.com/workers/platform/pricing/), [limites Builds](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/), [tarifs TURN](https://developers.cloudflare.com/realtime/sfu/platform/pricing/)

Les accès TURN de cette configuration durent quatre heures. Le jeu en récupère de nouveaux avant une nouvelle connexion si moins de trois heures restent. Ils ne sont pas renouvelés au milieu d’une connexion existante : pour une session de plusieurs heures, quittez et relancez entre deux parties. Turnstile limite les demandes automatisées ; il ne remplace ni une authentification des joueurs ni un plafond de dépense. [Expiration TURN](https://developers.cloudflare.com/realtime/turn/faq/)

Après validation des parties à code, du matchmaking et du test TURN forcé, partagez la nouvelle adresse et faites utiliser la même version aux joueurs. Conservez une copie du projet. Révoquez les anciens accès Metered lorsque l’ancienne version n’est plus utilisée, puis retirez éventuellement le site Netlify. L’adresse `.netlify.app` ne se transfère pas.

**Validation :** syntaxe JavaScript, API avec services simulés et préparation de déploiement Wrangler en mode `--dry-run`. Les clés et la liaison GitHub doivent être configurées dans le compte Cloudflare ; les parties réelles et le passage par TURN doivent ensuite être testés sur les réseaux concernés.
