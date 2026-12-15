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

	let { params }: PageProps = $props(); // ce que SvelteKit donne à la page
	const gardenId = $derived(params.id); // le [id] de l'adresse de la page

	let garden = $state<Garden | null>(null); // null tant que pas chargé
	let members = $state<Member[]>([]);
	let message = $state('');

	// Charge le jardin puis ses membres
	async function load() {
		try {
			garden = await getGarden(gardenId);
			members = await listMembers(gardenId);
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
{/if}

{#if message}
	<p>{message}</p>
{/if}