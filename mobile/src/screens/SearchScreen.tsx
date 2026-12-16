import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useMusic } from '../context/MusicContext';
import { searchOrResolveQuery } from '../services/api';
import { Track } from '../types/music';
import { TrackRow } from '../components/TrackRow';

interface Props {
  onPickPlaylistForTrack: (track: Track) => void;
}

const SUGGESTED_QUERIES = [
  'Blinding Lights',
  'Lo-fi chill beats',
  'Kesariya Arijit Singh',
  'Synthwave night drive',
];

export const SearchScreen: React.FC<Props> = ({ onPickPlaylistForTrack }) => {
  const {
    theme,
    serverUrl,
    tracksById,
    likedIds,
    currentTrack,
    isPlaying,
    downloadingIds,
    resolvingIds,
    jamRoom,
    previewTrack,
    toggleLike,
    downloadTrackToStorage,
    jamQueueTrack,
  } = useMusic();

  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchMode, setSearchMode] = useState<string | null>(null);

  const detectedInputKind = useMemo(() => {
    const q = query.trim();
    if (!q) return null;
    if (/instagram\.com|instagr\.am/i.test(q)) return 'Instagram Reels Link Detected';
    if (/youtube\.com|youtu\.be|music\.youtube\.com/i.test(q)) return 'YouTube Song Link Detected';
    if (/^https?:\/\//i.test(q)) return 'Audio URL Detected';
    return 'Keyword Song Search';
  }, [query]);

  const runSearch = async (overrideQuery?: string) => {
    const target = (overrideQuery ?? query).trim();
    if (!target) return;
    setLoading(true);
    setError(null);
    try {
      const res = await searchOrResolveQuery(target, serverUrl);
      setResults(res.results);
      setSearchMode(res.detectedType || res.mode);
      if (res.results.length === 0) {
        setError('No playable tracks found. Try another keyword or paste a YouTube / Reels URL.');
      }
    } catch (err: any) {
      setError(err?.message || 'Search failed.');
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  const handlePaste = async () => {
    const text = await Clipboard.getStringAsync();
    if (text) {
      setQuery(text.trim());
      runSearch(text.trim());
    }
  };

  return (
    <View style={[styles.container, { backgroundColor: theme.bg }]}>
      <View style={styles.header}>
        <Text style={[styles.heading, { color: theme.text }]}>Search & Link Resolver</Text>
        <Text style={[styles.subheading, { color: theme.textMuted }]}>
          Paste an Instagram Reels link, YouTube song link, or search keywords to preview & save.
        </Text>

        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={20} color={theme.primary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            onSubmitEditing={() => runSearch()}
            placeholder="Paste Reels / YouTube URL or song name..."
            placeholderTextColor={theme.textSubtle}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.input, { color: theme.text }]}
          />
          {query.length > 0 ? (
            <Pressable
              onPress={() => {
                setQuery('');
                setResults([]);
                setError(null);
              }}
              hitSlop={8}
            >
              <Ionicons name="close-circle" size={20} color={theme.textMuted} />
            </Pressable>
          ) : (
            <Pressable
              onPress={handlePaste}
              style={[styles.pasteBtn, { backgroundColor: theme.accentSoft }]}
            >
              <Ionicons name="clipboard-outline" size={15} color={theme.primary} />
              <Text style={[styles.pasteBtnText, { color: theme.primary }]}>Paste</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.actionBar}>
          {detectedInputKind ? (
            <View style={[styles.detectPill, { backgroundColor: theme.surfaceHigh }]}>
              <Ionicons
                name={
                  detectedInputKind.includes('Reels')
                    ? 'logo-instagram'
                    : detectedInputKind.includes('YouTube')
                    ? 'logo-youtube'
                    : 'musical-note'
                }
                size={14}
                color={theme.secondary}
              />
              <Text style={[styles.detectText, { color: theme.secondary }]}>
                {detectedInputKind}
              </Text>
            </View>
          ) : (
            <View />
          )}

          <Pressable
            onPress={() => runSearch()}
            disabled={loading || !query.trim()}
            style={[
              styles.goBtn,
              {
                backgroundColor: query.trim() ? theme.primary : theme.surfaceHigh,
              },
            ]}
          >
            {loading ? (
              <ActivityIndicator size="small" color={theme.primaryText} />
            ) : (
              <>
                <Ionicons name="sparkles" size={15} color={theme.primaryText} />
                <Text style={[styles.goBtnText, { color: theme.primaryText }]}>
                  Find & Preview
                </Text>
              </>
            )}
          </Pressable>
        </View>
      </View>

      {error && (
        <View style={[styles.errorBox, { backgroundColor: theme.surface, borderColor: theme.danger }]}>
          <Ionicons name="alert-circle" size={18} color={theme.danger} />
          <Text style={[styles.errorText, { color: theme.text }]}>{error}</Text>
        </View>
      )}

      <FlatList
        data={results}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        ListHeaderComponent={
          results.length > 0 ? (
            <View style={styles.resultsHeader}>
              <Text style={[styles.resultsTitle, { color: theme.text }]}>
                {searchMode === 'reels'
                  ? 'Extracted Reels Audio'
                  : searchMode === 'youtube'
                  ? 'Resolved YouTube Audio'
                  : `Results (${results.length})`}
              </Text>
              <Text style={[styles.resultsHint, { color: theme.textMuted }]}>
                Tap Preview to listen, + to add to playlist & save offline
              </Text>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          !loading ? (
            <View style={styles.emptyWrap}>
              <Text style={[styles.tryLabel, { color: theme.textSubtle }]}>
                TRY SEARCHING OR PASTING A LINK
              </Text>
              <View style={styles.chipsWrap}>
                {SUGGESTED_QUERIES.map((q) => (
                  <Pressable
                    key={q}
                    onPress={() => {
                      setQuery(q);
                      runSearch(q);
                    }}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Ionicons name="trending-up" size={14} color={theme.primary} />
                    <Text style={[styles.chipText, { color: theme.text }]}>{q}</Text>
                  </Pressable>
                ))}
              </View>

              <View
                style={[
                  styles.tipCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name="information-circle-outline" size={20} color={theme.secondary} />
                <Text style={[styles.tipText, { color: theme.textMuted }]}>
                  Tip: Adding a song to any playlist automatically saves its audio to your phone storage for offline & screen-off background playback.
                </Text>
              </View>
            </View>
          ) : undefined
        }
        renderItem={({ item }) => {
          const saved = tracksById[item.id];
          const displayTrack = saved || item;
          return (
            <TrackRow
              track={displayTrack}
              theme={theme}
              showPreviewLabel
              isActive={currentTrack?.id === displayTrack.id}
              isPlaying={isPlaying}
              isLiked={likedIds.includes(displayTrack.id)}
              isSavedOffline={Boolean(displayTrack.localUri)}
              isDownloading={Boolean(downloadingIds[displayTrack.id])}
              isResolving={Boolean(resolvingIds[displayTrack.id])}
              onPress={() => previewTrack(displayTrack)}
              onToggleLike={() => toggleLike(displayTrack)}
              onAddToPlaylist={() => onPickPlaylistForTrack(displayTrack)}
              onDownload={() => downloadTrackToStorage(displayTrack)}
              onJamQueue={jamRoom ? () => jamQueueTrack(displayTrack) : undefined}
            />
          );
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingHorizontal: 16,
    paddingTop: 14,
    paddingBottom: 10,
  },
  heading: {
    fontSize: 24,
    fontWeight: '800',
  },
  subheading: {
    fontSize: 13,
    marginTop: 4,
    marginBottom: 14,
    lineHeight: 18,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 16,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 50,
    gap: 8,
  },
  input: {
    flex: 1,
    fontSize: 14.5,
  },
  pasteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 4,
  },
  pasteBtnText: {
    fontSize: 12,
    fontWeight: '700',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 10,
  },
  detectPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    gap: 6,
  },
  detectText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  goBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 12,
    gap: 6,
  },
  goBtnText: {
    fontSize: 13,
    fontWeight: '700',
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginHorizontal: 16,
    marginBottom: 10,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingBottom: 150,
  },
  resultsHeader: {
    marginBottom: 10,
  },
  resultsTitle: {
    fontSize: 17,
    fontWeight: '800',
  },
  resultsHint: {
    fontSize: 12,
    marginTop: 2,
  },
  emptyWrap: {
    marginTop: 14,
  },
  tryLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 10,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 18,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    gap: 6,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  tipCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    padding: 14,
    borderRadius: 14,
    borderWidth: 1,
    gap: 10,
  },
  tipText: {
    flex: 1,
    fontSize: 12.5,
    lineHeight: 18,
  },
});
