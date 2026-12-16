/** Morceaux de la date pour l'affichage « affiche » : 21 / avril / mercredi / 2027 (toujours en français). */
export function forumDateParts(iso: string) {
    const d = new Date(`${iso}T12:00:00`);
    const weekday = d.toLocaleDateString('fr-FR', { weekday: 'long' });
    return {
        day: String(d.getDate()),
        month: d.toLocaleDateString('fr-FR', { month: 'long' }),
        weekday: weekday.charAt(0).toUpperCase() + weekday.slice(1),
        year: String(d.getFullYear()),
    };
}
