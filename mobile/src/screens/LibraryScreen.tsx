import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMusic } from '../context/MusicContext';
import { Playlist, Track } from '../types/music';
import { TrackRow } from '../components/TrackRow';
import { ArtworkImage } from '../components/ArtworkImage';

interface Props {
  onPickPlaylistForTrack: (track: Track) => void;
}

type FilterTab = 'playlists' | 'liked' | 'offline';

export const LibraryScreen: React.FC<Props> = ({ onPickPlaylistForTrack }) => {
  const {
    theme,
    tracksById,
    likedIds,
    playlists,
    offlineTrackIds,
    currentTrack,
    isPlaying,
    downloadingIds,
    resolvingIds,
    storageBytes,
    jamRoom,
    playTrack,
    toggleLike,
    createPlaylist,
    deletePlaylist,
    removeTrackFromPlaylist,
    downloadTrackToStorage,
    removeOfflineTrack,
    deleteTrackPermanently,
    importLocalAudioFile,
    jamQueueTrack,
  } = useMusic();

  const [tab, setTab] = useState<FilterTab>('playlists');
  const [selectedPlaylistId, setSelectedPlaylistId] = useState<string | null>(null);
  const [newPlaylistName, setNewPlaylistName] = useState('');
  const [showCreateBox, setShowCreateBox] = useState(false);

  const likedTracks = likedIds.map((id) => tracksById[id]).filter(Boolean);
  const offlineTracks = offlineTrackIds.map((id) => tracksById[id]).filter(Boolean);
  const selectedPlaylist: Playlist | undefined = playlists.find(
    (p) => p.id === selectedPlaylistId
  );

  const formatBytes = (bytes: number) => {
    if (!bytes) return '0 MB';
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  const handleCreatePlaylist = () => {
    const clean = newPlaylistName.trim();
    if (!clean) return;
    const pl = createPlaylist(clean);
    setNewPlaylistName('');
    setShowCreateBox(false);
    setSelectedPlaylistId(pl.id);
  };

  const confirmDeletePlaylist = (pl: Playlist) => {
    Alert.alert('Delete Playlist', `Remove "${pl.name}" from your library?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deletePlaylist(pl.id);
          if (selectedPlaylistId === pl.id) setSelectedPlaylistId(null);
        },
      },
    ]);
  };

  const confirmPermanentDelete = (track: Track) => {
    Alert.alert(
      'Delete Song Permanently',
      `Remove "${track.title}" permanently from all playlists, Liked Songs, history, and phone storage?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: () => deleteTrackPermanently(track.id),
        },
      ]
    );
  };

  const promptPlaylistTrackRemove = (playlistId: string, track: Track) => {
    Alert.alert(
      'Remove Song',
      `What would you like to do with "${track.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove from Playlist',
          onPress: () => removeTrackFromPlaylist(playlistId, track.id),
        },
        {
          text: 'Delete Permanently',
          style: 'destructive',
          onPress: () => deleteTrackPermanently(track.id),
        },
      ]
    );
  };

  const promptOfflineTrackDelete = (track: Track) => {
    Alert.alert(
      'Storage Options',
      `Choose how to remove "${track.title}":`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete Offline File Only',
          onPress: () => removeOfflineTrack(track.id),
        },
        {
          text: 'Delete Song Permanently',
          style: 'destructive',
          onPress: () => deleteTrackPermanently(track.id),
        },
      ]
    );
  };

  if (selectedPlaylist) {
    const plTracks = selectedPlaylist.trackIds.map((id) => tracksById[id]).filter(Boolean);
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: theme.bg }]}
        contentContainerStyle={styles.content}
      >
        <View style={styles.detailHeader}>
          <Pressable
            onPress={() => setSelectedPlaylistId(null)}
            style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="arrow-back" size={20} color={theme.text} />
          </Pressable>
          <Pressable
            onPress={() => confirmDeletePlaylist(selectedPlaylist)}
            style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="trash-outline" size={20} color={theme.danger} />
          </Pressable>
        </View>

        <View style={styles.plHero}>
          <ArtworkImage
            uri={selectedPlaylist.coverArtwork || plTracks[0]?.artwork}
            size={120}
            borderRadius={18}
            theme={theme}
            iconName="albums"
          />
          <Text style={[styles.plTitle, { color: theme.text }]}>{selectedPlaylist.name}</Text>
          <Text style={[styles.plMetaText, { color: theme.textMuted }]}>
            {plTracks.length} {plTracks.length === 1 ? 'song' : 'songs'} · Saved on Phone
          </Text>
          {plTracks.length > 0 && (
            <Pressable
              onPress={() => playTrack(plTracks[0], plTracks)}
              style={[styles.playAllBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="play" size={18} color={theme.primaryText} />
              <Text style={[styles.playAllText, { color: theme.primaryText }]}>Play All</Text>
            </Pressable>
          )}
        </View>

        {plTracks.length === 0 ? (
          <Text style={[styles.emptyMsg, { color: theme.textMuted }]}>
            This playlist is empty. Search for a Reels link, YouTube link, or song keywords and tap + to add tracks here.
          </Text>
        ) : (
          plTracks.map((track) => (
            <View key={track.id} style={styles.plTrackWrap}>
              <View style={{ flex: 1 }}>
                <TrackRow
                  track={track}
                  theme={theme}
                  isActive={currentTrack?.id === track.id}
                  isPlaying={isPlaying}
                  isLiked={likedIds.includes(track.id)}
                  isSavedOffline={Boolean(track.localUri)}
                  isDownloading={Boolean(downloadingIds[track.id])}
                  isResolving={Boolean(resolvingIds[track.id])}
                  onPress={() => playTrack(track, plTracks)}
                  onToggleLike={() => toggleLike(track)}
                  onDownload={() => downloadTrackToStorage(track)}
                  onJamQueue={jamRoom ? () => jamQueueTrack(track) : undefined}
                />
              </View>
              <Pressable
                onPress={() => promptPlaylistTrackRemove(selectedPlaylist.id, track)}
                hitSlop={8}
                style={styles.removeBtn}
              >
                <Ionicons name="trash-outline" size={19} color={theme.danger} />
              </Pressable>
            </View>
          ))
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.topRow}>
        <Text style={[styles.heading, { color: theme.text }]}>Your Library</Text>
        <View style={styles.topActions}>
          <Pressable
            onPress={importLocalAudioFile}
            style={[styles.smallBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="folder-open-outline" size={17} color={theme.secondary} />
            <Text style={[styles.smallBtnText, { color: theme.text }]}>Import</Text>
          </Pressable>
          <Pressable
            onPress={() => setShowCreateBox((v) => !v)}
            style={[styles.smallBtn, { backgroundColor: theme.primary, borderColor: theme.primary }]}
          >
            <Ionicons name="add" size={18} color={theme.primaryText} />
            <Text style={[styles.smallBtnText, { color: theme.primaryText }]}>Playlist</Text>
          </Pressable>
        </View>
      </View>

      {showCreateBox && (
        <View style={[styles.createCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <TextInput
            value={newPlaylistName}
            onChangeText={setNewPlaylistName}
            placeholder="Playlist name (e.g. Late Night Vibes)"
            placeholderTextColor={theme.textSubtle}
            onSubmitEditing={handleCreatePlaylist}
            style={[
              styles.createInput,
              { backgroundColor: theme.bgElevated, color: theme.text, borderColor: theme.border },
            ]}
          />
          <Pressable
            onPress={handleCreatePlaylist}
            style={[styles.createConfirm, { backgroundColor: theme.primary }]}
          >
            <Text style={[styles.createConfirmText, { color: theme.primaryText }]}>Save</Text>
          </Pressable>
        </View>
      )}

      <View style={styles.segmentRow}>
        {(
          [
            { id: 'playlists', label: `Playlists (${playlists.length})` },
            { id: 'liked', label: `Liked (${likedTracks.length})` },
            { id: 'offline', label: `Storage (${offlineTracks.length})` },
          ] as const
        ).map((item) => {
          const active = tab === item.id;
          return (
            <Pressable
              key={item.id}
              onPress={() => setTab(item.id)}
              style={[
                styles.segmentPill,
                {
                  backgroundColor: active ? theme.primary : theme.surface,
                  borderColor: active ? theme.primary : theme.border,
                },
              ]}
            >
              <Text
                style={[
                  styles.segmentText,
                  { color: active ? theme.primaryText : theme.textMuted },
                ]}
              >
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>

      {tab === 'playlists' && (
        <View style={styles.listSection}>
          <Pressable
            onPress={() => setTab('liked')}
            style={[styles.playlistCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={[styles.likedBadge, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="heart" size={24} color={theme.primary} />
            </View>
            <View style={styles.plInfo}>
              <Text style={[styles.plName, { color: theme.text }]}>Liked Songs</Text>
              <Text style={[styles.plCount, { color: theme.textMuted }]}>
                {likedTracks.length} {likedTracks.length === 1 ? 'song' : 'songs'}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
          </Pressable>

          {playlists.map((pl) => {
            const firstTrack = pl.trackIds.map((id) => tracksById[id]).find(Boolean);
            return (
              <Pressable
                key={pl.id}
                onPress={() => setSelectedPlaylistId(pl.id)}
                style={[
                  styles.playlistCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <ArtworkImage
                  uri={pl.coverArtwork || firstTrack?.artwork}
                  size={54}
                  borderRadius={12}
                  theme={theme}
                  iconName="albums"
                />
                <View style={styles.plInfo}>
                  <Text numberOfLines={1} style={[styles.plName, { color: theme.text }]}>
                    {pl.name}
                  </Text>
                  <Text style={[styles.plCount, { color: theme.textMuted }]}>
                    {pl.trackIds.length} {pl.trackIds.length === 1 ? 'song' : 'songs'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={20} color={theme.textMuted} />
              </Pressable>
            );
          })}

          {playlists.length === 0 && (
            <Text style={[styles.emptyMsg, { color: theme.textMuted }]}>
              No custom playlists yet. Tap "+ Playlist" above to create one!
            </Text>
          )}
        </View>
      )}

      {tab === 'liked' && (
        <View style={styles.listSection}>
          {likedTracks.length === 0 ? (
            <Text style={[styles.emptyMsg, { color: theme.textMuted }]}>
              Tap the heart icon on any song to save it to your Liked Songs.
            </Text>
          ) : (
            likedTracks.map((track) => (
              <TrackRow
                key={track.id}
                track={track}
                theme={theme}
                isActive={currentTrack?.id === track.id}
                isPlaying={isPlaying}
                isLiked
                isSavedOffline={Boolean(track.localUri)}
                isDownloading={Boolean(downloadingIds[track.id])}
                isResolving={Boolean(resolvingIds[track.id])}
                onPress={() => playTrack(track, likedTracks)}
                onToggleLike={() => toggleLike(track)}
                onAddToPlaylist={() => onPickPlaylistForTrack(track)}
                onDownload={() => downloadTrackToStorage(track)}
                onJamQueue={jamRoom ? () => jamQueueTrack(track) : undefined}
                onDelete={() => confirmPermanentDelete(track)}
              />
            ))
          )}
        </View>
      )}

      {tab === 'offline' && (
        <View style={styles.listSection}>
          <View
            style={[
              styles.storageBanner,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="phone-portrait-outline" size={22} color={theme.success} />
            <View style={{ flex: 1 }}>
              <Text style={[styles.storageTitle, { color: theme.text }]}>
                Mobile Offline Storage · {formatBytes(storageBytes)}
              </Text>
              <Text style={[styles.storageSub, { color: theme.textMuted }]}>
                Saved audio files live in your device storage and play even with no internet.
              </Text>
            </View>
          </View>

          {offlineTracks.length === 0 ? (
            <Text style={[styles.emptyMsg, { color: theme.textMuted }]}>
              No tracks saved offline yet. Tap the download icon or add any song to a playlist, or tap "Import" to load MP3/M4A files from your phone.
            </Text>
          ) : (
            offlineTracks.map((track) => (
              <View key={track.id} style={styles.plTrackWrap}>
                <View style={{ flex: 1 }}>
                  <TrackRow
                    track={track}
                    theme={theme}
                    isActive={currentTrack?.id === track.id}
                    isPlaying={isPlaying}
                    isLiked={likedIds.includes(track.id)}
                    isSavedOffline
                    onPress={() => playTrack(track, offlineTracks)}
                    onToggleLike={() => toggleLike(track)}
                    onAddToPlaylist={() => onPickPlaylistForTrack(track)}
                    onJamQueue={jamRoom ? () => jamQueueTrack(track) : undefined}
                  />
                </View>
                <Pressable
                  onPress={() => promptOfflineTrackDelete(track)}
                  hitSlop={8}
                  style={styles.removeBtn}
                >
                  <Ionicons name="trash-outline" size={19} color={theme.danger} />
                </Pressable>
              </View>
            ))
          )}
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 150 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  heading: { fontSize: 24, fontWeight: '800' },
  topActions: { flexDirection: 'row', gap: 8 },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    gap: 5,
  },
  smallBtnText: { fontSize: 13, fontWeight: '700' },
  createCard: {
    flexDirection: 'row',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
    gap: 8,
    marginBottom: 14,
  },
  createInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
  },
  createConfirm: {
    paddingHorizontal: 16,
    borderRadius: 10,
    justifyContent: 'center',
  },
  createConfirmText: { fontSize: 13.5, fontWeight: '700' },
  segmentRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 16,
  },
  segmentPill: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  segmentText: { fontSize: 12.5, fontWeight: '700' },
  listSection: { gap: 8 },
  playlistCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  likedBadge: {
    width: 54,
    height: 54,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plInfo: { flex: 1, marginLeft: 12 },
  plName: { fontSize: 15.5, fontWeight: '700' },
  plCount: { fontSize: 12.5, marginTop: 2 },
  emptyMsg: {
    textAlign: 'center',
    fontSize: 13.5,
    lineHeight: 20,
    paddingVertical: 28,
    paddingHorizontal: 14,
  },
  detailHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plHero: {
    alignItems: 'center',
    marginBottom: 20,
  },
  plTitle: {
    fontSize: 22,
    fontWeight: '800',
    marginTop: 12,
  },
  plMetaText: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
  },
  playAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: 999,
    gap: 7,
  },
  playAllText: { fontSize: 14, fontWeight: '800' },
  plTrackWrap: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  removeBtn: {
    padding: 8,
  },
  storageBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 12,
    marginBottom: 8,
  },
  storageTitle: { fontSize: 14, fontWeight: '700' },
  storageSub: { fontSize: 12, marginTop: 2, lineHeight: 17 },
});
