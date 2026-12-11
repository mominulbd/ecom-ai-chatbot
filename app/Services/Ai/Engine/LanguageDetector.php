<?php

declare(strict_types=1);

namespace App\Services\Ai\Engine;

use App\Enums\ReplyLanguage;

/**
 * Script / register detection for customer messages: Bangla script, Banglish (romanized Bangla) or English.
 * Cheap and deterministic: the share of Bangla letters, then a lexicon vote between common Banglish and English
 * function words for Latin text (research/09 §1.2).
 */
final class LanguageDetector
{
    public const BN = 'bn';

    public const BANGLISH = 'banglish';

    public const EN = 'en';

    public const MIXED = 'mixed';

    private const BANGLISH_WORDS = 'ami amra amar amake amader apni apnar apnara apnake apnader tumi tomar tomake tui tor vai bhai vaiya bhaiya vaia
        apu apa afa dada didi bon koto kto koi kothay kothai kobe keno kemon kmn kivabe kibhabe kibabe kise kisu kichu
        dam daam taka takar takay tk ache ase achhe asen achen nai nei naki kina ki kii eta ota oita eita eitar etar otar oi ei
        ekta ekti duita duto dui tin char pach pac hobe hbe hoy hoi hoise hoyeche hoyse hoilo holo hole hobena korbo korte kore
        korun koren korben korechi korsi korlam dite diben deben diyen dao den dibo dichi disi deya dewa chai cai chaisi chaichi
        lagbe lagbo lage pabo paben pai painai jabe jai jaben jacche jasse niye nite nibo nobo nilam thik ok accha acha achha
        kintu abar ekhon akhon ajke aj kal kalke shob sob sb onek valo bhalo valoi sundor khub ar aro theke porjonto jonno jnno
        dhonnobad dhonnobaad dhanyabad bolben bolen bolo janaben jante janan pathan pathiye pathaben deliveri
        jodi tahole tahle tobe chilo achi tumar apner amr apnr kotodin koydin koyta kotota rong lal nil kalo sada sobuj holud
        golapi kapor jama shari sari panjabi juta bag hoye geche gese ashe ashbe asbe dekhan dekhte dekhi dekhaben
        na ha haa hae ji jii tik thikache bujhlam bujhi bujhte mone parben parbo parbe pari parina hocche hosse dorkar valobasa sathe shathe';

    private const ENGLISH_WORDS = "the is are was were be been do does did you your yours have has had what how much many please want need can could
        would will should this that these those there here for of and with it its my me i am hello hi hey thanks thank
        available send give when where which why who any still get buy cost shipping deliver an if not don't dont can't cant
        i'm im it's whats what's about from they them their our we us just like same also only more less than very really
        know tell show looking interested";

    /** @var array<string, true>|null */
    private static ?array $banglish = null;

    /** @var array<string, true>|null */
    private static ?array $english = null;

    /**
     * @return array{language: string|null, bangla_ratio: float, banglish_hits: int, english_hits: int}
     */
    public static function detect(string $input): array
    {
        $text = (string) preg_replace(['/https?:\/\/\S+/i', '/\S+@\S+\.\S+/', '/@\w+/'], ' ', $input);

        $bn = preg_match_all('/[\x{0980}-\x{09E5}\x{09F0}\x{09F1}]/u', $text);
        $latin = preg_match_all('/[A-Za-z]/', $text);
        $letters = $bn + $latin;

        if ($letters === 0) {
            return ['language' => null, 'bangla_ratio' => 0.0, 'banglish_hits' => 0, 'english_hits' => 0];
        }

        $ratio = $bn / $letters;
        preg_match_all("/[a-z][a-z']*/", mb_strtolower($text), $m);

        $banglishHits = 0;
        $englishHits = 0;
        foreach ($m[0] as $word) {
            $word = rtrim($word, "'");
            if (isset(self::banglish()[$word])) {
                $banglishHits++;
            } elseif (isset(self::english()[$word])) {
                $englishHits++;
            }
        }

        $language = match (true) {
            $ratio >= 0.6 => self::BN,
            $ratio >= 0.25 => self::MIXED,
            $banglishHits > $englishHits => self::BANGLISH,
            // Latin text with no lexicon hits ("price?", "size xl") defaults to English.
            default => self::EN,
        };

        return ['language' => $language, 'bangla_ratio' => $ratio, 'banglish_hits' => $banglishHits, 'english_hits' => $englishHits];
    }

    /**
     * Chooses the reply register. A fixed workspace setting wins; "auto" mirrors the latest customer message that has
     * letters (mixed resolves to Bangla script when it carries a meaningful share of Bangla letters).
     *
     * @param  list<string>  $customerTexts  oldest first
     * @return array{register: string, detected: string|null}
     */
    public static function resolve(ReplyLanguage|string $setting, array $customerTexts): array
    {
        $setting = $setting instanceof ReplyLanguage ? $setting->value : $setting;
        $detected = null;
        $ratio = 0.0;

        for ($i = count($customerTexts) - 1; $i >= 0; $i--) {
            $d = self::detect($customerTexts[$i]);
            if ($d['language'] !== null) {
                $detected = $d['language'];
                $ratio = $d['bangla_ratio'];
                break;
            }
        }

        if ($setting !== 'auto') {
            return ['register' => $setting, 'detected' => $detected];
        }

        return match ($detected) {
            self::BN, self::BANGLISH, self::EN => ['register' => $detected, 'detected' => $detected],
            self::MIXED => ['register' => $ratio >= 0.4 ? self::BN : self::BANGLISH, 'detected' => $detected],
            default => ['register' => self::BN, 'detected' => $detected],
        };
    }

    /** @return array<string, true> */
    private static function banglish(): array
    {
        return self::$banglish ??= array_fill_keys(preg_split('/\s+/', trim(self::BANGLISH_WORDS)) ?: [], true);
    }

    /** @return array<string, true> */
    private static function english(): array
    {
        return self::$english ??= array_fill_keys(preg_split('/\s+/', trim(self::ENGLISH_WORDS)) ?: [], true);
    }
}
