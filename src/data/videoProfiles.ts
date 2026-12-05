export const VIDEO_RESOLUTIONS = {
  '720p': { width: 1280, height: 720, label: '1280×720 HD' },
  '1080p': { width: 1920, height: 1080, label: '1920×1080 Full HD' },
  '1440p': { width: 2560, height: 1440, label: '2560×1440 QHD' },
  '2160p': { width: 3840, height: 2160, label: '3840×2160 4K UHD' },
} as const;

export type VideoResolution = keyof typeof VIDEO_RESOLUTIONS;
export const DEFAULT_VIDEO_RESOLUTION: VideoResolution = '1440p';
export const VIDEO_FPS = 30;
