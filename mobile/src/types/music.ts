export type SourceType = 'youtube' | 'audius' | 'archive' | 'reels' | 'catalog' | 'direct' | 'local' | 'demo';

export interface Track {
  id: string;
  title: string;
  artist: string;
  album?: string;
  artwork?: string;
  durationMs: number;
  previewDurationMs?: number;
  sourceType: SourceType;
  sourceUrl?: string;
  streamUrl?: string | null;
  previewUrl?: string | null;
  localUri?: string;
  mimeType?: string;
  isFullTrack?: boolean;
  addedAt?: number;
}

export interface Playlist {
  id: string;
  name: string;
  description?: string;
  coverArtwork?: string;
  trackIds: string[];
  createdAt: number;
  updatedAt: number;
}

export interface JamMember {
  id: string;
  name: string;
  isHost: boolean;
  joinedAt: number;
}

export interface JamPlaybackState {
  track: Track | null;
  isPlaying: boolean;
  positionMs: number;
  updatedAt: number;
}

export interface JamRoomState {
  code: string;
  hostId: string;
  createdAt: number;
  serverNow: number;
  playback: JamPlaybackState;
  queue: Track[];
  members: JamMember[];
}

export interface JamReaction {
  id: string;
  senderId: string;
  senderName: string;
  emoji: string;
  message?: string;
  createdAt: number;
}

export type ThemeId = 'pulse-violet' | 'crimson-velvet' | 'arctic-aurora' | 'amber-vinyl';

export interface AppTheme {
  id: ThemeId;
  name: string;
  tagline: string;
  bg: string;
  bgElevated: string;
  surface: string;
  surfaceHigh: string;
  border: string;
  primary: string;
  primaryText: string;
  secondary: string;
  accentSoft: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  danger: string;
  success: string;
  gradientTop: string;
  gradientBottom: string;
}
