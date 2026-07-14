export type ResourceType =
  | 'video_youtube'
  | 'podcast'
  | 'image'
  | 'pdf'
  | 'article'
  | 'study'
  | 'link';

export const RESOURCE_TYPE_LABELS: Record<ResourceType, string> = {
  video_youtube: 'فيديو يوتيوب',
  podcast:       'بودكاست',
  image:         'صور',
  pdf:           'ملف PDF',
  article:       'مقال',
  study:         'دراسة',
  link:          'رابط خارجي',
};

export interface SupportingResourceFile {
  id: number;
  file_url: string;
  caption_ar?: string | null;
  order: number;
}

export interface SupportingResource {
  id: number;
  title_ar: string;
  title_en?: string | null;
  type: ResourceType;
  description_ar?: string | null;
  url?: string | null;
  file_url?: string | null;
  body_markdown?: string | null;
  youtube_embed_id?: string | null;
  is_podcast_external?: boolean;
  order: number;
  is_published: boolean;
  files: SupportingResourceFile[];
}