/**
 * Laravel-compatible translation logic (pure, unit-tested).
 *
 * - Keys are `file.key.nested` exactly like `__('file.key.nested')` in PHP.
 * - `:param` placeholders, with Laravel's case variants `:Param` (ucfirst) and `:PARAM` (upper).
 * - Pluralisation follows Laravel's MessageSelector: `apple|apples`,
 *   `{0} none|{1} one|[2,*] many`, `[1,5] few|[6,*] lots`. `:count` is always available.
 */
import type { Locale } from './locale-store';

export type MessageTree = { [key: string]: string | MessageTree | string[] };
export type Catalog = Partial<Record<string, MessageTree>>;
export type TranslateParams = Record<
    string,
    string | number | null | undefined
>;

export function lookup(
    tree: MessageTree | undefined,
    key: string,
): string | undefined {
    if (!tree) {
        return undefined;
    }

    // JSON translation files (lang/bn.json) are keyed by the whole sentence.
    const json = tree['*'];

    if (json && typeof json === 'object' && !Array.isArray(json)) {
        const hit = json[key];

        if (typeof hit === 'string') {
            return hit;
        }
    }

    let node: string | MessageTree | string[] | undefined = tree;

    for (const part of key.split('.')) {
        if (!node || typeof node !== 'object' || Array.isArray(node)) {
            return undefined;
        }

        node = node[part];
    }

    return typeof node === 'string' ? node : undefined;
}

export function replaceParams(
    message: string,
    params: TranslateParams = {},
): string {
    const keys = Object.keys(params).sort((a, b) => b.length - a.length);
    let out = message;

    for (const key of keys) {
        const raw = params[key];
        const value = raw === null || raw === undefined ? '' : String(raw);
        const upperFirst = value.charAt(0).toUpperCase() + value.slice(1);
        const Key = key.charAt(0).toUpperCase() + key.slice(1);

        out = out
            .replaceAll(`:${key.toUpperCase()}`, value.toUpperCase())
            .replaceAll(`:${Key}`, upperFirst)
            .replaceAll(`:${key}`, value);
    }

    return out;
}

function matchInterval(segment: string, count: number): string | undefined {
    const m = segment.match(/^[\s]*([{[]([^\]}]*)[}\]])\s*([\s\S]*)$/);

    if (!m) {
        return undefined;
    }

    const condition = m[1];
    const value = m[3];

    if (condition.startsWith('{')) {
        const allowed = m[2].split(',').map((s) => s.trim());

        return allowed.includes(String(count)) ? value : undefined;
    }

    const [from, to] = m[2].split(',').map((s) => s.trim());
    const lo = from === '*' ? -Infinity : Number(from);
    const hi = to === '*' || to === undefined ? Infinity : Number(to);

    return count >= lo && count <= hi ? value : undefined;
}

/** Laravel's plural index: bn and en both use "one" for exactly 1, "other" otherwise. */
function pluralIndex(locale: Locale, count: number): number {
    void locale;

    return Math.abs(count) === 1 ? 0 : 1;
}

export function choose(message: string, count: number, locale: Locale): string {
    const segments = message.split('|');

    for (const segment of segments) {
        const hit = matchInterval(segment, count);

        if (hit !== undefined) {
            return hit.trim();
        }
    }

    const stripped = segments.map((s) =>
        s.replace(/^[\s]*[{[][^\]}]*[}\]]\s*/, ''),
    );

    if (stripped.length === 1) {
        return stripped[0];
    }

    const index = pluralIndex(locale, count);

    return (stripped[index] ?? stripped[stripped.length - 1]).trim();
}

export function translate(
    catalog: Catalog,
    locale: Locale,
    fallback: Locale,
    key: string,
    params?: TranslateParams,
    count?: number,
): string | undefined {
    const message =
        lookup(catalog[locale], key) ?? lookup(catalog[fallback], key);

    if (message === undefined) {
        return undefined;
    }

    const n =
        count ?? (typeof params?.count === 'number' ? params.count : undefined);
    const chosen =
        n !== undefined && message.includes('|')
            ? choose(message, n, locale)
            : message;

    return replaceParams(chosen, params);
}
