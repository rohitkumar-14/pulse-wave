import React, { useState } from 'react';
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { AppTheme, Playlist, Track } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface Props {
  visible: boolean;
  track: Track | null;
  playlists: Playlist[];
  theme: AppTheme;
  onClose: () => void;
  onSelectPlaylist: (playlistId: string, track: Track) => void;
  onCreateAndAdd: (name: string, track: Track) => void;
}

export const PlaylistPickerModal: React.FC<Props> = ({
  visible,
  track,
  playlists,
  theme,
  onClose,
  onSelectPlaylist,
  onCreateAndAdd,
}) => {
  const [newName, setNewName] = useState('');

  if (!track) return null;

  const handleCreate = () => {
    const clean = newName.trim();
    if (!clean) return;
    onCreateAndAdd(clean, track);
    setNewName('');
    onClose();
  };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.backdrop}
      >
        <Pressable style={styles.dismissArea} onPress={onClose} />
        <View
          style={[
            styles.sheet,
            { backgroundColor: theme.bgElevated, borderColor: theme.border },
          ]}
        >
          <View style={[styles.handle, { backgroundColor: theme.border }]} />
          <View style={styles.header}>
            <ArtworkImage uri={track.artwork} size={44} borderRadius={8} theme={theme} />
            <View style={styles.headerMeta}>
              <Text numberOfLines={1} style={[styles.headerTitle, { color: theme.text }]}>
                Add to Playlist
              </Text>
              <Text numberOfLines={1} style={[styles.headerSub, { color: theme.textMuted }]}>
                {track.title} · {track.artist}
              </Text>
            </View>
            <Pressable onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={24} color={theme.textMuted} />
            </Pressable>
          </View>

          <View style={styles.createRow}>
            <TextInput
              value={newName}
              onChangeText={setNewName}
              placeholder="New playlist name..."
              placeholderTextColor={theme.textSubtle}
              style={[
                styles.input,
                {
                  backgroundColor: theme.surface,
                  color: theme.text,
                  borderColor: theme.border,
                },
              ]}
              onSubmitEditing={handleCreate}
            />
            <Pressable
              onPress={handleCreate}
              style={[styles.createBtn, { backgroundColor: theme.primary }]}
            >
              <Ionicons name="add" size={20} color={theme.primaryText} />
              <Text style={[styles.createBtnText, { color: theme.primaryText }]}>Create</Text>
            </Pressable>
          </View>

          <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>
            YOUR PLAYLISTS (SAVED ON DEVICE)
          </Text>

          <FlatList
            data={playlists}
            keyExtractor={(p) => p.id}
            style={styles.list}
            ListEmptyComponent={
              <Text style={[styles.emptyText, { color: theme.textMuted }]}>
                No playlists yet. Create one above and this track will be saved offline to your phone!
              </Text>
            }
            renderItem={({ item }) => {
              const alreadyAdded = item.trackIds.includes(track.id);
              return (
                <Pressable
                  onPress={() => {
                    onSelectPlaylist(item.id, track);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.playlistItem,
                    {
                      backgroundColor: pressed ? theme.surfaceHigh : theme.surface,
                      borderColor: alreadyAdded ? theme.primary : theme.border,
                    },
                  ]}
                >
                  <View style={[styles.plIcon, { backgroundColor: theme.accentSoft }]}>
                    <Ionicons name="musical-notes" size={18} color={theme.primary} />
                  </View>
                  <View style={styles.plMeta}>
                    <Text style={[styles.plName, { color: theme.text }]}>{item.name}</Text>
                    <Text style={[styles.plCount, { color: theme.textMuted }]}>
                      {item.trackIds.length} {item.trackIds.length === 1 ? 'song' : 'songs'}
                    </Text>
                  </View>
                  <Ionicons
                    name={alreadyAdded ? 'checkmark-circle' : 'add-circle-outline'}
                    size={22}
                    color={alreadyAdded ? theme.primary : theme.textMuted}
                  />
                </Pressable>
              );
            }}
          />
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  dismissArea: {
    flex: 1,
  },
  sheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderTopWidth: 1,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 30,
    maxHeight: '75%',
  },
  handle: {
    alignSelf: 'center',
    width: 42,
    height: 4,
    borderRadius: 2,
    marginBottom: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  headerMeta: {
    flex: 1,
    marginHorizontal: 12,
  },
  headerTitle: {
    fontSize: 17,
    fontWeight: '700',
  },
  headerSub: {
    fontSize: 13,
    marginTop: 2,
  },
  createRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 16,
  },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontSize: 14,
  },
  createBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderRadius: 12,
    gap: 4,
  },
  createBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginBottom: 10,
  },
  list: {
    maxHeight: 280,
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
    lineHeight: 20,
  },
  playlistItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  plIcon: {
    width: 38,
    height: 38,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plMeta: {
    flex: 1,
    marginLeft: 12,
  },
  plName: {
    fontSize: 15,
    fontWeight: '600',
  },
  plCount: {
    fontSize: 12,
    marginTop: 2,
  },
});
