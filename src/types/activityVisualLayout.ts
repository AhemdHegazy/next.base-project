export type VisualElementType =
  | 'textarea'
  | 'text_input'
  | 'select'
  | 'checkbox'
  | 'radio_group'
  | 'assessment_action'
  | 'attendance_status'
  | 'static_label';

export type VisualLayoutState =
  | 'not_started'
  | 'in_progress'
  | 'submitted'
  | 'approved'
  | 'attendance_pending'
  | 'attendance_registered'
  | 'assessment_not_started'
  | 'assessment_in_progress'
  | 'assessment_completed';

export type VisualBinding =
  | { kind: 'content'; field: 'text' }
  | { kind: 'guided_reading_response'; category_id: number; field: 'reflection' | 'questions' }
  | { kind: 'community_forum_expectations' }
  | {
      kind: 'community_forum_category_field';
      category_id: number;
      field: 'description' | 'uses_in_practical_and_daily_life' | 'impact_on_individual_society';
    }
  | {
      kind: 'knowledge_map_field';
      field: 'expectations' | 'definition_and_goal' | 'governing_principles' | 'mature_behaviors' | 'improvement_after_applying';
    }
  | { kind: 'knowledge_map_skill' }
  | { kind: 'knowledge_map_related_value' }
  | { kind: 'knowledge_map_applied_context' }
  | {
      kind: 'compass_categories';
      field: 'top_performing_categories';
    }
  | {
      kind: 'compass_skills';
      field: 'skills_drawn_to' | 'skills_actually_applied' | 'skills_with_impact';
    }
  | { kind: 'compass_chosen_category' }
  | { kind: 'compass_path' }
  | { kind: 'compass_role' }
  | { kind: 'attendance_status' }
  | { kind: 'assessment_action' };

export interface VisualLayoutElement {
  id: string;
  page_key?: string | null;
  type: VisualElementType;
  x: number;
  y: number;
  width: number;
  height: number;
  z_index: number;
  binding?: VisualBinding | null;
  placeholder_ar?: string;
  accessible_label_ar?: string;
  required?: boolean;
  min_length?: number | null;
  max_length?: number | null;
  text_align?: 'right' | 'center' | 'left';
  font_size?: number;
  visible_when?: VisualLayoutState[];
  readonly_when?: VisualLayoutState[];
  style?: Record<string, string | number | boolean | null>;
  options?: { value: string; label_ar: string }[];
  action?: 'start_assessment' | 'continue_assessment' | 'show_results';
  locked?: boolean;
  label_ar?: string;
}

export interface ActivityVisualLayoutPage {
  key: string;
  title_ar: string;
  background_image_url: string | null;
  aspect_ratio: number | null;
  image_fit?: 'contain' | 'cover';
}

export interface ActivityVisualLayout {
  id?: number;
  activity_id?: number;
  schema_version: 1;
  background_image_url: string | null;
  aspect_ratio: number | null;
  image_fit: 'contain' | 'cover';
  pending_effect: 'none' | 'grayscale';
  overlay_opacity: number;
  elements: VisualLayoutElement[];
  settings: Record<string, unknown>;
  created_at?: string;
  updated_at?: string;
}

export interface UpdateActivityVisualLayoutPayload {
  layout: Omit<ActivityVisualLayout, 'id' | 'activity_id' | 'background_image_url' | 'created_at' | 'updated_at'>;
}

export type UploadActivityVisualLayoutBackgroundResponse = ActivityVisualLayout;
