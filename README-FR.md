# ADD ME — projet de démarrage

Cette archive contient le code source initial de l'application ADD ME et un workflow GitHub Actions pour produire un APK Android de test.

## Ce qui est déjà inclus
- Interface mobile ADD ME (bleu, blanc et orange).
- Création et vérification d'un PIN local à 6 chiffres avec PBKDF2 + sel.
- Verrouillage après 5 minutes d'inactivité.
- Enregistrement local des transactions dans IndexedDB.
- Écran de connexion Supabase Auth.
- Cache de base pour le shell PWA.
- Workflow GitHub Actions qui compile un APK debug et le publie comme artefact.

## Synchronisation Supabase (version 1.1)
- Les transactions sont enregistrées sur l'appareil puis envoyées à la fonction `add_transaction` dès que le compte cloud est connecté et que le réseau est disponible.
- Les soldes affichés = dernier solde lu dans `balance_accounts` + transactions encore en attente.
- Les règles d'effet sur les soldes (dépôt, retrait, transfert, paiement) sont dans `src/config.js` (`DELTA_RULES`). Vérifie-les avant usage réel.
- Une transaction refusée par le serveur (solde insuffisant, données invalides) passe en « Refusée » avec le motif, et peut être supprimée de l'appareil.
- Les soldes de départ se définissent dans Supabase (table `balance_accounts`), pas dans l'application.

## Déposer le projet sur GitHub
1. Décompresse `ADD-ME.zip` sur ton ordinateur.
2. Ouvre ton dépôt GitHub `ADD-ME`.
3. Choisis **Add file > Upload files**.
4. Glisse-dépose le contenu du dossier `ADD-ME` (pas le dossier parent lui-même).
5. Clique **Commit changes**.

## Générer l'APK sur GitHub
Après l'envoi des fichiers :
1. Ouvre l'onglet **Actions** du dépôt.
2. Sélectionne **Build ADD ME APK**.
3. Clique **Run workflow** si le workflow ne démarre pas automatiquement.
4. Quand le travail est terminé, ouvre son résultat et télécharge l'artefact `ADD-ME-debug-apk`.
5. Décompresse l'artefact : tu trouveras `app-debug.apk`.

Cet APK est une version de test. Avant une utilisation réelle, il faudra terminer et tester la synchronisation Supabase, les règles de sécurité, les soldes et les validations de transaction.
