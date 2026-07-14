<?php

namespace App\Http\Controllers\Api\Admin;

use App\Http\Controllers\Controller;
use App\Http\Traits\ApiResponse;
use App\Models\Category;
use App\Models\Journey;
use App\Models\PassportDesign;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class PassportDesignController extends Controller
{
    use ApiResponse;

    /**
     * List all categories with their (optional) design for this journey.
     * Categories returned are the four assessment categories (id 1..4) — the same set
     * the assessment seeder plants and the passport top-category resolver relies on.
     */
    public function index(Journey $journey): JsonResponse
    {
        $categories = Category::query()
            ->where('assessment_id', 1)
            ->orderBy('order')
            ->get(['id', 'name_ar', 'name_en']);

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
                    'id'                  => $design->id,
                    'cover_color'         => $design->cover_color,
                    'cover_image_url'     => $design->cover_image_url,
                    'badge_image_url'     => $design->badge_image_url,
                    'default_future_path' => $design->default_future_path,
                    'default_role'        => $design->default_role,
                    'subtitle_ar'         => $design->subtitle_ar,
                ] : null,
            ];
        })->values();

        return $this->successResponse($payload);
    }

    public function upsert(Request $request, Journey $journey, Category $category): JsonResponse
    {
        $data = $request->validate([
            'cover_color'         => 'nullable|string|max:9',
            'default_future_path' => 'nullable|string|max:255',
            'default_role'        => 'nullable|string|max:255',
            'subtitle_ar'         => 'nullable|string|max:255',
            'cover_image'         => 'nullable|image|max:4096',
            'badge_image'         => 'nullable|image|max:4096',
        ], [
            'cover_color.max' => 'لون الغلاف يجب ألا يتجاوز 9 أحرف',
            'cover_image.image' => 'يجب أن يكون ملف صورة صالحًا',
            'cover_image.max' => 'حجم صورة الغلاف يجب ألا يتجاوز 4 ميجابايت',
            'badge_image.image' => 'يجب أن يكون ملف صورة صالحًا',
            'badge_image.max' => 'حجم صورة البادج يجب ألا يتجاوز 4 ميجابايت',
        ]);

        $design = PassportDesign::firstOrNew([
            'journey_id'  => $journey->id,
            'category_id' => $category->id,
        ]);

        $design->fill([
            'cover_color'         => $data['cover_color']         ?? $design->cover_color,
            'default_future_path' => $data['default_future_path'] ?? $design->default_future_path,
            'default_role'        => $data['default_role']        ?? $design->default_role,
            'subtitle_ar'         => $data['subtitle_ar']         ?? $design->subtitle_ar,
        ]);

        if ($request->hasFile('cover_image')) {
            $this->deleteIfExists($design->cover_image_path);
            $design->cover_image_path = $request->file('cover_image')
                ->store("passports/designs/{$journey->id}/{$category->id}", 'public');
        }
        if ($request->hasFile('badge_image')) {
            $this->deleteIfExists($design->badge_image_path);
            $design->badge_image_path = $request->file('badge_image')
                ->store("passports/designs/{$journey->id}/{$category->id}", 'public');
        }

        $design->save();

        return $this->successResponse([
            'id'                  => $design->id,
            'cover_color'         => $design->cover_color,
            'cover_image_url'     => $design->cover_image_url,
            'badge_image_url'     => $design->badge_image_url,
            'default_future_path' => $design->default_future_path,
            'default_role'        => $design->default_role,
            'subtitle_ar'         => $design->subtitle_ar,
        ], 'تم حفظ تصميم المجال');
    }

    public function destroyImage(Request $request, Journey $journey, Category $category, string $which): JsonResponse
    {
        abort_unless(in_array($which, ['cover', 'badge'], true), 422);
        $design = PassportDesign::where('journey_id', $journey->id)
            ->where('category_id', $category->id)
            ->first();
        if (!$design) {
            return $this->successResponse(null, 'لا يوجد تصميم لهذا المجال');
        }
        $col = $which === 'cover' ? 'cover_image_path' : 'badge_image_path';
        $this->deleteIfExists($design->{$col});
        $design->{$col} = null;
        $design->save();
        return $this->successResponse(null, 'تم حذف الصورة');
    }

    private function deleteIfExists(?string $path): void
    {
        if ($path) {
            Storage::disk('public')->delete($path);
        }
    }
}