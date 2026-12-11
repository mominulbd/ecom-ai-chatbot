@php
    $htmlLocale = in_array(app()->getLocale(), ['bn', 'en'], true) ? app()->getLocale() : 'bn';
    $appearance = $appearance ?? request()->cookie('appearance', 'system');
@endphp
<!DOCTYPE html>
<html lang="{{ $htmlLocale }}" @class(['dark' => $appearance === 'dark'])>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
        <meta name="color-scheme" content="light dark">

        {{-- Apply the saved / system theme before first paint (no flash). Mirrors hooks/use-appearance. --}}
        <script>
            (function () {
                var appearance = '{{ $appearance }}';

                try {
                    appearance = localStorage.getItem('appearance') || appearance;
                } catch (e) {}

                var dark = appearance === 'dark' || (appearance === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches);
                document.documentElement.classList.toggle('dark', dark);
                document.documentElement.style.colorScheme = dark ? 'dark' : 'light';
            })();
        </script>

        {{-- bg/canvas (slate/50 · dark slate/950) before the stylesheet loads. --}}
        <style>
            html { background-color: #f8fafc; }
            html.dark { background-color: #020617; }
        </style>

        <link rel="icon" href="/favicon.ico" sizes="any">
        <link rel="icon" href="/favicon.svg" type="image/svg+xml">
        <link rel="apple-touch-icon" href="/apple-touch-icon.png">

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ config('app.name', 'Ecom AI Chat') }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
