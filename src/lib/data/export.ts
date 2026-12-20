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
	'seeds',
	'tasks'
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

// ================================================================
// Sauvegarde complète : les données ET les photos, dans un seul fichier zip
// ================================================================
// Le fichier JSON ne contient que le « chemin » de chaque photo dans le stockage
// Supabase, pas l'image : si le stockage disparaissait, les photos seraient perdues.
// Ici, on télécharge chaque photo et on range tout dans un zip :
//   donnees.json          toutes les tables (comme la sauvegarde simple)
//   photos/<chemin>.jpg   chaque photo, sous le même chemin que dans le stockage
//   LISEZMOI.txt          ce que contient le fichier
// fflate est une petite bibliothèque qui fabrique des zip dans le navigateur.
import { zipSync, strToU8 } from 'fflate';

export async function exportWithPhotos(
	onProgress: (done: number, total: number) => void
): Promise<{ zip: Uint8Array; photoCount: number; missing: string[] }> {
	const data = await exportAllData();
	// Les chemins des photos, lus dans les notes du journal
	const paths = (data.journal_entries as { photo_path: string | null }[])
		.map((entry) => entry.photo_path)
		.filter((path): path is string => !!path);

	// Le contenu du zip : nom du fichier → [octets, réglages]. level 0 : les photos
	// sont déjà compressées (JPEG), les recompresser prendrait du temps pour rien.
	const files: Record<string, [Uint8Array, { level: 0 | 6 }]> = {};
	const missing: string[] = []; // les photos qu'on n'a pas pu télécharger
	let done = 0;
	onProgress(0, paths.length);
	// Quatre téléchargements à la fois : plus rapide qu'un par un, sans saturer le téléphone
	const queue = [...paths];
	async function worker() {
		while (queue.length > 0) {
			const path = queue.shift()!;
			const { data: blob, error } = await supabase.storage.from('photos').download(path);
			if (error || !blob) missing.push(path);
			else files[`photos/${path}`] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
			done++;
			onProgress(done, paths.length);
		}
	}
	await Promise.all([worker(), worker(), worker(), worker()]);

	files['donnees.json'] = [strToU8(JSON.stringify(data, null, 2)), { level: 6 }];
	const readme = [
		'Carnet de jardinage : sauvegarde complète',
		'',
		'donnees.json : toutes les tables (jardins, plantations, journal, récoltes, graines…).',
		'photos/ : les photos du journal. Le chemin de chaque photo est celui indiqué',
		'dans donnees.json (journal_entries → photo_path).',
		missing.length ? `\nPhotos introuvables au moment de la sauvegarde : ${missing.join(', ')}` : ''
	].join('\n');
	files['LISEZMOI.txt'] = [strToU8(readme), { level: 6 }];
	return { zip: zipSync(files), photoCount: paths.length - missing.length, missing };
}

// Fait télécharger un fichier quelconque (ici le zip) par le navigateur
export function downloadBytes(bytes: Uint8Array, fileName: string, type: string): void {
	// slice() : une copie dans un tableau tout neuf, que Blob accepte sans discuter
	const blob = new Blob([bytes.slice()], { type });
	const url = URL.createObjectURL(blob);
	const link = document.createElement('a');
	link.href = url;
	link.download = fileName;
	link.click();
	// On laisse au navigateur le temps de commencer le téléchargement avant de libérer l'adresse
	setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
