<?php

namespace App\Domain\Journey;

use App\Models\Activity;
use App\Models\ActivityVisualLayout;
use App\Models\Category;
use Illuminate\Validation\ValidationException;

class ActivityVisualLayoutValidator
{
    private const ELEMENT_TYPES = [
        'textarea',
        'text_input',
        'select',
        'checkbox',
        'radio_group',
        'assessment_action',
        'attendance_status',
        'static_label',
    ];

    private const IMAGE_FITS = ['contain', 'cover'];
    private const PENDING_EFFECTS = ['none', 'grayscale'];
    private const TEXT_ALIGNS = ['right', 'center', 'left'];
    private const STATE_ENUMS = [
        'not_started',
        'in_progress',
        'submitted',
        'approved',
        'locked',
        'attendance_pending',
        'attendance_registered',
        'assessment_not_started',
        'assessment_in_progress',
        'assessment_completed',
    ];
    private const STYLE_KEYS = [
        'color',
        'background_color',
        'border_color',
        'opacity',
        'font_weight',
        'radius',
    ];
    private const INPUT_TYPES = ['textarea', 'text_input', 'select', 'checkbox', 'radio_group'];

    /**
     * @param  array<string, mixed>  $layout
     * @return array<string, mixed>
     */
    public function validate(Activity $activity, array $layout): array
    {
        $errors = [];

        $this->validateRoot($layout, $errors);
        $elements = $layout['elements'] ?? [];
        if (is_array($elements)) {
            $this->validateElements($activity, $elements, $errors);
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        return [
            'schema_version' => (int) $layout['schema_version'],
            'aspect_ratio' => isset($layout['aspect_ratio']) ? (float) $layout['aspect_ratio'] : null,
            'image_fit' => $layout['image_fit'] ?? 'contain',
            'pending_effect' => $layout['pending_effect'] ?? 'none',
            'overlay_opacity' => isset($layout['overlay_opacity']) ? (int) $layout['overlay_opacity'] : 0,
            'elements_json' => array_values($elements),
            'settings_json' => is_array($layout['settings'] ?? null) ? $layout['settings'] : [],
        ];
    }

    /** @param array<string, mixed> $layout */
    private function validateRoot(array $layout, array &$errors): void
    {
        $jsonBytes = strlen(json_encode($layout, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '');
        if ($jsonBytes > ActivityVisualLayout::MAX_JSON_BYTES) {
            $errors['layout'][] = 'The visual layout JSON is too large.';
        }

        if (($layout['schema_version'] ?? null) !== ActivityVisualLayout::SCHEMA_VERSION) {
            $errors['schema_version'][] = 'Unsupported visual layout schema version.';
        }

        if (isset($layout['aspect_ratio']) && (! is_numeric($layout['aspect_ratio']) || (float) $layout['aspect_ratio'] <= 0)) {
            $errors['aspect_ratio'][] = 'The aspect ratio must be greater than zero.';
        }

        if (isset($layout['image_fit']) && ! in_array($layout['image_fit'], self::IMAGE_FITS, true)) {
            $errors['image_fit'][] = 'The image fit is not supported.';
        }

        if (isset($layout['pending_effect']) && ! in_array($layout['pending_effect'], self::PENDING_EFFECTS, true)) {
            $errors['pending_effect'][] = 'The pending effect is not supported.';
        }

        if (isset($layout['overlay_opacity']) && (! is_numeric($layout['overlay_opacity']) || (int) $layout['overlay_opacity'] < 0 || (int) $layout['overlay_opacity'] > 100)) {
            $errors['overlay_opacity'][] = 'The overlay opacity must be between 0 and 100.';
        }

        if (! is_array($layout['elements'] ?? null)) {
            $errors['elements'][] = 'The elements field must be an array.';
        } elseif (count($layout['elements']) > ActivityVisualLayout::MAX_ELEMENTS) {
            $errors['elements'][] = 'The visual layout has too many elements.';
        }

        if (isset($layout['settings']) && ! is_array($layout['settings'])) {
            $errors['settings'][] = 'The settings field must be an object.';
        }

        $this->rejectUnsafeStrings($layout, 'layout', $errors);
    }

    /** @param array<int, mixed> $elements */
    private function validateElements(Activity $activity, array $elements, array &$errors): void
    {
        $ids = [];
        // Two inputs bound to the same field mirror each other's value while another
        // field is left with no input at all, so the student can never complete the
        // sheet. Track the first element per binding and reject any repeat.
        $bindingFirstIndex = [];

        foreach ($elements as $index => $element) {
            $path = "elements.$index";
            if (! is_array($element)) {
                $errors[$path][] = 'Each visual element must be an object.';
                continue;
            }

            $id = $element['id'] ?? null;
            if (! is_string($id) || $id === '' || strlen($id) > 80 || ! preg_match('/^[A-Za-z0-9_-]+$/', $id)) {
                $errors["$path.id"][] = 'Element id must be a stable alpha-numeric identifier.';
            } elseif (isset($ids[$id])) {
                $errors["$path.id"][] = 'Element ids must be unique inside a layout.';
            } else {
                $ids[$id] = true;
            }

            $type = $element['type'] ?? null;
            if (! is_string($type) || ! in_array($type, self::ELEMENT_TYPES, true)) {
                $errors["$path.type"][] = 'Element type is not supported.';
                continue;
            }

            if (isset($element['page_key']) && (! is_string($element['page_key']) || strlen($element['page_key']) > 80 || ! preg_match('/^[A-Za-z0-9_-]+$/', $element['page_key']))) {
                $errors["$path.page_key"][] = 'Page key must be a stable alpha-numeric identifier.';
            }

            $this->validateBox($element, $path, $errors);
            $this->validateElementOptions($element, $type, $path, $errors);
            $this->validateStateRules($element['visible_when'] ?? null, "$path.visible_when", $errors);
            $this->validateStateRules($element['readonly_when'] ?? null, "$path.readonly_when", $errors);
            $this->validateStyle($element['style'] ?? null, "$path.style", $errors);
            $this->validateBinding($activity, $element, $type, "$path.binding", $errors);

            $binding = $element['binding'] ?? null;
            if (in_array($type, self::INPUT_TYPES, true) && is_array($binding) && $binding !== []) {
                ksort($binding);
                $bindingKey = json_encode($binding, JSON_UNESCAPED_UNICODE) ?: '';
                if (isset($bindingFirstIndex[$bindingKey])) {
                    $errors["$path.binding"][] = 'Each field may only be bound to a single input element.';
                    $errors['elements.'.$bindingFirstIndex[$bindingKey].'.binding'][] = 'Each field may only be bound to a single input element.';
                } else {
                    $bindingFirstIndex[$bindingKey] = $index;
                }
            }
        }
    }

    /** @param array<string, mixed> $element */
    private function validateBox(array $element, string $path, array &$errors): void
    {
        foreach (['x', 'y', 'width', 'height'] as $field) {
            if (! isset($element[$field]) || ! is_numeric($element[$field])) {
                $errors["$path.$field"][] = 'Coordinate fields are required numeric percentages.';
                continue;
            }
            $value = (float) $element[$field];
            if ($value < 0 || $value > 100) {
                $errors["$path.$field"][] = 'Coordinate percentages must be between 0 and 100.';
            }
            if (in_array($field, ['width', 'height'], true) && $value <= 0) {
                $errors["$path.$field"][] = 'Width and height must be greater than zero.';
            }
        }

        if (
            is_numeric($element['x'] ?? null)
            && is_numeric($element['width'] ?? null)
            && ((float) $element['x'] + (float) $element['width']) > 100
        ) {
            $errors["$path.width"][] = 'The element rectangle must remain inside the canvas.';
        }

        if (
            is_numeric($element['y'] ?? null)
            && is_numeric($element['height'] ?? null)
            && ((float) $element['y'] + (float) $element['height']) > 100
        ) {
            $errors["$path.height"][] = 'The element rectangle must remain inside the canvas.';
        }

        if (isset($element['z_index']) && (! is_numeric($element['z_index']) || (int) $element['z_index'] < 0 || (int) $element['z_index'] > 1000)) {
            $errors["$path.z_index"][] = 'The z-index must be between 0 and 1000.';
        }
    }

    /** @param array<string, mixed> $element */
    private function validateElementOptions(array $element, string $type, string $path, array &$errors): void
    {
        if (isset($element['text_align']) && ! in_array($element['text_align'], self::TEXT_ALIGNS, true)) {
            $errors["$path.text_align"][] = 'Text alignment is not supported.';
        }

        if (isset($element['font_size']) && (! is_numeric($element['font_size']) || (float) $element['font_size'] < 8 || (float) $element['font_size'] > 72)) {
            $errors["$path.font_size"][] = 'Font size must be between 8 and 72.';
        }

        foreach (['placeholder_ar', 'accessible_label_ar'] as $field) {
            if (isset($element[$field]) && (! is_string($element[$field]) || strlen($element[$field]) > 255)) {
                $errors["$path.$field"][] = 'This text field must be a string under 255 characters.';
            }
        }

        foreach (['min_length', 'max_length'] as $field) {
            if (isset($element[$field]) && (! is_numeric($element[$field]) || (int) $element[$field] < 0 || (int) $element[$field] > 50000)) {
                $errors["$path.$field"][] = 'Length limits must be between 0 and 50000.';
            }
        }

        if (isset($element['min_length'], $element['max_length']) && (int) $element['min_length'] > (int) $element['max_length']) {
            $errors["$path.min_length"][] = 'The minimum length cannot exceed the maximum length.';
        }

        if (in_array($type, ['select', 'radio_group'], true)) {
            $options = $element['options'] ?? null;
            if (! is_array($options) || count($options) < 1 || count($options) > 20) {
                $errors["$path.options"][] = 'Select and radio elements require 1 to 20 options.';
                return;
            }

            foreach ($options as $optionIndex => $option) {
                if (! is_array($option)) {
                    $errors["$path.options.$optionIndex"][] = 'Each option must be an object.';
                    continue;
                }
                foreach (['value', 'label_ar'] as $field) {
                    if (! is_string($option[$field] ?? null) || $option[$field] === '' || strlen($option[$field]) > 120) {
                        $errors["$path.options.$optionIndex.$field"][] = 'Option value and Arabic label are required.';
                    }
                }
            }
        }
    }

    private function validateBinding(Activity $activity, array $element, string $type, string $path, array &$errors): void
    {
        $binding = $element['binding'] ?? null;

        if ($type === 'static_label') {
            if ($binding !== null) {
                $errors[$path][] = 'Static labels must not have content bindings.';
            }
            return;
        }

        if (! is_array($binding)) {
            $errors[$path][] = 'This element requires a binding object.';
            return;
        }

        $kind = $binding['kind'] ?? null;

        if ($type === 'attendance_status') {
            if (! in_array($activity->type, ['attendance', 'attendance_workshop'], true) || $kind !== 'attendance_status' || count($binding) !== 1) {
                $errors[$path][] = 'Attendance status elements may only bind to attendance_status on attendance activities.';
            }
            return;
        }

        if ($type === 'assessment_action') {
            if (! in_array($activity->type, ['assessment', 'assessment_pre', 'assessment_post'], true) || $kind !== 'assessment_action' || count($binding) !== 1) {
                $errors[$path][] = 'Assessment action elements may only bind to assessment_action on assessment activities.';
            }
            return;
        }

        if (! in_array($type, self::INPUT_TYPES, true)) {
            $errors[$path][] = 'This element type does not support content bindings.';
            return;
        }

        if ($kind === 'content') {
            $field = $binding['field'] ?? null;
            if (! in_array($activity->type, ['reflection', 'reflection_ambassador', 'reflection_space'], true) || $field !== 'text') {
                $errors[$path][] = 'This content binding is not valid for the activity type.';
            }
            return;
        }

        if ($kind === 'guided_reading_response') {
            $this->validateGuidedReadingBinding($activity, $binding, $path, $errors);
            return;
        }

        if ($kind === 'community_forum_expectations') {
            if ($activity->type !== 'community_forum' || count($binding) !== 1) {
                $errors[$path][] = 'Community expectations bindings are only valid on community_forum activities.';
            }
            return;
        }

        if ($kind === 'community_forum_category_field') {
            $this->validateCommunityForumBinding($activity, $binding, $path, $errors);
            return;
        }

        if ($kind === 'knowledge_map_field') {
            $field = $binding['field'] ?? null;
            if ($activity->type !== 'knowledge_map' || ! in_array($type, ['textarea', 'text_input'], true) || ! in_array($field, ['expectations', 'definition_and_goal', 'governing_principles', 'mature_behaviors', 'improvement_after_applying'], true)) {
                $errors[$path][] = 'Knowledge-map field bindings are only valid on knowledge_map activities.';
            }
            return;
        }

        if (in_array($kind, ['knowledge_map_skill', 'knowledge_map_related_value', 'knowledge_map_applied_context'], true)) {
            if ($activity->type !== 'knowledge_map' || count($binding) !== 1 || $type !== 'select') {
                $errors[$path][] = 'Knowledge-map dropdown bindings are only valid on knowledge_map select elements.';
            }
            return;
        }

        if ($kind === 'compass_categories') {
            $field = $binding['field'] ?? null;
            if ($activity->type !== 'compass' || $type !== 'checkbox' || $field !== 'top_performing_categories') {
                $errors[$path][] = 'Compass category bindings are only valid on compass checkbox elements.';
            }
            return;
        }

        if ($kind === 'compass_skills') {
            $field = $binding['field'] ?? null;
            if ($activity->type !== 'compass' || $type !== 'checkbox' || ! in_array($field, ['skills_drawn_to', 'skills_actually_applied', 'skills_with_impact'], true)) {
                $errors[$path][] = 'Compass skill bindings are only valid on compass checkbox elements.';
            }
            return;
        }

        if (in_array($kind, ['compass_chosen_category', 'compass_path', 'compass_role'], true)) {
            if ($activity->type !== 'compass' || count($binding) !== 1 || ! in_array($type, ['select', 'radio_group'], true)) {
                $errors[$path][] = 'Compass choice bindings are only valid on compass select or radio elements.';
            }
            if (in_array($kind, ['compass_path', 'compass_role'], true) && $type !== 'select') {
                $errors[$path][] = 'Compass path and role bindings must use select elements.';
            }
            return;
        }

        $errors[$path][] = 'Binding kind is not supported.';
    }

    /** @param array<string, mixed> $binding */
    private function validateGuidedReadingBinding(Activity $activity, array $binding, string $path, array &$errors): void
    {
        if ($activity->type !== 'guided_reading') {
            $errors[$path][] = 'Guided-reading bindings are only valid on guided_reading activities.';
            return;
        }

        $field = $binding['field'] ?? null;
        if (! in_array($field, ['reflection', 'questions'], true)) {
            $errors["$path.field"][] = 'Guided-reading binding field must be reflection or questions.';
        }

        $categoryId = $binding['category_id'] ?? null;
        if (! is_numeric($categoryId) || (int) $categoryId < 1) {
            $errors["$path.category_id"][] = 'Guided-reading bindings require a stable category id.';
            return;
        }

        $configuredIds = collect($activity->config_json['prompts'] ?? [])
            ->pluck('category_id')
            ->map(fn ($id) => (int) $id)
            ->filter()
            ->values();

        if ($configuredIds->isNotEmpty() && ! $configuredIds->contains((int) $categoryId)) {
            $errors["$path.category_id"][] = 'The guided-reading category is not configured for this activity.';
            return;
        }

        if ($configuredIds->isEmpty() && ! Category::whereKey((int) $categoryId)->exists()) {
            $errors["$path.category_id"][] = 'The guided-reading category does not exist.';
        }
    }

    /** @param array<string, mixed> $binding */
    private function validateCommunityForumBinding(Activity $activity, array $binding, string $path, array &$errors): void
    {
        if ($activity->type !== 'community_forum') {
            $errors[$path][] = 'Community-forum bindings are only valid on community_forum activities.';
            return;
        }

        $field = $binding['field'] ?? null;
        if (! in_array($field, ['description', 'uses_in_practical_and_daily_life', 'impact_on_individual_society'], true)) {
            $errors["$path.field"][] = 'Community-forum binding field is not supported.';
        }

        $categoryId = $binding['category_id'] ?? null;
        if (! is_numeric($categoryId) || (int) $categoryId < 1) {
            $errors["$path.category_id"][] = 'Community-forum bindings require a stable category id.';
            return;
        }

        if (! Category::whereKey((int) $categoryId)->exists()) {
            $errors["$path.category_id"][] = 'The community-forum category does not exist.';
        }
    }

    private function validateStateRules(mixed $rules, string $path, array &$errors): void
    {
        if ($rules === null) {
            return;
        }

        if (! is_array($rules)) {
            $errors[$path][] = 'State rules must be an array.';
            return;
        }

        foreach ($rules as $index => $state) {
            if (! is_string($state) || ! in_array($state, self::STATE_ENUMS, true)) {
                $errors["$path.$index"][] = 'State rule is not supported.';
            }
        }
    }

    private function validateStyle(mixed $style, string $path, array &$errors): void
    {
        if ($style === null) {
            return;
        }

        if (! is_array($style)) {
            $errors[$path][] = 'Style must be an object.';
            return;
        }

        foreach ($style as $key => $value) {
            if (! in_array($key, self::STYLE_KEYS, true)) {
                $errors["$path.$key"][] = 'Style key is not supported.';
                continue;
            }

            if (is_string($value) && ! preg_match('/^#[0-9A-Fa-f]{3,8}$|^[A-Za-z0-9_. -]{1,40}$/', $value)) {
                $errors["$path.$key"][] = 'Style value is not supported.';
            }

            if (! is_string($value) && ! is_numeric($value) && ! is_bool($value) && $value !== null) {
                $errors["$path.$key"][] = 'Style values must be scalar.';
            }
        }
    }

    private function rejectUnsafeStrings(mixed $value, string $path, array &$errors): void
    {
        if (is_string($value)) {
            if (preg_match('/<\s*\/?\s*(script|iframe|object|embed|style|link)\b/i', $value)
                || preg_match('/javascript\s*:/i', $value)
                || preg_match('/\bon[a-z]+\s*=/i', $value)
            ) {
                $errors[$path][] = 'HTML or executable JavaScript is not allowed in visual layouts.';
            }
            return;
        }

        if (! is_array($value)) {
            return;
        }

        foreach ($value as $key => $child) {
            $this->rejectUnsafeStrings($child, $path.'.'.$key, $errors);
        }
    }
}
