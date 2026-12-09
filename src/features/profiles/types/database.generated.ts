export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  graphql_public: {
    Tables: {
      [_ in never]: never;
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      graphql: {
        Args: { extensions?: Json; operationName?: string; query?: string; variables?: Json };
        Returns: Json;
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
  public: {
    Tables: {
      app_users: {
        Row: {
          created_at: string;
          display_name: string | null;
          role: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          display_name?: string | null;
          role?: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          display_name?: string | null;
          role?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      application_kit_locks: {
        Row: {
          job_id: string;
          locked_at: string;
          profile_id: string;
        };
        ComputedFields: never;
        Insert: {
          job_id: string;
          locked_at?: string;
          profile_id: string;
        };
        Update: {
          job_id?: string;
          locked_at?: string;
          profile_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'application_kit_locks_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'application_kit_locks_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      application_kits: {
        Row: {
          created_at: string;
          id: string;
          input_tokens: number | null;
          job_id: string;
          kit: NonNullable<Json>;
          latency_ms: number | null;
          model: string;
          output_tokens: number | null;
          profile_id: string;
          provider: string;
          questions: NonNullable<Json>;
          request_id: string;
          resume_fingerprint: string;
          resume_updated_at: string;
          schema_version: string;
          total_tokens: number | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          input_tokens?: number | null;
          job_id: string;
          kit: NonNullable<Json>;
          latency_ms?: number | null;
          model: string;
          output_tokens?: number | null;
          profile_id: string;
          provider: string;
          questions?: NonNullable<Json>;
          request_id: string;
          resume_fingerprint: string;
          resume_updated_at: string;
          schema_version: string;
          total_tokens?: number | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          input_tokens?: number | null;
          job_id?: string;
          kit?: NonNullable<Json>;
          latency_ms?: number | null;
          model?: string;
          output_tokens?: number | null;
          profile_id?: string;
          provider?: string;
          questions?: NonNullable<Json>;
          request_id?: string;
          resume_fingerprint?: string;
          resume_updated_at?: string;
          schema_version?: string;
          total_tokens?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'application_kits_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'application_kits_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      candidate_profiles: {
        Row: {
          accepted_seniorities: string[];
          accepted_work_models: string[];
          created_at: string;
          desired_roles: string[];
          excluded_skills: string[];
          id: string;
          locations: string[];
          name: string;
          preferred_skills: string[];
          remote_scope: string;
          required_coverage_percent: number;
          required_skills: string[];
          seniority_blocking: boolean;
          updated_at: string;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          accepted_seniorities?: string[];
          accepted_work_models?: string[];
          created_at?: string;
          desired_roles?: string[];
          excluded_skills?: string[];
          id?: string;
          locations?: string[];
          name: string;
          preferred_skills?: string[];
          remote_scope?: string;
          required_coverage_percent?: number;
          required_skills?: string[];
          seniority_blocking?: boolean;
          updated_at?: string;
          user_id?: string | null;
        };
        Update: {
          accepted_seniorities?: string[];
          accepted_work_models?: string[];
          created_at?: string;
          desired_roles?: string[];
          excluded_skills?: string[];
          id?: string;
          locations?: string[];
          name?: string;
          preferred_skills?: string[];
          remote_scope?: string;
          required_coverage_percent?: number;
          required_skills?: string[];
          seniority_blocking?: boolean;
          updated_at?: string;
          user_id?: string | null;
        };
        Relationships: [];
      };
      candidate_resumes: {
        Row: {
          content: string;
          created_at: string;
          profile_id: string;
          source: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          content: string;
          created_at?: string;
          profile_id: string;
          source: string;
          updated_at?: string;
        };
        Update: {
          content?: string;
          created_at?: string;
          profile_id?: string;
          source?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'candidate_resumes_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: true;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      collection_runs: {
        Row: {
          companies_attempted: number;
          companies_failed: number;
          companies_succeeded: number;
          company_results: NonNullable<Json>;
          created_count: number;
          discovered_count: number;
          finished_at: string | null;
          id: string;
          malformed_count: number;
          skipped_count: number;
          started_at: string;
          status: string;
          trigger: string;
          unchanged_count: number;
          updated_count: number;
        };
        ComputedFields: never;
        Insert: {
          companies_attempted?: number;
          companies_failed?: number;
          companies_succeeded?: number;
          company_results?: NonNullable<Json>;
          created_count?: number;
          discovered_count?: number;
          finished_at?: string | null;
          id?: string;
          malformed_count?: number;
          skipped_count?: number;
          started_at?: string;
          status: string;
          trigger: string;
          unchanged_count?: number;
          updated_count?: number;
        };
        Update: {
          companies_attempted?: number;
          companies_failed?: number;
          companies_succeeded?: number;
          company_results?: NonNullable<Json>;
          created_count?: number;
          discovered_count?: number;
          finished_at?: string | null;
          id?: string;
          malformed_count?: number;
          skipped_count?: number;
          started_at?: string;
          status?: string;
          trigger?: string;
          unchanged_count?: number;
          updated_count?: number;
        };
        Relationships: [];
      };
      job_ai_analyses: {
        Row: {
          confidence: string;
          created_at: string;
          id: string;
          input_fingerprint: string | null;
          input_tokens: number | null;
          job_id: string;
          latency_ms: number | null;
          model: string;
          output_tokens: number | null;
          profile_id: string;
          provider: string;
          recommendation: string;
          result: NonNullable<Json>;
          schema_version: string;
          total_tokens: number | null;
        };
        ComputedFields: never;
        Insert: {
          confidence: string;
          created_at?: string;
          id?: string;
          input_fingerprint?: string | null;
          input_tokens?: number | null;
          job_id: string;
          latency_ms?: number | null;
          model: string;
          output_tokens?: number | null;
          profile_id: string;
          provider: string;
          recommendation: string;
          result: NonNullable<Json>;
          schema_version: string;
          total_tokens?: number | null;
        };
        Update: {
          confidence?: string;
          created_at?: string;
          id?: string;
          input_fingerprint?: string | null;
          input_tokens?: number | null;
          job_id?: string;
          latency_ms?: number | null;
          model?: string;
          output_tokens?: number | null;
          profile_id?: string;
          provider?: string;
          recommendation?: string;
          result?: NonNullable<Json>;
          schema_version?: string;
          total_tokens?: number | null;
        };
        Relationships: [
          {
            foreignKeyName: 'job_ai_analyses_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_ai_analyses_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      job_application_events: {
        Row: {
          application_id: string;
          created_at: string;
          from_stage: string | null;
          id: string;
          kind: string;
          request_id: string | null;
          to_stage: string;
          undoes_event_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          application_id: string;
          created_at?: string;
          from_stage?: string | null;
          id?: string;
          kind: string;
          request_id?: string | null;
          to_stage: string;
          undoes_event_id?: string | null;
        };
        Update: {
          application_id?: string;
          created_at?: string;
          from_stage?: string | null;
          id?: string;
          kind?: string;
          request_id?: string | null;
          to_stage?: string;
          undoes_event_id?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: 'job_application_events_application_id_fkey';
            columns: ['application_id'];
            isOneToOne: false;
            referencedRelation: 'job_applications';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_application_events_undoes_event_id_fkey';
            columns: ['undoes_event_id'];
            isOneToOne: false;
            referencedRelation: 'job_application_events';
            referencedColumns: ['id'];
          },
        ];
      };
      job_applications: {
        Row: {
          applied_at: string | null;
          created_at: string;
          id: string;
          job_id: string;
          profile_id: string;
          stage: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          applied_at?: string | null;
          created_at?: string;
          id?: string;
          job_id: string;
          profile_id: string;
          stage?: string;
          updated_at?: string;
        };
        Update: {
          applied_at?: string | null;
          created_at?: string;
          id?: string;
          job_id?: string;
          profile_id?: string;
          stage?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'job_applications_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_applications_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      job_notification_events: {
        Row: {
          attempt_count: number;
          channel: string | null;
          created_at: string;
          delivered_at: string | null;
          deterministic_score: number;
          error_classification: string | null;
          event_type: string;
          id: string;
          job_id: string;
          last_attempt_at: string | null;
          priority: string;
          profile_id: string;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          attempt_count?: number;
          channel?: string | null;
          created_at?: string;
          delivered_at?: string | null;
          deterministic_score: number;
          error_classification?: string | null;
          event_type: string;
          id?: string;
          job_id: string;
          last_attempt_at?: string | null;
          priority: string;
          profile_id: string;
          status?: string;
        };
        Update: {
          attempt_count?: number;
          channel?: string | null;
          created_at?: string;
          delivered_at?: string | null;
          deterministic_score?: number;
          error_classification?: string | null;
          event_type?: string;
          id?: string;
          job_id?: string;
          last_attempt_at?: string | null;
          priority?: string;
          profile_id?: string;
          status?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'job_notification_events_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_notification_events_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      job_user_statuses: {
        Row: {
          created_at: string;
          id: string;
          job_id: string;
          notes: string | null;
          profile_id: string;
          status: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          job_id: string;
          notes?: string | null;
          profile_id: string;
          status?: string;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          job_id?: string;
          notes?: string | null;
          profile_id?: string;
          status?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'job_user_statuses_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'job_user_statuses_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      jobs: {
        Row: {
          closed_at: string | null;
          company_name: string | null;
          created_at: string;
          departments: string[];
          description_text: string | null;
          external_id: string;
          first_seen_at: string;
          id: string;
          is_active: boolean;
          language: string | null;
          last_seen_at: string;
          location: string | null;
          missing_successful_runs: number;
          offices: string[];
          original_url: string;
          owner_profile_id: string | null;
          provider: string;
          source_platform: string | null;
          source_updated_at: string | null;
          target_company_id: string | null;
          title: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          closed_at?: string | null;
          company_name?: string | null;
          created_at?: string;
          departments?: string[];
          description_text?: string | null;
          external_id: string;
          first_seen_at?: string;
          id?: string;
          is_active?: boolean;
          language?: string | null;
          last_seen_at?: string;
          location?: string | null;
          missing_successful_runs?: number;
          offices?: string[];
          original_url: string;
          owner_profile_id?: string | null;
          provider: string;
          source_platform?: string | null;
          source_updated_at?: string | null;
          target_company_id?: string | null;
          title: string;
          updated_at?: string;
        };
        Update: {
          closed_at?: string | null;
          company_name?: string | null;
          created_at?: string;
          departments?: string[];
          description_text?: string | null;
          external_id?: string;
          first_seen_at?: string;
          id?: string;
          is_active?: boolean;
          language?: string | null;
          last_seen_at?: string;
          location?: string | null;
          missing_successful_runs?: number;
          offices?: string[];
          original_url?: string;
          owner_profile_id?: string | null;
          provider?: string;
          source_platform?: string | null;
          source_updated_at?: string | null;
          target_company_id?: string | null;
          title?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'jobs_owner_profile_id_fkey';
            columns: ['owner_profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'jobs_target_company_id_fkey';
            columns: ['target_company_id'];
            isOneToOne: false;
            referencedRelation: 'target_companies';
            referencedColumns: ['id'];
          },
        ];
      };
      opportunity_research_dossiers: {
        Row: {
          created_at: string;
          error_classification: string | null;
          expires_at: string | null;
          id: string;
          job_id: string;
          profile_id: string;
          research_fingerprint: string;
          research_provider: string;
          researched_at: string | null;
          schema_version: string;
          status: string;
          structured_result: Json | null;
          synthesis_model: string | null;
          synthesis_provider: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          error_classification?: string | null;
          expires_at?: string | null;
          id?: string;
          job_id: string;
          profile_id: string;
          research_fingerprint: string;
          research_provider?: string;
          researched_at?: string | null;
          schema_version: string;
          status: string;
          structured_result?: Json | null;
          synthesis_model?: string | null;
          synthesis_provider?: string | null;
          updated_at?: string;
        };
        Update: {
          created_at?: string;
          error_classification?: string | null;
          expires_at?: string | null;
          id?: string;
          job_id?: string;
          profile_id?: string;
          research_fingerprint?: string;
          research_provider?: string;
          researched_at?: string | null;
          schema_version?: string;
          status?: string;
          structured_result?: Json | null;
          synthesis_model?: string | null;
          synthesis_provider?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'opportunity_research_dossiers_job_id_fkey';
            columns: ['job_id'];
            isOneToOne: false;
            referencedRelation: 'jobs';
            referencedColumns: ['id'];
          },
          {
            foreignKeyName: 'opportunity_research_dossiers_profile_id_fkey';
            columns: ['profile_id'];
            isOneToOne: false;
            referencedRelation: 'candidate_profiles';
            referencedColumns: ['id'];
          },
        ];
      };
      opportunity_research_sources: {
        Row: {
          collected_at: string;
          domain: string;
          dossier_id: string;
          evidence_classification: string;
          evidence_scopes: string[];
          id: string;
          normalized_excerpt: string;
          organization: string | null;
          published_at: string | null;
          source_kind: string;
          tier: number;
          title: string;
          url: string;
        };
        ComputedFields: never;
        Insert: {
          collected_at?: string;
          domain: string;
          dossier_id: string;
          evidence_classification: string;
          evidence_scopes?: string[];
          id?: string;
          normalized_excerpt: string;
          organization?: string | null;
          published_at?: string | null;
          source_kind: string;
          tier: number;
          title: string;
          url: string;
        };
        Update: {
          collected_at?: string;
          domain?: string;
          dossier_id?: string;
          evidence_classification?: string;
          evidence_scopes?: string[];
          id?: string;
          normalized_excerpt?: string;
          organization?: string | null;
          published_at?: string | null;
          source_kind?: string;
          tier?: number;
          title?: string;
          url?: string;
        };
        Relationships: [
          {
            foreignKeyName: 'opportunity_research_sources_dossier_id_fkey';
            columns: ['dossier_id'];
            isOneToOne: false;
            referencedRelation: 'opportunity_research_dossiers';
            referencedColumns: ['id'];
          },
        ];
      };
      target_companies: {
        Row: {
          board_identifier: string;
          careers_url: string | null;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          priority: string;
          provider: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          board_identifier: string;
          careers_url?: string | null;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name: string;
          priority?: string;
          provider: string;
          updated_at?: string;
        };
        Update: {
          board_identifier?: string;
          careers_url?: string | null;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name?: string;
          priority?: string;
          provider?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      telegram_link_codes: {
        Row: {
          code_hash: string;
          consumed_at: string | null;
          created_at: string;
          expires_at: string;
          id: string;
          invalidated_at: string | null;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          code_hash: string;
          consumed_at?: string | null;
          created_at?: string;
          expires_at: string;
          id?: string;
          invalidated_at?: string | null;
          user_id: string;
        };
        Update: {
          code_hash?: string;
          consumed_at?: string | null;
          created_at?: string;
          expires_at?: string;
          id?: string;
          invalidated_at?: string | null;
          user_id?: string;
        };
        Relationships: [];
      };
      telegram_links: {
        Row: {
          chat_id: number;
          linked_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          chat_id: number;
          linked_at?: string;
          user_id: string;
        };
        Update: {
          chat_id?: number;
          linked_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      telegram_processed_updates: {
        Row: {
          processed_at: string;
          update_id: number;
        };
        ComputedFields: never;
        Insert: {
          processed_at?: string;
          update_id: number;
        };
        Update: {
          processed_at?: string;
          update_id?: number;
        };
        Relationships: [];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      acquire_collection_run: {
        Args: { p_stale_before: string; p_trigger: string };
        Returns: {
          acquired: boolean;
          run_id: string;
        }[];
      };
      change_job_application_stage: {
        Args: {
          p_expected_stage: string;
          p_job_id: string;
          p_profile_id: string;
          p_request_id: string;
          p_to_stage: string;
        };
        Returns: {
          outcome: string;
          stage: string;
        }[];
      };
      consume_telegram_link_code: {
        Args: { p_chat_id: number; p_code_hash: string; p_update_id: number };
        Returns: string;
      };
      create_telegram_link_code: {
        Args: { p_code_hash: string; p_ttl_seconds?: number; p_user_id: string };
        Returns: string;
      };
      is_app_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      persist_completed_opportunity_research_dossier: {
        Args: {
          p_expires_at: string;
          p_job_id: string;
          p_profile_id: string;
          p_research_fingerprint: string;
          p_researched_at: string;
          p_schema_version: string;
          p_sources: Json;
          p_structured_result: Json;
          p_synthesis_model: string;
        };
        Returns: {
          created_at: string;
          error_classification: string | null;
          expires_at: string | null;
          id: string;
          job_id: string;
          profile_id: string;
          research_fingerprint: string;
          research_provider: string;
          researched_at: string | null;
          schema_version: string;
          status: string;
          structured_result: Json | null;
          synthesis_model: string | null;
          synthesis_provider: string | null;
          updated_at: string;
        };
        SetofOptions: {
          from: '*';
          to: 'opportunity_research_dossiers';
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      try_lock_application_kit: {
        Args: { p_job_id: string; p_profile_id: string; p_stale_seconds?: number };
        Returns: string;
      };
      undo_job_application_stage: {
        Args: {
          p_expected_stage: string;
          p_job_id: string;
          p_profile_id: string;
          p_request_id: string;
        };
        Returns: {
          outcome: string;
          stage: string;
        }[];
      };
      unlink_telegram: { Args: { p_user_id: string }; Returns: undefined };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema['Tables'] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema['Enums'] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema['CompositeTypes'] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const;
