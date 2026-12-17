import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { formatDuration, getSourceLabel } from '../utils/format';

interface TrackRowProps {
  track: Track;
  theme: AppTheme;
  isActive?: boolean;
  isPlaying?: boolean;
  isLiked?: boolean;
  isSavedOffline?: boolean;
  isDownloading?: boolean;
  isResolving?: boolean;
  onPress: () => void;
  onToggleLike?: () => void;
  onAddToPlaylist?: () => void;
  onDownload?: () => void;
  onJamQueue?: () => void;
  onDelete?: () => void;
  showPreviewLabel?: boolean;
}

export const TrackRow: React.FC<TrackRowProps> = ({
  track,
  theme,
  isActive,
  isPlaying,
  isLiked,
  isSavedOffline,
  isDownloading,
  isResolving,
  onPress,
  onToggleLike,
  onAddToPlaylist,
  onDownload,
  onJamQueue,
  onDelete,
  showPreviewLabel,
}) => {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.container,
        {
          backgroundColor: isActive ? theme.accentSoft : pressed ? theme.surface : 'transparent',
          borderColor: isActive ? theme.primary : 'transparent',
        },
      ]}
    >
      <View style={styles.artworkWrap}>
        <ArtworkImage uri={track.artwork} size={52} borderRadius={10} theme={theme} />
        {isActive && (
          <View style={[styles.playingBadge, { backgroundColor: theme.primary }]}>
            <Ionicons name={isPlaying ? 'volume-high' : 'pause'} size={12} color={theme.primaryText} />
          </View>
        )}
      </View>

      <View style={styles.meta}>
        <Text
          numberOfLines={1}
          style={[styles.title, { color: isActive ? theme.primary : theme.text }]}
        >
          {track.title}
        </Text>
        <View style={styles.subRow}>
          <View style={[styles.sourcePill, { backgroundColor: theme.surfaceHigh }]}>
            <Text style={[styles.sourceText, { color: theme.secondary }]}>
              {getSourceLabel(track.sourceType)}
            </Text>
          </View>
          {isSavedOffline && (
            <Ionicons
              name="arrow-down-circle"
              size={14}
              color={theme.success}
              style={styles.offlineIcon}
            />
          )}
          <Text numberOfLines={1} style={[styles.artist, { color: theme.textMuted }]}>
            {track.artist}
            {track.durationMs > 0 ? ` · ${formatDuration(track.durationMs)}` : ''}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        {isResolving ? (
          <ActivityIndicator size="small" color={theme.primary} style={styles.actionBtn} />
        ) : showPreviewLabel ? (
          <Pressable
            onPress={onPress}
            hitSlop={8}
            style={[styles.previewBtn, { backgroundColor: theme.accentSoft, borderColor: theme.primary }]}
          >
            <Ionicons name={isActive && isPlaying ? 'pause' : 'play'} size={13} color={theme.primary} />
            <Text style={[styles.previewBtnText, { color: theme.primary }]}>
              {isActive && isPlaying ? 'Pause' : 'Preview'}
            </Text>
          </Pressable>
        ) : null}

        {onJamQueue && (
          <Pressable onPress={onJamQueue} hitSlop={8} style={styles.actionBtn}>
            <Ionicons name="radio-outline" size={19} color={theme.secondary} />
          </Pressable>
        )}

        {onDownload && !isSavedOffline && (
          <Pressable onPress={onDownload} hitSlop={8} style={styles.actionBtn}>
            {isDownloading ? (
              <ActivityIndicator size="small" color={theme.primary} />
            ) : (
              <Ionicons name="cloud-download-outline" size={19} color={theme.textMuted} />
            )}
          </Pressable>
        )}

        {onToggleLike && (
          <Pressable onPress={onToggleLike} hitSlop={8} style={styles.actionBtn}>
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={20}
              color={isLiked ? theme.primary : theme.textMuted}
            />
          </Pressable>
        )}

        {onAddToPlaylist && (
          <Pressable onPress={onAddToPlaylist} hitSlop={8} style={styles.actionBtn}>
            <Ionicons name="add-circle-outline" size={21} color={theme.textMuted} />
          </Pressable>
        )}

        {onDelete && (
          <Pressable onPress={onDelete} hitSlop={8} style={styles.actionBtn}>
            <Ionicons name="trash-outline" size={19} color={theme.danger} />
          </Pressable>
        )}
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 4,
  },
  artworkWrap: {
    position: 'relative',
  },
  playingBadge: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  meta: {
    flex: 1,
    marginLeft: 12,
    marginRight: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  sourcePill: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    marginRight: 6,
  },
  sourceText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  offlineIcon: {
    marginRight: 4,
  },
  artist: {
    fontSize: 12.5,
    flex: 1,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionBtn: {
    padding: 5,
  },
  previewBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 9,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    gap: 4,
    marginRight: 2,
  },
  previewBtnText: {
    fontSize: 11.5,
    fontWeight: '700',
  },
});
