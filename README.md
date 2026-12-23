# PulseWave — Expo Music App

A custom-themed , Spotify-style Expo React Native music player with background playback (continues when the screen turns off), mobile device storage for offline playlists & liked tracks, Reels / YouTube / keyword search with live preview, and real-time **Listen Together (Jam)** rooms.

## Features

- **4 Curated Dark Themes** (distinct from Spotify green): *Pulse Violet* (default), *Crimson Velvet*, *Arctic Aurora*, and *Amber Vinyl*
- **Search & Link Resolver + Preview**:
  - Paste any **Instagram Reels** URL, **YouTube / YouTube Music / Shorts** URL, or direct audio link
  - Or search by **song / artist keywords**
  - Tap **Preview** to listen immediately before deciding to **Like** or **Add to Playlist**
- **Mobile Device Storage**:
  - Playlists, Liked Songs, and theme preferences persist in on-device storage
  - Audio tracks added to playlists or downloaded are saved into app storage (`documentDirectory/pulsewave_tracks/`) for offline playback
  - Import local `.mp3` / `.m4a` files directly from your phone
- **Background Playback (Screen Off)**:
  - Configured with `expo-audio` background audio mode, iOS `UIBackgroundModes: ["audio"]`, and Android media foreground service permissions
- **Listen Together (Jam Rooms)**:
  - Host a room and share the 6-character code
  - Two or more listeners stay synced on track, play/pause, seek position, shared queue, and live reactions/chat

## Project Structure

- `mobile/` — Expo React Native TypeScript app
- `server/` — Node.js Express + WebSocket (`ws`) companion server for Reels/YouTube link resolution, audio range streaming proxy, and Listen Together sync

## Quick Start

### 1. Start the Companion Server

```powershell
cd d:\Rohit\music\server
npm start
```

> **Optional (recommended for Instagram Reels & broader YouTube extraction):**
> Install `yt-dlp` in your PATH or in `server/.venv`:
> ```powershell
> python -m venv d:\Rohit\music\server\.venv
> d:\Rohit\music\server\.venv\Scripts\pip install yt-dlp
> ```

The server prints your PC's LAN IP (e.g. `http://192.168.1.25:4000`). Enter this URL inside the mobile app's **Settings** screen if testing on a physical phone over Wi-Fi (or `http://10.0.2.2:4000` on an Android Emulator).

### 2. Start the Expo App

```powershell
cd d:\Rohit\music\mobile
npx expo start
```

Scan the QR code with **Expo Go** on Android or iOS, or press `a` for Android Emulator.
