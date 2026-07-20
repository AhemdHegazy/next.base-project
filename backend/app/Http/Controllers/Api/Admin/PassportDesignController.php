<?php

namespace App\Http\Controllers\Api\Admin;

use App\Domain\Passport\Services\PassportPdfService;
use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Category;
use App\Models\Journey;
use App\Models\PassportDesign;
use App\Models\PassportRecord;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Storage;

class PassportDesignController extends Controller
{
    use ApiResponse;

    /**
     * List every skill domain with its (optional) design for this journey.
     * Domains are global now, so this no longer has to assume assessment 1 owns them.
     */
    public function index(Journey $journey): JsonResponse
    {
        $categories = Category::query()
            ->orderBy('order')
            ->get(['id', 'name_ar', 'name_en', 'color']);

        $designs = PassportDesign::where('journey_id', $journey->id)
            ->get()
            ->keyBy('category_id');

        $payload = $categories->map(function (Category $c) use ($designs) {
            $design = $designs->get($c->id);

            return [
                'category' => [
                    'id'      => $c->id,
                    'name_ar' => $c->name_ar,
                    'name_en' => $c->name_en,
                ],
                'design' => $design ? [
                    'id'              => $design->id,
                    'cover_color'     => $design->cover_color,
                    'cover_image_url' => $design->cover_image_url,
                    'inner_image_url' => $design->inner_image_url,
                    'badge_image_url' => $design->badge_image_url,
                    'field_positions' => $design->field_positions ?? [],
                ] : null,
            ];
        })->values();

        return $this->successResponse($payload);
    }

    public function upsert(Request $request, Journey $journey, Category $category): JsonResponse
    {
        // field_positions arrives as a JSON string inside the multipart form.
        // Decode it back into an array before validation.
        if (is_string($request->input('field_positions'))) {
            $decoded = json_decode($request->input('field_positions'), true);
            $request->merge(['field_positions' => is_array($decoded) ? $decoded : []]);
        }

        $data = $request->validate([
            'cover_color'                => 'nullable|string|max:9',
            'cover_image'                => 'nullable|image|max:4096',
            'inner_image'                => 'nullable|image|max:6144',
            'badge_image'                => 'nullable|image|max:4096',
            'field_positions'            => 'nullable|array',
            'field_positions.*.key'      => 'required|string|in:student_name,domain,school,city,role,future_path',
            'field_positions.*.x'        => 'required|numeric|between:0,100',
            'field_positions.*.y'        => 'required|numeric|between:0,100',
            'field_positions.*.font_pct' => 'required|numeric|between:0.5,20',
            'field_positions.*.color'    => 'nullable|string|max:9',
            'field_positions.*.align'    => 'nullable|string|in:right,center,left',
            'field_positions.*.font'     => 'nullable|string|in:amiri,tajawal,cairo',
        ], [
            'cover_color.max'   => 'لون الغلاف يجب ألا يتجاوز 9 أحرف',
            'cover_image.image' => 'يجب أن يكون ملف صورة صالحًا',
            'cover_image.max'   => 'حجم صورة الغلاف يجب ألا يتجاوز 4 ميجابايت',
            'inner_image.image' => 'يجب أن يكون ملف صورة صالحًا',
            'inner_image.max'   => 'حجم الصورة الداخلية يجب ألا يتجاوز 6 ميجابايت',
            'badge_image.image' => 'يجب أن يكون ملف صورة صالحًا',
            'badge_image.max'   => 'حجم صورة البادج يجب ألا يتجاوز 4 ميجابايت',
        ]);

        $design = PassportDesign::firstOrNew([
            'journey_id'  => $journey->id,
            'category_id' => $category->id,
        ]);

        $design->fill([
            'cover_color' => $data['cover_color'] ?? $design->cover_color,
        ]);

        foreach (['cover' => 'cover_image', 'inner' => 'inner_image', 'badge' => 'badge_image'] as $which => $input) {
            if ($request->hasFile($input)) {
                $col = "{$which}_image_path";
                $this->deleteIfExists($design->{$col});
                $design->{$col} = $request->file($input)
                    ->store("passports/designs/{$journey->id}/{$category->id}", 'public');
            }
        }

        if (array_key_exists('field_positions', $data)) {
            $design->field_positions = $data['field_positions'] ?? [];
        }

        $design->save();

        return $this->successResponse([
            'id'              => $design->id,
            'cover_color'     => $design->cover_color,
            'cover_image_url' => $design->cover_image_url,
            'inner_image_url' => $design->inner_image_url,
            'badge_image_url' => $design->badge_image_url,
            'field_positions' => $design->field_positions ?? [],
        ], 'تم حفظ تصميم المجال');
    }

    public function destroyImage(Request $request, Journey $journey, Category $category, string $which): JsonResponse
    {
        $map = ['cover' => 'cover_image_path', 'inner' => 'inner_image_path', 'badge' => 'badge_image_path'];
        abort_unless(array_key_exists($which, $map), 422);

        $design = PassportDesign::where('journey_id', $journey->id)
            ->where('category_id', $category->id)
            ->first();
        if (!$design) {
            return $this->successResponse(null, 'لا يوجد تصميم لهذا المجال');
        }

        $col = $map[$which];
        $this->deleteIfExists($design->{$col});
        $design->{$col} = null;
        $design->save();

        return $this->successResponse(null, 'تم حذف الصورة');
    }

    /**
     * Render a real sample passport PDF for the current design using the same
     * mPDF blade + fonts students get — without persisting a PassportRecord.
     * This is the authoritative WYSIWYG check for the admin designer.
     */
    public function preview(Request $request, Journey $journey, Category $category): Response
    {
        $data = $request->validate([
            'student_name' => 'nullable|string|max:255',
            'domain'       => 'nullable|string|max:255',
            'school'       => 'nullable|string|max:255',
            'city'         => 'nullable|string|max:255',
            'role'         => 'nullable|string|max:255',
            'future_path'  => 'nullable|string|max:255',
            'total_score'  => 'nullable|integer',
        ]);

        $design = PassportDesign::where('journey_id', $journey->id)
            ->where('category_id', $category->id)
            ->first();

        abort_if(!$design, 404, 'لا يوجد تصميم لهذا المجال');

        $record = new PassportRecord([
            'uuid'        => 'PREVIEW',
            'category_id' => $category->id,
            'total_score' => $data['total_score'] ?? null,
            'fields_json' => [
                'student_name' => $data['student_name'] ?? '',
                'domain'       => $data['domain'] ?? $category->name_ar,
                'school'       => $data['school'] ?? '',
                'city'         => $data['city'] ?? '',
                'role'         => $data['role'] ?? 'مؤثر مهاري',
                'future_path'  => $data['future_path'] ?? '',
            ],
        ]);
        $record->issued_at = now();
        $record->setRelation('category', $category);

        $bytes = app(PassportPdfService::class)->render($record, $design);

        return response($bytes, 200, [
            'Content-Type'        => 'application/pdf',
            'Content-Disposition' => 'inline; filename="passport-sample.pdf"',
        ]);
    }

    private function deleteIfExists(?string $path): void
    {
        if ($path) {
            Storage::disk('public')->delete($path);
        }
    }
}
