// Sauvegarde : toutes mes données, table par table, dans un seul fichier.
// Utile comme copie de secours, pour analyser les données en Python plus tard,
// ou pour les transférer un jour vers le Raspberry Pi.
import { supabase } from './supabase';

// Les tables à sauvegarder, dans l'ordre où il faudrait les recréer.
// `as const` fige la liste : TypeScript connaît chaque nom exactement.
const TABLES = [
	'gardens',
	'garden_members',
	'zones',
	'locations',
	'moves',
	'species',
	'varieties',
	'plantings',
	'journal_entries',
	'harvests',
	'seeds'
] as const;

// Lit chaque table en entier (les règles d'accès ne renvoient que mes données).
// Supabase renvoie au plus 1 000 lignes par demande : largement assez pour un jardin.
export async function exportAllData(): Promise<Record<string, unknown[]>> {
	const result: Record<string, unknown[]> = {};
	for (const table of TABLES) {
		const { data, error } = await supabase.from(table).select('*');
		if (error) throw new Error(`${table} : ${error.message}`);
		result[table] = data;
	}
	return result;
}

// Fait télécharger des données par le navigateur, sous forme de fichier JSON
export function downloadJson(data: unknown, fileName: string): void {
	const text = JSON.stringify(data, null, 2); // 2 : indentation, pour un fichier lisible
	const blob = new Blob([text], { type: 'application/json' }); // un « fichier » en mémoire
	const url = URL.createObjectURL(blob); // une adresse temporaire vers ce fichier
	const link = document.createElement('a'); // un lien invisible…
	link.href = url;
	link.download = fileName; // …qui télécharge au lieu d'ouvrir
	link.click(); // on clique dessus depuis le code
	URL.revokeObjectURL(url); // on libère l'adresse temporaire
}
