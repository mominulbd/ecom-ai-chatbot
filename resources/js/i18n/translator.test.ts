import { describe, expect, it } from 'vite-plus/test';
import { choose, replaceParams, translate } from './translator';
import type { Catalog } from './translator';

const catalog: Catalog = {
    bn: {
        core: {
            greeting: 'স্বাগতম, :name!',
            items: '{0} কোনো আইটেম নেই|{1} :count আইটেম|[2,*] :count আইটেম',
            only_bn: 'শুধু বাংলা',
        },
        '*': { Hello: 'হ্যালো' },
    },
    en: {
        core: {
            greeting: 'Welcome, :name!',
            items: '{0} No items|{1} :count item|[2,*] :count items',
            simple: 'apple|apples',
            fallback_only: 'English only',
        },
    },
};

describe('replaceParams', () => {
    it('replaces :param, :Param and :PARAM, longest first', () => {
        expect(
            replaceParams(':name / :Name / :NAME / :names', {
                name: 'rakib',
                names: 'all',
            }),
        ).toBe('rakib / Rakib / RAKIB / all');
    });
});

describe('choose', () => {
    it('supports Laravel intervals and simple pairs', () => {
        expect(choose('{0} none|{1} one|[2,*] many', 0, 'en')).toBe('none');
        expect(choose('{0} none|{1} one|[2,*] many', 1, 'en')).toBe('one');
        expect(choose('{0} none|{1} one|[2,*] many', 7, 'en')).toBe('many');
        expect(choose('apple|apples', 1, 'en')).toBe('apple');
        expect(choose('apple|apples', 3, 'en')).toBe('apples');
    });
});

describe('translate', () => {
    it('looks up dotted keys with params', () => {
        expect(
            translate(catalog, 'bn', 'en', 'core.greeting', { name: 'নুসরাত' }),
        ).toBe('স্বাগতম, নুসরাত!');
    });

    it('pluralises with count', () => {
        expect(
            translate(catalog, 'en', 'en', 'core.items', { count: 0 }, 0),
        ).toBe('No items');
        expect(
            translate(catalog, 'en', 'en', 'core.items', { count: 3 }, 3),
        ).toBe('3 items');
    });

    it('falls back to the fallback locale, undefined when missing (useT() then shows the key)', () => {
        expect(translate(catalog, 'bn', 'en', 'core.fallback_only')).toBe(
            'English only',
        );
        expect(translate(catalog, 'bn', 'en', 'core.missing')).toBeUndefined();
    });

    it('reads JSON translations from the * group', () => {
        expect(translate(catalog, 'bn', 'en', 'Hello')).toBe('হ্যালো');
    });
});
