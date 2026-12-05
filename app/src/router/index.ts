import { createRouter, createWebHistory } from '@ionic/vue-router';
import type { RouteRecordRaw } from 'vue-router';
import { auth } from '../services/firebase';
import { sessionPrete } from '../services/auth';

const routes: RouteRecordRaw[] = [
  { path: '/', redirect: '/accueil' },
  { path: '/login', component: () => import('../views/AuthPage.vue'), props: { inscription: false } },
  { path: '/mot-de-passe-oublie', component: () => import('../views/ResetPasswordPage.vue') },
  { path: '/register', component: () => import('../views/AuthPage.vue'), props: { inscription: true } },
  {
    path: '/',
    component: () => import('../views/TabsPage.vue'),
    children: [
      { path: 'accueil', component: () => import('../views/HomePage.vue'), meta: { authentification: true } },
      { path: 'recherche', component: () => import('../views/SearchPage.vue'), meta: { authentification: true } },
      { path: 'activite', component: () => import('../views/ActivityPage.vue'), meta: { authentification: true } },
      { path: 'profil', component: () => import('../views/ProfilePage.vue'), props: true, meta: { authentification: true } },
    ],
  },
  { path: '/publier', component: () => import('../views/EditorPage.vue'), props: true, meta: { authentification: true } },
  { path: '/parametres', component: () => import('../views/SettingsPage.vue'), meta: { authentification: true } },
  { path: '/parametres/profil', component: () => import('../views/ProfileSettingsPage.vue'), meta: { authentification: true } },
  { path: '/parametres/mot-de-passe', component: () => import('../views/PasswordSettingsPage.vue'), meta: { authentification: true } },
  { path: '/parametres/apparence', component: () => import('../views/AppearanceSettingsPage.vue'), meta: { authentification: true } },
  { path: '/parametres/publications-masquees', component: () => import('../views/HiddenPostsPage.vue'), meta: { authentification: true } },
  { path: '/aide', component: () => import('../views/HelpPage.vue'), meta: { authentification: true } },
  { path: '/membre/:id', component: () => import('../views/MemberPage.vue'), props: true, meta: { authentification: true } },
  { path: '/publication/:id/modifier', component: () => import('../views/EditorPage.vue'), props: true, meta: { authentification: true } },
  { path: '/publication/:id', component: () => import('../views/DiscussionPage.vue'), props: true, meta: { authentification: true } },
  { path: '/:pathMatch(.*)*', redirect: '/' },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

router.beforeEach(async to => {
  await sessionPrete;
  if (to.meta.authentification && !auth.currentUser) return '/login';
  if ((to.path === '/login' || to.path === '/register') && auth.currentUser) return '/accueil';
  return true;
});

export default router;
