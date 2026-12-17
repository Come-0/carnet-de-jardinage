// Emplacements d'un jardin : lire, créer, modifier, déplacer.
import { supabase } from './supabase';
import { formatNumber } from '#lib/format.ts';

// Les types d'emplacement, tels que la base les stocke
export type LocationKind = 'ground' | 'raised_bed' | 'pot' | 'other';

// Le texte à afficher pour chaque type
export const kindLabels: Record<LocationKind, string> = {
	ground: 'Pleine terre',
	raised_bed: 'Carré ou bac',
	pot: 'Pot ou jardinière',
	other: 'Autre'
};

// Un emplacement, tel que l'appli le manipule.
// (« Location » tout court est déjà pris par le navigateur : c'est l'adresse de la page.)
export type GardenLocation = {
	id: string;
	name: string;
	kind: LocationKind;
	zone_id: string | null; // zone actuelle, ou null
	substrate: string | null; // ex. terreau
	is_mobile: boolean; // un pot qu'on peut déplacer
	width_cm: number | null; // dimensions facultatives (rond : le diamètre dans width_cm)
	length_cm: number | null;
	is_round: boolean; // rond (12_emplacements_ronds.sql) : diamètre dans width_cm, pas de longueur
	covers_garden: boolean; // la pleine terre de tout le jardin (09_catalogue_graines.sql)
};

// Ce qu'on fournit pour créer ou modifier un emplacement : tout, sauf l'id et
// covers_garden, qui se change avec makeGardenGround / clearGardenGround.
// `Omit<GardenLocation, 'id' | …>` : le type GardenLocation, moins ces champs.
export type NewLocation = Omit<GardenLocation, 'id' | 'covers_garden'>;

// Les colonnes lues pour un emplacement, partagées par les fonctions ci-dessous
const COLUMNS = 'id, name, kind, zone_id, substrate, is_mobile, width_cm, length_cm, is_round, covers_garden';

// Les dimensions en texte : « 120 × 80 cm », « Ø 40 cm » (pot rond), ou ''
export function sizeText(location: { width_cm: number | null; length_cm: number | null; is_round?: boolean }): string {
	if (!location.width_cm) return '';
	// Rond : on affiche le rayon, c'est ce qu'on a saisi
	if (location.is_round) return `rayon ${formatNumber(location.width_cm / 2)} cm`;
	if (!location.length_cm) return `${formatNumber(location.width_cm)} cm`;
	return `${formatNumber(location.width_cm)} × ${formatNumber(location.length_cm)} cm`;
}

// Les emplacements d'un jardin, triés par nom
export async function listLocations(gardenId: string): Promise<GardenLocation[]> {
	const { data, error } = await supabase
		.from('locations')
		.select(COLUMNS)
		.eq('garden_id', gardenId)
		.order('name');
	if (error) throw new Error(error.message);
	return data;
}

// Crée un emplacement dans un jardin et le renvoie
export async function createLocation(gardenId: string, fields: NewLocation): Promise<GardenLocation> {
	const { data, error } = await supabase
		.from('locations')
		.insert({ garden_id: gardenId, ...fields })
		.select(COLUMNS)
		.single();
	if (error) throw new Error(error.message);
	return data;
}

// Modifie un emplacement
export async function updateLocation(id: string, fields: NewLocation): Promise<void> {
	const { error } = await supabase.from('locations').update(fields).eq('id', id);
	if (error) throw new Error(error.message);
}

// Fait de cet emplacement la pleine terre de tout le jardin : sur le plan, il
// couvre tout ce qui n'est ni bac ni pot. Ses plantations gardent leur place
// (la fonction SQL recalcule leurs positions).
export async function makeGardenGround(id: string): Promise<void> {
	const { error } = await supabase.rpc('make_garden_ground', { target_location: id });
	if (error) throw new Error(error.message);
}

// Redevient un emplacement ordinaire (à placer sur le plan)
export async function clearGardenGround(id: string): Promise<void> {
	const { error } = await supabase.from('locations').update({ covers_garden: false }).eq('id', id);
	if (error) throw new Error(error.message);
}

// Les substrats déjà utilisés dans tous mes jardins, pour les proposer dans une liste.
// On ajoute quelques valeurs courantes, puis on enlève les doublons sans tenir compte
// des majuscules (« Terreau » et « terreau » ne font qu'un).
export async function listSubstrates(): Promise<string[]> {
	const { data, error } = await supabase.from('locations').select('substrate').not('substrate', 'is', null);
	if (error) throw new Error(error.message);
	const used = data.map((row) => row.substrate as string);
	return uniqueSorted([...used, 'Terre du jardin', 'Terreau', 'Terreau et compost']);
}

// Enlève les doublons (sans tenir compte des majuscules ni des espaces en trop)
// et trie par ordre alphabétique. Partagée avec le catalogue (catégories).
export function uniqueSorted(values: string[]): string[] {
	// Une Map associe une clé à une valeur : ici « terreau » → « Terreau ».
	// Une clé déjà présente n'est pas remplacée : la première écriture gagne.
	const byKey = new Map<string, string>();
	for (const value of values) {
		const clean = value.trim();
		const key = clean.toLowerCase();
		if (clean && !byKey.has(key)) byKey.set(key, clean);
	}
	return [...byKey.values()].sort((a, b) => a.localeCompare(b, 'fr'));
}

// Déplace un emplacement (un pot) vers une autre zone, à une date donnée.
// La fonction SQL move_location enregistre le déplacement dans l'historique
// ET met à jour la zone actuelle, en une seule opération (voir 04_moves.sql).
export async function moveLocation(locationId: string, zoneId: string, date: string): Promise<void> {
	const { error } = await supabase.rpc('move_location', {
		target_location: locationId,
		new_zone: zoneId,
		move_date: date
	});
	if (error) throw new Error(error.message);
}

// Supprime un emplacement. Refusé s'il a des plantations, même terminées :
// elles font partie de l'historique (code 23503, voir deleteZone).
export async function deleteLocation(id: string): Promise<void> {
	const { error } = await supabase.from('locations').delete().eq('id', id);
	if (error?.code === '23503') {
		throw new Error(
			"Cet emplacement a des plantations (même terminées) : supprime-les ou change-les d'emplacement d'abord."
		);
	}
	if (error) throw new Error(error.message);
}
