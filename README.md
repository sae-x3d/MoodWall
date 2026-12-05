1. Installer les dépendances et préparer Android
cd /app
npm ci
npm run android:prepare
chmod +x android/gradlew

2. Afficher les empreintes de signature
cd android
./gradlew signingReport

Dans le résultat, repère Variant: debug et copie son SHA1.


3. Configurer Firebase
Dans la console Firebase du même projet :
- Authentication → Sign-in method → Google : active Google, renseigne l’adresse d’assistance et enregistre.
- Paramètres du projet → Tes applications → Android com.moodwall : ajoute le SHA-1 debug.
- Télécharge ensuite le nouveau google-services.json. Ces étapes sont nécessaires pour configurer la connexion Google. Documentation Firebase


4. Remplacer la configuration et reconstruire l’APK
cd app/
npm run android:prepare
./gradlew assembleDebug