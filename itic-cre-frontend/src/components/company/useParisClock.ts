import { useEffect, useState } from 'react';

const FORMAT = new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });

/** L'heure de Paris (« 14:32 »), rafraîchie toutes les 20 s : le repère vivant du rail, façon Monument. */
export function useParisClock(): string {
    const [time, setTime] = useState('');
    useEffect(() => {
        const refresh = () => setTime(FORMAT.format(new Date()));
        refresh();
        const timer = setInterval(refresh, 20_000);
        return () => clearInterval(timer);
    }, []);
    return time;
}
