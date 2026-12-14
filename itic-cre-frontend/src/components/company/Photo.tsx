import { FULL_SIZES } from './photos';
import type { EePhoto } from './photos';

/** Image en AVIF/WebP avec `srcset`, chargée en différé par défaut (photos officielles d'ITIC Paris). */
export function Photo({ photo: p, alt = '', sizes = FULL_SIZES, eager = false, className = '' }: {
    photo: EePhoto;
    /** Les photos sont décoratives (ambiance) : alt vide par défaut, à renseigner si l'image informe. */
    alt?: string;
    sizes?: string;
    /** true : photo du héros, chargée tout de suite (LCP). */
    eager?: boolean;
    className?: string;
}) {
    return (
        <picture>
            <source type="image/avif" srcSet={p.avifSrcSet} sizes={sizes} />
            <source type="image/webp" srcSet={p.webpSrcSet} sizes={sizes} />
            <img src={p.src} alt={alt} sizes={sizes} loading={eager ? 'eager' : 'lazy'}
                decoding={eager ? 'sync' : 'async'} fetchPriority={eager ? 'high' : undefined}
                className={`ee-photo ${className}`} draggable={false} />
        </picture>
    );
}
