import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ref, readonly } from 'vue';
import ts from 'typescript';
async function fixture() {
  const source = ts.transpileModule(readFileSync(new URL('../src/composables/useAuthLoading.ts', import.meta.url), 'utf8'), { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  const vue = new vm.SyntheticModule(['ref', 'readonly'], function () { this.setExport('ref', ref); this.setExport('readonly', readonly); });
  const module = new vm.SourceTextModule(source); await module.link(() => vue); await module.evaluate(); return module.namespace;
}
const deferred = () => { let resolve, reject; const promise = new Promise((yes, no) => { resolve = yes; reject = no; }); return { promise, resolve, reject }; };
test('le chargement couvre la vérification et la navigation, sans double envoi', async () => {
  const { authLoadingMessage, withAuthLoading } = await fixture();
  const check = deferred(), navigation = deferred(); let opens = 0, duplicates = 0;
  const pending = withAuthLoading(() => check.promise, 'Vérification…', () => { opens++; return navigation.promise; });
  assert.equal(authLoadingMessage.value, 'Vérification…');
  await withAuthLoading(async () => { duplicates++; }, 'Autre', async () => {});
  assert.equal(duplicates, 0);
  check.resolve(); await Promise.resolve();
  assert.equal(authLoadingMessage.value, 'Ouverture de ton espace…'); assert.equal(opens, 1);
  navigation.resolve(); await pending; assert.equal(authLoadingMessage.value, '');
});
test('un échec ferme le chargement et permet une nouvelle tentative', async () => {
  const { authLoadingMessage, withAuthLoading } = await fixture(); let opens = 0;
  await assert.rejects(withAuthLoading(async () => { throw new Error('Identifiants incorrects'); }, 'Connexion…', async () => { opens++; }), /Identifiants incorrects/);
  assert.equal(authLoadingMessage.value, ''); assert.equal(opens, 0);
  await withAuthLoading(async () => {}, 'Nouvel essai…', async () => { opens++; });
  assert.equal(opens, 1); assert.equal(authLoadingMessage.value, '');
});
test('un échec de navigation ne laisse pas le chargement bloqué', async () => {
  const { authLoadingMessage, withAuthLoading } = await fixture();
  await assert.rejects(withAuthLoading(async () => {}, 'Google…', async () => { throw new Error('Navigation'); }), /Navigation/);
  assert.equal(authLoadingMessage.value, '');
});
