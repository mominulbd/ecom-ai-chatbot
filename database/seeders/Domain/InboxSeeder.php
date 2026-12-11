<?php

declare(strict_types=1);

namespace Database\Seeders\Domain;

use App\Enums\AiMode;
use App\Enums\ChannelStatus;
use App\Enums\ChannelType;
use App\Enums\ConversationStatus;
use App\Enums\DeliveryStatus;
use App\Enums\MessageDirection;
use App\Enums\SenderType;
use App\Models\Channel;
use App\Models\Comment;
use App\Models\Contact;
use App\Models\ContactIdentity;
use App\Models\Conversation;
use App\Models\Message;
use App\Models\Note;
use App\Models\Order;
use App\Models\Product;
use App\Models\Tag;
use App\Models\User;
use App\Models\Workspace;
use App\Support\Tenancy\CurrentWorkspace;
use Carbon\CarbonInterface;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Inbox demo data mirroring Figma 04 Inbox (33:2822), 18 Mobile Inbox, 05 Comments and 09 Contacts CRM:
 * ~25 Bangla/Banglish conversations across Messenger / Instagram / WhatsApp (price, size, delivery charge, COD,
 * AI replies, a handed-off chat with a voice-note transcript), comments on 3 posts and 30 tagged contacts.
 *
 * Idempotent: everything is keyed by stable external ids. Runs alone with
 * `php artisan db:seed --class='Database\Seeders\Domain\InboxSeeder'`.
 */
class InboxSeeder extends Seeder
{
    private CarbonInterface $now;

    /** @var array<string, Channel> */
    private array $channels = [];

    /** @var array<string, Tag> */
    private array $tags = [];

    private ?User $owner = null;

    private ?User $agent = null;

    public function run(): void
    {
        $ws = CurrentWorkspace::check() ? CurrentWorkspace::get() : Workspace::query()->where('slug', DatabaseSeeder::DEMO_SLUG)->first();
        if (! $ws) {
            $this->command?->warn('InboxSeeder: demo workspace not found, run the DatabaseSeeder first.');

            return;
        }

        CurrentWorkspace::runAs($ws, function (Workspace $ws): void {
            $this->now = now();
            $this->owner = User::query()->where('email', 'owner@demo.test')->first();
            $this->agent = User::query()->where('email', 'agent@demo.test')->first();
            $this->seedChannels();
            $this->seedTags();

            foreach ($this->conversations() as $spec) {
                $this->seedConversation($spec);
            }
            foreach ($this->extraContacts() as $spec) {
                $this->seedContactOnly($spec);
            }
            $this->seedComments();
        });
    }

    private function seedChannels(): void
    {
        $defs = [
            'messenger' => [ChannelType::Messenger, 'Demo Fashion BD', 'demo_page_100200300'],
            'instagram' => [ChannelType::Instagram, '@demofashionbd', 'demo_ig_178400000'],
            'whatsapp' => [ChannelType::Whatsapp, '+880 1711-000000', 'demo_wa_8801711000000'],
            'fb_comments' => [ChannelType::FbComments, 'Demo Fashion BD', 'demo_page_100200300_comments'],
        ];

        foreach ($defs as $key => [$type, $name, $external]) {
            $this->channels[$key] = Channel::query()->where('type', $type)->orderBy('created_at')->first()
                ?? Channel::query()->create([
                    'type' => $type,
                    'status' => ChannelStatus::Active,
                    'name' => $name,
                    'external_id' => $external,
                    'access_token' => 'demo-token-'.$key,
                    'scopes' => [],
                    'ai_enabled' => true,
                    'webhook_subscribed' => true,
                    'connected_at' => $this->now->copy()->subMonths(3),
                    'connected_by' => $this->owner?->id,
                ]);
        }
    }

    private function seedTags(): void
    {
        $defs = [
            'vip' => ['ভিআইপি', '#4F46E5'], 'repeat' => ['রিপিট', '#16A34A'], 'lead' => ['লিড', '#0EA5E9'],
            'risky' => ['রিস্কি', '#DC2626'], 'wholesale' => ['পাইকারি', '#D97706'], 'saree' => ['শাড়ি প্রেমী', '#7C3AED'],
            'jamdani' => ['জামদানি', '#4F46E5'], 'bargain' => ['দরদাম করে', '#D97706'], 'ctg' => ['চট্টগ্রাম', '#64748B'],
            'eid' => ['ঈদ ক্যাম্পেইন', '#0EA5E9'], 'new' => ['নতুন', '#64748B'], 'advance' => ['অগ্রিম চাই', '#D97706'],
            'returned' => ['রিটার্ন', '#DC2626'], 'corporate' => ['কর্পোরেট', '#4F46E5'], 'tiktok' => ['TikTok লিড', '#0EA5E9'],
            'cancelled' => ['বাতিল করেছে', '#DC2626'], 'nakshi' => ['নকশিকাঁথা', '#7C3AED'], 'bag' => ['ব্যাগ', '#64748B'],
        ];
        foreach ($defs as $key => [$name, $color]) {
            $this->tags[$key] = Tag::query()->firstOrCreate(['name' => $name], ['color' => $color]);
        }
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function seedConversation(array $spec): void
    {
        $channel = $this->channels[$spec['channel']];
        $contact = $this->contact($spec);

        $identity = ContactIdentity::query()->firstOrCreate(
            ['channel_id' => $channel->id, 'external_user_id' => 'demo_'.$spec['key']],
            [
                'contact_id' => $contact->id,
                'channel_type' => $channel->type,
                'username' => $spec['username'] ?? null,
                'profile' => ['name' => $spec['name']],
            ],
        );

        $existing = Conversation::query()->where('contact_identity_id', $identity->id)->first();
        if ($existing) {
            // Re-runs keep demo data but migrate older free-text handoff reasons to the AI domain's codes.
            if (($spec['handoff_reason'] ?? null) !== null && $existing->handoff_reason !== $spec['handoff_reason']) {
                $existing->forceFill(['handoff_reason' => $spec['handoff_reason']])->save();
                Message::query()->where('conversation_id', $existing->id)->where('content->type', 'event')->where('content->event', 'handoff')->get()
                    ->each(fn (Message $m) => $m->forceFill(['content' => [...$m->content, 'params' => ['reason' => $spec['handoff_reason'], 'detail' => $m->content['params']['reason'] ?? null]]])->save());
            }

            return;
        }

        $messages = $spec['messages'];
        $lastAt = $this->at(end($messages)['at']);
        $lastCustomer = null;
        foreach ($messages as $m) {
            if (($m['from'] ?? null) === 'customer') {
                $lastCustomer = $m;
            }
        }
        $last = end($messages);

        $conversation = Conversation::query()->create([
            'contact_id' => $contact->id,
            'contact_identity_id' => $identity->id,
            'channel_id' => $channel->id,
            'channel_type' => $channel->type,
            'status' => $spec['status'] ?? ConversationStatus::Open,
            'ai_mode' => $spec['ai_mode'] ?? AiMode::Ai,
            'ai_paused_reason' => $spec['paused'] ?? null,
            'handoff_reason' => $spec['handoff_reason'] ?? null,
            'handoff_summary' => $spec['handoff_summary'] ?? null,
            'handoff_at' => isset($spec['handoff_reason']) ? $lastAt->copy()->subMinutes(30) : null,
            'assignee_user_id' => match ($spec['assignee'] ?? null) {
                'owner' => $this->owner?->id,
                'agent' => $this->agent?->id,
                default => null,
            },
            'last_message_at' => $lastAt,
            'last_message_preview' => Str::limit((string) ($last['text'] ?? '[voice]'), 140),
            'last_message_direction' => $last['from'] === 'customer' ? MessageDirection::Inbound : MessageDirection::Outbound,
            'last_customer_message_at' => $lastCustomer ? $this->at($lastCustomer['at']) : null,
            'unread_count' => $spec['unread'] ?? 0,
            'summary' => $spec['summary'] ?? null,
            'closed_at' => ($spec['status'] ?? null) === ConversationStatus::Closed ? $lastAt : null,
            'created_at' => $this->at($messages[0]['at']),
        ]);

        $tagIds = [];
        foreach ($spec['conv_tags'] ?? [] as $t) {
            $tagIds[$this->tags[$t]->id] = ['workspace_id' => $conversation->workspace_id];
        }
        $conversation->tags()->sync($tagIds);

        foreach ($messages as $i => $m) {
            $this->message($conversation, $spec['key'], $i, $m);
        }
        foreach ($spec['notes'] ?? [] as $n) {
            Note::query()->create([
                'conversation_id' => $conversation->id,
                'author_user_id' => ($n['by'] ?? 'agent') === 'owner' ? $this->owner?->id : $this->agent?->id,
                'body' => $n['body'],
                'created_at' => $this->at($n['at']),
                'updated_at' => $this->at($n['at']),
            ]);
        }

        if (isset($spec['orders'])) {
            $this->orders($contact, $conversation, $spec['orders']);
        }
    }

    /**
     * @param  array<string, mixed>  $m
     */
    private function message(Conversation $c, string $key, int $i, array $m): void
    {
        $from = $m['from'];
        $content = match ($m['type'] ?? 'text') {
            'voice' => ['type' => 'media', 'text' => null, 'attachments' => [[
                'kind' => 'audio', 'media_asset_id' => null, 'url' => null, 'mime_type' => 'audio/ogg', 'file_name' => 'voice.ogg',
                'size_bytes' => 48000, 'duration_sec' => $m['duration'] ?? 32, 'transcript' => $m['transcript'],
            ]]],
            'image' => ['type' => 'media', 'text' => $m['text'] ?? null, 'attachments' => [[
                'kind' => 'image', 'media_asset_id' => null, 'url' => null, 'mime_type' => 'image/jpeg', 'file_name' => 'photo.jpg',
                'size_bytes' => 182000, 'duration_sec' => null,
            ]]],
            'product' => $this->productCard($m),
            'order' => ['type' => 'order_confirmation', 'text' => $m['text'], 'order_id' => (string) Str::uuid7(), 'order_number' => $m['number'], 'total_minor' => $m['total'], 'confirmed' => $m['confirmed'] ?? false],
            'event' => ['type' => 'event', 'event' => $m['event'], 'params' => (object) ($m['params'] ?? [])],
            default => ['type' => 'text', 'text' => $m['text']],
        };

        $sender = match ($from) {
            'customer' => SenderType::Customer,
            'ai' => SenderType::Ai,
            'system' => SenderType::System,
            default => SenderType::Agent,
        };

        Message::query()->firstOrCreate(
            ['channel_id' => $c->channel_id, 'external_id' => 'demo_'.$key.'_'.$i],
            [
                'conversation_id' => $c->id,
                'direction' => $from === 'customer' ? MessageDirection::Inbound : MessageDirection::Outbound,
                'sender_type' => $sender,
                'sender_user_id' => match ($from) {
                    'owner' => $this->owner?->id,
                    'agent' => $this->agent?->id,
                    default => null,
                },
                'origin' => $from === 'system' ? 'system' : ($from === 'customer' ? null : 'app'),
                'content' => $content,
                'text' => $content['text'] ?? ($m['transcript'] ?? null),
                'delivery_status' => $m['status'] ?? ($from === 'customer' ? DeliveryStatus::Delivered : DeliveryStatus::Read),
                'error_code' => isset($m['error']) ? 'CHANNEL_API_ERROR' : null,
                'error_message' => $m['error'] ?? null,
                'ai_meta' => $from === 'ai' ? ['model' => 'gpt-4.1-mini', 'confidence' => 0.92, 'tool_calls' => [], 'sources' => [], 'verifier' => ['passed' => true, 'issues' => []], 'latency_ms' => 1800] : null,
                'sent_at' => $this->at($m['at']),
                'created_at' => $this->at($m['at']),
            ],
        );
    }

    /**
     * @param  array<string, mixed>  $m
     * @return array<string, mixed>
     */
    private function productCard(array $m): array
    {
        $product = class_exists(Product::class) ? Product::query()->with('defaultVariant')->where('name', 'ilike', '%'.($m['match'] ?? 'শাড়ি').'%')->first() : null;

        return ['type' => 'products', 'text' => $m['text'] ?? null, 'products' => [[
            'product_id' => (string) ($product->id ?? Str::uuid7()),
            'variant_id' => null,
            'title' => $product->name ?? $m['title'],
            'subtitle' => $m['subtitle'] ?? null,
            'price_minor' => $m['price'],
            'image_url' => null,
            'in_stock' => true,
        ]]];
    }

    /**
     * @param  list<array{status: string, total: int, days: int}>  $orders
     */
    private function orders(Contact $contact, ?Conversation $c, array $orders): void
    {
        if (! class_exists(Order::class) || Order::query()->where('contact_id', $contact->id)->exists()) {
            return;
        }

        foreach ($orders as $o) {
            Order::factory()->create([
                'contact_id' => $contact->id,
                'conversation_id' => $c?->id,
                'status' => $o['status'],
                'source' => $c ? $c->channel_type->value : 'manual',
                'customer_name' => $contact->display_name,
                'customer_phone' => $contact->phone ?? '+8801700000000',
                'shipping_address' => $contact->address ?? 'ঢাকা',
                'district' => $contact->district,
                'subtotal_minor' => $o['total'] - 7000,
                'delivery_charge_minor' => 7000,
                'total_minor' => $o['total'],
                'created_at' => $this->now->copy()->subDays($o['days']),
                'confirmed_at' => $this->now->copy()->subDays($o['days']),
            ]);
        }
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function contact(array $spec): Contact
    {
        $contact = Contact::query()->firstOrCreate(
            ['phone' => $spec['phone']],
            [
                'display_name' => $spec['name'],
                'district' => $spec['district'] ?? 'ঢাকা',
                'area' => $spec['area'] ?? null,
                'address' => $spec['address'] ?? null,
                'profile' => [
                    'lead_stage' => $spec['stage'] ?? 'interested',
                    'custom_fields' => $spec['fields'] ?? [],
                ],
                'last_seen_at' => $this->at($spec['messages'][array_key_last($spec['messages'])]['at'] ?? ($spec['seen'] ?? 600)),
                'created_at' => $this->now->copy()->subDays($spec['since_days'] ?? 30),
            ],
        );

        if ($contact->tags()->count() === 0 && ! empty($spec['tags'])) {
            $tagIds = [];
            foreach ($spec['tags'] as $t) {
                $tagIds[$this->tags[$t]->id] = ['workspace_id' => $contact->workspace_id];
            }
            $contact->tags()->sync($tagIds);
        }

        return $contact;
    }

    /**
     * @param  array<string, mixed>  $spec
     */
    private function seedContactOnly(array $spec): void
    {
        $spec['messages'] = [];
        $contact = $this->contact($spec);
        $channel = $this->channels[$spec['channel']];
        ContactIdentity::query()->firstOrCreate(
            ['channel_id' => $channel->id, 'external_user_id' => 'demo_'.$spec['key']],
            ['contact_id' => $contact->id, 'channel_type' => $channel->type, 'last_inbound_at' => $this->at($spec['seen'])],
        );
        if (isset($spec['orders'])) {
            $this->orders($contact, null, $spec['orders']);
        }
    }

    /** Minutes ago → time. */
    private function at(int|float $minutesAgo): CarbonInterface
    {
        return $this->now->copy()->subSeconds((int) round($minutesAgo * 60));
    }

    private function seedComments(): void
    {
        $channel = $this->channels['fb_comments'];
        $ig = $this->channels['instagram'];
        $posts = [
            ['id' => 'demo_post_eid', 'ch' => $channel, 'type' => 'fb_comments', 'preview' => 'ঈদ কালেকশন ২০২৭ — হাতে বোনা জামদানি, সীমিত স্টক 🌙', 'hours' => 2],
            ['id' => 'demo_post_panjabi', 'ch' => $ig, 'type' => 'instagram', 'preview' => 'নতুন পাঞ্জাবি রিল — সুতি, M থেকে XXL সব সাইজ', 'hours' => 5],
            ['id' => 'demo_post_delivery', 'ch' => $channel, 'type' => 'fb_comments', 'preview' => 'ঢাকার ভিতরে ফ্রি ডেলিভারি — শুধু এই সপ্তাহে!', 'hours' => 26],
        ];
        $comments = [
            ['demo_post_eid', 'রাকিব হাসান', 'আপু শাড়িটার দাম কত? লাল রঙেরটা কি স্টকে আছে?', 'price_query', 3, null],
            ['demo_post_eid', 'নুসরাত জাহান', 'অর্ডার করতে চাই, মিরপুর ১০ এ ডেলিভারি কবে পাবো?', 'order_intent', 12, ['ai', 'ধন্যবাদ আপু! ইনবক্সে বিস্তারিত পাঠিয়েছি — মিরপুরে ২-৩ দিনে ডেলিভারি, চার্জ ৳৬০।', 'ai']],
            ['demo_post_eid', 'তানভীর আহমেদ', 'গত সপ্তাহে অর্ডার দিয়েছি এখনো পাইনি। এটা কেমন সার্ভিস??', 'complaint', 25, null],
            ['demo_post_eid', 'Sumaiya Akter', 'dam koto apu? inbox plz', 'price_query', 40, ['ai', 'ইনবক্সে দাম পাঠিয়েছি আপু, চেক করুন 💌', null]],
            ['demo_post_eid', 'Promo Deals BD', '🔥 সস্তায় ফলোয়ার কিনুন! লিংকে ক্লিক করুন', 'spam', 55, 'hidden'],
            ['demo_post_eid', 'ফারজানা রহমান', 'কালারটা অসাধারণ 😍', 'praise', 70, ['agent', 'ধন্যবাদ আপু ❤️', null]],
            ['demo_post_panjabi', 'আরিফ চৌধুরী', 'XL সাইজ আছে? নীল রঙে', 'product_question', 90, null],
            ['demo_post_panjabi', 'Shamim Reza', 'price?', 'price_query', 120, ['ai', 'দাম ৳১,৮৫০ — ইনবক্সে সাইজ চার্ট পাঠিয়েছি।', 'ai']],
            ['demo_post_panjabi', 'মিতু দাস', 'ঢাকার বাইরে পাঠান?', 'product_question', 150, null],
            ['demo_post_delivery', 'ইমরান হোসেন', 'সাভারে ফ্রি ডেলিভারি হবে?', 'product_question', 1500, ['agent', 'সাভার ঢাকার বাইরে ধরা হয় ভাই, চার্জ ৳১০০।', null]],
            ['demo_post_delivery', 'শারমিন আক্তার', 'কতদিন অফার থাকবে?', 'other', 1560, null],
        ];

        foreach ($comments as $i => [$post, $author, $text, $intent, $mins, $reply]) {
            $p = collect($posts)->firstWhere('id', $post);
            Comment::query()->firstOrCreate(
                ['channel_id' => $p['ch']->id, 'external_id' => 'demo_comment_'.$i],
                [
                    'channel_type' => $p['type'],
                    'post_external_id' => $post,
                    'post_permalink' => null,
                    'post_preview' => $p['preview'],
                    'author_external_id' => 'demo_author_'.$i,
                    'author_name' => $author,
                    'text' => $text,
                    'intent' => $intent,
                    'is_hidden' => $reply === 'hidden',
                    'public_reply_text' => is_array($reply) ? $reply[1] : null,
                    'public_reply_by' => is_array($reply) ? $reply[0] : null,
                    'public_replied_at' => is_array($reply) ? $this->at($mins - 1) : null,
                    'public_reply_external_id' => is_array($reply) ? 'demo_reply_'.$i : null,
                    'private_reply_text' => is_array($reply) && $reply[2] ? 'আসসালামু আলাইকুম! আপনার প্রশ্নের উত্তর ইনবক্সে দিয়েছি 🙏' : null,
                    'private_reply_by' => is_array($reply) && $reply[2] ? $reply[2] : null,
                    'private_replied_at' => is_array($reply) && $reply[2] ? $this->at($mins - 1) : null,
                    'commented_at' => $this->at($mins),
                ],
            );
        }
    }

    /**
     * @return list<array<string, mixed>>
     */
    private function conversations(): array
    {
        $c = fn (string $text, float $at, array $extra = []) => ['from' => 'customer', 'text' => $text, 'at' => $at, ...$extra];
        $ai = fn (string $text, float $at, array $extra = []) => ['from' => 'ai', 'text' => $text, 'at' => $at, ...$extra];
        $ag = fn (string $text, float $at, string $who = 'owner', array $extra = []) => ['from' => $who, 'text' => $text, 'at' => $at, ...$extra];
        $ev = fn (string $event, float $at, array $params = []) => ['from' => 'system', 'type' => 'event', 'event' => $event, 'params' => $params, 'at' => $at];

        return [
            [
                'key' => 'sabrina', 'name' => 'সাবরিনা ইসলাম', 'phone' => '+8801711482193', 'channel' => 'messenger', 'district' => 'চট্টগ্রাম',
                'area' => 'আগ্রাবাদ', 'address' => 'বাসা ৭, রোড ৩, আগ্রাবাদ, চট্টগ্রাম', 'since_days' => 280,
                'ai_mode' => AiMode::Human, 'paused' => 'takeover', 'assignee' => 'owner', 'stage' => 'negotiating',
                'handoff_reason' => 'policy',
                'handoff_summary' => 'কাস্টমার ২টা জামদানি নিতে চান, দাম ৳৬,২০০ করে চাইছেন। আগ্রাবাদে ডেলিভারি।',
                'summary' => 'জামদানি ও পাঞ্জাবি পছন্দ করেন, ঈদ মৌসুমে কেনেন। আগে ২টা পার্সেল রিফিউজ করেছেন — অগ্রিম নিয়ে পাঠানো নিরাপদ।',
                'tags' => ['jamdani', 'bargain', 'ctg', 'eid'], 'conv_tags' => ['jamdani', 'bargain', 'ctg', 'eid'],
                'fields' => ['পছন্দের রং' => 'লাল, মেরুন', 'ব্লাউজ সাইজ' => '৩৬', 'পেমেন্ট পছন্দ' => 'bKash + COD', 'উৎস' => 'FB বিজ্ঞাপন · ঈদ'],
                'orders' => [['status' => 'delivered', 'total' => 340000, 'days' => 40], ['status' => 'delivered', 'total' => 285000, 'days' => 90], ['status' => 'returned', 'total' => 210000, 'days' => 120], ['status' => 'delivered', 'total' => 260000, 'days' => 150], ['status' => 'returned', 'total' => 180000, 'days' => 200]],
                'messages' => [
                    $ev('ad_referral', 50, ['name' => 'ঈদ জামদানি কালেকশন']),
                    $c('আপু লাল জামদানিটার দাম কত?', 49),
                    ['from' => 'ai', 'type' => 'product', 'title' => 'হাতে বোনা জামদানি শাড়ি — লাল', 'subtitle' => 'সুতি · ৬ হাত', 'price' => 345000, 'match' => 'জামদানি', 'text' => 'জি আপু, এটা আমাদের হাতে বোনা জামদানি — দাম ৳৩,৪৫০।', 'at' => 48],
                    ['from' => 'customer', 'type' => 'voice', 'duration' => 32, 'transcript' => '“আপু, দুইটা নিলে ৩২০০ করে দেওয়া যাবে? আমি চট্টগ্রাম আগ্রাবাদে থাকি।”', 'at' => 47],
                    $ev('handoff', 46, ['reason' => 'policy', 'detail' => 'দরদাম · কাস্টমার দাম কমাতে চাইছে']),
                    $ev('takeover', 45, ['name' => 'ফারহানা']),
                    $ag('আপু, দুইটা নিলে ৳৬,৬০০ করে দিতে পারবো, চট্টগ্রামে ডেলিভারি ফ্রি 🎁 কনফার্ম করতে ৳২০০ bKash-এ অগ্রিম দিন।', 44),
                    $c('ঠিক আছে আপু, দুইটাই নিবো 😊', 2),
                ],
                'notes' => [['by' => 'agent', 'body' => '@নুসরাত এই নম্বর থেকে আগে ২টা অর্ডার রিফিউজ হয়েছে। ছাড় দিলে ডেলিভারি চার্জ অগ্রিম নিও।', 'at' => 44.5]],
            ],
            [
                'key' => 'mitu', 'name' => 'মিতু আক্তার', 'phone' => '+8801819224466', 'channel' => 'instagram', 'username' => 'mitu.akter',
                'unread' => 2, 'stage' => 'new', 'tags' => ['new'], 'conv_tags' => ['new'], 'since_days' => 1,
                'messages' => [
                    ['from' => 'customer', 'type' => 'image', 'text' => null, 'at' => 3],
                    $c('আপু, এই কুর্তিটার M সাইজ আছে? ছবিটা দেখেন', 1),
                ],
            ],
            [
                'key' => 'tanvir', 'name' => 'তানভীর আহমেদ', 'phone' => '+8801556781203', 'channel' => 'whatsapp', 'ai_mode' => AiMode::Human,
                'handoff_reason' => 'angry_customer', 'unread' => 1, 'stage' => 'ordered', 'tags' => ['new'],
                'orders' => [['status' => 'shipped', 'total' => 191000, 'days' => 3]],
                'messages' => [
                    $c('আমার অর্ডার #10471 এর কি খবর?', 60),
                    $ai('আপনার পার্সেলটি Steadfast-এ আছে, আজকালের মধ্যে পৌঁছাবে।', 59),
                    $c('৩ দিন হয়ে গেল, অর্ডার এখনো পাইনি!', 41),
                    $ev('handoff', 40.5, ['reason' => 'angry_customer', 'detail' => 'অভিযোগ · ডেলিভারি দেরি']),
                ],
            ],
            [
                'key' => 'rahim', 'name' => 'রহিম উদ্দিন', 'phone' => '+8801712345678', 'channel' => 'messenger', 'stage' => 'ordered',
                'tags' => ['vip', 'repeat'], 'conv_tags' => [],
                'orders' => [['status' => 'confirmed', 'total' => 418000, 'days' => 0], ['status' => 'delivered', 'total' => 512000, 'days' => 60], ['status' => 'delivered', 'total' => 390000, 'days' => 100]],
                'messages' => [
                    $c('২টা পাঞ্জাবি L সাইজ, ঢাকার ভিতরে', 12),
                    $ai('জি ভাই, মোট ৳৩,৭৭০ (ডেলিভারি সহ)। কনফার্ম করবো?', 11),
                    $c('হ্যাঁ কনফার্ম', 8),
                    ['from' => 'ai', 'type' => 'order', 'text' => 'অর্ডার #EAC-10511 কনফার্ম হয়েছে, ধন্যবাদ!', 'number' => 10511, 'total' => 377000, 'confirmed' => true, 'at' => 6],
                ],
            ],
            [
                'key' => 'taslima', 'name' => 'তাসলিমা খাতুন', 'phone' => '+8801913556271', 'channel' => 'messenger', 'assignee' => 'agent',
                'ai_mode' => AiMode::Human, 'paused' => 'takeover', 'stage' => 'interested', 'tags' => ['lead'],
                'messages' => [
                    $c('কমেন্ট: পাঞ্জাবির দাম কত? ইনবক্সে জানান', 13),
                    $ag('আপু, পাঞ্জাবি ৳১,৮৫০ — সাইজ বললে ছবি পাঠাচ্ছি।', 12, 'agent'),
                ],
            ],
            [
                'key' => 'arif', 'name' => 'আরিফ হোসেন', 'phone' => '+8801833672901', 'channel' => 'whatsapp', 'unread' => 1,
                'ai_mode' => AiMode::Human, 'handoff_reason' => 'customer_request', 'stage' => 'interested', 'tags' => ['corporate', 'wholesale'],
                'messages' => [
                    $c('আসসালামু আলাইকুম, কর্পোরেট অর্ডার নেন?', 25),
                    $ai('ওয়ালাইকুম সালাম! জি, ২০ পিসের বেশি হলে বিশেষ দাম আছে।', 24),
                    ['from' => 'customer', 'type' => 'voice', 'duration' => 32, 'transcript' => '“ক্যাশ অন ডেলিভারি হবে তো? ৫০ পিস লাগবে অফিসের জন্য।”', 'at' => 18],
                ],
            ],
            [
                'key' => 'karim_traders', 'name' => 'করিম ট্রেডার্স', 'phone' => '+8801722118844', 'channel' => 'whatsapp', 'stage' => 'ordered',
                'tags' => ['wholesale'], 'orders' => [['status' => 'confirmed', 'total' => 1250000, 'days' => 0]],
                'messages' => [
                    $c('২টা অর্ডার কনফার্ম করছি, বিল পাঠান', 35),
                    $ai('ঠিক আছে, ২টা অর্ডার কনফার্ম করছি — অর্ডার #EAC-10482।', 34),
                ],
            ],
            [
                'key' => 'jannatul', 'name' => 'জান্নাতুল ফেরদৌস', 'phone' => '+8801755120934', 'channel' => 'instagram', 'username' => 'jannat.f',
                'stage' => 'interested', 'tags' => ['saree'],
                'messages' => [
                    $c('ঢাকার ভিতরে ডেলিভারি চার্জ কত?', 53),
                    $ai('ঢাকার ভিতরে ডেলিভারি চার্জ ৳৬০, ১-২ দিনে পৌঁছাবে।', 52),
                ],
            ],
            [
                'key' => 'shafiqul', 'name' => 'শফিকুল ইসলাম', 'phone' => '+8801911450987', 'channel' => 'messenger', 'stage' => 'repeat',
                'tags' => ['repeat'], 'orders' => [['status' => 'delivered', 'total' => 160000, 'days' => 2], ['status' => 'delivered', 'total' => 100000, 'days' => 30]],
                'messages' => [
                    $ai('আপনার পার্সেল ডেলিভারি হয়েছে, কেমন লাগলো জানাবেন 🙏', 70),
                    $c('ধন্যবাদ, পেয়ে গেছি 👍', 60),
                ],
            ],
            [
                'key' => 'nusrat_c', 'name' => 'নুসরাত জাহান', 'phone' => '+8801819224400', 'channel' => 'instagram', 'username' => 'nusrat.j',
                'unread' => 3, 'stage' => 'interested', 'tags' => ['repeat', 'saree'],
                'orders' => [['status' => 'delivered', 'total' => 450000, 'days' => 20], ['status' => 'delivered', 'total' => 380000, 'days' => 80]],
                'messages' => [
                    $c('আপু, লাল রঙের জামদানিটা আছে? ছবি দিবেন?', 0.5),
                ],
            ],
            [
                'key' => 'sadia', 'name' => 'সাদিয়া ইসলাম', 'phone' => '+8801711220011', 'channel' => 'whatsapp', 'assignee' => 'owner',
                'ai_mode' => AiMode::Human, 'paused' => 'takeover', 'handoff_reason' => 'policy', 'stage' => 'ordered', 'tags' => ['returned'],
                'messages' => [
                    $c('এক্সচেঞ্জ করতে চাই, সাইজ ছোট হয়েছে', 20),
                    $ev('handoff', 19, ['reason' => 'policy', 'detail' => 'এক্সচেঞ্জ অনুরোধ']),
                    $ev('takeover', 18, ['name' => 'ফারহানা']),
                    $ag('জি আপু, XL সাইজ আছে। রাইডার পুরনোটা নিয়ে নতুনটা দিয়ে আসবে, শুধু ডেলিভারি চার্জ ৳৭০।', 16),
                    $c('ঠিক আছে, কালকে দিলেই হবে', 15),
                ],
                'notes' => [['by' => 'agent', 'body' => '@রুবেল XL নীল পাঞ্জাবি স্টকে আছে কিনা দেখো, Steadfast রিটার্ন পিকআপ লাগবে', 'at' => 17]],
            ],
            [
                'key' => 'rakib', 'name' => 'রাকিব হাসান', 'phone' => '+8801712345600', 'channel' => 'messenger', 'stage' => 'ordered',
                'tags' => ['vip', 'repeat'], 'orders' => [['status' => 'confirmed', 'total' => 380000, 'days' => 0], ['status' => 'delivered', 'total' => 640000, 'days' => 45], ['status' => 'delivered', 'total' => 820000, 'days' => 120]],
                'messages' => [
                    $c('২টা পাঞ্জাবি কনফার্ম করেন', 64),
                    $ai('ঠিক আছে, ২টা পাঞ্জাবি কনফার্ম করেন — অর্ডার #EAC-10482', 62),
                ],
            ],
            [
                'key' => 'sharmin', 'name' => 'শারমিন সুলতানা', 'phone' => '+8801517339021', 'channel' => 'whatsapp', 'unread' => 2, 'stage' => 'ordered',
                'tags' => ['advance'], 'conv_tags' => ['advance'],
                'messages' => [
                    $ai('অগ্রিম ৳২০০ bKash করলে অর্ডার কনফার্ম হবে।', 80),
                    $c('বিকাশে পেমেন্ট করেছি, স্ক্রিনশট দিলাম', 65),
                    ['from' => 'customer', 'type' => 'image', 'text' => null, 'at' => 64],
                ],
            ],
            [
                'key' => 'mahmudul', 'name' => 'মাহমুদুল হক', 'phone' => '+8801611903355', 'channel' => 'messenger', 'district' => 'রংপুর',
                'area' => 'রংপুর সদর', 'address' => 'বাসা ১২, রোড ৫, কাজীপাড়া বাজার, রংপুর সদর', 'since_days' => 700, 'stage' => 'won',
                'tags' => ['risky', 'advance', 'repeat', 'saree'], 'status' => ConversationStatus::Closed,
                'summary' => 'জামদানি ও পাঞ্জাবি পছন্দ করেন, সাধারণত ঈদ ও বিয়ের মৌসুমে কেনেন। ৭টি পার্সেল ফেরত দিয়েছেন (বেশিরভাগ ফোন না ধরায়) — অগ্রিম নিয়ে পাঠানো নিরাপদ।',
                'fields' => ['পাঞ্জাবির সাইজ' => 'XL', 'পছন্দের রঙ' => 'মেরুন, নেভি', 'জন্মদিন' => '১৪ মার্চ', 'প্রথম এসেছেন' => 'বুস্টেড পোস্ট — ঈদ কালেকশন ২০২৪'],
                'orders' => [['status' => 'shipped', 'total' => 602000, 'days' => 2], ['status' => 'returned', 'total' => 197000, 'days' => 13], ['status' => 'delivered', 'total' => 490000, 'days' => 29], ['status' => 'returned', 'total' => 202000, 'days' => 43], ['status' => 'delivered', 'total' => 186000, 'days' => 62], ['status' => 'returned', 'total' => 150000, 'days' => 80], ['status' => 'delivered', 'total' => 225000, 'days' => 100]],
                'messages' => [
                    $c('ভাই আমার শাড়িটা কবে পাবো? ট্র্যাকিং দেন', 600),
                    $ai('আপনার পার্সেল রংপুর হাবে আছে, কাল ডেলিভারি হবে।', 599),
                ],
            ],
            [
                'key' => 'farzana', 'name' => 'ফারজানা রহমান', 'phone' => '+8801722118800', 'channel' => 'instagram', 'stage' => 'interested', 'tags' => ['tiktok'],
                'messages' => [$c('M সাইজের কুর্তি আর কোন কালারে আছে?', 95), $ai('M সাইজে নীল, মেরুন আর অফ-হোয়াইট আছে আপু।', 94)],
            ],
            [
                'key' => 'imran', 'name' => 'ইমরান হোসেন', 'phone' => '+8801788450012', 'channel' => 'whatsapp', 'stage' => 'ordered', 'tags' => ['returned'],
                'orders' => [['status' => 'returned', 'total' => 160000, 'days' => 9], ['status' => 'delivered', 'total' => 180000, 'days' => 40], ['status' => 'delivered', 'total' => 140000, 'days' => 70], ['status' => 'delivered', 'total' => 208000, 'days' => 99]],
                'messages' => [$c('সাভারে ডেলিভারি চার্জ কত?', 130), $ai('সাভারে চার্জ ৳১০০, ২-৩ দিনে পৌঁছাবে।', 129), $c('Ok vai, 1ta nibo', 120)],
            ],
            [
                'key' => 'sumaiya', 'name' => 'সুমাইয়া আক্তার', 'phone' => '+8801915667788', 'channel' => 'messenger', 'stage' => 'new', 'tags' => ['lead'],
                'messages' => [$c('dam koto apu? COD hobe?', 180), $ai('আপু, দাম ৳২,৪৫০ আর সারাদেশে ক্যাশ অন ডেলিভারি আছে 😊', 179)],
            ],
            [
                'key' => 'shamim', 'name' => 'শামীম রেজা', 'phone' => '+8801816223344', 'channel' => 'instagram', 'stage' => 'negotiating', 'tags' => ['bargain'],
                'messages' => [$c('৩টা নিলে কত দিবেন?', 240), $ai('৩টা নিলে প্রতিটি ৳১,৭৫০ — মোট ৳৫,২৫০, ডেলিভারি ফ্রি।', 239), $c('আরেকটু কমানো যায় না?', 230)],
                'ai_mode' => AiMode::Human, 'handoff_reason' => 'policy',
            ],
            [
                'key' => 'nadia', 'name' => 'নাদিয়া চৌধুরী', 'phone' => '+8801617889900', 'channel' => 'messenger', 'stage' => 'repeat', 'tags' => ['vip', 'nakshi'],
                'orders' => [['status' => 'delivered', 'total' => 920000, 'days' => 15], ['status' => 'delivered', 'total' => 740000, 'days' => 75]],
                'messages' => [$c('নকশিকাঁথার নতুন ডিজাইন আসছে কবে?', 300), $ai('আগামী সপ্তাহে নতুন কালেকশন আসছে আপু, আগে জানিয়ে দেবো 💐', 299)],
            ],
            [
                'key' => 'habib', 'name' => 'হাবিবুর রহমান', 'phone' => '+8801711998877', 'channel' => 'whatsapp', 'stage' => 'lost', 'tags' => ['cancelled'],
                'status' => ConversationStatus::Closed,
                'orders' => [['status' => 'cancelled', 'total' => 250000, 'days' => 12]],
                'messages' => [$c('অর্ডারটা বাতিল করে দিন প্লিজ', 1400), $ag('ঠিক আছে ভাই, অর্ডার বাতিল করা হয়েছে।', 1390, 'agent')],
            ],
            [
                'key' => 'ruma', 'name' => 'রুমা বেগম', 'phone' => '+8801755443322', 'channel' => 'messenger', 'stage' => 'interested', 'tags' => ['saree', 'eid'],
                'messages' => [$c('ঈদের আগে ডেলিভারি পাবো তো?', 360), $ai('জি আপু, ২০ তারিখের মধ্যে অর্ডার করলে ঈদের আগেই পাবেন।', 359)],
            ],
            [
                'key' => 'tamim', 'name' => 'তামিম ইকবাল', 'phone' => '+8801818776655', 'channel' => 'instagram', 'stage' => 'new', 'tags' => ['new'], 'status' => ConversationStatus::Pending,
                'messages' => [$c('পরে জানাবো ভাই', 420), $ai('ঠিক আছে ভাই, যেকোনো সময় মেসেজ দিবেন 🙂', 419)],
            ],
            [
                'key' => 'lima', 'name' => 'লিমা আক্তার', 'phone' => '+8801999112233', 'channel' => 'whatsapp', 'stage' => 'ordered', 'tags' => ['repeat'],
                'orders' => [['status' => 'packed', 'total' => 315000, 'days' => 1], ['status' => 'delivered', 'total' => 280000, 'days' => 33]],
                'messages' => [$c('পার্সেল কবে পাঠাবেন?', 500), $ai('আপনার পার্সেল প্যাক হয়েছে, আজ বিকেলে কুরিয়ারে যাবে।', 499)],
            ],
            [
                'key' => 'sohel', 'name' => 'সোহেল রানা', 'phone' => '+8801676554433', 'channel' => 'messenger', 'stage' => 'interested', 'tags' => ['bag'],
                'messages' => [['from' => 'customer', 'type' => 'image', 'text' => 'এই ব্যাগটা আছে?', 'at' => 540], $ai('জি ভাই, লেদার ব্যাগ ৳২,২০০ — কালো আর বাদামি আছে।', 539)],
            ],
            [
                'key' => 'mousumi', 'name' => 'মৌসুমী সাহা', 'phone' => '+8801534221100', 'channel' => 'instagram', 'stage' => 'interested', 'tags' => ['saree'],
                'messages' => [$c('সিল্ক শাড়ির দাম কত পড়বে?', 900), $ai('সিল্ক শাড়ি ৳৪,২০০ থেকে শুরু আপু।', 899, ['status' => DeliveryStatus::Failed, 'error' => '(#10) This message is sent outside of allowed window.'])],
            ],
        ];
    }

    /**
     * Contacts without an open chat (CRM list fill), 30 contacts in total with the conversations above.
     *
     * @return list<array<string, mixed>>
     */
    private function extraContacts(): array
    {
        return [
            ['key' => 'x_arif_c', 'name' => 'আরিফ চৌধুরী', 'phone' => '+8801833672999', 'channel' => 'whatsapp', 'seen' => 4320, 'stage' => 'repeat', 'tags' => ['corporate', 'wholesale'], 'orders' => [['status' => 'delivered', 'total' => 1100000, 'days' => 20], ['status' => 'delivered', 'total' => 1150000, 'days' => 50], ['status' => 'delivered', 'total' => 1200000, 'days' => 80]]],
            ['key' => 'x_sharmin_a', 'name' => 'শারমিন আক্তার', 'phone' => '+8801517339099', 'channel' => 'messenger', 'seen' => 4800, 'stage' => 'lost', 'tags' => ['cancelled']],
            ['key' => 'x_mitu_das', 'name' => 'মিতু দাস', 'phone' => '+8801300118273', 'channel' => 'instagram', 'seen' => 6000, 'stage' => 'repeat', 'tags' => ['vip', 'nakshi'], 'orders' => [['status' => 'delivered', 'total' => 420000, 'days' => 10], ['status' => 'delivered', 'total' => 380000, 'days' => 60], ['status' => 'returned', 'total' => 300000, 'days' => 90]]],
            ['key' => 'x_farjana', 'name' => 'ফারজানা আলম', 'phone' => '+8801722118855', 'channel' => 'messenger', 'seen' => 1440, 'stage' => 'new', 'tags' => ['tiktok']],
            ['key' => 'x_kamal', 'name' => 'কামাল উদ্দিন', 'phone' => '+8801712000111', 'channel' => 'whatsapp', 'seen' => 10000, 'stage' => 'repeat', 'tags' => ['repeat'], 'orders' => [['status' => 'delivered', 'total' => 210000, 'days' => 35], ['status' => 'delivered', 'total' => 190000, 'days' => 95]]],
            ['key' => 'x_sonia', 'name' => 'সোনিয়া মির্জা', 'phone' => '+8801812000222', 'channel' => 'instagram', 'seen' => 2900, 'stage' => 'interested', 'tags' => ['saree', 'lead']],
        ];
    }
}
