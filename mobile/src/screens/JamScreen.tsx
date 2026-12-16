import React, { useState } from 'react';
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Ionicons } from '@expo/vector-icons';
import { useMusic } from '../context/MusicContext';
import { ArtworkImage } from '../components/ArtworkImage';
import { formatDuration } from '../utils/format';

const QUICK_EMOJIS = ['🔥', '💜', '🎧', '✨', '💃', '👏'];

export const JamScreen: React.FC = () => {
  const {
    theme,
    userName,
    setUserName,
    currentTrack,
    isPlaying,
    positionMs,
    durationMs,
    jamConnected,
    jamRoom,
    jamReactions,
    jamLastEvent,
    jamError,
    createJamRoom,
    joinJamRoom,
    leaveJamRoom,
    togglePlayPause,
    jamNextTrack,
    jamSendReaction,
  } = useMusic();

  const [joinCode, setJoinCode] = useState('');
  const [chatMsg, setChatMsg] = useState('');
  const [copied, setCopied] = useState(false);

  const handleCopyCode = async () => {
    if (!jamRoom) return;
    await Clipboard.setStringAsync(jamRoom.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShareCode = async () => {
    if (!jamRoom) return;
    await Share.share({
      message: `Join my PulseWave Listen Together Jam! Room Code: ${jamRoom.code}`,
    });
  };

  const handleSendChat = () => {
    const clean = chatMsg.trim();
    if (!clean) return;
    jamSendReaction('💬', clean);
    setChatMsg('');
  };

  if (!jamRoom) {
    return (
      <ScrollView
        style={[styles.container, { backgroundColor: theme.bg }]}
        contentContainerStyle={styles.content}
      >
        <View style={[styles.heroCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <View style={[styles.heroBadge, { backgroundColor: theme.accentSoft }]}>
            <Ionicons name="radio" size={32} color={theme.primary} />
          </View>
          <Text style={[styles.heading, { color: theme.text }]}>Listen Together</Text>
          <Text style={[styles.subheading, { color: theme.textMuted }]}>
            Two or more friends can join the same Jam room and hear the exact same song synced in real time — even add tracks to a shared queue.
          </Text>

          <Text style={[styles.label, { color: theme.textSubtle }]}>YOUR DISPLAY NAME</Text>
          <TextInput
            value={userName}
            onChangeText={setUserName}
            placeholder="Your name..."
            placeholderTextColor={theme.textSubtle}
            style={[
              styles.input,
              {
                backgroundColor: theme.bgElevated,
                color: theme.text,
                borderColor: theme.border,
              },
            ]}
          />

          <Pressable
            onPress={createJamRoom}
            style={[styles.primaryBtn, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="sparkles" size={18} color={theme.primaryText} />
            <Text style={[styles.primaryBtnText, { color: theme.primaryText }]}>
              Start a Jam Room
            </Text>
          </Pressable>
        </View>

        <View style={[styles.joinCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>Join a Friend's Jam</Text>
          <Text style={[styles.joinSub, { color: theme.textMuted }]}>
            Enter the 6-character code shared by the host.
          </Text>
          <View style={styles.joinRow}>
            <TextInput
              value={joinCode}
              onChangeText={(t) => setJoinCode(t.toUpperCase())}
              placeholder="E.g. A7K9M2"
              placeholderTextColor={theme.textSubtle}
              autoCapitalize="characters"
              maxLength={6}
              style={[
                styles.codeInput,
                {
                  backgroundColor: theme.bgElevated,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
            />
            <Pressable
              onPress={() => joinJamRoom(joinCode)}
              disabled={joinCode.trim().length < 4}
              style={[
                styles.joinBtn,
                {
                  backgroundColor:
                    joinCode.trim().length >= 4 ? theme.secondary : theme.surfaceHigh,
                },
              ]}
            >
              <Text style={[styles.joinBtnText, { color: '#04121D' }]}>Join</Text>
            </Pressable>
          </View>
        </View>

        {jamError && (
          <View style={[styles.errorBox, { backgroundColor: theme.surface, borderColor: theme.danger }]}>
            <Ionicons name="alert-circle" size={18} color={theme.danger} />
            <Text style={[styles.errorText, { color: theme.text }]}>{jamError}</Text>
          </View>
        )}
      </ScrollView>
    );
  }

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      <View style={[styles.roomHeader, { backgroundColor: theme.surface, borderColor: theme.secondary }]}>
        <View style={styles.roomTop}>
          <View>
            <View style={styles.liveRow}>
              <View
                style={[
                  styles.liveDot,
                  { backgroundColor: jamConnected ? theme.success : theme.danger },
                ]}
              />
              <Text style={[styles.liveText, { color: theme.secondary }]}>
                {jamConnected ? 'LIVE JAM SYNCED' : 'RECONNECTING...'}
              </Text>
            </View>
            <Text style={[styles.roomCode, { color: theme.text }]}>{jamRoom.code}</Text>
          </View>

          <View style={styles.roomBtns}>
            <Pressable
              onPress={handleCopyCode}
              style={[styles.iconPill, { backgroundColor: theme.bgElevated, borderColor: theme.border }]}
            >
              <Ionicons
                name={copied ? 'checkmark' : 'copy-outline'}
                size={17}
                color={theme.primary}
              />
              <Text style={[styles.iconPillText, { color: theme.text }]}>
                {copied ? 'Copied' : 'Copy'}
              </Text>
            </Pressable>
            <Pressable
              onPress={handleShareCode}
              style={[styles.iconPill, { backgroundColor: theme.bgElevated, borderColor: theme.border }]}
            >
              <Ionicons name="share-social-outline" size={17} color={theme.secondary} />
            </Pressable>
            <Pressable
              onPress={leaveJamRoom}
              style={[styles.iconPill, { backgroundColor: theme.bgElevated, borderColor: theme.danger }]}
            >
              <Ionicons name="exit-outline" size={17} color={theme.danger} />
            </Pressable>
          </View>
        </View>

        {jamLastEvent && (
          <Text style={[styles.eventBanner, { color: theme.textMuted }]}>{jamLastEvent}</Text>
        )}

        <View style={styles.membersWrap}>
          {jamRoom.members.map((m) => (
            <View
              key={m.id}
              style={[styles.memberChip, { backgroundColor: theme.bgElevated, borderColor: theme.border }]}
            >
              <Ionicons
                name={m.isHost ? 'star' : 'headset'}
                size={13}
                color={m.isHost ? theme.primary : theme.secondary}
              />
              <Text style={[styles.memberName, { color: theme.text }]}>{m.name}</Text>
            </View>
          ))}
        </View>
      </View>

      <View style={[styles.nowCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.label, { color: theme.textSubtle }]}>SYNCED NOW PLAYING</Text>
        {currentTrack ? (
          <View style={styles.syncedRow}>
            <ArtworkImage uri={currentTrack.artwork} size={64} borderRadius={12} theme={theme} />
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text numberOfLines={1} style={[styles.syncedTitle, { color: theme.text }]}>
                {currentTrack.title}
              </Text>
              <Text numberOfLines={1} style={[styles.syncedArtist, { color: theme.textMuted }]}>
                {currentTrack.artist} · {formatDuration(positionMs)} /{' '}
                {formatDuration(durationMs || currentTrack.durationMs)}
              </Text>
            </View>
            <Pressable
              onPress={togglePlayPause}
              style={[styles.syncPlayBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={22}
                color={theme.primaryText}
              />
            </Pressable>
            <Pressable onPress={jamNextTrack} style={styles.skipBtn}>
              <Ionicons name="play-skip-forward" size={22} color={theme.text} />
            </Pressable>
          </View>
        ) : (
          <Text style={[styles.emptyNow, { color: theme.textMuted }]}>
            No track playing in this room yet. Go to Search or Library and play any song — everyone in the room will hear it automatically!
          </Text>
        )}
      </View>

      <View style={[styles.nowCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.label, { color: theme.textSubtle }]}>
          SHARED QUEUE ({jamRoom.queue.length})
        </Text>
        {jamRoom.queue.length === 0 ? (
          <Text style={[styles.emptyNow, { color: theme.textMuted }]}>
            Tap the radio icon on any song in Search or Library to add it to the shared queue.
          </Text>
        ) : (
          jamRoom.queue.map((t, idx) => (
            <View key={`${t.id}_${idx}`} style={styles.queueItem}>
              <Text style={[styles.queueIdx, { color: theme.textSubtle }]}>{idx + 1}</Text>
              <ArtworkImage uri={t.artwork} size={38} borderRadius={8} theme={theme} />
              <View style={{ flex: 1, marginLeft: 10 }}>
                <Text numberOfLines={1} style={[styles.qTitle, { color: theme.text }]}>
                  {t.title}
                </Text>
                <Text numberOfLines={1} style={[styles.qSub, { color: theme.textMuted }]}>
                  {t.artist}
                </Text>
              </View>
            </View>
          ))
        )}
      </View>

      <View style={[styles.nowCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.label, { color: theme.textSubtle }]}>LIVE VIBE & CHAT</Text>
        <View style={styles.emojiBar}>
          {QUICK_EMOJIS.map((emoji) => (
            <Pressable
              key={emoji}
              onPress={() => jamSendReaction(emoji)}
              style={[styles.emojiBtn, { backgroundColor: theme.bgElevated, borderColor: theme.border }]}
            >
              <Text style={styles.emojiText}>{emoji}</Text>
            </Pressable>
          ))}
        </View>

        <View style={styles.chatRow}>
          <TextInput
            value={chatMsg}
            onChangeText={setChatMsg}
            onSubmitEditing={handleSendChat}
            placeholder="Say something to listeners..."
            placeholderTextColor={theme.textSubtle}
            style={[
              styles.chatInput,
              { backgroundColor: theme.bgElevated, color: theme.text, borderColor: theme.border },
            ]}
          />
          <Pressable
            onPress={handleSendChat}
            style={[styles.sendBtn, { backgroundColor: theme.primary }]}
          >
            <Ionicons name="send" size={16} color={theme.primaryText} />
          </Pressable>
        </View>

        {jamReactions.slice(0, 8).map((r) => (
          <View key={r.id} style={styles.reactionRow}>
            <Text style={styles.reactionEmoji}>{r.emoji}</Text>
            <Text style={[styles.reactionText, { color: theme.text }]}>
              <Text style={{ fontWeight: '700', color: theme.secondary }}>{r.senderName}</Text>
              {r.message ? `: ${r.message}` : ' reacted'}
            </Text>
          </View>
        ))}
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 150, gap: 14 },
  heroCard: {
    padding: 20,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
  },
  heroBadge: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  heading: { fontSize: 24, fontWeight: '800', textAlign: 'center' },
  subheading: {
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 6,
    marginBottom: 18,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    alignSelf: 'flex-start',
    marginBottom: 8,
  },
  input: {
    width: '100%',
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14.5,
    marginBottom: 14,
  },
  primaryBtn: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 13,
    borderRadius: 14,
    gap: 8,
  },
  primaryBtnText: { fontSize: 15, fontWeight: '800' },
  joinCard: {
    padding: 18,
    borderRadius: 20,
    borderWidth: 1,
  },
  sectionTitle: { fontSize: 18, fontWeight: '800' },
  joinSub: { fontSize: 13, marginTop: 4, marginBottom: 12 },
  joinRow: { flexDirection: 'row', gap: 10 },
  codeInput: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 16,
    fontWeight: '800',
    letterSpacing: 3,
  },
  joinBtn: {
    paddingHorizontal: 22,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: { fontSize: 15, fontWeight: '800' },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    gap: 8,
  },
  errorText: { flex: 1, fontSize: 13 },
  roomHeader: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  roomTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  liveRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  liveDot: { width: 8, height: 8, borderRadius: 4 },
  liveText: { fontSize: 11, fontWeight: '800', letterSpacing: 1 },
  roomCode: { fontSize: 28, fontWeight: '900', letterSpacing: 3, marginTop: 2 },
  roomBtns: { flexDirection: 'row', gap: 8 },
  iconPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    gap: 5,
  },
  iconPillText: { fontSize: 12, fontWeight: '700' },
  eventBanner: { fontSize: 12.5, marginTop: 8 },
  membersWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  memberChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    gap: 5,
  },
  memberName: { fontSize: 12.5, fontWeight: '600' },
  nowCard: {
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  syncedRow: { flexDirection: 'row', alignItems: 'center' },
  syncedTitle: { fontSize: 15, fontWeight: '700' },
  syncedArtist: { fontSize: 12.5, marginTop: 3 },
  syncPlayBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 8,
  },
  skipBtn: { padding: 8, marginLeft: 4 },
  emptyNow: { fontSize: 13, lineHeight: 19 },
  queueItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 6,
  },
  queueIdx: { width: 22, fontSize: 13, fontWeight: '700' },
  qTitle: { fontSize: 14, fontWeight: '600' },
  qSub: { fontSize: 12, marginTop: 1 },
  emojiBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  emojiBtn: {
    width: 44,
    height: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emojiText: { fontSize: 19 },
  chatRow: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  chatInput: {
    flex: 1,
    height: 42,
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 13.5,
  },
  sendBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reactionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    gap: 8,
  },
  reactionEmoji: { fontSize: 16 },
  reactionText: { fontSize: 13, flex: 1 },
});
