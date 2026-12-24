import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Alert, Platform } from 'react-native';
import {
  createAudioPlayer,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  type AudioPlayer,
  type AudioStatus,
} from 'expo-audio';
import * as DocumentPicker from 'expo-document-picker';
import * as Haptics from 'expo-haptics';
import { THEMES } from '../themes/themes';
import {
  AppTheme,
  JamReaction,
  JamRoomState,
  Playlist,
  ThemeId,
  Track,
} from '../types/music';
import {
  DEFAULT_SERVER_URL,
  normalizeServerUrl,
  resolveTrackStream,
  rewriteTrackStreamUrl,
  toWebSocketUrl,
} from '../services/api';
import {
  DEFAULT_PERSISTED_STATE,
  deleteLocalTrackFile,
  downloadTrackAudioToPhone,
  getOfflineTracksStorageBytes,
  importAudioFileToPhone,
  loadPersistedState,
  savePersistedState,
  verifyLocalFileExists,
} from '../services/storage';

type RepeatMode = 'off' | 'all' | 'one';

interface MusicContextValue {
  theme: AppTheme;
  themeId: ThemeId;
  setThemeId: (id: ThemeId) => void;
  serverUrl: string;
  setServerUrl: (url: string) => void;
  userName: string;
  setUserName: (name: string) => void;
  tracksById: Record<string, Track>;
  likedIds: string[];
  playlists: Playlist[];
  recentIds: string[];
  offlineTrackIds: string[];
  storageBytes: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  isBuffering: boolean;
  positionMs: number;
  durationMs: number;
  shuffle: boolean;
  repeatMode: RepeatMode;
  downloadingIds: Record<string, boolean>;
  resolvingIds: Record<string, boolean>;
  playTrack: (track: Track, queueList?: Track[]) => Promise<void>;
  previewTrack: (track: Track) => Promise<void>;
  togglePlayPause: () => void;
  playNext: () => void;
  playPrevious: () => void;
  seekTo: (positionMs: number) => void;
  toggleShuffle: () => void;
  cycleRepeat: () => void;
  toggleLike: (track: Track) => void;
  createPlaylist: (name: string, initialTrack?: Track) => Playlist;
  deletePlaylist: (playlistId: string) => void;
  addTrackToPlaylist: (playlistId: string, track: Track) => Promise<void>;
  removeTrackFromPlaylist: (playlistId: string, trackId: string) => void;
  downloadTrackToStorage: (track: Track) => Promise<Track | null>;
  removeOfflineTrack: (trackId: string) => void;
  deleteTrackPermanently: (trackId: string) => void;
  importLocalAudioFile: () => Promise<void>;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  searchResults: Track[];
  setSearchResults: (tracks: Track[]) => void;
  searchMode: string | null;
  setSearchMode: (mode: string | null) => void;
  searchError: string | null;
  setSearchError: (err: string | null) => void;
  clearSearch: () => void;
  jamConnected: boolean;
  jamRoom: JamRoomState | null;
  jamMemberId: string | null;
  jamReactions: JamReaction[];
  jamLastEvent: string | null;
  jamError: string | null;
  createJamRoom: () => void;
  joinJamRoom: (code: string) => void;
  leaveJamRoom: () => void;
  jamQueueTrack: (track: Track) => Promise<void>;
  jamNextTrack: () => void;
  jamSendReaction: (emoji: string, message?: string) => void;
}

const MusicContext = createContext<MusicContextValue | null>(null);

export const MusicProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [themeId, setThemeIdState] = useState<ThemeId>(DEFAULT_PERSISTED_STATE.themeId);
  const [serverUrl, setServerUrlState] = useState<string>(DEFAULT_SERVER_URL);
  const [userName, setUserNameState] = useState<string>('Listener');
  const [tracksById, setTracksById] = useState<Record<string, Track>>({});
  const [likedIds, setLikedIds] = useState<string[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [storageBytes, setStorageBytes] = useState<number>(0);

  const [currentTrack, setCurrentTrack] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isBuffering, setIsBuffering] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [shuffle, setShuffle] = useState(false);
  const [repeatMode, setRepeatMode] = useState<RepeatMode>('off');
  const [downloadingIds, setDownloadingIds] = useState<Record<string, boolean>>({});
  const [resolvingIds, setResolvingIds] = useState<Record<string, boolean>>({});
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [searchResults, setSearchResults] = useState<Track[]>([]);
  const [searchMode, setSearchMode] = useState<string | null>(null);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Listen Together (Jam) state
  const [jamConnected, setJamConnected] = useState(false);
  const [jamRoom, setJamRoom] = useState<JamRoomState | null>(null);
  const [jamMemberId, setJamMemberId] = useState<string | null>(null);
  const [jamReactions, setJamReactions] = useState<JamReaction[]>([]);
  const [jamLastEvent, setJamLastEvent] = useState<string | null>(null);
  const [jamError, setJamError] = useState<string | null>(null);

  const playerRef = useRef<AudioPlayer | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const jamApplyingRemoteRef = useRef(false);
  const currentTrackRef = useRef<Track | null>(null);
  const queueRef = useRef<Track[]>([]);
  const shuffleRef = useRef(false);
  const repeatModeRef = useRef<RepeatMode>('off');
  const jamRoomRef = useRef<JamRoomState | null>(null);
  const serverUrlRef = useRef(serverUrl);
  const tracksByIdRef = useRef(tracksById);
  const handleTrackFinishedRef = useRef<() => void>(() => {});

  currentTrackRef.current = currentTrack;
  queueRef.current = queue;
  shuffleRef.current = shuffle;
  repeatModeRef.current = repeatMode;
  jamRoomRef.current = jamRoom;
  serverUrlRef.current = serverUrl;
  tracksByIdRef.current = tracksById;

  const theme = THEMES[themeId] || THEMES['pulse-violet'];

  const refreshStorageBytes = useCallback(() => {
    setStorageBytes(getOfflineTracksStorageBytes());
  }, []);

  // Load persisted library & settings on mount
  useEffect(() => {
    (async () => {
      const saved = await loadPersistedState();
      // Validate offline files still exist on device and drop any legacy default demo songs
      const cleanedTracks: Record<string, Track> = {};
      for (const [id, tr] of Object.entries(saved.tracksById)) {
        if (tr.sourceType === 'demo' || id.startsWith('demo_')) continue;
        if (tr.localUri && !verifyLocalFileExists(tr.localUri)) {
          cleanedTracks[id] = { ...tr, localUri: undefined };
        } else {
          cleanedTracks[id] = tr;
        }
      }
      setThemeIdState(saved.themeId);
      setServerUrlState(normalizeServerUrl(saved.serverUrl));
      setUserNameState(saved.userName || 'Listener');
      setTracksById(cleanedTracks);
      setLikedIds(saved.likedIds.filter((id) => !id.startsWith('demo_')));
      setPlaylists(
        saved.playlists.map((p) => ({
          ...p,
          trackIds: p.trackIds.filter((id) => !id.startsWith('demo_')),
        }))
      );
      setRecentIds(saved.recentIds.filter((id) => !id.startsWith('demo_')));
      refreshStorageBytes();
      setHydrated(true);
    })();
  }, [refreshStorageBytes]);

  // Persist changes to AsyncStorage
  useEffect(() => {
    if (!hydrated) return;
    savePersistedState({
      themeId,
      serverUrl,
      userName,
      tracksById,
      likedIds,
      playlists,
      recentIds,
    });
  }, [hydrated, themeId, serverUrl, userName, tracksById, likedIds, playlists, recentIds]);

  // Initialize background-capable audio player
  useEffect(() => {
    let subscription: { remove: () => void } | null = null;
    let mounted = true;

    (async () => {
      try {
        await setAudioModeAsync({
          playsInSilentMode: true,
          shouldPlayInBackground: true,
          interruptionMode: 'doNotMix',
          allowsRecording: false,
          shouldRouteThroughEarpiece: false,
        });
        if (Platform.OS === 'android') {
          requestNotificationPermissionsAsync().catch(() => {});
        }
      } catch {
        // Web or restricted simulator fallback
      }

      if (!mounted) return;
      const player = createAudioPlayer(null, {
        updateInterval: 500,
        keepAudioSessionActive: true,
      });
      playerRef.current = player;

      subscription = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
        setIsPlaying(Boolean(status.playing));
        setIsBuffering(Boolean(status.isBuffering));
        setPositionMs(Math.round((status.currentTime || 0) * 1000));
        if (status.duration && status.duration > 0) {
          setDurationMs(Math.round(status.duration * 1000));
        }
        if (status.didJustFinish) {
          handleTrackFinishedRef.current();
        }
      });
    })();

    return () => {
      mounted = false;
      subscription?.remove();
      if (playerRef.current) {
        try {
          playerRef.current.clearLockScreenControls();
          playerRef.current.remove();
        } catch {
          // ignore
        }
      }
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  const upsertTrack = useCallback((track: Track) => {
    setTracksById((prev) => {
      const existing = prev[track.id];
      return {
        ...prev,
        [track.id]: {
          ...existing,
          ...track,
          localUri: track.localUri || existing?.localUri,
        },
      };
    });
  }, []);

  const loadAndPlayAudio = useCallback(
    async (track: Track, startPositionMs = 0, shouldPlay = true) => {
      const player = playerRef.current;
      if (!player) return;

      let playableTrack = track;
      const stored = tracksByIdRef.current[track.id];
      if (stored?.localUri && verifyLocalFileExists(stored.localUri)) {
        playableTrack = { ...track, localUri: stored.localUri };
      }

      let sourceUri = playableTrack.localUri || playableTrack.streamUrl || playableTrack.previewUrl;
      const needsFullResolve =
        !playableTrack.localUri &&
        (playableTrack.isFullTrack === false ||
          playableTrack.sourceType === 'catalog' ||
          (!sourceUri && Boolean(playableTrack.sourceUrl)));

      if (needsFullResolve) {
        setResolvingIds((prev) => ({ ...prev, [track.id]: true }));
        try {
          playableTrack = await resolveTrackStream(playableTrack, serverUrlRef.current, true);
          sourceUri = playableTrack.streamUrl || playableTrack.previewUrl;
        } finally {
          setResolvingIds((prev) => {
            const copy = { ...prev };
            delete copy[track.id];
            return copy;
          });
        }
      }

      if (!sourceUri) {
        throw new Error('No playable audio stream was found for this track.');
      }

      upsertTrack(playableTrack);
      setCurrentTrack(playableTrack);
      setPositionMs(startPositionMs);
      setDurationMs(playableTrack.durationMs || 0);

      setRecentIds((prev) => [playableTrack.id, ...prev.filter((id) => id !== playableTrack.id)].slice(0, 25));

      player.replace(sourceUri);
      if (startPositionMs > 0) {
        await player.seekTo(startPositionMs / 1000).catch(() => {});
      }
      if (shouldPlay) {
        player.play();
      } else {
        player.pause();
      }

      try {
        player.setActiveForLockScreen(
          true,
          {
            title: playableTrack.title,
            artist: playableTrack.artist,
            albumTitle: playableTrack.album || 'PulseWave',
            artworkUrl: playableTrack.artwork || undefined,
          },
          {
            showSeekForward: true,
            showSeekBackward: true,
          }
        );
      } catch {
        // Lock screen controls unavailable on web
      }
    },
    [upsertTrack]
  );

  const sendJamMessage = useCallback((payload: Record<string, any>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }, []);

  const playTrack = useCallback(
    async (track: Track, queueList?: Track[]) => {
      if (queueList && queueList.length > 0) {
        setQueue(queueList);
      } else if (!queueRef.current.some((t) => t.id === track.id)) {
        setQueue((prev) => [track, ...prev]);
      }

      try {
        await loadAndPlayAudio(track, 0, true);
        if (jamRoomRef.current && !jamApplyingRemoteRef.current) {
          const latest = tracksByIdRef.current[track.id] || track;
          sendJamMessage({
            type: 'SET_TRACK',
            track: latest,
            isPlaying: true,
            positionMs: 0,
          });
        }
      } catch (err: any) {
        Alert.alert('Playback Error', err?.message || 'Unable to play this track.');
      }
    },
    [loadAndPlayAudio, sendJamMessage]
  );

  const previewTrack = useCallback(
    async (track: Track) => {
      if (currentTrackRef.current?.id === track.id && playerRef.current) {
        if (playerRef.current.playing) {
          playerRef.current.pause();
        } else {
          playerRef.current.play();
        }
        return;
      }
      await playTrack(track);
    },
    [playTrack]
  );

  const togglePlayPause = useCallback(() => {
    const player = playerRef.current;
    if (!player || !currentTrackRef.current) return;
    if (player.playing) {
      player.pause();
      if (jamRoomRef.current) {
        sendJamMessage({
          type: 'PAUSE',
          positionMs: Math.round((player.currentTime || 0) * 1000),
        });
      }
    } else {
      player.play();
      if (jamRoomRef.current) {
        sendJamMessage({
          type: 'PLAY',
          positionMs: Math.round((player.currentTime || 0) * 1000),
        });
      }
    }
  }, [sendJamMessage]);

  const playNext = useCallback(() => {
    if (jamRoomRef.current) {
      sendJamMessage({ type: 'NEXT_TRACK' });
      return;
    }
    const list = queueRef.current;
    const current = currentTrackRef.current;
    if (list.length === 0) return;

    if (shuffleRef.current && list.length > 1) {
      const candidates = list.filter((t) => t.id !== current?.id);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) playTrack(next, list);
      return;
    }

    const idx = current ? list.findIndex((t) => t.id === current.id) : -1;
    const nextIdx = idx + 1;
    if (nextIdx < list.length) {
      playTrack(list[nextIdx], list);
    } else if (repeatModeRef.current === 'all' && list[0]) {
      playTrack(list[0], list);
    }
  }, [playTrack, sendJamMessage]);

  const playPrevious = useCallback(() => {
    const player = playerRef.current;
    if (player && player.currentTime > 3) {
      player.seekTo(0).catch(() => {});
      if (jamRoomRef.current) {
        sendJamMessage({ type: 'SEEK', positionMs: 0 });
      }
      return;
    }
    const list = queueRef.current;
    const current = currentTrackRef.current;
    if (list.length === 0) return;
    const idx = current ? list.findIndex((t) => t.id === current.id) : 0;
    const prevIdx = idx > 0 ? idx - 1 : list.length - 1;
    if (list[prevIdx]) {
      playTrack(list[prevIdx], list);
    }
  }, [playTrack, sendJamMessage]);

  handleTrackFinishedRef.current = () => {
    if (repeatModeRef.current === 'one' && playerRef.current) {
      playerRef.current.seekTo(0).catch(() => {});
      playerRef.current.play();
      return;
    }
    if (jamRoomRef.current) {
      // Only host advances jam queue automatically
      if (jamRoomRef.current.hostId === jamMemberId && jamRoomRef.current.queue.length > 0) {
        sendJamMessage({ type: 'NEXT_TRACK' });
      }
      return;
    }
    playNext();
  };

  const seekTo = useCallback(
    (ms: number) => {
      const player = playerRef.current;
      if (!player) return;
      player.seekTo(Math.max(0, ms) / 1000).catch(() => {});
      setPositionMs(Math.max(0, ms));
      if (jamRoomRef.current) {
        sendJamMessage({ type: 'SEEK', positionMs: Math.max(0, ms) });
      }
    },
    [sendJamMessage]
  );

  const toggleShuffle = useCallback(() => setShuffle((s) => !s), []);
  const cycleRepeat = useCallback(() => {
    setRepeatMode((m) => (m === 'off' ? 'all' : m === 'all' ? 'one' : 'off'));
  }, []);

  const downloadTrackToStorage = useCallback(
    async (track: Track): Promise<Track | null> => {
      const existing = tracksByIdRef.current[track.id];
      if (existing?.localUri && verifyLocalFileExists(existing.localUri)) {
        return existing;
      }

      setDownloadingIds((prev) => ({ ...prev, [track.id]: true }));
      try {
        let readyTrack = track;
        const shouldResolveFull =
          readyTrack.isFullTrack === false ||
          readyTrack.sourceType === 'catalog' ||
          (!readyTrack.streamUrl && !readyTrack.previewUrl && Boolean(readyTrack.sourceUrl));

        if (shouldResolveFull) {
          readyTrack = await resolveTrackStream(readyTrack, serverUrlRef.current, true);
        }

        let localUri: string;
        try {
          localUri = await downloadTrackAudioToPhone(readyTrack);
        } catch (firstErr) {
          // If stream token expired on server, re-resolve fresh stream URL and retry once
          if (readyTrack.sourceUrl || readyTrack.title) {
            readyTrack = await resolveTrackStream(readyTrack, serverUrlRef.current, true);
            localUri = await downloadTrackAudioToPhone(readyTrack);
          } else {
            throw firstErr;
          }
        }

        const savedTrack: Track = {
          ...readyTrack,
          isFullTrack: true,
          localUri,
          addedAt: readyTrack.addedAt || Date.now(),
        };
        upsertTrack(savedTrack);
        refreshStorageBytes();
        return savedTrack;
      } catch (err: any) {
        Alert.alert('Offline Save Info', err?.message || 'Could not save audio to phone storage.');
        return null;
      } finally {
        setDownloadingIds((prev) => {
          const copy = { ...prev };
          delete copy[track.id];
          return copy;
        });
      }
    },
    [refreshStorageBytes, upsertTrack]
  );

  const toggleLike = useCallback(
    (track: Track) => {
      Haptics.selectionAsync().catch(() => {});
      upsertTrack({ ...track, addedAt: track.addedAt || Date.now() });
      setLikedIds((prev) =>
        prev.includes(track.id) ? prev.filter((id) => id !== track.id) : [track.id, ...prev]
      );
    },
    [upsertTrack]
  );

  const createPlaylist = useCallback(
    (name: string, initialTrack?: Track): Playlist => {
      const now = Date.now();
      const pl: Playlist = {
        id: `pl_${now}_${Math.random().toString(36).slice(2, 6)}`,
        name: name.trim(),
        coverArtwork: initialTrack?.artwork,
        trackIds: initialTrack ? [initialTrack.id] : [],
        createdAt: now,
        updatedAt: now,
      };
      if (initialTrack) {
        upsertTrack({ ...initialTrack, addedAt: initialTrack.addedAt || now });
        // Automatically save playlist track to mobile storage
        downloadTrackToStorage(initialTrack).catch(() => {});
      }
      setPlaylists((prev) => [pl, ...prev]);
      return pl;
    },
    [downloadTrackToStorage, upsertTrack]
  );

  const deletePlaylist = useCallback((playlistId: string) => {
    setPlaylists((prev) => prev.filter((p) => p.id !== playlistId));
  }, []);

  const addTrackToPlaylist = useCallback(
    async (playlistId: string, track: Track) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      upsertTrack({ ...track, addedAt: track.addedAt || Date.now() });
      setPlaylists((prev) =>
        prev.map((p) => {
          if (p.id !== playlistId) return p;
          if (p.trackIds.includes(track.id)) return p;
          return {
            ...p,
            coverArtwork: p.coverArtwork || track.artwork,
            trackIds: [...p.trackIds, track.id],
            updatedAt: Date.now(),
          };
        })
      );
      // Save audio file to phone storage when added to a playlist
      if (Platform.OS !== 'web') {
        downloadTrackToStorage(track).catch(() => {});
      }
    },
    [downloadTrackToStorage, upsertTrack]
  );

  const removeTrackFromPlaylist = useCallback((playlistId: string, trackId: string) => {
    setPlaylists((prev) =>
      prev.map((p) =>
        p.id === playlistId
          ? { ...p, trackIds: p.trackIds.filter((id) => id !== trackId), updatedAt: Date.now() }
          : p
      )
    );
  }, []);

  const removeOfflineTrack = useCallback(
    (trackId: string) => {
      const tr = tracksByIdRef.current[trackId];
      if (tr?.localUri) {
        deleteLocalTrackFile(tr.localUri);
      }
      setTracksById((prev) => {
        if (!prev[trackId]) return prev;
        return {
          ...prev,
          [trackId]: { ...prev[trackId], localUri: undefined },
        };
      });
      refreshStorageBytes();
    },
    [refreshStorageBytes]
  );

  const deleteTrackPermanently = useCallback(
    (trackId: string) => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
      const tr = tracksByIdRef.current[trackId];
      if (tr?.localUri) {
        deleteLocalTrackFile(tr.localUri);
      }

      if (currentTrackRef.current?.id === trackId && playerRef.current) {
        try {
          playerRef.current.pause();
          playerRef.current.clearLockScreenControls();
        } catch {
          // ignore
        }
        setCurrentTrack(null);
        setIsPlaying(false);
        setPositionMs(0);
        setDurationMs(0);
      }

      setLikedIds((prev) => prev.filter((id) => id !== trackId));
      setRecentIds((prev) => prev.filter((id) => id !== trackId));
      setQueue((prev) => prev.filter((t) => t.id !== trackId));
      setPlaylists((prev) =>
        prev.map((p) =>
          p.trackIds.includes(trackId)
            ? {
                ...p,
                trackIds: p.trackIds.filter((id) => id !== trackId),
                updatedAt: Date.now(),
              }
            : p
        )
      );
      setTracksById((prev) => {
        if (!prev[trackId]) return prev;
        const next = { ...prev };
        delete next[trackId];
        return next;
      });
      refreshStorageBytes();
    },
    [refreshStorageBytes]
  );

  const clearSearch = useCallback(() => {
    setSearchQuery('');
    setSearchResults([]);
    setSearchMode(null);
    setSearchError(null);
  }, []);

  const importLocalAudioFile = useCallback(async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
      });
      if (res.canceled || !res.assets || res.assets.length === 0) return;
      const asset = res.assets[0];
      const trackId = `local_${Date.now()}`;
      const localUri = await importAudioFileToPhone(asset.uri, trackId, asset.name);
      const cleanTitle = (asset.name || 'Device Track').replace(/\.[^.]+$/, '');
      const track: Track = {
        id: trackId,
        title: cleanTitle,
        artist: 'Device Storage',
        durationMs: 0,
        sourceType: 'local',
        localUri,
        mimeType: asset.mimeType || 'audio/mpeg',
        isFullTrack: true,
        addedAt: Date.now(),
      };
      upsertTrack(track);
      refreshStorageBytes();
      await playTrack(track);
    } catch (err: any) {
      Alert.alert('Import Failed', err?.message || 'Could not import audio file.');
    }
  }, [playTrack, refreshStorageBytes, upsertTrack]);

  // Listen Together (Jam) WebSocket synchronization
  const applyRemoteJamState = useCallback(
    async (room: JamRoomState) => {
      setJamRoom(room);
      const remoteTrack = room.playback.track
        ? rewriteTrackStreamUrl(room.playback.track, serverUrlRef.current)
        : null;
      if (!remoteTrack) return;

      jamApplyingRemoteRef.current = true;
      try {
        const player = playerRef.current;
        const targetPos = Math.max(0, room.playback.positionMs || 0);
        const isSameTrack = currentTrackRef.current?.id === remoteTrack.id;

        if (!isSameTrack) {
          await loadAndPlayAudio(remoteTrack, targetPos, room.playback.isPlaying);
        } else if (player) {
          const currentPosMs = (player.currentTime || 0) * 1000;
          if (Math.abs(currentPosMs - targetPos) > 1800) {
            await player.seekTo(targetPos / 1000).catch(() => {});
          }
          if (room.playback.isPlaying && !player.playing) {
            player.play();
          } else if (!room.playback.isPlaying && player.playing) {
            player.pause();
          }
        }
      } catch {
        // ignore transient remote sync failure
      } finally {
        jamApplyingRemoteRef.current = false;
      }
    },
    [loadAndPlayAudio]
  );

  const openJamSocket = useCallback(
    (onOpenAction: (ws: WebSocket) => void) => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      setJamError(null);
      const wsUrl = toWebSocketUrl(serverUrlRef.current);
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setJamConnected(true);
        onOpenAction(ws);
      };

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === 'ROOM_JOINED') {
            setJamMemberId(msg.memberId);
            setJamReactions([]);
            setJamLastEvent(`Connected to room ${msg.room.code}`);
            applyRemoteJamState(msg.room);
          } else if (msg.type === 'ROOM_STATE') {
            if (msg.event) setJamLastEvent(msg.event);
            applyRemoteJamState(msg.room);
          } else if (msg.type === 'REACTION') {
            setJamReactions((prev) => [msg, ...prev].slice(0, 30));
          } else if (msg.type === 'ROOM_LEFT') {
            setJamRoom(null);
            setJamMemberId(null);
          } else if (msg.type === 'ERROR') {
            setJamError(msg.message || 'Jam error');
          }
        } catch {
          // ignore malformed messages
        }
      };

      ws.onerror = () => {
        setJamError(
          `Could not connect to Jam server at ${wsUrl}. Check Server URL in Settings.`
        );
      };

      ws.onclose = () => {
        setJamConnected(false);
      };
    },
    [applyRemoteJamState]
  );

  const createJamRoom = useCallback(() => {
    openJamSocket((ws) => {
      ws.send(
        JSON.stringify({
          type: 'CREATE_ROOM',
          name: userName || 'Host',
          track: currentTrackRef.current,
          isPlaying: Boolean(playerRef.current?.playing),
          positionMs: Math.round((playerRef.current?.currentTime || 0) * 1000),
        })
      );
    });
  }, [openJamSocket, userName]);

  const joinJamRoom = useCallback(
    (code: string) => {
      const cleanCode = code.trim().toUpperCase();
      if (!cleanCode) return;
      openJamSocket((ws) => {
        ws.send(
          JSON.stringify({
            type: 'JOIN_ROOM',
            code: cleanCode,
            name: userName || 'Listener',
          })
        );
      });
    },
    [openJamSocket, userName]
  );

  const leaveJamRoom = useCallback(() => {
    sendJamMessage({ type: 'LEAVE_ROOM' });
    wsRef.current?.close();
    wsRef.current = null;
    setJamRoom(null);
    setJamMemberId(null);
    setJamConnected(false);
    setJamReactions([]);
    setJamLastEvent(null);
  }, [sendJamMessage]);

  const jamQueueTrack = useCallback(
    async (track: Track) => {
      let ready = track;
      if (!ready.streamUrl && !ready.previewUrl && ready.sourceUrl) {
        ready = await resolveTrackStream(ready, serverUrlRef.current);
      }
      sendJamMessage({ type: 'ADD_TO_QUEUE', track: ready });
      Haptics.selectionAsync().catch(() => {});
    },
    [sendJamMessage]
  );

  const jamNextTrack = useCallback(() => {
    sendJamMessage({ type: 'NEXT_TRACK' });
  }, [sendJamMessage]);

  const jamSendReaction = useCallback(
    (emoji: string, message?: string) => {
      sendJamMessage({ type: 'REACTION', emoji, message });
    },
    [sendJamMessage]
  );

  const offlineTrackIds = useMemo(
    () =>
      Object.values(tracksById)
        .filter((t) => Boolean(t.localUri))
        .map((t) => t.id),
    [tracksById]
  );

  const value: MusicContextValue = {
    theme,
    themeId,
    setThemeId: setThemeIdState,
    serverUrl,
    setServerUrl: (url: string) => setServerUrlState(normalizeServerUrl(url)),
    userName,
    setUserName: setUserNameState,
    tracksById,
    likedIds,
    playlists,
    recentIds,
    offlineTrackIds,
    storageBytes,
    currentTrack,
    isPlaying,
    isBuffering,
    positionMs,
    durationMs,
    shuffle,
    repeatMode,
    downloadingIds,
    resolvingIds,
    playTrack,
    previewTrack,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    createPlaylist,
    deletePlaylist,
    addTrackToPlaylist,
    removeTrackFromPlaylist,
    downloadTrackToStorage,
    removeOfflineTrack,
    deleteTrackPermanently,
    importLocalAudioFile,
    searchQuery,
    setSearchQuery,
    searchResults,
    setSearchResults,
    searchMode,
    setSearchMode,
    searchError,
    setSearchError,
    clearSearch,
    jamConnected,
    jamRoom,
    jamMemberId,
    jamReactions,
    jamLastEvent,
    jamError,
    createJamRoom,
    joinJamRoom,
    leaveJamRoom,
    jamQueueTrack,
    jamNextTrack,
    jamSendReaction,
  };

  return <MusicContext.Provider value={value}>{children}</MusicContext.Provider>;
};

export function useMusic(): MusicContextValue {
  const ctx = useContext(MusicContext);
  if (!ctx) throw new Error('useMusic must be used inside MusicProvider');
  return ctx;
}
