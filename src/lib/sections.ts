// Les quatre sections de la barre du bas, dans leur ordre de gauche à droite.
// Sert à la barre (quel bouton allumer) et aux animations de changement de page
// (vers la droite ou vers la gauche, selon qu'on avance ou qu'on recule).
import { resolve } from '$app/paths';

export const SECTIONS = ['jardin', 'journal', 'graines', 'plus'] as const;
// typeof SECTIONS[number] : l'un des quatre textes ci-dessus
export type Section = (typeof SECTIONS)[number];

// La section d'une adresse. Les réglages d'un jardin et le catalogue sont rangés dans « Plus ».
export function sectionOf(path: string): Section {
	if (path.includes('/journal')) return 'journal';
	if (path.startsWith(resolve('/graines'))) return 'graines';
	if (path.startsWith(resolve('/plus')) || path.startsWith(resolve('/catalogue')) || path.includes('/reglages')) {
		return 'plus';
	}
	return 'jardin';
}
