# Code de la route — PWA + APK Android

- **Contenu** (panneaux, séries, images) : `../Code_de_la_route_hors_ligne.html`, lu par le build, jamais modifié.
- **Interface** : `src/` (`index.html`, `app.css`, `app.js`).
- **Local** : `npm run build`, puis servir `www/`. Ajoute `?sw=1` à l'adresse pour tester le mode hors ligne sur localhost.

## Mettre à jour le contenu

1. Modifier `Code_de_la_route_hors_ligne.html`.
2. `npm run build` génère `www/` (images WebP, manifest, service worker, icônes).
3. Pour la PWA, mettre en ligne le dossier `www/` sur un hébergement HTTPS (Netlify, Cloudflare Pages, GitHub Pages…).
4. Pour l'APK :
   - augmenter `versionCode` (+1) et `versionName` dans `android/app/build.gradle` ;
   - `npx cap sync android` ;
   - `cd android` puis `gradlew.bat assembleRelease`, avec `JAVA_HOME` pointant sur `C:\Program Files\Android\Android Studio\jbr` ;
   - récupérer `android/app/build/outputs/apk/release/app-release.apk`.

## ⚠️ Clé de signature

`signing/release.jks` et `signing/keystore.properties` signent l'APK.
**Sauvegarde ces deux fichiers (clé USB, cloud privé).** Sans eux, les élèves ne pourront pas installer
une mise à jour par-dessus l'ancienne version : ils devront la désinstaller et perdront leur progression.
Ne les partage jamais et ne les publie pas.
