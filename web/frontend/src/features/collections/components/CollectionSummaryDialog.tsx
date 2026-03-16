import { useState, useEffect } from "react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger
} from "@/components/ui/popover";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { useToast } from "@/components/ui/toast";
import { 
  Sparkles, 
  ChevronDown, 
  FileText, 
  CheckCircle, 
  AlertCircle,
  Loader2,
  ListChecks
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSummaryTemplates } from "@/features/transcription/hooks/useTranscriptionSummary";
import { useAuth } from "@/features/auth/hooks/useAuth";
import { useQueryClient } from "@tanstack/react-query";
import { collectionKeys } from "../hooks/useCollections";
import type { CollectionRecording } from "@/types/collection";

interface CollectionSummaryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  collectionName: string;
  recordings: CollectionRecording[];
  llmReady: boolean | null;
}

interface SummarizationProgress {
  recordingId: string;
  title: string;
  status: "pending" | "processing" | "completed" | "error";
  error?: string;
}

export function CollectionSummaryDialog({
  open,
  onOpenChange,
  collectionId,
  collectionName,
  recordings,
  llmReady,
}: CollectionSummaryDialogProps) {
  const { toast } = useToast();
  const { getAuthHeaders } = useAuth();
  const queryClient = useQueryClient();
  
  const { data: templates = [], isLoading: templatesLoading } = useSummaryTemplates();
  
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [tplPopoverOpen, setTplPopoverOpen] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState<SummarizationProgress[]>([]);
  
  const selectedTemplate = templates.find(t => t.id === selectedTemplateId);
  
  // Get recordings without summaries that are completed
  const recordingsWithoutSummary = recordings.filter(
    r => r.status === "completed" && (!r.summary || r.summary.trim() === "")
  );
  
  const completedCount = progress.filter(p => p.status === "completed").length;
  const errorCount = progress.filter(p => p.status === "error").length;
  const totalToProcess = progress.length;
  
  // Reset state when dialog closes
  useEffect(() => {
    if (!open) {
      setSelectedTemplateId("");
      setIsProcessing(false);
      setProgress([]);
    }
  }, [open]);
  
  const fetchTranscript = async (recordingId: string): Promise<string | null> => {
    try {
      const response = await fetch(`/api/v1/transcription/${recordingId}/transcript`, {
        headers: getAuthHeaders(),
      });
      if (!response.ok) return null;
      const data = await response.json();
      return data.text || null;
    } catch {
      return null;
    }
  };
  
  const summarizeRecording = async (
    recording: CollectionRecording,
    template: { id: string; model: string; prompt: string }
  ): Promise<boolean> => {
    try {
      // Fetch transcript
      const transcript = await fetchTranscript(recording.id);
      if (!transcript) {
        throw new Error("No transcript available");
      }
      
      const combinedContent = `Transcript:\n${transcript}\n\nInstructions:\n${template.prompt}`;
      
      const response = await fetch("/api/v1/summarize", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...getAuthHeaders(),
        },
        body: JSON.stringify({
          model: template.model,
          content: combinedContent,
          transcription_id: recording.id,
          template_id: template.id,
        }),
      });
      
      if (!response.body) {
        throw new Error("Failed to start summary stream");
      }
      
      // Read the stream to completion
      const reader = response.body.getReader();
      
      while (true) {
        const { done } = await reader.read();
        if (done) break;
      }
      
      return true;
    } catch (error) {
      console.error("Summarization error:", error);
      throw error;
    }
  };
  
  const handleStartSummarization = async () => {
    if (!selectedTemplate || recordingsWithoutSummary.length === 0) return;
    
    setIsProcessing(true);
    
    // Initialize progress
    const initialProgress: SummarizationProgress[] = recordingsWithoutSummary.map(r => ({
      recordingId: r.id,
      title: r.title || "Untitled",
      status: "pending",
    }));
    setProgress(initialProgress);
    
    // Process each recording sequentially
    for (let i = 0; i < recordingsWithoutSummary.length; i++) {
      const recording = recordingsWithoutSummary[i];
      
      // Update status to processing
      setProgress(prev => prev.map(p => 
        p.recordingId === recording.id 
          ? { ...p, status: "processing" as const }
          : p
      ));
      
      try {
        await summarizeRecording(recording, selectedTemplate);
        
        // Update status to completed
        setProgress(prev => prev.map(p => 
          p.recordingId === recording.id 
            ? { ...p, status: "completed" as const }
            : p
        ));
      } catch (error) {
        // Update status to error
        setProgress(prev => prev.map(p => 
          p.recordingId === recording.id 
            ? { ...p, status: "error" as const, error: error instanceof Error ? error.message : "Failed" }
            : p
        ));
      }
    }
    
    // Invalidate collection recordings to refresh the data
    queryClient.invalidateQueries({ queryKey: collectionKeys.recordings(collectionId) });
    
    setIsProcessing(false);
    
    toast({
      title: "Batch summarization complete",
      description: `${completedCount + 1} of ${totalToProcess} recordings summarized successfully.`,
    });
  };
  
  const handleClose = (openState: boolean) => {
    if (isProcessing) return; // Prevent closing during processing
    onOpenChange(openState);
  };
  
  // Show progress view if processing or completed
  if (isProcessing || progress.length > 0) {
    const progressPercent = totalToProcess > 0 
      ? ((completedCount + errorCount) / totalToProcess) * 100 
      : 0;
    
    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-lg mx-auto bg-[var(--bg-card)] dark:bg-[#0A0A0A] border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_24px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_4px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.3)] p-0 rounded-2xl overflow-hidden">
          <DialogHeader className="p-5 pb-0">
            <DialogTitle className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#FFAB40] to-[#FF6D20] flex items-center justify-center shadow-md">
                <ListChecks className="h-4 w-4 text-white" />
              </div>
              Batch Summarization
            </DialogTitle>
            <DialogDescription className="text-[var(--text-tertiary)] mt-1">
              {isProcessing 
                ? `Processing ${completedCount + errorCount + 1} of ${totalToProcess}...`
                : `Completed: ${completedCount} successful, ${errorCount} failed`
              }
            </DialogDescription>
          </DialogHeader>
          
          <div className="p-5 space-y-4">
            <Progress 
              value={progressPercent} 
              className="h-2 bg-[var(--secondary)]"
              indicatorClassName="bg-gradient-to-r from-[var(--brand-solid)] to-[var(--brand-solid)]"
            />
            
            <div className="max-h-64 overflow-y-auto space-y-2 pr-2 custom-scrollbar">
              {progress.map((item) => (
                <div 
                  key={item.recordingId}
                  className={cn(
                    "flex items-center gap-3 p-3 rounded-xl transition-colors",
                    item.status === "processing" && "bg-blue-500/10",
                    item.status === "completed" && "bg-emerald-500/10",
                    item.status === "error" && "bg-red-500/10",
                    item.status === "pending" && "bg-[var(--bg-main)]"
                  )}
                >
                  <div className="flex-shrink-0">
                    {item.status === "pending" && (
                      <div className="w-5 h-5 rounded-full border-2 border-[var(--text-tertiary)]" />
                    )}
                    {item.status === "processing" && (
                      <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                    )}
                    {item.status === "completed" && (
                      <CheckCircle className="w-5 h-5 text-emerald-500" />
                    )}
                    {item.status === "error" && (
                      <AlertCircle className="w-5 h-5 text-red-500" />
                    )}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium text-[var(--text-primary)] truncate">
                      {item.title}
                    </div>
                    {item.error && (
                      <div className="text-xs text-red-500 truncate">
                        {item.error}
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
          
          <div className="p-5 pt-0 flex justify-end">
            <Button
              onClick={() => onOpenChange(false)}
              disabled={isProcessing}
              className="h-11 px-6 rounded-full"
            >
              {isProcessing ? "Processing..." : "Done"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }
  
  // Template selection view
  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-lg mx-auto bg-[var(--bg-card)] dark:bg-[#0A0A0A] border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_24px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_4px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.3)] p-0 rounded-2xl overflow-hidden"
        onPointerDownOutside={(e) => {
          if (tplPopoverOpen) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader className="p-5 pb-0">
          <DialogTitle className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#FFAB40] to-[#FF6D20] flex items-center justify-center shadow-md">
              <FileText className="h-4 w-4 text-white" />
            </div>
            Summarize Collection
          </DialogTitle>
          <DialogDescription className="text-[var(--text-tertiary)] mt-1">
            Generate summaries for recordings in "{collectionName}"
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 space-y-5">
          {llmReady === false && (
            <div className="p-4 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded-xl text-sm flex items-center gap-2">
              <span className="h-2 w-2 bg-amber-500 rounded-full animate-pulse" />
              LLM is not configured or active. Please check settings.
            </div>
          )}
          
          {recordingsWithoutSummary.length === 0 ? (
            <div className="p-4 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 rounded-xl text-sm flex items-center gap-2">
              <CheckCircle className="h-4 w-4" />
              All recordings in this collection already have summaries!
            </div>
          ) : (
            <>
              <div className="p-4 bg-[var(--bg-main)] rounded-xl text-sm text-[var(--text-secondary)]">
                <span className="font-semibold text-[var(--text-primary)]">
                  {recordingsWithoutSummary.length}
                </span> recording{recordingsWithoutSummary.length !== 1 ? "s" : ""} without summaries will be processed.
              </div>
              
              <div className="space-y-2">
                <Label className="text-sm font-medium text-[var(--text-secondary)]">Template</Label>
                <Popover open={tplPopoverOpen} onOpenChange={setTplPopoverOpen} modal={true}>
                  <PopoverTrigger asChild>
                    <button
                      className="w-full h-11 inline-flex justify-between items-center rounded-xl border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] bg-[var(--bg-main)] dark:bg-[#141414] px-4 text-sm text-[var(--text-primary)] hover:border-[var(--brand-solid)]/50 focus:ring-2 focus:ring-[var(--brand-solid)]/20 transition-all outline-none disabled:opacity-50 shadow-[0_2px_4px_rgba(0,0,0,0.04)]"
                      aria-label="Choose template"
                      disabled={!llmReady}
                      type="button"
                    >
                      <span className="truncate text-left">
                        {selectedTemplate ? selectedTemplate.name : (templatesLoading ? "Loading..." : "Select a template")}
                      </span>
                      <span className="flex items-center text-xs text-[var(--text-tertiary)] ml-2 shrink-0">
                        {selectedTemplate?.model ? `(${selectedTemplate.model})` : ""}
                        <ChevronDown className="ml-2 h-4 w-4 opacity-50" />
                      </span>
                    </button>
                  </PopoverTrigger>
                  <PopoverContent
                    className="w-[var(--radix-popover-trigger-width)] p-1 bg-[var(--bg-card)] dark:bg-[#1F1F1F] border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] shadow-xl rounded-xl"
                    onOpenAutoFocus={(e) => e.preventDefault()}
                  >
                    <Command className="bg-transparent">
                      <CommandInput placeholder="Search templates..." className="border-none focus:ring-0 h-10" />
                      <CommandList className="max-h-64 overflow-auto p-1">
                        <CommandEmpty className="py-3 text-center text-xs text-[var(--text-tertiary)]">
                          {templatesLoading ? "Loading..." : "No templates found"}
                        </CommandEmpty>
                        <CommandGroup heading="Templates" className="text-[var(--text-tertiary)]">
                          {templates.map(t => (
                            <CommandItem
                              key={t.id}
                              value={t.name}
                              onSelect={() => { setSelectedTemplateId(t.id); setTplPopoverOpen(false); }}
                              className="rounded-lg py-2.5 px-3 aria-selected:bg-[var(--brand-solid)] aria-selected:text-white cursor-pointer transition-colors"
                            >
                              <div className="flex flex-col w-full">
                                <span className="text-sm font-medium">{t.name}</span>
                                <span className="text-xs opacity-70">Model: {t.model || "—"}</span>
                              </div>
                            </CommandItem>
                          ))}
                        </CommandGroup>
                      </CommandList>
                    </Command>
                  </PopoverContent>
                </Popover>
                
                {!templatesLoading && templates.length === 0 && (
                  <p className="text-xs text-[var(--text-tertiary)] pl-1">
                    No templates found. Go to Settings → Summary to create one.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        <div className="p-5 pt-0 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
          <Button
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="h-11 px-6 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-main)] w-full sm:w-auto"
          >
            Cancel
          </Button>
          <Button
            disabled={!selectedTemplateId || !selectedTemplate?.model || !llmReady || recordingsWithoutSummary.length === 0}
            onClick={handleStartSummarization}
            className="h-11 px-6 bg-gradient-to-br from-[#FFAB40] to-[#FF3D00] text-white hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-md disabled:opacity-50 disabled:cursor-not-allowed rounded-full w-full sm:w-auto"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            Summarize {recordingsWithoutSummary.length} Recording{recordingsWithoutSummary.length !== 1 ? "s" : ""}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
