<?php

declare(strict_types=1);

use App\Enums\MemberRole;
use App\Enums\TutorialStatus;
use App\Enums\VideoProvider;
use App\Models\Tutorial;
use Illuminate\Support\Facades\DB;
use Inertia\Testing\AssertableInertia as Assert;

function makeTutorial(string $slug, array $attrs = []): Tutorial
{
    static $position = 0;

    return Tutorial::query()->create([
        'slug' => $slug,
        'title_bn' => 'বাংলা '.$slug,
        'title_en' => 'English '.$slug,
        'description_bn' => 'বিবরণ',
        'description_en' => 'Description',
        'category' => 'channels',
        'video_provider' => VideoProvider::Youtube,
        'video_url' => 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        'duration_sec' => 200,
        'position' => ++$position * 10,
        'status' => TutorialStatus::Published,
        ...$attrs,
    ]);
}

it('lists published tutorials with categories and progress', function (): void {
    [$user] = $this->actingAsMember(MemberRole::Agent);
    $watched = makeTutorial('connect-facebook');
    makeTutorial('add-products', ['category' => 'products']);
    makeTutorial('draft-video', ['status' => TutorialStatus::Draft]);
    DB::table('tutorial_progress')->insert(['id' => (string) str()->uuid(), 'user_id' => $user->id, 'tutorial_id' => $watched->id, 'position_sec' => 200, 'completed_at' => now(), 'created_at' => now(), 'updated_at' => now()]);

    $this->get(route('workspace.tutorials.index'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/tutorials/index')
            ->has('tutorials', 2)
            ->has('categories', 2)
            ->where('tutorials.0.slug', 'connect-facebook')
            ->where('tutorials.0.progress.completed', true)
            ->where('tutorials.0.embed_url', fn (string $url) => str_starts_with($url, 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?')));
});

it('filters tutorials by category and search', function (): void {
    $this->actingAsMember();
    makeTutorial('connect-facebook');
    makeTutorial('add-products', ['category' => 'products', 'title_en' => 'Import a CSV']);

    $this->get(route('workspace.tutorials.index', ['category' => 'products']))
        ->assertInertia(fn (Assert $page) => $page->has('tutorials', 1)->has('all', 2)->where('filters.category', 'products'));

    $this->get(route('workspace.tutorials.index', ['q' => 'csv']))
        ->assertInertia(fn (Assert $page) => $page->has('tutorials', 1)->where('tutorials.0.slug', 'add-products'));

    $this->get(route('workspace.tutorials.index', ['q' => 'nothing-matches']))
        ->assertInertia(fn (Assert $page) => $page->has('tutorials', 0));
});

it('shows a tutorial with next videos and 404s drafts', function (): void {
    $this->actingAsMember();
    makeTutorial('first');
    makeTutorial('second');
    makeTutorial('hidden', ['status' => TutorialStatus::Draft]);

    $this->get(route('workspace.tutorials.show', 'first'))
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('workspace/tutorials/show')
            ->where('tutorial.slug', 'first')
            ->has('next', 1));

    $this->get(route('workspace.tutorials.show', 'hidden'))->assertNotFound();
});

it('records progress forward-only and completes at 90 percent', function (): void {
    [$user] = $this->actingAsMember(MemberRole::Agent);
    $tutorial = makeTutorial('video');

    $this->postJson(route('workspace.tutorials.progress', $tutorial), ['position_sec' => 100])
        ->assertOk()->assertJsonPath('data.completed', false);
    $this->postJson(route('workspace.tutorials.progress', $tutorial), ['position_sec' => 40])
        ->assertOk()->assertJsonPath('data.position_sec', 100);
    $this->postJson(route('workspace.tutorials.progress', $tutorial), ['position_sec' => 185])
        ->assertOk()->assertJsonPath('data.completed', true);

    $this->from(route('workspace.tutorials.show', 'video'))
        ->post(route('workspace.tutorials.progress', $tutorial), ['position_sec' => 0, 'completed' => false])
        ->assertRedirect(route('workspace.tutorials.show', 'video'));
    expect(DB::table('tutorial_progress')->where('user_id', $user->id)->value('completed_at'))->toBeNull();

    $this->postJson(route('workspace.tutorials.progress', $tutorial), ['position_sec' => -5])->assertUnprocessable();
});

it('serves tutorials over the API with cursor pagination', function (): void {
    $this->apiAsMember(MemberRole::Agent);
    foreach (range(1, 3) as $i) {
        makeTutorial('video-'.$i);
    }

    $first = $this->getJson(route('api.v1.workspace.tutorials.index', ['per_page' => 2]))
        ->assertOk()
        ->assertJsonCount(2, 'data')
        ->json();
    expect($first['meta']['next_cursor'])->not->toBeNull();

    $this->getJson(route('api.v1.workspace.tutorials.index', ['per_page' => 2, 'cursor' => $first['meta']['next_cursor']]))
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.slug', 'video-3');

    $this->getJson(route('api.v1.workspace.tutorials.show', 'video-2'))->assertOk()->assertJsonPath('data.slug', 'video-2');
    $this->getJson(route('api.v1.workspace.tutorials.show', 'missing'))->assertNotFound();
});

it('records progress over the API per user', function (): void {
    [$user] = $this->apiAsMember();
    $tutorial = makeTutorial('video');

    $this->postJson(route('api.v1.workspace.tutorials.progress', $tutorial), ['position_sec' => 30, 'completed' => true])
        ->assertOk()
        ->assertJsonPath('data.completed', true);

    $this->assertDatabaseHas('tutorial_progress', ['user_id' => $user->id, 'tutorial_id' => $tutorial->id]);
});

it('requires authentication for tutorials', function (): void {
    $this->get(route('workspace.tutorials.index'))->assertRedirect(route('login'));
    $this->getJson(route('api.v1.workspace.tutorials.index'))->assertUnauthorized();
});
