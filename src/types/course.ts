import type { VideoResolution } from '../data/videoProfiles';

export interface SubtitleCue {
  id: number;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SlideSegment {
  segmentIndex: number;
  startSec: number;
  endSec: number;
  cues: SubtitleCue[];
  fullText: string;
}

export interface ComparisonItem {
  label: string;
  code: string;
}

export interface KeyValueRow {
  term: string;
  desc: string;
  note?: string;
}

export interface VisualCell {
  value: string;
  topLabel?: string;
  bottomLabel?: string;
  bottomAccent?: 'muted' | 'red';
  variant?: 'default' | 'active' | 'stop';
}

export interface PracticeTask {
  number: number;
  prompt: string;
  solution: string;
}

export type SlideBlock =
  | { type: 'paragraph'; text: string }
  | { type: 'subheading'; text: string }
  | { type: 'code'; code: string; caption?: string }
  | { type: 'list'; items: string[] }
  | { type: 'comparison'; items: ComparisonItem[] }
  | { type: 'rows'; rows: KeyValueRow[] }
  | { type: 'cells'; cells: VisualCell[] }
  | { type: 'vs'; label: string; text: string }
  | { type: 'kid'; label: string; text: string }
  | { type: 'tasks'; tasks: PracticeTask[] };

export interface CourseSlide {
  id: string;
  segmentIndex: number;
  topicId: string;
  topicNumber: number; // 0 for intro, 1..10 for topics, 11 for outro
  topicTitle: string;
  slideIndexInTopic: number;
  totalSlidesInTopic: number;
  title: string;
  subtitle?: string;
  blocks: SlideBlock[];
  robotScenarioId?: string;
}

export interface CourseTopic {
  id: string;
  number: number;
  title: string;
  desc: string;
  group: 'Основы' | 'Повторение и данные' | 'Свои команды' | 'Практика';
  slideIds: string[];
}

export interface RobotWall {
  /** Wall between (x, y) and adjacent cell on given side */
  x: number;
  y: number;
  side: 'right' | 'bottom';
}

export interface RobotStep {
  x: number;
  y: number;
  filled: string[]; // "x,y" keys
  line: number;
  action: string;
  crashed?: boolean;
}

export interface RobotScenario {
  id: string;
  title: string;
  slideRef: string;
  description: string;
  cols: number;
  rows: number;
  startX: number;
  startY: number;
  walls: RobotWall[];
  codeLines: string[];
  /** Declarative program identifier executed by the pure robot engine */
  programId:
    | 'hero_demo'
    | 'cond_wall'
    | 'while_wall'
    | 'func_fill_row'
    | 'func_go_and_fill'
    | 'route_list'
    | 'stairs_list'
    | 'task_corner'
    | 'task_every_second'
    | 'task_rect_3x4';
}

export type VoiceName = 'Charon' | 'Puck' | 'Kore' | 'Fenrir' | 'Zephyr';
export type TtsModel = 'gemini-3.8-flash-tts' | 'gemini-3.8-flash-lite-tts';
export type VoiceStyleId = 'educator' | 'studio' | 'energetic' | 'mentor';

export interface VoiceOption {
  name: VoiceName;
  label: string;
  gender: 'Мужской' | 'Женский';
  description: string;
}

export interface VoiceStyleOption {
  id: VoiceStyleId;
  label: string;
  description: string;
  prompt: string;
}

export interface GeneratedAudioClip {
  slideId: string;
  voiceName: VoiceName;
  model: TtsModel;
  styleId: VoiceStyleId;
  audioBase64: string;
  durationSec: number;
  cached?: boolean;
}

export type { VideoResolution } from '../data/videoProfiles';
export type VideoScope = 'current' | 'demo3' | 'topic' | 'full';
export type VideoExportFormat = 'webm' | 'mp4';
export type AudioSourceMode = 'tts' | 'custom' | 'none';

export interface SlideAudioRange {
  part: 1 | 2;
  partStartSec: number;
  partEndSec: number;
  /** Offset inside the combined (Part 1 + gap + Part 2) timeline */
  startSec: number;
  endSec: number;
}

export interface CustomAudioTrack {
  fileName: string;
  objectUrl: string;
  durationSec: number;
  sampleRate: number;
  monoSamples: Float32Array;
  isBuiltIn?: boolean;
  slideRanges?: Record<string, SlideAudioRange>;
}

export interface VideoExportOptions {
  scope: VideoScope;
  topicId: string;
  resolution: VideoResolution;
  theme: 'light' | 'dark';
  burnSubtitles: boolean;
  showProgressBar: boolean;
  exportFormat: VideoExportFormat;
  audioSource: AudioSourceMode;
  voiceName: VoiceName;
  styleId: VoiceStyleId;
  model: TtsModel;
  useVoiceover: boolean;
  includeNaturalBreaths: boolean;
}

export interface VideoExportArtifact {
  id?: string;
  videoUrl: string;
  downloadUrl: string;
  fileName: string;
  isBlobUrl: boolean;
  format: VideoExportFormat;
  videoSizeMb: string;
  wavUrl: string | null;
  srtText: string;
  totalDurationSec: number;
  slideCount: number;
  createdAt: number;
}

export interface SavedExportItem {
  id: string;
  fileName: string;
  format: VideoExportFormat;
  mimeType: string;
  sizeBytes: number;
  durationSec: number;
  slideCount: number;
  createdAt: number;
  downloadUrl: string;
  previewUrl: string;
}
