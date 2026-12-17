// État partagé : la liste de mes jardins, et le jardin « en cours ».
// La barre du bas s'en sert pour ses liens Jardin et Journal, même depuis une
// page qui n'appartient à aucun jardin (Graines, Catalogue, Plus).
// (Le suffixe .svelte.ts permet d'utiliser $state en dehors d'un composant.)
import { listGardens, type Garden } from './data/gardens';

// loaded : passe à true après la première lecture (avant, une liste vide ne
// veut pas dire « aucun jardin », mais « pas encore chargée »)
export const myGardens = $state<{ list: Garden[]; loaded: boolean }>({ list: [], loaded: false });

// Le dernier jardin ouvert est retenu par le navigateur (localStorage : une
// petite mémoire propre à ce navigateur, qui survit à la fermeture de l'appli).
// try/catch : localStorage peut être refusé (navigation privée stricte).
const STORAGE_KEY = 'carnet.jardin-en-cours';

function readStored(): string | null {
	try {
		return localStorage.getItem(STORAGE_KEY);
	} catch {
		return null;
	}
}

const current = $state<{ id: string | null }>({ id: readStored() });

// À appeler quand on ouvre une page d'un jardin
export function setCurrentGarden(id: string): void {
	if (current.id === id) return;
	current.id = id;
	try {
		localStorage.setItem(STORAGE_KEY, id);
	} catch {
		// Pas de mémoire disponible : on retiendra seulement jusqu'à la fermeture
	}
}

// Le jardin en cours : le dernier ouvert s'il existe encore, sinon le premier
// de la liste, sinon null (aucun jardin). C'est une fonction et non une
// variable exportée : Svelte ne permet pas d'exporter un $derived d'un module,
// mais une fonction qui lit un $state reste « réactive » là où on l'appelle.
export function currentGardenId(): string | null {
	const list = myGardens.list;
	if (current.id && list.some((garden) => garden.id === current.id)) return current.id;
	return list[0]?.id ?? null;
}

// Relit la liste dans la base
export async function refreshGardens(): Promise<void> {
	try {
		myGardens.list = await listGardens();
	} catch {
		// Sans réseau, on garde simplement l'ancienne liste
	} finally {
		myGardens.loaded = true;
	}
}
