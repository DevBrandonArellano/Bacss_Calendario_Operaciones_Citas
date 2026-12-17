export type AuditActionCode =
  | "login"
  | "login_failed"
  | "logout"
  | "create"
  | "read"
  | "update"
  | "delete"
  | "download"
  | "permission_change"
  | "export";

export interface AuditLogEntry {
  id: string;
  user: string | null;
  user_name: string;
  user_email: string;
  action: AuditActionCode;
  action_label: string;
  entity_type: string;
  entity_id: string;
  entity_label: string;
  changes: Record<string, unknown>;
  ip_address: string | null;
  correlation_id: string;
  created_at: string;
}

export interface AuditFilters {
  date_from?: string;
  date_to?: string;
  user?: string;
  action?: string;
  entity_type?: string;
  request_id?: string;
}

export interface AuditFacets {
  entity_types: string[];
  actions: { value: string; label: string }[];
  users: { id: string; email: string; name: string }[];
}
