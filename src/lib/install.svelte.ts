// Installer l'appli sur l'écran d'accueil (comme une vraie appli : icône, plein écran).
//
// Chrome (et Edge, Samsung…) envoie tôt, au chargement, un évènement
// « beforeinstallprompt » : on le met de côté, pour proposer un bouton « Installer »
// dans Plus. Firefox et Safari n'envoient rien : on y explique où trouver le menu.

// L'évènement de Chrome (TypeScript ne le connaît pas encore : on le décrit)
type InstallPrompt = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };

export const install = $state({
	prompt: null as InstallPrompt | null, // l'invitation de Chrome, si elle est arrivée
	installed: false // l'appli tourne-t-elle déjà « installée » (sans barre de navigateur) ?
});

// À appeler une fois, au démarrage de l'appli (dans le +layout racine)
export function watchInstall(): void {
	install.installed = window.matchMedia('(display-mode: standalone)').matches;
	window.addEventListener('beforeinstallprompt', (event) => {
		event.preventDefault(); // pas de bandeau automatique : on propose notre bouton
		install.prompt = event as InstallPrompt;
	});
	window.addEventListener('appinstalled', () => {
		install.installed = true;
		install.prompt = null;
	});
}

// Le bouton « Installer » : affiche la fenêtre d'installation de Chrome
export async function askInstall(): Promise<void> {
	if (!install.prompt) return;
	await install.prompt.prompt();
	await install.prompt.userChoice;
	install.prompt = null; // l'invitation ne sert qu'une fois
}
