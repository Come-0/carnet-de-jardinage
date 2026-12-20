<!--
	Formulaire d'une variété : sert à la créer ET à la modifier.
	Ce que la page met entre <VarietyForm> et </VarietyForm> (le choix de
	l'espèce, à la création) s'affiche en haut du formulaire : c'est `children`.
-->
<script lang="ts">
	import type { Snippet } from 'svelte';
	import {
		sunNeedLabels,
		toxicityLabels,
		type Variety,
		type VarietyFields,
		type SunNeed,
		type Toxicity
	} from '#lib/data/catalog.ts';

	type Props = {
		variety?: Variety | null; // la variété à modifier (rien : nouvelle variété)
		submitLabel: string;
		onsave: (fields: VarietyFields) => Promise<void>;
		oncancel?: () => void;
		children?: Snippet; // champs supplémentaires, en haut du formulaire
	};
	let { variety = null, submitLabel, onsave, oncancel, children }: Props = $props();

	// svelte-ignore state_referenced_locally
	const initial = variety;
	let name = $state(initial?.name ?? '');
	let notes = $state(initial?.notes ?? '');
	let link = $state(initial?.link ?? '');
	let exposure = $state<SunNeed | null>(initial?.exposure ?? null);
	let toxicity = $state<Toxicity | null>(initial?.toxicity ?? null);
	let toxicityNotes = $state(initial?.toxicity_notes ?? '');
	// Les températures supportées (facultatives) : pour les alertes météo
	let minTemp = $state<number | null>(initial?.min_temp_c ?? null);
	let maxTemp = $state<number | null>(initial?.max_temp_c ?? null);
	let busy = $state(false);

	async function handleSubmit(event: SubmitEvent) {
		event.preventDefault();
		busy = true;
		try {
			await onsave({
				name,
				notes: notes.trim() || null,
				link: link.trim() || null,
				exposure,
				toxicity,
				// Des précisions n'ont de sens que pour une plante dangereuse
				toxicity_notes: toxicity && toxicity !== 'none' ? toxicityNotes.trim() || null : null,
				// Une case vide donne null (ou une chaîne vide) : on range null
				min_temp_c: typeof minTemp === 'number' ? minTemp : null,
				max_temp_c: typeof maxTemp === 'number' ? maxTemp : null
			});
			if (!initial) {
				name = '';
				notes = '';
				link = '';
				exposure = null;
				toxicity = null;
				toxicityNotes = '';
				minTemp = null;
				maxTemp = null;
			}
		} catch {
			// La page a déjà affiché l'erreur
		} finally {
			busy = false;
		}
	}
</script>

<form onsubmit={handleSubmit}>
	{@render children?.()}
	<label>
		Variété
		<input type="text" bind:value={name} autocapitalize="sentences" required />
	</label>
	<label>
		Notes
		<input type="text" bind:value={notes} placeholder="précoce, résistante au mildiou…" />
	</label>
	<label>
		Exposition conseillée
		<select bind:value={exposure}>
			<option value={null}>Non précisée</option>
			{#each Object.entries(sunNeedLabels) as [code, label] (code)}
				<option value={code}>{label}</option>
			{/each}
		</select>
	</label>
	<label>
		Toxicité
		<select bind:value={toxicity}>
			<option value={null}>Je ne sais pas</option>
			{#each Object.entries(toxicityLabels) as [code, label] (code)}
				<option value={code}>{label}</option>
			{/each}
		</select>
	</label>
	{#if toxicity && toxicity !== 'none'}
		<label>
			Précisions sur le danger
			<input type="text" bind:value={toxicityNotes} placeholder="quelle partie, pour qui (enfants, chats…)" />
		</label>
	{/if}
	<!-- Pour les alertes météo : facultatif, laisse vide si tu ne sais pas -->
	<fieldset class="temps">
		<legend>Températures supportées (facultatif)</legend>
		<label>
			Jusqu'à (froid)
			<span class="unit"><input type="number" step="1" min="-60" max="60" bind:value={minTemp} placeholder="ex. -10" /> °C</span>
		</label>
		<label>
			Jusqu'à (chaleur)
			<span class="unit"><input type="number" step="1" min="-60" max="70" bind:value={maxTemp} placeholder="ex. 35" /> °C</span>
		</label>
		<small>Une alerte s'affiche sur le plan quand la météo prévoit plus froid ou plus chaud.</small>
	</fieldset>
	<label>
		Lien vers des conseils de culture (facultatif)
		<!-- type="url" : le navigateur vérifie que c'est une adresse web complète -->
		<input type="url" bind:value={link} placeholder="https://…" />
	</label>
	<div class="buttons">
		<button type="submit" disabled={busy}>{submitLabel}</button>
		{#if oncancel}
			<button type="button" class="secondary" onclick={oncancel}>Annuler</button>
		{/if}
	</div>
</form>

<style>
	.temps {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: 0.5rem;
		border: 1px solid var(--border);
		border-radius: var(--radius);
	}
	.temps small {
		grid-column: 1 / -1;
		color: var(--muted);
	}
	.unit {
		display: flex;
		align-items: center;
		gap: 0.3rem;
	}
	.unit input {
		width: 100%;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
	}
</style>
