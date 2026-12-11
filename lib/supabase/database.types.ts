export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type ProfileRow = {
  avatar_path: string | null;
  created_at: string;
  display_name: string;
  id: string;
  locale: string;
  updated_at: string;
  version: number;
};
type WorkspaceRow = {
  active_branding_id: string | null;
  created_at: string;
  deleted_at: string | null;
  disabled_at: string | null;
  id: string;
  name: string;
  policy: Json;
  policy_version: number;
  slug: string;
  timezone: string;
  updated_at: string;
  version: number;
};
type MemberRow = {
  can_publish: boolean;
  created_at: string;
  id: string;
  role: string;
  updated_at: string;
  user_id: string;
  version: number;
  workspace_id: string;
};
type InviteRow = {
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
type UploadRow = {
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
type BrandingRow = {
  created_at: string;
  created_by: string | null;
  id: string;
  logo_path: string | null;
  logo_upload_id: string | null;
  palette: Json;
  revision: number;
  typography: Json;
  watermark: Json;
  workspace_id: string;
};
type LogRow = {
  actor_id: string | null;
  actor_role: string | null;
  created_at: string;
  details: Json;
  event: string;
  id: string;
  level: string;
  trace_id: string | null;
  workspace_id: string;
};

type Table<Row> = { Row: Row; Insert: Partial<Row>; Update: Partial<Row>; Relationships: [] };

export type Database = {
  public: {
    Tables: {
      asset_uploads: Table<UploadRow>;
      branding_configs: Table<BrandingRow>;
      execution_logs: Table<LogRow>;
      profiles: Table<ProfileRow>;
      workspace_invites: Table<InviteRow>;
      workspace_members: Table<MemberRow>;
      workspaces: Table<WorkspaceRow>;
    };
    Views: { [_ in never]: never };
    Functions: {
      accept_invite: {
        Args: { p_token: string };
        Returns: { name: string; slug: string; workspace_id: string }[];
      };
      activate_branding: {
        Args: { p_branding_id: string; p_expected_policy_version: number; p_workspace_id: string };
        Returns: WorkspaceRow;
      };
      complete_asset_upload: { Args: { p_upload_id: string }; Returns: UploadRow };
      create_branding_revision: {
        Args: {
          p_logo_upload_id: string | null;
          p_palette: Json;
          p_typography: Json;
          p_watermark: Json;
          p_workspace_id: string;
        };
        Returns: BrandingRow;
      };
      create_invite: {
        Args: { p_can_publish: boolean; p_email: string; p_role: string; p_workspace_id: string };
        Returns: { email_hint: string; expires_at: string; invite_id: string; token: string }[];
      };
      create_workspace: {
        Args: { p_name: string; p_slug: string; p_timezone: string };
        Returns: WorkspaceRow;
      };
      delete_workspace: { Args: { p_confirm_slug: string; p_workspace_id: string }; Returns: undefined };
      readiness_probe: { Args: never; Returns: boolean };
      reject_asset_upload: { Args: { p_upload_id: string }; Returns: undefined };
      remove_member: { Args: { p_member_id: string }; Returns: undefined };
      reserve_asset_upload: {
        Args: {
          p_content_type: string;
          p_purpose: string;
          p_sha256: string;
          p_size_bytes: number;
          p_workspace_id: string;
        };
        Returns: UploadRow;
      };
      revoke_invite: { Args: { p_invite_id: string }; Returns: undefined };
      update_member: {
        Args: { p_can_publish: boolean; p_expected_version: number; p_member_id: string; p_role: string };
        Returns: MemberRow;
      };
      update_profile: {
        Args: { p_display_name: string; p_expected_version: number; p_locale: string };
        Returns: ProfileRow;
      };
      update_workspace: {
        Args: { p_expected_version: number; p_name: string; p_timezone: string; p_workspace_id: string };
        Returns: WorkspaceRow;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};
