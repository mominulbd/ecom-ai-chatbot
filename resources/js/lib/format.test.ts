import { describe, expect, it } from 'vite-plus/test';
import {
    formatBDT,
    formatClock,
    formatDate,
    formatNumber,
    formatRelative,
    formatRelativeShort,
    formatTime,
    parseTakaToMinor,
    toBanglaDigits,
    toLatinDigits,
} from './format';

describe('digits', () => {
    it('converts both ways', () => {
        expect(toBanglaDigits('2026-12-10 3:12')).toBe('২০২৬-১২-১০ ৩:১২');
        expect(toLatinDigits('৳১,২৫০')).toBe('৳1,250');
    });
});

describe('formatNumber', () => {
    it('uses lakh grouping and localised digits', () => {
        expect(formatNumber(1234567, 'en')).toBe('12,34,567');
        expect(formatNumber(1234567, 'bn')).toBe('১২,৩৪,৫৬৭');
    });
});

describe('formatBDT', () => {
    it('formats poisha as taka with lakh grouping', () => {
        expect(formatBDT(45835000, 'bn')).toBe('৳৪,৫৮,৩৫০');
        expect(formatBDT(45835000, 'en')).toBe('৳4,58,350');
        expect(formatBDT(125050, 'en')).toBe('৳1,250.50');
        expect(formatBDT(-12000, 'en')).toBe('-৳120');
        expect(formatBDT(12000, 'en', { symbol: false })).toBe('120');
    });
});

describe('parseTakaToMinor', () => {
    it('accepts Bangla digits, symbols and words', () => {
        expect(parseTakaToMinor('৳১,২৫০.৫০')).toBe(125050);
        expect(parseTakaToMinor('1250 tk')).toBe(125000);
        expect(parseTakaToMinor('৩৫০ টাকা')).toBe(35000);
        expect(parseTakaToMinor('abc')).toBeNull();
        expect(parseTakaToMinor('1.234')).toBeNull();
    });
});

describe('dates and times (Asia/Dhaka)', () => {
    const at = new Date('2026-12-10T09:12:00Z'); // 15:12 in Dhaka

    it('formats time with Bangla digits and Latin AM/PM', () => {
        expect(formatTime(at, 'bn')).toBe('৩:১২ PM');
        expect(formatTime(at, 'en')).toBe('3:12 PM');
    });

    it('formats dates', () => {
        expect(formatDate(at, 'bn')).toBe('১০ ডিসেম্বর ২০২৬');
        expect(formatDate(at, 'en')).toBe('10 Dec 2026');
    });

    it('formats relative times', () => {
        const now = new Date('2026-12-10T09:17:00Z');
        expect(
            formatRelative(new Date(now.getTime() - 10_000), 'bn', now),
        ).toBe('এইমাত্র');
        expect(formatRelativeShort(at, 'bn', now)).toBe('৫ মি');
        expect(formatRelativeShort(at, 'en', now)).toBe('5m');
    });

    it('formats resend clocks', () => {
        expect(formatClock(45, 'bn')).toBe('০০:৪৫');
        expect(formatClock(125, 'en')).toBe('02:05');
    });
});
