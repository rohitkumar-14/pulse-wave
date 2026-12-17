import React, { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { MusicProvider, useMusic } from './src/context/MusicContext';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { LibraryScreen } from './src/screens/LibraryScreen';
import { JamScreen } from './src/screens/JamScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { MiniPlayer } from './src/components/MiniPlayer';
import { NowPlayingModal } from './src/components/NowPlayingModal';
import { PlaylistPickerModal } from './src/components/PlaylistPickerModal';
import { Track } from './src/types/music';

type TabKey = 'home' | 'search' | 'library' | 'jam';

const AppShell: React.FC = () => {
  const {
    theme,
    likedIds,
    playlists,
    currentTrack,
    isPlaying,
    isBuffering,
    positionMs,
    durationMs,
    shuffle,
    repeatMode,
    downloadingIds,
    jamRoom,
    togglePlayPause,
    playNext,
    playPrevious,
    seekTo,
    toggleShuffle,
    cycleRepeat,
    toggleLike,
    createPlaylist,
    addTrackToPlaylist,
    downloadTrackToStorage,
    deleteTrackPermanently,
  } = useMusic();

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [showSettings, setShowSettings] = useState(false);
  const [showNowPlaying, setShowNowPlaying] = useState(false);
  const [pickerTrack, setPickerTrack] = useState<Track | null>(null);

  const tabs: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }[] = [
    { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
    { key: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
    { key: 'library', label: 'Library', icon: 'library-outline', activeIcon: 'library' },
    { key: 'jam', label: 'Jam', icon: 'radio-outline', activeIcon: 'radio' },
  ];

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: theme.bg }]} edges={['top', 'left', 'right']}>
      <StatusBar style="light" />

      <View style={styles.screenArea}>
        {showSettings ? (
          <SettingsScreen onBack={() => setShowSettings(false)} />
        ) : activeTab === 'home' ? (
          <HomeScreen
            onOpenSearch={() => setActiveTab('search')}
            onOpenLibrary={() => setActiveTab('library')}
            onOpenJam={() => setActiveTab('jam')}
            onOpenSettings={() => setShowSettings(true)}
            onPickPlaylistForTrack={(t) => setPickerTrack(t)}
          />
        ) : activeTab === 'library' ? (
          <LibraryScreen onPickPlaylistForTrack={(t) => setPickerTrack(t)} />
        ) : activeTab === 'jam' ? (
          <JamScreen />
        ) : null}

        <View
          style={[
            styles.persistedTab,
            { display: !showSettings && activeTab === 'search' ? 'flex' : 'none' },
          ]}
        >
          <SearchScreen onPickPlaylistForTrack={(t) => setPickerTrack(t)} />
        </View>
      </View>

      <View style={styles.bottomDock}>
        <MiniPlayer
          track={currentTrack}
          theme={theme}
          isPlaying={isPlaying}
          isBuffering={isBuffering}
          isLiked={currentTrack ? likedIds.includes(currentTrack.id) : false}
          positionMs={positionMs}
          durationMs={durationMs || currentTrack?.durationMs || 0}
          jamCode={jamRoom?.code}
          onPress={() => setShowNowPlaying(true)}
          onTogglePlay={togglePlayPause}
          onToggleLike={() => currentTrack && toggleLike(currentTrack)}
          onNext={playNext}
        />

        <SafeAreaView
          edges={['bottom']}
          style={[
            styles.tabBar,
            { backgroundColor: theme.bgElevated, borderTopColor: theme.border },
          ]}
        >
          {tabs.map((tab) => {
            const focused = !showSettings && activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                onPress={() => {
                  setShowSettings(false);
                  setActiveTab(tab.key);
                }}
                style={styles.tabItem}
              >
                <View style={styles.tabIconWrap}>
                  <Ionicons
                    name={focused ? tab.activeIcon : tab.icon}
                    size={22}
                    color={focused ? theme.primary : theme.textMuted}
                  />
                  {tab.key === 'jam' && jamRoom && (
                    <View style={[styles.jamBadgeDot, { backgroundColor: theme.secondary }]} />
                  )}
                </View>
                <Text
                  style={[
                    styles.tabLabel,
                    { color: focused ? theme.primary : theme.textMuted },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </SafeAreaView>
      </View>

      <NowPlayingModal
        visible={showNowPlaying}
        track={currentTrack}
        theme={theme}
        isPlaying={isPlaying}
        isBuffering={isBuffering}
        isLiked={currentTrack ? likedIds.includes(currentTrack.id) : false}
        isSavedOffline={Boolean(currentTrack?.localUri)}
        isDownloading={currentTrack ? Boolean(downloadingIds[currentTrack.id]) : false}
        shuffle={shuffle}
        repeatMode={repeatMode}
        positionMs={positionMs}
        durationMs={durationMs}
        jamCode={jamRoom?.code}
        onClose={() => setShowNowPlaying(false)}
        onTogglePlay={togglePlayPause}
        onNext={playNext}
        onPrevious={playPrevious}
        onSeek={seekTo}
        onToggleLike={() => currentTrack && toggleLike(currentTrack)}
        onToggleShuffle={toggleShuffle}
        onCycleRepeat={cycleRepeat}
        onOpenPlaylistPicker={() => {
          if (currentTrack) {
            setShowNowPlaying(false);
            setPickerTrack(currentTrack);
          }
        }}
        onDownload={() => currentTrack && downloadTrackToStorage(currentTrack)}
        onOpenJam={() => {
          setShowNowPlaying(false);
          setShowSettings(false);
          setActiveTab('jam');
        }}
        onDeletePermanent={() => {
          if (currentTrack) {
            deleteTrackPermanently(currentTrack.id);
            setShowNowPlaying(false);
          }
        }}
      />

      <PlaylistPickerModal
        visible={Boolean(pickerTrack)}
        track={pickerTrack}
        playlists={playlists}
        theme={theme}
        onClose={() => setPickerTrack(null)}
        onSelectPlaylist={(playlistId, track) => addTrackToPlaylist(playlistId, track)}
        onCreateAndAdd={(name, track) => createPlaylist(name, track)}
      />
    </SafeAreaView>
  );
};

export default function App() {
  return (
    <SafeAreaProvider>
      <MusicProvider>
        <AppShell />
      </MusicProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  screenArea: {
    flex: 1,
  },
  persistedTab: {
    flex: 1,
  },
  bottomDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingBottom: 6,
  },
  tabItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabIconWrap: {
    position: 'relative',
  },
  jamBadgeDot: {
    position: 'absolute',
    right: -5,
    top: -2,
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '700',
    marginTop: 3,
  },
});
