<?php

use App\Domain\Assessments\Actions\SaveAnswer;
use App\Domain\Assessments\Actions\SubmitAttempt;
use App\Domain\Assessments\Services\AssessmentScoringService;
use App\Models\Assessment;
use App\Models\AssessmentAttempt;
use App\Models\AttemptCategoryScore;
use App\Models\Category;
use App\Models\Option;
use App\Models\Question;
use App\Models\Recommendation;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Exceptions\HttpResponseException;

uses(RefreshDatabase::class);

/**
 * Skill domains are GLOBAL: one shared set across every assessment, with each
 * assessment keeping its own questions.
 *
 * Every test here pins a failure mode that is SILENT under the old
 * assessment-owns-its-categories model — wrong scores, mixed question banks,
 * duplicated recommendations, or a cascade that eats historical data.
 */
beforeEach(function () {
    $this->admin = User::factory()->admin()->create();

    // One shared domain, two assessments asking DIFFERENT questions in it.
    $this->domain = Category::create([
        'name_ar' => 'المهارات الذهنية', 'name_en' => 'Cognitive', 'weight' => 1, 'order' => 1,
    ]);

    $this->asmA = Assessment::create(['title_ar' => 'أ', 'title_en' => 'A', 'pass_score' => 50, 'is_active' => true]);
    $this->asmB = Assessment::create(['title_ar' => 'ب', 'title_en' => 'B', 'pass_score' => 50, 'is_active' => true]);
    $this->asmA->categories()->attach($this->domain->id);
    $this->asmB->categories()->attach($this->domain->id);

    $this->makeQuestion = fn (Assessment $a, string $text, int $order) => Question::create([
        'assessment_id' => $a->id, 'category_id' => $this->domain->id,
        'text_ar' => $text, 'text_en' => $text,
        'type' => 'single_choice', 'points' => 1, 'order' => $order, 'is_active' => true,
    ]);

    // A: 2 questions. B: 3 questions. Same domain.
    $this->qA1 = ($this->makeQuestion)($this->asmA, 'A1', 1);
    $this->qA2 = ($this->makeQuestion)($this->asmA, 'A2', 2);
    $this->qB1 = ($this->makeQuestion)($this->asmB, 'B1', 1);
    $this->qB2 = ($this->makeQuestion)($this->asmB, 'B2', 2);
    $this->qB3 = ($this->makeQuestion)($this->asmB, 'B3', 3);

    // Assessment-level Likert scale for each.
    $this->optA = Option::create(['assessment_id' => $this->asmA->id, 'text_ar' => 'دائما', 'weight' => 5, 'type' => 'positive', 'order' => 1]);
    $this->optB = Option::create(['assessment_id' => $this->asmB->id, 'text_ar' => 'دائما', 'weight' => 5, 'type' => 'positive', 'order' => 1]);

    $this->student = User::factory()->student()->create();
    $this->attemptA = AssessmentAttempt::create([
        'student_id' => $this->student->id, 'assessment_id' => $this->asmA->id,
        'status' => 'in_progress', 'started_at' => now(),
    ]);
});

// ─── Blocker 1: SubmitAttempt counted every assessment's questions ────────────

test('submit counts only this assessment questions', function () {
    // Answer A's two questions. Under the old model the total came from the shared
    // domain (5 questions), so "answered < total" was permanently true and NOBODY
    // could ever submit.
    (new SaveAnswer())->execute($this->attemptA, $this->qA1, $this->optA);
    (new SaveAnswer())->execute($this->attemptA, $this->qA2, $this->optA);

    $attempt = (new SubmitAttempt())->execute($this->attemptA, app(AssessmentScoringService::class));

    expect($attempt->status)->toBe('completed');
});

// ─── Blocker 2: scoring summed the whole shared domain ───────────────────────

test('category scoring totals only this assessment questions', function () {
    (new SaveAnswer())->execute($this->attemptA, $this->qA1, $this->optA);
    (new SaveAnswer())->execute($this->attemptA, $this->qA2, $this->optA);
    (new SubmitAttempt())->execute($this->attemptA, app(AssessmentScoringService::class));

    $score = AttemptCategoryScore::where('attempt_id', $this->attemptA->id)
        ->where('category_id', $this->domain->id)
        ->firstOrFail();

    // 2 questions x 5 max = 10, NOT 25 (which is what all 5 shared questions would give).
    expect((int) $score->total_points)->toBe(10)
        ->and((int) $score->earned_points)->toBe(10)
        ->and((int) $score->score_percentage)->toBe(100);
});

// ─── Blocker 3: cross-assessment answer injection ────────────────────────────

test('save answer rejects a question from another assessment', function () {
    expect(fn () => (new SaveAnswer())->execute($this->attemptA, $this->qB1, $this->optA))
        ->toThrow(HttpResponseException::class);

    $this->assertDatabaseMissing('student_answers', [
        'attempt_id' => $this->attemptA->id, 'question_id' => $this->qB1->id,
    ]);
});

test('save answer rejects a domain option belonging to another assessment', function () {
    // Same (shared) domain, but B's scale. Matching on category alone would accept it.
    $foreign = Option::create([
        'assessment_id' => $this->asmB->id, 'category_id' => $this->domain->id,
        'text_ar' => 'دائما', 'weight' => 5, 'type' => 'positive', 'order' => 1,
    ]);

    expect(fn () => (new SaveAnswer())->execute($this->attemptA, $this->qA1, $foreign))
        ->toThrow(HttpResponseException::class);
});

// ─── Blocker 4: the take payload served every assessment's questions ─────────

test('take payload returns only this assessment questions', function () {
    $this->actingAs($this->student, 'sanctum');

    $res = $this->getJson("/api/v1/student/attempts/{$this->attemptA->id}/take")->assertOk();

    $texts = collect($res->json('data.assessment.categories'))
        ->flatMap(fn ($c) => collect($c['questions'])->pluck('text_ar'))
        ->all();

    expect($texts)->toEqualCanonicalizing(['A1', 'A2'])
        ->and($texts)->not->toContain('B1');
});

// ─── Blocker 5: the cascade that deleted every domain + all history ──────────

test('deleting an assessment leaves the shared domains and other assessments intact', function () {
    (new SaveAnswer())->execute($this->attemptA, $this->qA1, $this->optA);
    (new SaveAnswer())->execute($this->attemptA, $this->qA2, $this->optA);
    (new SubmitAttempt())->execute($this->attemptA, app(AssessmentScoringService::class));

    expect(AttemptCategoryScore::where('attempt_id', $this->attemptA->id)->count())->toBe(1);

    $this->asmB->delete();

    // The shared domain survives; so do A's questions and A's historical scores.
    $this->assertDatabaseHas('categories', ['id' => $this->domain->id]);
    $this->assertDatabaseHas('questions', ['id' => $this->qA1->id]);
    expect(AttemptCategoryScore::where('attempt_id', $this->attemptA->id)->count())->toBe(1);

    // B's own questions and link go with it.
    $this->assertDatabaseMissing('questions', ['id' => $this->qB1->id]);
    $this->assertDatabaseMissing('assessment_category', ['assessment_id' => $this->asmB->id]);
});

// ─── Subset linking + the linked-but-empty domain ────────────────────────────

test('a linked domain with no questions produces no zero-percent score row', function () {
    $empty = Category::create(['name_ar' => 'فارغ', 'name_en' => 'Empty', 'weight' => 1, 'order' => 2]);
    $this->asmA->categories()->attach($empty->id);   // linked, but A asks nothing in it

    (new SaveAnswer())->execute($this->attemptA, $this->qA1, $this->optA);
    (new SaveAnswer())->execute($this->attemptA, $this->qA2, $this->optA);
    $attempt = (new SubmitAttempt())->execute($this->attemptA, app(AssessmentScoringService::class));

    expect(AttemptCategoryScore::where('attempt_id', $this->attemptA->id)->where('category_id', $empty->id)->exists())
        ->toBeFalse()
        // and it must not dilute the overall: 100%, not 50%
        ->and((int) $attempt->total_score_percentage)->toBe(100);
});

// ─── The assessment/domain scope split on options + recommendations ──────────

test('assessment relations exclude domain-scoped options and recommendations', function () {
    Option::create([
        'assessment_id' => $this->asmA->id, 'category_id' => $this->domain->id,
        'text_ar' => 'خيار مجال', 'weight' => 3, 'type' => 'positive', 'order' => 1,
    ]);
    Recommendation::create([
        'assessment_id' => $this->asmA->id, 'category_id' => $this->domain->id,
        'title_ar' => 'توصية مجال', 'title_en' => 'DomainRec', 'body_ar' => 'ن', 'body_en' => 'b',
        'min_score' => 0, 'max_score' => 100, 'type' => 'improvement',
    ]);
    Recommendation::create([
        'assessment_id' => $this->asmA->id,
        'title_ar' => 'توصية اختبار', 'title_en' => 'AsmRec', 'body_ar' => 'ن', 'body_en' => 'b',
        'min_score' => 0, 'max_score' => 100, 'type' => 'improvement',
    ]);

    // Both carry an assessment_id (they must — the domain is shared), so without the
    // scoping they would masquerade as assessment-level.
    expect($this->asmA->options()->pluck('text_ar')->all())->toBe(['دائما'])
        ->and($this->asmA->recommendations()->pluck('title_en')->all())->toBe(['AsmRec']);
});

// ─── Admin surface ───────────────────────────────────────────────────────────

test('admin lists the global domains once, not per assessment', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->getJson('/api/v1/admin/categories')
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $this->domain->id);
});

test('admin sees a per-assessment question count on the linked domains', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->getJson("/api/v1/admin/assessments/{$this->asmA->id}/categories")
        ->assertOk()
        ->assertJsonPath('data.0.questions_count', 2);   // A's two, not the shared five

    $this->getJson("/api/v1/admin/assessments/{$this->asmB->id}/categories")
        ->assertOk()
        ->assertJsonPath('data.0.questions_count', 3);
});

test('admin question list is scoped to the assessment within the domain', function () {
    $this->actingAs($this->admin, 'sanctum');

    $res = $this->getJson("/api/v1/admin/assessments/{$this->asmA->id}/categories/{$this->domain->id}/questions")
        ->assertOk();

    expect(collect($res->json('data.data'))->pluck('text_ar')->all())->toEqualCanonicalizing(['A1', 'A2']);
});

test('admin can attach and detach a domain', function () {
    $this->actingAs($this->admin, 'sanctum');
    $extra = Category::create(['name_ar' => 'إضافي', 'name_en' => 'Extra', 'weight' => 1, 'order' => 3]);

    $this->postJson("/api/v1/admin/assessments/{$this->asmA->id}/categories", ['category_ids' => [$extra->id]])
        ->assertOk();
    $this->assertDatabaseHas('assessment_category', ['assessment_id' => $this->asmA->id, 'category_id' => $extra->id]);

    $this->deleteJson("/api/v1/admin/assessments/{$this->asmA->id}/categories/{$extra->id}")->assertOk();
    $this->assertDatabaseMissing('assessment_category', ['assessment_id' => $this->asmA->id, 'category_id' => $extra->id]);
});

test('detaching a domain that still has questions is refused', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->deleteJson("/api/v1/admin/assessments/{$this->asmA->id}/categories/{$this->domain->id}")
        ->assertStatus(422);

    $this->assertDatabaseHas('assessment_category', [
        'assessment_id' => $this->asmA->id, 'category_id' => $this->domain->id,
    ]);
});

test('deleting a domain that still has questions is refused', function () {
    $this->actingAs($this->admin, 'sanctum');

    $this->deleteJson("/api/v1/admin/categories/{$this->domain->id}")->assertStatus(422);

    $this->assertDatabaseHas('categories', ['id' => $this->domain->id]);
});
