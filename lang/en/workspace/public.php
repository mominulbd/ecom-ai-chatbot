<?php

declare(strict_types=1);

/*
| Public site copy (Figma 00 Public Site: landing 33:8953, legal 33:84533, data deletion 33:99340).
| Legal headings and the deletion-status copy are ported from the legacy apps/web/messages/en/legal.json;
| the long legal documents live in ./public/legal.php (kept out of the frontend bundle).
|
| FOUNDER REVIEW before production:
| - The legal entity name on these pages must match the business-verified Meta portfolio (product plan F2),
|   and the text should get a lawyer's review (PDPO / Meta Platform Terms) before App Review.
| - `proof` (pilot stats + seller quotes) and the hero `social_proof` line are Figma placeholders. They are NOT
|   rendered until PublicPageController::SHOW_PILOT_PROOF is switched on with real, consented pilot data.
| - `hero.badge` (launch discount) and the FAQ answers about fees/plans must match the live offer and plans.
*/

return [
    'meta' => [
        'title' => 'Ecom AI Chat — the AI sales assistant for Facebook sellers',
        'description' => 'AI replies in Bangla on Messenger, Instagram and WhatsApp, cash-on-delivery orders from the chat, and one inbox for your whole team.',
    ],
    'nav' => [
        'features' => 'Features',
        'how' => 'How it works',
        'pricing' => 'Pricing',
        'tutorials' => 'Tutorials',
        'faq' => 'FAQ',
        'sign_in' => 'Log in',
        'start' => 'Start free',
        'open_app' => 'Go to dashboard',
        'menu' => 'Menu',
        'home' => 'Ecom AI Chat home',
    ],
    'hero' => [
        'badge' => 'Beta is live · launch discount for the first 100 sellers',
        'title' => 'Your 24-hour sales assistant on Facebook, Instagram and WhatsApp',
        'subtitle' => 'Answers customers in Bangla and Banglish, quotes the right price and stock, takes COD orders, and hands the chat to your team when needed — all through the official Meta API.',
        'primary' => 'Start free',
        'secondary' => 'Watch in 2 minutes',
        'trust_trial' => '14-day Growth trial',
        'trust_card' => 'No card needed',
        'trust_official' => 'Official WhatsApp API',
        'social_proof' => '120+ sellers in beta · fashion, cosmetics, gadgets',
    ],
    'mock' => [
        'customer' => 'Rakib Hasan',
        'customer_initials' => 'RH',
        'source' => 'Messenger · Dhaka Fashion House',
        'ai_pill' => 'AI',
        'q1' => 'Apu, how much is the red jamdani saree? Do you deliver outside Dhaka?',
        'ai_label' => 'AI assistant',
        'a1' => 'Yes apu, the red half-silk jamdani is ৳3,450 — 4 in stock. Delivery to Chattogram is ৳130 and takes 2–3 days. Shall I confirm the order?',
        'product' => 'Jamdani saree — red',
        'product_meta' => '৳3,450 · 4 in stock',
        'q2' => 'Yes, I\'ll take it. Nusrat Jahan, Agrabad, Chattogram. 01712-345678',
        'order' => 'Order #EAC-1042 created · COD ৳3,580',
        'night' => 'AI tonight · 9 PM–2 AM',
        'night_replies' => '142',
        'replies' => 'replies',
        'night_orders' => '38',
        'orders' => 'orders',
        'night_trend' => '+24% vs last week',
        'handoff' => 'Handed to Farhana',
        'handoff_reason' => 'Reason: return question · 2 min ago',
        'label' => 'Example: the AI taking an order in a Messenger chat',
    ],
    'channels' => [
        'title' => 'Every channel in one inbox — official APIs, no risk of a page ban',
        'messenger' => 'Messenger',
        'facebook' => 'Facebook comments',
        'instagram' => 'Instagram DMs & comments',
        'whatsapp' => 'WhatsApp (Coexistence)',
        'tiktok' => 'TikTok comments',
        'soon' => 'Coming soon',
    ],
    'features' => [
        'eyebrow' => 'Features',
        'title' => 'No missed orders — even from a 2 a.m. boost, with no moderator',
        'subtitle' => 'Built around the daily work of Bangladesh\'s f-commerce sellers.',
        'items' => [
            'bangla' => [
                'title' => 'Bangla & Banglish AI',
                'description' => 'Understands both "apu dam koto" and "দাম কত", and quotes the right price and stock from your catalog.',
            ],
            'orders' => [
                'title' => 'COD orders in the chat',
                'description' => 'Takes name, address and phone to create the order, and works out the delivery charge by zone.',
            ],
            'inbox' => [
                'title' => 'Team inbox',
                'description' => 'Assign, notes, tags, saved replies. When the AI can\'t help, it hands over to a person with the reason.',
            ],
            'comments' => [
                'title' => 'From comments to inbox',
                'description' => 'Public reply + private message on "price?" comments under boosted posts, and spam hidden.',
            ],
            'courier' => [
                'title' => 'Steadfast booking',
                'description' => 'Book parcels in one click and send tracking to the customer automatically. Pathao coming soon.',
            ],
            'safety' => [
                'title' => 'Test Lab & safety',
                'description' => 'Test the AI before going live, see which facts it used, and block wrong prices.',
            ],
        ],
    ],
    'proof' => [
        'eyebrow' => 'What sellers say',
        'title' => 'Pilot sellers\' first 30 days',
        'stats' => [
            [
                'value' => '12s',
                'label' => 'Average first reply (was 47 minutes)',
            ],
            [
                'value' => '86%',
                'label' => 'Questions resolved by the AI',
            ],
            [
                'value' => '+31%',
                'label' => 'More night-time orders',
            ],
            [
                'value' => '৳0',
                'label' => 'Hidden charges',
            ],
        ],
        'quotes' => [
            [
                'quote' => '"During boosts we got 300+ messages a night. Now the AI handles them and I just confirm orders in the morning."',
                'name' => 'Nusrat Jahan',
                'initials' => 'NJ',
                'business' => 'Nusrat\'s Collection · Dhaka',
                'badge' => '38 orders/night',
            ],
            [
                'quote' => '"I didn\'t have to change my WhatsApp number — the phone app still works and the AI replies too."',
                'name' => 'Rakib Hasan',
                'initials' => 'RH',
                'business' => 'Panjabi Ghor · Chattogram',
                'badge' => 'Live in 2 weeks',
            ],
            [
                'quote' => '"I was afraid it would quote wrong prices. I checked everything in the Test Lab first, and there\'s a price verifier."',
                'name' => 'Sadia Afrin',
                'initials' => 'SA',
                'business' => 'Glow BD Cosmetics · Sylhet',
                'badge' => '0 wrong prices',
            ],
        ],
    ],
    'how' => [
        'eyebrow' => 'How it works',
        'title' => 'Live in 3 steps — about 25 minutes',
        'subtitle' => 'Every step has a 1-minute Bangla video.',
        'watch' => 'See how',
        'steps' => [
            'connect' => [
                'title' => 'Connect your page',
                'description' => 'Connect your Facebook Page, Instagram and WhatsApp Business app number with the official Meta login.',
            ],
            'teach' => [
                'title' => 'Add products and delivery',
                'description' => 'Upload products by CSV, set charges inside and outside Dhaka, and pick the AI persona.',
            ],
            'test' => [
                'title' => 'Test, then switch the AI on',
                'description' => 'Ask questions as a customer in the Test Lab. When it looks right, switch the AI on in one click.',
            ],
        ],
    ],
    'pricing' => [
        'eyebrow' => 'Pricing',
        'title' => 'Prices in taka, no hidden charges',
        'subtitle' => 'You pay for AI replies — inbound messages, human replies and hiding comments are always free.',
        'all_plans' => 'See all plans',
        'per' => '/30 days',
        'popular' => 'Popular',
        'replies' => ':count AI replies',
        'pages' => '{1} :count page|[2,*] :count pages',
        'ig' => ':count IG',
        'wa' => ':count WhatsApp',
        'seats' => '{1} :count seat|[2,*] :count seats',
        'unlimited' => 'Unlimited',
        'note' => 'Every new workspace gets a :days-day Growth trial (:replies AI replies). You pay Meta\'s WhatsApp fees directly to Meta — we add no markup.',
    ],
    'tutorials' => [
        'eyebrow' => 'Bangla video tutorials',
        'title' => 'Set it up yourself — by watching',
        'subtitle' => 'No account manager needed. Every step in a 1–4 minute Bangla video.',
        'all' => 'All videos',
        'voice' => 'Bangla voice · English subtitles',
        'tags' => [
            'start' => 'Start',
            'whatsapp' => 'WhatsApp',
            'catalog' => 'Catalog',
        ],
        'items' => [
            'intro' => 'Ecom AI Chat in 2 minutes',
            'whatsapp' => 'Connect WhatsApp — without losing the Business app',
            'csv' => 'Add products with a CSV',
        ],
    ],
    'faq' => [
        'eyebrow' => 'FAQ',
        'title' => 'Common questions from sellers',
        'subtitle' => 'Want to know more? Write to our support: :email',
        'items' => [
            [
                'q' => 'Will my WhatsApp Business app stop working?',
                'a' => 'No. With Coexistence the WhatsApp Business app on your phone keeps working and Ecom AI Chat replies on the same number. Just remember to open the app on your phone at least once every 14 days.',
            ],
            [
                'q' => 'What if the AI quotes a wrong price?',
                'a' => 'The AI only takes prices and stock from your catalog, and a verifier checks every reply before it is sent. If it doesn\'t match, the reply isn\'t sent — the chat goes to your team with the reason.',
            ],
            [
                'q' => 'How much are Meta\'s WhatsApp fees, and who pays?',
                'a' => 'Replies within 24 hours of a customer\'s message are usually free. You pay Meta\'s fees for template messages directly to Meta — we add no markup.',
            ],
            [
                'q' => 'What do I get on the Free plan?',
                'a' => '100 AI replies a month, 1 Facebook Page and 1 Instagram account, 1 user, the Test Lab and the Bangla video tutorials. You can upgrade at any time.',
            ],
            [
                'q' => 'Where is my customers\' data kept?',
                'a' => 'Your data stays in your workspace — no other business can see it. Access tokens are stored encrypted, and your data is never used to train anyone else\'s AI model. Details are in the privacy policy.',
            ],
            [
                'q' => 'When is TikTok coming?',
                'a' => 'Replies to TikTok comments are coming soon, and DMs will follow once TikTok\'s review is complete — we\'ll email you when we have a date.',
            ],
        ],
    ],
    'cta' => [
        'title' => 'Start today — your first 14 days of Growth are free',
        'subtitle' => 'No card needed. Stuck during setup? There are Bangla videos and support.',
        'waitlist' => 'Join the beta waitlist',
        'primary' => 'Open a free account',
    ],
    'footer' => [
        'tagline' => 'Your 24-hour sales assistant on Facebook, Instagram and WhatsApp. Made in Bangladesh, for Bangladeshi sellers.',
        'product' => 'Product',
        'support' => 'Support',
        'legal' => 'Legal',
        'features' => 'Features',
        'pricing' => 'Pricing',
        'tutorials' => 'Tutorials',
        'waitlist' => 'Beta waitlist',
        'contact' => 'Contact',
        'help' => 'Help center',
        'privacy' => 'Privacy policy',
        'terms' => 'Terms of service',
        'data_deletion' => 'Data deletion instructions',
        'copyright' => ':year Ecom AI Chat · Dhaka, Bangladesh',
        'payments' => 'Payments: bKash · Nagad · SSLCommerz (cards)',
    ],
    'privacy' => [
        'eyebrow' => 'Legal',
        'title' => 'Privacy policy',
    ],
    'terms' => [
        'eyebrow' => 'Legal',
        'title' => 'Terms of service',
    ],
    'data_deletion' => [
        'breadcrumb' => 'Data deletion',
        'title' => 'How to delete your data',
        'methods_label' => 'Ways to delete',
        'minutes' => '~:count min',
        'email_badge' => 'Reply in 2 working days',
        'fb_path' => 'Facebook → Settings & privacy → Settings → Apps and websites → Ecom AI Chat → Remove',
        'what_deleted' => 'What gets deleted',
        'details' => 'Details',
        'status_url_note' => 'Status page for Meta data deletion requests: :url',
        'status_card' => [
            'title' => 'Check a deletion request',
            'description' => 'When you send a deletion request from Facebook you get a confirmation code. Enter it below.',
            'label' => 'Confirmation code',
            'placeholder' => 'e.g. DEL-8F3K-2Q9X',
            'submit' => 'Check status',
        ],
        'intro' => 'You can ask us to delete data that Ecom AI Chat received through Facebook, Instagram or WhatsApp, and merchants can delete their whole workspace. This page explains how, what is deleted, and how to check the status of a request.',
    ],
    'deletion_status' => [
        'title' => 'Deletion request status',
        'description' => 'Track the progress of a data deletion request with its confirmation code.',
        'code_label' => 'Confirmation code',
        'requested_at' => 'Requested',
        'completed_at' => 'Completed',
        'lookup_another' => 'Check another code',
        'back' => 'Back to data deletion instructions',
        'statuses' => [
            'received' => 'Received',
            'processing' => 'In progress',
            'completed' => 'Completed',
            'failed' => 'Needs attention',
        ],
        'status_help' => [
            'received' => 'We\'ve received the request and it is waiting to be processed.',
            'processing' => 'We\'re deleting the data now. This usually finishes within a few days.',
            'completed' => 'The data has been deleted.',
            'failed' => 'Something went wrong while processing this request. Our team has been notified; you can also email us.',
        ],
        'not_found' => [
            'title' => 'No request found',
            'description' => 'We couldn\'t find a request with this code. Check the code and try again, or email us.',
        ],
        'invalid' => 'Enter a valid confirmation code.',
        'error' => 'We couldn\'t check the status right now. Please try again in a moment.',
        'empty' => 'Enter the confirmation code you received to see the status.',
    ],
    'legal' => [
        'breadcrumb' => 'Legal',
        'last_updated' => 'Last updated: :date',
        'reading_time' => '~:count min read',
        'on_this_page' => 'On this page',
        'summary_title' => 'Plain-language summary',
        'versions' => 'Versions',
        'current' => 'Current',
        'questions' => 'Questions?',
        'related' => 'Related',
        'print' => 'PDF / print',
        'summaries' => [
            'privacy' => [
                'We use your customers\' messages only for replies, orders and reports — we never sell them.',
                'Your data is never used to train AI models for anyone else.',
                'You can ask us to delete your data at any time.',
            ],
            'terms' => [
                'You are responsible for your account, your pages and how you talk to your customers.',
                'The AI can make mistakes — check orders before you ship them; you can take over any chat.',
                'We may suspend the service if the rules are broken; you can close your account at any time.',
            ],
        ],
        'links' => [
            'privacy' => 'Privacy policy',
            'terms' => 'Terms of service',
            'data_deletion' => 'Data deletion instructions',
        ],
    ],
];
