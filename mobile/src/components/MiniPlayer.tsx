import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface MiniPlayerProps {
  track: Track | null;
  theme: AppTheme;
  isPlaying: boolean;
  isBuffering: boolean;
  isLiked: boolean;
  positionMs: number;
  durationMs: number;
  jamCode?: string | null;
  onPress: () => void;
  onTogglePlay: () => void;
  onToggleLike: () => void;
  onNext: () => void;
}

export const MiniPlayer: React.FC<MiniPlayerProps> = ({
  track,
  theme,
  isPlaying,
  isBuffering,
  isLiked,
  positionMs,
  durationMs,
  jamCode,
  onPress,
  onTogglePlay,
  onToggleLike,
  onNext,
}) => {
  if (!track) return null;

  const progress =
    durationMs > 0 ? Math.min(1, Math.max(0, positionMs / durationMs)) : 0;

  return (
    <Pressable
      onPress={onPress}
      style={[
        styles.wrapper,
        {
          backgroundColor: theme.surfaceHigh,
          borderColor: jamCode ? theme.secondary : theme.border,
        },
      ]}
    >
      <View style={[styles.progressTrack, { backgroundColor: theme.border }]}>
        <View
          style={[
            styles.progressFill,
            {
              width: `${progress * 100}%`,
              backgroundColor: jamCode ? theme.secondary : theme.primary,
            },
          ]}
        />
      </View>

      <View style={styles.row}>
        <ArtworkImage uri={track.artwork} size={44} borderRadius={8} theme={theme} />

        <View style={styles.meta}>
          <View style={styles.titleRow}>
            {jamCode && (
              <View style={[styles.jamDot, { backgroundColor: theme.secondary }]} />
            )}
            <Text numberOfLines={1} style={[styles.title, { color: theme.text }]}>
              {track.title}
            </Text>
          </View>
          <Text numberOfLines={1} style={[styles.artist, { color: theme.textMuted }]}>
            {jamCode ? `Jam ${jamCode} · ` : ''}
            {track.artist}
          </Text>
        </View>

        <View style={styles.controls}>
          <Pressable onPress={onToggleLike} hitSlop={10} style={styles.iconBtn}>
            <Ionicons
              name={isLiked ? 'heart' : 'heart-outline'}
              size={21}
              color={isLiked ? theme.primary : theme.textMuted}
            />
          </Pressable>

          <Pressable
            onPress={onTogglePlay}
            hitSlop={10}
            style={[styles.playBtn, { backgroundColor: theme.primary }]}
          >
            {isBuffering ? (
              <ActivityIndicator size="small" color={theme.primaryText} />
            ) : (
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={19}
                color={theme.primaryText}
              />
            )}
          </Pressable>

          <Pressable onPress={onNext} hitSlop={10} style={styles.iconBtn}>
            <Ionicons name="play-skip-forward" size={20} color={theme.text} />
          </Pressable>
        </View>
      </View>
    </Pressable>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    marginHorizontal: 10,
    marginBottom: 8,
    borderRadius: 16,
    borderWidth: 1,
    overflow: 'hidden',
    elevation: 8,
    shadowColor: '#000',
    shadowOpacity: 0.35,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
  },
  progressFill: {
    height: '100%',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
  },
  meta: {
    flex: 1,
    marginLeft: 11,
    marginRight: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  jamDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 6,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
  },
  artist: {
    fontSize: 12,
    marginTop: 2,
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    padding: 6,
  },
  playBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
