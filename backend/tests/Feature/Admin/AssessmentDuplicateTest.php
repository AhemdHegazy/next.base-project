<?php

use App\Models\Assessment;
use App\Models\Assign;
use App\Models\Category;
use App\Models\Level;
use App\Models\Option;
use App\Models\Question;
use App\Models\Recommendation;
use App\Models\Skill;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;

uses(RefreshDatabase::class);

beforeEach(function () {
    $this->admin = User::factory()->admin()->create();
    $this->actingAs($this->admin, 'sanctum');
});

/**
 * Build a source assessment linked to TWO sibling skill domains, each with its
 * own question → question-option, domain-level option and domain-level
 * recommendation, plus assessment-level option + recommendation. Two siblings
 * (not one) are required so the test can catch cross-wiring — a child attached
 * to the wrong domain.
 *
 * The domains are GLOBAL: they are not owned by the assessment and must survive
 * duplication un-cloned. Domain-scoped options/recommendations therefore carry
 * an assessment_id of their own.
 *
 * Also seeds one assign (must NOT be copied) and skill/level FKs (must be kept).
 */
function seedSourceTree(User $admin): array
{
    $skill = Skill::create(['name_ar' => 'مهارة', 'name_en' => 'Skill', 'slug' => 'skill-1']);
    $level = Level::create(['name_ar' => 'مستوى', 'name_en' => 'Level', 'min_score' => 0, 'max_score' => 50]);

    $source = Assessment::create([
        'title_ar' => 'اختبار المصدر', 'title_en' => 'Source Assessment',
        'description_ar' => 'وصف', 'description_en' => 'Desc',
        'duration_minutes' => 30, 'pass_score' => 70, 'is_active' => false,
    ]);

    // Two distinct sibling domains with distinct children.
    $specs = [
        ['name' => 'CatA', 'weight' => 2, 'order' => 1, 'q' => 'QA', 'points' => 3, 'qopt' => 'QAOpt',
            'copt' => 'CatAOpt', 'ctype' => 'positive', 'cweight' => 5, 'crec' => 'CatARec'],
        ['name' => 'CatB', 'weight' => 4, 'order' => 2, 'q' => 'QB', 'points' => 7, 'qopt' => 'QBOpt',
            'copt' => 'CatBOpt', 'ctype' => 'negative', 'cweight' => 9, 'crec' => 'CatBRec'],
    ];

    $categories = [];

    foreach ($specs as $s) {
        $category = Category::create([
            'name_ar' => 'مجال', 'name_en' => $s['name'],
            'weight' => $s['weight'], 'order' => $s['order'],
        ]);
        $source->categories()->attach($category->id);
        $categories[$s['name']] = $category;

        $question = Question::create([
            'assessment_id' => $source->id, 'category_id' => $category->id,
            'skill_id' => $skill->id, 'level_id' => $level->id,
            'text_ar' => 'سؤال', 'text_en' => $s['q'], 'type' => 'single_choice', 'points' => $s['points'], 'order' => 1,
        ]);
        Option::create([  // question-level option
            'question_id' => $question->id, 'text_ar' => 'إجابة', 'text_en' => $s['qopt'], 'weight' => 1, 'order' => 1,
        ]);
        Option::create([  // domain-level option — needs its own assessment_id now
            'assessment_id' => $source->id, 'category_id' => $category->id,
            'text_ar' => 'خيار', 'text_en' => $s['copt'],
            'weight' => $s['cweight'], 'type' => $s['ctype'], 'order' => 1,
        ]);
        Recommendation::create([  // domain-level recommendation — same
            'assessment_id' => $source->id, 'category_id' => $category->id,
            'skill_id' => $skill->id, 'level_id' => $level->id,
            'title_ar' => 'توصية', 'title_en' => $s['crec'], 'body_ar' => 'نص', 'body_en' => 'body',
            'min_score' => 0, 'max_score' => 50, 'type' => 'improvement',
        ]);
    }

    Option::create([  // assessment-level option
        'assessment_id' => $source->id, 'text_ar' => 'خيار اختبار', 'text_en' => 'AsmOpt',
        'weight' => 7, 'type' => 'negative', 'order' => 1,
    ]);
    Recommendation::create([  // assessment-level recommendation
        'assessment_id' => $source->id, 'title_ar' => 'توصية اختبار', 'title_en' => 'AsmRec',
        'body_ar' => 'نص', 'body_en' => 'body', 'min_score' => 51, 'max_score' => 100, 'type' => 'excellence',
    ]);

    Assign::create([  // must NOT be copied
        'assessment_id' => $source->id, 'assigned_by' => $admin->id, 'is_active' => true,
    ]);

    return compact('source', 'skill', 'level', 'categories');
}

test('admin deep-clones an assessment with its full content tree', function () {
    ['source' => $source, 'skill' => $skill, 'level' => $level, 'categories' => $categories] = seedSourceTree($this->admin);
    $catA = $categories['CatA'];
    $catB = $categories['CatB'];

    $response = $this->postJson("/api/v1/admin/assessments/{$source->id}/duplicate", [
        'title_ar' => 'اختبار منسوخ', 'title_en' => 'Copied Assessment',
    ]);

    // (a) a new assessment id + unique slug that is derived from title_en
    $response->assertCreated()
        ->assertJsonPath('data.title_ar', 'اختبار منسوخ')
        ->assertJsonPath('data.title_en', 'Copied Assessment')
        ->assertJsonPath('data.slug', 'copied-assessment');

    $newId = $response->json('data.id');
    expect($newId)->not->toBe($source->id);

    $copy = Assessment::findOrFail($newId);
    expect($copy->slug)->toBe('copied-assessment');           // regenerated from title_en, not title_ar
    expect($copy->slug)->not->toBe($source->slug);
    expect(Assessment::where('slug', $copy->slug)->count())->toBe(1);

    // (d) is_active matches the original (false)
    $response->assertJsonPath('data.is_active', false);
    expect($copy->is_active)->toBeFalse();

    // scalar fields carried over (int-cast to survive the MySQL string-hydration gotcha), title overridden
    expect((int) $copy->duration_minutes)->toBe(30);
    expect((int) $copy->pass_score)->toBe(70);
    expect($copy->description_en)->toBe('Desc');

    // (b) the domains are GLOBAL — shared, never cloned. Only the LINK is copied.
    expect(Category::count())->toBe(2);
    expect($copy->categories()->pluck('categories.id')->sort()->values()->all())
        ->toBe(collect([$catA->id, $catB->id])->sort()->values()->all());
    expect($source->categories()->pluck('categories.id')->sort()->values()->all())
        ->toBe(collect([$catA->id, $catB->id])->sort()->values()->all());

    // each question keeps its domain and gains the NEW assessment; skill/level kept
    $newQA = Question::where(['assessment_id' => $newId, 'text_en' => 'QA'])->firstOrFail();
    $newQB = Question::where(['assessment_id' => $newId, 'text_en' => 'QB'])->firstOrFail();
    $this->assertDatabaseHas('questions', [
        'id' => $newQA->id, 'assessment_id' => $newId, 'category_id' => $catA->id,
        'skill_id' => $skill->id, 'level_id' => $level->id, 'points' => 3,
    ]);
    $this->assertDatabaseHas('questions', [
        'id' => $newQB->id, 'assessment_id' => $newId, 'category_id' => $catB->id, 'points' => 7,
    ]);
    // cross-wiring guard: A's question must NOT land in domain B, and vice-versa
    $this->assertDatabaseMissing('questions', ['assessment_id' => $newId, 'category_id' => $catB->id, 'text_en' => 'QA']);
    $this->assertDatabaseMissing('questions', ['assessment_id' => $newId, 'category_id' => $catA->id, 'text_en' => 'QB']);
    // the source keeps its own questions, untouched
    $this->assertDatabaseHas('questions', ['assessment_id' => $source->id, 'category_id' => $catA->id, 'text_en' => 'QA']);

    // question-level options remapped to their OWN new question (single owner FK)
    $this->assertDatabaseHas('options', [
        'question_id' => $newQA->id, 'category_id' => null, 'assessment_id' => null, 'text_en' => 'QAOpt',
    ]);
    $this->assertDatabaseHas('options', [
        'question_id' => $newQB->id, 'category_id' => null, 'assessment_id' => null, 'text_en' => 'QBOpt',
    ]);

    // domain-level options: same (shared) domain, NEW assessment
    $this->assertDatabaseHas('options', [
        'assessment_id' => $newId, 'category_id' => $catA->id, 'question_id' => null,
        'text_en' => 'CatAOpt', 'type' => 'positive', 'weight' => 5,
    ]);
    $this->assertDatabaseHas('options', [
        'assessment_id' => $newId, 'category_id' => $catB->id, 'question_id' => null,
        'text_en' => 'CatBOpt', 'type' => 'negative', 'weight' => 9,
    ]);
    $this->assertDatabaseMissing('options', ['assessment_id' => $newId, 'category_id' => $catB->id, 'text_en' => 'CatAOpt']);

    // domain-level recommendations: same domain, NEW assessment (skill/level kept)
    $this->assertDatabaseHas('recommendations', [
        'assessment_id' => $newId, 'category_id' => $catA->id,
        'skill_id' => $skill->id, 'level_id' => $level->id, 'title_en' => 'CatARec',
    ]);
    $this->assertDatabaseHas('recommendations', [
        'assessment_id' => $newId, 'category_id' => $catB->id, 'title_en' => 'CatBRec',
    ]);
    $this->assertDatabaseMissing('recommendations', ['assessment_id' => $newId, 'category_id' => $catB->id, 'title_en' => 'CatARec']);

    // assessment-level option + recommendation remapped to the new assessment
    $this->assertDatabaseHas('options', [
        'assessment_id' => $newId, 'category_id' => null, 'question_id' => null, 'text_en' => 'AsmOpt', 'type' => 'negative',
    ]);
    $this->assertDatabaseHas('recommendations', [
        'assessment_id' => $newId, 'category_id' => null, 'title_en' => 'AsmRec', 'type' => 'excellence',
    ]);

    // exact doubling of the OWNED rows — nothing cloned twice, nothing missed.
    // The old bug cloned domain-scoped rows via BOTH the domain loop and the bare
    // assessment relation, which is what these counts now pin down.
    expect(Question::count())->toBe(4);         // 2 source + 2 copy
    expect(Option::count())->toBe(10);          // 5 source + 5 copy
    expect(Recommendation::count())->toBe(6);   // 3 source + 3 copy

    // (c) assigns are NOT copied
    expect($copy->assigns()->count())->toBe(0);
    $this->assertDatabaseMissing('assigns', ['assessment_id' => $newId]);
    expect(Assign::count())->toBe(1);
});

test('duplicating twice yields distinct unique slugs', function () {
    $source = Assessment::create([
        'title_ar' => 'أصل', 'title_en' => 'Base', 'pass_score' => 60, 'is_active' => true,
    ]);

    $first = $this->postJson("/api/v1/admin/assessments/{$source->id}/duplicate", [
        'title_ar' => 'نسخة', 'title_en' => 'Twin',
    ])->assertCreated()->json('data');

    $second = $this->postJson("/api/v1/admin/assessments/{$source->id}/duplicate", [
        'title_ar' => 'نسخة', 'title_en' => 'Twin',
    ])->assertCreated()->json('data');

    expect($first['slug'])->toBe('twin');
    expect($second['slug'])->toBe('twin-2');
    expect($first['slug'])->not->toBe($second['slug']);
    expect(Assessment::where('slug', $first['slug'])->count())->toBe(1);
    expect(Assessment::where('slug', $second['slug'])->count())->toBe(1);
});

test('duplicate requires both titles', function () {
    $source = Assessment::create([
        'title_ar' => 'أصل', 'title_en' => 'Base2', 'pass_score' => 60, 'is_active' => true,
    ]);

    $this->postJson("/api/v1/admin/assessments/{$source->id}/duplicate", ['title_ar' => 'فقط عربي'])
        ->assertUnprocessable();
});
