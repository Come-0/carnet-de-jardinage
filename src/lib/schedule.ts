// Le calendrier des tâches : quand est la prochaine fois, est-ce en retard…
// Des fonctions « pures » (sans base ni écran), faciles à tester une par une.
// Les dates sont au format de la base : 'AAAA-MM-JJ'.

// Ce qu'il faut savoir d'une tâche pour calculer son calendrier
type Schedule = { starts_on: string; every_days: number | null; ends_on: string | null; last_done_on: string | null };

// Une date 'AAAA-MM-JJ' plus quelques jours. On passe par midi pour qu'un
// changement d'heure (été / hiver) ne fasse pas sauter un jour.
export function addDays(isoDate: string, days: number): string {
	const date = new Date(`${isoDate}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

// Le nombre de jours entre deux dates (positif si `to` est après `from`)
export function daysBetween(from: string, to: string): number {
	return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 86_400_000);
}

// La prochaine fois où la tâche est à faire, ou null si elle est terminée.
//   - jamais faite : sa date de début ;
//   - faite une fois et sans répétition : terminée ;
//   - répétée : la dernière fois + l'intervalle (« tous les 7 jours depuis la
//     dernière fois » : un engrais mis avec deux jours de retard décale la suite).
// Une date après la fin (ends_on) veut dire : terminée.
export function nextDue(task: Schedule): string | null {
	let next: string;
	if (!task.last_done_on) next = task.starts_on;
	else if (!task.every_days) return null;
	else {
		next = addDays(task.last_done_on, task.every_days);
		if (next < task.starts_on) next = task.starts_on; // les dates 'AAAA-MM-JJ' se comparent comme du texte
	}
	if (task.ends_on && next > task.ends_on) return null;
	return next;
}

// À faire aujourd'hui (ou en retard) ?
export function isDue(task: Schedule, day: string): boolean {
	const next = nextDue(task);
	return next !== null && next <= day;
}

// La répétition, en mots : « toutes les semaines », « tous les 3 jours »…
export function repeatText(everyDays: number | null): string {
	if (!everyDays) return 'une seule fois';
	if (everyDays === 1) return 'tous les jours';
	if (everyDays === 7) return 'toutes les semaines';
	if (everyDays % 7 === 0) return `toutes les ${everyDays / 7} semaines`;
	return `tous les ${everyDays} jours`;
}

// « aujourd'hui », « demain », « en retard de 3 jours », « dans 5 jours »
export function whenText(next: string, day: string): string {
	const gap = daysBetween(day, next);
	if (gap === 0) return "aujourd'hui";
	if (gap === 1) return 'demain';
	if (gap < 0) return `en retard de ${-gap} jour${gap < -1 ? 's' : ''}`;
	return `dans ${gap} jours`;
}

// Les prochaines dates d'une tâche, de sa prochaine fois jusqu'à `until` (inclus),
// en supposant qu'elle sera faite à chaque fois le jour prévu. Pour le calendrier.
// Une tâche en retard apparaît une fois, à sa date passée (on ne l'empile pas).
export function occurrences(task: Schedule, until: string, max = 60): string[] {
	const first = nextDue(task);
	if (!first) return [];
	const dates: string[] = [];
	let day = first;
	while (day <= until && dates.length < max) {
		if (task.ends_on && day > task.ends_on) break;
		dates.push(day);
		if (!task.every_days) break;
		day = addDays(day, task.every_days);
	}
	return dates;
}
