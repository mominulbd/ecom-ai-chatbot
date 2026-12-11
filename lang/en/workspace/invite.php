<?php

declare(strict_types=1);

return [
    'page_title' => 'Accept invitation',
    'signed_in_as' => 'Signed in as :email',
    'log_out' => 'Log out',
    'invited_you' => ':name invited you',
    'join_title' => 'Join :workspace',
    'join_body' => 'Reply to customers in the team inbox, take handoffs from the AI and confirm orders.',
    'members' => ':names and :count more are on the team|:names are on the team',
    'your_role' => 'Your role:',
    'can' => [
        'admin_1' => 'Channels, AI, automations and team',
        'admin_2' => 'Orders, customers and products',
        'agent_1' => 'Reply in the inbox and take chats over from the AI',
        'agent_2' => 'Create orders and add customer notes',
    ],
    'cannot' => [
        'admin' => 'Billing, deleting the workspace (owner only)',
        'agent' => 'Billing, channels and team settings (admins only)',
    ],
    'accept' => 'Accept invitation',
    'decline' => 'Decline',
    'expires' => 'Expires in :days days',
    'expires_today' => 'Expires today',
    'guest_prompt' => 'Sign in or create an account with :email to join.',
    'sign_in' => 'Sign in to accept',
    'create_account' => 'Create account and join',
    'expired' => [
        'title' => 'This invitation has expired',
        'body' => 'Invitation links are valid for 7 days. Ask :name to send a new one.',
        'body_generic' => 'Invitation links are valid for 7 days. Ask the workspace owner to send a new one.',
        'home' => 'Go to home',
    ],
    'accepted' => [
        'title' => 'This invitation was already used',
        'body' => 'Sign in with :email to open the workspace.',
    ],
    'already_member' => [
        'title' => 'You are already a member of :workspace',
        'body' => 'Open the workspace to continue where you left off.',
        'open' => 'Open :workspace',
    ],
    'other_account' => [
        'title' => 'You are signed in with another account',
        'body' => 'Current: :current — but the invitation is for :email.',
        'current' => 'Current',
        'invited' => 'Invited',
        'switch' => 'Log out and sign in as :email',
        'stay' => 'Stay as :name',
    ],
    'invalid' => [
        'title' => 'Invitation not found',
        'body' => 'The link may be incomplete or the invitation was revoked. Check the email or ask for a new invitation.',
    ],
    'footer' => 'SSL encrypted · Official Meta API · your data stays in your control',
    'footer_links' => ['privacy' => 'Privacy', 'terms' => 'Terms', 'help' => 'Help'],
    'mail' => [
        'subject' => ':inviter invited you to :workspace on Ecom AI Chat',
        'heading' => 'Join :workspace',
        'body' => ':inviter invited you to join :workspace as :role. Reply to customers, take chats over from the AI and confirm orders together.',
        'cta' => 'Accept invitation',
        'expiry' => 'This link is valid for :days days.',
        'ignore' => 'If you weren’t expecting this, you can ignore this email.',
    ],
    'toasts' => [
        'joined' => 'You joined :workspace',
        'declined' => 'Invitation declined',
    ],
    'errors' => [
        'expired' => 'This invitation has expired or was revoked.',
        'email_mismatch' => 'This invitation was sent to :email. Sign in with that email to accept it.',
        'not_found' => 'Invitation not found.',
    ],
];
