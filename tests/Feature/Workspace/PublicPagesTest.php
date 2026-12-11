<?php

declare(strict_types=1);

use App\Http\Controllers\Web\Workspace\PublicPageController;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;

it('renders the landing page for guests', function (): void {
    $this->get(route('home'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/public/landing')
            ->where('can_register', true)
            ->where('support_email', PublicPageController::SUPPORT_EMAIL)
            ->has('plans')
            ->has('trial', fn (Assert $trial) => $trial->where('days', (int) config('billing.trial_days'))->etc())
            ->has('faq', 6)
            ->where('proof', null));
});

it('renders the landing page for signed-in users too', function (): void {
    $this->actingAs(User::factory()->withWorkspace()->create());

    $this->get(route('home'))->assertOk()->assertInertia(fn (Assert $page) => $page->component('workspace/public/landing'));
});

it('renders the privacy policy and terms with the ported legal sections', function (string $route, string $doc, int $sections): void {
    $this->get(route($route))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/public/legal')
            ->where('doc', $doc)
            ->has('sections', $sections)
            ->has('sections.0', fn (Assert $s) => $s->has('id')->has('title')->etc())
            ->has('summary', 3)
            ->where('last_updated', PublicPageController::LEGAL_LAST_UPDATED)
            ->where('reading_minutes', fn (int $m) => $m >= 1));
})->with([
    'privacy' => ['public.privacy', 'privacy', 12],
    'terms' => ['public.terms', 'terms', 13],
]);

it('serves the legal text in the visitor language', function (): void {
    $this->withSession(['locale' => 'en'])->get(route('public.privacy'))
        ->assertInertia(fn (Assert $page) => $page->where('sections.0.title', 'Who we are and our role'));

    $this->withSession(['locale' => 'bn'])->get(route('public.privacy'))
        ->assertInertia(fn (Assert $page) => $page->where('sections.0.title', 'আমরা কারা এবং আমাদের ভূমিকা'));
});

it('renders the data deletion instructions with the status lookup url', function (): void {
    $this->get(route('public.data-deletion'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/public/data-deletion')
            ->has('sections', 5)
            ->where('status_url', '/data-deletion/status'));
});

it('keeps the long legal text out of the frontend translation catalog', function (): void {
    $catalog = require lang_path('en/workspace.php');

    expect($catalog['public'])->not->toHaveKey('legal_documents')
        ->and($catalog['public']['privacy'])->not->toHaveKey('sections');
});
