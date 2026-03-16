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
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Check } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCreateCollection, useUpdateCollection } from "../hooks/useCollections";
import type { Collection } from "@/types/collection";
import { COLLECTION_COLORS, DEFAULT_COLLECTION_COLOR } from "@/types/collection";

interface CreateCollectionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collection?: Collection | null; // If provided, we're editing
  onSuccess?: (collection: Collection) => void;
}

export function CreateCollectionDialog({
  open,
  onOpenChange,
  collection,
  onSuccess,
}: CreateCollectionDialogProps) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [color, setColor] = useState(DEFAULT_COLLECTION_COLOR);

  const createMutation = useCreateCollection();
  const updateMutation = useUpdateCollection();

  const isEditing = !!collection;
  const isLoading = createMutation.isPending || updateMutation.isPending;

  // Reset form when dialog opens/closes or collection changes
  useEffect(() => {
    if (open) {
      if (collection) {
        setName(collection.name);
        setDescription(collection.description || "");
        setColor(collection.color);
      } else {
        setName("");
        setDescription("");
        setColor(DEFAULT_COLLECTION_COLOR);
      }
    }
  }, [open, collection]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!name.trim()) return;

    try {
      let result: Collection;

      if (isEditing && collection) {
        result = await updateMutation.mutateAsync({
          id: collection.id,
          data: {
            name: name.trim(),
            description: description.trim() || undefined,
            color,
          },
        });
      } else {
        result = await createMutation.mutateAsync({
          name: name.trim(),
          description: description.trim() || undefined,
          color,
        });
      }

      onSuccess?.(result);
      onOpenChange(false);
    } catch (error) {
      console.error("Failed to save collection:", error);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md glass-card rounded-[var(--radius-card)] p-0 gap-0 overflow-hidden border border-[var(--border-subtle)] shadow-[var(--shadow-float)]">
        <form onSubmit={handleSubmit}>
          <DialogHeader className="p-6 pb-2">
            <DialogTitle className="text-xl font-bold tracking-tight text-[var(--text-primary)]">
              {isEditing ? "Edit Collection" : "Create Collection"}
            </DialogTitle>
            <DialogDescription className="text-[var(--text-secondary)] text-sm mt-1.5">
              {isEditing
                ? "Update your collection details."
                : "Create a new collection to organize your recordings."}
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 px-6 py-4">
            {/* Name */}
            <div className="space-y-2">
              <Label htmlFor="name" className="text-[var(--text-secondary)] font-medium">
                Name
              </Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g., Biology 101"
                className="bg-[var(--bg-main)] border-[var(--border-subtle)] focus:border-[var(--brand-solid)] rounded-[var(--radius-btn)]"
                autoFocus
              />
            </div>

            {/* Description */}
            <div className="space-y-2">
              <Label htmlFor="description" className="text-[var(--text-secondary)] font-medium">
                Description <span className="text-[var(--text-tertiary)]">(optional)</span>
              </Label>
              <Textarea
                id="description"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Add a description..."
                rows={2}
                className="bg-[var(--bg-main)] border-[var(--border-subtle)] focus:border-[var(--brand-solid)] rounded-[var(--radius-btn)] resize-none"
              />
            </div>

            {/* Color Picker */}
            <div className="space-y-2">
              <Label className="text-[var(--text-secondary)] font-medium">Color</Label>
              <div className="flex flex-wrap gap-2">
                {COLLECTION_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setColor(c)}
                    className={cn(
                      "w-8 h-8 rounded-full transition-all flex items-center justify-center",
                      "hover:scale-110 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-[var(--brand-solid)]",
                      color === c && "ring-2 ring-offset-2 ring-[var(--text-primary)]"
                    )}
                    style={{ backgroundColor: c }}
                  >
                    {color === c && <Check className="w-4 h-4 text-white drop-shadow-md" />}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <DialogFooter className="p-6 pt-2 gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isLoading}
              className="rounded-[var(--radius-btn)]"
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={!name.trim() || isLoading}
              className="bg-gradient-to-br from-[var(--brand-solid)] to-[var(--brand-muted)] text-white rounded-[var(--radius-btn)]"
            >
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isEditing ? "Save Changes" : "Create Collection"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
