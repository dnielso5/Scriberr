import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/features/auth/hooks/useAuth';
import type { 
  Collection, 
  CollectionRecording, 
  CombinedSummaryResponse,
  TranscriptSummaryResponse,
  CreateCollectionRequest, 
  UpdateCollectionRequest,
  AddRecordingsRequest 
} from '@/types/collection';

// Query keys
export const collectionKeys = {
  all: ['collections'] as const,
  lists: () => [...collectionKeys.all, 'list'] as const,
  list: () => [...collectionKeys.lists()] as const,
  details: () => [...collectionKeys.all, 'detail'] as const,
  detail: (id: string) => [...collectionKeys.details(), id] as const,
  recordings: (id: string) => [...collectionKeys.detail(id), 'recordings'] as const,
  combinedSummary: (id: string) => [...collectionKeys.detail(id), 'combinedSummary'] as const,
  transcriptSummary: (id: string) => [...collectionKeys.detail(id), 'transcriptSummary'] as const,
  forRecording: (recordingId: string) => [...collectionKeys.all, 'forRecording', recordingId] as const,
  colors: () => [...collectionKeys.all, 'colors'] as const,
};

// List all collections
export function useCollections() {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.list(),
    queryFn: async () => {
      const response = await fetch('/api/v1/collections', {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch collections');
      }

      return response.json() as Promise<Collection[]>;
    },
  });
}

// Get a single collection
export function useCollection(id: string) {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.detail(id),
    queryFn: async () => {
      const response = await fetch(`/api/v1/collections/${id}`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch collection');
      }

      return response.json() as Promise<Collection>;
    },
    enabled: !!id,
  });
}

// Get recordings in a collection
export function useCollectionRecordings(collectionId: string) {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.recordings(collectionId),
    queryFn: async () => {
      const response = await fetch(`/api/v1/collections/${collectionId}/recordings`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch collection recordings');
      }

      return response.json() as Promise<CollectionRecording[]>;
    },
    enabled: !!collectionId,
  });
}

// Get collections for a specific recording
export function useRecordingCollections(recordingId: string) {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.forRecording(recordingId),
    queryFn: async () => {
      const response = await fetch(`/api/v1/transcription/${recordingId}/collections`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch recording collections');
      }

      return response.json() as Promise<Collection[]>;
    },
    enabled: !!recordingId,
  });
}

// Get color palette
export function useCollectionColors() {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.colors(),
    queryFn: async () => {
      const response = await fetch('/api/v1/collections/colors', {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch colors');
      }

      return response.json() as Promise<string[]>;
    },
    staleTime: Infinity, // Colors don't change
  });
}

// Create a new collection
export function useCreateCollection() {
  const { getAuthHeaders } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: CreateCollectionRequest) => {
      const response = await fetch('/api/v1/collections', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to create collection');
      }

      return response.json() as Promise<Collection>;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: collectionKeys.lists() });
    },
  });
}

// Update a collection
export function useUpdateCollection() {
  const { getAuthHeaders } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: UpdateCollectionRequest }) => {
      const response = await fetch(`/api/v1/collections/${id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to update collection');
      }

      return response.json() as Promise<Collection>;
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: collectionKeys.lists() });
      queryClient.invalidateQueries({ queryKey: collectionKeys.detail(variables.id) });
    },
  });
}

// Delete a collection
export function useDeleteCollection() {
  const { getAuthHeaders } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => {
      const response = await fetch(`/api/v1/collections/${id}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to delete collection');
      }

      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: collectionKeys.lists() });
    },
  });
}

// Add recordings to a collection
export function useAddRecordingsToCollection() {
  const { getAuthHeaders } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ collectionId, data }: { collectionId: string; data: AddRecordingsRequest }) => {
      const response = await fetch(`/api/v1/collections/${collectionId}/recordings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...getAuthHeaders(),
        },
        body: JSON.stringify(data),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to add recordings to collection');
      }

      return response.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: collectionKeys.lists() });
      queryClient.invalidateQueries({ queryKey: collectionKeys.recordings(variables.collectionId) });
      // Also invalidate the forRecording queries for all affected recordings
      variables.data.recording_ids.forEach(recordingId => {
        queryClient.invalidateQueries({ queryKey: collectionKeys.forRecording(recordingId) });
      });
    },
  });
}

// Remove a recording from a collection
export function useRemoveRecordingFromCollection() {
  const { getAuthHeaders } = useAuth();
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ collectionId, recordingId }: { collectionId: string; recordingId: string }) => {
      const response = await fetch(`/api/v1/collections/${collectionId}/recordings/${recordingId}`, {
        method: 'DELETE',
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        const error = await response.json();
        throw new Error(error.error || 'Failed to remove recording from collection');
      }

      return response.json();
    },
    onSuccess: (_, variables) => {
      queryClient.invalidateQueries({ queryKey: collectionKeys.lists() });
      queryClient.invalidateQueries({ queryKey: collectionKeys.recordings(variables.collectionId) });
      queryClient.invalidateQueries({ queryKey: collectionKeys.forRecording(variables.recordingId) });
    },
  });
}

// Get combined summary for a collection
export function useCollectionCombinedSummary(collectionId: string) {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.combinedSummary(collectionId),
    queryFn: async () => {
      const response = await fetch(`/api/v1/collections/${collectionId}/combined-summary`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch combined summary');
      }

      return response.json() as Promise<CombinedSummaryResponse>;
    },
    enabled: !!collectionId,
  });
}

// Get transcript summary for a collection
export function useCollectionTranscriptSummary(collectionId: string) {
  const { getAuthHeaders } = useAuth();

  return useQuery({
    queryKey: collectionKeys.transcriptSummary(collectionId),
    queryFn: async () => {
      const response = await fetch(`/api/v1/collections/${collectionId}/transcript-summary`, {
        headers: getAuthHeaders(),
      });

      if (!response.ok) {
        throw new Error('Failed to fetch transcript summary');
      }

      return response.json() as Promise<TranscriptSummaryResponse>;
    },
    enabled: !!collectionId,
  });
}
