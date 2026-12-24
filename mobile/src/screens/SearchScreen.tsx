import React, { useEffect, useMemo, useRef, useState } from 'react';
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
import {
  fetchSearchSuggestions,
  fetchTrendingSuggestions,
  searchOrResolveQuery,
  TrendingSuggestion,
} from '../services/api';
import { Track } from '../types/music';
import { TrackRow } from '../components/TrackRow';
import { ArtworkImage } from '../components/ArtworkImage';

interface Props {
  onPickPlaylistForTrack: (track: Track) => void;
}

const REELS_DISCOVERY_TAGS = [
  'Trending Instagram Reels Songs',
  'Latest Bollywood Hits',
  'Latest Punjabi Hits',
  'Slowed & Reverb Hindi',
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
    searchQuery: query,
    setSearchQuery: setQuery,
    searchResults: results,
    setSearchResults: setResults,
    searchMode,
    setSearchMode,
    searchError: error,
    setSearchError: setError,
    clearSearch,
  } = useMusic();

  const [loading, setLoading] = useState(false);
  const [trending, setTrending] = useState<TrendingSuggestion[]>([]);
  const [loadingTrending, setLoadingTrending] = useState(true);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const lastSubmittedQueryRef = useRef('');

  useEffect(() => {
    let active = true;
    setLoadingTrending(true);
    fetchTrendingSuggestions(serverUrl)
      .then((items) => {
        if (active) setTrending(items);
      })
      .finally(() => {
        if (active) setLoadingTrending(false);
      });
    return () => {
      active = false;
    };
  }, [serverUrl]);

  useEffect(() => {
    const trimmed = query.trim();
    if (
      !trimmed ||
      trimmed.length < 2 ||
      /^https?:\/\//i.test(trimmed) ||
      trimmed === lastSubmittedQueryRef.current
    ) {
      setSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      const list = await fetchSearchSuggestions(trimmed, serverUrl);
      if (!cancelled) {
        setSuggestions(list);
        setShowSuggestions(list.length > 0);
      }
    }, 260);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [query, serverUrl]);

  const refreshTrending = async () => {
    setLoadingTrending(true);
    try {
      const items = await fetchTrendingSuggestions(serverUrl);
      setTrending(items);
    } finally {
      setLoadingTrending(false);
    }
  };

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
    lastSubmittedQueryRef.current = target;
    setShowSuggestions(false);
    setSuggestions([]);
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

  const handleClearSearch = () => {
    lastSubmittedQueryRef.current = '';
    setSuggestions([]);
    setShowSuggestions(false);
    clearSearch();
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
          Search YouTube, Audius & Internet Archive, or paste a YouTube / Reels link to preview & save.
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
            onChangeText={(text) => {
              if (text.trim() !== lastSubmittedQueryRef.current) {
                lastSubmittedQueryRef.current = '';
              }
              setQuery(text);
            }}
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
              onPress={handleClearSearch}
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

        {showSuggestions && suggestions.length > 0 && (
          <View
            style={[
              styles.suggestDropdown,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            {suggestions.slice(0, 6).map((s, idx) => (
              <Pressable
                key={`${s}-${idx}`}
                onPress={() => {
                  setQuery(s);
                  runSearch(s);
                }}
                style={[
                  styles.suggestRow,
                  idx < Math.min(suggestions.length, 6) - 1 && {
                    borderBottomWidth: StyleSheet.hairlineWidth,
                    borderBottomColor: theme.border,
                  },
                ]}
              >
                <Ionicons name="logo-youtube" size={14} color={theme.primary} />
                <Text style={[styles.suggestText, { color: theme.text }]} numberOfLines={1}>
                  {s}
                </Text>
                <Ionicons name="arrow-up-outline" size={14} color={theme.textSubtle} />
              </Pressable>
            ))}
          </View>
        )}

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
              <View style={styles.sectionHeaderRow}>
                <Text style={[styles.tryLabel, { color: theme.textSubtle }]}>
                  LATEST & REELS-POPULAR HITS
                </Text>
                <Pressable onPress={refreshTrending} hitSlop={8} style={styles.refreshBtn}>
                  {loadingTrending ? (
                    <ActivityIndicator size="small" color={theme.primary} />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={13} color={theme.primary} />
                      <Text style={[styles.refreshText, { color: theme.primary }]}>Refresh</Text>
                    </>
                  )}
                </Pressable>
              </View>

              <View style={styles.chipsWrap}>
                {REELS_DISCOVERY_TAGS.map((tagQuery) => (
                  <Pressable
                    key={tagQuery}
                    onPress={() => {
                      setQuery(tagQuery);
                      runSearch(tagQuery);
                    }}
                    style={[
                      styles.chip,
                      { backgroundColor: theme.accentSoft, borderColor: theme.primary },
                    ]}
                  >
                    <Ionicons name="flame" size={14} color={theme.primary} />
                    <Text style={[styles.chipText, { color: theme.primary }]}>{tagQuery}</Text>
                  </Pressable>
                ))}
              </View>

              {trending.length > 0 && (
                <View style={styles.trendingList}>
                  {trending.map((item, idx) => (
                    <Pressable
                      key={item.id}
                      onPress={() => {
                        setQuery(item.query);
                        runSearch(item.query);
                      }}
                      style={[
                        styles.trendingRow,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                    >
                      <Text style={[styles.rankNum, { color: theme.textSubtle }]}>
                        {idx + 1}
                      </Text>
                      <ArtworkImage
                        uri={item.artwork}
                        size={42}
                        borderRadius={8}
                        theme={theme}
                      />
                      <View style={styles.trendingMeta}>
                        <Text style={[styles.trendingTitle, { color: theme.text }]} numberOfLines={1}>
                          {item.title}
                        </Text>
                        <Text style={[styles.trendingArtist, { color: theme.textMuted }]} numberOfLines={1}>
                          {item.artist}
                        </Text>
                      </View>
                      {item.tag ? (
                        <View style={[styles.tagPill, { backgroundColor: theme.surfaceHigh }]}>
                          <Text style={[styles.tagPillText, { color: theme.secondary }]}>
                            {item.tag}
                          </Text>
                        </View>
                      ) : null}
                      <Ionicons name="search" size={16} color={theme.primary} />
                    </Pressable>
                  ))}
                </View>
              )}

              <View
                style={[
                  styles.tipCard,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name="information-circle-outline" size={20} color={theme.secondary} />
                <Text style={[styles.tipText, { color: theme.textMuted }]}>
                  Tip: Tap any trending song above to find playable full tracks, or paste an Instagram Reels / YouTube URL directly. Adding to a playlist saves it offline on your phone.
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
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  refreshText: {
    fontSize: 12,
    fontWeight: '700',
  },
  tryLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
  },
  suggestDropdown: {
    marginTop: 8,
    borderRadius: 14,
    borderWidth: 1,
    overflow: 'hidden',
  },
  suggestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
  },
  suggestText: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 16,
  },
  trendingList: {
    gap: 8,
    marginBottom: 16,
  },
  trendingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    gap: 10,
  },
  rankNum: {
    width: 18,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  trendingMeta: {
    flex: 1,
  },
  trendingTitle: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  trendingArtist: {
    fontSize: 12,
    marginTop: 1,
  },
  tagPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
  },
  tagPillText: {
    fontSize: 10.5,
    fontWeight: '700',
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
