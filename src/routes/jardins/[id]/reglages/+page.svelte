<!--
	Réglages d'un jardin : le jardin lui-même, ses zones, ses emplacements (avec le
	déplacement des pots) et ses membres. Tout se modifie avec les boutons « Modifier »
	et se supprime avec « Supprimer » (après confirmation).
-->
<script lang="ts">
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import type { PageProps } from './$types';
	import { session } from '#lib/session.svelte.ts';
	import {
		getGarden,
		updateGarden,
		deleteGarden,
		listMembers,
		addMember,
		type Garden,
		type Member
	} from '#lib/data/gardens.ts';
	import {
		listZones,
		createZone,
		updateZone,
		deleteZone,
		exposureLabels,
		type Zone,
		type Exposure
	} from '#lib/data/zones.ts';
	import {
		listLocations,
		createLocation,
		updateLocation,
		deleteLocation,
		makeGardenGround,
		clearGardenGround,
		listSubstrates,
		moveLocation,
		kindLabels,
		sizeText,
		type GardenLocation,
		type NewLocation
	} from '#lib/data/locations.ts';
	import { today } from '#lib/format.ts';
	import { refreshGardens } from '#lib/gardens.svelte.ts';
	import ZoneForm from '#lib/components/ZoneForm.svelte';
	import ConfirmButton from '#lib/components/ConfirmButton.svelte';
	import LocationForm from '#lib/components/LocationForm.svelte';

	let { params }: PageProps = $props(); // ce que SvelteKit donne à la page
	const gardenId = $derived(params.id); // le [id] de l'adresse de la page

	let garden = $state<Garden | null>(null); // null tant que pas chargé
	let message = $state(''); // message commun à tous les formulaires de la page

	// --- Le jardin ---
	let editingGarden = $state(false);
	let gardenName = $state('');
	let gardenTown = $state('');

	// --- Zones et emplacements ---
	let zones = $state<Zone[]>([]);
	let locations = $state<GardenLocation[]>([]);
	let substrates = $state<string[]>([]); // les substrats proposés dans la liste
	// L'élément en cours de modification : son identifiant, ou null
	let editingZoneId = $state<string | null>(null);
	let editingLocationId = $state<string | null>(null);

	// --- Déplacement d'un pot ---
	// Seuls les emplacements mobiles peuvent être déplacés.
	// $derived recalcule cette liste dès que `locations` change.
	const mobileLocations = $derived(locations.filter((location) => location.is_mobile));
	let moveLocationId = $state<string | null>(null);
	let moveZoneId = $state<string | null>(null);
	let moveDate = $state(today());
	let moveBusy = $state(false);

	// --- Membres ---
	let members = $state<Member[]>([]);
	let inviteEmail = $state('');
	let inviteBusy = $state(false);

	// Charge le jardin, ses zones, ses emplacements et ses membres
	async function load() {
		try {
			garden = await getGarden(gardenId);
			zones = await listZones(gardenId);
			locations = await listLocations(gardenId);
			substrates = await listSubstrates();
			members = await listMembers(gardenId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Le nom d'une zone à partir de son identifiant ('' si aucune)
	function zoneNameOf(zoneId: string | null): string {
		const zone = zones.find((z) => z.id === zoneId);
		return zone ? zone.name : '';
	}

	// --- Le jardin ---
	function startEditingGarden() {
		if (!garden) return;
		gardenName = garden.name;
		gardenTown = garden.town ?? '';
		editingGarden = true;
	}

	async function handleSaveGarden(event: SubmitEvent) {
		event.preventDefault();
		message = '';
		try {
			await updateGarden(gardenId, gardenName, gardenTown);
			garden = await getGarden(gardenId);
			refreshGardens(); // le nom change aussi dans les onglets de l'en-tête
			editingGarden = false;
			message = 'Jardin modifié.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Suppressions ---
	// Données aux boutons de confirmation (onconfirm), qui les appellent après le « Oui »
	async function handleDeleteZone(zone: Zone) {
		message = '';
		try {
			await deleteZone(zone.id);
			zones = await listZones(gardenId);
			locations = await listLocations(gardenId); // leurs emplacements n'ont plus de zone
			message = `${zone.name} a été supprimée.`;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleDeleteLocation(location: GardenLocation) {
		message = '';
		try {
			await deleteLocation(location.id);
			locations = await listLocations(gardenId);
			message = `${location.name} a été supprimé.`;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Le jardin entier : seulement pour son propriétaire, et en retapant son nom
	const isOwner = $derived(
		members.some((member) => member.user_id === session.user?.id && member.role === 'owner')
	);
	let deleteConfirmName = $state('');

	async function handleDeleteGarden(event: SubmitEvent) {
		event.preventDefault();
		if (!garden || deleteConfirmName.trim() !== garden.name) return;
		message = '';
		try {
			await deleteGarden(gardenId);
			await refreshGardens(); // l'onglet du jardin disparaît de l'en-tête
			await goto(resolve('/'));
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Zones ---
	// Ces fonctions sont données aux formulaires (onsave), qui les appellent à l'envoi
	async function handleCreateZone(name: string, exposure: Exposure | null) {
		message = '';
		try {
			await createZone(gardenId, name, exposure);
			zones = await listZones(gardenId);
			message = `${name} a été ajoutée.`;
		} catch (error) {
			message = (error as Error).message;
			throw error; // le formulaire garde alors ce qu'on a tapé
		}
	}

	async function handleUpdateZone(id: string, name: string, exposure: Exposure | null) {
		message = '';
		try {
			await updateZone(id, name, exposure);
			zones = await listZones(gardenId);
			editingZoneId = null;
			message = `${name} a été modifiée.`;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Emplacements ---
	async function handleCreateLocation(fields: NewLocation, coversGarden: boolean) {
		message = '';
		try {
			const created = await createLocation(gardenId, fields);
			if (coversGarden) await makeGardenGround(created.id);
			locations = await listLocations(gardenId);
			substrates = await listSubstrates(); // un nouveau substrat rejoint la liste
			message = `${fields.name} a été ajouté.`;
		} catch (error) {
			message = (error as Error).message;
			throw error;
		}
	}

	async function handleUpdateLocation(id: string, fields: NewLocation, coversGarden: boolean) {
		message = '';
		const before = locations.find((location) => location.id === id);
		try {
			await updateLocation(id, fields);
			// La case « pleine terre de tout le jardin » a changé ?
			if (coversGarden && !before?.covers_garden) await makeGardenGround(id);
			if (!coversGarden && before?.covers_garden) await clearGardenGround(id);
			locations = await listLocations(gardenId);
			substrates = await listSubstrates();
			editingLocationId = null;
			message = `${fields.name} a été modifié.`;
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function handleMove(event: SubmitEvent) {
		event.preventDefault();
		// Les menus déroulants n'ont pas de `required` fiable avec null :
		// on vérifie nous-mêmes qu'un pot et une zone ont été choisis.
		if (!moveLocationId || !moveZoneId) {
			message = 'Choisis un pot et la zone où il va.';
			return; // arrête la fonction ici
		}
		moveBusy = true;
		message = '';
		try {
			await moveLocation(moveLocationId, moveZoneId, moveDate);
			locations = await listLocations(gardenId); // pour voir la nouvelle zone
			message = 'Déplacement enregistré.';
			moveLocationId = null;
			moveZoneId = null;
			moveDate = today();
		} catch (error) {
			message = (error as Error).message;
		} finally {
			moveBusy = false;
		}
	}

	async function handleInvite(event: SubmitEvent) {
		event.preventDefault();
		inviteBusy = true;
		message = '';
		try {
			await addMember(gardenId, inviteEmail);
			members = await listMembers(gardenId);
			message = `${inviteEmail} a été ajouté(e).`;
			inviteEmail = '';
		} catch (error) {
			message = (error as Error).message;
		} finally {
			inviteBusy = false;
		}
	}

	load();
</script>


{#if garden}
	<h1>Réglages : {garden.name}</h1>

	<h2>Le jardin</h2>
	{#if editingGarden}
		<form onsubmit={handleSaveGarden}>
			<label>
				Nom
				<input type="text" bind:value={gardenName} required />
			</label>
			<label>
				Commune
				<input type="text" bind:value={gardenTown} />
			</label>
			<div class="buttons">
				<button type="submit">Enregistrer</button>
				<button type="button" class="secondary" onclick={() => (editingGarden = false)}>Annuler</button>
			</div>
		</form>
	{:else}
		<p class="row">
			<span>{garden.town ? `${garden.name} · ${garden.town}` : garden.name}</span>
			<button type="button" class="secondary small" onclick={startEditingGarden}>Modifier</button>
		</p>
	{/if}

	<h2>Zones</h2>
	<ul class="items">
		{#each zones as zone (zone.id)}
			<li>
				{#if editingZoneId === zone.id}
					<!-- La zone en cours de modification : son formulaire, prérempli -->
					<ZoneForm
						{zone}
						submitLabel="Enregistrer"
						onsave={(name, exposure) => handleUpdateZone(zone.id, name, exposure)}
						oncancel={() => (editingZoneId = null)}
					/>
				{:else}
					<span>
						<strong>{zone.name}</strong>
						{#if zone.exposure} · {exposureLabels[zone.exposure]}{/if}
					</span>
					<span class="row-buttons">
						<button type="button" class="secondary small" onclick={() => (editingZoneId = zone.id)}>
							Modifier
						</button>
						<ConfirmButton question="Supprimer la zone ?" onconfirm={() => handleDeleteZone(zone)} />
					</span>
				{/if}
			</li>
		{:else}
			<li>Aucune zone pour l'instant.</li>
		{/each}
	</ul>

	<h3>Nouvelle zone</h3>
	<ZoneForm submitLabel="Créer la zone" onsave={handleCreateZone} />

	<h2>Emplacements</h2>
	<ul class="items">
		{#each locations as location (location.id)}
			<li>
				{#if editingLocationId === location.id}
					<LocationForm
						{location}
						{zones}
						{substrates}
						submitLabel="Enregistrer"
						onsave={(fields, coversGarden) => handleUpdateLocation(location.id, fields, coversGarden)}
						oncancel={() => (editingLocationId = null)}
					/>
				{:else}
					<span>
						<strong>{location.name}</strong> · {kindLabels[location.kind]}
						{#if location.zone_id} · {zoneNameOf(location.zone_id)}{/if}
						{#if location.substrate} · {location.substrate}{/if}
						{#if sizeText(location)} · {sizeText(location)}{/if}
						{#if location.is_mobile} · mobile{/if}
						{#if location.covers_garden} · tout le jardin{/if}
					</span>
					<span class="row-buttons">
						<button type="button" class="secondary small" onclick={() => (editingLocationId = location.id)}>
							Modifier
						</button>
						<ConfirmButton question="Supprimer l'emplacement ?" onconfirm={() => handleDeleteLocation(location)} />
					</span>
				{/if}
			</li>
		{:else}
			<li>Aucun emplacement pour l'instant.</li>
		{/each}
	</ul>

	<h3>Nouvel emplacement</h3>
	<LocationForm {zones} {substrates} submitLabel="Créer l'emplacement" onsave={handleCreateLocation} />

	<!-- Ce formulaire n'apparaît que s'il existe au moins un emplacement mobile -->
	{#if mobileLocations.length > 0}
		<h3>Déplacer un pot</h3>
		<form onsubmit={handleMove}>
			<label>
				Pot
				<select bind:value={moveLocationId}>
					<option value={null}>Choisir…</option>
					{#each mobileLocations as location (location.id)}
						<option value={location.id}>{location.name}</option>
					{/each}
				</select>
			</label>
			<label>
				Vers
				<select bind:value={moveZoneId}>
					<option value={null}>Choisir…</option>
					{#each zones as zone (zone.id)}
						<option value={zone.id}>{zone.name}</option>
					{/each}
				</select>
			</label>
			<label>
				Le
				<input type="date" bind:value={moveDate} required />
			</label>
			<button type="submit" disabled={moveBusy}>Déplacer</button>
		</form>
	{/if}

	<h2>Membres</h2>
	<ul>
		{#each members as member (member.user_id)}
			<li>
				{member.email}
				{#if member.role === 'owner'}(propriétaire){/if}
			</li>
		{/each}
	</ul>

	<form onsubmit={handleInvite}>
		<label>
			E-mail
			<input type="email" bind:value={inviteEmail} required />
		</label>
		<button type="submit" disabled={inviteBusy}>Inviter</button>
	</form>

	<!-- Supprimer le jardin : réservé au propriétaire, avec une confirmation forte -->
	{#if isOwner}
		<details class="danger-zone">
			<summary>Supprimer ce jardin</summary>
			<form onsubmit={handleDeleteGarden}>
				<p>
					Tout disparaîtra : zones, emplacements, plantations, journal, récoltes et photos. Pense à
					télécharger une sauvegarde depuis l'accueil avant. Pour confirmer, tape le nom du jardin :
					<strong>{garden.name}</strong>
				</p>
				<label>
					Nom du jardin
					<input type="text" bind:value={deleteConfirmName} autocomplete="off" />
				</label>
				<button type="submit" class="danger-button" disabled={deleteConfirmName.trim() !== garden.name}>
					Supprimer le jardin
				</button>
			</form>
		</details>
	{/if}
{/if}

{#if message}
	<p class="message">{message}</p>
{/if}

<style>
	/* Une ligne de liste : le texte à gauche, le bouton Modifier à droite */
	.items {
		list-style: none;
		padding: 0;
	}
	.items li,
	.row {
		display: flex;
		align-items: center;
		justify-content: space-between;
		flex-wrap: wrap;
		gap: 0.5rem;
		padding: 0.4rem 0;
		border-bottom: 1px solid var(--border);
	}
	/* Un formulaire de modification prend toute la largeur de la ligne */
	.items li > :global(form) {
		flex: 1;
	}
	.buttons,
	.row-buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
		align-items: center;
	}
	.danger-zone {
		margin: 2rem 0 1rem;
	}
	.danger-zone summary {
		cursor: pointer;
		font-weight: 600;
		color: #a32a14;
		min-height: 44px;
		display: flex;
		align-items: center;
	}
	.danger-button {
		background: #a32a14;
	}
</style>
