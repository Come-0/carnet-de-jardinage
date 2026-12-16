// Catalogue : les espèces et leurs variétés.
// Le catalogue appartient au compte, pas à un jardin : il te suit si tu changes de jardin.
import { supabase } from './supabase';
import { uniqueSorted } from './locations.ts';

// Une variété, avec le nom de son espèce
export type Variety = {
	id: string;
	name: string; // ex. Cœur de bœuf
	notes: string | null;
	link: string | null; // adresse d'une page de conseils de culture
	species_id: string;
	species_name: string; // ex. Tomate
};

// Une espèce, avec la liste de ses variétés
export type Species = {
	id: string;
	name: string;
	category: string | null; // texte libre : légume, aromatique, fleur…
	varieties: { id: string; name: string; notes: string | null; link: string | null }[];
};

// Ce qu'on fournit pour créer ou modifier une variété
export type VarietyFields = { name: string; notes: string | null; link: string | null };

// Traduit les erreurs de la base qu'on peut rencontrer dans le catalogue
function inFrench(error: { code: string; message: string }, what: 'espèce' | 'variété'): string {
	if (error.code === '23505') {
		return what === 'espèce'
			? 'Cette espèce est déjà dans ton catalogue.'
			: 'Cette variété existe déjà pour cette espèce.';
	}
	return error.message;
}

// Les espèces de MON catalogue, chacune avec ses variétés, triées par nom.
// `varieties(id, name, notes)` demande à Supabase de joindre les variétés
// de chaque espèce : il suit le lien varieties.species_id → species.id.
export async function listMySpecies(userId: string): Promise<Species[]> {
	const { data, error } = await supabase
		.from('species')
		.select('id, name, category, varieties(id, name, notes, link)')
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
		link: row.link,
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
		.select('id, name, notes, link, species_id, species(name)');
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
		.select('id, name, notes, link, species_id, species(name)')
		.eq('id', id)
		.single();
	if (error?.code === 'PGRST116') throw new Error('Variété introuvable.');
	if (error) throw new Error(error.message);
	return toVariety(data);
}

// Ajoute une espèce à mon catalogue (la base renseigne owner_id toute seule)
export async function createSpecies(name: string, category: string): Promise<void> {
	const { error } = await supabase.from('species').insert({ name, category: category || null });
	if (error) throw new Error(inFrench(error, 'espèce'));
}

// Modifie le nom et la catégorie d'une espèce
export async function updateSpecies(id: string, name: string, category: string): Promise<void> {
	const { error } = await supabase
		.from('species')
		.update({ name, category: category || null })
		.eq('id', id);
	if (error) throw new Error(inFrench(error, 'espèce'));
}

// Ajoute une variété à une espèce de mon catalogue.
// Si l'espèce n'avait que sa variété « Commune », jamais plantée, la base la
// supprime d'elle-même (08_ameliorations.sql) : plus d'espèce en double.
export async function createVariety(speciesId: string, fields: VarietyFields): Promise<void> {
	const { error } = await supabase.from('varieties').insert({ species_id: speciesId, ...fields });
	if (error) throw new Error(inFrench(error, 'variété'));
}

// Modifie une variété
export async function updateVariety(id: string, fields: VarietyFields): Promise<void> {
	const { error } = await supabase.from('varieties').update(fields).eq('id', id);
	if (error) throw new Error(inFrench(error, 'variété'));
}

// Les catégories à proposer : celles déjà utilisées dans mon catalogue, et les courantes
export function categorySuggestions(speciesList: Species[]): string[] {
	const used = speciesList.map((species) => species.category).filter((c) => c !== null);
	return uniqueSorted([...used, 'Légume', 'Aromatique', 'Fleur', 'Fruit']);
}
