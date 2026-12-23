import React, { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useMusic } from '../context/MusicContext';
import { THEME_LIST } from '../themes/themes';
import { checkServerHealth } from '../services/api';

interface Props {
  onBack: () => void;
}

export const SettingsScreen: React.FC<Props> = ({ onBack }) => {
  const {
    theme,
    themeId,
    setThemeId,
    serverUrl,
    setServerUrl,
    userName,
    setUserName,
    offlineTrackIds,
    storageBytes,
  } = useMusic();

  const [draftUrl, setDraftUrl] = useState(serverUrl);
  const [testing, setTesting] = useState(false);
  const [healthStatus, setHealthStatus] = useState<string | null>(null);

  const handleSaveAndTest = async () => {
    setServerUrl(draftUrl);
    setTesting(true);
    setHealthStatus(null);
    try {
      const res = await checkServerHealth(draftUrl);
      const lan = res.lanAddresses?.[0];
      setHealthStatus(
        `Connected! yt-dlp: ${res.ytdlpAvailable ? 'Enabled (YouTube + Reels)' : 'Fallback mode'}` +
          ` · YouTube Cookies: ${res.youtubeCookiesConfigured ? 'Configured' : 'Not set'}` +
          (lan ? ` · LAN IP: http://${lan}:4000` : '')
      );
    } catch (err: any) {
      setHealthStatus(`Connection failed: ${err?.message || 'Server unreachable'}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      <View style={styles.topRow}>
        <Pressable
          onPress={onBack}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={20} color={theme.text} />
        </Pressable>
        <Text style={[styles.heading, { color: theme.text }]}>Themes & Settings</Text>
      </View>

      <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>APP THEME</Text>
      <View style={styles.themeGrid}>
        {THEME_LIST.map((t) => {
          const active = t.id === themeId;
          return (
            <Pressable
              key={t.id}
              onPress={() => setThemeId(t.id)}
              style={[
                styles.themeCard,
                {
                  backgroundColor: t.surface,
                  borderColor: active ? t.primary : t.border,
                  borderWidth: active ? 2 : 1,
                },
              ]}
            >
              <View style={styles.swatches}>
                <View style={[styles.swatch, { backgroundColor: t.primary }]} />
                <View style={[styles.swatch, { backgroundColor: t.secondary }]} />
                <View style={[styles.swatch, { backgroundColor: t.bg }]} />
              </View>
              <Text style={[styles.themeName, { color: t.text }]}>{t.name}</Text>
              <Text style={[styles.themeTagline, { color: t.textMuted }]}>{t.tagline}</Text>
              {active && (
                <View style={[styles.activeBadge, { backgroundColor: t.primary }]}>
                  <Text style={[styles.activeBadgeText, { color: t.primaryText }]}>Active</Text>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>

      <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>COMPANION SERVER (REELS, YOUTUBE & JAM)</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.cardDesc, { color: theme.textMuted }]}>
          On a physical phone, enter your PC's local Wi-Fi URL (for example http://192.168.1.25:4000). On Android Emulator use http://10.0.2.2:4000.
        </Text>
        <TextInput
          value={draftUrl}
          onChangeText={setDraftUrl}
          autoCapitalize="none"
          autoCorrect={false}
          placeholder="http://192.168.1.25:4000"
          placeholderTextColor={theme.textSubtle}
          style={[
            styles.input,
            { backgroundColor: theme.bgElevated, color: theme.text, borderColor: theme.border },
          ]}
        />
        <Pressable
          onPress={handleSaveAndTest}
          style={[styles.saveBtn, { backgroundColor: theme.primary }]}
        >
          {testing ? (
            <ActivityIndicator size="small" color={theme.primaryText} />
          ) : (
            <Text style={[styles.saveBtnText, { color: theme.primaryText }]}>
              Save & Test Connection
            </Text>
          )}
        </Pressable>
        {healthStatus && (
          <Text style={[styles.healthText, { color: theme.secondary }]}>{healthStatus}</Text>
        )}
      </View>

      <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>LISTENER PROFILE</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>Jam Display Name</Text>
        <TextInput
          value={userName}
          onChangeText={setUserName}
          placeholder="Your name..."
          placeholderTextColor={theme.textSubtle}
          style={[
            styles.input,
            { backgroundColor: theme.bgElevated, color: theme.text, borderColor: theme.border },
          ]}
        />
      </View>

      <Text style={[styles.sectionLabel, { color: theme.textSubtle }]}>MOBILE STORAGE</Text>
      <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
        <Text style={[styles.cardTitle, { color: theme.text }]}>
          {offlineTrackIds.length} songs stored on phone
        </Text>
        <Text style={[styles.cardDesc, { color: theme.textMuted }]}>
          Using {(storageBytes / (1024 * 1024)).toFixed(2)} MB in app document storage. Background audio mode stays active when your screen turns off.
        </Text>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  content: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 150 },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 20,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heading: { fontSize: 22, fontWeight: '800' },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: 8,
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 14,
  },
  themeCard: {
    width: '48.3%',
    padding: 14,
    borderRadius: 16,
  },
  swatches: { flexDirection: 'row', gap: 6, marginBottom: 10 },
  swatch: { width: 20, height: 20, borderRadius: 10 },
  themeName: { fontSize: 15, fontWeight: '800' },
  themeTagline: { fontSize: 11.5, marginTop: 2 },
  activeBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    marginTop: 8,
  },
  activeBadgeText: { fontSize: 10.5, fontWeight: '800' },
  card: {
    padding: 14,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 14,
  },
  cardTitle: { fontSize: 15, fontWeight: '700', marginBottom: 6 },
  cardDesc: { fontSize: 12.5, lineHeight: 18, marginBottom: 10 },
  input: {
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    fontSize: 14,
    marginBottom: 10,
  },
  saveBtn: {
    height: 44,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveBtnText: { fontSize: 14, fontWeight: '700' },
  healthText: { fontSize: 12.5, marginTop: 10, lineHeight: 18 },
});
