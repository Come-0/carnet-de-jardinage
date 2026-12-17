// Jardins : lire la liste, en créer, les modifier, les supprimer.
import { supabase } from './supabase';
import { photoPathsOf, removePhotos } from './photos.ts';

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

// Un jardin précis, par son identifiant
export async function getGarden(id: string): Promise<Garden> {
	const { data, error } = await supabase
		.from('gardens')
		.select('id, name, town')
		.eq('id', id) // where id = …
		.single();
	if (error?.code === 'PGRST116') throw new Error('Jardin introuvable.'); // aucune ligne
	if (error) throw new Error(error.message);
	return data;
}

// Modifie le nom et la commune d'un jardin
export async function updateGarden(id: string, name: string, town: string): Promise<void> {
	const { error } = await supabase
		.from('gardens')
		.update({ name, town: town || null })
		.eq('id', id);
	if (error) throw new Error(error.message);
}

// Un membre d'un jardin, tel que la fonction SQL le renvoie
export type Member = {
	user_id: string;
	email: string;
	role: 'owner' | 'member'; // propriétaire ou simple membre
};

// Les membres d'un jardin, avec leur e-mail (fonction SQL list_garden_members)
export async function listMembers(gardenId: string): Promise<Member[]> {
	const { data, error } = await supabase.rpc('list_garden_members', { target_garden: gardenId });
	if (error) throw new Error(error.message);
	return data;
}

// Ajoute un membre par son e-mail (fonction SQL add_garden_member).
// Les messages d'erreur, en français, viennent de la fonction SQL.
export async function addMember(gardenId: string, email: string): Promise<void> {
	const { error } = await supabase.rpc('add_garden_member', {
		target_garden: gardenId,
		member_email: email
	});
	if (error) throw new Error(error.message);
}

// Supprime un jardin et TOUT ce qu'il contient (zones, emplacements, plantations,
// journal, récoltes…) : la base enchaîne les suppressions (« on delete cascade »).
// Seul son propriétaire peut le faire (règle gardens_delete). On efface aussi ses photos.
export async function deleteGarden(id: string): Promise<void> {
	const { data: plantings, error: readError } = await supabase.from('plantings').select('id').eq('garden_id', id);
	if (readError) throw new Error(readError.message);
	const paths = await photoPathsOf(plantings.map((p) => p.id));
	// .select('id') : la base renvoie les lignes supprimées ; aucune = pas le droit
	const { data, error } = await supabase.from('gardens').delete().eq('id', id).select('id');
	if (error) throw new Error(error.message);
	if (data.length === 0) throw new Error('Seul le propriétaire du jardin peut le supprimer.');
	await removePhotos(paths);
}
