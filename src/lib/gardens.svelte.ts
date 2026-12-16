// État partagé : la liste de mes jardins.
// L'en-tête en fait des onglets, visibles sur toutes les pages ; la page
// d'accueil la recharge après avoir créé ou modifié un jardin.
// (Le suffixe .svelte.ts permet d'utiliser $state en dehors d'un composant.)
import { listGardens, type Garden } from './data/gardens';

export const myGardens = $state<{ list: Garden[] }>({ list: [] });

// Relit la liste dans la base
export async function refreshGardens(): Promise<void> {
	try {
		myGardens.list = await listGardens();
	} catch {
		// Sans réseau, l'en-tête garde simplement l'ancienne liste
	}
}
