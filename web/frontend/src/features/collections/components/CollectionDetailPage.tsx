import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Header } from "@/components/Header";
import { MainLayout } from "@/components/layout/MainLayout";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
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
  ArrowLeft,
  MoreHorizontal, 
  Pencil, 
  Trash2, 
  Loader2,
  Music,
  Clock,
  ChevronRight,
  FolderOpen,
  X,
  Sparkles,
  Layers,
  FileText
} from "lucide-react";
import { cn } from "@/lib/utils";
import { 
  useCollection, 
  useCollectionRecordings, 
  useCollectionCombinedSummary,
  useCollectionTranscriptSummary,
  useDeleteCollection,
  useRemoveRecordingFromCollection
} from "../hooks/useCollections";
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { CreateCollectionDialog } from "./CreateCollectionDialog";
import { CollectionSummaryDialog } from "./CollectionSummaryDialog";
import { CombineSummariesDialog } from "./CombineSummariesDialog";
import { SummarizeTranscriptsDialog } from "./SummarizeTranscriptsDialog";
import type { CollectionRecording } from "@/types/collection";

// Status badge component
function StatusBadge({ status }: { status: string }) {
  const statusConfig: Record<string, { bg: string; text: string; label: string }> = {
    completed: { bg: "bg-emerald-500/10", text: "text-emerald-600", label: "Completed" },
    processing: { bg: "bg-blue-500/10", text: "text-blue-600", label: "Processing" },
    pending: { bg: "bg-amber-500/10", text: "text-amber-600", label: "Pending" },
    failed: { bg: "bg-red-500/10", text: "text-red-600", label: "Failed" },
    uploaded: { bg: "bg-gray-500/10", text: "text-gray-600", label: "Uploaded" },
  };

  const config = statusConfig[status] || statusConfig.uploaded;

  return (
    <span className={cn("px-2 py-0.5 rounded-full text-xs font-medium", config.bg, config.text)}>
      {config.label}
    </span>
  );
}

export function CollectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [isDeleteOpen, setIsDeleteOpen] = useState(false);
  const [removingRecording, setRemovingRecording] = useState<CollectionRecording | null>(null);
  const [isSummaryDialogOpen, setIsSummaryDialogOpen] = useState(false);
  const [isCombineDialogOpen, setIsCombineDialogOpen] = useState(false);
  const [isTranscriptSummaryDialogOpen, setIsTranscriptSummaryDialogOpen] = useState(false);
  const [showCombinedSummary, setShowCombinedSummary] = useState(false);
  const [showTranscriptSummary, setShowTranscriptSummary] = useState(false);

  const { data: collection, isLoading: collectionLoading } = useCollection(id || "");
  const { data: recordings, isLoading: recordingsLoading } = useCollectionRecordings(id || "");
  const { data: combinedSummary, refetch: refetchCombinedSummary } = useCollectionCombinedSummary(id || "");
  const { data: transcriptSummary, refetch: refetchTranscriptSummary } = useCollectionTranscriptSummary(id || "");
  
  const deleteMutation = useDeleteCollection();
  const removeRecordingMutation = useRemoveRecordingFromCollection();

  const isLoading = collectionLoading || recordingsLoading;
  const hasCombinedSummary = combinedSummary?.content && combinedSummary.content.trim() !== "";
  const hasTranscriptSummary = transcriptSummary?.content && transcriptSummary.content.trim() !== "";

  const handleBack = () => {
    navigate("/collections");
  };

  const handleRecordingClick = (recording: CollectionRecording) => {
    navigate(`/audio/${recording.id}`);
  };

  const handleDeleteCollection = async () => {
    if (!collection) return;
    
    try {
      await deleteMutation.mutateAsync(collection.id);
      navigate("/collections");
    } catch (error) {
      console.error("Failed to delete collection:", error);
    }
  };

  const handleRemoveRecording = async () => {
    if (!removingRecording || !id) return;
    
    try {
      await removeRecordingMutation.mutateAsync({
        collectionId: id,
        recordingId: removingRecording.id,
      });
      setRemovingRecording(null);
    } catch (error) {
      console.error("Failed to remove recording:", error);
    }
  };

  const formatDate = (dateString: string) => {
    return new Date(dateString).toLocaleDateString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
    });
  };

  if (isLoading) {
    return (
      <MainLayout className="min-h-screen bg-[var(--bg-main)]" header={<Header />}>
        <div className="flex items-center justify-center py-16">
          <Loader2 className="h-8 w-8 animate-spin text-[var(--text-tertiary)]" />
        </div>
      </MainLayout>
    );
  }

  if (!collection) {
    return (
      <MainLayout className="min-h-screen bg-[var(--bg-main)]" header={<Header />}>
        <div className="text-center py-16">
          <p className="text-[var(--text-secondary)]">Collection not found</p>
          <Button onClick={handleBack} variant="ghost" className="mt-4">
            <ArrowLeft className="h-4 w-4 mr-2" />
            Back to Collections
          </Button>
        </div>
      </MainLayout>
    );
  }

  return (
    <MainLayout className="min-h-screen bg-[var(--bg-main)]" header={<Header />}>
      {/* Back Button & Header */}
      <div className="mb-6">
        <Button
          variant="ghost"
          onClick={handleBack}
          className="mb-4 -ml-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-4 w-4 mr-2" />
          Collections
        </Button>

        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: `${collection.color}20` }}
            >
              <FolderOpen className="h-7 w-7" style={{ color: collection.color }} />
            </div>
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[var(--text-primary)]">
                {collection.name}
              </h1>
              {collection.description && (
                <p className="text-[var(--text-secondary)] text-sm mt-1">
                  {collection.description}
                </p>
              )}
              <div className="flex items-center gap-2 text-sm text-[var(--text-tertiary)] mt-2">
                <Music className="h-4 w-4" />
                <span>
                  {collection.recording_count} {collection.recording_count === 1 ? 'recording' : 'recordings'}
                </span>
              </div>
            </div>
          </div>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="icon" className="rounded-[var(--radius-btn)]">
                <MoreHorizontal className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="glass-card border-[var(--border-subtle)] w-56">
              <DropdownMenuItem onClick={() => setIsEditOpen(true)}>
                <Pencil className="h-4 w-4 mr-2" />
                Edit Collection
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-[var(--border-subtle)]" />
              <DropdownMenuItem 
                onClick={() => setIsSummaryDialogOpen(true)}
                className="text-[var(--brand-solid)] focus:text-[var(--brand-solid)] focus:bg-[var(--brand-light)]"
              >
                <Sparkles className="h-4 w-4 mr-2" />
                Summarize Unsummarized
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setIsCombineDialogOpen(true)}
                className="text-[var(--brand-solid)] focus:text-[var(--brand-solid)] focus:bg-[var(--brand-light)]"
              >
                <Layers className="h-4 w-4 mr-2" />
                Combine Summaries
              </DropdownMenuItem>
              <DropdownMenuItem 
                onClick={() => setIsTranscriptSummaryDialogOpen(true)}
                className="text-emerald-600 focus:text-emerald-600 focus:bg-emerald-500/10"
              >
                <FileText className="h-4 w-4 mr-2" />
                Summarize Transcripts
              </DropdownMenuItem>
              <DropdownMenuSeparator className="bg-[var(--border-subtle)]" />
              <DropdownMenuItem 
                onClick={() => setIsDeleteOpen(true)}
                className="text-[var(--error)] focus:text-[var(--error)]"
              >
                <Trash2 className="h-4 w-4 mr-2" />
                Delete Collection
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      {/* Combined Summary Section */}
      {hasCombinedSummary && (
        <div className="mb-6">
          <button
            onClick={() => setShowCombinedSummary(!showCombinedSummary)}
            className={cn(
              "w-full glass-card rounded-[var(--radius-card)] p-4 cursor-pointer transition-all duration-200",
              "border border-[var(--border-subtle)] hover:border-purple-500/30",
              "hover:shadow-[var(--shadow-float)]"
            )}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] flex items-center justify-center shadow-md">
                  <Layers className="h-4 w-4 text-white" />
                </div>
                <div className="text-left">
                  <h3 className="font-medium text-[var(--text-primary)]">Combined Summary</h3>
                  <p className="text-xs text-[var(--text-tertiary)]">
                    Generated {combinedSummary?.generated_at ? new Date(combinedSummary.generated_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''}
                    {combinedSummary?.model ? ` · ${combinedSummary.model}` : ''}
                  </p>
                </div>
              </div>
              <ChevronRight className={cn(
                "h-5 w-5 text-[var(--text-tertiary)] transition-transform duration-200",
                showCombinedSummary && "rotate-90"
              )} />
            </div>
          </button>
          
          {showCombinedSummary && (
            <div className="mt-2 glass-card rounded-[var(--radius-card)] p-5 border border-[var(--border-subtle)]">
              <div className="prose prose-stone dark:prose-invert max-w-none text-[#171717] dark:text-[#EDEDED] leading-relaxed">
                <ReactMarkdown
                  remarkPlugins={[remarkMath]}
                  rehypePlugins={[rehypeRaw as any, rehypeKatex as any, rehypeHighlight as any]}
                  components={{
                    p: ({ ...props }) => <p className="text-[#525252] dark:text-[#A3A3A3] leading-7 mb-4" {...props} />,
                    h1: ({ ...props }) => <h1 className="text-[#171717] dark:text-[#EDEDED] font-bold text-2xl mt-6 mb-4" {...props} />,
                    h2: ({ ...props }) => <h2 className="text-[#171717] dark:text-[#EDEDED] font-bold text-xl mt-6 mb-3" {...props} />,
                    h3: ({ ...props }) => <h3 className="text-[#171717] dark:text-[#EDEDED] font-bold text-lg mt-5 mb-2" {...props} />,
                    li: ({ ...props }) => <li className="pl-1 text-[#525252] dark:text-[#A3A3A3] mb-1" {...props} />,
                    strong: ({ ...props }) => <strong className="text-[#171717] dark:text-[#EDEDED] font-bold" {...props} />,
                    ul: ({ ...props }) => <ul className="list-disc pl-5 mb-4" {...props} />,
                    ol: ({ ...props }) => <ol className="list-decimal pl-5 mb-4" {...props} />,
                  }}
                >
                  {combinedSummary?.content || ""}
                </ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Transcript Summary Section */}
      {hasTranscriptSummary && (
        <div className="mb-6">
          <button
            onClick={() => setShowTranscriptSummary(!showTranscriptSummary)}
            className={cn(
              "w-full glass-card rounded-[var(--radius-card)] p-4 cursor-pointer transition-all duration-200",
              "border border-[var(--border-subtle)] hover:border-emerald-500/30",
              "hover:shadow-[var(--shadow-float)]"
            )}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#10B981] to-[#059669] flex items-center justify-center shadow-md">
                  <FileText className="h-4 w-4 text-white" />
                </div>
                <div className="text-left">
                  <h3 className="font-medium text-[var(--text-primary)]">Transcript Summary</h3>
                  <p className="text-xs text-[var(--text-tertiary)]">
                    Generated {transcriptSummary?.generated_at ? new Date(transcriptSummary.generated_at).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : ''}
                    {transcriptSummary?.model ? ` · ${transcriptSummary.model}` : ''}
                  </p>
                </div>
              </div>
              <ChevronRight className={cn(
                "h-5 w-5 text-[var(--text-tertiary)] transition-transform duration-200",
                showTranscriptSummary && "rotate-90"
              )} />
            </div>
          </button>
          
          {showTranscriptSummary && (
            <div className="mt-2 glass-card rounded-[var(--radius-card)] p-5 border border-[var(--border-subtle)]">
              <div className="prose prose-stone dark:prose-invert max-w-none text-[#171717] dark:text-[#EDEDED] leading-relaxed">
                <ReactMarkdown
                  remarkPlugins={[remarkMath]}
                  rehypePlugins={[rehypeRaw as any, rehypeKatex as any, rehypeHighlight as any]}
                  components={{
                    p: ({ ...props }) => <p className="text-[#525252] dark:text-[#A3A3A3] leading-7 mb-4" {...props} />,
                    h1: ({ ...props }) => <h1 className="text-[#171717] dark:text-[#EDEDED] font-bold text-2xl mt-6 mb-4" {...props} />,
                    h2: ({ ...props }) => <h2 className="text-[#171717] dark:text-[#EDEDED] font-bold text-xl mt-6 mb-3" {...props} />,
                    h3: ({ ...props }) => <h3 className="text-[#171717] dark:text-[#EDEDED] font-bold text-lg mt-5 mb-2" {...props} />,
                    li: ({ ...props }) => <li className="pl-1 text-[#525252] dark:text-[#A3A3A3] mb-1" {...props} />,
                    strong: ({ ...props }) => <strong className="text-[#171717] dark:text-[#EDEDED] font-bold" {...props} />,
                    ul: ({ ...props }) => <ul className="list-disc pl-5 mb-4" {...props} />,
                    ol: ({ ...props }) => <ol className="list-decimal pl-5 mb-4" {...props} />,
                  }}
                >
                  {transcriptSummary?.content || ""}
                </ReactMarkdown>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Recordings List */}
      {recordings && recordings.length > 0 ? (
        <div className="space-y-2">
          {recordings.map((recording) => (
            <div
              key={recording.id}
              className={cn(
                "group glass-card rounded-[var(--radius-card)] p-4 cursor-pointer transition-all duration-200",
                "border border-[var(--border-subtle)] hover:border-[var(--brand-solid)]/30",
                "hover:shadow-[var(--shadow-float)]"
              )}
              onClick={() => handleRecordingClick(recording)}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-4 flex-1 min-w-0">
                  <div className="p-2 bg-[var(--secondary)] rounded-lg">
                    <Music className="h-5 w-5 text-[var(--text-secondary)]" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-[var(--text-primary)] truncate">
                      {recording.title || "Untitled Recording"}
                    </h3>
                    <div className="flex items-center gap-3 text-sm text-[var(--text-tertiary)] mt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="h-3.5 w-3.5" />
                        {formatDate(recording.created_at)}
                      </span>
                      <StatusBadge status={recording.status} />
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 opacity-0 group-hover:opacity-100 transition-opacity"
                    onClick={(e) => {
                      e.stopPropagation();
                      setRemovingRecording(recording);
                    }}
                  >
                    <X className="h-4 w-4 text-[var(--text-tertiary)]" />
                  </Button>
                  <ChevronRight className="h-5 w-5 text-[var(--text-tertiary)] group-hover:text-[var(--brand-solid)] transition-colors" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-16 glass-card rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
          <Music className="h-16 w-16 mx-auto text-[var(--text-tertiary)] mb-4" />
          <h3 className="text-lg font-semibold text-[var(--text-primary)] mb-2">
            No recordings yet
          </h3>
          <p className="text-[var(--text-secondary)] max-w-md mx-auto">
            Add recordings to this collection from the dashboard or recording detail page.
          </p>
        </div>
      )}

      {/* Edit Collection Dialog */}
      <CreateCollectionDialog
        open={isEditOpen}
        onOpenChange={setIsEditOpen}
        collection={collection}
      />

      {/* Summarize Unsummarized Dialog */}
      <CollectionSummaryDialog
        open={isSummaryDialogOpen}
        onOpenChange={setIsSummaryDialogOpen}
        collectionId={collection.id}
        collectionName={collection.name}
        recordings={recordings || []}
        llmReady={true}
      />

      {/* Combine Summaries Dialog */}
      <CombineSummariesDialog
        open={isCombineDialogOpen}
        onOpenChange={setIsCombineDialogOpen}
        collectionId={collection.id}
        collectionName={collection.name}
        recordings={recordings || []}
        llmReady={true}
        onSummaryGenerated={() => {
          refetchCombinedSummary();
        }}
      />

      {/* Summarize Transcripts Dialog */}
      <SummarizeTranscriptsDialog
        open={isTranscriptSummaryDialogOpen}
        onOpenChange={setIsTranscriptSummaryDialogOpen}
        collectionId={collection.id}
        collectionName={collection.name}
        recordings={recordings || []}
        llmReady={true}
        onSummaryGenerated={() => {
          refetchTranscriptSummary();
        }}
      />

      {/* Delete Collection Confirmation */}
      <AlertDialog open={isDeleteOpen} onOpenChange={setIsDeleteOpen}>
        <AlertDialogContent className="glass-card rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Collection</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{collection.name}"? 
              This will not delete the recordings inside, only the collection itself.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[var(--radius-btn)]">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteCollection}
              className="bg-[var(--error)] hover:bg-[var(--error)]/90 text-white rounded-[var(--radius-btn)]"
            >
              {deleteMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Remove Recording Confirmation */}
      <AlertDialog open={!!removingRecording} onOpenChange={(open) => !open && setRemovingRecording(null)}>
        <AlertDialogContent className="glass-card rounded-[var(--radius-card)] border border-[var(--border-subtle)]">
          <AlertDialogHeader>
            <AlertDialogTitle>Remove from Collection</AlertDialogTitle>
            <AlertDialogDescription>
              Remove "{removingRecording?.title || 'this recording'}" from "{collection.name}"? 
              The recording itself will not be deleted.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel className="rounded-[var(--radius-btn)]">Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleRemoveRecording}
              className="bg-[var(--error)] hover:bg-[var(--error)]/90 text-white rounded-[var(--radius-btn)]"
            >
              {removeRecordingMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Remove
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </MainLayout>
  );
}
