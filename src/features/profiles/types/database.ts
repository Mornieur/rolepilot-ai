import type { Database as GeneratedDatabase } from './database.generated';

// Tables added from E2 on use the types generated from the local schema (`npm run db:types`);
// older tables keep their reviewed hand-written rows.
type GeneratedTables = GeneratedDatabase['public']['Tables'];
export type CandidateResumeRow = GeneratedTables['candidate_resumes']['Row'];
export type ApplicationKitRow = GeneratedTables['application_kits']['Row'];
export type JobApplicationRow = GeneratedTables['job_applications']['Row'];
export type TelegramLinkRow = GeneratedTables['telegram_links']['Row'];
export type JobApplicationEventRow = GeneratedTables['job_application_events']['Row'];

export type CandidateProfileRow = {
  id: string;
  user_id?: string | null;
  name: string;
  desired_roles: string[] | null;
  accepted_seniorities: string[] | null;
  required_skills: string[] | null;
  preferred_skills: string[] | null;
  excluded_skills: string[] | null;
  accepted_work_models: string[] | null;
  locations: string[] | null;
  seniority_blocking?: boolean;
  remote_scope?: string;
  required_coverage_percent?: number;
  created_at: string;
  updated_at: string;
};
export type AppUserRow = {
  user_id: string;
  display_name: string | null;
  role: 'admin' | 'user';
  created_at: string;
  updated_at: string;
};

export type TargetCompanyRow = {
  id: string;
  name: string;
  provider: string;
  board_identifier: string;
  careers_url: string | null;
  enabled: boolean;
  priority: string;
  created_at: string;
  updated_at: string;
};

export type PersistedJobRow = {
  id: string;
  provider: string;
  target_company_id: string | null;
  owner_profile_id?: string | null;
  company_name?: string | null;
  source_platform?: string | null;
  external_id: string;
  title: string;
  location: string | null;
  description_text: string | null;
  original_url: string;
  source_updated_at: string | null;
  language: string | null;
  departments: string[] | null;
  offices: string[] | null;
  first_seen_at: string;
  last_seen_at: string;
  created_at: string;
  updated_at: string;
  is_active?: boolean;
  missing_successful_runs?: number;
  closed_at?: string | null;
};
export type JobUserStatusRow = {
  id: string;
  profile_id: string;
  job_id: string;
  status: string;
  notes: string | null;
  created_at: string;
  updated_at: string;
};
export type JobAiAnalysisRow = {
  id: string;
  profile_id: string;
  job_id: string;
  provider: string;
  model: string;
  schema_version: string;
  result: unknown;
  recommendation: string;
  confidence: string;
  latency_ms: number | null;
  input_tokens: number | null;
  output_tokens: number | null;
  total_tokens: number | null;
  input_fingerprint: string | null;
  created_at: string;
};
export type OpportunityResearchDossierRow = {
  id: string;
  profile_id: string;
  job_id: string;
  schema_version: string;
  status: 'pending' | 'completed' | 'failed';
  research_fingerprint: string;
  structured_result: unknown | null;
  research_provider: 'tavily';
  synthesis_provider: 'gemini' | null;
  synthesis_model: string | null;
  researched_at: string | null;
  expires_at: string | null;
  error_classification: string | null;
  created_at: string;
  updated_at: string;
};
export type OpportunityResearchSourceRow = {
  id: string;
  dossier_id: string;
  tier: number;
  source_kind: string;
  title: string;
  organization: string | null;
  domain: string;
  url: string;
  published_at: string | null;
  collected_at: string;
  evidence_scopes: string[] | null;
  normalized_excerpt: string;
  evidence_classification: string;
};
export type CollectionRunRow = {
  id: string;
  trigger: string;
  status: string;
  started_at: string;
  finished_at: string | null;
  companies_attempted: number;
  companies_succeeded: number;
  companies_failed: number;
  discovered_count: number;
  created_count: number;
  updated_count: number;
  unchanged_count: number;
  malformed_count: number;
  skipped_count: number;
  company_results: unknown;
};
export type JobNotificationEventRow = {
  id: string;
  profile_id: string;
  job_id: string;
  event_type: 'new_eligible_job';
  status: 'pending' | 'delivered' | 'failed' | 'skipped';
  priority: 'excellent' | 'good' | 'review';
  deterministic_score: number;
  channel: string | null;
  attempt_count: number;
  last_attempt_at: string | null;
  delivered_at: string | null;
  error_classification:
    | 'configuration'
    | 'timeout'
    | 'unauthorized'
    | 'rate_limit'
    | 'bad_request'
    | 'telegram_unavailable'
    | 'persistence_failure'
    | 'unknown'
    | 'recipient_not_linked'
    | 'created_before_link'
    | null;
  created_at: string;
};

export type Database = {
  public: {
    Tables: {
      app_users: {
        Row: AppUserRow;
        Insert: Omit<AppUserRow, 'created_at' | 'updated_at'>;
        Update: Partial<Omit<AppUserRow, 'user_id' | 'created_at' | 'updated_at'>>;
        Relationships: [];
      };
      candidate_profiles: {
        Row: CandidateProfileRow;
        Insert: Omit<CandidateProfileRow, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<CandidateProfileRow, 'id' | 'created_at' | 'updated_at'>>;
        Relationships: [];
      };
      candidate_resumes: {
        Row: CandidateResumeRow;
        Insert: GeneratedTables['candidate_resumes']['Insert'];
        Update: GeneratedTables['candidate_resumes']['Update'];
        Relationships: [];
      };
      telegram_links: {
        Row: TelegramLinkRow;
        Insert: GeneratedTables['telegram_links']['Insert'];
        Update: GeneratedTables['telegram_links']['Update'];
        Relationships: [];
      };
      application_kits: {
        Row: ApplicationKitRow;
        Insert: GeneratedTables['application_kits']['Insert'];
        Update: GeneratedTables['application_kits']['Update'];
        Relationships: [];
      };
      job_applications: {
        Row: JobApplicationRow;
        Insert: GeneratedTables['job_applications']['Insert'];
        Update: GeneratedTables['job_applications']['Update'];
        Relationships: [];
      };
      job_application_events: {
        Row: JobApplicationEventRow;
        Insert: GeneratedTables['job_application_events']['Insert'];
        Update: GeneratedTables['job_application_events']['Update'];
        Relationships: [];
      };
      application_kit_locks: {
        Row: GeneratedTables['application_kit_locks']['Row'];
        Insert: GeneratedTables['application_kit_locks']['Insert'];
        Update: GeneratedTables['application_kit_locks']['Update'];
        Relationships: [];
      };
      target_companies: {
        Row: TargetCompanyRow;
        Insert: Omit<TargetCompanyRow, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<TargetCompanyRow, 'id' | 'created_at' | 'updated_at'>>;
        Relationships: [];
      };
      jobs: {
        Row: PersistedJobRow;
        Insert: Omit<PersistedJobRow, 'id' | 'created_at' | 'updated_at'> & { id?: string };
        Update: Partial<Omit<PersistedJobRow, 'id' | 'created_at' | 'updated_at'>>;
        Relationships: [];
      };
      job_user_statuses: {
        Row: JobUserStatusRow;
        Insert: Omit<JobUserStatusRow, 'id' | 'created_at' | 'updated_at' | 'notes'> & {
          id?: string;
          notes?: string | null;
        };
        Update: Partial<Omit<JobUserStatusRow, 'id' | 'created_at' | 'updated_at'>>;
        Relationships: [];
      };
      job_ai_analyses: {
        Row: JobAiAnalysisRow;
        Insert: Omit<JobAiAnalysisRow, 'id' | 'created_at'> & { id?: string; created_at?: string };
        Update: never;
        Relationships: [];
      };
      opportunity_research_dossiers: {
        Row: OpportunityResearchDossierRow;
        Insert: Omit<OpportunityResearchDossierRow, 'id' | 'created_at' | 'updated_at'> & {
          id?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<
          Omit<OpportunityResearchDossierRow, 'id' | 'profile_id' | 'job_id' | 'created_at'>
        >;
        Relationships: [];
      };
      opportunity_research_sources: {
        Row: OpportunityResearchSourceRow;
        Insert: Omit<OpportunityResearchSourceRow, 'id' | 'collected_at'> & {
          id?: string;
          collected_at?: string;
        };
        Update: never;
        Relationships: [];
      };
      collection_runs: {
        Row: CollectionRunRow;
        Insert: Omit<
          CollectionRunRow,
          | 'id'
          | 'started_at'
          | 'finished_at'
          | 'companies_attempted'
          | 'companies_succeeded'
          | 'companies_failed'
          | 'discovered_count'
          | 'created_count'
          | 'updated_count'
          | 'unchanged_count'
          | 'malformed_count'
          | 'skipped_count'
          | 'company_results'
        > &
          Partial<
            Pick<
              CollectionRunRow,
              | 'finished_at'
              | 'companies_attempted'
              | 'companies_succeeded'
              | 'companies_failed'
              | 'discovered_count'
              | 'created_count'
              | 'updated_count'
              | 'unchanged_count'
              | 'malformed_count'
              | 'skipped_count'
              | 'company_results'
            >
          >;
        Update: Partial<Omit<CollectionRunRow, 'id' | 'trigger' | 'started_at'>>;
        Relationships: [];
      };
      job_notification_events: {
        Row: JobNotificationEventRow;
        Insert: Omit<
          JobNotificationEventRow,
          | 'id'
          | 'created_at'
          | 'attempt_count'
          | 'last_attempt_at'
          | 'delivered_at'
          | 'error_classification'
          | 'channel'
        > &
          Partial<
            Pick<
              JobNotificationEventRow,
              | 'id'
              | 'created_at'
              | 'attempt_count'
              | 'last_attempt_at'
              | 'delivered_at'
              | 'error_classification'
              | 'channel'
            >
          >;
        Update: Partial<
          Omit<
            JobNotificationEventRow,
            'id' | 'profile_id' | 'job_id' | 'event_type' | 'created_at'
          >
        >;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: {
      try_lock_application_kit: GeneratedDatabase['public']['Functions']['try_lock_application_kit'];
      change_job_application_stage: GeneratedDatabase['public']['Functions']['change_job_application_stage'];
      undo_job_application_stage: GeneratedDatabase['public']['Functions']['undo_job_application_stage'];
      create_telegram_link_code: GeneratedDatabase['public']['Functions']['create_telegram_link_code'];
      consume_telegram_link_code: GeneratedDatabase['public']['Functions']['consume_telegram_link_code'];
      unlink_telegram: GeneratedDatabase['public']['Functions']['unlink_telegram'];
      acquire_collection_run: {
        Args: { p_trigger: string; p_stale_before: string };
        Returns: { run_id: string | null; acquired: boolean }[];
      };
      persist_completed_opportunity_research_dossier: {
        Args: {
          p_profile_id: string;
          p_job_id: string;
          p_schema_version: string;
          p_research_fingerprint: string;
          p_structured_result: unknown;
          p_synthesis_model: string;
          p_researched_at: string;
          p_expires_at: string;
          p_sources: unknown;
        };
        Returns: OpportunityResearchDossierRow;
      };
    };
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
