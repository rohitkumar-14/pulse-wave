import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import { Platform } from 'react-native';
import { Playlist, ThemeId, Track } from '../types/music';
import { DEFAULT_SERVER_URL } from './api';

const STORAGE_KEY = '@pulsewave/state/v1';

export interface PersistedAppState {
  themeId: ThemeId;
  serverUrl: string;
  userName: string;
  tracksById: Record<string, Track>;
  likedIds: string[];
  playlists: Playlist[];
  recentIds: string[];
}

export const DEFAULT_PERSISTED_STATE: PersistedAppState = {
  themeId: 'pulse-violet',
  serverUrl: DEFAULT_SERVER_URL,
  userName: 'Listener',
  tracksById: {},
  likedIds: [],
  playlists: [],
  recentIds: [],
};

export async function loadPersistedState(): Promise<PersistedAppState> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PERSISTED_STATE;
    const parsed = JSON.parse(raw);
    return {
      ...DEFAULT_PERSISTED_STATE,
      ...parsed,
      tracksById: parsed.tracksById || {},
      likedIds: Array.isArray(parsed.likedIds) ? parsed.likedIds : [],
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : [],
      recentIds: Array.isArray(parsed.recentIds) ? parsed.recentIds : [],
    };
  } catch {
    return DEFAULT_PERSISTED_STATE;
  }
}

export async function savePersistedState(state: PersistedAppState): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota / transient write errors
  }
}

function getTracksDirectory(): Directory {
  const dir = new Directory(Paths.document, 'pulsewave_tracks');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function getExtensionFromTrack(track: Track): string {
  const url = track.streamUrl || track.previewUrl || '';
  if (url.includes('.mp3') || track.mimeType === 'audio/mpeg') return '.mp3';
  if (url.includes('.wav') || track.mimeType === 'audio/wav') return '.wav';
  if (url.includes('.ogg') || track.mimeType === 'audio/ogg') return '.ogg';
  return '.m4a';
}

export async function downloadTrackAudioToPhone(track: Track): Promise<string> {
  if (Platform.OS === 'web') {
    throw new Error('Offline mobile storage is available on Android and iOS devices.');
  }

  const remoteUrl = track.streamUrl || track.previewUrl;
  if (!remoteUrl) {
    throw new Error('No downloadable audio URL available for this track.');
  }

  const dir = getTracksDirectory();
  const safeName = track.id.replace(/[^a-zA-Z0-9_-]/g, '_');
  const ext = getExtensionFromTrack(track);
  const destFile = new File(dir, `${safeName}${ext}`);

  const downloaded = await File.downloadFileAsync(remoteUrl, destFile, { idempotent: true });
  return downloaded.uri;
}

export async function importAudioFileToPhone(sourceUri: string, trackId: string, originalName?: string): Promise<string> {
  if (Platform.OS === 'web') {
    return sourceUri;
  }
  const dir = getTracksDirectory();
  const extMatch = (originalName || sourceUri).match(/\.(mp3|m4a|wav|aac|ogg|flac)$/i);
  const ext = extMatch ? `.${extMatch[1].toLowerCase()}` : '.mp3';
  const safeName = trackId.replace(/[^a-zA-Z0-9_-]/g, '_');
  const destFile = new File(dir, `${safeName}${ext}`);
  const srcFile = new File(sourceUri);
  await srcFile.copy(destFile);
  return destFile.uri;
}

export function deleteLocalTrackFile(localUri?: string): void {
  if (!localUri || Platform.OS === 'web') return;
  try {
    const file = new File(localUri);
    if (file.exists) {
      file.delete();
    }
  } catch {
    // Ignore missing file errors
  }
}

export function getOfflineTracksStorageBytes(): number {
  if (Platform.OS === 'web') return 0;
  try {
    const dir = getTracksDirectory();
    if (!dir.exists) return 0;
    return dir.size ?? 0;
  } catch {
    return 0;
  }
}

export function verifyLocalFileExists(localUri?: string): boolean {
  if (!localUri) return false;
  if (Platform.OS === 'web') return false;
  try {
    return new File(localUri).exists;
  } catch {
    return false;
  }
}
