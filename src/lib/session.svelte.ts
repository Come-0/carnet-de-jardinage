// État partagé : qui est connecté ?
// Le suffixe .svelte.ts permet d'utiliser $state en dehors d'un composant.
import { onUserChange, type User } from './data/auth';

export const session = $state<{ user: User | null; ready: boolean }>({
	user: null, // la personne connectée, ou null
	ready: false // passe à true dès qu'on sait si quelqu'un est connecté
});

// Tient `session` à jour. À appeler une seule fois, au démarrage de l'appli.
export function watchSession(): void {
	onUserChange((user) => {
		session.user = user;
		session.ready = true;
	});
}