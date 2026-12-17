// Catalogue : les espèces et leurs variétés.
// Le catalogue appartient au compte, pas à un jardin : il te suit si tu changes de jardin.
import { supabase } from './supabase';
import { uniqueSorted } from './locations.ts';

// --- Les listes de choix, avec leurs libellés en français ---

// Taille adulte, par fourchette (09_catalogue_graines.sql)
export type SizeRange = 'xs' | 's' | 'm' | 'l' | 'xl' | 'xxl';
export const sizeLabels: Record<SizeRange, string> = {
	xs: 'moins de 30 cm',
	s: '30 à 60 cm',
	m: '60 cm à 1 m',
	l: '1 à 2 m',
	xl: '2 à 5 m',
	xxl: 'plus de 5 m'
};
// L'ordre des tailles, pour trier de la plus petite à la plus grande
const sizeOrder: SizeRange[] = ['xs', 's', 'm', 'l', 'xl', 'xxl'];

// Exposition conseillée pour une variété
export type SunNeed = 'sun' | 'sun_part' | 'part_shade' | 'part_shade_shade' | 'shade';
export const sunNeedLabels: Record<SunNeed, string> = {
	sun: 'Plein soleil',
	sun_part: 'Soleil à mi-ombre',
	part_shade: 'Mi-ombre',
	part_shade_shade: 'Mi-ombre à ombre',
	shade: 'Ombre'
};

// Toxicité d'une variété
export type Toxicity = 'none' | 'irritant' | 'toxic' | 'very_toxic';
export const toxicityLabels: Record<Toxicity, string> = {
	none: 'Non toxique',
	irritant: 'Irritante au contact',
	toxic: 'Toxique si avalée',
	very_toxic: 'Très toxique'
};
// Faut-il afficher un avertissement ?
export function isDangerous(toxicity: Toxicity | null): boolean {
	return toxicity !== null && toxicity !== 'none';
}

// --- Les types ---

// Les champs d'une variété, tels que la base les range
type VarietyColumns = {
	id: string;
	name: string; // ex. Cœur de bœuf
	notes: string | null;
	link: string | null; // adresse d'une page de conseils de culture
	exposure: SunNeed | null;
	toxicity: Toxicity | null;
	toxicity_notes: string | null; // ex. « baies ; toxique pour les chats »
};

// Une variété, avec le nom de son espèce
export type Variety = VarietyColumns & {
	species_id: string;
	species_name: string; // ex. Tomate
};

// Une espèce, avec la liste de ses variétés
export type Species = {
	id: string;
	name: string;
	tags: string[]; // usages : aromatique, médicinal, ornementale…
	size_range: SizeRange | null;
	perennial: boolean; // vivace ?
	created_at: string;
	varieties: VarietyColumns[];
};

// Ce qu'on fournit pour créer ou modifier une espèce, ou une variété
export type SpeciesFields = Pick<Species, 'name' | 'tags' | 'size_range' | 'perennial'>;
export type VarietyFields = Omit<VarietyColumns, 'id'>;

// Les colonnes d'une variété, partagées par les lectures ci-dessous
const VARIETY_COLUMNS = 'id, name, notes, link, exposure, toxicity, toxicity_notes';

// Traduit les erreurs de la base qu'on peut rencontrer dans le catalogue
function inFrench(error: { code: string; message: string }, what: 'espèce' | 'variété'): string {
	if (error.code === '23505') {
		return what === 'espèce'
			? 'Cette espèce est déjà dans ton catalogue.'
			: 'Cette variété existe déjà pour cette espèce.';
	}
	return error.message;
}

// Le nom à afficher pour une variété : « Tomate · Cœur de bœuf », ou juste
// « Lavande » quand la variété n'est pas précisée (« Commune »)
export function varietyLabel(variety: { name: string; species_name: string }): string {
	return variety.name === 'Commune' ? variety.species_name : `${variety.species_name} · ${variety.name}`;
}

// --- Les lectures ---

// Les espèces de MON catalogue, chacune avec ses variétés, triées par nom.
// `varieties(…)` demande à Supabase de joindre les variétés de chaque espèce :
// il suit le lien varieties.species_id → species.id.
export async function listMySpecies(userId: string): Promise<Species[]> {
	const { data, error } = await supabase
		.from('species')
		.select(`id, name, tags, size_range, perennial, created_at, varieties(${VARIETY_COLUMNS})`)
		.eq('owner_id', userId)
		.order('name');
	if (error) throw new Error(error.message);
	// Trie aussi les variétés de chaque espèce par nom
	for (const species of data) {
		species.varieties.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
	}
	return data as Species[];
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
		exposure: row.exposure,
		toxicity: row.toxicity,
		toxicity_notes: row.toxicity_notes,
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
		.select(`${VARIETY_COLUMNS}, species_id, species(name)`);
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
		.select(`${VARIETY_COLUMNS}, species_id, species(name)`)
		.eq('id', id)
		.single();
	if (error?.code === 'PGRST116') throw new Error('Variété introuvable.');
	if (error) throw new Error(error.message);
	return toVariety(data);
}

// --- Les écritures ---
// La base range elle-même les noms (majuscule au début, sans espaces autour)
// et les tags (sans doublons) : voir 09_catalogue_graines.sql.

// Ajoute une espèce à mon catalogue et renvoie son identifiant
// (la base renseigne owner_id toute seule)
export async function createSpecies(fields: SpeciesFields): Promise<string> {
	const { data, error } = await supabase.from('species').insert(fields).select('id').single();
	if (error) throw new Error(inFrench(error, 'espèce'));
	return data.id;
}

// Modifie une espèce
export async function updateSpecies(id: string, fields: SpeciesFields): Promise<void> {
	const { error } = await supabase.from('species').update(fields).eq('id', id);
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

// --- Les tags (usages) ---

// Tous les tags de mon catalogue, avec le nombre d'espèces qui portent chacun,
// par ordre alphabétique : [{ tag: 'Aromatique', count: 6 }, …]
export function tagCounts(speciesList: Species[]): { tag: string; count: number }[] {
	const counts = new Map<string, number>();
	for (const species of speciesList) {
		for (const tag of species.tags) counts.set(tag, (counts.get(tag) ?? 0) + 1);
	}
	return [...counts.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => a.tag.localeCompare(b.tag, 'fr'));
}

// Les tags à proposer quand on décrit une espèce : ceux déjà utilisés, et quelques courants
export function tagSuggestions(speciesList: Species[]): string[] {
	const used = speciesList.flatMap((species) => species.tags); // flatMap : les listes mises bout à bout
	return uniqueSorted([...used, 'Aromatique', 'Comestible', 'Médicinal', 'Ornementale', 'Fruitier', 'Légume']);
}

// Renomme un tag dans tout mon catalogue (deux tags devenus identiques fusionnent)
export async function renameTag(oldName: string, newName: string): Promise<void> {
	const { error } = await supabase.rpc('rename_tag', { old_name: oldName, new_name: newName });
	if (error) throw new Error(error.message);
}

// Retire un tag de toutes mes espèces
export async function deleteTag(name: string): Promise<void> {
	const { error } = await supabase.rpc('delete_tag', { tag_name: name });
	if (error) throw new Error(error.message);
}

// --- Tri ---

export type SpeciesSort = 'name' | 'size' | 'recent';

// Une copie triée de la liste (sort modifie la liste ; on trie donc une copie, [...liste])
export function sortSpecies(list: Species[], by: SpeciesSort): Species[] {
	const copy = [...list];
	if (by === 'recent') return copy.sort((a, b) => b.created_at.localeCompare(a.created_at));
	if (by === 'size') {
		// Les espèces sans taille vont à la fin (rang 99)
		const rank = (s: Species) => (s.size_range ? sizeOrder.indexOf(s.size_range) : 99);
		return copy.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr'));
	}
	return copy.sort((a, b) => a.name.localeCompare(b.name, 'fr'));
}

// --- Suppressions ---
// Refusées si une plantation utilise la variété (code 23503) : l'historique d'abord.

const PLANTED = 'Cette plante a des plantations : supprime-les d\'abord, ou change leur variété.';

// Supprime une espèce et toutes ses variétés (et les graines de ces variétés)
export async function deleteSpecies(id: string): Promise<void> {
	const { error } = await supabase.from('species').delete().eq('id', id);
	if (error?.code === '23503') throw new Error(PLANTED);
	if (error) throw new Error(error.message);
}

// Supprime une variété (et ses graines). Si c'était la dernière de son espèce,
// on remet une variété « Commune », pour que l'espèce reste plantable.
export async function deleteVariety(variety: { id: string; species_id: string }): Promise<void> {
	const { error } = await supabase.from('varieties').delete().eq('id', variety.id);
	if (error?.code === '23503') throw new Error(PLANTED);
	if (error) throw new Error(error.message);
	// count: 'exact', head: true : la base renvoie seulement le nombre de lignes, sans les lignes
	const { count } = await supabase
		.from('varieties')
		.select('id', { count: 'exact', head: true })
		.eq('species_id', variety.species_id);
	if (count === 0) {
		await supabase.from('varieties').insert({ species_id: variety.species_id, name: 'Commune' });
	}
}
