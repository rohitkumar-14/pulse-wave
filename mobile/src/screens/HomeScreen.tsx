import React from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useMusic } from '../context/MusicContext';
import { ArtworkImage } from '../components/ArtworkImage';
import { TrackRow } from '../components/TrackRow';
import { THEME_LIST } from '../themes/themes';
import { Track } from '../types/music';

interface Props {
  onOpenSearch: () => void;
  onOpenLibrary: () => void;
  onOpenJam: () => void;
  onOpenSettings: () => void;
  onPickPlaylistForTrack: (track: Track) => void;
}

export const HomeScreen: React.FC<Props> = ({
  onOpenSearch,
  onOpenLibrary,
  onOpenJam,
  onOpenSettings,
  onPickPlaylistForTrack,
}) => {
  const {
    theme,
    themeId,
    setThemeId,
    tracksById,
    likedIds,
    playlists,
    recentIds,
    offlineTrackIds,
    currentTrack,
    isPlaying,
    downloadingIds,
    resolvingIds,
    jamRoom,
    playTrack,
    toggleLike,
    downloadTrackToStorage,
    deleteTrackPermanently,
    jamQueueTrack,
  } = useMusic();

  const recentTracks = recentIds.map((id) => tracksById[id]).filter(Boolean);
  const likedTracks = likedIds.map((id) => tracksById[id]).filter(Boolean);
  const offlineTracks = offlineTrackIds.map((id) => tracksById[id]).filter(Boolean);

  const greeting = (() => {
    const hour = new Date().getHours();
    if (hour < 12) return 'Good morning';
    if (hour < 18) return 'Good afternoon';
    return 'Good evening';
  })();

  const handleCycleTheme = () => {
    const idx = THEME_LIST.findIndex((t) => t.id === themeId);
    const next = THEME_LIST[(idx + 1) % THEME_LIST.length];
    setThemeId(next.id);
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      <LinearGradient
        colors={[theme.gradientTop, theme.bg]}
        style={styles.heroGradient}
      >
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.brandTag, { color: theme.secondary }]}>PULSEWAVE</Text>
            <Text style={[styles.greeting, { color: theme.text }]}>{greeting}</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable
              onPress={handleCycleTheme}
              style={[styles.themePill, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="color-palette" size={16} color={theme.primary} />
              <Text style={[styles.themePillText, { color: theme.text }]}>{theme.name}</Text>
            </Pressable>
            <Pressable
              onPress={onOpenSettings}
              style={[styles.iconCircle, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="settings-outline" size={20} color={theme.text} />
            </Pressable>
          </View>
        </View>

        <Pressable
          onPress={onOpenSearch}
          style={[styles.heroSearchBar, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="search" size={20} color={theme.primary} />
          <Text style={[styles.heroSearchText, { color: theme.textMuted }]}>
            Search songs or paste Reels / audio link...
          </Text>
          <View style={[styles.pasteTag, { backgroundColor: theme.accentSoft }]}>
            <Text style={[styles.pasteTagText, { color: theme.primary }]}>Preview</Text>
          </View>
        </Pressable>

        <View style={styles.quickGrid}>
          <Pressable
            onPress={onOpenLibrary}
            style={[styles.quickCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={[styles.quickIcon, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="heart" size={18} color={theme.primary} />
            </View>
            <View style={styles.quickMeta}>
              <Text numberOfLines={1} style={[styles.quickTitle, { color: theme.text }]}>
                Liked Songs
              </Text>
              <Text style={[styles.quickSub, { color: theme.textMuted }]}>
                {likedTracks.length} saved
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={onOpenJam}
            style={[styles.quickCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={[styles.quickIcon, { backgroundColor: 'rgba(34,211,238,0.16)' }]}>
              <Ionicons name="radio" size={18} color={theme.secondary} />
            </View>
            <View style={styles.quickMeta}>
              <Text numberOfLines={1} style={[styles.quickTitle, { color: theme.text }]}>
                {jamRoom ? `Jam ${jamRoom.code}` : 'Listen Together'}
              </Text>
              <Text style={[styles.quickSub, { color: theme.textMuted }]}>
                {jamRoom ? `${jamRoom.members.length} listening` : 'Sync with friends'}
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={onOpenLibrary}
            style={[styles.quickCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={[styles.quickIcon, { backgroundColor: 'rgba(52,211,153,0.16)' }]}>
              <Ionicons name="phone-portrait" size={18} color={theme.success} />
            </View>
            <View style={styles.quickMeta}>
              <Text numberOfLines={1} style={[styles.quickTitle, { color: theme.text }]}>
                Phone Storage
              </Text>
              <Text style={[styles.quickSub, { color: theme.textMuted }]}>
                {offlineTracks.length} offline
              </Text>
            </View>
          </Pressable>

          <Pressable
            onPress={onOpenLibrary}
            style={[styles.quickCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <View style={[styles.quickIcon, { backgroundColor: theme.accentSoft }]}>
              <Ionicons name="albums" size={18} color={theme.primary} />
            </View>
            <View style={styles.quickMeta}>
              <Text numberOfLines={1} style={[styles.quickTitle, { color: theme.text }]}>
                Playlists
              </Text>
              <Text style={[styles.quickSub, { color: theme.textMuted }]}>
                {playlists.length} created
              </Text>
            </View>
          </Pressable>
        </View>
      </LinearGradient>

      {playlists.length > 0 && (
        <View style={styles.section}>
          <View style={styles.sectionHeader}>
            <Text style={[styles.sectionTitle, { color: theme.text }]}>Your Playlists</Text>
            <Pressable onPress={onOpenLibrary}>
              <Text style={[styles.seeAll, { color: theme.primary }]}>Open Library</Text>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hList}>
            {playlists.map((pl) => {
              const firstTrack = pl.trackIds.map((id) => tracksById[id]).find(Boolean);
              return (
                <Pressable
                  key={pl.id}
                  onPress={onOpenLibrary}
                  style={[styles.plCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
                >
                  <ArtworkImage
                    uri={pl.coverArtwork || firstTrack?.artwork}
                    size={126}
                    borderRadius={12}
                    theme={theme}
                    iconName="albums"
                  />
                  <Text numberOfLines={1} style={[styles.plCardTitle, { color: theme.text }]}>
                    {pl.name}
                  </Text>
                  <Text style={[styles.plCardSub, { color: theme.textMuted }]}>
                    {pl.trackIds.length} {pl.trackIds.length === 1 ? 'track' : 'tracks'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      )}

      {recentTracks.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 10 }]}>
            Recently Played
          </Text>
          {recentTracks.slice(0, 8).map((track) => (
            <TrackRow
              key={track.id}
              track={track}
              theme={theme}
              isActive={currentTrack?.id === track.id}
              isPlaying={isPlaying}
              isLiked={likedIds.includes(track.id)}
              isSavedOffline={Boolean(track.localUri)}
              isDownloading={Boolean(downloadingIds[track.id])}
              isResolving={Boolean(resolvingIds[track.id])}
              onPress={() => playTrack(track, recentTracks)}
              onToggleLike={() => toggleLike(track)}
              onAddToPlaylist={() => onPickPlaylistForTrack(track)}
              onDownload={() => downloadTrackToStorage(track)}
              onJamQueue={jamRoom ? () => jamQueueTrack(track) : undefined}
              onDelete={() =>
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
                )
              }
            />
          ))}
        </View>
      )}

      {playlists.length === 0 && recentTracks.length === 0 && (
        <View style={styles.section}>
          <View
            style={[
              styles.emptyHomeCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="musical-notes-outline" size={32} color={theme.primary} />
            <Text style={[styles.emptyHomeTitle, { color: theme.text }]}>
              Your library is empty
            </Text>
            <Text style={[styles.emptyHomeSub, { color: theme.textMuted }]}>
              Search full-length songs across Audius & Internet Archive, or paste an Instagram Reels or audio link to preview, add to playlists, and save offline.
            </Text>
            <Pressable
              onPress={onOpenSearch}
              style={[styles.emptyHomeBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="search" size={16} color={theme.primaryText} />
              <Text style={[styles.emptyHomeBtnText, { color: theme.primaryText }]}>
                Search Songs
              </Text>
            </Pressable>
          </View>
        </View>
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingBottom: 150 },
  heroGradient: {
    paddingTop: 14,
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 16,
  },
  brandTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  greeting: {
    fontSize: 25,
    fontWeight: '800',
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  themePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    gap: 6,
  },
  themePillText: {
    fontSize: 12,
    fontWeight: '700',
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroSearchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 16,
    gap: 10,
  },
  heroSearchText: {
    flex: 1,
    fontSize: 13.5,
  },
  pasteTag: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 8,
  },
  pasteTagText: {
    fontSize: 11,
    fontWeight: '700',
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
  },
  quickCard: {
    width: '48.4%',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderRadius: 14,
    borderWidth: 1,
  },
  quickIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickMeta: {
    flex: 1,
    marginLeft: 10,
  },
  quickTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  quickSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  section: {
    paddingHorizontal: 16,
    marginTop: 18,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 19,
    fontWeight: '800',
  },
  sectionSub: {
    fontSize: 13,
  },
  seeAll: {
    fontSize: 13,
    fontWeight: '700',
  },
  hList: {
    gap: 12,
  },
  plCard: {
    width: 146,
    padding: 10,
    borderRadius: 16,
    borderWidth: 1,
  },
  plCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginTop: 10,
  },
  plCardSub: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyHomeCard: {
    alignItems: 'center',
    padding: 24,
    borderRadius: 18,
    borderWidth: 1,
    gap: 8,
  },
  emptyHomeTitle: {
    fontSize: 17,
    fontWeight: '800',
    marginTop: 4,
  },
  emptyHomeSub: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
    marginBottom: 6,
  },
  emptyHomeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: 999,
    gap: 7,
  },
  emptyHomeBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
