// Petits outils pour les dates et les nombres.
// La base stocke les dates sous la forme 'AAAA-MM-JJ', par exemple '2026-05-10'.

// La date du jour, au format de la base, à l'heure de l'appareil.
// (toISOString() seul donnerait la date en heure universelle :
// juste après minuit en France, ce serait encore la veille.)
export function today(): string {
	const now = new Date();
	const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
	return local.toISOString().slice(0, 10); // garde les 10 premiers caractères : 'AAAA-MM-JJ'
}

// Une date de la base, écrite en français : '2026-05-10' → '10 mai 2026'
export function formatDate(isoDate: string): string {
	// On ajoute midi pour éviter qu'un décalage horaire ne fasse changer de jour
	const date = new Date(`${isoDate}T12:00:00`);
	return date.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' });
}

// Un nombre écrit à la française, au plus 2 décimales : 3.456 → '3,46'
export function formatNumber(value: number): string {
	return value.toLocaleString('fr-FR', { maximumFractionDigits: 2 });
}

// Première lettre en majuscule, espaces autour enlevés : ' thym ' → 'Thym'
// (la base fait la même chose à l'enregistrement : voir 09_catalogue_graines.sql)
export function capitalizeFirst(text: string): string {
	const clean = text.trim();
	return clean.charAt(0).toUpperCase() + clean.slice(1);
}
