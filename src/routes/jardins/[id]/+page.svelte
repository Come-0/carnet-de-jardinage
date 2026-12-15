<!-- Page d'un jardin : ses informations et ses membres -->
<script lang="ts">
	import { resolve } from '$app/paths';
	import type { PageProps } from './$types';
	import {
		getGarden,
		listMembers,
		addMember,
		type Garden,
		type Member
	} from '#lib/data/gardens.ts';
	import { 
		listZones, 
		createZone, 
		exposureLabels, 
		type Zone, 
		type Exposure 
	} from '#lib/data/zones.ts';

	let { params }: PageProps = $props(); // ce que SvelteKit donne à la page
	const gardenId = $derived(params.id); // le [id] de l'adresse de la page

	let garden = $state<Garden | null>(null); // null tant que pas chargé
	let members = $state<Member[]>([]);
	let message = $state('');
	let zones = $state<Zone[]>([]);
	let zoneName = $state('');
	let zoneExposure = $state<Exposure | null>(null);
	let zoneBusy = $state(false);

	// Charge le jardin puis ses membres
	async function load() {
		try {
			garden = await getGarden(gardenId);
			members = await listMembers(gardenId);
			zones = await listZones(gardenId)
		} catch (error) {
			message = (error as Error).message;
		}
	}


    let busy = $state(false);
	let inviteEmail = $state('');

	async function handleInvite(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
        busy = true;
        message = '';
        try {
            await addMember(gardenId, inviteEmail);
            members = await listMembers(gardenId);
            message = `${inviteEmail} a été ajouté(e).`;
            inviteEmail = '';
        } catch (error) {
            message = (error as Error).message;
        } finally {
            busy = false;
        }
	}

	async function handleCreateZone(event: SubmitEvent) {
		event.preventDefault(); // empêche le navigateur de recharger la page
		zoneBusy = true;
		message = '';
		try {
			await createZone (gardenId, zoneName, zoneExposure);
			zones = await listZones(gardenId);
			message = `${zoneName} a été ajoutée.`;
			zoneName = '';
			zoneExposure = null;
		}
		catch (error) {
            message = (error as Error).message;
        } 
		finally {
           zoneBusy = false;
        }
	}
	load();
</script>

<p><a href={resolve('/')}>← Mes jardins</a></p>

{#if garden}
	<h1>{garden.name}</h1>
	{#if garden.town}
		<p>{garden.town}</p>
	{/if}

	<h2>Membres</h2>
	<ul>
		{#each members as member (member.user_id)}
			<li>{member.email}{#if member.role === 'owner'} (propriétaire){/if}</li>
		{/each}
	</ul>

     	<form onsubmit={handleInvite}>
		<label>
			Email
			<input type="email" bind:value={inviteEmail} required />
		</label>
		<button type="submit" disabled={busy}>Inviter un nouveau membre</button>
	</form>

	<h2>Zones</h2>
	<ul>
		{#each zones as zone (zone.id)}
			<li>
				{zone.name}
				{#if zone.exposure} : {exposureLabels[zone.exposure]}{/if}
			</li>
		{:else}
			<li>Aucune zone pour l'instant.</li>
		{/each}
	</ul>

	<form onsubmit={handleCreateZone}>
		<label>
			Nom
			<input type="text" bind:value={zoneName} required />
		</label>
		<label>
			Exposition
			<select bind:value={zoneExposure}>
				<option value={null}>Non précisée</option>
				<option value="sun">Plein soleil</option>
				<option value="part_shade">Mi-ombre</option>
				<option value="shade">Ombre</option>
				<option value="indoor">Intérieur</option>
			</select>
		</label>
		<button type="submit" disabled={zoneBusy}>Créer la zone</button>
	</form>
{/if}

{#if message}
	<p>{message}</p>
{/if}