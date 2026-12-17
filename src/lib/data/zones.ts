// Zones d'un jardin : lire la liste, en créer, les modifier.
import { supabase } from './supabase';

// Les expositions possibles, telles que la base les stocke
export type Exposure = 'sun' | 'part_shade' | 'shade' | 'indoor';

// Le texte à afficher pour chaque exposition
export const exposureLabels: Record<Exposure, string> = {
	sun: 'Plein soleil',
	part_shade: 'Mi-ombre',
	shade: 'Ombre',
	indoor: 'Intérieur'
};

// Ce que l'appli manipule pour une zone
export type Zone = {
	id: string;
	name: string;
	exposure: Exposure | null; // null = exposition non précisée
};

// Les zones d'un jardin, triées par nom
export async function listZones(gardenId: string): Promise<Zone[]> {
	// 1. dans la table 'zones', lire les colonnes id, name, exposure,
	//    seulement pour ce jardin, triées par nom
    const{data, error} = await supabase
        .from('zones')
        .select('id, name, exposure')
        .eq('garden_id', gardenId)
        .order('name')
	// 2. s'il y a une erreur, la lancer
    if (error) throw new Error(error.message);
	// 3. renvoyer les données
    return data;
}

// Crée une zone dans un jardin et la renvoie
export async function createZone(
	gardenId: string,
	name: string,
	exposure: Exposure | null
): Promise<Zone> {
    const { data, error } = await supabase
        .from('zones')
        .insert({ garden_id: gardenId, name, exposure }) // noms des colonnes de la base
        .select('id, name, exposure') // ce que contient le type Zone
        .single(); // une seule ligne : celle qu'on vient de créer
	// 2. s'il y a une erreur, la lancer
    if (error) throw new Error(error.message);
	// 3. renvoyer les données
    return data;
}

// Modifie le nom et l'exposition d'une zone
export async function updateZone(id: string, name: string, exposure: Exposure | null): Promise<void> {
	const { error } = await supabase.from('zones').update({ name, exposure }).eq('id', id);
	if (error) throw new Error(error.message);
}

// Supprime une zone. Ses emplacements restent, sans zone.
// Refusé si un pot y a été déplacé un jour (l'historique des déplacements la garde) :
// le code 23503 signale qu'une autre table y fait encore référence.
export async function deleteZone(id: string): Promise<void> {
	const { error } = await supabase.from('zones').delete().eq('id', id);
	if (error?.code === '23503') {
		throw new Error("Cette zone figure dans l'historique des déplacements d'un pot : on la garde pour ne pas perdre cet historique.");
	}
	if (error) throw new Error(error.message);
}
