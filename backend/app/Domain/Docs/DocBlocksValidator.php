<?php

namespace App\Domain\Docs;

use App\Models\Doc;
use Illuminate\Validation\ValidationException;

/**
 * Validates and normalises a document's block array.
 *
 * Modelled on App\Domain\Journey\ActivityVisualLayoutValidator: hard size caps,
 * an allow-list of block types, and unknown keys dropped rather than persisted.
 *
 * Rich text is markdown and is rendered by react-markdown without rehype-raw,
 * so embedded HTML is inert on the client. The unsafe-string sweep below is
 * defence in depth for the day someone renders a block somewhere else.
 */
class DocBlocksValidator
{
    public const TYPES = ['rich_text', 'image', 'video', 'callout'];

    private const CALLOUT_VARIANTS = ['info', 'tip', 'warning'];

    private const IMAGE_SIZES = ['full', 'wide', 'narrow'];

    private const MAX_MARKDOWN = 20000;

    private const MAX_SHORT_TEXT = 255;

    /** @return array<int, array<string, mixed>> */
    public function validate(mixed $blocks): array
    {
        $errors = [];

        if ($blocks === null) {
            return [];
        }

        if (! is_array($blocks)) {
            throw ValidationException::withMessages([
                'blocks' => ['محتوى المستند يجب أن يكون قائمة من البلوكات.'],
            ]);
        }

        if (count($blocks) > Doc::MAX_BLOCKS) {
            $errors['blocks'][] = 'عدد البلوكات يتجاوز الحد المسموح ('.Doc::MAX_BLOCKS.').';
        }

        $encoded = json_encode($blocks, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES) ?: '';
        if (strlen($encoded) > Doc::MAX_JSON_BYTES) {
            $errors['blocks'][] = 'حجم محتوى المستند كبير جدًا.';
        }

        $this->rejectUnsafeStrings($blocks, 'blocks', $errors);

        $normalised = [];
        $seenIds = [];

        foreach (array_values($blocks) as $index => $block) {
            $path = "blocks.$index";

            if (! is_array($block)) {
                $errors[$path][] = 'كل بلوك يجب أن يكون كائنًا.';

                continue;
            }

            $id = $block['id'] ?? null;
            if (! is_string($id) || $id === '' || strlen($id) > 80 || ! preg_match('/^[A-Za-z0-9_-]+$/', $id)) {
                $errors["$path.id"][] = 'معرّف البلوك غير صالح.';
                $id = null;
            } elseif (isset($seenIds[$id])) {
                $errors["$path.id"][] = 'معرّفات البلوكات يجب أن تكون فريدة.';
                $id = null;
            } else {
                $seenIds[$id] = true;
            }

            $type = $block['type'] ?? null;
            if (! is_string($type) || ! in_array($type, self::TYPES, true)) {
                $errors["$path.type"][] = 'نوع البلوك غير مدعوم.';

                continue;
            }

            if ($id === null) {
                continue;
            }

            $clean = match ($type) {
                'rich_text' => $this->normaliseRichText($block, $path, $errors),
                'callout' => $this->normaliseCallout($block, $path, $errors),
                'image' => $this->normaliseImage($block, $path, $errors),
                'video' => $this->normaliseVideo($block, $path, $errors),
            };

            if ($clean !== null) {
                $normalised[] = array_merge(['id' => $id, 'type' => $type], $clean);
            }
        }

        if ($errors) {
            throw ValidationException::withMessages($errors);
        }

        return $normalised;
    }

    /** @return array<string, mixed>|null */
    private function normaliseRichText(array $block, string $path, array &$errors): ?array
    {
        $markdown = $block['markdown'] ?? '';

        if (! is_string($markdown)) {
            $errors["$path.markdown"][] = 'النص يجب أن يكون نصًا.';

            return null;
        }

        if (mb_strlen($markdown) > self::MAX_MARKDOWN) {
            $errors["$path.markdown"][] = 'النص أطول من الحد المسموح.';

            return null;
        }

        return ['markdown' => $markdown];
    }

    /** @return array<string, mixed>|null */
    private function normaliseCallout(array $block, string $path, array &$errors): ?array
    {
        $text = $this->normaliseRichText($block, $path, $errors);

        if ($text === null) {
            return null;
        }

        $variant = $block['variant'] ?? 'info';
        if (! is_string($variant) || ! in_array($variant, self::CALLOUT_VARIANTS, true)) {
            $errors["$path.variant"][] = 'نوع التنبيه غير مدعوم.';

            return null;
        }

        return ['variant' => $variant, 'markdown' => $text['markdown']];
    }

    /** @return array<string, mixed>|null */
    private function normaliseImage(array $block, string $path, array &$errors): ?array
    {
        $url = $block['url'] ?? null;

        if (! $this->isSafeUrl($url)) {
            $errors["$path.url"][] = 'رابط الصورة غير صالح.';

            return null;
        }

        $size = $block['size'] ?? 'full';
        if (! is_string($size) || ! in_array($size, self::IMAGE_SIZES, true)) {
            $errors["$path.size"][] = 'مقاس الصورة غير مدعوم.';

            return null;
        }

        return [
            'url' => $url,
            'alt' => $this->shortText($block['alt'] ?? null, "$path.alt", $errors),
            'caption' => $this->shortText($block['caption'] ?? null, "$path.caption", $errors),
            'size' => $size,
        ];
    }

    /** @return array<string, mixed>|null */
    private function normaliseVideo(array $block, string $path, array &$errors): ?array
    {
        $url = $block['url'] ?? null;

        if (! is_string($url) || $url === '' || ! preg_match('#^https?://#i', $url)) {
            $errors["$path.url"][] = 'رابط الفيديو يجب أن يبدأ بـ http أو https.';

            return null;
        }

        $embed = self::resolveEmbed($url);

        if ($embed === null) {
            $errors["$path.url"][] = 'رابط الفيديو يجب أن يكون من يوتيوب أو Vimeo.';

            return null;
        }

        return [
            'provider' => $embed['provider'],
            'url' => $url,
            'embed_id' => $embed['embed_id'],
            'caption' => $this->shortText($block['caption'] ?? null, "$path.caption", $errors),
        ];
    }

    /**
     * Derive the provider and embed id from a video URL.
     *
     * The YouTube patterns mirror App\Models\SupportingResource::getYoutubeEmbedIdAttribute(),
     * which already handles the three URL shapes the platform sees in the wild;
     * `shorts` and Vimeo are added here.
     *
     * @return array{provider: string, embed_id: string}|null
     */
    public static function resolveEmbed(string $url): ?array
    {
        $youtube = [
            '#youtube\.com/watch\?(?:.*&)?v=([\w-]+)#i',
            '#youtu\.be/([\w-]+)#i',
            '#youtube\.com/embed/([\w-]+)#i',
            '#youtube\.com/shorts/([\w-]+)#i',
        ];

        foreach ($youtube as $pattern) {
            if (preg_match($pattern, $url, $matches)) {
                return ['provider' => 'youtube', 'embed_id' => $matches[1]];
            }
        }

        $vimeo = [
            '#vimeo\.com/video/(\d+)#i',
            '#vimeo\.com/(\d+)#i',
        ];

        foreach ($vimeo as $pattern) {
            if (preg_match($pattern, $url, $matches)) {
                return ['provider' => 'vimeo', 'embed_id' => $matches[1]];
            }
        }

        return null;
    }

    /**
     * Images are either an absolute http(s) URL or a site-relative path.
     *
     * Seeded screenshots live at /docs-media/..., admin uploads come back as
     * /storage/... — both are relative. Protocol-relative (//host) is refused
     * so a document cannot silently pull from an arbitrary origin.
     */
    private function isSafeUrl(mixed $url): bool
    {
        if (! is_string($url) || $url === '' || strlen($url) > 2048) {
            return false;
        }

        if (str_starts_with($url, '//')) {
            return false;
        }

        return str_starts_with($url, '/') || preg_match('#^https?://#i', $url) === 1;
    }

    private function shortText(mixed $value, string $path, array &$errors): ?string
    {
        if ($value === null || $value === '') {
            return null;
        }

        if (! is_string($value) || mb_strlen($value) > self::MAX_SHORT_TEXT) {
            $errors[$path][] = 'هذا الحقل يجب أن يكون نصًا قصيرًا.';

            return null;
        }

        return $value;
    }

    private function rejectUnsafeStrings(mixed $value, string $path, array &$errors): void
    {
        if (is_string($value)) {
            if (preg_match('/<\s*\/?\s*(script|iframe|object|embed|style|link)\b/i', $value)
                || preg_match('/javascript\s*:/i', $value)
                || preg_match('/\bon[a-z]+\s*=/i', $value)
            ) {
                $errors[$path][] = 'لا يُسمح بوسوم HTML أو أكواد JavaScript داخل المستند.';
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
