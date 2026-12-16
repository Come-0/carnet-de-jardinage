// Emplacements d'un jardin : lire, créer, déplacer.
import { supabase } from './supabase';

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
};

// Ce qu'on fournit pour créer un emplacement : tout, sauf l'id que la base fabrique
export type NewLocation = {
	name: string;
	kind: LocationKind;
	zone_id: string | null;
	substrate: string | null;
	is_mobile: boolean;
};

// Les colonnes lues pour un emplacement, partagées par les fonctions ci-dessous
const COLUMNS = 'id, name, kind, zone_id, substrate, is_mobile';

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
