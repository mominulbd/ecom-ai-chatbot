<x-mail::message>
# {{ __('workspace.invite.mail.heading', ['workspace' => $workspaceName]) }}

{{ __('workspace.invite.mail.body', ['inviter' => $inviterName, 'workspace' => $workspaceName, 'role' => $role]) }}

<x-mail::button :url="$url">
{{ __('workspace.invite.mail.cta') }}
</x-mail::button>

{{ __('workspace.invite.mail.expiry', ['days' => \App\Support\BanglaDigits::localize($days)]) }}

{{ __('workspace.invite.mail.ignore') }}

{{ config('app.name') }}
</x-mail::message>
