import { alertController, toastController } from '@ionic/vue';

type Couleur = 'danger' | 'success' | 'medium' | 'dark';

/** Retours courts (toast) et confirmations bloquantes (alert) au même endroit. */
export function useFeedback() {
  async function toast(message: string, color: Couleur = 'medium') {
    // Les erreurs restent 5 s ; les messages courts s'adaptent à leur longueur.
    const duration = color === 'danger' ? 5000 : Math.min(5000, 2400 + message.length * 30);
    // Au-dessus de la barre d'onglets quand elle existe, sinon en bas.
    const ancre = document.querySelector<HTMLElement>('ion-tab-bar');
    const element = await toastController.create({
      message,
      color,
      duration,
      position: 'bottom',
      positionAnchor: ancre ?? undefined,
    });
    await element.present();
  }

  async function confirmer(message: string, entete = 'Confirmer', action = 'Supprimer', destructif = true) {
    const element = await alertController.create({
      header: entete,
      message,
      buttons: [
        { text: 'Annuler', role: 'cancel' },
        { text: action, role: 'confirm', cssClass: destructif ? 'mw-alert-danger' : 'mw-alert-primary' },
      ],
    });
    await element.present();
    const { role } = await element.onDidDismiss();
    return role === 'confirm';
  }

  return { toast, confirmer };
}
