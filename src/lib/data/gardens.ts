// Jardins : lire la liste et en créer.
import { supabase } from './supabase';

// Ce que l'appli manipule pour un jardin
export type Garden = {
	id: string;
	name: string;
	town: string | null; // null = commune non renseignée
};

// Les jardins dont la personne connectée est membre.
// Pas besoin de filtrer ici : les règles d'accès (RLS) ne renvoient que ceux-là.
export async function listGardens(): Promise<Garden[]> {
	const { data, error } = await supabase
		.from('gardens') // dans la table gardens…
		.select('id, name, town') // …lire ces trois colonnes…
		.order('name'); // …triées par nom
	if (error) throw new Error(error.message);
	return data;
}

// Crée un jardin et le renvoie.
// La base inscrit automatiquement son créateur comme propriétaire (déclencheur de l'étape 3).
export async function createGarden(name: string, town: string): Promise<Garden> {
	const { data, error } = await supabase
		.from('gardens')
		.insert({ name, town: town || null }) // commune vide → null
		.select('id, name, town') // renvoyer la ligne créée…
		.single(); // …une seule, pas une liste
	if (error) throw new Error(error.message);
	return data;
}