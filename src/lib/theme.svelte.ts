// Le thème de l'appli : automatique (comme le téléphone ou l'ordinateur), clair ou sombre.
// Le choix est retenu par le navigateur (localStorage) et posé sur <html> sous
// la forme data-theme="light" ou "dark" ; app.css s'en sert pour choisir les
// couleurs (sans data-theme : celles du système).
// Au chargement, un petit script dans app.html pose data-theme AVANT l'affichage,
// pour éviter un éclair de page claire quand on a choisi le sombre.

export type ThemeChoice = 'auto' | 'light' | 'dark';

const STORAGE_KEY = 'carnet.theme';

function readStored(): ThemeChoice {
	try {
		const value = localStorage.getItem(STORAGE_KEY);
		return value === 'light' || value === 'dark' ? value : 'auto';
	} catch {
		return 'auto';
	}
}

export const theme = $state<{ choice: ThemeChoice }>({ choice: readStored() });

export function setTheme(choice: ThemeChoice): void {
	theme.choice = choice;
	try {
		if (choice === 'auto') localStorage.removeItem(STORAGE_KEY);
		else localStorage.setItem(STORAGE_KEY, choice);
	} catch {
		// Pas de mémoire disponible : le choix vaudra jusqu'à la fermeture
	}
	// dataset.theme correspond à l'attribut data-theme ; delete le retire
	if (choice === 'auto') delete document.documentElement.dataset.theme;
	else document.documentElement.dataset.theme = choice;
}
