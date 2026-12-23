<!--
	Réglages d'un jardin : le jardin lui-même, ses zones, ses emplacements (avec le
	déplacement des pots) et ses membres. On y arrive depuis « Plus ».
	Chaque élément est une ligne : la toucher ouvre son formulaire de modification,
	qui contient aussi « Supprimer » (avec confirmation). Les formulaires de
	création restent fermés derrière un bouton « + Nouvelle zone », etc.
-->
<script lang="ts">
	import HelpButton from '#lib/components/HelpButton.svelte';
	import { resolve } from '$app/paths';
	import { goto } from '$app/navigation';
	import type { PageProps } from './$types';
	import { session } from '#lib/session.svelte.ts';
	import { getWatering, saveWatering, type WateringSettings } from '#lib/data/watering.ts';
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
	import Icon from '#lib/components/Icon.svelte';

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
	// Les formulaires de création ouverts
	let creatingZone = $state(false);
	let creatingLocation = $state(false);
	let inviting = $state(false);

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
	// Le rappel d'arrosage par temps chaud et sec (null : script 18 pas encore lancé)
	let watering = $state<WateringSettings | null>(null);
	async function handleSaveWatering(event: SubmitEvent) {
		event.preventDefault();
		if (!watering) return;
		try {
			await saveWatering(gardenId, {
				watering_alert: watering.watering_alert,
				watering_days: watering.watering_days,
				watering_min_temp: watering.watering_min_temp
			});
			message = watering.watering_alert ? "Rappel d'arrosage enregistré." : "Rappel d'arrosage désactivé.";
		} catch (error) {
			message = (error as Error).message;
		}
	}

	async function load() {
		try {
			garden = await getGarden(gardenId);
			watering = await getWatering(gardenId);
			zones = await listZones(gardenId);
			locations = await listLocations(gardenId);
			substrates = await listSubstrates();
			members = await listMembers(gardenId);
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// Le sous-titre d'un emplacement : type, zone, substrat, taille…, séparés par « · ».
	// `.filter(Boolean)` retire les morceaux vides avant de les assembler avec join.
	function locationDetails(location: GardenLocation): string {
		return [
			kindLabels[location.kind],
			zoneNameOf(location.zone_id),
			location.substrate,
			sizeText(location),
			location.is_mobile ? 'mobile' : '',
			location.covers_garden ? 'tout le jardin' : ''
		]
			.filter(Boolean)
			.join(' · ');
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
			refreshGardens(); // le nom change aussi dans la page Plus et le menu des jardins
			editingGarden = false;
			message = 'Jardin modifié.';
		} catch (error) {
			message = (error as Error).message;
		}
	}

	// --- Suppressions ---
	// Données aux boutons de confirmation (onconfirm), qui les appellent une fois la suppression confirmée
	async function handleDeleteZone(zone: Zone) {
		message = '';
		try {
			await deleteZone(zone.id);
			editingZoneId = null;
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
			editingLocationId = null;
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
			await refreshGardens(); // le jardin disparaît de la liste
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
			creatingZone = false;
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
			creatingLocation = false;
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
			inviting = false;
		} catch (error) {
			message = (error as Error).message;
		} finally {
			inviteBusy = false;
		}
	}

	load();
</script>


<a class="back" href={resolve('/plus')}><Icon name="back" size={18} /> Plus</a>

{#if garden}
	<div class="title-row">
		<h1>Réglages : {garden.name}</h1>
		<HelpButton topic="reglages" />
	</div>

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
		<ul class="rows">
			<li>
				<button type="button" class="row-link" onclick={startEditingGarden}>
					<span class="grow">{garden.name}<small>{garden.town ?? 'commune non renseignée'}</small></span>
					<span class="chevron"><Icon name="pencil" size={18} /></span>
				</button>
			</li>
		</ul>
	{/if}

	{#if watering}
		<h2>Rappel d'arrosage</h2>
		<form class="watering" onsubmit={handleSaveWatering}>
			<label class="inline">
				<input type="checkbox" bind:checked={watering.watering_alert} />
				Me rappeler d'arroser quand il fait chaud et sec
			</label>
			{#if watering.watering_alert}
				<p class="row">
					Après
					<input type="number" min="1" max="14" bind:value={watering.watering_days} required />
					jours de suite sans pluie et à au moins
					<input type="number" min="10" max="45" bind:value={watering.watering_min_temp} required />
					°C.
				</p>
				<small>
					Le rappel s'affiche en haut du plan et dans la notification du matin. Dès qu'un membre
					du jardin touche « J'ai arrosé », il s'arrête pour tout le monde. Il faut que la commune
					du jardin soit indiquée, pour la météo.
				</small>
			{/if}
			<div><button type="submit">Enregistrer</button></div>
		</form>
	{/if}

	<h2>Zones</h2>
	{#if zones.length > 0}
		<ul class="rows">
			{#each zones as zone (zone.id)}
				<li>
					{#if editingZoneId === zone.id}
						<!-- La zone en cours de modification : son formulaire, prérempli, et « Supprimer » -->
						<div class="editing">
							<ZoneForm
								{zone}
								submitLabel="Enregistrer"
								onsave={(name, exposure) => handleUpdateZone(zone.id, name, exposure)}
								oncancel={() => (editingZoneId = null)}
							/>
							<ConfirmButton
								label="Supprimer la zone"
								question="Supprimer la zone « {zone.name} » ? Ses emplacements restent, sans zone."
								onconfirm={() => handleDeleteZone(zone)}
							/>
						</div>
					{:else}
						<button type="button" class="row-link" onclick={() => (editingZoneId = zone.id)}>
							<span class="grow">
								{zone.name}
								{#if zone.exposure}<small>{exposureLabels[zone.exposure]}</small>{/if}
							</span>
							<span class="chevron"><Icon name="pencil" size={18} /></span>
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p>Aucune zone pour l'instant.</p>
	{/if}
	{#if creatingZone}
		<ZoneForm submitLabel="Créer la zone" onsave={handleCreateZone} oncancel={() => (creatingZone = false)} />
	{:else}
		<button type="button" class="secondary add-button" onclick={() => (creatingZone = true)}>
			<Icon name="plus" size={18} /> Nouvelle zone
		</button>
	{/if}

	<h2>Emplacements</h2>
	{#if locations.length > 0}
		<ul class="rows">
			{#each locations as location (location.id)}
				<li>
					{#if editingLocationId === location.id}
						<div class="editing">
							<LocationForm
								{location}
								{zones}
								{substrates}
								submitLabel="Enregistrer"
								onsave={(fields, coversGarden) => handleUpdateLocation(location.id, fields, coversGarden)}
								oncancel={() => (editingLocationId = null)}
							/>
							<ConfirmButton
								label="Supprimer l'emplacement"
								question="Supprimer « {location.name} » ?"
								onconfirm={() => handleDeleteLocation(location)}
							/>
						</div>
					{:else}
						<button type="button" class="row-link" onclick={() => (editingLocationId = location.id)}>
							<span class="grow">
								{location.name}
								<small>{locationDetails(location)}</small>
							</span>
							<span class="chevron"><Icon name="pencil" size={18} /></span>
						</button>
					{/if}
				</li>
			{/each}
		</ul>
	{:else}
		<p>Aucun emplacement pour l'instant.</p>
	{/if}
	{#if creatingLocation}
		<LocationForm
			{zones}
			{substrates}
			submitLabel="Créer l'emplacement"
			onsave={handleCreateLocation}
			oncancel={() => (creatingLocation = false)}
		/>
	{:else}
		<button type="button" class="secondary add-button" onclick={() => (creatingLocation = true)}>
			<Icon name="plus" size={18} /> Nouvel emplacement
		</button>
	{/if}

	<!-- Ce formulaire n'apparaît que s'il existe au moins un emplacement mobile -->
	{#if mobileLocations.length > 0}
		<details class="fold">
			<summary>Déplacer un pot</summary>
			<div class="fold-body">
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
			</div>
		</details>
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
	{#if inviting}
		<form onsubmit={handleInvite}>
			<label>
				E-mail de la personne à inviter
				<input type="email" bind:value={inviteEmail} required />
			</label>
			<div class="buttons">
				<button type="submit" disabled={inviteBusy}>Inviter</button>
				<button type="button" class="secondary" onclick={() => (inviting = false)}>Annuler</button>
			</div>
		</form>
	{:else}
		<button type="button" class="secondary add-button" onclick={() => (inviting = true)}>
			<Icon name="plus" size={18} /> Inviter quelqu'un
		</button>
	{/if}

	<!-- Supprimer le jardin : réservé au propriétaire, avec une confirmation forte -->
	{#if isOwner}
		<details class="danger-zone">
			<summary>Supprimer ce jardin</summary>
			<form onsubmit={handleDeleteGarden}>
				<p>
					Tout disparaîtra : zones, emplacements, plantations, journal, récoltes et photos. Pense à
					télécharger une sauvegarde depuis la page « Plus » avant. Pour confirmer, tape le nom du
					jardin : <strong>{garden.name}</strong>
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
	.watering {
		display: grid;
		gap: 0.5rem;
	}
	.watering .inline {
		display: flex;
		align-items: center;
		gap: 0.5rem;
	}
	.watering .row {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.4rem;
		margin: 0;
	}
	.watering .row input {
		width: 4.5rem;
	}
	.watering small {
		color: var(--muted);
	}
	/* Un élément en cours de modification : son formulaire, puis « Supprimer » */
	.editing {
		padding: 0 0.9rem 0.9rem;
	}
	.editing :global(form) {
		margin: 0.5rem 0 0.75rem;
		padding: 0;
		border: none;
	}
	.buttons {
		display: flex;
		gap: 0.5rem;
		flex-wrap: wrap;
		align-items: center;
	}
	.add-button {
		margin-top: 0.25rem;
	}
	.danger-zone {
		margin: 2.5rem 0 1rem;
	}
	.danger-zone summary {
		cursor: pointer;
		font-weight: 600;
		color: var(--danger);
		min-height: 44px;
		display: flex;
		align-items: center;
	}
</style>
