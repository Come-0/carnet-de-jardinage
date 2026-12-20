// Une photo prise depuis le plan, en attente d'être ajoutée au journal.
//
// Le bouton 📷 du plan ouvre l'appareil photo tout de suite (sans passer par la
// fiche), puis ouvre la fiche de la plante. Une adresse ne peut pas transporter un
// fichier : la photo attend donc ici, dans une simple variable du module (elle reste
// en mémoire tant que l'appli est ouverte), et la fiche vient la chercher.

let pending: { plantingId: string; file: File } | null = null;

export function setPendingPhoto(plantingId: string, file: File): void {
	pending = { plantingId, file };
}

// Récupère (et retire) la photo en attente pour cette plantation, s'il y en a une
export function takePendingPhoto(plantingId: string): File | null {
	if (!pending || pending.plantingId !== plantingId) return null;
	const file = pending.file;
	pending = null;
	return file;
}
