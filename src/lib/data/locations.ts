// Emplacements d'un jardin : lire la liste et en créer.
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

const COLUMNS = 'id, name, kind, zone_id, substrate, is_mobile';

export async function listLocations(gardenId: string): Promise<GardenLocation[]> {
	// table 'locations', colonnes id, name, kind, zone_id, substrate, is_mobile,
	// seulement pour ce jardin, triées par nom
    const{data, error} = await supabase
        .from('locations')
        .select(COLUMNS)
        .eq('garden_id', gardenId)
        .order('name')
    if (error) throw new Error(error.message);
    return data;
}

export async function createLocation(
    gardenId: string, 
    fields: NewLocation
): Promise<GardenLocation> {
	// insérer la ligne, récupérer les mêmes colonnes que ci-dessus, une seule ligne
    const { data, error } = await supabase
        .from('locations')
        .insert({ garden_id: gardenId, ...fields })
        .select(COLUMNS)
        .single();
    if (error) throw new Error(error.message);
    return data;
}