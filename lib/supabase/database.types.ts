export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  public: {
    Tables: {
      artwork_licenses: {
        Row: {
          artwork_id: string;
          asset_sha256: string | null;
          checked_at: string;
          created_at: string;
          credit: string;
          eligibility: string;
          evidence: NonNullable<Json>;
          evidence_url: string;
          id: string;
          license_code: string;
          scope: NonNullable<Json>;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          artwork_id: string;
          asset_sha256?: string | null;
          checked_at?: string;
          created_at?: string;
          credit: string;
          eligibility: string;
          evidence: NonNullable<Json>;
          evidence_url: string;
          id?: string;
          license_code: string;
          scope?: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          artwork_id?: string;
          asset_sha256?: string | null;
          checked_at?: string;
          created_at?: string;
          credit?: string;
          eligibility?: string;
          evidence?: NonNullable<Json>;
          evidence_url?: string;
          id?: string;
          license_code?: string;
          scope?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artwork_licenses_workspace_id_artwork_id_fkey";
            columns: ["workspace_id", "artwork_id"];
            isOneToOne: false;
            referencedRelation: "artworks";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "artwork_licenses_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      artwork_matches: {
        Row: {
          artwork_id: string;
          blockers: NonNullable<Json>;
          created_at: string;
          crop: Json | null;
          id: string;
          license_id: string;
          passed: boolean;
          rank: number;
          ranker_version: string;
          rationale: NonNullable<Json>;
          run_id: string;
          score: number;
          subscores: NonNullable<Json>;
          verification_id: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          artwork_id: string;
          blockers?: NonNullable<Json>;
          created_at?: string;
          crop?: Json | null;
          id?: string;
          license_id: string;
          passed: boolean;
          rank: number;
          ranker_version: string;
          rationale: NonNullable<Json>;
          run_id: string;
          score: number;
          subscores: NonNullable<Json>;
          verification_id: string;
          workspace_id: string;
        };
        Update: {
          artwork_id?: string;
          blockers?: NonNullable<Json>;
          created_at?: string;
          crop?: Json | null;
          id?: string;
          license_id?: string;
          passed?: boolean;
          rank?: number;
          ranker_version?: string;
          rationale?: NonNullable<Json>;
          run_id?: string;
          score?: number;
          subscores?: NonNullable<Json>;
          verification_id?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artwork_matches_workspace_id_artwork_id_fkey";
            columns: ["workspace_id", "artwork_id"];
            isOneToOne: false;
            referencedRelation: "artworks";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "artwork_matches_workspace_id_artwork_id_license_id_fkey";
            columns: ["workspace_id", "artwork_id", "license_id"];
            isOneToOne: false;
            referencedRelation: "artwork_licenses";
            referencedColumns: ["workspace_id", "artwork_id", "id"];
          },
          {
            foreignKeyName: "artwork_matches_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artwork_matches_workspace_id_run_id_fkey";
            columns: ["workspace_id", "run_id"];
            isOneToOne: false;
            referencedRelation: "pipeline_runs";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "artwork_matches_workspace_id_verification_id_fkey";
            columns: ["workspace_id", "verification_id"];
            isOneToOne: false;
            referencedRelation: "quotation_verifications";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      artwork_providers: {
        Row: {
          adapter: string;
          created_at: string;
          enabled: boolean;
          id: string;
          rights_mapping_version: string;
          settings: NonNullable<Json>;
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          adapter: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          rights_mapping_version?: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
          version?: number;
          workspace_id: string;
        };
        Update: {
          adapter?: string;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          rights_mapping_version?: string;
          settings?: NonNullable<Json>;
          updated_at?: string;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artwork_providers_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      artworks: {
        Row: {
          cached_path: string | null;
          checked_at: string;
          created_at: string;
          external_id: string;
          height: number | null;
          id: string;
          image_url: string;
          metadata: NonNullable<Json>;
          object_url: string;
          perceptual_hash: string | null;
          provider_id: string;
          sha256: string | null;
          updated_at: string;
          width: number | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          cached_path?: string | null;
          checked_at?: string;
          created_at?: string;
          external_id: string;
          height?: number | null;
          id?: string;
          image_url: string;
          metadata: NonNullable<Json>;
          object_url: string;
          perceptual_hash?: string | null;
          provider_id: string;
          sha256?: string | null;
          updated_at?: string;
          width?: number | null;
          workspace_id: string;
        };
        Update: {
          cached_path?: string | null;
          checked_at?: string;
          created_at?: string;
          external_id?: string;
          height?: number | null;
          id?: string;
          image_url?: string;
          metadata?: NonNullable<Json>;
          object_url?: string;
          perceptual_hash?: string | null;
          provider_id?: string;
          sha256?: string | null;
          updated_at?: string;
          width?: number | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "artworks_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "artworks_workspace_id_provider_id_fkey";
            columns: ["workspace_id", "provider_id"];
            isOneToOne: false;
            referencedRelation: "artwork_providers";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      asset_uploads: {
        Row: {
          content_type: string;
          created_at: string;
          expires_at: string;
          id: string;
          object_path: string;
          purpose: string;
          reserved_by: string | null;
          sha256: string;
          size_bytes: number;
          status: string;
          uploaded_at: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          content_type: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          object_path: string;
          purpose: string;
          reserved_by?: string | null;
          sha256: string;
          size_bytes: number;
          status?: string;
          uploaded_at?: string | null;
          workspace_id: string;
        };
        Update: {
          content_type?: string;
          created_at?: string;
          expires_at?: string;
          id?: string;
          object_path?: string;
          purpose?: string;
          reserved_by?: string | null;
          sha256?: string;
          size_bytes?: number;
          status?: string;
          uploaded_at?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "asset_uploads_reserved_by_fkey";
            columns: ["reserved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "asset_uploads_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      authors: {
        Row: {
          aliases: NonNullable<Json>;
          authority_url: string | null;
          birth_year: number | null;
          created_at: string;
          death_year: number | null;
          display_name: string;
          id: string;
          identity_key: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          aliases?: NonNullable<Json>;
          authority_url?: string | null;
          birth_year?: number | null;
          created_at?: string;
          death_year?: number | null;
          display_name: string;
          id?: string;
          identity_key: string;
          workspace_id: string;
        };
        Update: {
          aliases?: NonNullable<Json>;
          authority_url?: string | null;
          birth_year?: number | null;
          created_at?: string;
          death_year?: number | null;
          display_name?: string;
          id?: string;
          identity_key?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "authors_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      branding_configs: {
        Row: {
          created_at: string;
          created_by: string | null;
          id: string;
          logo_path: string | null;
          logo_upload_id: string | null;
          palette: NonNullable<Json>;
          revision: number;
          typography: NonNullable<Json>;
          watermark: NonNullable<Json>;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          logo_path?: string | null;
          logo_upload_id?: string | null;
          palette: NonNullable<Json>;
          revision: number;
          typography: NonNullable<Json>;
          watermark?: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          id?: string;
          logo_path?: string | null;
          logo_upload_id?: string | null;
          palette?: NonNullable<Json>;
          revision?: number;
          typography?: NonNullable<Json>;
          watermark?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "branding_configs_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "branding_configs_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "branding_configs_workspace_id_logo_upload_id_fkey";
            columns: ["workspace_id", "logo_upload_id"];
            isOneToOne: false;
            referencedRelation: "asset_uploads";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      execution_logs: {
        Row: {
          actor_id: string | null;
          actor_role: string | null;
          created_at: string;
          details: NonNullable<Json>;
          event: string;
          id: string;
          level: string;
          trace_id: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          actor_id?: string | null;
          actor_role?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          event: string;
          id?: string;
          level?: string;
          trace_id?: string | null;
          workspace_id: string;
        };
        Update: {
          actor_id?: string | null;
          actor_role?: string | null;
          created_at?: string;
          details?: NonNullable<Json>;
          event?: string;
          id?: string;
          level?: string;
          trace_id?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "execution_logs_actor_id_fkey";
            columns: ["actor_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "execution_logs_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      generated_posters: {
        Row: {
          asset_path: string;
          branding_id: string;
          created_at: string;
          height: number;
          id: string;
          manifest: NonNullable<Json>;
          match_id: string;
          qc_metrics: NonNullable<Json>;
          qc_status: string;
          render_key: string;
          renderer_version: string;
          run_id: string;
          sha256: string;
          template_id: string;
          width: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          asset_path: string;
          branding_id: string;
          created_at?: string;
          height: number;
          id?: string;
          manifest: NonNullable<Json>;
          match_id: string;
          qc_metrics?: NonNullable<Json>;
          qc_status?: string;
          render_key: string;
          renderer_version: string;
          run_id: string;
          sha256: string;
          template_id: string;
          width: number;
          workspace_id: string;
        };
        Update: {
          asset_path?: string;
          branding_id?: string;
          created_at?: string;
          height?: number;
          id?: string;
          manifest?: NonNullable<Json>;
          match_id?: string;
          qc_metrics?: NonNullable<Json>;
          qc_status?: string;
          render_key?: string;
          renderer_version?: string;
          run_id?: string;
          sha256?: string;
          template_id?: string;
          width?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "generated_posters_workspace_id_branding_id_fkey";
            columns: ["workspace_id", "branding_id"];
            isOneToOne: false;
            referencedRelation: "branding_configs";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "generated_posters_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "generated_posters_workspace_id_match_id_fkey";
            columns: ["workspace_id", "match_id"];
            isOneToOne: false;
            referencedRelation: "artwork_matches";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "generated_posters_workspace_id_run_id_fkey";
            columns: ["workspace_id", "run_id"];
            isOneToOne: false;
            referencedRelation: "pipeline_runs";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "generated_posters_workspace_id_template_id_fkey";
            columns: ["workspace_id", "template_id"];
            isOneToOne: false;
            referencedRelation: "poster_templates";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      pipeline_runs: {
        Row: {
          attempt: number;
          claimed_at: string | null;
          connection_id: string | null;
          created_at: string;
          due_at: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          mode: string;
          policy_snapshot: NonNullable<Json>;
          request_key: string;
          requested_by: string | null;
          schedule_id: string | null;
          slot_date: string | null;
          state: string;
          summary: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt?: number;
          claimed_at?: string | null;
          connection_id?: string | null;
          created_at?: string;
          due_at?: string | null;
          finished_at?: string | null;
          id?: string;
          kind: string;
          mode: string;
          policy_snapshot?: NonNullable<Json>;
          request_key: string;
          requested_by?: string | null;
          schedule_id?: string | null;
          slot_date?: string | null;
          state?: string;
          summary?: NonNullable<Json>;
          updated_at?: string;
          workspace_id: string;
        };
        Update: {
          attempt?: number;
          claimed_at?: string | null;
          connection_id?: string | null;
          created_at?: string;
          due_at?: string | null;
          finished_at?: string | null;
          id?: string;
          kind?: string;
          mode?: string;
          policy_snapshot?: NonNullable<Json>;
          request_key?: string;
          requested_by?: string | null;
          schedule_id?: string | null;
          slot_date?: string | null;
          state?: string;
          summary?: NonNullable<Json>;
          updated_at?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "pipeline_runs_requested_by_fkey";
            columns: ["requested_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "pipeline_runs_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      poster_flag_resolutions: {
        Row: {
          check_id: string;
          created_at: string;
          evidence: string;
          flag: string;
          id: string;
          resolved_by: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          check_id: string;
          created_at?: string;
          evidence: string;
          flag: string;
          id?: string;
          resolved_by?: string | null;
          workspace_id: string;
        };
        Update: {
          check_id?: string;
          created_at?: string;
          evidence?: string;
          flag?: string;
          id?: string;
          resolved_by?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poster_flag_resolutions_resolved_by_fkey";
            columns: ["resolved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poster_flag_resolutions_workspace_id_check_id_fkey";
            columns: ["workspace_id", "check_id"];
            isOneToOne: false;
            referencedRelation: "poster_quality_checks";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "poster_flag_resolutions_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      poster_quality_checks: {
        Row: {
          attempt: number;
          checker_version: string;
          created_at: string;
          hard_failures: NonNullable<Json>;
          id: string;
          metrics: NonNullable<Json>;
          poster_id: string;
          results: NonNullable<Json>;
          seq: number;
          soft_flags: NonNullable<Json>;
          verdict: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          attempt: number;
          checker_version: string;
          created_at?: string;
          hard_failures: NonNullable<Json>;
          id?: string;
          metrics: NonNullable<Json>;
          poster_id: string;
          results: NonNullable<Json>;
          seq?: never;
          soft_flags: NonNullable<Json>;
          verdict: string;
          workspace_id: string;
        };
        Update: {
          attempt?: number;
          checker_version?: string;
          created_at?: string;
          hard_failures?: NonNullable<Json>;
          id?: string;
          metrics?: NonNullable<Json>;
          poster_id?: string;
          results?: NonNullable<Json>;
          seq?: never;
          soft_flags?: NonNullable<Json>;
          verdict?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poster_quality_checks_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poster_quality_checks_workspace_id_poster_id_fkey";
            columns: ["workspace_id", "poster_id"];
            isOneToOne: false;
            referencedRelation: "generated_posters";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      poster_templates: {
        Row: {
          created_at: string;
          created_by: string | null;
          enabled: boolean;
          id: string;
          revision: number;
          slug: string;
          spec: NonNullable<Json>;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          id?: string;
          revision: number;
          slug: string;
          spec: NonNullable<Json>;
          workspace_id: string;
        };
        Update: {
          created_at?: string;
          created_by?: string | null;
          enabled?: boolean;
          id?: string;
          revision?: number;
          slug?: string;
          spec?: NonNullable<Json>;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poster_templates_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poster_templates_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          locale: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          avatar_path?: string | null;
          created_at?: string;
          display_name: string;
          id: string;
          locale?: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          avatar_path?: string | null;
          created_at?: string;
          display_name?: string;
          id?: string;
          locale?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [];
      };
      quotation_sources: {
        Row: {
          access_mode: string;
          adapter: string;
          base_url: string | null;
          checked_at: string | null;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          permissions: NonNullable<Json>;
          settings: NonNullable<Json>;
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          access_mode?: string;
          adapter: string;
          base_url?: string | null;
          checked_at?: string | null;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name: string;
          permissions?: NonNullable<Json>;
          settings?: NonNullable<Json>;
          updated_at?: string;
          version?: number;
          workspace_id: string;
        };
        Update: {
          access_mode?: string;
          adapter?: string;
          base_url?: string | null;
          checked_at?: string | null;
          created_at?: string;
          enabled?: boolean;
          id?: string;
          name?: string;
          permissions?: NonNullable<Json>;
          settings?: NonNullable<Json>;
          updated_at?: string;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quotation_sources_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      quotation_verifications: {
        Row: {
          checked_at: string;
          created_at: string;
          display_text: string | null;
          evidence: NonNullable<Json>;
          id: string;
          quote_id: string;
          resolved_citation: NonNullable<Json>;
          reuse_status: string;
          reviewer_id: string | null;
          scope: NonNullable<Json>;
          seq: number;
          status: string;
          verifier_version: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          checked_at?: string;
          created_at?: string;
          display_text?: string | null;
          evidence?: NonNullable<Json>;
          id?: string;
          quote_id: string;
          resolved_citation?: NonNullable<Json>;
          reuse_status: string;
          reviewer_id?: string | null;
          scope?: NonNullable<Json>;
          seq?: never;
          status: string;
          verifier_version: string;
          workspace_id: string;
        };
        Update: {
          checked_at?: string;
          created_at?: string;
          display_text?: string | null;
          evidence?: NonNullable<Json>;
          id?: string;
          quote_id?: string;
          resolved_citation?: NonNullable<Json>;
          reuse_status?: string;
          reviewer_id?: string | null;
          scope?: NonNullable<Json>;
          seq?: never;
          status?: string;
          verifier_version?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quotation_verifications_reviewer_id_fkey";
            columns: ["reviewer_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_verifications_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotation_verifications_workspace_id_quote_id_fkey";
            columns: ["workspace_id", "quote_id"];
            isOneToOne: false;
            referencedRelation: "quotation_overview";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotation_verifications_workspace_id_quote_id_fkey";
            columns: ["workspace_id", "quote_id"];
            isOneToOne: false;
            referencedRelation: "quotations";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      quotations: {
        Row: {
          author_id: string | null;
          claimed_author: string;
          created_at: string;
          created_by: string | null;
          edition: string | null;
          external_key: string | null;
          id: string;
          language: string;
          locator: string | null;
          normalized_hash: string;
          raw_text: string;
          retired_at: string | null;
          retired_reason: string | null;
          retrieved_at: string;
          source_id: string;
          source_url: string | null;
          supersedes_id: string | null;
          topics: NonNullable<Json>;
          work: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          author_id?: string | null;
          claimed_author: string;
          created_at?: string;
          created_by?: string | null;
          edition?: string | null;
          external_key?: string | null;
          id?: string;
          language?: string;
          locator?: string | null;
          normalized_hash: string;
          raw_text: string;
          retired_at?: string | null;
          retired_reason?: string | null;
          retrieved_at?: string;
          source_id: string;
          source_url?: string | null;
          supersedes_id?: string | null;
          topics?: NonNullable<Json>;
          work?: string | null;
          workspace_id: string;
        };
        Update: {
          author_id?: string | null;
          claimed_author?: string;
          created_at?: string;
          created_by?: string | null;
          edition?: string | null;
          external_key?: string | null;
          id?: string;
          language?: string;
          locator?: string | null;
          normalized_hash?: string;
          raw_text?: string;
          retired_at?: string | null;
          retired_reason?: string | null;
          retrieved_at?: string;
          source_id?: string;
          source_url?: string | null;
          supersedes_id?: string | null;
          topics?: NonNullable<Json>;
          work?: string | null;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "quotations_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_author_id_fkey";
            columns: ["workspace_id", "author_id"];
            isOneToOne: false;
            referencedRelation: "authors";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_source_id_fkey";
            columns: ["workspace_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "quotation_sources";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_supersedes_id_fkey";
            columns: ["workspace_id", "supersedes_id"];
            isOneToOne: false;
            referencedRelation: "quotation_overview";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_supersedes_id_fkey";
            columns: ["workspace_id", "supersedes_id"];
            isOneToOne: false;
            referencedRelation: "quotations";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
      workspace_invites: {
        Row: {
          can_publish: boolean;
          consumed_at: string | null;
          consumed_by: string | null;
          created_at: string;
          email_digest: string;
          email_hint: string;
          expires_at: string;
          id: string;
          inviter_id: string | null;
          revoked_at: string | null;
          role: string;
          token_digest: string;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          can_publish?: boolean;
          consumed_at?: string | null;
          consumed_by?: string | null;
          created_at?: string;
          email_digest: string;
          email_hint: string;
          expires_at?: string;
          id?: string;
          inviter_id?: string | null;
          revoked_at?: string | null;
          role: string;
          token_digest: string;
          workspace_id: string;
        };
        Update: {
          can_publish?: boolean;
          consumed_at?: string | null;
          consumed_by?: string | null;
          created_at?: string;
          email_digest?: string;
          email_hint?: string;
          expires_at?: string;
          id?: string;
          inviter_id?: string | null;
          revoked_at?: string | null;
          role?: string;
          token_digest?: string;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_invites_consumed_by_fkey";
            columns: ["consumed_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_invites_inviter_id_fkey";
            columns: ["inviter_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_invites_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      workspace_members: {
        Row: {
          can_publish: boolean;
          created_at: string;
          id: string;
          role: string;
          updated_at: string;
          user_id: string;
          version: number;
          workspace_id: string;
        };
        ComputedFields: never;
        Insert: {
          can_publish?: boolean;
          created_at?: string;
          id?: string;
          role: string;
          updated_at?: string;
          user_id: string;
          version?: number;
          workspace_id: string;
        };
        Update: {
          can_publish?: boolean;
          created_at?: string;
          id?: string;
          role?: string;
          updated_at?: string;
          user_id?: string;
          version?: number;
          workspace_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "workspace_members_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "workspace_members_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
        ];
      };
      workspaces: {
        Row: {
          active_branding_id: string | null;
          created_at: string;
          deleted_at: string | null;
          disabled_at: string | null;
          id: string;
          name: string;
          policy: NonNullable<Json>;
          policy_version: number;
          slug: string;
          timezone: string;
          updated_at: string;
          version: number;
        };
        ComputedFields: never;
        Insert: {
          active_branding_id?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          disabled_at?: string | null;
          id?: string;
          name: string;
          policy?: NonNullable<Json>;
          policy_version?: number;
          slug: string;
          timezone?: string;
          updated_at?: string;
          version?: number;
        };
        Update: {
          active_branding_id?: string | null;
          created_at?: string;
          deleted_at?: string | null;
          disabled_at?: string | null;
          id?: string;
          name?: string;
          policy?: NonNullable<Json>;
          policy_version?: number;
          slug?: string;
          timezone?: string;
          updated_at?: string;
          version?: number;
        };
        Relationships: [
          {
            foreignKeyName: "workspaces_active_branding_fk";
            columns: ["id", "active_branding_id"];
            isOneToOne: false;
            referencedRelation: "branding_configs";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
    };
    Views: {
      quotation_overview: {
        Row: {
          author_id: string | null;
          block_reasons: string[] | null;
          claimed_author: string;
          created_at: string;
          display_text: string | null;
          edition: string | null;
          eligible: boolean | null;
          id: string;
          language: string;
          locator: string | null;
          normalized_hash: string;
          raw_text: string;
          retired_at: string | null;
          reuse_status: string | null;
          source_id: string;
          supersedes_id: string | null;
          topics: NonNullable<Json>;
          verification_id: string | null;
          verification_status: string | null;
          verified_at: string | null;
          work: string | null;
          workspace_id: string;
        };
        ComputedFields: never;
        Relationships: [
          {
            foreignKeyName: "quotations_workspace_id_author_id_fkey";
            columns: ["workspace_id", "author_id"];
            isOneToOne: false;
            referencedRelation: "authors";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_fkey";
            columns: ["workspace_id"];
            isOneToOne: false;
            referencedRelation: "workspaces";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_source_id_fkey";
            columns: ["workspace_id", "source_id"];
            isOneToOne: false;
            referencedRelation: "quotation_sources";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_supersedes_id_fkey";
            columns: ["workspace_id", "supersedes_id"];
            isOneToOne: false;
            referencedRelation: "quotation_overview";
            referencedColumns: ["workspace_id", "id"];
          },
          {
            foreignKeyName: "quotations_workspace_id_supersedes_id_fkey";
            columns: ["workspace_id", "supersedes_id"];
            isOneToOne: false;
            referencedRelation: "quotations";
            referencedColumns: ["workspace_id", "id"];
          },
        ];
      };
    };
    Functions: {
      accept_invite: {
        Args: { p_token: string };
        Returns: {
          name: string;
          slug: string;
          workspace_id: string;
        }[];
      };
      activate_branding: {
        Args: { p_branding_id: string; p_expected_policy_version: number; p_workspace_id: string };
        Returns: {
          active_branding_id: string | null;
          created_at: string;
          deleted_at: string | null;
          disabled_at: string | null;
          id: string;
          name: string;
          policy: NonNullable<Json>;
          policy_version: number;
          slug: string;
          timezone: string;
          updated_at: string;
          version: number;
        };
        SetofOptions: {
          from: "*";
          to: "workspaces";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      claim_poster_run: {
        Args: Record<PropertyKey, never>;
        Returns: {
          attempt: number;
          claimed_at: string | null;
          connection_id: string | null;
          created_at: string;
          due_at: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          mode: string;
          policy_snapshot: NonNullable<Json>;
          request_key: string;
          requested_by: string | null;
          schedule_id: string | null;
          slot_date: string | null;
          state: string;
          summary: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        }[];
        SetofOptions: {
          from: "*";
          to: "pipeline_runs";
          isOneToOne: false;
          isSetofReturn: true;
        };
      };
      complete_asset_upload: {
        Args: { p_upload_id: string };
        Returns: {
          content_type: string;
          created_at: string;
          expires_at: string;
          id: string;
          object_path: string;
          purpose: string;
          reserved_by: string | null;
          sha256: string;
          size_bytes: number;
          status: string;
          uploaded_at: string | null;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "asset_uploads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_branding_revision: {
        Args: {
          p_logo_upload_id?: string;
          p_palette: Json;
          p_typography: Json;
          p_watermark: Json;
          p_workspace_id: string;
        };
        Returns: {
          created_at: string;
          created_by: string | null;
          id: string;
          logo_path: string | null;
          logo_upload_id: string | null;
          palette: NonNullable<Json>;
          revision: number;
          typography: NonNullable<Json>;
          watermark: NonNullable<Json>;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "branding_configs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_invite: {
        Args: { p_can_publish: boolean; p_email: string; p_role: string; p_workspace_id: string };
        Returns: {
          email_hint: string;
          expires_at: string;
          invite_id: string;
          token: string;
        }[];
      };
      create_quotation: {
        Args: {
          p_claimed_author: string;
          p_edition?: string;
          p_external_key?: string;
          p_language?: string;
          p_locator?: string;
          p_raw_text: string;
          p_retrieved_at?: string;
          p_source_id: string;
          p_source_url?: string;
          p_topics?: Json;
          p_work?: string;
          p_workspace_id: string;
        };
        Returns: {
          author_id: string | null;
          claimed_author: string;
          created_at: string;
          created_by: string | null;
          edition: string | null;
          external_key: string | null;
          id: string;
          language: string;
          locator: string | null;
          normalized_hash: string;
          raw_text: string;
          retired_at: string | null;
          retired_reason: string | null;
          retrieved_at: string;
          source_id: string;
          source_url: string | null;
          supersedes_id: string | null;
          topics: NonNullable<Json>;
          work: string | null;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "quotations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_quotation_source: {
        Args: {
          p_access_mode: string;
          p_adapter: string;
          p_base_url: string;
          p_name: string;
          p_permissions: Json;
          p_workspace_id: string;
        };
        Returns: {
          access_mode: string;
          adapter: string;
          base_url: string | null;
          checked_at: string | null;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          permissions: NonNullable<Json>;
          settings: NonNullable<Json>;
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "quotation_sources";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      create_workspace: {
        Args: { p_name: string; p_slug: string; p_timezone: string };
        Returns: {
          active_branding_id: string | null;
          created_at: string;
          deleted_at: string | null;
          disabled_at: string | null;
          id: string;
          name: string;
          policy: NonNullable<Json>;
          policy_version: number;
          slug: string;
          timezone: string;
          updated_at: string;
          version: number;
        };
        SetofOptions: {
          from: "*";
          to: "workspaces";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      delete_workspace: { Args: { p_confirm_slug: string; p_workspace_id: string }; Returns: undefined };
      finish_poster_run: {
        Args: { p_run_id: string; p_state: string; p_summary: Json };
        Returns: {
          attempt: number;
          claimed_at: string | null;
          connection_id: string | null;
          created_at: string;
          due_at: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          mode: string;
          policy_snapshot: NonNullable<Json>;
          request_key: string;
          requested_by: string | null;
          schedule_id: string | null;
          slot_date: string | null;
          state: string;
          summary: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "pipeline_runs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      readiness_probe: { Args: Record<PropertyKey, never>; Returns: boolean };
      record_artwork_matches: {
        Args: {
          p_candidates: Json;
          p_interpretation: Json;
          p_ranker_version: string;
          p_request_key: string;
          p_verification_id: string;
          p_workspace_id: string;
        };
        Returns: {
          attempt: number;
          claimed_at: string | null;
          connection_id: string | null;
          created_at: string;
          due_at: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          mode: string;
          policy_snapshot: NonNullable<Json>;
          request_key: string;
          requested_by: string | null;
          schedule_id: string | null;
          slot_date: string | null;
          state: string;
          summary: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "pipeline_runs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_quality_check: {
        Args: { p_attempt: number; p_poster_id: string; p_report: Json; p_workspace_id: string };
        Returns: {
          attempt: number;
          checker_version: string;
          created_at: string;
          hard_failures: NonNullable<Json>;
          id: string;
          metrics: NonNullable<Json>;
          poster_id: string;
          results: NonNullable<Json>;
          seq: number;
          soft_flags: NonNullable<Json>;
          verdict: string;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "poster_quality_checks";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      record_quote_verification: {
        Args: {
          p_citation: Json;
          p_display_text: string;
          p_evidence: Json;
          p_quote_id: string;
          p_reuse_status: string;
          p_scope: Json;
          p_status: string;
          p_verifier_version: string;
        };
        Returns: {
          checked_at: string;
          created_at: string;
          display_text: string | null;
          evidence: NonNullable<Json>;
          id: string;
          quote_id: string;
          resolved_citation: NonNullable<Json>;
          reuse_status: string;
          reviewer_id: string | null;
          scope: NonNullable<Json>;
          seq: number;
          status: string;
          verifier_version: string;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "quotation_verifications";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      register_generated_poster: {
        Args: {
          p_asset_path: string;
          p_branding_id: string;
          p_height: number;
          p_manifest: Json;
          p_match_id: string;
          p_render_key: string;
          p_renderer_version: string;
          p_run_id: string;
          p_sha256: string;
          p_template_id: string;
          p_width: number;
          p_workspace_id: string;
        };
        Returns: {
          asset_path: string;
          branding_id: string;
          created_at: string;
          height: number;
          id: string;
          manifest: NonNullable<Json>;
          match_id: string;
          qc_metrics: NonNullable<Json>;
          qc_status: string;
          render_key: string;
          renderer_version: string;
          run_id: string;
          sha256: string;
          template_id: string;
          width: number;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "generated_posters";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reject_asset_upload: { Args: { p_upload_id: string }; Returns: undefined };
      remove_member: { Args: { p_member_id: string }; Returns: undefined };
      request_poster_render: {
        Args: {
          p_focus?: string;
          p_match_id: string;
          p_request_key: string;
          p_template_id: string;
          p_workspace_id: string;
        };
        Returns: {
          attempt: number;
          claimed_at: string | null;
          connection_id: string | null;
          created_at: string;
          due_at: string | null;
          finished_at: string | null;
          id: string;
          kind: string;
          mode: string;
          policy_snapshot: NonNullable<Json>;
          request_key: string;
          requested_by: string | null;
          schedule_id: string | null;
          slot_date: string | null;
          state: string;
          summary: NonNullable<Json>;
          updated_at: string;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "pipeline_runs";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      reserve_asset_upload: {
        Args: {
          p_content_type: string;
          p_purpose: string;
          p_sha256: string;
          p_size_bytes: number;
          p_workspace_id: string;
        };
        Returns: {
          content_type: string;
          created_at: string;
          expires_at: string;
          id: string;
          object_path: string;
          purpose: string;
          reserved_by: string | null;
          sha256: string;
          size_bytes: number;
          status: string;
          uploaded_at: string | null;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "asset_uploads";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      resolve_quality_flag: {
        Args: { p_evidence: string; p_flag: string; p_poster_id: string };
        Returns: {
          asset_path: string;
          branding_id: string;
          created_at: string;
          height: number;
          id: string;
          manifest: NonNullable<Json>;
          match_id: string;
          qc_metrics: NonNullable<Json>;
          qc_status: string;
          render_key: string;
          renderer_version: string;
          run_id: string;
          sha256: string;
          template_id: string;
          width: number;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "generated_posters";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      retire_quotation: {
        Args: { p_quote_id: string; p_reason: string };
        Returns: {
          author_id: string | null;
          claimed_author: string;
          created_at: string;
          created_by: string | null;
          edition: string | null;
          external_key: string | null;
          id: string;
          language: string;
          locator: string | null;
          normalized_hash: string;
          raw_text: string;
          retired_at: string | null;
          retired_reason: string | null;
          retrieved_at: string;
          source_id: string;
          source_url: string | null;
          supersedes_id: string | null;
          topics: NonNullable<Json>;
          work: string | null;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "quotations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      revise_quotation: {
        Args: {
          p_claimed_author: string;
          p_edition?: string;
          p_language?: string;
          p_locator?: string;
          p_quote_id: string;
          p_raw_text: string;
          p_source_url?: string;
          p_topics?: Json;
          p_work?: string;
        };
        Returns: {
          author_id: string | null;
          claimed_author: string;
          created_at: string;
          created_by: string | null;
          edition: string | null;
          external_key: string | null;
          id: string;
          language: string;
          locator: string | null;
          normalized_hash: string;
          raw_text: string;
          retired_at: string | null;
          retired_reason: string | null;
          retrieved_at: string;
          source_id: string;
          source_url: string | null;
          supersedes_id: string | null;
          topics: NonNullable<Json>;
          work: string | null;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "quotations";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      revoke_invite: { Args: { p_invite_id: string }; Returns: undefined };
      set_artwork_provider: {
        Args: { p_adapter: string; p_enabled: boolean; p_workspace_id: string };
        Returns: {
          adapter: string;
          created_at: string;
          enabled: boolean;
          id: string;
          rights_mapping_version: string;
          settings: NonNullable<Json>;
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "artwork_providers";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_member: {
        Args: { p_can_publish: boolean; p_expected_version: number; p_member_id: string; p_role: string };
        Returns: {
          can_publish: boolean;
          created_at: string;
          id: string;
          role: string;
          updated_at: string;
          user_id: string;
          version: number;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "workspace_members";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_profile: {
        Args: { p_display_name: string; p_expected_version: number; p_locale: string };
        Returns: {
          avatar_path: string | null;
          created_at: string;
          display_name: string;
          id: string;
          locale: string;
          updated_at: string;
          version: number;
        };
        SetofOptions: {
          from: "*";
          to: "profiles";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_quotation_source: {
        Args: {
          p_access_mode: string;
          p_base_url: string;
          p_enabled: boolean;
          p_expected_version: number;
          p_name: string;
          p_permissions: Json;
          p_source_id: string;
        };
        Returns: {
          access_mode: string;
          adapter: string;
          base_url: string | null;
          checked_at: string | null;
          created_at: string;
          enabled: boolean;
          id: string;
          name: string;
          permissions: NonNullable<Json>;
          settings: NonNullable<Json>;
          updated_at: string;
          version: number;
          workspace_id: string;
        };
        SetofOptions: {
          from: "*";
          to: "quotation_sources";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
      update_workspace: {
        Args: { p_expected_version: number; p_name: string; p_timezone: string; p_workspace_id: string };
        Returns: {
          active_branding_id: string | null;
          created_at: string;
          deleted_at: string | null;
          disabled_at: string | null;
          id: string;
          name: string;
          policy: NonNullable<Json>;
          policy_version: number;
          slug: string;
          timezone: string;
          updated_at: string;
          version: number;
        };
        SetofOptions: {
          from: "*";
          to: "workspaces";
          isOneToOne: true;
          isSetofReturn: false;
        };
      };
    };
    Enums: {
      [_ in never]: never;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
