<!-- Page d'accueil : mes jardins -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { session } from '#lib/session.svelte.ts';
	import { listGardens, createGarden, type Garden } from '#lib/data/gardens.ts';
	import { exportAllData, downloadJson } from '#lib/data/export.ts';
	import { today } from '#lib/format.ts';
	import { refreshGardens } from '#lib/gardens.svelte.ts';

	// La liste des jardins : vide au départ, remplie quand Supabase répond
	let gardens = $state<Garden[]>([]);
	let message = $state('');

	// Les cases du formulaire de création
	let name = $state('');
	let town = $state('');
	let busy = $state(false);

	// Demande la liste à Supabase et la range dans `gardens`
	async function load() {
		try {
			gardens = await listGardens();
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Appelée quand on envoie le formulaire
	async function handleCreate(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		busy = true;
		message = '';
		try {
			const garden = await createGarden(name, town);
			gardens = [...gardens, garden]; // ajoute le nouveau jardin à la liste
			refreshGardens(); // et un onglet de plus dans l'en-tête
			name = '';
			town = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			busy = false;
		}
	}

	// Sauvegarde : télécharge toutes mes données dans un fichier JSON
	let exportBusy = $state(false);

	async function handleExport() {
		exportBusy = true;
		message = '';
		try {
			const data = await exportAllData();
			downloadJson(data, `carnet-de-jardinage-${today()}.json`);
			message = 'Sauvegarde téléchargée.';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			exportBusy = false;
		}
	}

	load(); // une seule fois, à l'ouverture de la page
</script>

<main>
	<h1>Carnet de Jardinage</h1>
	<p>Bonjour, {session.user?.email} !</p>

	<h2>Mes jardins</h2>
	<ul>
		{#each gardens as garden (garden.id)}
			<li>
				<a href={resolve('/jardins/[id]', { id: garden.id })}>{garden.name}</a>
				{#if garden.town} ({garden.town}){/if}
			</li>
		{:else}
			<li>Aucun jardin pour l'instant.</li>
		{/each}
	</ul>

	<h2>Nouveau jardin</h2>
	<form onsubmit={handleCreate}>
		<label>
			Nom
			<input type="text" bind:value={name} required />
		</label>
		<label>
			Commune
			<input type="text" bind:value={town} />
		</label>
		<button type="submit" disabled={busy}>Créer le jardin</button>
	</form>

	<h2>Sauvegarde</h2>
	<p>
		Télécharge toutes tes données (jardins, plantations, journal, récoltes…) dans un fichier, à
		garder en lieu sûr. Pense à le faire de temps en temps.
	</p>
	<button onclick={handleExport} disabled={exportBusy}>Télécharger mes données</button>

	{#if message}
		<p class="message">{message}</p>
	{/if}
</main>