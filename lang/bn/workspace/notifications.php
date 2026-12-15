<?php

declare(strict_types=1);

return [
    'title' => 'নোটিফিকেশন',
    'description' => 'হ্যান্ডঅফ, নতুন অর্ডার, চ্যানেলের সমস্যা আর টিমের আপডেট।',
    'mark_all_read' => 'সব পড়া হয়েছে',
    'view_all' => 'সব নোটিফিকেশন দেখুন',
    'settings' => 'নোটিফিকেশন সেটিংস',
    'unread_count' => ':count টি অপঠিত',
    'filters' => [
        'all' => 'সব',
        'unread' => 'অপঠিত',
        'handoff' => 'হ্যান্ডঅফ',
        'order' => 'অর্ডার',
        'channel_reauth' => 'চ্যানেল',
        'invite_accepted' => 'টিম',
    ],
    'groups' => [
        'today' => 'আজ',
        'yesterday' => 'গতকাল',
        'earlier' => 'আগের',
    ],
    'kinds' => [
        'handoff' => 'হ্যান্ডঅফ',
        'order' => 'অর্ডার',
        'channel_reauth' => 'চ্যানেল',
        'invite_accepted' => 'টিম',
    ],
    'messages' => [
        'handoff' => [
            'title' => ':name মানুষের সাহায্য চাইছেন',
            'body' => 'AI চ্যাটটি আপনার টিমকে দিয়েছে। কাস্টমার চলে যাওয়ার আগে উত্তর দিন।',
        ],
        'channel_reauth' => [
            'title' => ':channel আবার কানেক্ট করতে হবে',
            'body' => 'Meta-র অ্যাক্সেসের মেয়াদ শেষ, তাই মেসেজ আসা-যাওয়া বন্ধ। চ্যানেলটি আবার কানেক্ট করুন।',
        ],
        'order' => [
            'title' => 'নতুন অর্ডার #:number — :total',
            'body' => ':name অর্ডার করেছেন।',
        ],
        'invite_accepted' => [
            'title' => ':name আপনার টিমে যোগ দিয়েছেন',
            'body' => ':role হিসেবে আমন্ত্রণ গ্রহণ করেছেন।',
        ],
    ],
    'actions' => [
        'open_chat' => 'চ্যাট খুলুন',
        'reconnect' => 'আবার কানেক্ট',
        'connect' => 'কানেক্ট করুন',
    ],
    'new_badge' => ':count নতুন',
    'mark_read' => 'পড়া হয়েছে',
    'open' => 'খুলুন',
    'load_more' => 'আরও দেখুন',
    'empty' => [
        'title' => 'সব দেখা হয়ে গেছে',
        'description' => 'নতুন হ্যান্ডঅফ, অর্ডার আর চ্যানেলের সতর্কতা এখানে আসবে।',
        'unread_title' => 'কোনো অপঠিত নোটিফিকেশন নেই',
    ],
    'error' => [
        'title' => 'নোটিফিকেশন লোড হয়নি',
        'description' => 'ইন্টারনেট সংযোগ দেখে আবার চেষ্টা করুন।',
        'retry' => 'আবার চেষ্টা করুন',
    ],
    'toasts' => [
        'all_read' => 'সব নোটিফিকেশন পড়া হয়েছে',
    ],
];
