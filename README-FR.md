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

## Important — étape de raccordement à terminer
La base Supabase et la fonction `add_transaction` ont été créées dans ton projet, mais le code exact de leurs colonnes et des paramètres SQL doit être vérifié avant d'activer la synchronisation cloud des transactions et les soldes. Pour cette raison, les transactions de cette version sont enregistrées localement et affichées comme « En attente ». Le code ne prétend pas les avoir synchronisées.

Le PIN local protège l'ouverture sur cet appareil. Il ne remplace pas Supabase Auth. Utilise le compte administrateur Supabase Auth pour l'accès cloud. La clé intégrée dans `src/config.js` est une clé publique publishable ; ne jamais ajouter une clé `service_role`.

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
