// Auto-generated from Supabase project cdkuhqdpmawbqplhzrob.
// Regenerate via Supabase CLI (supabase gen types typescript --linked) or Supabase MCP.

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
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          actor_name: string
          admin_user_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: string
          meta: NonNullable<Json>
          summary: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          actor_name?: string
          admin_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: string
          meta?: NonNullable<Json>
          summary: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          actor_name?: string
          admin_user_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: string
          meta?: NonNullable<Json>
          summary?: string
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "admin_audit_log_admin_user_id_fkey"
            columns: ["admin_user_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_recovery_codes: {
        Row: {
          admin_id: string
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          admin_id: string
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
        }
        Update: {
          admin_id?: string
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_recovery_codes_admin_id_fkey"
            columns: ["admin_id"]
            isOneToOne: false
            referencedRelation: "admin_users"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_settings: {
        Row: {
          key: string
          updated_at: string | null
          value: Json | null
        }
        ComputedFields: never
        Insert: {
          key: string
          updated_at?: string | null
          value?: Json | null
        }
        Update: {
          key?: string
          updated_at?: string | null
          value?: Json | null
        }
        Relationships: []
      }
      admin_users: {
        Row: {
          created_at: string
          email: string
          email_normalized: string | null
          id: string
          is_active: boolean
          last_login_at: string | null
          name: string
          password_hash: string
          role: string
          session_version: number
          totp_enabled: boolean
          totp_enabled_at: string | null
          totp_secret_encrypted: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          email_normalized?: never
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          name: string
          password_hash: string
          role?: string
          session_version?: number
          totp_enabled?: boolean
          totp_enabled_at?: string | null
          totp_secret_encrypted?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          email?: string
          email_normalized?: never
          id?: string
          is_active?: boolean
          last_login_at?: string | null
          name?: string
          password_hash?: string
          role?: string
          session_version?: number
          totp_enabled?: boolean
          totp_enabled_at?: string | null
          totp_secret_encrypted?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      advisor_recovery_codes: {
        Row: {
          advisor_id: string
          code_hash: string
          created_at: string
          id: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          advisor_id: string
          code_hash: string
          created_at?: string
          id?: string
          used_at?: string | null
        }
        Update: {
          advisor_id?: string
          code_hash?: string
          created_at?: string
          id?: string
          used_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "advisor_recovery_codes_advisor_id_fkey"
            columns: ["advisor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
        ]
      }
      advisors: {
        Row: {
          can_access_loan: boolean
          can_access_property: boolean
          created_at: string
          email: string | null
          email_normalized: string | null
          id: string
          invite_expires_at: string | null
          invite_token_hash: string | null
          is_active: boolean
          last_login_at: string | null
          name: string
          password_hash: string | null
          phone: string | null
          portal_status: string
          session_version: number
          totp_enabled: boolean
          totp_enabled_at: string | null
          totp_secret_encrypted: string | null
          visibility_scope: string
        }
        ComputedFields: never
        Insert: {
          can_access_loan?: boolean
          can_access_property?: boolean
          created_at?: string
          email?: string | null
          email_normalized?: never
          id?: string
          invite_expires_at?: string | null
          invite_token_hash?: string | null
          is_active?: boolean
          last_login_at?: string | null
          name: string
          password_hash?: string | null
          phone?: string | null
          portal_status?: string
          session_version?: number
          totp_enabled?: boolean
          totp_enabled_at?: string | null
          totp_secret_encrypted?: string | null
          visibility_scope?: string
        }
        Update: {
          can_access_loan?: boolean
          can_access_property?: boolean
          created_at?: string
          email?: string | null
          email_normalized?: never
          id?: string
          invite_expires_at?: string | null
          invite_token_hash?: string | null
          is_active?: boolean
          last_login_at?: string | null
          name?: string
          password_hash?: string | null
          phone?: string | null
          portal_status?: string
          session_version?: number
          totp_enabled?: boolean
          totp_enabled_at?: string | null
          totp_secret_encrypted?: string | null
          visibility_scope?: string
        }
        Relationships: []
      }
      ai_chat_messages: {
        Row: {
          content: string
          created_at: string
          id: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          id?: string
          role: string
          user_id: string
        }
        Update: {
          content?: string
          created_at?: string
          id?: string
          role?: string
          user_id?: string
        }
        Relationships: []
      }
      amenity_library: {
        Row: {
          category: string
          created_at: string | null
          icon: string
          id: string
          name: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          created_at?: string | null
          icon?: string
          id?: string
          name: string
        }
        Update: {
          category?: string
          created_at?: string | null
          icon?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      background_jobs: {
        Row: {
          attempts: number
          completed_at: string | null
          created_at: string
          dedupe_key: string | null
          id: string
          job_type: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: NonNullable<Json>
          run_after: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          job_type: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: NonNullable<Json>
          run_after?: string
          status?: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          completed_at?: string | null
          created_at?: string
          dedupe_key?: string | null
          id?: string
          job_type?: string
          last_error?: string | null
          locked_at?: string | null
          locked_by?: string | null
          max_attempts?: number
          payload?: NonNullable<Json>
          run_after?: string
          status?: string
          updated_at?: string
        }
        Relationships: []
      }
      banks: {
        Row: {
          aliases: string[]
          created_at: string
          id: string
          is_active: boolean
          logo_url: string | null
          name: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          aliases?: string[]
          created_at?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name: string
          slug: string
        }
        Update: {
          aliases?: string[]
          created_at?: string
          id?: string
          is_active?: boolean
          logo_url?: string | null
          name?: string
          slug?: string
        }
        Relationships: []
      }
      blogs: {
        Row: {
          author_avatar: string | null
          author_name: string
          canonical_url: string | null
          category: string | null
          content_html: string
          content_json: Json | null
          cover_image: string | null
          cover_image_alt: string | null
          created_at: string
          excerpt: string | null
          faq_jsonld: Json | null
          id: string
          keywords: string[] | null
          meta_description: string | null
          meta_title: string | null
          og_image: string | null
          published_at: string | null
          reading_time_minutes: number | null
          scheduled_at: string | null
          slug: string
          status: string
          tags: string[] | null
          title: string
          updated_at: string
          view_count: number
        }
        ComputedFields: never
        Insert: {
          author_avatar?: string | null
          author_name?: string
          canonical_url?: string | null
          category?: string | null
          content_html?: string
          content_json?: Json | null
          cover_image?: string | null
          cover_image_alt?: string | null
          created_at?: string
          excerpt?: string | null
          faq_jsonld?: Json | null
          id?: string
          keywords?: string[] | null
          meta_description?: string | null
          meta_title?: string | null
          og_image?: string | null
          published_at?: string | null
          reading_time_minutes?: number | null
          scheduled_at?: string | null
          slug: string
          status?: string
          tags?: string[] | null
          title: string
          updated_at?: string
          view_count?: number
        }
        Update: {
          author_avatar?: string | null
          author_name?: string
          canonical_url?: string | null
          category?: string | null
          content_html?: string
          content_json?: Json | null
          cover_image?: string | null
          cover_image_alt?: string | null
          created_at?: string
          excerpt?: string | null
          faq_jsonld?: Json | null
          id?: string
          keywords?: string[] | null
          meta_description?: string | null
          meta_title?: string | null
          og_image?: string | null
          published_at?: string | null
          reading_time_minutes?: number | null
          scheduled_at?: string | null
          slug?: string
          status?: string
          tags?: string[] | null
          title?: string
          updated_at?: string
          view_count?: number
        }
        Relationships: []
      }
      builder_project_updates: {
        Row: {
          body: string
          builder_id: string
          created_at: string
          id: string
          image_url: string | null
          project_id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          body?: string
          builder_id: string
          created_at?: string
          id?: string
          image_url?: string | null
          project_id: string
          title?: string
        }
        Update: {
          body?: string
          builder_id?: string
          created_at?: string
          id?: string
          image_url?: string | null
          project_id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "builder_project_updates_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "builders"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "builder_project_updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "builder_project_updates_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_public"
            referencedColumns: ["id"]
          },
        ]
      }
      builders: {
        Row: {
          avg_delay_months: number | null
          builder_score: number | null
          cities: string[] | null
          completed_projects: number | null
          created_at: string
          customer_complaints: number | null
          description: string | null
          established_year: number | null
          headquartered: string | null
          id: string
          is_active: boolean
          legal_cases: number | null
          logo_url: string | null
          name: string
          on_time_delivery_percent: number | null
          refund_disputes: number | null
          score_breakdown: Json | null
          top_projects: Json | null
          total_projects_delivered: number | null
          updated_at: string
          website: string | null
          years_experience: number | null
          years_in_business: number | null
        }
        ComputedFields: never
        Insert: {
          avg_delay_months?: number | null
          builder_score?: number | null
          cities?: string[] | null
          completed_projects?: number | null
          created_at?: string
          customer_complaints?: number | null
          description?: string | null
          established_year?: number | null
          headquartered?: string | null
          id?: string
          is_active?: boolean
          legal_cases?: number | null
          logo_url?: string | null
          name: string
          on_time_delivery_percent?: number | null
          refund_disputes?: number | null
          score_breakdown?: Json | null
          top_projects?: Json | null
          total_projects_delivered?: number | null
          updated_at?: string
          website?: string | null
          years_experience?: number | null
          years_in_business?: number | null
        }
        Update: {
          avg_delay_months?: number | null
          builder_score?: number | null
          cities?: string[] | null
          completed_projects?: number | null
          created_at?: string
          customer_complaints?: number | null
          description?: string | null
          established_year?: number | null
          headquartered?: string | null
          id?: string
          is_active?: boolean
          legal_cases?: number | null
          logo_url?: string | null
          name?: string
          on_time_delivery_percent?: number | null
          refund_disputes?: number | null
          score_breakdown?: Json | null
          top_projects?: Json | null
          total_projects_delivered?: number | null
          updated_at?: string
          website?: string | null
          years_experience?: number | null
          years_in_business?: number | null
        }
        Relationships: []
      }
      cities: {
        Row: {
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
          state: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          state?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          state?: string | null
        }
        Relationships: []
      }
      contact_messages: {
        Row: {
          created_at: string
          email: string | null
          id: string
          message: string
          name: string
          phone: string | null
          status: string
          subject: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          message: string
          name: string
          phone?: string | null
          status?: string
          subject?: string | null
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          message?: string
          name?: string
          phone?: string | null
          status?: string
          subject?: string | null
        }
        Relationships: []
      }
      landmarks: {
        Row: {
          category: string
          city: string
          created_at: string
          id: string
          is_active: boolean
          lat: number
          lng: number
          locality: string | null
          name: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          city: string
          created_at?: string
          id?: string
          is_active?: boolean
          lat: number
          lng: number
          locality?: string | null
          name: string
          updated_at?: string
        }
        Update: {
          category?: string
          city?: string
          created_at?: string
          id?: string
          is_active?: boolean
          lat?: number
          lng?: number
          locality?: string | null
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
      lead_activities: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          body: string | null
          created_at: string
          id: string
          lead_id: string
          meta: NonNullable<Json>
          outcome: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          body?: string | null
          created_at?: string
          id?: string
          lead_id: string
          meta?: NonNullable<Json>
          outcome?: string | null
          type: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          body?: string | null
          created_at?: string
          id?: string
          lead_id?: string
          meta?: NonNullable<Json>
          outcome?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "lead_activities_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lead_activities_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          anonymized_at: string | null
          assigned_at: string | null
          assigned_to: string | null
          bank_product_id: string | null
          bhk_types: string[] | null
          booking_ref: string | null
          budget_max: number | null
          budget_min: number | null
          budget_ready: string | null
          cancel_reason: string | null
          cancelled_at: string | null
          chosen_bank: string | null
          closed_value: number | null
          created_at: string
          decision_maker: string | null
          email: string | null
          family_joining: boolean | null
          finance_consent_at: string | null
          finance_snapshot: Json | null
          finance_type: string | null
          first_contacted_at: string | null
          id: string
          intent_label: string | null
          intent_score: number | null
          is_open_budget: boolean | null
          journey_stage: string
          last_contacted_at: string | null
          lead_vertical: string
          lost_reason: string | null
          name: string
          next_follow_up_at: string | null
          phone: string
          phone_normalized: string | null
          preferences: string[] | null
          preferred_date: string | null
          preferred_time: string | null
          project_id: string | null
          property_type: string[] | null
          purpose: string | null
          requested_loan_amount: number | null
          reschedule_count: number
          site_visit_at: string | null
          status: string
          status_changed_at: string | null
          sub_locations: string[] | null
          timeline: string | null
          trigger_source: string | null
          unit_config_id: string | null
          user_id: string | null
          virtual_tour_first: boolean | null
          weekend_preferred: boolean | null
        }
        ComputedFields: never
        Insert: {
          anonymized_at?: string | null
          assigned_at?: string | null
          assigned_to?: string | null
          bank_product_id?: string | null
          bhk_types?: string[] | null
          booking_ref?: string | null
          budget_max?: number | null
          budget_min?: number | null
          budget_ready?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          chosen_bank?: string | null
          closed_value?: number | null
          created_at?: string
          decision_maker?: string | null
          email?: string | null
          family_joining?: boolean | null
          finance_consent_at?: string | null
          finance_snapshot?: Json | null
          finance_type?: string | null
          first_contacted_at?: string | null
          id?: string
          intent_label?: string | null
          intent_score?: number | null
          is_open_budget?: boolean | null
          journey_stage?: string
          last_contacted_at?: string | null
          lead_vertical?: string
          lost_reason?: string | null
          name: string
          next_follow_up_at?: string | null
          phone: string
          phone_normalized?: never
          preferences?: string[] | null
          preferred_date?: string | null
          preferred_time?: string | null
          project_id?: string | null
          property_type?: string[] | null
          purpose?: string | null
          requested_loan_amount?: number | null
          reschedule_count?: number
          site_visit_at?: string | null
          status?: string
          status_changed_at?: string | null
          sub_locations?: string[] | null
          timeline?: string | null
          trigger_source?: string | null
          unit_config_id?: string | null
          user_id?: string | null
          virtual_tour_first?: boolean | null
          weekend_preferred?: boolean | null
        }
        Update: {
          anonymized_at?: string | null
          assigned_at?: string | null
          assigned_to?: string | null
          bank_product_id?: string | null
          bhk_types?: string[] | null
          booking_ref?: string | null
          budget_max?: number | null
          budget_min?: number | null
          budget_ready?: string | null
          cancel_reason?: string | null
          cancelled_at?: string | null
          chosen_bank?: string | null
          closed_value?: number | null
          created_at?: string
          decision_maker?: string | null
          email?: string | null
          family_joining?: boolean | null
          finance_consent_at?: string | null
          finance_snapshot?: Json | null
          finance_type?: string | null
          first_contacted_at?: string | null
          id?: string
          intent_label?: string | null
          intent_score?: number | null
          is_open_budget?: boolean | null
          journey_stage?: string
          last_contacted_at?: string | null
          lead_vertical?: string
          lost_reason?: string | null
          name?: string
          next_follow_up_at?: string | null
          phone?: string
          phone_normalized?: never
          preferences?: string[] | null
          preferred_date?: string | null
          preferred_time?: string | null
          project_id?: string | null
          property_type?: string[] | null
          purpose?: string | null
          requested_loan_amount?: number | null
          reschedule_count?: number
          site_visit_at?: string | null
          status?: string
          status_changed_at?: string | null
          sub_locations?: string[] | null
          timeline?: string | null
          trigger_source?: string | null
          unit_config_id?: string | null
          user_id?: string | null
          virtual_tour_first?: boolean | null
          weekend_preferred?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: "leads_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_bank_product_id_fkey"
            columns: ["bank_product_id"]
            isOneToOne: false
            referencedRelation: "loan_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "leads_unit_config_id_fkey"
            columns: ["unit_config_id"]
            isOneToOne: false
            referencedRelation: "unit_configs"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_application_events: {
        Row: {
          actor_id: string | null
          actor_name: string | null
          application_id: string
          created_at: string
          id: string
          note: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          actor_name?: string | null
          application_id: string
          created_at?: string
          id?: string
          note?: string | null
          status: string
        }
        Update: {
          actor_id?: string | null
          actor_name?: string | null
          application_id?: string
          created_at?: string
          id?: string
          note?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "loan_application_events_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_application_events_application_id_fkey"
            columns: ["application_id"]
            isOneToOne: false
            referencedRelation: "loan_applications"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_applications: {
        Row: {
          amount: number
          assigned_at: string | null
          assigned_to: string | null
          consent_at: string
          consent_version: string
          created_at: string
          id: string
          last_contacted_at: string | null
          lead_id: string | null
          name: string
          next_follow_up_at: string | null
          offer_snapshot: NonNullable<Json>
          phone: string
          product_id: string | null
          property_price: number
          status: string
          tenure_years: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          assigned_at?: string | null
          assigned_to?: string | null
          consent_at: string
          consent_version: string
          created_at?: string
          id?: string
          last_contacted_at?: string | null
          lead_id?: string | null
          name: string
          next_follow_up_at?: string | null
          offer_snapshot: NonNullable<Json>
          phone: string
          product_id?: string | null
          property_price: number
          status?: string
          tenure_years: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          amount?: number
          assigned_at?: string | null
          assigned_to?: string | null
          consent_at?: string
          consent_version?: string
          created_at?: string
          id?: string
          last_contacted_at?: string | null
          lead_id?: string | null
          name?: string
          next_follow_up_at?: string | null
          offer_snapshot?: NonNullable<Json>
          phone?: string
          product_id?: string | null
          property_price?: number
          status?: string
          tenure_years?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "loan_applications_assigned_to_fkey"
            columns: ["assigned_to"]
            isOneToOne: false
            referencedRelation: "advisors"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_applications_lead_id_fkey"
            columns: ["lead_id"]
            isOneToOne: false
            referencedRelation: "leads"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "loan_applications_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "loan_products"
            referencedColumns: ["id"]
          },
        ]
      }
      loan_products: {
        Row: {
          bank_id: string
          id: string
          is_active: boolean
          kfs_url: string | null
          max_ltv_pct: number | null
          max_tenure_years: number | null
          min_income_monthly: number | null
          notes: string | null
          penal_charges: string | null
          processing_fee_max: number | null
          processing_fee_min: number | null
          processing_fee_pct: number
          product_type: string
          rate_as_of: string
          rate_by_band: NonNullable<Json>
          self_employed_premium_pct: number
          source_url: string | null
          updated_at: string
          woman_concession_pct: number
        }
        ComputedFields: never
        Insert: {
          bank_id: string
          id?: string
          is_active?: boolean
          kfs_url?: string | null
          max_ltv_pct?: number | null
          max_tenure_years?: number | null
          min_income_monthly?: number | null
          notes?: string | null
          penal_charges?: string | null
          processing_fee_max?: number | null
          processing_fee_min?: number | null
          processing_fee_pct?: number
          product_type?: string
          rate_as_of: string
          rate_by_band?: NonNullable<Json>
          self_employed_premium_pct?: number
          source_url?: string | null
          updated_at?: string
          woman_concession_pct?: number
        }
        Update: {
          bank_id?: string
          id?: string
          is_active?: boolean
          kfs_url?: string | null
          max_ltv_pct?: number | null
          max_tenure_years?: number | null
          min_income_monthly?: number | null
          notes?: string | null
          penal_charges?: string | null
          processing_fee_max?: number | null
          processing_fee_min?: number | null
          processing_fee_pct?: number
          product_type?: string
          rate_as_of?: string
          rate_by_band?: NonNullable<Json>
          self_employed_premium_pct?: number
          source_url?: string | null
          updated_at?: string
          woman_concession_pct?: number
        }
        Relationships: [
          {
            foreignKeyName: "loan_products_bank_id_fkey"
            columns: ["bank_id"]
            isOneToOne: false
            referencedRelation: "banks"
            referencedColumns: ["id"]
          },
        ]
      }
      localities: {
        Row: {
          city_id: string
          created_at: string | null
          id: string
          is_active: boolean | null
          name: string
        }
        ComputedFields: never
        Insert: {
          city_id: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name: string
        }
        Update: {
          city_id?: string
          created_at?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "localities_city_id_fkey"
            columns: ["city_id"]
            isOneToOne: false
            referencedRelation: "cities"
            referencedColumns: ["id"]
          },
        ]
      }
      project_daily_stats: {
        Row: {
          day: string
          project_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          day?: string
          project_id: string
          views?: number
        }
        Update: {
          day?: string
          project_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "project_daily_stats_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "project_daily_stats_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_public"
            referencedColumns: ["id"]
          },
        ]
      }
      projects: {
        Row: {
          amenities: string[] | null
          bank_approvals: Json | null
          brochure_url: string | null
          builder_cities: string[] | null
          builder_completed_projects: number | null
          builder_description: string | null
          builder_id: string | null
          builder_logo: string | null
          builder_name: string
          builder_top_projects: Json | null
          builder_years_experience: number | null
          city: string
          commencement_certificate: boolean | null
          cons: string[] | null
          construction_percent: number
          construction_status: string
          created_at: string
          description: string
          embedding: string | null
          external_amenities: string[] | null
          floor_plan_images: string[] | null
          floors_per_tower: string | null
          id: string
          images: string[] | null
          internal_amenities: string[] | null
          is_published: boolean
          land_parcel_acres: number | null
          lat: number | null
          legal_notes: string | null
          litigation: boolean
          litigation_details: string | null
          lng: number | null
          location: string
          maintenance_per_sqft: number | null
          master_plan_images: string[] | null
          name: string
          nearby_locations: Json | null
          occupancy_certificate: boolean | null
          payment_plans: Json | null
          possession_date: string | null
          pros: string[] | null
          publish_at: string | null
          rera_expiry: string | null
          rera_id: string
          rera_link: string | null
          rera_possession_date: string | null
          rera_registrations: Json | null
          rera_status: string
          slug: string
          tagline: string
          total_towers: number | null
          updated_at: string
          videos: Json | null
        }
        ComputedFields: never
        Insert: {
          amenities?: string[] | null
          bank_approvals?: Json | null
          brochure_url?: string | null
          builder_cities?: string[] | null
          builder_completed_projects?: number | null
          builder_description?: string | null
          builder_id?: string | null
          builder_logo?: string | null
          builder_name?: string
          builder_top_projects?: Json | null
          builder_years_experience?: number | null
          city?: string
          commencement_certificate?: boolean | null
          cons?: string[] | null
          construction_percent?: number
          construction_status?: string
          created_at?: string
          description?: string
          embedding?: string | null
          external_amenities?: string[] | null
          floor_plan_images?: string[] | null
          floors_per_tower?: string | null
          id?: string
          images?: string[] | null
          internal_amenities?: string[] | null
          is_published?: boolean
          land_parcel_acres?: number | null
          lat?: number | null
          legal_notes?: string | null
          litigation?: boolean
          litigation_details?: string | null
          lng?: number | null
          location?: string
          maintenance_per_sqft?: number | null
          master_plan_images?: string[] | null
          name: string
          nearby_locations?: Json | null
          occupancy_certificate?: boolean | null
          payment_plans?: Json | null
          possession_date?: string | null
          pros?: string[] | null
          publish_at?: string | null
          rera_expiry?: string | null
          rera_id?: string
          rera_link?: string | null
          rera_possession_date?: string | null
          rera_registrations?: Json | null
          rera_status?: string
          slug: string
          tagline?: string
          total_towers?: number | null
          updated_at?: string
          videos?: Json | null
        }
        Update: {
          amenities?: string[] | null
          bank_approvals?: Json | null
          brochure_url?: string | null
          builder_cities?: string[] | null
          builder_completed_projects?: number | null
          builder_description?: string | null
          builder_id?: string | null
          builder_logo?: string | null
          builder_name?: string
          builder_top_projects?: Json | null
          builder_years_experience?: number | null
          city?: string
          commencement_certificate?: boolean | null
          cons?: string[] | null
          construction_percent?: number
          construction_status?: string
          created_at?: string
          description?: string
          embedding?: string | null
          external_amenities?: string[] | null
          floor_plan_images?: string[] | null
          floors_per_tower?: string | null
          id?: string
          images?: string[] | null
          internal_amenities?: string[] | null
          is_published?: boolean
          land_parcel_acres?: number | null
          lat?: number | null
          legal_notes?: string | null
          litigation?: boolean
          litigation_details?: string | null
          lng?: number | null
          location?: string
          maintenance_per_sqft?: number | null
          master_plan_images?: string[] | null
          name?: string
          nearby_locations?: Json | null
          occupancy_certificate?: boolean | null
          payment_plans?: Json | null
          possession_date?: string | null
          pros?: string[] | null
          publish_at?: string | null
          rera_expiry?: string | null
          rera_id?: string
          rera_link?: string | null
          rera_possession_date?: string | null
          rera_registrations?: Json | null
          rera_status?: string
          slug?: string
          tagline?: string
          total_towers?: number | null
          updated_at?: string
          videos?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "builders"
            referencedColumns: ["id"]
          },
        ]
      }
      rejected_projects: {
        Row: {
          created_at: string
          project_id: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          project_id: string
          reason?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          project_id?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rejected_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "rejected_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_public"
            referencedColumns: ["id"]
          },
        ]
      }
      rera_dossier_snapshots: {
        Row: {
          captured_at: string
          created_at: string
          dossier: NonNullable<Json>
          id: string
          raw_envelope: Json | null
          rera_id: string
          source: string
        }
        ComputedFields: never
        Insert: {
          captured_at: string
          created_at?: string
          dossier: NonNullable<Json>
          id?: string
          raw_envelope?: Json | null
          rera_id: string
          source?: string
        }
        Update: {
          captured_at?: string
          created_at?: string
          dossier?: NonNullable<Json>
          id?: string
          raw_envelope?: Json | null
          rera_id?: string
          source?: string
        }
        Relationships: [
          {
            foreignKeyName: "rera_dossier_snapshots_rera_id_fkey"
            columns: ["rera_id"]
            isOneToOne: false
            referencedRelation: "rera_dossiers"
            referencedColumns: ["rera_id"]
          },
        ]
      }
      rera_dossiers: {
        Row: {
          captured_at: string
          changelog: NonNullable<Json>
          complaints_count: number
          construction_pct: number | null
          dossier: NonNullable<Json>
          litigations_count: number
          maharera_view_id: number | null
          official_url: string | null
          original_completion_date: string | null
          project_name: string | null
          registration_date: string | null
          rera_id: string
          revised_completion_date: string | null
          snapshot_count: number
          sold_units: number | null
          source_label: string | null
          status: string | null
          total_units: number | null
          tracking_tier: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          captured_at: string
          changelog?: NonNullable<Json>
          complaints_count?: number
          construction_pct?: number | null
          dossier: NonNullable<Json>
          litigations_count?: number
          maharera_view_id?: number | null
          official_url?: string | null
          original_completion_date?: string | null
          project_name?: string | null
          registration_date?: string | null
          rera_id: string
          revised_completion_date?: string | null
          snapshot_count?: number
          sold_units?: number | null
          source_label?: string | null
          status?: string | null
          total_units?: number | null
          tracking_tier?: string
          updated_at?: string
        }
        Update: {
          captured_at?: string
          changelog?: NonNullable<Json>
          complaints_count?: number
          construction_pct?: number | null
          dossier?: NonNullable<Json>
          litigations_count?: number
          maharera_view_id?: number | null
          official_url?: string | null
          original_completion_date?: string | null
          project_name?: string | null
          registration_date?: string | null
          rera_id?: string
          revised_completion_date?: string | null
          snapshot_count?: number
          sold_units?: number | null
          source_label?: string | null
          status?: string | null
          total_units?: number | null
          tracking_tier?: string
          updated_at?: string
        }
        Relationships: []
      }
      saved_projects: {
        Row: {
          created_at: string
          project_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          project_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "saved_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "saved_projects_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_public"
            referencedColumns: ["id"]
          },
        ]
      }
      slug_redirects: {
        Row: {
          created_at: string
          entity_type: string
          new_slug: string
          old_slug: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          entity_type: string
          new_slug: string
          old_slug: string
        }
        Update: {
          created_at?: string
          entity_type?: string
          new_slug?: string
          old_slug?: string
        }
        Relationships: []
      }
      unit_configs: {
        Row: {
          area: number
          created_at: string
          facing: string[] | null
          floor_plan: string | null
          highlights: string[] | null
          id: string
          images: string[] | null
          min_downpayment: number | null
          parking: number | null
          price: number
          price_is_plus: boolean
          price_per_sqft: number
          project_id: string
          type: string
        }
        ComputedFields: never
        Insert: {
          area: number
          created_at?: string
          facing?: string[] | null
          floor_plan?: string | null
          highlights?: string[] | null
          id?: string
          images?: string[] | null
          min_downpayment?: number | null
          parking?: number | null
          price?: number
          price_is_plus?: boolean
          price_per_sqft?: number
          project_id: string
          type: string
        }
        Update: {
          area?: number
          created_at?: string
          facing?: string[] | null
          floor_plan?: string | null
          highlights?: string[] | null
          id?: string
          images?: string[] | null
          min_downpayment?: number | null
          parking?: number | null
          price?: number
          price_is_plus?: boolean
          price_per_sqft?: number
          project_id?: string
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "unit_configs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "unit_configs_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "projects_public"
            referencedColumns: ["id"]
          },
        ]
      }
      user_dashboard_picks: {
        Row: {
          curated_ids: string[]
          rejected_ids: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          curated_ids?: string[]
          rejected_ids?: string[]
          updated_at?: string
          user_id: string
        }
        Update: {
          curated_ids?: string[]
          rejected_ids?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_finance_profiles: {
        Row: {
          consent_at: string
          created_at: string
          finance_data: NonNullable<Json>
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_at?: string
          created_at?: string
          finance_data: NonNullable<Json>
          updated_at?: string
          user_id: string
        }
        Update: {
          consent_at?: string
          created_at?: string
          finance_data?: NonNullable<Json>
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_intent_embeddings: {
        Row: {
          created_at: string | null
          embedding: string
          id: string
          intent_hash: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          embedding: string
          id?: string
          intent_hash: string
          user_id?: string | null
        }
        Update: {
          created_at?: string | null
          embedding?: string
          id?: string
          intent_hash?: string
          user_id?: string | null
        }
        Relationships: []
      }
      user_intents: {
        Row: {
          bhk_types: string[] | null
          budget_max: number | null
          budget_min: number | null
          city: string | null
          created_at: string
          id: string
          intent_data: Json | null
          purpose: string | null
          raw_answers: Json | null
          session_id: string | null
          timeline: string | null
          updated_at: string
          user_id: string | null
          work_location: string | null
        }
        ComputedFields: never
        Insert: {
          bhk_types?: string[] | null
          budget_max?: number | null
          budget_min?: number | null
          city?: string | null
          created_at?: string
          id?: string
          intent_data?: Json | null
          purpose?: string | null
          raw_answers?: Json | null
          session_id?: string | null
          timeline?: string | null
          updated_at?: string
          user_id?: string | null
          work_location?: string | null
        }
        Update: {
          bhk_types?: string[] | null
          budget_max?: number | null
          budget_min?: number | null
          city?: string | null
          created_at?: string
          id?: string
          intent_data?: Json | null
          purpose?: string | null
          raw_answers?: Json | null
          session_id?: string | null
          timeline?: string | null
          updated_at?: string
          user_id?: string | null
          work_location?: string | null
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          avatar_url: string | null
          city: string | null
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          last_active: string | null
          notif_email: boolean | null
          notif_sms: boolean | null
          notif_updates: boolean | null
          onboarding_complete: boolean
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          city?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          last_active?: string | null
          notif_email?: boolean | null
          notif_sms?: boolean | null
          notif_updates?: boolean | null
          onboarding_complete?: boolean
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          city?: string | null
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          last_active?: string | null
          notif_email?: boolean | null
          notif_sms?: boolean | null
          notif_updates?: boolean | null
          onboarding_complete?: boolean
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      projects_public: {
        Row: {
          amenities: string[] | null
          bank_approvals: Json | null
          brochure_url: string | null
          builder_cities: string[] | null
          builder_completed_projects: number | null
          builder_description: string | null
          builder_id: string | null
          builder_logo: string | null
          builder_name: string | null
          builder_top_projects: Json | null
          builder_years_experience: number | null
          city: string | null
          commencement_certificate: boolean | null
          cons: string[] | null
          construction_percent: number | null
          construction_status: string | null
          created_at: string | null
          description: string | null
          external_amenities: string[] | null
          floor_plan_images: string[] | null
          floors_per_tower: string | null
          id: string | null
          images: string[] | null
          internal_amenities: string[] | null
          is_published: boolean | null
          land_parcel_acres: number | null
          lat: number | null
          legal_notes: string | null
          litigation: boolean | null
          litigation_details: string | null
          lng: number | null
          location: string | null
          maintenance_per_sqft: number | null
          master_plan_images: string[] | null
          name: string | null
          nearby_locations: Json | null
          occupancy_certificate: boolean | null
          payment_plans: Json | null
          possession_date: string | null
          pros: string[] | null
          rera_expiry: string | null
          rera_id: string | null
          rera_link: string | null
          rera_possession_date: string | null
          rera_registrations: Json | null
          rera_status: string | null
          slug: string | null
          tagline: string | null
          total_towers: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amenities?: string[] | null
          bank_approvals?: Json | null
          brochure_url?: string | null
          builder_cities?: string[] | null
          builder_completed_projects?: number | null
          builder_description?: string | null
          builder_id?: string | null
          builder_logo?: string | null
          builder_name?: string | null
          builder_top_projects?: Json | null
          builder_years_experience?: number | null
          city?: string | null
          commencement_certificate?: boolean | null
          cons?: string[] | null
          construction_percent?: number | null
          construction_status?: string | null
          created_at?: string | null
          description?: string | null
          external_amenities?: string[] | null
          floor_plan_images?: string[] | null
          floors_per_tower?: string | null
          id?: string | null
          images?: string[] | null
          internal_amenities?: string[] | null
          is_published?: boolean | null
          land_parcel_acres?: number | null
          lat?: number | null
          legal_notes?: string | null
          litigation?: boolean | null
          litigation_details?: string | null
          lng?: number | null
          location?: string | null
          maintenance_per_sqft?: number | null
          master_plan_images?: string[] | null
          name?: string | null
          nearby_locations?: Json | null
          occupancy_certificate?: boolean | null
          payment_plans?: Json | null
          possession_date?: string | null
          pros?: string[] | null
          rera_expiry?: string | null
          rera_id?: string | null
          rera_link?: string | null
          rera_possession_date?: string | null
          rera_registrations?: Json | null
          rera_status?: string | null
          slug?: string | null
          tagline?: string | null
          total_towers?: number | null
          updated_at?: string | null
        }
        Update: {
          amenities?: string[] | null
          bank_approvals?: Json | null
          brochure_url?: string | null
          builder_cities?: string[] | null
          builder_completed_projects?: number | null
          builder_description?: string | null
          builder_id?: string | null
          builder_logo?: string | null
          builder_name?: string | null
          builder_top_projects?: Json | null
          builder_years_experience?: number | null
          city?: string | null
          commencement_certificate?: boolean | null
          cons?: string[] | null
          construction_percent?: number | null
          construction_status?: string | null
          created_at?: string | null
          description?: string | null
          external_amenities?: string[] | null
          floor_plan_images?: string[] | null
          floors_per_tower?: string | null
          id?: string | null
          images?: string[] | null
          internal_amenities?: string[] | null
          is_published?: boolean | null
          land_parcel_acres?: number | null
          lat?: number | null
          legal_notes?: string | null
          litigation?: boolean | null
          litigation_details?: string | null
          lng?: number | null
          location?: string | null
          maintenance_per_sqft?: number | null
          master_plan_images?: string[] | null
          name?: string | null
          nearby_locations?: Json | null
          occupancy_certificate?: boolean | null
          payment_plans?: Json | null
          possession_date?: string | null
          pros?: string[] | null
          rera_expiry?: string | null
          rera_id?: string | null
          rera_link?: string | null
          rera_possession_date?: string | null
          rera_registrations?: Json | null
          rera_status?: string | null
          slug?: string | null
          tagline?: string | null
          total_towers?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "projects_builder_id_fkey"
            columns: ["builder_id"]
            isOneToOne: false
            referencedRelation: "builders"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      admin_dashboard_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      claim_background_jobs: {
        Args: { p_job_types?: string[]; p_limit?: number; p_worker_id: string }
        Returns: {
          attempts: number
          completed_at: string | null
          created_at: string
          dedupe_key: string | null
          id: string
          job_type: string
          last_error: string | null
          locked_at: string | null
          locked_by: string | null
          max_attempts: number
          payload: NonNullable<Json>
          run_after: string
          status: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "background_jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      delete_user_data: { Args: { target_user_id: string }; Returns: Json }
      get_lead_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      increment_blog_views: { Args: { blog_slug: string }; Returns: undefined }
      increment_project_view: {
        Args: { p_project_id: string }
        Returns: undefined
      }
      match_projects: {
        Args: { match_count?: number; query_embedding: string }
        Returns: {
          id: string
          similarity: number
        }[]
      }
      publish_due_projects: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const


export type TableName = keyof Database['public']['Tables']
export type TableRow<T extends TableName> = Database['public']['Tables'][T]['Row']
export type TableInsert<T extends TableName> = Database['public']['Tables'][T]['Insert']
export type TableUpdate<T extends TableName> = Database['public']['Tables'][T]['Update']
