import { parseCorrection } from '../../../api-s/requests/CvCorrectionRequest';

/**
 * Lot 15.9 : corps d'un retour de CV. Au format « Section / Problème / Correction », des points numérotés ; sinon le
 * texte tel quel.
 */
export default function CorrectionBody({ body }: { body: string }) {
    const parsed = parseCorrection(body);
    if (!parsed) return <p className="whitespace-pre-wrap break-words">{body}</p>;
    return (
        <div className="space-y-3">
            {parsed.intro && <p className="whitespace-pre-wrap break-words">{parsed.intro}</p>}
            <ol className="space-y-2.5" data-testid="correction-points">
                {parsed.points.map((p, i) => (
                    <li key={i} className="flex gap-3">
                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#e17100]/15 text-xs font-bold text-[#e17100]">
                            {i + 1}
                        </span>
                        <div className="min-w-0 space-y-0.5">
                            {p.section && <p className="font-semibold">{p.section}</p>}
                            {p.problem && <p className="text-slate-600 dark:text-slate-300">{p.problem}</p>}
                            {p.fix && (
                                <p className="text-slate-700 dark:text-slate-200">
                                    <span className="font-semibold text-emerald-700 dark:text-emerald-400">Correction : </span>{p.fix}
                                </p>
                            )}
                        </div>
                    </li>
                ))}
            </ol>
            {parsed.outro && <p className="whitespace-pre-wrap break-words">{parsed.outro}</p>}
        </div>
    );
}
