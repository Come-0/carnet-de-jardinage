<!--
	Formulaire d'un emplacement : sert à le créer ET à le modifier.
	- Sans `location` : formulaire vide, pour un nouvel emplacement.
	- Avec `location` : prérempli, avec un bouton Annuler.
	Le substrat propose la liste des substrats déjà utilisés (une <datalist>),
	tout en acceptant une nouvelle valeur, qui rejoindra la liste.
-->
<script lang="ts">
	import type { GardenLocation, LocationKind, NewLocation } from '#lib/data/locations.ts';
	import type { Zone } from '#lib/data/zones.ts';

	type Props = {
		location?: GardenLocation | null; // l'emplacement à modifier (rien : nouveau)
		zones: Zone[];
		substrates: string[]; // les substrats à proposer
		submitLabel: string;
		onsave: (fields: NewLocation) => Promise<void>;
		oncancel?: () => void;
	};
	let { location = null, zones, substrates, submitLabel, onsave, oncancel }: Props = $props();

	// Un identifiant unique pour la liste de suggestions : la page peut afficher
	// plusieurs formulaires à la fois, et deux éléments ne doivent pas avoir le même id
	const uid = $props.id();

	// Les cases, préremplies avec l'emplacement à modifier (voir ZoneForm.svelte)
	// svelte-ignore state_referenced_locally
	const initial = location;
	let name = $state(initial?.name ?? '');
	let kind = $state<LocationKind>(initial?.kind ?? 'ground');
	let zoneId = $state<string | null>(initial?.zone_id ?? null);
	let substrate = $state(initial?.substrate ?? '');
	let isMobile = $state(initial?.is_mobile ?? false);
	let widthCm = $state<number | null>(initial?.width_cm ?? null);
	let lengthCm = $state<number | null>(initial?.length_cm ?? null);
	let busy = $state(false);

	// Un pot mobile déjà créé change de zone avec « Déplacer un pot » (pour garder
	// l'historique des déplacements) : ici, on n'y touche pas
	const zoneLocked = $derived(initial !== null && initial.is_mobile);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		try {
			await onsave({
				name,
				kind,
				zone_id: zoneId,
				substrate: substrate.trim() || null,
				is_mobile: isMobile,
				// Une case nombre vidée peut donner undefined ou 0 : on range null
				width_cm: widthCm || null,
				length_cm: lengthCm || null
			});
			if (!initial) {
				name = '';
				kind = 'ground';
				zoneId = null;
				substrate = '';
				isMobile = false;
				widthCm = null;
				lengthCm = null;
			}
		} catch {
			// La page a déjà affiché l'erreur : on garde ce qui a été tapé
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={handleSubmit}>
	<label>
		Nom
		<input type="text" bind:value={name} required />
	</label>
	<label>
		Type
		<select bind:value={kind}>
			<option value="ground">Pleine terre</option>
			<option value="raised_bed">Carré ou bac</option>
			<option value="pot">Pot ou jardinière</option>
			<option value="other">Autre</option>
		</select>
	</label>
	{#if zoneLocked}
		<p class="hint">
			Zone : {zones.find((zone) => zone.id === zoneId)?.name ?? 'aucune'}. Pour la changer, utilise
			« Déplacer un pot » : le déplacement reste dans l'historique.
		</p>
	{:else}
		<label>
			Zone
			<select bind:value={zoneId}>
				<option value={null}>Aucune</option>
				{#each zones as zone (zone.id)}
					<option value={zone.id}>{zone.name}</option>
				{/each}
			</select>
		</label>
	{/if}
	<label>
		Substrat
		<!-- list="…" relie la case à la <datalist> : le navigateur propose ses valeurs -->
		<input type="text" bind:value={substrate} list="substrats-{uid}" placeholder="choisir ou écrire" />
		<datalist id="substrats-{uid}">
			{#each substrates as value (value)}
				<option {value}></option>
			{/each}
		</datalist>
	</label>
	<!-- Dimensions facultatives, côte à côte -->
	<fieldset>
		<legend>Dimensions (facultatives)</legend>
		<div class="size">
			<label>
				{kind === 'pot' ? 'Largeur ou diamètre' : 'Largeur'}, cm
				<input type="number" min="1" step="any" bind:value={widthCm} />
			</label>
			<label>
				Longueur, cm
				<input type="number" min="1" step="any" bind:value={lengthCm} />
			</label>
		</div>
		{#if kind === 'pot'}
			<p class="hint">Pot rond : le diamètre seul, longueur vide.</p>
		{/if}
	</fieldset>
	<label>
		<input type="checkbox" bind:checked={isMobile} /> Peut être déplacé
	</label>
	<div class="buttons">
		<button type="submit" disabled={busy}>{submitLabel}</button>
		{#if oncancel}
			<button type="button" class="secondary" onclick={oncancel}>Annuler</button>
		{/if}
	</div>
</form>

<style>
	fieldset {
		border: none;
		padding: 0;
		margin: 0;
		min-width: 0;
	}
	legend {
		font-weight: 600;
		font-size: 0.95rem;
		margin-bottom: 0.25rem;
	}
	.size {
		display: grid;
		grid-template-columns: 1fr 1fr; /* deux colonnes de même largeur */
		gap: 0.5rem;
	}
	.hint {
		color: var(--muted);
		font-size: 0.9rem;
		margin: 0.25rem 0 0;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
