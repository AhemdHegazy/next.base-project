export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      admin_logs: {
        Row: {
          action: string
          admin_id: string
          created_at: string
          details: Json | null
          entity_id: string | null
          entity_type: string | null
          id: string
        }
        Insert: {
          action: string
          admin_id: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Update: {
          action?: string
          admin_id?: string
          created_at?: string
          details?: Json | null
          entity_id?: string | null
          entity_type?: string | null
          id?: string
        }
        Relationships: []
      }
      bookings: {
        Row: {
          amount_paid: number
          attendee_count: number | null
          booking_date: string
          booking_time: string | null
          check_in_code: string
          checked_in_at: string | null
          created_at: string
          id: string
          listing_id: string
          notes: string | null
          payment_method: string | null
          payment_status: string | null
          provider_id: string
          qr_code_data: string | null
          status: Database["public"]["Enums"]["booking_status"]
          updated_at: string
          user_id: string
        }
        Insert: {
          amount_paid?: number
          attendee_count?: number | null
          booking_date: string
          booking_time?: string | null
          check_in_code: string
          checked_in_at?: string | null
          created_at?: string
          id?: string
          listing_id: string
          notes?: string | null
          payment_method?: string | null
          payment_status?: string | null
          provider_id: string
          qr_code_data?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_paid?: number
          attendee_count?: number | null
          booking_date?: string
          booking_time?: string | null
          check_in_code?: string
          checked_in_at?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          notes?: string | null
          payment_method?: string | null
          payment_status?: string | null
          provider_id?: string
          qr_code_data?: string | null
          status?: Database["public"]["Enums"]["booking_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bookings_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      listings: {
        Row: {
          area: string | null
          availability_slots: Json | null
          category: string
          cover_image_url: string | null
          created_at: string
          currency: string
          current_bookings: number | null
          description: string | null
          duration_minutes: number | null
          end_date: string | null
          end_time: string | null
          format: Database["public"]["Enums"]["session_format"]
          gallery_urls: string[] | null
          id: string
          is_featured: boolean | null
          max_capacity: number | null
          online_link: string | null
          original_price: number | null
          price: number
          provider_id: string
          rating_average: number | null
          rating_count: number | null
          recurring_days: string[] | null
          schedule_type: string | null
          search_vector: unknown
          start_date: string | null
          start_time: string | null
          status: Database["public"]["Enums"]["listing_status"]
          subtitle: string | null
          tags: string[] | null
          title: string
          type: Database["public"]["Enums"]["listing_type"]
          updated_at: string
          venue_address: string | null
          venue_name: string | null
        }
        Insert: {
          area?: string | null
          availability_slots?: Json | null
          category: string
          cover_image_url?: string | null
          created_at?: string
          currency?: string
          current_bookings?: number | null
          description?: string | null
          duration_minutes?: number | null
          end_date?: string | null
          end_time?: string | null
          format?: Database["public"]["Enums"]["session_format"]
          gallery_urls?: string[] | null
          id?: string
          is_featured?: boolean | null
          max_capacity?: number | null
          online_link?: string | null
          original_price?: number | null
          price?: number
          provider_id: string
          rating_average?: number | null
          rating_count?: number | null
          recurring_days?: string[] | null
          schedule_type?: string | null
          search_vector?: unknown
          start_date?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["listing_status"]
          subtitle?: string | null
          tags?: string[] | null
          title: string
          type: Database["public"]["Enums"]["listing_type"]
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
        }
        Update: {
          area?: string | null
          availability_slots?: Json | null
          category?: string
          cover_image_url?: string | null
          created_at?: string
          currency?: string
          current_bookings?: number | null
          description?: string | null
          duration_minutes?: number | null
          end_date?: string | null
          end_time?: string | null
          format?: Database["public"]["Enums"]["session_format"]
          gallery_urls?: string[] | null
          id?: string
          is_featured?: boolean | null
          max_capacity?: number | null
          online_link?: string | null
          original_price?: number | null
          price?: number
          provider_id?: string
          rating_average?: number | null
          rating_count?: number | null
          recurring_days?: string[] | null
          schedule_type?: string | null
          search_vector?: unknown
          start_date?: string | null
          start_time?: string | null
          status?: Database["public"]["Enums"]["listing_status"]
          subtitle?: string | null
          tags?: string[] | null
          title?: string
          type?: Database["public"]["Enums"]["listing_type"]
          updated_at?: string
          venue_address?: string | null
          venue_name?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "listings_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          career: string | null
          created_at: string
          full_name: string | null
          graduation_status: string | null
          graduation_year: number | null
          id: string
          interests: string[] | null
          onboarding_completed: boolean
          phone: string | null
          preferred_areas: string[] | null
          university: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          avatar_url?: string | null
          career?: string | null
          created_at?: string
          full_name?: string | null
          graduation_status?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          onboarding_completed?: boolean
          phone?: string | null
          preferred_areas?: string[] | null
          university?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          career?: string | null
          created_at?: string
          full_name?: string | null
          graduation_status?: string | null
          graduation_year?: number | null
          id?: string
          interests?: string[] | null
          onboarding_completed?: boolean
          phone?: string | null
          preferred_areas?: string[] | null
          university?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      providers: {
        Row: {
          avatar_url: string | null
          bio: string | null
          cover_image_url: string | null
          created_at: string
          display_name: string
          email: string | null
          expertise_areas: string[] | null
          id: string
          instagram: string | null
          is_active: boolean
          linkedin: string | null
          password_changed: boolean
          phone: string | null
          rating_average: number | null
          rating_count: number | null
          updated_at: string
          user_id: string
          verification_status: string
          website: string | null
        }
        Insert: {
          avatar_url?: string | null
          bio?: string | null
          cover_image_url?: string | null
          created_at?: string
          display_name: string
          email?: string | null
          expertise_areas?: string[] | null
          id?: string
          instagram?: string | null
          is_active?: boolean
          linkedin?: string | null
          password_changed?: boolean
          phone?: string | null
          rating_average?: number | null
          rating_count?: number | null
          updated_at?: string
          user_id: string
          verification_status?: string
          website?: string | null
        }
        Update: {
          avatar_url?: string | null
          bio?: string | null
          cover_image_url?: string | null
          created_at?: string
          display_name?: string
          email?: string | null
          expertise_areas?: string[] | null
          id?: string
          instagram?: string | null
          is_active?: boolean
          linkedin?: string | null
          password_changed?: boolean
          phone?: string | null
          rating_average?: number | null
          rating_count?: number | null
          updated_at?: string
          user_id?: string
          verification_status?: string
          website?: string | null
        }
        Relationships: []
      }
      reviews: {
        Row: {
          booking_id: string
          comment: string | null
          created_at: string
          id: string
          listing_id: string
          provider_id: string
          rating: number
          user_id: string
        }
        Insert: {
          booking_id: string
          comment?: string | null
          created_at?: string
          id?: string
          listing_id: string
          provider_id: string
          rating: number
          user_id: string
        }
        Update: {
          booking_id?: string
          comment?: string | null
          created_at?: string
          id?: string
          listing_id?: string
          provider_id?: string
          rating?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "reviews_booking_id_fkey"
            columns: ["booking_id"]
            isOneToOne: true
            referencedRelation: "bookings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "reviews_provider_id_fkey"
            columns: ["provider_id"]
            isOneToOne: false
            referencedRelation: "providers"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_listings: {
        Row: {
          created_at: string
          id: string
          listing_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          listing_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          listing_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_listings_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "listings"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      generate_check_in_code: { Args: never; Returns: string }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "user" | "provider" | "admin" | "assistant"
      booking_status:
        | "pending"
        | "confirmed"
        | "cancelled"
        | "completed"
        | "no_show"
      listing_status: "draft" | "published" | "archived" | "cancelled"
      listing_type: "event" | "consultation"
      session_format: "in_person" | "online" | "hybrid"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["user", "provider", "admin", "assistant"],
      booking_status: [
        "pending",
        "confirmed",
        "cancelled",
        "completed",
        "no_show",
      ],
      listing_status: ["draft", "published", "archived", "cancelled"],
      listing_type: ["event", "consultation"],
      session_format: ["in_person", "online", "hybrid"],
    },
  },
} as const
