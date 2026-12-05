<template>
  <WallLayout title="Aide et à propos" back="/parametres">
    <section class="page-intro"><p class="eyebrow">BIENVENUE SUR MOODWALL</p><h1>Un moment. Quelques mots.</h1><p>Un espace pour partager ton quotidien et échanger avec la communauté.</p></section>
    <section class="help-card"><h2>Comment ça marche ?</h2><dl>
      <dt>Partager un moment</dt><dd>Ouvre l’onglet Écrire, ajoute un titre et ton message. L’aperçu te permet de relire avant de publier.</dd>
      <dt>Retrouver un brouillon</dt><dd>Ton texte est enregistré automatiquement sur cet appareil, pour ton compte. Il est effacé après une publication réussie.</dd>
      <dt>Garder une publication</dt><dd>Touche le signet d’une carte. Tu la retrouveras dans Profil → Favoris sur cet appareil.</dd>
      <dt>Modifier ou supprimer</dt><dd>Le menu ⋯ de tes publications permet de les modifier ou de les supprimer. Tu peux aussi gérer tes propres commentaires dans la discussion.</dd>
      <dt>Suivre les échanges</dt><dd>L’onglet Activité regroupe les commentaires et les cœurs reçus sur tes publications. Ce sont des interactions dans l’application, sans notifications push.</dd>
    </dl></section>
    <section class="help-card"><h2>Bien vivre ensemble</h2><p>Échange avec respect, même quand les avis diffèrent. Évite de partager tes informations privées ou celles d’une autre personne.</p><p>Les publications et commentaires sont visibles par les membres connectés de Moodwall.</p></section>
    <section class="help-card"><h2>Une difficulté ?</h2><p>En cas de chargement interrompu, vérifie ta connexion puis utilise Réessayer. Tu peux aussi tirer le fil vers le bas pour l’actualiser.</p><p>Les favoris, brouillons et préférences sont locaux : ils ne sont pas synchronisés entre les appareils et peuvent disparaître si les données de l’application sont effacées.</p><ion-button fill="clear" router-link="/accueil" aria-label="Retour au fil" title="Retour au fil"><ion-icon slot="icon-only" :icon="chevronBackOutline" aria-hidden="true" /></ion-button></section>
    <p class="version">Moodwall · Un espace pour les petits moments.</p>
  </WallLayout>
</template>
<script setup lang="ts">
import { chevronBackOutline } from 'ionicons/icons';
import { IonButton, IonIcon } from '@ionic/vue';
import WallLayout from '../components/WallLayout.vue';
</script>
<style scoped>
.help-card { padding: 24px 20px; margin-bottom: 20px; border: 1px solid var(--mw-border); border-radius: var(--mw-radius); background: var(--mw-surface); }
.help-card h2 { margin: 0 0 16px; font-size: 1.15rem; }
.help-card p, dd { line-height: 1.75; color: var(--mw-text-muted); font-size: 0.95rem; }
dl { margin: 0; } dt { font-weight: 650; margin-top: 20px; } dt:first-child { margin-top: 0; } dd { margin: 6px 0 0; }
.version { text-align: center; color: var(--mw-text-muted); font-size: 0.8rem; padding: 8px 0 20px; }
</style>
