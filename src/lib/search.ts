// Recherche par écrit, tolérante : sans tenir compte des majuscules ni des accents,
// et dans n'importe quel ordre (« coeur boeuf » trouve « Tomate Cœur de bœuf »).

// Le texte « à plat » : minuscules, sans accents, œ → oe, æ → ae.
// normalize('NFD') sépare chaque lettre de son accent (é → e + ´) ;
// la plage \u0300-\u036f regroupe ces accents détachés, qu'on efface.
export function flatten(text: string): string {
	return text
		.toLowerCase()
		.replace(/œ/g, 'oe')
		.replace(/æ/g, 'ae')
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '');
}

// Le texte contient-il tous les mots cherchés ? (une recherche vide trouve tout)
export function matches(text: string, query: string): boolean {
	const words = flatten(query).split(/\s+/).filter(Boolean);
	const haystack = flatten(text);
	return words.every((word) => haystack.includes(word));
}
