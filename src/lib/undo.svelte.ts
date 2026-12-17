// « Supprimé · Annuler » : supprimer tout de suite, avec quelques secondes
// pour se rétracter, au lieu de demander « Tu es sûr ? » avant.
//
// Le principe :
// 1. on CACHE l'élément tout de suite (la page le retire de sa liste) ;
// 2. un bandeau « Note supprimée · Annuler » s'affiche pendant 6 secondes ;
// 3. sans « Annuler », la vraie suppression part dans la base à la fin du délai ;
//    avec « Annuler », on remet l'élément et rien n'est envoyé.
//
// Une seule suppression attend à la fois : en lancer une autre envoie
// d'abord la précédente. Changer de page ou quitter l'appli aussi (voir UndoBar).

const DELAY_MS = 6000;

type Pending = {
	id: number; // un numéro unique, pour ne pas confondre deux suppressions
	run: () => Promise<void>; // la vraie suppression
	restore: () => void; // remettre l'élément affiché
	timer: ReturnType<typeof setTimeout>; // le minuteur de setTimeout
};

// Ce que le bandeau affiche (le reste n'a pas besoin d'être réactif)
export const undoState = $state<{ label: string | null; error: string | null }>({
	label: null,
	error: null
});

let pending: Pending | null = null;
let counter = 0;

// Lance une suppression annulable.
// label : le texte du bandeau (« Note supprimée ») ; hide : retire l'élément
// de l'écran ; run : supprime dans la base ; restore : le remet à l'écran.
export function deleteWithUndo(
	label: string,
	hide: () => void,
	run: () => Promise<void>,
	restore: () => void
): void {
	flushUndo(); // la suppression précédente part maintenant
	hide();
	counter += 1;
	const id = counter;
	// setTimeout(fonction, délai) : appelle la fonction une fois, après le délai (en ms)
	const timer = setTimeout(() => commit(id), DELAY_MS);
	pending = { id, run, restore, timer };
	undoState.label = label;
	undoState.error = null;
}

// La vraie suppression. En cas d'échec (pas de réseau, refus de la base),
// on remet l'élément et on affiche l'erreur dans le bandeau.
async function commit(id: number): Promise<void> {
	if (!pending || pending.id !== id) return; // déjà annulée ou déjà envoyée
	const job = pending;
	pending = null;
	undoState.label = null;
	try {
		await job.run();
	} catch (error) {
		job.restore();
		undoState.error = (error as Error).message;
	}
}

// Le bouton « Annuler » du bandeau
export function cancelUndo(): void {
	if (!pending) return;
	clearTimeout(pending.timer); // arrête le minuteur : la suppression ne partira pas
	pending.restore();
	pending = null;
	undoState.label = null;
}

// Envoie tout de suite la suppression en attente, s'il y en a une
export function flushUndo(): void {
	if (!pending) return;
	clearTimeout(pending.timer);
	void commit(pending.id); // void : on lance sans attendre la fin
}

export function dismissUndoError(): void {
	undoState.error = null;
}
