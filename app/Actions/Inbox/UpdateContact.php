<?php

declare(strict_types=1);

namespace App\Actions\Inbox;

use App\Models\Contact;
use App\Models\Conversation;
use App\Models\Tag;
use App\Support\Audit;
use App\Support\Phone;
use Illuminate\Support\Arr;

/**
 * Edits a CRM contact (name, phone, email, address, district, area, notes, lead stage, custom fields) and
 * refreshes its open inbox rows. PII is not copied into the audit log, only the changed field names.
 */
final class UpdateContact
{
    /**
     * @param  array<string, mixed>  $data
     */
    public function handle(Contact $contact, array $data): Contact
    {
        $attrs = [];
        foreach (['name' => 'display_name', 'email' => 'email', 'address' => 'address', 'district' => 'district', 'area' => 'area', 'notes' => 'notes'] as $in => $col) {
            if (array_key_exists($in, $data)) {
                $attrs[$col] = filled($data[$in]) ? trim((string) $data[$in]) : null;
            }
        }
        if (array_key_exists('phone', $data)) {
            $attrs['phone'] = filled($data['phone']) ? Phone::normalizeBd((string) $data['phone']) : null;
        }

        $profile = $contact->profile;
        if (array_key_exists('lead_stage', $data)) {
            $profile['lead_stage'] = $data['lead_stage'];
        }
        if (array_key_exists('custom_fields', $data) && is_array($data['custom_fields'])) {
            $profile['custom_fields'] = array_filter(
                array_merge((array) ($profile['custom_fields'] ?? []), $data['custom_fields']),
                fn ($v) => $v !== null && $v !== '',
            );
        }
        $attrs['profile'] = $profile;

        $contact->fill($attrs);
        $changed = array_keys(Arr::except($contact->getDirty(), ['updated_at']));
        $contact->save();

        if ($changed !== []) {
            Audit::record('contact.updated', $contact, ['fields' => $changed]);
            if (array_intersect($changed, ['display_name', 'phone']) !== []) {
                Conversation::query()->where('contact_id', $contact->id)->where('status', '!=', 'closed')
                    ->latest('last_message_at')->limit(20)->get()
                    ->each(fn (Conversation $c) => BroadcastConversation::updated($c));
            }
        }

        return $contact;
    }

    /**
     * @param  list<string>  $tagIds
     */
    public function syncTags(Contact $contact, array $tagIds): Contact
    {
        $ids = Tag::query()->whereKey(array_values(array_unique($tagIds)))->pluck('id');
        $contact->tags()->sync($ids->mapWithKeys(fn ($id) => [$id => ['workspace_id' => $contact->workspace_id]])->all());

        return $contact;
    }
}
