// editor
export { Editor } from './ui/Editor';
export { useEditor } from './core/store';
export { defaultProject, builtinPresets, builtinExpressions, COMP, compOf, presetPreviewProject } from './core/defaults';
export { packProject, packPresets, unpackPresets } from './core/presetRefs';
export { installPublicApi } from './core/publicApi';
export { fetchCatalog, hasBackend, supabase } from './core/catalog';
export { sceneAt } from './core/scene';
export { EFFECTS } from './core/effects';
export { MODIFIER_KINDS } from './core/types';
export { MascotThumb, Shapes } from './ui/Mascot';
export type { SceneItem } from './core/scene';
export { activeTimeline } from './core/types';
export { smoke } from './smoke';
export type { Project, Preset, Expression, Timeline } from './core/types';

// shared app shell
export * from './kit';
export { startTour, startTourWhenReady, hasSeenTour } from './kit/tour';
export { TourMenu, type TourEntry } from './kit/TourMenu';
export type { DriveStep } from 'driver.js';

// cloud
export { api, ApiError } from './cloud/client';
export { projectsApi, assetsApi, communityApi, splashApi, adminApi, copilotApi, authApi, mcpApi } from './cloud/api';
export type { McpConsent, McpLive, McpMode, McpOverview, McpProposal } from './cloud/api';
export { useMcpLive } from './cloud/useMcpLive';
export { useMcpConsole, MCP_CLIENTS, MODE_LABEL } from './cloud/useMcpConsole';
export { CopyButton } from './ui/McpPanel';
export { McpPanel } from './ui/McpPanel';
export type { CopilotAdminView, CopilotConfig, CopilotKeyRow, MailSendResult, MailStatus } from './cloud/api';
export { useSession, auth, consumeAuthError } from './cloud/auth';
export { useAsync } from './cloud/useAsync';
export { usePageViews, routeOf } from './cloud/usePageViews';
export { useAutosave } from './cloud/useAutosave';
export { Splashscreen } from './cloud/Splashscreen';
export { ProjectThumb, AssetThumb } from './cloud/Thumb';
export { FrontDoor, LiveCharacter } from './puppet/Picture';
export { CHARACTERS } from './puppet/characters';
export type { Mounted } from './puppet/player';
export { AssetPreview } from './cloud/AssetPreview';
export { ProjectCard, AssetCard } from './cloud/cards';
export { WhatsNewButton } from './kit/WhatsNew';
export { LegalPage, type LegalDoc } from './kit/Legal';
export { Icon, type IconName } from './ui/bits';
export { Tooltips } from './ui/Tooltips';
export { RELEASES, LATEST_RELEASE, configureWhatsNew, markWhatsNewSeen, unseenReleases, type Release, type WhatsNewItem } from './whatsNew';
export { PublishDialog } from './cloud/PublishDialog';
export type * from './cloud/types';
