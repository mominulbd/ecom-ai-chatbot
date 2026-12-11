<?php

declare(strict_types=1);

namespace Database\Seeders\Domain\Workspace;

use App\Enums\TutorialStatus;
use App\Enums\VideoProvider;
use App\Models\Tutorial;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Six Bangla setup tutorials (placeholder YouTube embeds until the real videos are recorded, product plan §7.5)
 * and some watch progress for owner@demo.test. Platform content: no tenant scope. Idempotent.
 */
class TutorialSeeder extends Seeder
{
    public function run(): void
    {
        $tutorials = [
            ['intro-2-minutes', 'Ecom AI Chat — ২ মিনিটে পুরো পরিচিতি', 'Ecom AI Chat in 2 minutes', 'ড্যাশবোর্ড, ইনবক্স আর AI কীভাবে একসাথে কাজ করে — শুরু করার আগে এক নজরে দেখে নিন।', 'A quick tour of the dashboard, inbox and AI before you start.', 'getting_started', 125, 'home.welcome', false],
            ['connect-facebook-page', 'আপনার Facebook পেজ কানেক্ট করুন', 'Connect your Facebook Page', 'Facebook দিয়ে লগইন করে পেজ বেছে নিন, মেসেঞ্জার আর কমেন্ট একসাথে ইনবক্সে চলে আসবে।', 'Log in with Facebook, pick your Page and get Messenger and comments in one inbox.', 'channels', 190, 'channels.facebook.connect', false],
            ['connect-whatsapp-coexistence', 'Business অ্যাপ না হারিয়ে WhatsApp কানেক্ট (Coexistence)', 'Connect WhatsApp without losing the Business app (Coexistence)', 'আপনার বর্তমান WhatsApp Business অ্যাপ ফোনে চালু রেখেই Ecom AI Chat-এ নম্বর যুক্ত করুন। Meta-র ফি, কার্ড যোগ করা ও ৬ মাসের চ্যাট হিস্ট্রি সিঙ্ক — সব ধাপে ধাপে।', 'Keep the WhatsApp Business app on your phone and add the number to Ecom AI Chat: Meta fees, adding a card and syncing 6 months of history, step by step.', 'channels', 500, 'channels.whatsapp.connect', true],
            ['ai-persona-test-lab', 'AI-এর পারসোনা সেট করে টেস্ট ল্যাবে পরীক্ষা করুন', 'Set the AI persona and try it in the Test Lab', 'ব্যবসার ধরন, টোন আর সম্বোধন ঠিক করুন, তারপর টেস্ট ল্যাবে কাস্টমারের মতো প্রশ্ন করে দেখুন।', 'Choose your business type, tone and honorific, then ask customer-style questions in the Test Lab.', 'ai_assistant', 235, 'ai.persona', true],
            ['add-products-csv', 'প্রোডাক্ট যোগ করুন — ম্যানুয়াল ও CSV ইমপোর্ট', 'Add products — manually and by CSV import', 'দাম, সাইজ-কালার ভ্যারিয়েন্ট আর স্টক দিয়ে প্রোডাক্ট যোগ করুন, যাতে AI সঠিক দাম বলতে পারে।', 'Add products with prices, size/colour variants and stock so the AI quotes the right price.', 'products', 300, 'products.create', false],
            ['cod-order-confirm', 'COD অর্ডার কীভাবে ধরা ও কনফার্ম হয়', 'How COD orders are captured and confirmed', 'চ্যাট থেকে AI অর্ডারের খসড়া বানায়, আপনি এক ক্লিকে কনফার্ম করেন — ডেলিভারি চার্জসহ।', 'The AI drafts the order from the chat and you confirm it in one click, delivery charge included.', 'orders_delivery', 200, 'orders.index', false],
        ];

        foreach ($tutorials as $i => [$slug, $titleBn, $titleEn, $descBn, $descEn, $category, $duration, $placement, $isNew]) {
            Tutorial::query()->updateOrCreate(['slug' => $slug], [
                'title_bn' => $titleBn,
                'title_en' => $titleEn,
                'description_bn' => $descBn,
                'description_en' => $descEn,
                'category' => $category,
                'video_provider' => VideoProvider::Youtube,
                // Placeholder until the real Bangla videos are recorded.
                'video_url' => 'https://www.youtube.com/embed/placeholder-'.$slug,
                'thumbnail_url' => null,
                'duration_sec' => $duration,
                'position' => ($i + 1) * 10,
                'placement_key' => $placement,
                'status' => TutorialStatus::Published,
                'is_new_until' => $isNew ? now()->addDays(30) : null,
            ]);
        }

        $owner = User::query()->where('email', 'owner@demo.test')->first();

        if ($owner === null) {
            return;
        }

        // Watched the intro and Facebook videos, halfway through WhatsApp, started the AI persona one.
        $progress = ['intro-2-minutes' => [125, true], 'connect-facebook-page' => [190, true], 'connect-whatsapp-coexistence' => [300, false], 'ai-persona-test-lab' => [70, false]];

        foreach ($progress as $slug => [$position, $completed]) {
            $tutorial = Tutorial::query()->where('slug', $slug)->first();
            if ($tutorial === null) {
                continue;
            }

            $exists = DB::table('tutorial_progress')->where('user_id', $owner->id)->where('tutorial_id', $tutorial->id)->exists();
            if ($exists) {
                continue;
            }

            DB::table('tutorial_progress')->insert([
                'id' => (string) Str::uuid7(),
                'user_id' => $owner->id,
                'tutorial_id' => $tutorial->id,
                'position_sec' => $position,
                'completed_at' => $completed ? now()->subDays(2) : null,
                'created_at' => now()->subDays(3),
                'updated_at' => now()->subHours(5),
            ]);
        }
    }
}
