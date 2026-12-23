// La visite guidée du premier lancement (voir Tour.svelte) : ses étapes, et le
// petit mot gardé dans le navigateur pour ne la montrer qu'une fois par appareil.

export const TOUR_KEY = 'carnet.visite-vue';

export function tourSeen(): boolean {
	try {
		return localStorage.getItem(TOUR_KEY) === '1';
	} catch {
		return true; // stockage indisponible : on ne l'impose pas à chaque ouverture
	}
}

export function setTourSeen(seen: boolean): void {
	try {
		if (seen) localStorage.setItem(TOUR_KEY, '1');
		else localStorage.removeItem(TOUR_KEY);
	} catch {
		// Stockage indisponible : tant pis
	}
}

// Chaque étape éclaire un élément de la page du plan (target : un sélecteur CSS).
// Un élément absent (pas encore de plan…) : l'étape s'affiche au milieu.
export const tourSteps = [
	{
		title: 'Bienvenue dans ton carnet',
		text: 'Un petit tour en quelques étapes pour trouver tes repères. Tu pourras le revoir depuis Plus.'
	},
	{
		target: 'svg[aria-label="Plan du jardin"]',
		title: 'Le plan',
		text: "Ton jardin vu du dessus. Touche un bac ou une plante pour voir ce qu'il contient ; pince à deux doigts pour zoomer."
	},
	{
		target: 'nav.segmented',
		title: 'Plan, liste, calendrier',
		text: "Trois façons de voir le jardin : où sont les plantes, lesquelles, et ce qu'il y a à faire, quand."
	},
	{
		target: 'nav.bottom-nav .add',
		title: 'Le « + »',
		text: "Le bouton le plus utile : noter, prendre une photo, récolter ou planter, depuis n'importe quelle page."
	},
	{
		target: 'nav.bottom-nav',
		title: 'Les grandes parties',
		text: "Le jardin, le journal (tout ce qui s'est passé), le catalogue de tes plantes, et Plus : réglages, tâches, rappels, sauvegarde."
	},
	{
		target: '.garden-bar .help',
		title: 'Le « ? »',
		text: 'Sur chaque page, il explique à quoi sert chaque bouton. Bonne saison au jardin !'
	}
];
