import { LEVEL_LABEL } from './levelColors';
import type { CompanyDirectory } from '../../api-s/requests/CompanySpaceRequest';

/**
 * Lot 15.8 (corrections du 16/12, point 3) : formations d'une liste déroulante, en groupes par niveau
 * (« BTS · Bac+2 », « Bachelor · Bac+3 », « Mastère · Bac+5 »), avec leur nom complet.
 */
export default function ProgramOptions({ directory, exclude = [] }: { directory?: CompanyDirectory; exclude?: string[] }) {
    return (
        <>
            {(directory?.levels ?? []).map((level) => {
                const programs = level.domains.flatMap((d) => d.programs).filter((p) => !exclude.includes(p.slug));
                if (programs.length === 0) return null;
                return (
                    <optgroup key={level.level} label={LEVEL_LABEL[level.level] ?? level.level}>
                        {programs.map((p) => <option key={p.slug} value={p.slug}>{p.displayName}</option>)}
                    </optgroup>
                );
            })}
        </>
    );
}
