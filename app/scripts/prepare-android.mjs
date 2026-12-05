import { existsSync, readFileSync, writeFileSync, copyFileSync, cpSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const cap = process.platform === 'win32' ? 'npx.cmd' : 'npx';
if (!existsSync('android')) execFileSync(cap, ['cap', 'add', 'android'], { stdio: 'inherit' });
const source = '../google-services.json';
if (!existsSync(source)) throw new Error('google-services.json est requis à la racine du dépôt.');
const configuration = JSON.parse(readFileSync(source, 'utf8'));
if (!configuration.client.some(c => c.client_info.android_client_info.package_name === 'com.moodwall')) {
  throw new Error('google-services.json doit correspondre à com.moodwall.');
}
copyFileSync(source, 'android/app/google-services.json');
const variables = 'android/variables.gradle';
let texte = readFileSync(variables, 'utf8');
if (!texte.includes('rgcfaIncludeGoogle')) {
  texte += '\next { rgcfaIncludeGoogle = true; androidxCredentialsVersion = \'1.3.0\'; androidxCredentialsPlayServicesAuthVersion = \'1.3.0\' }\n';
  writeFileSync(variables, texte);
}
// Installer les icônes Moodwall même après une recréation du projet Android.
cpSync('scripts/android-icons', 'android/app/src/main/res', { recursive: true });
const manifestPath = 'android/app/src/main/AndroidManifest.xml';
let manifest = readFileSync(manifestPath, 'utf8');
manifest = manifest
  .replace(/android:icon="[^"]*"/, 'android:icon="@drawable/moodwall_icon"')
  .replace(/android:roundIcon="[^"]*"/, 'android:roundIcon="@drawable/moodwall_icon"');
writeFileSync(manifestPath, manifest);
// Le thème de lancement doit aussi utiliser Moodwall, indépendamment de l’icône.
const stylesPath = 'android/app/src/main/res/values/styles.xml';
const styles = readFileSync(stylesPath, 'utf8').replace(
  /<style name="AppTheme.NoActionBarLaunch"[^>]*>[\s\S]*?<\/style>/,
  `<style name="AppTheme.NoActionBarLaunch" parent="Theme.SplashScreen">
        <item name="android:background">@drawable/moodwall_splash</item>
        <item name="android:windowBackground">@drawable/moodwall_splash</item>
        <item name="windowSplashScreenBackground">#392269</item>
        <item name="windowSplashScreenAnimatedIcon">@drawable/moodwall_foreground</item>
        <item name="postSplashScreenTheme">@style/AppTheme.NoActionBar</item>
    </style>`
);
writeFileSync(stylesPath, styles);
execFileSync(cap, ['cap', 'sync', 'android'], { stdio: 'inherit' });
console.log('Android prêt. Pour Google : activer le fournisseur, ajouter le SHA-1 puis retélécharger google-services.json.');
