<!--
	Formulaire d'un emplacement : sert à le créer ET à le modifier.
	- Sans `location` : formulaire vide, pour un nouvel emplacement.
	- Avec `location` : prérempli, avec un bouton Annuler.
	Le substrat propose les substrats déjà utilisés (en petites bulles), tout en
	acceptant une nouvelle valeur, qui rejoindra la liste.
	Une pleine terre peut « couvrir tout le jardin » : c'est alors le terrain
	lui-même sur le plan, partout où il n'y a ni bac ni pot.
-->
<script lang="ts">
	import type { GardenLocation, LocationKind, NewLocation } from '#lib/data/locations.ts';
	import type { Zone } from '#lib/data/zones.ts';
	import SuggestInput from './SuggestInput.svelte';

	type Props = {
		location?: GardenLocation | null; // l'emplacement à modifier (rien : nouveau)
		zones: Zone[];
		substrates: string[]; // les substrats à proposer
		submitLabel: string;
		// coversGarden : la case « pleine terre de tout le jardin » est-elle cochée ?
		onsave: (fields: NewLocation, coversGarden: boolean) => Promise<void>;
		oncancel?: () => void;
	};
	let { location = null, zones, substrates, submitLabel, onsave, oncancel }: Props = $props();

	// Les cases, préremplies avec l'emplacement à modifier (voir ZoneForm.svelte)
	// svelte-ignore state_referenced_locally
	const initial = location;
	let name = $state(initial?.name ?? '');
	let kind = $state<LocationKind>(initial?.kind ?? 'ground');
	let zoneId = $state<string | null>(initial?.zone_id ?? null);
	let substrate = $state(initial?.substrate ?? '');
	let isMobile = $state(initial?.is_mobile ?? false);
	// La forme : rectangle (largeur × longueur) ou rond (on demande le rayon ;
	// la base range le diamètre, deux fois le rayon, dans width_cm)
	let round = $state(initial?.is_round ?? false);
	let widthCm = $state<number | null>(initial?.is_round ? null : (initial?.width_cm ?? null));
	let lengthCm = $state<number | null>(initial?.is_round ? null : (initial?.length_cm ?? null));
	let radiusCm = $state<number | null>(initial?.is_round && initial.width_cm ? initial.width_cm / 2 : null);
	let coversGarden = $state(initial?.covers_garden ?? false);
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
				// Une case nombre vidée peut donner undefined ou 0 : on range null.
				// Rond : le diamètre (2 × rayon) dans width_cm, pas de longueur
				width_cm: round ? (radiusCm ? radiusCm * 2 : null) : widthCm || null,
				length_cm: round ? null : lengthCm || null,
				is_round: round
			}, kind === 'ground' && coversGarden);
			if (!initial) {
				name = '';
				kind = 'ground';
				zoneId = null;
				substrate = '';
				isMobile = false;
				widthCm = null;
				lengthCm = null;
				radiusCm = null;
				round = false;
				coversGarden = false;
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
	{#if kind === 'ground'}
		<label>
			<input type="checkbox" bind:checked={coversGarden} /> Pleine terre de tout le jardin (partout où il
			n'y a ni bac ni pot)
		</label>
	{/if}
	<!-- Un <div> plutôt qu'un <label> : il contient la case ET les bulles cliquables -->
	<div class="field">
		<span class="field-label">Substrat</span>
		<SuggestInput bind:value={substrate} suggestions={substrates} placeholder="choisir ou écrire" label="Substrat" />
	</div>
	<!-- Dimensions facultatives, côte à côte (inutiles pour la pleine terre de tout le jardin) -->
	{#if !(kind === 'ground' && coversGarden)}
		<fieldset>
			<legend>Dimensions (facultatives)</legend>
			<!-- Deux boutons radio : un seul choix possible, rectangle ou rond -->
			<div class="shape-choice">
				<label class="inline"><input type="radio" name="forme" value={false} bind:group={round} /> Rectangle</label>
				<label class="inline"><input type="radio" name="forme" value={true} bind:group={round} /> Rond</label>
			</div>
			{#if round}
				<div class="size">
					<label>
						Rayon, cm
						<input type="number" min="1" step="any" inputmode="decimal" bind:value={radiusCm} />
					</label>
				</div>
			{:else}
				<div class="size">
					<label>
						Largeur, cm
						<input type="number" min="1" step="any" inputmode="decimal" bind:value={widthCm} />
					</label>
					<label>
						Longueur, cm
						<input type="number" min="1" step="any" inputmode="decimal" bind:value={lengthCm} />
					</label>
				</div>
			{/if}
			<p class="hint">Avec les dimensions, le plan peut poser l'emplacement directement à sa taille.</p>
		</fieldset>
	{/if}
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
	.shape-choice {
		display: flex;
		gap: 1.25rem;
		margin-bottom: 0.4rem;
	}
	/* Un bouton radio et son texte sur la même ligne, assez hauts pour le doigt */
	.inline {
		display: inline-flex;
		align-items: center;
		gap: 0.4rem;
		min-height: 44px;
		font-weight: normal;
	}
	.inline input {
		width: 1.2rem;
		height: 1.2rem;
	}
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
	.field-label {
		display: block;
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
