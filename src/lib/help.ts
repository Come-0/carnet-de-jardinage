// L'aide de chaque page : ce que fait chaque bouton, en une phrase.
// Le bouton « ? » en haut de la page ouvre la liste qui correspond (voir HelpButton).
import type { ComponentProps } from 'svelte';
import type Icon from '#lib/components/Icon.svelte';

type IconName = ComponentProps<typeof Icon>['name'];
export type HelpItem = { icon?: IconName; mark?: string; title: string; text: string };
export type HelpTopic = { title: string; intro?: string; items: HelpItem[] };

// Ce qui revient sur toutes les pages : la barre du bas
const bottomBar: HelpItem = {
	icon: 'plus',
	title: 'Le « + » en bas',
	text: "Noter, prendre une photo, récolter, planter, ajouter une plante au catalogue… depuis n'importe quelle page."
};

export const help: Record<string, HelpTopic> = {
	plan: {
		title: 'Le plan',
		intro: 'Ton jardin vu du dessus. Les noms des plantes apparaissent quand on zoome.',
		items: [
			{ mark: '− +', title: 'Zoomer', text: 'Ou pincer à deux doigts. « Tout voir » revient au jardin entier.' },
			{ icon: 'plant', title: 'Toucher un bac, une zone ou une plante', text: 'Voir ce qu\'il contient, ses photos, et aller sur la fiche de la plante en touchant son nom.' },
			{ icon: 'map', title: 'Plan, Liste, Calendrier', text: 'Trois façons de voir le jardin : où sont les plantes, lesquelles, et ce qu\'il y a à faire, quand.' },
			{ icon: 'thermometer', title: 'Météo et alertes', text: 'Froid ou chaleur à venir pour tes plantes. « Protégée » arrête l\'alerte pour une plante sous voile ou rentrée ; « J\'ai arrosé » arrête le rappel d\'arrosage.' },
			{ icon: 'bell', title: 'À faire', text: 'Les tâches du jour (engrais, arrosage…). « Fait » les note au journal de la plante.' },
			{ icon: 'pencil', title: 'Modifier le plan', text: 'Dessiner le contour du jardin, placer et tourner les bacs, les zones et les plantes.' },
			bottomBar
		]
	},
	liste: {
		title: 'La liste',
		intro: 'Toutes les plantes du jardin, rangées par emplacement.',
		items: [
			{ icon: 'plant', title: 'Toucher une plante', text: 'Ouvrir sa fiche : son journal, ses photos, ses récoltes.' },
			{ icon: 'check', title: 'Plantations prévues', text: 'Une plantation prévue dont la date est passée est signalée en haut : « c\'est planté ? » la confirme.' },
			bottomBar
		]
	},
	calendrier: {
		title: 'Le calendrier',
		intro: 'Ce qu\'il y a à faire, et quand : les tâches sur 8 semaines, et toutes les plantations prévues.',
		items: [
			{ icon: 'check', title: 'Fait', text: 'Pour ce qui est à faire aujourd\'hui ou en retard. La tâche revient ensuite à la bonne date.' },
			{ icon: 'plus', title: 'Planifier une tâche', text: 'Engrais, arrosage, traitement… une fois, ou à répéter toutes les semaines.' },
			{ icon: 'list', title: 'Toutes les tâches', text: 'Pour les voir, les modifier ou les supprimer.' }
		]
	},
	journal: {
		title: 'Le journal',
		intro: 'Tout ce qui s\'est passé au jardin, mois par mois : notes, photos, récoltes.',
		items: [
			{ icon: 'journal', title: 'Toucher une ligne', text: 'Aller sur la fiche de la plante concernée.' },
			bottomBar
		]
	},
	fiche: {
		title: 'La fiche d\'une plante',
		intro: 'Tout ce qui concerne cette plantation, comme une page de cahier.',
		items: [
			{ icon: 'pencil', title: 'Noter', text: 'Une observation, un arrosage, un traitement… daté.' },
			{ icon: 'camera', title: 'Photo', text: 'Prendre une photo et l\'ajouter au journal (le bouton « Ajouter au journal » est juste sous la photo).' },
			{ icon: 'basket', title: 'Récolte', text: 'Noter ce que tu as récolté, et combien.' },
			{ icon: 'bell', title: 'Tâche', text: 'Planifier un engrais, un arrosage… pour cette plante, une fois ou à répéter.' },
			{ icon: 'thermometer', title: 'Protéger du froid', text: 'Sous voile ou rentrée à l\'abri : plus d\'alerte de gel pour elle jusqu\'à la date choisie.' },
			{ mark: '⋮', title: 'Le menu', text: 'Déplacer, planter la même ailleurs, terminer la plantation (avec ton avis), supprimer.' }
		]
	},
	catalogue: {
		title: 'Le catalogue',
		intro: 'Tes espèces et leurs variétés, à réutiliser à chaque plantation.',
		items: [
			{ icon: 'list', title: 'Chercher et filtrer', text: 'Écris un nom (sans te soucier des accents), ou touche un usage : aromatique, potager…' },
			{ icon: 'plus', title: 'Nouvelle espèce, nouvelle variété', text: 'Une espèce (« Tomate ») regroupe ses variétés (« Cœur de bœuf »).' },
			{ icon: 'thermometer', title: 'Températures supportées', text: 'Sur une variété : le froid et la chaleur qu\'elle supporte. Elles servent aux alertes météo.' }
		]
	},
	graines: {
		title: 'Mes graines',
		intro: 'Tes sachets de graines, et quand les semer.',
		items: [
			{ icon: 'seed', title: 'Semer', text: 'Ouvre une nouvelle plantation déjà remplie avec ce sachet.' },
			{ icon: 'plus', title: 'Ajouter un sachet', text: 'La variété, la date limite, la période de semis.' }
		]
	},
	taches: {
		title: 'Les tâches',
		items: [
			{ icon: 'plus', title: 'Nouvelle tâche', text: 'Pour une plante ou tout le jardin, à une date, une fois ou à répéter, jusqu\'à une date si besoin.' },
			{ icon: 'check', title: 'Fait', text: 'Note la tâche au journal de la plante ; elle revient ensuite à l\'intervalle prévu.' },
			{ icon: 'close', title: 'Supprimer', text: 'Avec quelques secondes pour annuler.' }
		]
	},
	plus: {
		title: 'Plus',
		items: [
			{ icon: 'settings', title: 'Réglages du jardin', text: 'Nom, commune (pour la météo), zones, emplacements, membres, rappel d\'arrosage.' },
			{ icon: 'bell', title: 'Rappels', text: 'Une notification le matin, les jours où il y a quelque chose. « Essayer » en envoie une tout de suite.' },
			{ icon: 'download', title: 'Installer l\'appli, Sauvegarde', text: 'L\'appli sur l\'écran d\'accueil ; toutes tes données et photos dans un fichier zip.' },
			{ icon: 'help', title: 'Revoir la visite', text: 'Le petit tour de l\'appli du premier lancement.' }
		]
	},
	reglages: {
		title: 'Réglages du jardin',
		items: [
			{ icon: 'map', title: 'Zones et emplacements', text: 'Une zone (« Mi-ombre ») est une partie du jardin ; un emplacement (bac, pot, pleine terre) est là où l\'on plante.' },
			{ icon: 'thermometer', title: 'Commune', text: 'Sert à la météo et aux alertes. Un code postal marche aussi.' },
			{ icon: 'user', title: 'Membres', text: 'Inviter quelqu\'un à partager le jardin, par son adresse e-mail.' }
		]
	}
};
