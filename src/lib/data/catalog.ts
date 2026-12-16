// Catalogue : les espèces et leurs variétés.
// Le catalogue appartient au compte, pas à un jardin : il te suit si tu changes de jardin.
import { supabase } from './supabase';

// Une variété, avec le nom de son espèce
export type Variety = {
	id: string;
	name: string; // ex. Cœur de bœuf
	notes: string | null;
	species_id: string;
	species_name: string; // ex. Tomate
};

// Une espèce, avec la liste de ses variétés
export type Species = {
	id: string;
	name: string;
	category: string | null; // texte libre : légume, aromatique, fleur…
	varieties: { id: string; name: string; notes: string | null }[];
};

// Les espèces de MON catalogue, chacune avec ses variétés, triées par nom.
// `varieties(id, name, notes)` demande à Supabase de joindre les variétés
// de chaque espèce : il suit le lien varieties.species_id → species.id.
export async function listMySpecies(userId: string): Promise<Species[]> {
	const { data, error } = await supabase
		.from('species')
		.select('id, name, category, varieties(id, name, notes)')
		.eq('owner_id', userId)
		.order('name');
	if (error) throw new Error(error.message);
	// Trie aussi les variétés de chaque espèce par nom
	for (const species of data) {
		species.varieties.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
	}
	return data;
}

// Transforme une ligne renvoyée par Supabase en Variety « à plat » :
// species.name devient species_name.
// `row: any` dit à TypeScript de ne pas vérifier cette ligne brute : il croit
// à tort que `species` est une liste, alors que Supabase renvoie un seul objet
// (chaque variété n'a qu'une espèce). Le type Variety renvoyé sert de contrat.
function toVariety(row: any): Variety {
	return {
		id: row.id,
		name: row.name,
		notes: row.notes,
		species_id: row.species_id,
		species_name: row.species.name
	};
}

// Toutes les variétés que je peux planter : les miennes, et celles des
// personnes avec qui je partage un jardin (les règles d'accès s'en occupent).
// Triées par espèce, puis par variété.
export async function listPlantableVarieties(): Promise<Variety[]> {
	const { data, error } = await supabase
		.from('varieties')
		.select('id, name, notes, species_id, species(name)');
	if (error) throw new Error(error.message);
	const varieties = data.map(toVariety);
	varieties.sort(
		(a, b) =>
			a.species_name.localeCompare(b.species_name, 'fr') || a.name.localeCompare(b.name, 'fr')
	);
	return varieties;
}

// Une variété précise, par son identifiant
export async function getVariety(id: string): Promise<Variety> {
	const { data, error } = await supabase
		.from('varieties')
		.select('id, name, notes, species_id, species(name)')
		.eq('id', id)
		.single();
	if (error?.code === 'PGRST116') throw new Error('Variété introuvable.');
	if (error) throw new Error(error.message);
	return toVariety(data);
}

// Ajoute une espèce à mon catalogue (la base renseigne owner_id toute seule)
export async function createSpecies(name: string, category: string): Promise<void> {
	const { error } = await supabase.from('species').insert({ name, category: category || null });
	if (error?.code === '23505') throw new Error('Cette espèce est déjà dans ton catalogue.');
	if (error) throw new Error(error.message);
}

// Ajoute une variété à une espèce de mon catalogue
export async function createVariety(speciesId: string, name: string, notes: string): Promise<void> {
	const { error } = await supabase
		.from('varieties')
		.insert({ species_id: speciesId, name, notes: notes || null });
	if (error?.code === '23505') throw new Error('Cette variété existe déjà pour cette espèce.');
	if (error) throw new Error(error.message);
}
