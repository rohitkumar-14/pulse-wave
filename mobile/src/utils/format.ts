import { SourceType } from '../types/music';

export function formatDuration(ms?: number): string {
  if (!ms || ms <= 0 || Number.isNaN(ms)) return '0:00';
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const pad = (n: number) => (n < 10 ? `0${n}` : `${n}`);
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${minutes}:${pad(seconds)}`;
}

export function getSourceLabel(sourceType: SourceType): string {
  switch (sourceType) {
    case 'youtube':
      return 'YouTube';
    case 'audius':
      return 'Audius';
    case 'archive':
      return 'Archive';
    case 'reels':
      return 'Reels';
    case 'catalog':
      return 'Preview';
    case 'local':
      return 'Device';
    case 'direct':
      return 'Stream';
    case 'demo':
      return 'Featured';
    default:
      return 'Track';
  }
}
