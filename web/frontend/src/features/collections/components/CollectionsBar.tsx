import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Plus, FolderOpen, ChevronRight, MoreHorizontal, Pencil, Trash2, Loader2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { cn } from "@/lib/utils";
import { useCollections, useDeleteCollection } from "../hooks/useCollections";
import { CreateCollectionDialog } from "./CreateCollectionDialog";
import type { Collection } from "@/types/collection";

export function CollectionsBar() {
  const navigate = useNavigate();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<Collection | null>(null);

  const { data: collections, isLoading } = useCollections();
  const deleteMutation = useDeleteCollection();

  const handleCollectionClick = (collection: Collection) => {
    navigate(`/collections/${collection.id}`);
  };

  const handleEdit = (e: React.MouseEvent, collection: Collection) => {
    e.stopPropagation();
    setEditingCollection(collection);
  };

  const handleDelete = (e: React.MouseEvent, collection: Collection) => {
    e.stopPropagation();
    setDeletingCollection(collection);
  };

  const confirmDelete = async () => {
    if (!deletingCollection) return;
    
    try {
      await deleteMutation.mutateAsync(deletingCollection.id);
      setDeletingCollection(null);
    } catch (error) {
      console.error("Failed to delete collection:", error);
    }
  };

  // Don't render anything if loading or no collections
  if (isLoading) {
    return (
      <div className="mb-6">
        <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-12 w-32 rounded-xl bg-[var(--bg-card)] animate-pulse flex-shrink-0" />
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6">
      <div className="flex items-center gap-3 overflow-x-auto pb-2 scrollbar-none">
        {/* Collection Pills */}
        {collections && collections.map((collection) => (
          <div
            key={collection.id}
            onClick={() => handleCollectionClick(collection)}
            className={cn(
              "group flex items-center gap-3 px-4 py-2.5 rounded-xl cursor-pointer transition-all duration-200 flex-shrink-0",
              "bg-[var(--bg-card)] border border-[var(--border-subtle)]",
              "hover:border-[var(--brand-solid)]/30 hover:shadow-md"
            )}
          >
            <div
              className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0"
              style={{ backgroundColor: `${collection.color}20` }}
            >
              <FolderOpen className="h-4 w-4" style={{ color: collection.color }} />
            </div>
            <div className="min-w-0">
              <div className="font-medium text-sm text-[var(--text-primary)] truncate max-w-[120px]">
                {collection.name}
              </div>
              <div className="text-xs text-[var(--text-tertiary)]">
                {collection.recording_count} {collection.recording_count === 1 ? 'recording' : 'recordings'}
              </div>
            </div>
            
            {/* Hover Actions */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 opacity-0 group-hover:opacity-100 transition-opacity ml-1"
                >
                  <MoreHorizontal className="h-3.5 w-3.5" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="glass-card border-[var(--border-subtle)]">
                <DropdownMenuItem onClick={(e) => handleEdit(e, collection)}>
                  <Pencil className="h-4 w-4 mr-2" />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem 
                  onClick={(e) => handleDelete(e, collection)}
                  className="text-[var(--error)] focus:text-[var(--error)]"
                >
                  <Trash2 className="h-4 w-4 mr-2" />
                  Delete
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <ChevronRight className="h-4 w-4 text-[var(--text-tertiary)] opacity-0 group-hover:opacity-100 transition-opacity" />
          </div>
        ))}

        {/* Add Collection Button */}
        <Button
          variant="outline"
          onClick={() => setIsCreateOpen(true)}
          className={cn(
            "flex items-center gap-2 px-4 py-2.5 h-auto rounded-xl flex-shrink-0",
            "border-dashed border-[var(--border-subtle)] hover:border-[var(--brand-solid)]",
            "text-[var(--text-secondary)] hover:text-[var(--brand-solid)]"
          )}
        >
          <Plus className="h-4 w-4" />
          <span className="text-sm font-medium">New Collection</span>
        </Button>
      </div>

      {/* Create/Edit Collection Dialog */}
      <CreateCollectionDialog
        open={isCreateOpen || !!editingCollection}
        onOpenChange={(open) => {
          if (!open) {
            setIsCreateOpen(false);
            setEditingCollection(null);
          }
        }}
        collection={editingCollection}
      />

      {/* Delete Confirmation Dialog */}
      <AlertDialog open={!!deletingCollection} onOpenChange={(open) => !open && setDeletingCollection(null)}>
        <AlertDialogContent className="glass-card rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Collection</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{deletingCollection?.name}"? 
              This will not delete the recordings inside, only the collection itself.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[var(--radius-btn)]">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={confirmDelete}
              className="bg-[var(--error)] hover:bg-[var(--error)]/90 text-white rounded-[var(--radius-btn)]"
            >
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
