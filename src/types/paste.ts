export const ALLOWED_LANGUAGES = [
  'plaintext',
  'typescript',
  'javascript',
  'python',
  'json',
  'sql',
  'markdown',
  'bash',
  'html',
  'css',
  'yaml',
  'go',
  'rust',
] as const;

export type PasteLanguage = (typeof ALLOWED_LANGUAGES)[number];

export type PasteUnavailableReason =
  | 'NOT_FOUND'
  | 'EXPIRED'
  | 'VIEW_LIMIT_EXHAUSTED'
  | 'DELETED';

export interface CreatePasteRequest {
  content: string;
  title?: string;
  language?: PasteLanguage;
  ttl_seconds?: number;
  max_views?: number;
}

export interface CreatePasteResponse {
  id: string;
  url: string;
  title: string | null;
  language: PasteLanguage;
  expires_at: string | null;
  max_views: number | null;
  created_at: string;
}

export interface RetrievePasteResponse {
  id: string;
  content: string;
  title: string | null;
  language: PasteLanguage;
  remaining_views: number | null;
  expires_at: string | null;
  created_at: string;
  view_count: number;
  max_views: number | null;
}

export interface UserPasteSummary {
  id: string;
  url: string;
  title: string | null;
  language: PasteLanguage;
  preview: string;
  created_at: string;
  expires_at: string | null;
  max_views: number | null;
  view_count: number;
  remaining_views: number | null;
  status: 'active' | 'expired' | 'exhausted';
}

export interface ApiErrorResponse {
  error: string;
  code: string;
  details?: Record<string, string[]>;
}

export interface HealthResponse {
  ok: boolean;
  error?: string;
}
