import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Dimensions,
  Modal,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';
import { formatDuration, getSourceLabel } from '../utils/format';

interface NowPlayingModalProps {
  visible: boolean;
  track: Track | null;
  theme: AppTheme;
  isPlaying: boolean;
  isBuffering: boolean;
  isLiked: boolean;
  isSavedOffline: boolean;
  isDownloading: boolean;
  shuffle: boolean;
  repeatMode: 'off' | 'all' | 'one';
  positionMs: number;
  durationMs: number;
  jamCode?: string | null;
  onClose: () => void;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (positionMs: number) => void;
  onToggleLike: () => void;
  onToggleShuffle: () => void;
  onCycleRepeat: () => void;
  onOpenPlaylistPicker: () => void;
  onDownload: () => void;
  onOpenJam: () => void;
  onDeletePermanent?: () => void;
}

const { width } = Dimensions.get('window');
const ART_SIZE = Math.min(width - 64, 330);

export const NowPlayingModal: React.FC<NowPlayingModalProps> = ({
  visible,
  track,
  theme,
  isPlaying,
  isBuffering,
  isLiked,
  isSavedOffline,
  isDownloading,
  shuffle,
  repeatMode,
  positionMs,
  durationMs,
  jamCode,
  onClose,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onToggleLike,
  onToggleShuffle,
  onCycleRepeat,
  onOpenPlaylistPicker,
  onDownload,
  onOpenJam,
  onDeletePermanent,
}) => {
  const [barWidth, setBarWidth] = useState(1);

  if (!track) return null;

  const effectiveDuration = durationMs > 0 ? durationMs : track.durationMs || 30000;
  const progress = Math.min(1, Math.max(0, positionMs / Math.max(1, effectiveDuration)));

  const handleSeekPress = (evt: any) => {
    const x = evt?.nativeEvent?.locationX ?? 0;
    const ratio = Math.min(1, Math.max(0, x / Math.max(1, barWidth)));
    onSeek(Math.floor(ratio * effectiveDuration));
  };

  return (
    <Modal visible={visible} animationType="slide" presentationStyle="fullScreen" onRequestClose={onClose}>
      <LinearGradient
        colors={[theme.gradientTop, theme.bg, theme.gradientBottom]}
        style={styles.root}
      >
        <SafeAreaView style={styles.safe}>
          <View style={styles.topBar}>
            <Pressable onPress={onClose} hitSlop={12} style={styles.topBtn}>
              <Ionicons name="chevron-down" size={28} color={theme.text} />
            </Pressable>
            <View style={styles.topCenter}>
              <Text style={[styles.topLabel, { color: theme.textMuted }]}>
                {jamCode ? `LISTEN TOGETHER · ${jamCode}` : 'NOW PLAYING'}
              </Text>
              <Text numberOfLines={1} style={[styles.topSub, { color: theme.secondary }]}>
                {isSavedOffline ? 'Offline Storage' : getSourceLabel(track.sourceType)}
              </Text>
            </View>
            <Pressable onPress={onOpenJam} hitSlop={12} style={styles.topBtn}>
              <Ionicons
                name="radio"
                size={23}
                color={jamCode ? theme.secondary : theme.text}
              />
            </Pressable>
          </View>

          <View style={styles.artworkSection}>
            <View
              style={[
                styles.artShadow,
                {
                  borderColor: theme.border,
                  shadowColor: theme.primary,
                },
              ]}
            >
              <ArtworkImage
                uri={track.artwork}
                size={ART_SIZE}
                borderRadius={22}
                theme={theme}
              />
            </View>
          </View>

          <View style={styles.infoSection}>
            <View style={styles.titleBlock}>
              <Text numberOfLines={2} style={[styles.trackTitle, { color: theme.text }]}>
                {track.title}
              </Text>
              <Text numberOfLines={1} style={[styles.trackArtist, { color: theme.textMuted }]}>
                {track.artist}
              </Text>
            </View>
            <Pressable onPress={onToggleLike} hitSlop={10} style={styles.likeBtn}>
              <Ionicons
                name={isLiked ? 'heart' : 'heart-outline'}
                size={28}
                color={isLiked ? theme.primary : theme.textMuted}
              />
            </Pressable>
          </View>

          <View style={styles.progressSection}>
            <Pressable
              onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
              onPress={handleSeekPress}
              style={styles.seekTouch}
            >
              <View style={[styles.seekTrack, { backgroundColor: theme.surfaceHigh }]}>
                <View
                  style={[
                    styles.seekFill,
                    { width: `${progress * 100}%`, backgroundColor: theme.primary },
                  ]}
                />
                <View
                  style={[
                    styles.seekThumb,
                    {
                      left: `${progress * 100}%`,
                      backgroundColor: theme.text,
                    },
                  ]}
                />
              </View>
            </Pressable>
            <View style={styles.timeRow}>
              <Text style={[styles.timeText, { color: theme.textMuted }]}>
                {formatDuration(positionMs)}
              </Text>
              <Text style={[styles.timeText, { color: theme.textMuted }]}>
                {formatDuration(effectiveDuration)}
              </Text>
            </View>
          </View>

          <View style={styles.controlsRow}>
            <Pressable onPress={onToggleShuffle} hitSlop={10}>
              <Ionicons
                name="shuffle"
                size={24}
                color={shuffle ? theme.primary : theme.textMuted}
              />
            </Pressable>

            <Pressable onPress={onPrevious} hitSlop={10}>
              <Ionicons name="play-skip-back" size={34} color={theme.text} />
            </Pressable>

            <Pressable
              onPress={onTogglePlay}
              style={[styles.mainPlayBtn, { backgroundColor: theme.primary }]}
            >
              {isBuffering ? (
                <ActivityIndicator size="large" color={theme.primaryText} />
              ) : (
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={34}
                  color={theme.primaryText}
                />
              )}
            </Pressable>

            <Pressable onPress={onNext} hitSlop={10}>
              <Ionicons name="play-skip-forward" size={34} color={theme.text} />
            </Pressable>

            <Pressable onPress={onCycleRepeat} hitSlop={10} style={styles.repeatWrap}>
              <Ionicons
                name="repeat"
                size={24}
                color={repeatMode !== 'off' ? theme.primary : theme.textMuted}
              />
              {repeatMode === 'one' && (
                <View style={[styles.repeatOneBadge, { backgroundColor: theme.primary }]}>
                  <Text style={[styles.repeatOneText, { color: theme.primaryText }]}>1</Text>
                </View>
              )}
            </Pressable>
          </View>

          <View style={styles.bottomActions}>
            <Pressable
              onPress={onOpenPlaylistPicker}
              style={[styles.pillBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
            >
              <Ionicons name="add-circle-outline" size={18} color={theme.text} />
              <Text style={[styles.pillText, { color: theme.text }]}>Add to Playlist</Text>
            </Pressable>

            <Pressable
              onPress={onDownload}
              disabled={isSavedOffline || isDownloading}
              style={[
                styles.pillBtn,
                {
                  backgroundColor: isSavedOffline ? theme.accentSoft : theme.surface,
                  borderColor: isSavedOffline ? theme.primary : theme.border,
                },
              ]}
            >
              {isDownloading ? (
                <ActivityIndicator size="small" color={theme.primary} />
              ) : (
                <Ionicons
                  name={isSavedOffline ? 'checkmark-circle' : 'download-outline'}
                  size={18}
                  color={isSavedOffline ? theme.success : theme.text}
                />
              )}
              <Text
                style={[
                  styles.pillText,
                  { color: isSavedOffline ? theme.success : theme.text },
                ]}
              >
                {isSavedOffline ? 'Saved Offline' : isDownloading ? 'Saving...' : 'Save to Phone'}
              </Text>
            </Pressable>

            {onDeletePermanent && (
              <Pressable
                onPress={() =>
                  Alert.alert(
                    'Delete Song Permanently',
                    `Remove "${track.title}" permanently from all playlists, Liked Songs, and phone storage?`,
                    [
                      { text: 'Cancel', style: 'cancel' },
                      {
                        text: 'Delete',
                        style: 'destructive',
                        onPress: onDeletePermanent,
                      },
                    ]
                  )
                }
                style={[
                  styles.deletePillBtn,
                  { backgroundColor: theme.surface, borderColor: theme.danger },
                ]}
              >
                <Ionicons name="trash-outline" size={18} color={theme.danger} />
              </Pressable>
            )}
          </View>
        </SafeAreaView>
      </LinearGradient>
    </Modal>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1 },
  safe: {
    flex: 1,
    paddingHorizontal: 24,
    justifyContent: 'space-between',
    paddingBottom: 24,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 8,
  },
  topBtn: { padding: 6 },
  topCenter: { alignItems: 'center', flex: 1, paddingHorizontal: 12 },
  topLabel: { fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  topSub: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  artworkSection: {
    alignItems: 'center',
    justifyContent: 'center',
    marginVertical: 10,
  },
  artShadow: {
    borderRadius: 24,
    borderWidth: 1,
    shadowOpacity: 0.35,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 14,
  },
  infoSection: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  titleBlock: { flex: 1, marginRight: 12 },
  trackTitle: { fontSize: 22, fontWeight: '800' },
  trackArtist: { fontSize: 15, marginTop: 4 },
  likeBtn: { padding: 6 },
  progressSection: { marginTop: 8 },
  seekTouch: { paddingVertical: 12 },
  seekTrack: {
    height: 5,
    borderRadius: 3,
    position: 'relative',
    justifyContent: 'center',
  },
  seekFill: {
    height: '100%',
    borderRadius: 3,
  },
  seekThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  timeText: { fontSize: 12, fontWeight: '500' },
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginVertical: 8,
  },
  mainPlayBtn: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatWrap: { position: 'relative' },
  repeatOneBadge: {
    position: 'absolute',
    right: -6,
    top: -4,
    width: 15,
    height: 15,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  repeatOneText: { fontSize: 9, fontWeight: '800' },
  bottomActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  pillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    gap: 7,
  },
  deletePillBtn: {
    width: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    borderWidth: 1,
  },
  pillText: { fontSize: 13.5, fontWeight: '700' },
});
