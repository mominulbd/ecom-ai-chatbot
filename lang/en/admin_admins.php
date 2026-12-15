<?php

declare(strict_types=1);

/*
| Admin console · Admin users & roles (English-only internal tool).
*/

return [
    'roles' => [
        'super_admin' => 'Super Admin',
        'support' => 'Support',
        'billing' => 'Billing / Finance',
        'ai_reviewer' => 'AI Quality Reviewer',
        'content_manager' => 'Content Manager',
        'engineer' => 'Engineer / On-call',
        'auditor' => 'Auditor (read-only)',
    ],

    'toasts' => [
        'invited' => 'Invite sent to :email.',
        'resent' => 'Invite re-sent to :email.',
        'canceled' => 'Invite for :email canceled.',
        'role_changed' => ':name is now :role.',
        'deactivated' => ':name was deactivated and signed out.',
        'reactivated' => ':name was reactivated.',
        'sessions_revoked' => '{0} :name had no active sessions.|{1} Revoked 1 session for :name.|[2,*] Revoked :count sessions for :name.',
        'accepted' => 'Welcome to the admin console, :name.',
    ],

    'errors' => [
        'super_admin_only' => 'Only a Super Admin can manage admin users.',
        'self' => 'You cannot change your own role or deactivate yourself.',
        'last_super_admin' => 'At least one active Super Admin must remain.',
        'already_admin' => ':email is already an admin.',
        'already_deactivated' => 'This admin is already deactivated.',
        'not_deactivated' => 'This admin is active.',
        'same_role' => 'This admin already has that role.',
        'invite_not_pending' => 'This invite is no longer pending.',
        'invite_invalid' => 'This invite link is invalid or was canceled.',
        'invite_expired' => 'This invite link has expired. Ask a Super Admin to resend it.',
        'invite_email_mismatch' => 'This invite is for :email. Sign out and open the link again.',
        'invite_account_exists' => 'An account for :email already exists. Sign in to accept the invite.',
    ],

    'mail' => [
        'subject' => ':inviter invited you to the Ecom AI Chat admin console',
        'heading' => 'You are invited to the admin console',
        'body' => ':inviter invited you to join the Ecom AI Chat admin console as :role.',
        'two_factor' => 'You must set up two-factor authentication before your first access.',
        'cta' => 'Accept invite',
        'expiry' => 'This link expires in :days days.',
        'ignore' => 'If you did not expect this invite, you can ignore this email.',
    ],
];
