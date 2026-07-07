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
 * Build a source assessment with TWO sibling categories, each with its own
 * question → question-option, category-level option and category-level
 * recommendation, plus assessment-level option + recommendation. Two siblings
 * (not one) are required so the test can catch parent/child cross-wiring —
 * a child attached to the wrong new sibling parent.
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

    // Two distinct sibling categories with distinct children.
    $specs = [
        ['name' => 'CatA', 'weight' => 2, 'order' => 1, 'q' => 'QA', 'points' => 3, 'qopt' => 'QAOpt',
            'copt' => 'CatAOpt', 'ctype' => 'positive', 'cweight' => 5, 'crec' => 'CatARec'],
        ['name' => 'CatB', 'weight' => 4, 'order' => 2, 'q' => 'QB', 'points' => 7, 'qopt' => 'QBOpt',
            'copt' => 'CatBOpt', 'ctype' => 'negative', 'cweight' => 9, 'crec' => 'CatBRec'],
    ];

    foreach ($specs as $s) {
        $category = Category::create([
            'assessment_id' => $source->id, 'name_ar' => 'فئة', 'name_en' => $s['name'],
            'weight' => $s['weight'], 'order' => $s['order'],
        ]);
        $question = Question::create([
            'category_id' => $category->id, 'skill_id' => $skill->id, 'level_id' => $level->id,
            'text_ar' => 'سؤال', 'text_en' => $s['q'], 'type' => 'single_choice', 'points' => $s['points'], 'order' => 1,
        ]);
        Option::create([  // question-level option
            'question_id' => $question->id, 'text_ar' => 'إجابة', 'text_en' => $s['qopt'], 'weight' => 1, 'order' => 1,
        ]);
        Option::create([  // category-level option
            'category_id' => $category->id, 'text_ar' => 'خيار', 'text_en' => $s['copt'],
            'weight' => $s['cweight'], 'type' => $s['ctype'], 'order' => 1,
        ]);
        Recommendation::create([  // category-level recommendation
            'category_id' => $category->id, 'skill_id' => $skill->id, 'level_id' => $level->id,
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

    return compact('source', 'skill', 'level');
}

test('admin deep-clones an assessment with its full content tree', function () {
    ['source' => $source, 'skill' => $skill, 'level' => $level] = seedSourceTree($this->admin);

    $response = $this->postJson("/api/admin/assessments/{$source->id}/duplicate", [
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

    // (b) nested rows cloned with correct NEW parent FKs — two siblings disambiguate cross-wiring
    $newCatA = Category::where(['assessment_id' => $newId, 'name_en' => 'CatA'])->firstOrFail();
    $newCatB = Category::where(['assessment_id' => $newId, 'name_en' => 'CatB'])->firstOrFail();
    expect($newCatA->id)->not->toBe($newCatB->id);
    $this->assertDatabaseHas('categories', ['id' => $newCatA->id, 'assessment_id' => $newId, 'weight' => 2, 'order' => 1]);
    $this->assertDatabaseHas('categories', ['id' => $newCatB->id, 'assessment_id' => $newId, 'weight' => 4, 'order' => 2]);

    // each question under its OWN new category (not the sibling), skill/level kept
    $newQA = Question::where(['category_id' => $newCatA->id, 'text_en' => 'QA'])->firstOrFail();
    $newQB = Question::where(['category_id' => $newCatB->id, 'text_en' => 'QB'])->firstOrFail();
    $this->assertDatabaseHas('questions', [
        'id' => $newQA->id, 'category_id' => $newCatA->id, 'skill_id' => $skill->id, 'level_id' => $level->id, 'points' => 3,
    ]);
    $this->assertDatabaseHas('questions', ['id' => $newQB->id, 'category_id' => $newCatB->id, 'points' => 7]);
    // cross-wiring guard: A's question must NOT land under B, and vice-versa
    $this->assertDatabaseMissing('questions', ['category_id' => $newCatB->id, 'text_en' => 'QA']);
    $this->assertDatabaseMissing('questions', ['category_id' => $newCatA->id, 'text_en' => 'QB']);

    // question-level options remapped to their OWN new question (single owner FK)
    $this->assertDatabaseHas('options', [
        'question_id' => $newQA->id, 'category_id' => null, 'assessment_id' => null, 'text_en' => 'QAOpt',
    ]);
    $this->assertDatabaseHas('options', [
        'question_id' => $newQB->id, 'category_id' => null, 'assessment_id' => null, 'text_en' => 'QBOpt',
    ]);

    // category-level options remapped to their OWN new category, not the sibling
    $this->assertDatabaseHas('options', [
        'category_id' => $newCatA->id, 'question_id' => null, 'assessment_id' => null,
        'text_en' => 'CatAOpt', 'type' => 'positive', 'weight' => 5,
    ]);
    $this->assertDatabaseHas('options', [
        'category_id' => $newCatB->id, 'question_id' => null, 'assessment_id' => null,
        'text_en' => 'CatBOpt', 'type' => 'negative', 'weight' => 9,
    ]);
    $this->assertDatabaseMissing('options', ['category_id' => $newCatB->id, 'text_en' => 'CatAOpt']);

    // category-level recommendations remapped to their OWN new category (skill/level kept)
    $this->assertDatabaseHas('recommendations', [
        'category_id' => $newCatA->id, 'assessment_id' => null,
        'skill_id' => $skill->id, 'level_id' => $level->id, 'title_en' => 'CatARec',
    ]);
    $this->assertDatabaseHas('recommendations', ['category_id' => $newCatB->id, 'assessment_id' => null, 'title_en' => 'CatBRec']);
    $this->assertDatabaseMissing('recommendations', ['category_id' => $newCatB->id, 'title_en' => 'CatARec']);

    // assessment-level option + recommendation remapped to the new assessment
    $this->assertDatabaseHas('options', [
        'assessment_id' => $newId, 'category_id' => null, 'question_id' => null, 'text_en' => 'AsmOpt', 'type' => 'negative',
    ]);
    $this->assertDatabaseHas('recommendations', [
        'assessment_id' => $newId, 'category_id' => null, 'title_en' => 'AsmRec', 'type' => 'excellence',
    ]);

    // exact doubling — nothing cloned twice, nothing missed
    expect(Category::count())->toBe(4);        // 2 source + 2 copy
    expect(Question::count())->toBe(4);
    expect(Option::count())->toBe(10);         // 5 source + 5 copy
    expect(Recommendation::count())->toBe(6);  // 3 source + 3 copy

    // (c) assigns are NOT copied
    expect($copy->assigns()->count())->toBe(0);
    $this->assertDatabaseMissing('assigns', ['assessment_id' => $newId]);
    expect(Assign::count())->toBe(1);
});

test('duplicating twice yields distinct unique slugs', function () {
    $source = Assessment::create([
        'title_ar' => 'أصل', 'title_en' => 'Base', 'pass_score' => 60, 'is_active' => true,
    ]);

    $first = $this->postJson("/api/admin/assessments/{$source->id}/duplicate", [
        'title_ar' => 'نسخة', 'title_en' => 'Twin',
    ])->assertCreated()->json('data');

    $second = $this->postJson("/api/admin/assessments/{$source->id}/duplicate", [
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

    $this->postJson("/api/admin/assessments/{$source->id}/duplicate", ['title_ar' => 'فقط عربي'])
        ->assertUnprocessable();
});
