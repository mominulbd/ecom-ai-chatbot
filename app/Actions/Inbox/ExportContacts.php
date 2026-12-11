<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Contact;
use App\Models\User;
use App\Support\Audit;
use RuntimeException;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * CSV export of the (filtered) CRM list. Owner/admin only (checked in the request). Excel-friendly UTF-8 BOM.
 */
final class ExportContacts
{
    public function __construct(private readonly ContactQuery $query) {}

    /**
     * @param  array<string, mixed>  $filters
     */
    public function handle(User $actor, array $filters): StreamedResponse
    {
        Audit::record('contacts.exported', null, ['filters' => array_keys(array_filter($filters))]);
        $query = $this->query->handle($actor, $filters);

        return response()->streamDownload(function () use ($query): void {
            $out = fopen('php://output', 'wb');
            if ($out === false) {
                throw new RuntimeException('Cannot open the CSV stream.');
            }
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, ['name', 'phone', 'email', 'district', 'address', 'channels', 'tags', 'orders', 'total_spent_bdt', 'lead_stage', 'last_seen_at', 'created_at']);
            $query->chunk(500, function ($rows) use ($out): void {
                /** @var Contact $c */
                foreach ($rows as $c) {
                    fputcsv($out, [
                        $c->display_name, $c->phone, $c->email, $c->district, $c->address,
                        $c->identities->pluck('channel_type')->map(fn ($t) => $t?->value)->unique()->implode('|'),
                        $c->tags->pluck('name')->implode('|'),
                        (int) $c->orders_count,
                        number_format(((int) $c->getAttribute('total_spent_minor')) / 100, 2, '.', ''),
                        $c->profile['lead_stage'] ?? '',
                        $c->last_seen_at?->toIso8601String(), $c->created_at?->toIso8601String(),
                    ]);
                }
            });
            fclose($out);
        }, 'contacts-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}
