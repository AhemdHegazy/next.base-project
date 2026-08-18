export type ResourceType =
  | 'video_youtube'
  | 'podcast'
  | 'image'
  | 'pdf'
  | 'article'
  | 'study'
  | 'link'
  | 'journey_workshop';

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  video_youtube:    'فيديو يوتيوب',
  podcast:          'بودكاست',
  image:            'صور',
  pdf:              'ملف PDF',
  article:          'مقال',
  study:            'دراسة',
  link:             'رابط خارجي',
  journey_workshop: 'حضور ورشة الرحلة',
};

/** Dual-source picker for journey_workshop (and podcast): exactly one of link or file. */
export type ContentSource = 'link' | 'file';

export interface SupportingResourceFile {
  id: number;
  file_url: string;
  caption_ar?: string | null;
  order: number;
}

/**
 * The skill domain (مجال) an enrichment item is filed under. Optional — items with
 * no domain are browsed under the "عام" folder tab.
 */
export interface ResourceCategory {
  id: number;
  name_ar: string;
  name_en?: string | null;
  color?: string | null;
}

/** How the student page should render a podcast — decided server-side, see SupportingResource.php. */
export type PodcastKind = 'file' | 'audio_url' | 'embed' | 'link';

/** Which source the admin picked for a podcast. Mirrors the backend's `podcast_source` input. */
export type PodcastSource = 'link' | 'file';

/** What POST /admin/supporting-resources/upload-audio returns for a staged upload. */
export interface UploadedAudio {
  path: string;
  url: string;
  name: string;
  size: number;
}

export interface SupportingResource {
  id: number;
  title_ar: string;
  title_en?: string | null;
  type: ResourceType;
  category_id?: number | null;
  category?: ResourceCategory | null;
  description_ar?: string | null;
  url?: string | null;
  file_url?: string | null;
  body_markdown?: string | null;
  youtube_embed_id?: string | null;
  is_podcast_external?: boolean;
  podcast_kind?: PodcastKind | null;
  podcast_embed_url?: string | null;
  order: number;
  is_published: boolean;
  visible_to_students?: boolean;
  visible_to_teachers?: boolean;
  files: SupportingResourceFile[];
}