import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Loader2, Plus, FolderPlus } from "lucide-react";
import { cn } from "@/lib/utils";
import { 
  useCollections, 
  useRecordingCollections,
  useAddRecordingsToCollection,
  useRemoveRecordingFromCollection 
} from "../hooks/useCollections";
import { CreateCollectionDialog } from "./CreateCollectionDialog";
import type { Collection } from "@/types/collection";

interface AddToCollectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  recordingId: string;
  recordingTitle?: string;
}

export function AddToCollectionDialog({
  open,
  onOpenChange,
  recordingId,
  recordingTitle,
}: AddToCollectionDialogProps) {
  const [selectedCollections, setSelectedCollections] = useState<Set<string>>(new Set());
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  const { data: collections, isLoading: collectionsLoading } = useCollections();
  const { data: recordingCollections, isLoading: recordingCollectionsLoading } = useRecordingCollections(recordingId);
  
  const addMutation = useAddRecordingsToCollection();
  const removeMutation = useRemoveRecordingFromCollection();

  const isLoading = collectionsLoading || recordingCollectionsLoading;
  const isSaving = addMutation.isPending || removeMutation.isPending;

  // Initialize selected collections when data loads
  useEffect(() => {
    if (recordingCollections && open) {
      setSelectedCollections(new Set(recordingCollections.map(c => c.id)));
    }
  }, [recordingCollections, open]);

  // Reset when dialog closes
  useEffect(() => {
    if (!open) {
      setSelectedCollections(new Set());
    }
  }, [open]);

  const initialCollectionIds = new Set(recordingCollections?.map(c => c.id) || []);

  const handleToggleCollection = (collectionId: string) => {
    setSelectedCollections(prev => {
      const next = new Set(prev);
      if (next.has(collectionId)) {
        next.delete(collectionId);
      } else {
        next.add(collectionId);
      }
      return next;
    });
  };

  const handleSave = async () => {
    // Find collections to add and remove
    const toAdd: string[] = [];
    const toRemove: string[] = [];

    selectedCollections.forEach(id => {
      if (!initialCollectionIds.has(id)) {
        toAdd.push(id);
      }
    });

    initialCollectionIds.forEach(id => {
      if (!selectedCollections.has(id)) {
        toRemove.push(id);
      }
    });

    try {
      // Add to new collections
      for (const collectionId of toAdd) {
        await addMutation.mutateAsync({
          collectionId,
          data: { recording_ids: [recordingId] },
        });
      }

      // Remove from collections
      for (const collectionId of toRemove) {
        await removeMutation.mutateAsync({
          collectionId,
          recordingId,
        });
      }

      onOpenChange(false);
    } catch (error) {
      console.error("Failed to update collections:", error);
    }
  };

  const handleCreateSuccess = (newCollection: Collection) => {
    // Auto-select the newly created collection
    setSelectedCollections(prev => new Set([...prev, newCollection.id]));
  };

  const hasChanges = () => {
    if (selectedCollections.size !== initialCollectionIds.size) return true;
    for (const id of selectedCollections) {
      if (!initialCollectionIds.has(id)) return true;
    }
    return false;
  };

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="sm:max-w-md glass-card rounded-[var(--radius-card)] p-0 gap-0 overflow-hidden border border-[var(--border-subtle)] shadow-[var(--shadow-float)]">
          <DialogHeader className="p-6 pb-2">
            <DialogTitle className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              Add to Collection
            </DialogTitle>
            <DialogDescription className="text-[var(--text-secondary)] text-sm mt-1.5">
              {recordingTitle 
                ? `Select collections for "${recordingTitle}"`
                : "Select collections for this recording"}
            </DialogDescription>
          </DialogHeader>

          <div className="px-6 py-4">
            {isLoading ? (
              <div className="flex items-center justify-center py-8">
                <Loader2 className="h-6 w-6 animate-spin text-[var(--text-tertiary)]" />
              </div>
            ) : collections && collections.length > 0 ? (
              <div className="space-y-2 max-h-64 overflow-y-auto pr-2 custom-scrollbar">
                {collections.map((collection) => (
                  <label
                    key={collection.id}
                    className={cn(
                      "flex items-center gap-3 p-3 rounded-[var(--radius-btn)] cursor-pointer transition-colors",
                      "hover:bg-[var(--secondary)] border border-transparent",
                      selectedCollections.has(collection.id) && "bg-[var(--brand-light)] border-[var(--brand-solid)]/20"
                    )}
                  >
                    <Checkbox
                      checked={selectedCollections.has(collection.id)}
                      onCheckedChange={() => handleToggleCollection(collection.id)}
                      className="data-[state=checked]:bg-[var(--brand-solid)] data-[state=checked]:border-[var(--brand-solid)]"
                    />
                    <div
                      className="w-3 h-3 rounded-full flex-shrink-0"
                      style={{ backgroundColor: collection.color }}
                    />
                    <div className="flex-1 min-w-0">
                      <div className="font-medium text-[var(--text-primary)] truncate">
                        {collection.name}
                      </div>
                      {collection.description && (
                        <div className="text-xs text-[var(--text-tertiary)] truncate">
                          {collection.description}
                        </div>
                      )}
                    </div>
                    <div className="text-xs text-[var(--text-tertiary)]">
                      {collection.recording_count} {collection.recording_count === 1 ? 'item' : 'items'}
                    </div>
                  </label>
                ))}
              </div>
            ) : (
              <div className="text-center py-8">
                <FolderPlus className="h-12 w-12 mx-auto text-[var(--text-tertiary)] mb-3" />
                <p className="text-[var(--text-secondary)] mb-1">No collections yet</p>
                <p className="text-sm text-[var(--text-tertiary)]">
                  Create your first collection to organize recordings
                </p>
              </div>
            )}

            {/* Create new collection button */}
            <Button
              type="button"
              variant="ghost"
              onClick={() => setIsCreateOpen(true)}
              className="w-full mt-3 text-[var(--brand-solid)] hover:bg-[var(--brand-light)] rounded-[var(--radius-btn)]"
            >
              <Plus className="h-4 w-4 mr-2" />
              Create New Collection
            </Button>
          </div>

          <DialogFooter className="p-6 pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSaving}
              className="rounded-[var(--radius-btn)]"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={handleSave}
              disabled={!hasChanges() || isSaving}
              className="bg-gradient-to-br from-[var(--brand-solid)] to-[var(--brand-muted)] text-white rounded-[var(--radius-btn)]"
            >
              {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Nested Create Collection Dialog */}
      <CreateCollectionDialog
        open={isCreateOpen}
        onOpenChange={setIsCreateOpen}
        onSuccess={handleCreateSuccess}
      />
    </>
  );
}
