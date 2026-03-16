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
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/components/ui/toast";
import ReactMarkdown from 'react-markdown';
import remarkMath from 'remark-math';
import rehypeRaw from 'rehype-raw';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { 
  FileText, 
  ChevronDown, 
  AlertCircle,
  Sparkles,
  Download,
  Copy,
  RefreshCw,
  CheckSquare
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useSummaryTemplates } from "@/features/transcription/hooks/useTranscriptionSummary";
import { useAuth } from "@/features/auth/hooks/useAuth";
import type { CollectionRecording } from "@/types/collection";

interface SummarizeTranscriptsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  collectionId: string;
  collectionName: string;
  recordings: CollectionRecording[];
  llmReady: boolean | null;
  onSummaryGenerated?: () => void;
}

const DEFAULT_TRANSCRIPT_PROMPT = `You are given the raw transcripts from multiple recordings. Your task is to create a comprehensive summary that:

1. Captures all key topics, concepts, and information presented
2. Organizes the content in a logical, coherent structure
3. Highlights the most important points and takeaways
4. Preserves critical details, definitions, and examples
5. Creates a clear and readable document suitable for study or reference

Please create a thorough, well-organized summary of the provided transcripts.`;

export function SummarizeTranscriptsDialog({
  open,
  onOpenChange,
  collectionId,
  collectionName,
  recordings,
  llmReady,
  onSummaryGenerated,
}: SummarizeTranscriptsDialogProps) {
  const { toast } = useToast();
  const { getAuthHeaders } = useAuth();
  
  const { data: templates = [], isLoading: templatesLoading } = useSummaryTemplates();
  
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>("");
  const [tplPopoverOpen, setTplPopoverOpen] = useState(false);
  const [customPrompt, setCustomPrompt] = useState(DEFAULT_TRANSCRIPT_PROMPT);
  const [useCustomPrompt, setUseCustomPrompt] = useState(true);
  const [selectedRecordingIds, setSelectedRecordingIds] = useState<Set<string>>(new Set());
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamContent, setStreamContent] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [showOutput, setShowOutput] = useState(false);
  
  const selectedTemplate = templates.find(t => t.id === selectedTemplateId);
  
  // Get completed recordings that have transcripts
  const recordingsWithTranscript = recordings.filter(
    r => r.status === "completed" && r.transcript && r.transcript.trim() !== ""
  );
  
  // Reset state when dialog opens/closes
  useEffect(() => {
    if (!open) {
      setSelectedTemplateId("");
      setShowOutput(false);
      setStreamContent("");
      setError(null);
      setCustomPrompt(DEFAULT_TRANSCRIPT_PROMPT);
      setSelectedRecordingIds(new Set());
    } else {
      // Pre-select all recordings with transcripts
      setSelectedRecordingIds(new Set(recordingsWithTranscript.map(r => r.id)));
    }
  }, [open]);
  
  const toggleRecording = (id: string) => {
    setSelectedRecordingIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleAll = () => {
    if (selectedRecordingIds.size === recordingsWithTranscript.length) {
      setSelectedRecordingIds(new Set());
    } else {
      setSelectedRecordingIds(new Set(recordingsWithTranscript.map(r => r.id)));
    }
  };
  
  const handleSummarizeTranscripts = async () => {
    if (!selectedTemplate || selectedRecordingIds.size === 0) return;
    
    setShowOutput(true);
    setIsStreaming(true);
    setStreamContent("");
    setError(null);
    
    const promptToUse = useCustomPrompt ? customPrompt : selectedTemplate.prompt;
    
    try {
      const res = await fetch(`/api/v1/collections/${collectionId}/summarize-transcripts`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
        body: JSON.stringify({
          model: selectedTemplate.model,
          prompt: promptToUse,
          recording_ids: Array.from(selectedRecordingIds),
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        throw new Error(errData?.error || `Server returned ${res.status}`);
      }

      if (!res.body) {
        throw new Error('Failed to start summary stream.');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();

      while (true) {
        const { done, value } = await reader.read();
        if (done) {
          const tail = decoder.decode();
          if (tail) setStreamContent(prev => prev + tail);
          break;
        }
        const chunk = decoder.decode(value, { stream: true });
        if (chunk) setStreamContent(prev => prev + chunk);
      }

      // Notify parent that summary was generated
      onSummaryGenerated?.();

    } catch (e) {
      setError(e instanceof Error ? e.message : "Summary generation failed");
    } finally {
      setIsStreaming(false);
    }
  };
  
  const handleCopy = async () => {
    if (streamContent) {
      await navigator.clipboard.writeText(streamContent);
      toast({ title: 'Copied to clipboard' });
    }
  };

  const handleDownload = () => {
    if (!streamContent) return;

    const filename = `${collectionName.replace(/[^a-z0-9]/gi, '_').toLowerCase()}-transcript-summary.md`;

    const blob = new Blob([streamContent], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };
  
  const handleClose = (openState: boolean) => {
    if (isStreaming) return;
    onOpenChange(openState);
  };
  
  // Output view
  if (showOutput) {
    return (
      <Dialog open={open} onOpenChange={handleClose}>
        <DialogContent className="w-[calc(100%-2rem)] max-w-4xl mx-auto bg-[var(--bg-card)] dark:bg-[#0A0A0A] border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_24px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_4px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.3)] p-0 rounded-2xl max-h-[85vh] overflow-hidden">
          <DialogHeader className="p-5 pb-4 border-b border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)]">
            <DialogTitle className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#10B981] to-[#059669] flex items-center justify-center shadow-md">
                <FileText className="h-4 w-4 text-white" />
              </div>
              Transcript Summary
            </DialogTitle>
            <DialogDescription className="flex items-center gap-2 text-[var(--text-secondary)] mt-1">
              {isStreaming ? (
                <>
                  <span>Summarizing transcripts</span>
                  <span className="flex gap-1">
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-1.5 h-1.5 bg-emerald-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </span>
                </>
              ) : (
                <span>{error ? 'Generation failed' : 'Transcript summary ready — saved to collection'}</span>
              )}
            </DialogDescription>
          </DialogHeader>

          <div className="p-5 pt-4">
            <div className="flex flex-wrap items-center justify-end gap-2 mb-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setShowOutput(false);
                  setStreamContent("");
                  setError(null);
                }}
                disabled={isStreaming}
                className="h-9 rounded-full border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] hover:bg-[var(--bg-main)] transition-all"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Regenerate
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleCopy}
                disabled={!streamContent}
                className="h-9 rounded-full border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] hover:bg-[var(--bg-main)] transition-all"
              >
                <Copy className="h-3.5 w-3.5" />
                Copy
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={handleDownload}
                disabled={!streamContent}
                className="h-9 rounded-full border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] hover:bg-[var(--bg-main)] transition-all"
              >
                <Download className="h-3.5 w-3.5" />
                Download
              </Button>
            </div>

            <div className="min-h-[200px] max-h-[55vh] overflow-y-auto font-reading">
              {error ? (
                <p className="text-sm text-[var(--error)]">{error}</p>
              ) : isStreaming && !streamContent ? (
                <div className="flex flex-col items-center justify-center py-12 text-[var(--text-tertiary)]">
                  <div className="relative h-12 w-12 mb-4">
                    <div className="absolute inset-0 rounded-full border-2 border-emerald-500/20"></div>
                    <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-emerald-500 animate-spin"></div>
                    <FileText className="absolute inset-0 m-auto h-5 w-5 text-emerald-500 animate-pulse" />
                  </div>
                  <p className="text-sm font-medium">Summarizing raw transcripts...</p>
                  <p className="text-xs mt-1">This may take a while for large transcripts</p>
                </div>
              ) : (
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
                    {streamContent || ""}
                  </ReactMarkdown>
                  {isStreaming && (
                    <span className="inline-block w-2 h-5 bg-emerald-500 ml-0.5 animate-pulse align-middle" />
                  )}
                </div>
              )}
              {!error && !streamContent && !isStreaming && (
                <p className="text-sm text-[var(--text-tertiary)] italic text-center py-8">No content to display.</p>
              )}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    );
  }
  
  // Selection view
  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="w-[calc(100%-2rem)] max-w-lg mx-auto bg-[var(--bg-card)] dark:bg-[#0A0A0A] border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] shadow-[0_2px_4px_rgba(0,0,0,0.04),0_24px_48px_rgba(0,0,0,0.08)] dark:shadow-[0_2px_4px_rgba(0,0,0,0.3),0_24px_48px_rgba(0,0,0,0.3)] p-0 rounded-2xl overflow-hidden max-h-[85vh]"
        onPointerDownOutside={(e) => {
          if (tplPopoverOpen) {
            e.preventDefault();
          }
        }}
      >
        <DialogHeader className="p-5 pb-0">
          <DialogTitle className="text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
            <div className="h-9 w-9 rounded-full bg-gradient-to-br from-[#10B981] to-[#059669] flex items-center justify-center shadow-md">
              <FileText className="h-4 w-4 text-white" />
            </div>
            Summarize Transcripts
          </DialogTitle>
          <DialogDescription className="text-[var(--text-tertiary)] mt-1">
            Generate a summary from raw transcripts in "{collectionName}"
          </DialogDescription>
        </DialogHeader>

        <div className="p-5 space-y-5 overflow-y-auto">
          {llmReady === false && (
            <div className="p-4 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded-xl text-sm flex items-center gap-2">
              <span className="h-2 w-2 bg-amber-500 rounded-full animate-pulse" />
              LLM is not configured or active. Please check settings.
            </div>
          )}
          
          {recordingsWithTranscript.length === 0 ? (
            <div className="p-4 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded-xl text-sm flex items-center gap-2">
              <AlertCircle className="h-4 w-4" />
              No recordings with transcripts found. Transcribe recordings first.
            </div>
          ) : (
            <>
              {/* Recording Selector */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium text-[var(--text-secondary)]">
                    Select Recordings ({selectedRecordingIds.size}/{recordingsWithTranscript.length})
                  </Label>
                  <button
                    type="button"
                    onClick={toggleAll}
                    className="text-xs px-2 py-1 rounded-full bg-[var(--bg-main)] text-[var(--text-tertiary)] hover:text-[var(--text-primary)] transition-colors flex items-center gap-1"
                  >
                    <CheckSquare className="h-3 w-3" />
                    {selectedRecordingIds.size === recordingsWithTranscript.length ? "Deselect All" : "Select All"}
                  </button>
                </div>
                <div className="max-h-[200px] overflow-y-auto rounded-xl border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] bg-[var(--bg-main)] dark:bg-[#141414]">
                  {recordingsWithTranscript.map((recording) => (
                    <label
                      key={recording.id}
                      className={cn(
                        "flex items-center gap-3 px-4 py-3 cursor-pointer transition-colors",
                        "hover:bg-[rgba(0,0,0,0.02)] dark:hover:bg-[rgba(255,255,255,0.02)]",
                        "border-b border-[rgba(0,0,0,0.04)] dark:border-[rgba(255,255,255,0.04)] last:border-b-0"
                      )}
                    >
                      <Checkbox
                        checked={selectedRecordingIds.has(recording.id)}
                        onCheckedChange={() => toggleRecording(recording.id)}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[var(--text-primary)] truncate">
                          {recording.title || "Untitled Recording"}
                        </p>
                        <p className="text-xs text-[var(--text-tertiary)]">
                          {new Date(recording.created_at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>
              </div>

              {/* Template/Model Selection */}
              <div className="space-y-2">
                <Label className="text-sm font-medium text-[var(--text-secondary)]">Model (from template)</Label>
                <Popover open={tplPopoverOpen} onOpenChange={setTplPopoverOpen} modal={true}>
                  <PopoverTrigger asChild>
                    <button
                      className="w-full h-11 inline-flex justify-between items-center rounded-xl border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] bg-[var(--bg-main)] dark:bg-[#141414] px-4 text-sm text-[var(--text-primary)] hover:border-emerald-500/50 focus:ring-2 focus:ring-emerald-500/20 transition-all outline-none disabled:opacity-50 shadow-[0_2px_4px_rgba(0,0,0,0.04)]"
                      aria-label="Choose template"
                      disabled={!llmReady}
                      type="button"
                    >
                      <span className="truncate text-left">
                        {selectedTemplate ? selectedTemplate.name : (templatesLoading ? "Loading..." : "Select a template for model")}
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
                              className="rounded-lg py-2.5 px-3 aria-selected:bg-emerald-500 aria-selected:text-white cursor-pointer transition-colors"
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
              
              {/* Custom Prompt */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <Label className="text-sm font-medium text-[var(--text-secondary)]">Summary Instructions</Label>
                  <button
                    type="button"
                    onClick={() => setUseCustomPrompt(!useCustomPrompt)}
                    className={cn(
                      "text-xs px-2 py-1 rounded-full transition-colors",
                      useCustomPrompt 
                        ? "bg-emerald-500 text-white" 
                        : "bg-[var(--bg-main)] text-[var(--text-tertiary)]"
                    )}
                  >
                    {useCustomPrompt ? "Custom" : "Use Template Prompt"}
                  </button>
                </div>
                {useCustomPrompt && (
                  <Textarea
                    value={customPrompt}
                    onChange={(e) => setCustomPrompt(e.target.value)}
                    placeholder="Instructions for summarizing the transcripts..."
                    className="min-h-[100px] rounded-xl border border-[rgba(0,0,0,0.06)] dark:border-[rgba(255,255,255,0.08)] bg-[var(--bg-main)] dark:bg-[#141414] resize-none"
                  />
                )}
                {!useCustomPrompt && selectedTemplate && (
                  <p className="text-xs text-[var(--text-tertiary)] pl-1">
                    Will use the prompt from "{selectedTemplate.name}" template.
                  </p>
                )}
              </div>

              {/* Context size warning */}
              {selectedRecordingIds.size > 3 && (
                <div className="p-3 bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 rounded-xl text-xs flex items-start gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  <span>
                    Sending {selectedRecordingIds.size} transcripts at once may exceed your model's context window. 
                    If the summary is cut off or fails, try selecting fewer recordings.
                  </span>
                </div>
              )}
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
            disabled={!selectedTemplateId || !selectedTemplate?.model || !llmReady || selectedRecordingIds.size === 0}
            onClick={handleSummarizeTranscripts}
            className="h-11 px-6 bg-gradient-to-br from-[#10B981] to-[#059669] text-white hover:scale-[1.02] active:scale-[0.98] transition-transform shadow-md disabled:opacity-50 disabled:cursor-not-allowed rounded-full w-full sm:w-auto"
          >
            <Sparkles className="h-4 w-4 mr-2" />
            Summarize {selectedRecordingIds.size} Transcript{selectedRecordingIds.size !== 1 ? "s" : ""}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
