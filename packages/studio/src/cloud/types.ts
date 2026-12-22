/** Shapes the API returns. Kept next to the client so both apps agree on them. */

export type UserRole = 'user' | 'admin';
export type Visibility = 'private' | 'public';
export type AssetKind = 'preset' | 'expression';
export type AssetSource = 'builtin' | 'official' | 'user' | 'community';
export type AssetStatus = 'draft' | 'pending_review' | 'published' | 'rejected' | 'archived';
export type SplashStatus = 'draft' | 'published' | 'archived';

export interface SessionUser { id: string; email: string | null; role: UserRole; /** What's New: the newest release version this person has seen */ lastSeenRelease?: string | null; name?: string | null; avatarUrl?: string | null }

export interface Profile {
  id: string; role: UserRole; username: string | null; avatarUrl: string | null;
  email?: string | null; createdAt: string; updatedAt: string; lastLoginAt: string | null;
}

export interface ProjectRow {
  id: string; userId: string; name: string; thumbnailUrl: string | null;
  s3Key: string; s3Bucket: string; currentVersion: number; sizeBytes: number | string;
  checksum: string | null; visibility: Visibility;
  createdAt: string; updatedAt: string; lastOpenedAt: string | null;
  /** only meaningful while public: 'edit' lets any signed-in user save to it */
  access?: 'view' | 'edit';
  viewCount?: number; duplicateCount?: number;
  /** the owner's public name — set on community and admin listings */
  owner?: string | null;
  /** the owner's avatar — set on admin listings */
  ownerAvatarUrl?: string | null;
  /**
   * A short-lived link to the project's JSON in the bucket, on every listing and on
   * `getData`. A card fetches it DIRECTLY: the API never carries the payload, and a page
   * of cards costs no requests to it at all.
   */
  dataUrl?: string;
}

/** What the community page shows in the open: most-used items and the most active creators. */
export interface PublicInsights {
  /** `owner`: the maker's public name, 'Official' for official items, null when unknown */
  topAssets: { id: string; name: string; kind: AssetKind; source: AssetSource; downloadCount: number; owner: string | null }[];
  /** ranked by public projects, then the views they earned. Names only — never an email */
  topCreators: { name: string | null; avatarUrl: string | null; projects: number; views: number; copies: number }[];
}

export interface AssetRow {
  id: string; kind: AssetKind; source: AssetSource; status: AssetStatus;
  ownerId: string | null; name: string; description: string | null; category: string | null;
  tags: string[]; thumbnailUrl: string | null; data: unknown;
  schemaVersion: number; version: number; downloadCount: number;
  reviewNote: string | null; reviewedAt: string | null; publishedAt: string | null;
  createdAt: string; updatedAt: string;
}

export interface SplashscreenRow {
  id: string; name: string; status: SplashStatus; data: unknown;
  background: string; durationMs: number; fadeMs: number;
  publishedAt: string | null; createdAt: string; updatedAt: string;
}

/** what an AI agent could not do, in its words */
export interface AgentReport {
  id: string; kind: 'failed' | 'missing' | 'confusing'; title: string; goal: string; description: string; source: 'cli' | 'mcp';
  agent: string | null; version: string | null; system: string | null; status: 'open' | 'done'; createdAt: string;
}

export interface AdminUser extends Profile {
  lastSignInAt: string | null; projectCount: number;
  /** username, else the sign-in provider's name */
  name?: string | null;
}

export interface Page<T> { items: T[]; nextCursor: string | null }

export interface Analytics {
  days: number;
  overview: {
    totalUsers: number; newUsers: number; activeUsers: number;
    totalProjects: number; projectsToday: number;
    communityPresets: number; communityExpressions: number;
    officialPublished: number; pendingReview: number;
  };
  growth: {
    users: { date: string; count: number }[];
    projects: { date: string; count: number }[];
    deltas: { users: number | null; projects: number | null };
  };
  insights: {
    topAssets: { id: string; name: string; kind: AssetKind; source: AssetSource; downloadCount: number }[];
    topCreators: { userId: string; username: string | null; projects: number }[];
  };
}

// --- admin analytics -----------------------------------------------------------------

/** A dense per-day series: a quiet day is a zero, never a missing point. */
export interface DayPoint { date: string }

/**
 * Page analytics, the shape Vercel's Web Analytics answers: how much traffic, from where,
 * to which pages, and how people move between them. `visitors` is a daily-rotating salted
 * hash — it counts people within a day and cannot follow one across days.
 */
export interface Traffic {
  days: number;
  app: 'web' | 'admin';
  totals: { views: number; visitors: number; signedInVisitors: number; entries: number; viewsPerVisitor: number };
  deltas: { views: number | null; visitors: number | null };
  series: (DayPoint & { views: number; visitors: number })[];
  topPages: { path: string; views: number; visitors: number; signedIn: number }[];
  referrers: { source: string; views: number; visitors: number }[];
  devices: { device: string; views: number }[];
  /** the page people were on, and the one they opened next */
  flows: { from: string; to: string; views: number }[];
}

/** MCP usage, from the audit trail every capability call already writes. */
export interface McpUsage {
  days: number;
  totals: {
    calls: number; people: number; projects: number; failed: number; errorRate: number;
    p50Ms: number; p95Ms: number;
    connectedPeople: number; oauthGrants: number; personalTokens: number;
  };
  deltas: { calls: number | null; people: number | null };
  series: (DayPoint & { calls: number; people: number; failed: number })[];
  /** grouped by the app's name: one app that registered twice is one row (`installs`) */
  clients: { name: string; installs: number; calls: number; people: number; failed: number; lastUsedAt: string }[];
  capabilities: { capability: string; calls: number; people: number; failed: number; avgMs: number }[];
  errors: { code: string; calls: number }[];
  recent: { capability: string; ok: boolean; error: string | null; durationMs: number | null; client: string; at: string }[];
}
