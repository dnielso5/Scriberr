import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { 
  Plus, 
  MoreHorizontal, 
  Pencil, 
  Trash2, 
  Loader2,
  FolderOpen,
  Music
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useCollections, useDeleteCollection } from "../hooks/useCollections";
import { CreateCollectionDialog } from "./CreateCollectionDialog";
import type { Collection } from "@/types/collection";

export function CollectionsPage() {
  const navigate = useNavigate();
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingCollection, setEditingCollection] = useState<Collection | null>(null);
  const [deletingCollection, setDeletingCollection] = useState<Collection | null>(null);

  const { data: collections, isLoading, error } = useCollections();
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

  return (
    <MainLayout
      className="min-h-screen bg-[var(--bg-main)]"
      header={<Header />}
    >
      {/* Page Header */}
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
            Collections
          </h1>
          <p className="text-[var(--text-secondary)] text-sm mt-1">
            Organize your recordings into collections
          </p>
        </div>
        <Button
          onClick={() => setIsCreateOpen(true)}
          className="bg-gradient-to-br from-[var(--brand-solid)] to-[var(--brand-muted)] text-white rounded-[var(--radius-btn)]"
        >
          <Plus className="h-4 w-4 mr-2" />
          New Collection
        </Button>
      </div>

      {/* Collections Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--text-tertiary)]" />
        </div>
      ) : error ? (
        <div className="text-center py-16">
          <p className="text-[var(--error)]">Failed to load collections</p>
        </div>
      ) : collections && collections.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {collections.map((collection) => (
            <div
              key={collection.id}
              onClick={() => handleCollectionClick(collection)}
              className={cn(
                "group glass-card rounded-[var(--radius-card)] p-5 cursor-pointer transition-all duration-200",
                "border border-[var(--border-subtle)] hover:border-[var(--brand-solid)]/30",
                "hover:shadow-[var(--shadow-float)] hover:scale-[1.02]"
              )}
            >
              <div className="flex items-start justify-between mb-3">
                <div
                  className="w-10 h-10 rounded-xl flex items-center justify-center"
                  style={{ backgroundColor: `${collection.color}20` }}
                >
                  <FolderOpen 
                    className="h-5 w-5" 
                    style={{ color: collection.color }} 
                  />
                </div>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                    >
                      <MoreHorizontal className="h-4 w-4" />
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
              </div>

              <h3 className="font-semibold text-[var(--text-primary)] mb-1 truncate">
                {collection.name}
              </h3>
              
              {collection.description && (
                <p className="text-sm text-[var(--text-secondary)] mb-3 line-clamp-2">
                  {collection.description}
                </p>
              )}

              <div className="flex items-center gap-2 text-sm text-[var(--text-tertiary)]">
                <Music className="h-4 w-4" />
                <span>
                  {collection.recording_count} {collection.recording_count === 1 ? 'recording' : 'recordings'}
                </span>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 glass-card rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
          <FolderOpen className="h-16 w-16 mx-auto text-[var(--text-tertiary)] mb-4" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">
            No collections yet
          </h3>
          <p className="text-[var(--text-secondary)] mb-6 max-w-md mx-auto">
            Collections help you organize your recordings. Create your first collection to get started.
          </p>
          <Button
            onClick={() => setIsCreateOpen(true)}
            className="bg-gradient-to-br from-[var(--brand-solid)] to-[var(--brand-muted)] text-white rounded-[var(--radius-btn)]"
          >
            <Plus className="h-4 w-4 mr-2" />
            Create Your First Collection
          </Button>
        </div>
      )}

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
    </MainLayout>
  );
}
