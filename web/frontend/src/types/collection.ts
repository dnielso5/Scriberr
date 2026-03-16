export interface Collection {
  id: string;
  name: string;
  description?: string;
  color: string;
  recording_count: number;
  combined_summary?: string;
  combined_summary_model?: string;
  combined_summary_at?: string;
  transcript_summary?: string;
  transcript_summary_model?: string;
  transcript_summary_at?: string;
  created_at: string;
  updated_at: string;
}

export interface CombinedSummaryResponse {
  collection_id: string;
  content: string | null;
  model: string | null;
  generated_at: string | null;
}

export interface TranscriptSummaryResponse {
  collection_id: string;
  content: string | null;
  model: string | null;
  generated_at: string | null;
}

export interface CollectionRecording {
  id: string;
  title?: string;
  status: "uploaded" | "pending" | "processing" | "completed" | "failed";
  created_at: string;
  audio_path: string;
  diarization?: boolean;
  is_multi_track?: boolean;
  summary?: string;
  transcript?: string;
}

export interface CreateCollectionRequest {
  name: string;
  description?: string;
  color?: string;
}

export interface UpdateCollectionRequest {
  name?: string;
  description?: string;
  color?: string;
}

export interface AddRecordingsRequest {
  recording_ids: string[];
}

// Default color palette
export const COLLECTION_COLORS = [
  "#EF4444", // red
  "#F97316", // orange
  "#EAB308", // yellow
  "#22C55E", // green
  "#06B6D4", // cyan
  "#3B82F6", // blue
  "#8B5CF6", // purple
  "#EC4899", // pink
] as const;

export const DEFAULT_COLLECTION_COLOR = "#3B82F6";
