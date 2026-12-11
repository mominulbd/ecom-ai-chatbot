<?php

declare(strict_types=1);

namespace App\Services\Commerce;

use App\Models\ProductVariant;
use App\Support\BanglaDigits;
use App\Support\Money;
use RuntimeException;

/**
 * Product CSV parsing + validation (no writes). English or Bangla headers, comma/semicolon/tab, UTF-8 with or
 * without BOM, Bangla digits and ৳/tk/টাকা in prices. Row numbers are spreadsheet rows (header = 1).
 * Rows with the same product name are variants of one product; SKUs that exist in the catalog are updates.
 */
final class ProductCsv
{
    public const int MAX_ROWS = 5000;

    public const int QUEUE_THRESHOLD = 200;

    public const array COLUMNS = ['name', 'name_en', 'description', 'category', 'sku', 'price', 'compare_at_price', 'stock', 'option1_name', 'option1_value', 'option2_name', 'option2_value', 'image_url', 'status'];

    private const array ALIASES = [
        'name' => ['name', 'product_name', 'product', 'title', 'নাম', 'পণ্যের_নাম', 'প্রোডাক্টের_নাম', 'প্রোডাক্ট'],
        'name_en' => ['name_en', 'english_name', 'ইংরেজি_নাম'],
        'description' => ['description', 'details', 'বিবরণ', 'বর্ণনা'],
        'category' => ['category', 'ক্যাটাগরি', 'ক্যাটেগরি', 'বিভাগ'],
        'sku' => ['sku', 'code', 'product_code', 'এসকেইউ', 'কোড'],
        'price' => ['price', 'sale_price', 'দাম', 'মূল্য', 'বিক্রয়_মূল্য'],
        'compare_at_price' => ['compare_at_price', 'regular_price', 'old_price', 'আগের_দাম', 'আসল_দাম'],
        'stock' => ['stock', 'quantity', 'qty', 'স্টক', 'পরিমাণ'],
        'option1_name' => ['option1_name', 'অপশন1_নাম', 'অপশন_1_নাম'],
        'option1_value' => ['option1_value', 'অপশন1_মান', 'অপশন_1_মান'],
        'option2_name' => ['option2_name', 'অপশন2_নাম', 'অপশন_2_নাম'],
        'option2_value' => ['option2_value', 'অপশন2_মান', 'অপশন_2_মান'],
        'image_url' => ['image_url', 'image', 'image_link', 'ছবি', 'ছবির_লিংক'],
        'status' => ['status', 'স্ট্যাটাস', 'অবস্থা'],
    ];

    private const array STATUS = [
        'active' => 'active', 'draft' => 'draft', 'archived' => 'archived', 'সক্রিয়' => 'active', 'চালু' => 'active',
        'ড্রাফট' => 'draft', 'খসড়া' => 'draft', 'আর্কাইভ' => 'archived', 'বন্ধ' => 'archived',
    ];

    /**
     * @return array{total_rows: int, columns: list<string>, rows: list<array<string, mixed>>, errors: list<array{row: int, column: ?string, code: string, message: string, severity: string}>, summary: array{valid: int, invalid: int, create: int, update: int, warnings: int}}
     */
    public static function parse(string $text): array
    {
        $text = (string) preg_replace('/^\xEF\xBB\xBF/', '', $text);
        $firstLine = strtok($text, "\n") ?: '';
        $delims = [',' => substr_count($firstLine, ','), ';' => substr_count($firstLine, ';'), "\t" => substr_count($firstLine, "\t")];
        arsort($delims);
        $delimiter = (string) array_key_first($delims);

        $fh = fopen('php://memory', 'r+');
        if ($fh === false) {
            throw new RuntimeException('Cannot open the CSV stream.');
        }
        fwrite($fh, $text);
        rewind($fh);
        $records = [];
        while (($rec = fgetcsv($fh, null, $delimiter, '"', '')) !== false) {
            $records[] = array_map(fn ($c) => trim((string) $c), $rec);
        }
        fclose($fh);

        $errors = [];
        $header = array_shift($records);
        if ($header === null || $header === ['']) {
            return self::result(0, [], [], [self::err(1, null, 'empty_file', __('commerce.csv.empty_file'))]);
        }
        $index = [];
        $lookup = [];
        foreach (self::ALIASES as $col => $aliases) {
            foreach ($aliases as $a) {
                $lookup[self::normHeader($a)] = $col;
            }
        }
        foreach ($header as $i => $h) {
            $col = $lookup[self::normHeader((string) $h)] ?? null;
            if ($col && ! isset($index[$col])) {
                $index[$col] = $i;
            }
        }
        foreach (['name', 'price'] as $req) {
            if (! isset($index[$req])) {
                $errors[] = self::err(1, $req, 'missing_column', __('commerce.csv.missing_column', ['column' => $req]));
            }
        }
        $records = array_values(array_filter($records, fn ($r) => implode('', $r) !== ''));
        if ($errors !== []) {
            return self::result(count($records), array_keys($index), [], $errors);
        }
        if (count($records) > self::MAX_ROWS) {
            return self::result(count($records), array_keys($index), [], [self::err(0, null, 'too_many_rows', __('commerce.csv.too_many_rows', ['max' => self::MAX_ROWS]))]);
        }

        $cell = fn (array $rec, string $col): string => isset($index[$col]) ? trim((string) ($rec[$index[$col]] ?? '')) : '';
        $rows = [];
        $seenSku = [];
        $groups = [];
        foreach ($records as $n => $rec) {
            $rowNo = $n + 2;
            $rowErrors = [];
            $warnings = [];
            $name = (string) preg_replace('/\s+/u', ' ', $cell($rec, 'name'));
            if ($name === '') {
                $rowErrors[] = self::err($rowNo, 'name', 'required', __('commerce.csv.name_required'));
            }
            $priceRaw = $cell($rec, 'price');
            $price = $priceRaw === '' ? null : Money::parse(rtrim($priceRaw, '/-'));
            if ($priceRaw === '') {
                $rowErrors[] = self::err($rowNo, 'price', 'required', __('commerce.csv.price_required'));
            } elseif ($price === null) {
                $rowErrors[] = self::err($rowNo, 'price', 'invalid_price', __('commerce.csv.invalid_price', ['value' => $priceRaw]));
            } elseif (preg_match('/[\/\-]$/', $priceRaw)) {
                $warnings[] = self::err($rowNo, 'price', 'price_guessed', __('commerce.csv.price_guessed', ['value' => $priceRaw, 'price' => Money::format($price)]), 'warning');
            } elseif ($price < 10000) {
                $warnings[] = self::err($rowNo, 'price', 'price_low', __('commerce.csv.price_low'), 'warning');
            }
            $compareRaw = $cell($rec, 'compare_at_price');
            $compare = $compareRaw === '' ? null : Money::parse($compareRaw);
            if ($compareRaw !== '' && $compare === null) {
                $rowErrors[] = self::err($rowNo, 'compare_at_price', 'invalid_price', __('commerce.csv.invalid_price', ['value' => $compareRaw]));
            }
            $stockRaw = $cell($rec, 'stock');
            $stockLatin = str_replace([',', ' '], '', BanglaDigits::toLatin($stockRaw));
            $stock = $stockRaw === '' ? null : (ctype_digit($stockLatin) ? (int) $stockLatin : false);
            if ($stock === false) {
                $rowErrors[] = self::err($rowNo, 'stock', 'invalid_stock', __('commerce.csv.invalid_stock', ['value' => $stockRaw]));
            }
            $sku = $cell($rec, 'sku') ?: null;
            $optionNames = [];
            $options = [];
            foreach ([1, 2] as $k) {
                $on = $cell($rec, "option{$k}_name");
                $ov = $cell($rec, "option{$k}_value");
                if ($on !== '' && $ov === '') {
                    $rowErrors[] = self::err($rowNo, "option{$k}_value", 'option_value_missing', __('commerce.csv.option_value_missing', ['n' => $k]));
                } elseif ($on === '' && $ov !== '') {
                    $rowErrors[] = self::err($rowNo, "option{$k}_name", 'option_name_missing', __('commerce.csv.option_name_missing', ['n' => $k]));
                } elseif ($on !== '') {
                    $optionNames[] = $on;
                    $options[$on] = $ov;
                }
            }
            $image = $cell($rec, 'image_url');
            if ($image !== '' && ! preg_match('#^https?://#i', $image)) {
                $rowErrors[] = self::err($rowNo, 'image_url', 'invalid_url', __('commerce.csv.invalid_url'));
            }
            $statusRaw = mb_strtolower($cell($rec, 'status'));
            $status = $statusRaw === '' ? null : (self::STATUS[$statusRaw] ?? false);
            if ($status === false) {
                $rowErrors[] = self::err($rowNo, 'status', 'invalid_status', __('commerce.csv.invalid_status'));
            }
            if ($sku !== null && isset($seenSku[$sku])) {
                $rowErrors[] = self::err($rowNo, 'sku', 'duplicate_sku', __('commerce.csv.duplicate_sku', ['row' => $seenSku[$sku]]));
            }
            $group = mb_strtolower($name);
            if ($rowErrors === [] && isset($groups[$group])) {
                $g = &$groups[$group];
                if (array_map('mb_strtolower', $g['names']) !== array_map('mb_strtolower', $optionNames)) {
                    $rowErrors[] = self::err($rowNo, 'option1_name', 'option_names_mismatch', __('commerce.csv.option_names_mismatch', ['name' => $name]));
                } elseif ($optionNames === []) {
                    $rowErrors[] = self::err($rowNo, 'option1_name', 'options_required', __('commerce.csv.options_required', ['name' => $name]));
                } else {
                    $combo = mb_strtolower(implode('|', $options));
                    if (isset($g['combos'][$combo])) {
                        $rowErrors[] = self::err($rowNo, 'option1_value', 'duplicate_combination', __('commerce.csv.duplicate_combination'));
                    }
                    $g['combos'][$combo] = true;
                }
                unset($g);
            } elseif ($rowErrors === []) {
                $groups[$group] = ['names' => $optionNames, 'combos' => [mb_strtolower(implode('|', $options)) => true]];
            }
            if ($sku !== null && $rowErrors === []) {
                $seenSku[$sku] = $rowNo;
            }
            array_push($errors, ...$rowErrors, ...$warnings);
            $rows[] = [
                'row' => $rowNo, 'name' => $name, 'name_en' => $cell($rec, 'name_en') ?: null,
                'description' => $cell($rec, 'description') ?: null, 'category' => $cell($rec, 'category') ?: null,
                'sku' => $sku, 'price_minor' => $price, 'price_raw' => $priceRaw, 'compare_at_price_minor' => $compare,
                'stock' => $stock === false ? null : $stock, 'stock_raw' => $stockRaw, 'option_names' => $optionNames, 'options' => $options,
                'image_url' => $image ?: null, 'status' => $status ?: null,
                'valid' => $rowErrors === [], 'action' => 'create',
                'errors' => array_map(fn ($e) => $e['message'], $rowErrors), 'warnings' => array_map(fn ($e) => $e['message'], $warnings),
            ];
        }

        // Existing SKUs are updates.
        $skus = array_values(array_filter(array_column($rows, 'sku')));
        $existing = $skus === [] ? [] : array_flip(ProductVariant::query()->whereIn('sku', $skus)->pluck('sku')->all());
        foreach ($rows as &$r) {
            $r['action'] = $r['sku'] !== null && isset($existing[$r['sku']]) ? 'update' : 'create';
        }
        unset($r);

        return self::result(count($records), array_keys($index), $rows, $errors);
    }

    /**
     * @param  list<string>  $columns
     * @param  list<array<string, mixed>>  $rows
     * @param  list<array{row: int, column: string|null, code: string, message: string, severity: string}>  $errors
     * @return array{total_rows: int, columns: list<string>, rows: list<array<string, mixed>>, errors: list<array{row: int, column: string|null, code: string, message: string, severity: string}>, summary: array{valid: int, invalid: int, create: int, update: int, warnings: int}}
     */
    private static function result(int $total, array $columns, array $rows, array $errors): array
    {
        $valid = array_filter($rows, fn ($r) => $r['valid']);

        return [
            'total_rows' => $total,
            'columns' => $columns,
            'rows' => $rows,
            'errors' => $errors,
            'summary' => [
                'valid' => count($valid),
                'invalid' => $rows === [] ? $total : count($rows) - count($valid),
                'create' => count(array_filter($valid, fn ($r) => $r['action'] === 'create')),
                'update' => count(array_filter($valid, fn ($r) => $r['action'] === 'update')),
                'warnings' => count(array_filter($errors, fn ($e) => $e['severity'] === 'warning')),
            ],
        ];
    }

    /**
     * @return array{row: int, column: ?string, code: string, message: string, severity: string}
     */
    private static function err(int $row, ?string $column, string $code, string $message, string $severity = 'error'): array
    {
        return ['row' => $row, 'column' => $column, 'code' => $code, 'message' => $message, 'severity' => $severity];
    }

    private static function normHeader(string $h): string
    {
        return (string) preg_replace('/[\s\-.]+/u', '_', mb_strtolower(trim(BanglaDigits::toLatin($h))));
    }

    /** Template with BOM so Excel opens Bangla correctly. */
    public static function template(): string
    {
        $rows = [
            self::COLUMNS,
            ['সুতি থ্রি-পিস — ব্লক প্রিন্ট', 'Cotton Three-piece', 'আরামদায়ক সুতি কাপড়, ঈদ কালেকশন', 'থ্রি-পিস', 'TP-COT-112-BL-M', '1450', '1800', '12', 'রং', 'নীল', 'সাইজ', 'M', '', 'active'],
            ['সুতি থ্রি-পিস — ব্লক প্রিন্ট', 'Cotton Three-piece', '', 'থ্রি-পিস', 'TP-COT-112-BL-L', '1450', '1800', '8', 'রং', 'নীল', 'সাইজ', 'L', '', 'active'],
            ['লেদার ওয়ালেট', 'Leather Wallet', 'আসল চামড়া, ৬টি কার্ড স্লট', 'ব্যাগ ও ওয়ালেট', 'WL-LTH-004', '৳৯৫০', '', '২৫', '', '', '', '', '', 'draft'],
        ];
        $out = fopen('php://temp', 'r+');
        if ($out === false) {
            throw new RuntimeException('Cannot open the CSV stream.');
        }
        foreach ($rows as $r) {
            fputcsv($out, $r, ',', '"', '');
        }
        rewind($out);

        return "\xEF\xBB\xBF".stream_get_contents($out);
    }
}
