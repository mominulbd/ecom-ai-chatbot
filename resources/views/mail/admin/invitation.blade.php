<x-mail::message>
# {{ __('admin_admins.mail.heading') }}

{{ __('admin_admins.mail.body', ['inviter' => $inviterName, 'role' => $role]) }}

{{ __('admin_admins.mail.two_factor') }}

<x-mail::button :url="$url">
{{ __('admin_admins.mail.cta') }}
</x-mail::button>

{{ __('admin_admins.mail.expiry', ['days' => $days]) }}

{{ __('admin_admins.mail.ignore') }}

{{ config('app.name') }}
</x-mail::message>
