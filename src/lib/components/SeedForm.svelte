<!-- Formulaire de graines : sert à en ajouter ET à les modifier (comme ZoneForm) -->
<script lang="ts">
	import { varietyLabel, type Variety } from '#lib/data/catalog.ts';
	import { monthNames, sowMethodLabels, type Seed, type SeedFields, type SowMethod } from '#lib/data/seeds.ts';

	type Props = {
		seed?: Seed | null; // les graines à modifier (rien : nouvel ajout)
		varieties: Variety[];
		submitLabel: string;
		onsave: (fields: SeedFields) => Promise<void>;
		oncancel?: () => void;
	};
	let { seed = null, varieties, submitLabel, onsave, oncancel }: Props = $props();

	// svelte-ignore state_referenced_locally
	const initial = seed;
	let varietyId = $state(initial?.variety_id ?? '');
	let quantity = $state(initial?.quantity ?? '');
	let source = $state(initial?.source ?? '');
	let acquiredOn = $state(initial?.acquired_on ?? '');
	let bestBefore = $state(initial?.best_before ?? '');
	let sowFrom = $state<number | null>(initial?.sow_from ?? null);
	let sowTo = $state<number | null>(initial?.sow_to ?? null);
	let sowMethod = $state<SowMethod | null>(initial?.sow_method ?? null);
	let notes = $state(initial?.notes ?? '');
	let busy = $state(false);

	// Les mois, pour les menus : [1, 2, …, 12]
	const months = Array.from({ length: 12 }, (_, i) => i + 1);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		try {
			await onsave({
				variety_id: varietyId,
				quantity: quantity.trim() || null,
				source: source.trim() || null,
				// Une case date vide donne '' : on range null
				acquired_on: acquiredOn || null,
				best_before: bestBefore || null,
				sow_from: sowFrom,
				sow_to: sowTo,
				sow_method: sowMethod,
				notes: notes.trim() || null
			});
			if (!initial) {
				quantity = '';
				source = '';
				acquiredOn = '';
				bestBefore = '';
				sowFrom = null;
				sowTo = null;
				sowMethod = null;
				notes = '';
			}
		} catch {
			// La page a déjà affiché l'erreur
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={handleSubmit}>
	<label>
		Plante
		<select bind:value={varietyId} required>
			<option value="">Choisir…</option>
			{#each varieties as variety (variety.id)}
				<option value={variety.id}>{varietyLabel(variety)}</option>
			{/each}
		</select>
	</label>
	<label>
		Quantité
		<input type="text" bind:value={quantity} placeholder="1 sachet, une poignée…" />
	</label>
	<fieldset>
		<legend>Période de semis</legend>
		<div class="pair">
			<label>
				De
				<select bind:value={sowFrom}>
					<option value={null}>—</option>
					{#each months as month (month)}
						<option value={month}>{monthNames[month]}</option>
					{/each}
				</select>
			</label>
			<label>
				À
				<select bind:value={sowTo}>
					<option value={null}>—</option>
					{#each months as month (month)}
						<option value={month}>{monthNames[month]}</option>
					{/each}
				</select>
			</label>
		</div>
	</fieldset>
	<label>
		Où semer
		<select bind:value={sowMethod}>
			<option value={null}>Non précisé</option>
			{#each Object.entries(sowMethodLabels) as [code, label] (code)}
				<option value={code}>{label}</option>
			{/each}
		</select>
	</label>
	<div class="pair">
		<label>
			Acquises le
			<input type="date" bind:value={acquiredOn} />
		</label>
		<label>
			À semer avant
			<input type="date" bind:value={bestBefore} />
		</label>
	</div>
	<label>
		Provenance
		<input type="text" bind:value={source} placeholder="marque, échange, récoltées au jardin…" />
	</label>
	<label>
		Notes
		<input type="text" bind:value={notes} />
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
	/* Deux champs côte à côte */
	.pair {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
