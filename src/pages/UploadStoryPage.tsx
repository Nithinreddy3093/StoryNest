import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import { Story, Chapter, StoryGenre } from '../types';
import { GENRE_DATA } from '../data/genres';
import { StoryCard } from '../components/StoryCard';
import { CreateSeriesModal } from '../components/CreateSeriesModal';
import { ChapterPreviewPane } from '../components/studio/ChapterPreviewPane';
import {
  extractRawPdfDocument,
  extractCoverImageFromPdf,
  RawPdfDocument,
} from '../utils/pdfExtractor';
import {
  ChapterParseMode,
  parsePdfPagesToChapters,
  parseDocxFile,
  parsePlainOrMarkdownText,
  extractSynopsisFromChapters,
  compressCoverImageFile,
  countWords,
  formatReadTimeLabel,
} from '../utils/manuscriptParser';
import { uploadStoryPdfToStorage, uploadStoryCoverToStorage } from '../utils/pdfStorage';
import { auth } from '../firebase';
import confetti from 'canvas-confetti';
import {
  Sparkles,
  Upload,
  FileText,
  Image as ImageIcon,
  Eye,
  CheckCircle,
  AlertCircle,
  Plus,
  Trash2,
  BookOpen,
  Feather,
  ArrowRight,
  ArrowLeft,
  Loader2,
  RefreshCw,
  Layers,
  PenTool,
  ClipboardPaste,
  ChevronUp,
  ChevronDown,
  Copy,
  Merge,
  Scissors,
  Bold,
  Italic,
  Heading2,
  Quote,
  List,
  MoreHorizontal,
  GripVertical,
  Save,
  Menu,
  X,
  FileCheck2,
  Wand2,
  Clock,
  Globe,
  Lock,
  Link2,
  RotateCcw,
} from 'lucide-react';

interface UploadStoryPageProps {
  navigate: (route: string) => void;
  initialSourceMode?: 'choose' | 'editor' | 'paste' | 'upload';
}

type StudioStep = 1 | 2 | 3;
type SourceMode = 'choose' | 'editor' | 'paste' | 'upload';
type StoryTypeOption = 'Short Story' | 'Novel' | 'Series Episode' | 'Poem' | 'Essay / Blog';

const DRAFT_STORAGE_KEY = 'storynest_studio_draft_v2';
const MAX_PDF_BYTES = 15 * 1024 * 1024; // 15 MB
const MAX_COVER_BYTES = 5 * 1024 * 1024; // 5 MB

const PRESET_COVERS = [
  {
    label: 'Golden Canopy',
    url: 'https://images.unsplash.com/photo-1518495973542-4542c06a5843?q=80&w=1000&auto=format&fit=crop',
  },
  {
    label: 'Midnight Journal',
    url: 'https://images.unsplash.com/photo-1455390582262-044cdead277a?q=80&w=1000&auto=format&fit=crop',
  },
  {
    label: 'Starlit Sky',
    url: 'https://images.unsplash.com/photo-1519681393784-d120267933ba?q=80&w=1000&auto=format&fit=crop',
  },
  {
    label: 'Quiet Shore',
    url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?q=80&w=1000&auto=format&fit=crop',
  },
  {
    label: 'Ember Glow',
    url: 'https://images.unsplash.com/photo-1509198397868-475647b2a1e5?q=80&w=1000&auto=format&fit=crop',
  },
];

const STORY_TYPES: StoryTypeOption[] = [
  'Short Story',
  'Novel',
  'Series Episode',
  'Poem',
  'Essay / Blog',
];

const LANGUAGES = [
  'English',
  'Hindi',
  'Telugu',
  'Tamil',
  'Spanish',
  'French',
  'Japanese',
  'Other',
];

function createEmptyChapter(num: number): Chapter {
  return {
    id: `ch-${Date.now()}-${num}`,
    chapterNumber: num,
    chapterTitle: `Chapter ${num}`,
    content: '',
    wordCount: 0,
    readTime: '1 min read',
  };
}

function reindexChapters(list: Chapter[]): Chapter[] {
  return list.map((ch, idx) => {
    const wc = countWords(ch.content);
    return {
      ...ch,
      chapterNumber: idx + 1,
      wordCount: wc,
      readTime: formatReadTimeLabel(wc),
    };
  });
}

interface SavedLocalDraft {
  savedAt: string;
  step: StudioStep;
  sourceFormat: 'editor' | 'paste' | 'pdf' | 'docx' | 'md' | 'txt';
  title: string;
  subtitle: string;
  description: string;
  storyType: StoryTypeOption;
  selectedGenres: StoryGenre[];
  language: string;
  completionStatus: 'completed' | 'ongoing';
  tagInput: string;
  visibility: 'public' | 'private' | 'unlisted';
  allowPdfDownload: boolean;
  selectedSeriesId: string;
  seriesPartNumber: number;
  chapters: Chapter[];
  coverImage: string;
}

export const UploadStoryPage: React.FC<UploadStoryPageProps> = ({
  navigate,
  initialSourceMode = 'choose',
}) => {
  const { currentUser, addStory, addToast, openShareModal, series, getStoriesForSeries } = useApp();

  // Studio Step & Source Mode
  const [currentStep, setCurrentStep] = useState<StudioStep>(1);
  const [sourceMode, setSourceMode] = useState<SourceMode>(initialSourceMode);
  const [sourceFormat, setSourceFormat] = useState<'editor' | 'paste' | 'pdf' | 'docx' | 'md' | 'txt'>(
    initialSourceMode === 'paste' ? 'paste' : initialSourceMode === 'upload' ? 'pdf' : 'editor'
  );

  // Draft recovery banner
  const [pendingDraft, setPendingDraft] = useState<SavedLocalDraft | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [draftDismissed, setDraftDismissed] = useState(false);

  // Manuscript / Chapters state
  const [chapters, setChapters] = useState<Chapter[]>([createEmptyChapter(1)]);
  const [activeChapterIdx, setActiveChapterIdx] = useState<number>(0);
  const [chapterPaneMode, setChapterPaneMode] = useState<'edit' | 'preview'>('edit');
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);
  const [renamingIdx, setRenamingIdx] = useState<number | null>(null);
  const [renameText, setRenameText] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  // Paste Mode State
  const [pasteText, setPasteText] = useState('');

  // File Import & PDF State (cached raw document for instant re-parse!)
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [processingMessage, setProcessingMessage] = useState('');
  const [processingProgress, setProcessingProgress] = useState<{ current: number; total: number } | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importSummary, setImportSummary] = useState<string | null>(null);
  const [usedFallbackSingle, setUsedFallbackSingle] = useState(false);

  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pdfFileName, setPdfFileName] = useState<string | null>(null);
  const [pdfFileSize, setPdfFileSize] = useState<string | null>(null);
  const [rawPdfDoc, setRawPdfDoc] = useState<RawPdfDocument | null>(null);
  const [pdfPublishMode, setPdfPublishMode] = useState<'extract' | 'pdf-only'>('extract');
  const [pdfParseMode, setPdfParseMode] = useState<ChapterParseMode>('smart');
  const [stripNoise, setStripNoise] = useState(true);
  const [skipFrontMatter, setSkipFrontMatter] = useState(true);
  const [extractedFullText, setExtractedFullText] = useState('');
  const [extractedPdfCover, setExtractedPdfCover] = useState<string | null>(null);
  const [coverPageSelection, setCoverPageSelection] = useState(1);
  const [isRenderingCover, setIsRenderingCover] = useState(false);

  // Story Details State (Step 3)
  const [title, setTitle] = useState('');
  const [subtitle, setSubtitle] = useState('');
  const [author, setAuthor] = useState(currentUser?.penName || currentUser?.name || '');
  const [description, setDescription] = useState('');
  const [storyType, setStoryType] = useState<StoryTypeOption>('Short Story');
  const [selectedGenres, setSelectedGenres] = useState<StoryGenre[]>(['Romance']);
  const [language, setLanguage] = useState('English');
  const [completionStatus, setCompletionStatus] = useState<'completed' | 'ongoing'>('completed');
  const [tagInput, setTagInput] = useState('');
  const [visibility, setVisibility] = useState<'public' | 'private' | 'unlisted'>('public');
  const [allowPdfDownload, setAllowPdfDownload] = useState(true);
  const [coverImage, setCoverImage] = useState<string>(PRESET_COVERS[0].url);
  const [customCoverUrl, setCustomCoverUrl] = useState('');
  const [acceptedTerms, setAcceptedTerms] = useState(false);

  // Series Selection
  const [selectedSeriesId, setSelectedSeriesId] = useState('');
  const [seriesPartNumber, setSeriesPartNumber] = useState(1);
  const [isCreateSeriesModalOpen, setIsCreateSeriesModalOpen] = useState(false);

  // Publishing State
  const [isPublishing, setIsPublishing] = useState(false);
  const [isSavingDraft, setIsSavingDraft] = useState(false);
  const [isPublished, setIsPublished] = useState(false);
  const [publishedStoryId, setPublishedStoryId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);

  const editorTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const coverFileInputRef = useRef<HTMLInputElement | null>(null);

  // Update author default when user finishes loading
  useEffect(() => {
    if (!author && currentUser) {
      setAuthor(currentUser.penName || currentUser.name || '');
    }
  }, [currentUser, author]);

  // Check for saved local draft on mount
  useEffect(() => {
    try {
      const raw = localStorage.getItem(DRAFT_STORAGE_KEY);
      if (!raw) return;
      const parsed: SavedLocalDraft = JSON.parse(raw);
      const hasMeaningfulContent =
        (parsed.title && parsed.title.trim().length > 0) ||
        (parsed.chapters && parsed.chapters.some((c) => (c.content || '').trim().length > 20));
      if (hasMeaningfulContent) {
        setPendingDraft(parsed);
      }
    } catch {
      // ignore corrupted draft
    }
  }, []);

  // Auto-save draft to localStorage (debounced)
  useEffect(() => {
    if (isPublished) return;
    const hasContent =
      title.trim().length > 0 || chapters.some((c) => (c.content || '').trim().length > 0);
    if (!hasContent) return;

    const timer = window.setTimeout(() => {
      try {
        const draft: SavedLocalDraft = {
          savedAt: new Date().toISOString(),
          step: currentStep,
          sourceFormat,
          title,
          subtitle,
          description,
          storyType,
          selectedGenres,
          language,
          completionStatus,
          tagInput,
          visibility,
          allowPdfDownload,
          selectedSeriesId,
          seriesPartNumber,
          chapters,
          coverImage: coverImage.startsWith('data:image/') && coverImage.length > 500_000 ? PRESET_COVERS[0].url : coverImage,
        };
        localStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      } catch {
        // localStorage quota full — fail silently
      }
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    isPublished,
    currentStep,
    sourceFormat,
    title,
    subtitle,
    description,
    storyType,
    selectedGenres,
    language,
    completionStatus,
    tagInput,
    visibility,
    allowPdfDownload,
    selectedSeriesId,
    seriesPartNumber,
    chapters,
    coverImage,
  ]);

  const handleRestoreDraft = () => {
    if (!pendingDraft) return;
    setTitle(pendingDraft.title || '');
    setSubtitle(pendingDraft.subtitle || '');
    setDescription(pendingDraft.description || '');
    setStoryType(pendingDraft.storyType || 'Short Story');
    setSelectedGenres(pendingDraft.selectedGenres?.length ? pendingDraft.selectedGenres : ['Romance']);
    setLanguage(pendingDraft.language || 'English');
    setCompletionStatus(pendingDraft.completionStatus || 'completed');
    setTagInput(pendingDraft.tagInput || '');
    setVisibility(pendingDraft.visibility || 'public');
    setAllowPdfDownload(pendingDraft.allowPdfDownload !== false);
    setSelectedSeriesId(pendingDraft.selectedSeriesId || '');
    setSeriesPartNumber(pendingDraft.seriesPartNumber || 1);
    if (pendingDraft.chapters?.length) {
      setChapters(reindexChapters(pendingDraft.chapters));
      setActiveChapterIdx(0);
    }
    if (pendingDraft.coverImage) setCoverImage(pendingDraft.coverImage);
    setSourceFormat(pendingDraft.sourceFormat || 'editor');
    setCurrentStep(pendingDraft.step || 2);
    setDraftDismissed(true);
    setPendingDraft(null);
    addToast('Draft restored! Pick up right where you left off.', 'success');
  };

  const handleDiscardDraft = () => {
    try {
      localStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {}
    setPendingDraft(null);
    setDraftDismissed(true);
  };

  // Computed manuscript totals
  const totalWords = useMemo(
    () => chapters.reduce((sum, ch) => sum + countWords(ch.content), 0),
    [chapters]
  );
  const totalReadMinutes = useMemo(
    () => Math.max(1, Math.round(totalWords / 215)),
    [totalWords]
  );

  const activeChapter = chapters[activeChapterIdx] || chapters[0] || createEmptyChapter(1);

  const userSeriesList = useMemo(
    () =>
      series.filter(
        (s) =>
          s.authorId === (currentUser?.id || auth.currentUser?.uid) ||
          currentUser?.role === 'admin'
      ),
    [series, currentUser]
  );

  // Instant zero-reupload PDF re-parse when toggling modes or noise options
  const rerunPdfParse = (
    doc: RawPdfDocument,
    mode: ChapterParseMode,
    strip: boolean,
    skipFront: boolean,
    fileTitle?: string
  ) => {
    if (!doc.hasSelectableText) return;
    const parsed = parsePdfPagesToChapters(
      doc.pages,
      {
        mode,
        stripNoise: strip,
        skipFrontMatter: skipFront,
        fallbackTitle: fileTitle || title || undefined,
      },
      doc.bodyFontSize
    );
    setChapters(reindexChapters(parsed.chapters));
    setActiveChapterIdx(0);
    setExtractedFullText(parsed.fullText);
    setImportSummary(parsed.summary);
    setUsedFallbackSingle(parsed.usedFallbackSingle);
    if (!title.trim() && parsed.suggestedTitle) {
      setTitle(parsed.suggestedTitle);
    }
    if (!subtitle.trim() && parsed.suggestedSubtitle) {
      setSubtitle(parsed.suggestedSubtitle);
    }
    if (!description.trim() && parsed.suggestedSynopsis) {
      setDescription(parsed.suggestedSynopsis.slice(0, 2000));
    }
  };

  // Handle file upload (.pdf, .docx, .md, .txt)
  const handleFileImport = async (file: File) => {
    setImportError(null);
    setImportSummary(null);

    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const isPdf = ext === 'pdf' || file.type === 'application/pdf';
    const isDocx =
      ext === 'docx' ||
      file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    const isMd = ext === 'md' || ext === 'markdown';
    const isTxt = ext === 'txt' || file.type === 'text/plain';

    if (!isPdf && !isDocx && !isMd && !isTxt) {
      setImportError('Unsupported file type. Please upload a .pdf, .docx, .md, or .txt file.');
      return;
    }

    if (file.size <= 0) {
      setImportError('That file appears to be empty (0 bytes).');
      return;
    }

    if (isPdf && file.size > MAX_PDF_BYTES) {
      setImportError('PDF file exceeds the 15 MB limit. Please compress or split it before uploading.');
      return;
    }

    if (!isPdf && file.size > MAX_PDF_BYTES) {
      setImportError('Document exceeds the 15 MB limit.');
      return;
    }

    const baseTitle = file.name
      .replace(/\.(pdf|docx|md|markdown|txt)$/i, '')
      .replace(/[-_]+/g, ' ')
      .trim();
    const niceTitle = baseTitle ? baseTitle.charAt(0).toUpperCase() + baseTitle.slice(1) : '';

    setIsProcessingFile(true);
    setProcessingProgress(null);

    try {
      if (isPdf) {
        setSourceFormat('pdf');
        setPdfFile(file);
        setPdfFileName(file.name);
        setPdfFileSize(`${(file.size / (1024 * 1024)).toFixed(1)} MB`);
        setProcessingMessage('Scanning PDF pages...');

        const rawDoc = await extractRawPdfDocument(file, (pageNum, totalPages) => {
          setProcessingProgress({ current: pageNum, total: totalPages });
          setProcessingMessage(`Reading page ${pageNum} of ${totalPages}…`);
        });

        setRawPdfDoc(rawDoc);
        if (rawDoc.coverImageUrl) {
          setExtractedPdfCover(rawDoc.coverImageUrl);
          setCoverImage(rawDoc.coverImageUrl);
          setCustomCoverUrl('');
          setCoverPageSelection(1);
        }

        if (!rawDoc.hasSelectableText) {
          // Scanned / image-only PDF: graceful message + PDF E-Reader only fallback
          setPdfPublishMode('pdf-only');
          setChapters([
            {
              id: 'ch-1',
              chapterNumber: 1,
              chapterTitle: niceTitle || 'Original PDF Document',
              content: '',
              wordCount: 0,
              readTime: '1 min read',
            },
          ]);
          setExtractedFullText('');
          setUsedFallbackSingle(true);
          if (!title.trim() && niceTitle) setTitle(niceTitle);
          setImportSummary(
            `Scanned ${rawDoc.pageCount} pages · This PDF appears to be scanned or image-only (no selectable text). Readers can read it beautifully in the PDF E-Reader.`
          );
          addToast('PDF loaded in PDF E-Reader mode (no selectable text layer found).', 'info');
        } else {
          rerunPdfParse(rawDoc, pdfParseMode, stripNoise, skipFrontMatter, niceTitle);
          if (!title.trim() && niceTitle) setTitle(niceTitle);
          addToast(`Finished scanning ${rawDoc.pageCount} pages! Review your chapters next.`, 'success');
        }
      } else if (isDocx) {
        setSourceFormat('docx');
        setPdfFile(null);
        setPdfFileName(null);
        setRawPdfDoc(null);
        setProcessingMessage('Converting Word document (.docx)...');
        const parsed = await parseDocxFile(file);
        setChapters(reindexChapters(parsed.chapters));
        setActiveChapterIdx(0);
        setExtractedFullText(parsed.fullText);
        setImportSummary(parsed.summary);
        setUsedFallbackSingle(parsed.usedFallbackSingle);
        if (!title.trim() && (parsed.suggestedTitle || niceTitle)) {
          setTitle(parsed.suggestedTitle || niceTitle);
        }
        if (!description.trim() && parsed.suggestedSynopsis) {
          setDescription(parsed.suggestedSynopsis.slice(0, 2000));
        }
        addToast(`Imported ${parsed.chapters.length} chapter(s) from ${file.name}!`, 'success');
      } else {
        setSourceFormat(isMd ? 'md' : 'txt');
        setPdfFile(null);
        setPdfFileName(null);
        setRawPdfDoc(null);
        setProcessingMessage('Parsing manuscript text...');
        const text = await file.text();
        const parsed = parsePlainOrMarkdownText(text, niceTitle || undefined);
        setChapters(reindexChapters(parsed.chapters));
        setActiveChapterIdx(0);
        setExtractedFullText(parsed.fullText);
        setImportSummary(parsed.summary);
        setUsedFallbackSingle(parsed.usedFallbackSingle);
        if (!title.trim() && niceTitle) setTitle(niceTitle);
        if (!description.trim() && parsed.suggestedSynopsis) {
          setDescription(parsed.suggestedSynopsis.slice(0, 2000));
        }
        addToast(`Loaded ${parsed.chapters.length} chapter(s) from ${file.name}!`, 'success');
      }

      // Move smoothly to Step 2 for review (unless PDF-only scanned doc with no chapters)
      setCurrentStep(2);
    } catch (err: any) {
      console.error('Manuscript import error:', err);
      setImportError(
        err?.message || 'Could not read that file. Make sure it is not password-protected or corrupted.'
      );
      addToast('Failed to parse file. Try another format or paste your text.', 'error');
    } finally {
      setIsProcessingFile(false);
      setProcessingMessage('');
      setProcessingProgress(null);
    }
  };

  // Re-render cover from a different PDF page
  const handleSelectPdfCoverPage = async (pageNum: number) => {
    if (!pdfFile) return;
    setIsRenderingCover(true);
    try {
      const res = await extractCoverImageFromPdf(pdfFile, pageNum, 900);
      if (res?.coverImageUrl) {
        setExtractedPdfCover(res.coverImageUrl);
        setCoverImage(res.coverImageUrl);
        setCustomCoverUrl('');
        setCoverPageSelection(pageNum);
        addToast(`Cover updated from PDF page ${pageNum}.`, 'success');
      } else {
        addToast('Could not render that PDF page as a cover.', 'warning');
      }
    } catch {
      addToast('Failed to render cover from PDF page.', 'error');
    } finally {
      setIsRenderingCover(false);
    }
  };

  // Custom cover image upload (max 5 MB, compressed JPEG)
  const handleCoverUpload = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      addToast('Please select a valid image file (JPG, PNG, or WebP).', 'error');
      return;
    }
    if (file.size > MAX_COVER_BYTES) {
      addToast('Cover image must be under 5 MB.', 'error');
      return;
    }
    try {
      const dataUrl = await compressCoverImageFile(file, 900, 0.85);
      setCoverImage(dataUrl);
      setCustomCoverUrl('');
      addToast('Cover image uploaded and optimized!', 'success');
    } catch {
      addToast('Could not process that image file.', 'error');
    }
  };

  // Paste -> Auto-Detect Chapters
  const handleAutoDetectFromPaste = () => {
    if (!pasteText.trim()) {
      addToast('Paste your story text first.', 'warning');
      return;
    }
    setSourceFormat('paste');
    const parsed = parsePlainOrMarkdownText(pasteText, title.trim() || undefined);
    setChapters(reindexChapters(parsed.chapters));
    setActiveChapterIdx(0);
    setExtractedFullText(parsed.fullText);
    setImportSummary(parsed.summary);
    setUsedFallbackSingle(parsed.usedFallbackSingle);
    if (!description.trim() && parsed.suggestedSynopsis) {
      setDescription(parsed.suggestedSynopsis.slice(0, 2000));
    }
    addToast(
      `Detected ${parsed.chapters.length} chapter${parsed.chapters.length === 1 ? '' : 's'}!`,
      'success'
    );
    setCurrentStep(2);
  };

  // Editor toolbar formatting helper
  const insertFormatting = (type: 'bold' | 'italic' | 'heading' | 'quote' | 'list' | 'break') => {
    const el = editorTextareaRef.current;
    const text = activeChapter.content || '';
    const start = el ? el.selectionStart : text.length;
    const end = el ? el.selectionEnd : text.length;
    const selected = text.slice(start, end);

    let snippet = '';
    if (type === 'bold') snippet = `**${selected || 'bold text'}**`;
    if (type === 'italic') snippet = `*${selected || 'italic text'}*`;
    if (type === 'heading') snippet = `\n\n## ${selected || 'Section Heading'}\n\n`;
    if (type === 'quote') snippet = `\n\n> ${selected || 'A memorable line...'}\n\n`;
    if (type === 'list') snippet = `\n\n• ${selected || 'First point'}\n• Second point\n\n`;
    if (type === 'break') snippet = `\n\n***\n\n`;

    const updatedContent = text.slice(0, start) + snippet + text.slice(end);
    updateChapterField(activeChapterIdx, 'content', updatedContent);

    window.requestAnimationFrame(() => {
      if (editorTextareaRef.current) {
        editorTextareaRef.current.focus();
        const cursor = start + snippet.length;
        editorTextareaRef.current.setSelectionRange(cursor, cursor);
      }
    });
  };

  // Chapter manipulation helpers
  const updateChapterField = (idx: number, field: 'chapterTitle' | 'content', value: string) => {
    setChapters((prev) => {
      const copy = [...prev];
      if (!copy[idx]) return prev;
      const next = { ...copy[idx], [field]: value };
      if (field === 'content') {
        const wc = countWords(value);
        next.wordCount = wc;
        next.readTime = formatReadTimeLabel(wc);
      }
      copy[idx] = next;
      return copy;
    });
  };

  const handleAddChapter = () => {
    const next = createEmptyChapter(chapters.length + 1);
    const updated = reindexChapters([...chapters, next]);
    setChapters(updated);
    setActiveChapterIdx(updated.length - 1);
    setChapterPaneMode('edit');
  };

  const handleDeleteChapter = (idx: number) => {
    if (chapters.length <= 1) {
      addToast('Keep at least one chapter in your story.', 'warning');
      return;
    }
    const updated = reindexChapters(chapters.filter((_, i) => i !== idx));
    setChapters(updated);
    setActiveChapterIdx(Math.min(activeChapterIdx, updated.length - 1));
  };

  const handleDuplicateChapter = (idx: number) => {
    const target = chapters[idx];
    if (!target) return;
    const copy: Chapter = {
      ...target,
      id: `ch-${Date.now()}-dup`,
      chapterTitle: `${target.chapterTitle} (Copy)`,
    };
    const next = [...chapters];
    next.splice(idx + 1, 0, copy);
    setChapters(reindexChapters(next));
    setActiveChapterIdx(idx + 1);
  };

  const handleMergeWithPrevious = (idx: number) => {
    if (idx <= 0) return;
    const prev = chapters[idx - 1];
    const curr = chapters[idx];
    const mergedContent = [prev.content.trim(), curr.content.trim()].filter(Boolean).join('\n\n');
    const next = [...chapters];
    next[idx - 1] = { ...prev, content: mergedContent };
    next.splice(idx, 1);
    setChapters(reindexChapters(next));
    setActiveChapterIdx(idx - 1);
    addToast(`Merged into "${prev.chapterTitle}".`, 'info');
  };

  const handleMoveChapter = (from: number, to: number) => {
    if (to < 0 || to >= chapters.length || from === to) return;
    const next = [...chapters];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    setChapters(reindexChapters(next));
    setActiveChapterIdx(to);
  };

  const handleSplitChapterAtCursor = () => {
    const content = activeChapter.content || '';
    if (content.trim().length < 20) {
      addToast('Write a bit more before splitting this chapter.', 'warning');
      return;
    }
    const el = editorTextareaRef.current;
    let splitPos = el && el.selectionStart > 5 && el.selectionStart < content.length - 5
      ? el.selectionStart
      : -1;

    // Fallback: split at nearest paragraph break near middle
    if (splitPos === -1) {
      const mid = Math.floor(content.length / 2);
      const breakAfter = content.indexOf('\n\n', mid);
      const breakBefore = content.lastIndexOf('\n\n', mid);
      splitPos = breakAfter !== -1 ? breakAfter : breakBefore !== -1 ? breakBefore : mid;
    }

    const before = content.slice(0, splitPos).trim();
    const after = content.slice(splitPos).trim();
    if (!before || !after) {
      addToast('Place your cursor inside the text where you want the new chapter to begin.', 'info');
      return;
    }

    const next = [...chapters];
    next[activeChapterIdx] = { ...activeChapter, content: before };
    const newCh: Chapter = {
      id: `ch-${Date.now()}-split`,
      chapterNumber: activeChapterIdx + 2,
      chapterTitle: `Chapter ${activeChapterIdx + 2}`,
      content: after,
      wordCount: countWords(after),
      readTime: formatReadTimeLabel(countWords(after)),
    };
    next.splice(activeChapterIdx + 1, 0, newCh);
    setChapters(reindexChapters(next));
    setActiveChapterIdx(activeChapterIdx + 1);
    addToast('Chapter split! You can rename the new chapter on the left.', 'success');
  };

  const handleToggleGenre = (g: StoryGenre) => {
    setSelectedGenres((prev) => {
      if (prev.includes(g)) {
        if (prev.length === 1) return prev; // keep at least one
        return prev.filter((item) => item !== g);
      }
      if (prev.length >= 2) {
        return [prev[0], g]; // primary + secondary
      }
      return [...prev, g];
    });
  };

  // Validate & persist Story (either Draft or Published)
  const submitStory = async (mode: 'draft' | 'publish') => {
    if (mode === 'publish') {
      if (!title.trim()) {
        addToast('Please give your story a title before publishing.', 'warning');
        setCurrentStep(3);
        return;
      }
      if (!description.trim()) {
        addToast('Please add a short synopsis for your readers.', 'warning');
        setCurrentStep(3);
        return;
      }
      const hasBody = chapters.some((c) => (c.content || '').trim().length > 0);
      if (!hasBody && !pdfFile) {
        addToast('Add chapter content or upload a PDF before publishing.', 'warning');
        setCurrentStep(1);
        return;
      }
      if (!acceptedTerms) {
        addToast('Please confirm the publishing guidelines checkbox.', 'warning');
        return;
      }
    }

    if (mode === 'draft') setIsSavingDraft(true);
    else setIsPublishing(true);

    try {
      const storyId = `story-${Date.now()}`;
      let uploadedPdfUrl = '';
      let uploadedStoragePath = '';

      if (pdfFile) {
        try {
          const uploadRes = await uploadStoryPdfToStorage(storyId, pdfFile, (pct) => {
            setUploadProgress(pct);
          });
          uploadedPdfUrl = uploadRes.pdfUrl;
          uploadedStoragePath = uploadRes.pdfStoragePath;
        } catch (err) {
          console.warn('PDF Storage upload fallback:', err);
        }
      }

      const rawCover = customCoverUrl.trim() || coverImage;
      let finalCover = rawCover;
      if (rawCover.startsWith('data:image/')) {
        finalCover = await uploadStoryCoverToStorage(storyId, rawCover);
      }

      const sanitizedChapters = reindexChapters(
        chapters.filter((ch, i) => (ch.content || '').trim().length > 0 || i === 0)
      ).map((ch, idx) => ({
        id: ch.id || `chap-${storyId}-${idx + 1}`,
        chapterNumber: idx + 1,
        chapterTitle: ch.chapterTitle.trim() || `Chapter ${idx + 1}`,
        content: ch.content || '',
        wordCount: countWords(ch.content),
        readTime: formatReadTimeLabel(countWords(ch.content)),
      }));

      const computedWords = sanitizedChapters.reduce((s, c) => s + (c.wordCount || 0), 0);
      const computedMinutes = Math.max(1, Math.round(computedWords / 215));

      const payload: Story = {
        id: storyId,
        title: title.trim() || 'Untitled Draft',
        subtitle: subtitle.trim() || undefined,
        author: author.trim() || currentUser?.penName || currentUser?.name || 'Anonymous Writer',
        authorId: currentUser?.id || auth.currentUser?.uid || 'guest',
        description: description.trim() || extractSynopsisFromChapters(sanitizedChapters) || 'Draft story in progress.',
        genre: selectedGenres[0] || 'Romance',
        secondaryGenre: selectedGenres[1] || undefined,
        tags: tagInput
          .split(',')
          .map((t) => t.trim())
          .filter(Boolean),
        coverImage: finalCover,
        pdfUrl: uploadedPdfUrl || undefined,
        pdfStoragePath: uploadedStoragePath || undefined,
        pdfFileName: pdfFileName || undefined,
        pdfFileSize: pdfFileSize || undefined,
        hasSelectableText: pdfFile ? Boolean(rawPdfDoc?.hasSelectableText) : true,
        pageCount: pdfFile && rawPdfDoc ? rawPdfDoc.pageCount : sanitizedChapters.length,
        extractedText: extractedFullText ? extractedFullText.slice(0, 50000) : undefined,
        language,
        visibility,
        storyType,
        completionStatus,
        chaptersCount: sanitizedChapters.length,
        totalReadingMinutes: computedMinutes,
        allowPdfDownload,
        pdfOnlyMode: Boolean(pdfFile && pdfPublishMode === 'pdf-only'),
        sourceFormat,
        seriesId: selectedSeriesId || undefined,
        seriesPart: selectedSeriesId ? seriesPartNumber : undefined,
        status: mode === 'draft' ? 'draft' : 'published',
        views: 0,
        likes: 0,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        chapters: sanitizedChapters,
      };

      await addStory(payload);

      try {
        localStorage.removeItem(DRAFT_STORAGE_KEY);
      } catch {}

      if (mode === 'publish') {
        setPublishedStoryId(storyId);
        setIsPublished(true);
        confetti({
          particleCount: 110,
          spread: 68,
          origin: { y: 0.6 },
        });
      } else {
        setLastSavedAt(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
      }
    } catch (err: any) {
      console.error('Publish/Draft save error:', err);
      addToast('Could not save story: ' + (err?.message || 'Unknown error'), 'error');
    } finally {
      setIsPublishing(false);
      setIsSavingDraft(false);
    }
  };

  // Live preview card data
  const previewStory: Story = {
    id: 'preview',
    title: title || 'Untitled Story',
    author: author || 'Author Name',
    description: description || 'Your synopsis will appear here for readers...',
    genre: selectedGenres[0] || 'Romance',
    secondaryGenre: selectedGenres[1] || undefined,
    coverImage: customCoverUrl.trim() || coverImage,
    chapters,
    views: 0,
    likes: 0,
    language,
    visibility,
    status: 'published',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    tags: tagInput.split(',').map((t) => t.trim()).filter(Boolean),
    chaptersCount: chapters.length,
    totalReadingMinutes: totalReadMinutes,
  };

  const canProceedFromStep1 =
    Boolean(pdfFile) || chapters.some((c) => (c.content || '').trim().length > 0) || pasteText.trim().length > 0;

  const handleNextStep = () => {
    if (currentStep === 1) {
      if (sourceMode === 'paste' && pasteText.trim().length > 0 && chapters.every((c) => !c.content.trim())) {
        handleAutoDetectFromPaste();
        return;
      }
      if (!canProceedFromStep1) {
        addToast('Write a bit, paste your manuscript, or upload a file to continue.', 'warning');
        return;
      }
      setCurrentStep(2);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    if (currentStep === 2) {
      setCurrentStep(3);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  // Chapter list sidebar JSX (reused in desktop pane & mobile slide-over drawer)
  const renderChapterSidebar = (onSelectClose?: () => void) => (
    <div className="flex flex-col h-full">
      {/* Stats Summary */}
      <div className="p-3.5 rounded-xl bg-[#070b14] border border-slate-800 mb-3">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-200 mb-1">
          <span>
            {chapters.length} chapter{chapters.length === 1 ? '' : 's'}
          </span>
          <span className="text-amber-400 tabular-nums">~{totalReadMinutes} min read</span>
        </div>
        <p className="text-[11px] text-slate-400 tabular-nums">
          {totalWords.toLocaleString()} words total
        </p>
      </div>

      {/* PDF Instant Re-Parse Controls */}
      {rawPdfDoc && rawPdfDoc.hasSelectableText && (
        <div className="p-3 rounded-xl bg-amber-950/20 border border-amber-500/25 mb-3 space-y-2.5">
          <p className="text-[11px] font-semibold text-amber-300 flex items-center gap-1.5">
            <Wand2 className="w-3.5 h-3.5" />
            PDF Splitting Mode
          </p>
          <div className="grid grid-cols-3 gap-1 bg-[#070b14] p-1 rounded-lg border border-slate-800">
            {(
              [
                { id: 'smart', label: 'Smart' },
                { id: 'by-page', label: 'By Page' },
                { id: 'single', label: 'Single' },
              ] as { id: ChapterParseMode; label: string }[]
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setPdfParseMode(opt.id);
                  rerunPdfParse(rawPdfDoc, opt.id, stripNoise, skipFrontMatter);
                }}
                className={`py-1.5 rounded-md text-[11px] font-semibold transition-all ${
                  pdfParseMode === opt.id
                    ? 'bg-amber-500 text-slate-950'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={stripNoise}
              onChange={(e) => {
                setStripNoise(e.target.checked);
                rerunPdfParse(rawPdfDoc, pdfParseMode, e.target.checked, skipFrontMatter);
              }}
              className="rounded border-slate-700 bg-slate-900 accent-amber-500"
            />
            Strip page numbers &amp; headers
          </label>
          <label className="flex items-center gap-2 text-[11px] text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={skipFrontMatter}
              onChange={(e) => {
                setSkipFrontMatter(e.target.checked);
                rerunPdfParse(rawPdfDoc, pdfParseMode, stripNoise, e.target.checked);
              }}
              className="rounded border-slate-700 bg-slate-900 accent-amber-500"
            />
            Skip cover &amp; title pages
          </label>
        </div>
      )}

      {/* Chapter List */}
      <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 max-h-[52vh] lg:max-h-[560px]">
        {chapters.map((ch, idx) => {
          const isActive = idx === activeChapterIdx;
          const isDraggingThis = dragIndex === idx;
          const isOverThis = dragOverIndex === idx && dragIndex !== null && dragIndex !== idx;
          const wc = countWords(ch.content);

          return (
            <div
              key={ch.id}
              draggable
              onDragStart={() => setDragIndex(idx)}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOverIndex(idx);
              }}
              onDragLeave={() => setDragOverIndex(null)}
              onDrop={(e) => {
                e.preventDefault();
                if (dragIndex !== null && dragIndex !== idx) {
                  handleMoveChapter(dragIndex, idx);
                }
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onDragEnd={() => {
                setDragIndex(null);
                setDragOverIndex(null);
              }}
              onClick={() => {
                setActiveChapterIdx(idx);
                onSelectClose?.();
              }}
              className={`group rounded-xl border p-2.5 cursor-pointer transition-all ${
                isActive
                  ? 'bg-amber-500/12 border-amber-500/60 shadow-sm'
                  : 'bg-[#070b14]/80 border-slate-800/80 hover:border-slate-700'
              } ${isDraggingThis ? 'opacity-40' : ''} ${
                isOverThis ? 'ring-2 ring-amber-400' : ''
              }`}
            >
              <div className="flex items-start gap-1.5">
                <GripVertical className="w-3.5 h-3.5 text-slate-600 mt-0.5 hidden sm:block shrink-0" />
                <div className="min-w-0 flex-1">
                  {renamingIdx === idx ? (
                    <input
                      autoFocus
                      type="text"
                      value={renameText}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) => setRenameText(e.target.value)}
                      onBlur={() => {
                        if (renameText.trim()) updateChapterField(idx, 'chapterTitle', renameText.trim());
                        setRenamingIdx(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          if (renameText.trim()) updateChapterField(idx, 'chapterTitle', renameText.trim());
                          setRenamingIdx(null);
                        } else if (e.key === 'Escape') {
                          setRenamingIdx(null);
                        }
                      }}
                      className="w-full bg-slate-900 border border-amber-500 rounded px-2 py-0.5 text-xs text-slate-100 focus:outline-none"
                    />
                  ) : (
                    <p
                      onDoubleClick={(e) => {
                        e.stopPropagation();
                        setRenamingIdx(idx);
                        setRenameText(ch.chapterTitle);
                      }}
                      className={`text-xs font-semibold truncate ${
                        isActive ? 'text-amber-300' : 'text-slate-200'
                      }`}
                      title="Double-click to rename"
                    >
                      {idx + 1}. {ch.chapterTitle || `Chapter ${idx + 1}`}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                    {wc.toLocaleString()} words · {formatReadTimeLabel(wc)}
                  </p>
                </div>
              </div>

              {/* Quick actions row */}
              <div
                className="flex items-center gap-1 mt-2 pt-1.5 border-t border-slate-800/70"
                onClick={(e) => e.stopPropagation()}
              >
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => handleMoveChapter(idx, idx - 1)}
                  title="Move up"
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 disabled:opacity-30 min-w-[28px] min-h-[28px] flex items-center justify-center"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === chapters.length - 1}
                  onClick={() => handleMoveChapter(idx, idx + 1)}
                  title="Move down"
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 disabled:opacity-30 min-w-[28px] min-h-[28px] flex items-center justify-center"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingIdx(idx);
                    setRenameText(ch.chapterTitle);
                  }}
                  title="Rename"
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-amber-300 min-w-[28px] min-h-[28px] flex items-center justify-center"
                >
                  <PenTool className="w-3 h-3" />
                </button>
                {idx > 0 && (
                  <button
                    type="button"
                    onClick={() => handleMergeWithPrevious(idx)}
                    title="Merge with previous chapter"
                    className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-amber-300 min-w-[28px] min-h-[28px] flex items-center justify-center"
                  >
                    <Merge className="w-3 h-3" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDuplicateChapter(idx)}
                  title="Duplicate chapter"
                  className="p-1.5 rounded hover:bg-slate-800 text-slate-400 hover:text-slate-100 min-w-[28px] min-h-[28px] flex items-center justify-center"
                >
                  <Copy className="w-3 h-3" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeleteChapter(idx)}
                  title="Delete chapter"
                  className="ml-auto p-1.5 rounded hover:bg-rose-500/15 text-slate-500 hover:text-rose-400 min-w-[28px] min-h-[28px] flex items-center justify-center"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <button
        type="button"
        onClick={() => {
          handleAddChapter();
          onSelectClose?.();
        }}
        className="mt-3 w-full py-2.5 rounded-xl border border-dashed border-amber-500/50 hover:border-amber-400 bg-amber-500/5 hover:bg-amber-500/10 text-amber-300 text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors min-h-[44px]"
      >
        <Plus className="w-4 h-4" />
        Add Chapter
      </button>
    </div>
  );

  // Formatting Toolbar JSX
  const renderEditorToolbar = (showSplit = false) => (
    <div className="flex flex-wrap items-center gap-1 p-2 rounded-t-xl bg-[#070b14] border border-slate-800 border-b-0">
      {[
        { id: 'heading', icon: <Heading2 className="w-3.5 h-3.5" />, label: 'Heading' },
        { id: 'bold', icon: <Bold className="w-3.5 h-3.5" />, label: 'Bold' },
        { id: 'italic', icon: <Italic className="w-3.5 h-3.5" />, label: 'Italic' },
        { id: 'quote', icon: <Quote className="w-3.5 h-3.5" />, label: 'Blockquote' },
        { id: 'list', icon: <List className="w-3.5 h-3.5" />, label: 'Bullet list' },
        { id: 'break', icon: <MoreHorizontal className="w-3.5 h-3.5" />, label: 'Scene break' },
      ].map((btn) => (
        <button
          key={btn.id}
          type="button"
          onClick={() => insertFormatting(btn.id as any)}
          title={btn.label}
          className="px-2.5 py-2 rounded-lg text-slate-300 hover:text-amber-300 hover:bg-slate-800/80 transition-colors flex items-center gap-1 text-[11px] font-medium min-h-[36px]"
        >
          {btn.icon}
          <span className="hidden sm:inline">{btn.label}</span>
        </button>
      ))}
      {showSplit && (
        <button
          type="button"
          onClick={handleSplitChapterAtCursor}
          className="ml-auto px-2.5 py-2 rounded-lg bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[11px] font-semibold flex items-center gap-1.5 transition-colors min-h-[36px]"
          title="Split this chapter into two at your cursor position"
        >
          <Scissors className="w-3.5 h-3.5" />
          <span>Split Chapter Here</span>
        </button>
      )}
    </div>
  );

  // Published Success View
  if (isPublished && publishedStoryId) {
    return (
      <div className="min-h-[80vh] text-slate-100 py-12 px-4 max-w-2xl mx-auto">
        <div className="bg-[#0b111e]/95 border border-slate-800 rounded-2xl p-6 sm:p-10 text-center space-y-6 shadow-2xl">
          <div className="w-16 h-16 rounded-full bg-emerald-950 border border-emerald-500/50 flex items-center justify-center mx-auto text-emerald-400">
            <CheckCircle className="w-8 h-8" />
          </div>
          <div>
            <h1 className="font-serif-heading text-2xl sm:text-3xl font-bold text-slate-100">
              Your Story Is Live!
            </h1>
            <p className="text-xs sm:text-sm text-slate-400 mt-2 max-w-md mx-auto leading-relaxed">
              &ldquo;{title}&rdquo; is now published with {chapters.length} chapter
              {chapters.length === 1 ? '' : 's'} ({totalWords.toLocaleString()} words · ~{totalReadMinutes} min read).
            </p>
          </div>

          <div className="p-4 rounded-xl bg-[#070b14] border border-amber-500/30 text-left space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-amber-300">Share Story Link</span>
              <span className="text-[11px] text-slate-400 capitalize">{visibility}</span>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={`${(import.meta.env.VITE_SITE_URL || 'https://my-story-nest.vercel.app').replace(/\/+$/, '')}/read/${encodeURIComponent(publishedStoryId)}`}
                className="flex-1 bg-slate-900 border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-300 font-mono min-h-[40px]"
              />
              <button
                type="button"
                onClick={() => {
                  const base = (import.meta.env.VITE_SITE_URL || 'https://my-story-nest.vercel.app').replace(/\/+$/, '');
                  navigator.clipboard.writeText(`${base}/read/${encodeURIComponent(publishedStoryId)}`);
                  addToast('Story link copied!', 'success');
                }}
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs rounded-lg min-h-[40px] shrink-0"
              >
                Copy
              </button>
            </div>
            <button
              type="button"
              onClick={() => openShareModal({ story: { ...previewStory, id: publishedStoryId } })}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-amber-300 rounded-lg text-xs font-semibold border border-slate-700 min-h-[40px]"
            >
              More Share Options
            </button>
          </div>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => navigate(`read:${publishedStoryId}`)}
              className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 min-h-[44px]"
            >
              <BookOpen className="w-4 h-4" />
              Read in StoryNest
            </button>
            {pdfFile && (
              <button
                type="button"
                onClick={() => navigate(`pdf-reader:${publishedStoryId}`)}
                className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold border border-slate-700 flex items-center justify-center gap-1.5 min-h-[44px]"
              >
                <FileText className="w-4 h-4" />
                Open PDF E-Reader
              </button>
            )}
            <button
              type="button"
              onClick={() => navigate('studio')}
              className="w-full sm:w-auto px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold border border-slate-800 min-h-[44px]"
            >
              Creator Studio
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen text-slate-100 py-5 sm:py-8 px-3 sm:px-6 lg:px-8 max-w-7xl mx-auto w-full pb-28 lg:pb-12 overflow-x-hidden">
      {/* Top Header + Progress Pill */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-amber-400 text-xs font-semibold uppercase tracking-wider mb-1">
            <Feather className="w-3.5 h-3.5" />
            <span>StoryNest Publishing Studio</span>
          </div>
          <h1 className="font-serif-heading text-2xl sm:text-3xl font-bold text-slate-100">
            Write &amp; Publish Your <span className="text-amber-400 italic font-normal">Story</span>
          </h1>
        </div>

        {/* 3-Step Pill Bar + Auto-Save Status */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
          {lastSavedAt && (
            <span className="text-[11px] text-slate-400 flex items-center gap-1.5 whitespace-nowrap">
              <Clock className="w-3 h-3 text-emerald-400" />
              Draft saved {lastSavedAt}
            </span>
          )}
          <div className="flex items-center gap-1 p-1 rounded-xl bg-[#0b111e] border border-slate-800 w-full sm:w-auto">
            {(
              [
                { num: 1, label: 'Add Content' },
                { num: 2, label: 'Review' },
                { num: 3, label: 'Publish' },
              ] as { num: StudioStep; label: string }[]
            ).map((step) => {
              const active = currentStep === step.num;
              const done = currentStep > step.num;
              return (
                <button
                  key={step.num}
                  type="button"
                  onClick={() => {
                    if (step.num === 1 || step.num < currentStep || canProceedFromStep1) {
                      setCurrentStep(step.num);
                    }
                  }}
                  className={`flex-1 sm:flex-initial px-3 py-2 rounded-lg text-xs font-semibold transition-all flex items-center justify-center gap-1.5 min-h-[38px] whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950 shadow-sm'
                      : done
                      ? 'text-amber-300 hover:bg-slate-800/70'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <span
                    className={`w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center ${
                      active
                        ? 'bg-slate-950/20 text-slate-950'
                        : done
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {done ? '✓' : step.num}
                  </span>
                  <span>{step.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Saved Draft Restore Banner */}
      {pendingDraft && !draftDismissed && (
        <div className="mb-5 p-3.5 rounded-xl bg-amber-950/30 border border-amber-500/35 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs text-amber-100">
            <RotateCcw className="w-4 h-4 text-amber-400 shrink-0" />
            <span>
              You have an unsaved draft
              {pendingDraft.title ? ` (“${pendingDraft.title}”)` : ''}. Would you like to continue it?
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleRestoreDraft}
              className="px-3.5 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold min-h-[38px]"
            >
              Restore Draft
            </button>
            <button
              type="button"
              onClick={handleDiscardDraft}
              className="px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-medium border border-slate-700 min-h-[38px]"
            >
              Discard
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 1: ADD CONTENT (4 CLEAN CARDS)                       */}
      {/* ======================================================== */}
      {currentStep === 1 && (
        <div className="space-y-6">
          {/* 4 Entry Mode Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <button
              type="button"
              onClick={() => {
                setSourceMode('editor');
                setSourceFormat('editor');
              }}
              className={`p-4 rounded-2xl border text-left transition-all min-h-[124px] flex flex-col justify-between ${
                sourceMode === 'editor'
                  ? 'bg-amber-500/12 border-amber-500 shadow-lg shadow-amber-500/10'
                  : 'bg-[#0b111e]/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3">
                <PenTool className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Write Like a Blog</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Distraction-free chapter editor with formatting &amp; live preview.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setSourceMode('paste');
                setSourceFormat('paste');
              }}
              className={`p-4 rounded-2xl border text-left transition-all min-h-[124px] flex flex-col justify-between ${
                sourceMode === 'paste'
                  ? 'bg-amber-500/12 border-amber-500 shadow-lg shadow-amber-500/10'
                  : 'bg-[#0b111e]/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3">
                <ClipboardPaste className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Paste Manuscript</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Paste your story and auto-detect chapters in one click.
                </p>
              </div>
            </button>

            <button
              type="button"
              onClick={() => setSourceMode('upload')}
              className={`p-4 rounded-2xl border text-left transition-all min-h-[124px] flex flex-col justify-between ${
                sourceMode === 'upload'
                  ? 'bg-amber-500/12 border-amber-500 shadow-lg shadow-amber-500/10'
                  : 'bg-[#0b111e]/90 border-slate-800 hover:border-slate-700'
              }`}
            >
              <div className="w-10 h-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-3">
                <Upload className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-100">Upload File</h3>
                <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                  Import .docx (best accuracy), .pdf, .md, or .txt up to 15 MB.
                </p>
              </div>
            </button>

            {/* Card 4: Add to Existing Series */}
            <div className="p-4 rounded-2xl border bg-[#0b111e]/90 border-slate-800 flex flex-col justify-between min-h-[124px]">
              <div className="flex items-center justify-between mb-2">
                <div className="w-10 h-10 rounded-xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-amber-400">
                  <Layers className="w-5 h-5" />
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateSeriesModalOpen(true)}
                  className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-0.5"
                >
                  <Plus className="w-3.5 h-3.5" /> New
                </button>
              </div>
              <div>
                <label className="text-xs font-bold text-slate-200 block mb-1">
                  Add to Series (Optional)
                </label>
                <select
                  value={selectedSeriesId}
                  onChange={(e) => {
                    const sId = e.target.value;
                    setSelectedSeriesId(sId);
                    if (sId) {
                      setSeriesPartNumber(getStoriesForSeries(sId).length + 1);
                      setStoryType('Series Episode');
                    }
                  }}
                  className="w-full bg-[#070b14] border border-slate-700 rounded-lg px-2.5 py-2 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-500 min-h-[40px]"
                >
                  <option value="">Standalone Story</option>
                  {userSeriesList.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Active Step 1 Workspace Panel */}
          <div className="bg-[#0b111e]/90 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl">
            {/* UPLOAD MODE */}
            {(sourceMode === 'upload' || sourceMode === 'choose') && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif-heading text-lg font-bold text-slate-100">
                      Upload Your Manuscript
                    </h2>
                    <p className="text-xs text-slate-400">
                      Supports <strong className="text-amber-300">.docx</strong> (best formatting accuracy),{' '}
                      <strong className="text-slate-200">.pdf</strong> (smart multi-page chapter detection),{' '}
                      <strong className="text-slate-200">.md</strong>, and{' '}
                      <strong className="text-slate-200">.txt</strong>.
                    </p>
                  </div>
                  <div className="flex items-center gap-2 text-[11px]">
                    <span className="text-emerald-400 font-semibold flex items-center gap-1">
                      <FileCheck2 className="w-3.5 h-3.5" /> Scans every page
                    </span>
                  </div>
                </div>

                {/* Dropzone */}
                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(true);
                  }}
                  onDragLeave={() => setIsDraggingFile(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsDraggingFile(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleFileImport(file);
                  }}
                  onClick={() => !isProcessingFile && fileInputRef.current?.click()}
                  className={`border-2 border-dashed rounded-2xl p-8 sm:p-12 text-center cursor-pointer transition-all ${
                    isDraggingFile
                      ? 'border-amber-400 bg-amber-500/10'
                      : 'border-slate-700 hover:border-amber-500/60 bg-[#070b14]/60'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".pdf,.docx,.md,.markdown,.txt,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,text/plain"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileImport(f);
                      e.target.value = '';
                    }}
                  />

                  <div className="w-14 h-14 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto mb-4 text-amber-400">
                    {isProcessingFile ? (
                      <Loader2 className="w-7 h-7 animate-spin" />
                    ) : (
                      <Upload className="w-7 h-7" />
                    )}
                  </div>

                  {isProcessingFile ? (
                    <div className="space-y-2 max-w-xs mx-auto">
                      <p className="text-sm font-semibold text-amber-300">
                        {processingMessage || 'Analyzing manuscript…'}
                      </p>
                      {processingProgress && (
                        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                          <div
                            className="h-full bg-amber-500 transition-all duration-200"
                            style={{
                              width: `${Math.round(
                                (processingProgress.current / Math.max(1, processingProgress.total)) * 100
                              )}%`,
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <p className="text-sm sm:text-base font-semibold text-slate-100">
                        {pdfFileName
                          ? `Loaded: ${pdfFileName} (${pdfFileSize})`
                          : 'Drag & drop your manuscript here, or tap to browse'}
                      </p>
                      <p className="text-xs text-slate-400 mt-1.5">
                        .DOCX (recommended) · .PDF (up to 15 MB) · .MD · .TXT
                      </p>
                    </>
                  )}
                </div>

                {/* PDF Reading Mode Choice */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <button
                    type="button"
                    onClick={() => setPdfPublishMode('extract')}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      pdfPublishMode === 'extract'
                        ? 'bg-amber-500/10 border-amber-500/60 text-slate-100'
                        : 'bg-[#070b14] border-slate-800 text-slate-400'
                    }`}
                  >
                    <p className="text-xs font-bold text-amber-300">
                      Extract readable chapters + PDF E-Reader
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Recommended. Readers get both StoryNest Reader and the original PDF view.
                    </p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPdfPublishMode('pdf-only')}
                    className={`p-3.5 rounded-xl border text-left transition-all ${
                      pdfPublishMode === 'pdf-only'
                        ? 'bg-amber-500/10 border-amber-500/60 text-slate-100'
                        : 'bg-[#070b14] border-slate-800 text-slate-400'
                    }`}
                  >
                    <p className="text-xs font-bold text-slate-200">
                      Publish as PDF E-Reader only
                    </p>
                    <p className="text-[11px] text-slate-400 mt-0.5">
                      Best for illustrated books or scanned PDFs without selectable text.
                    </p>
                  </button>
                </div>

                {importError && (
                  <div className="p-3.5 rounded-xl bg-rose-950/30 border border-rose-500/40 text-xs text-rose-200 flex items-start gap-2.5">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                    <span>{importError}</span>
                  </div>
                )}

                {importSummary && (
                  <div className="p-3.5 rounded-xl bg-emerald-950/25 border border-emerald-500/35 text-xs text-emerald-100 flex items-start gap-2.5">
                    <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    <span>{importSummary}</span>
                  </div>
                )}
              </div>
            )}

            {/* PASTE MODE */}
            {sourceMode === 'paste' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif-heading text-lg font-bold text-slate-100">
                      Paste Your Story or Manuscript
                    </h2>
                    <p className="text-xs text-slate-400">
                      Include headings like &ldquo;Chapter 1&rdquo;, &ldquo;Part II&rdquo;, or Markdown{' '}
                      <code className="text-amber-300">##</code> to auto-split cleanly.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleAutoDetectFromPaste}
                    className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1.5 min-h-[44px] shrink-0"
                  >
                    <Wand2 className="w-4 h-4" />
                    Auto-Detect Chapters
                  </button>
                </div>

                <textarea
                  value={pasteText}
                  onChange={(e) => setPasteText(e.target.value)}
                  rows={14}
                  placeholder={`Chapter 1: The Arrival\n\nThe train pulled in just as rain began tapping the platform...\n\nChapter 2: Three Days Later\n\nShe found the note folded neatly inside her coat pocket.`}
                  className="w-full bg-[#070b14] border border-slate-700 rounded-xl p-4 text-base sm:text-sm text-slate-100 placeholder-slate-500 leading-relaxed focus:outline-none focus:border-amber-500 font-reading"
                />
                <div className="flex items-center justify-between text-xs text-slate-400 tabular-nums">
                  <span>{countWords(pasteText).toLocaleString()} words pasted</span>
                  <span>~{Math.max(1, Math.round(countWords(pasteText) / 215))} min read</span>
                </div>
              </div>
            )}

            {/* BLOG EDITOR MODE */}
            {sourceMode === 'editor' && (
              <div className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif-heading text-lg font-bold text-slate-100">
                      Distraction-Free Chapter Editor
                    </h2>
                    <p className="text-xs text-slate-400">
                      Write comfortably chapter by chapter. Switch to Review anytime to reorder or preview.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-slate-400 tabular-nums">
                      {countWords(activeChapter.content).toLocaleString()} words ·{' '}
                      {formatReadTimeLabel(countWords(activeChapter.content))}
                    </span>
                    <button
                      type="button"
                      onClick={handleAddChapter}
                      className="px-3 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-semibold border border-slate-700 flex items-center gap-1 min-h-[38px]"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      New Chapter
                    </button>
                  </div>
                </div>

                {/* Chapter Tabs if multiple */}
                {chapters.length > 1 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                    {chapters.map((ch, idx) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => setActiveChapterIdx(idx)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-all border ${
                          idx === activeChapterIdx
                            ? 'bg-amber-500/15 border-amber-500/60 text-amber-300'
                            : 'bg-[#070b14] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {idx + 1}. {ch.chapterTitle || `Chapter ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                )}

                <input
                  type="text"
                  value={activeChapter.chapterTitle}
                  onChange={(e) => updateChapterField(activeChapterIdx, 'chapterTitle', e.target.value)}
                  placeholder={`Chapter ${activeChapterIdx + 1} Title`}
                  className="w-full bg-[#070b14] border border-slate-800 rounded-xl px-4 py-3 font-serif-heading text-lg font-bold text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                />

                <div>
                  {renderEditorToolbar(false)}
                  <textarea
                    ref={editorTextareaRef}
                    value={activeChapter.content}
                    onChange={(e) => updateChapterField(activeChapterIdx, 'content', e.target.value)}
                    rows={14}
                    placeholder="Start writing your story here… Use the toolbar above for headings, quotes, lists, or scene breaks."
                    className="w-full bg-[#070b14] border border-slate-800 rounded-b-xl p-4 text-base sm:text-[17px] leading-[1.8] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 font-reading"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Desktop Footer Navigation */}
          <div className="hidden lg:flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => submitStory('draft')}
              disabled={isSavingDraft}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-2 min-h-[44px]"
            >
              {isSavingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
              Save Draft
            </button>
            <button
              type="button"
              onClick={handleNextStep}
              className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-500/20 min-h-[44px]"
            >
              <span>Review &amp; Organize Chapters</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 2: 2-PANE REVIEW & ORGANIZE WORKSPACE                */}
      {/* ======================================================== */}
      {currentStep === 2 && (
        <div className="space-y-4">
          {/* Transparent Extraction Summary Banner */}
          {importSummary && (
            <div className="p-3.5 rounded-xl bg-amber-950/25 border border-amber-500/35 flex items-start gap-2.5 text-xs text-amber-100">
              <Sparkles className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>{importSummary}</span>
            </div>
          )}

          {usedFallbackSingle && rawPdfDoc?.hasSelectableText && (
            <div className="p-3 rounded-xl bg-slate-900 border border-slate-700 text-xs text-slate-300 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <span>
                No explicit chapter headings were detected, so we kept everything as 1 continuous story.
                You can try <strong>By Page</strong> mode or click <strong>Split Chapter Here</strong> anywhere in the text.
              </span>
            </div>
          )}

          {/* Mobile Drawer Toggle */}
          <div className="flex lg:hidden items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setMobileDrawerOpen(true)}
              className="px-4 py-2.5 rounded-xl bg-[#0b111e] border border-slate-700 text-slate-100 text-xs font-semibold flex items-center gap-2 min-h-[44px]"
            >
              <Menu className="w-4 h-4 text-amber-400" />
              <span>Chapters ({chapters.length})</span>
            </button>
            <div className="flex items-center gap-1 bg-[#0b111e] p-1 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => setChapterPaneMode('edit')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  chapterPaneMode === 'edit' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => setChapterPaneMode('preview')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  chapterPaneMode === 'preview' ? 'bg-amber-500 text-slate-950' : 'text-slate-400'
                }`}
              >
                Preview
              </button>
            </div>
          </div>

          {/* Mobile Slide-Over Drawer for Chapters */}
          {mobileDrawerOpen && (
            <div className="fixed inset-0 z-50 lg:hidden flex">
              <div
                className="fixed inset-0 bg-black/70 backdrop-blur-sm"
                onClick={() => setMobileDrawerOpen(false)}
              />
              <div className="relative w-[86vw] max-w-xs bg-[#0b111e] border-r border-slate-800 h-full p-4 flex flex-col z-10 shadow-2xl">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-serif-heading text-base font-bold text-slate-100">
                    Manage Chapters
                  </h3>
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                {renderChapterSidebar(() => setMobileDrawerOpen(false))}
              </div>
            </div>
          )}

          {/* Desktop 2-Pane Layout */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            {/* Left Pane: Chapter List & PDF Controls */}
            <aside className="hidden lg:block lg:col-span-4 xl:col-span-3 bg-[#0b111e]/95 border border-slate-800 rounded-2xl p-4 sticky top-20">
              <h3 className="font-serif-heading text-sm font-bold text-slate-200 mb-3 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-amber-400" />
                Chapters &amp; Structure
              </h3>
              {renderChapterSidebar()}
            </aside>

            {/* Right Pane: Editor / Live Reader Preview */}
            <section className="lg:col-span-8 xl:col-span-9 bg-[#0b111e]/95 border border-slate-800 rounded-2xl p-4 sm:p-6 shadow-xl space-y-4 min-w-0">
              {/* Top Controls Row */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-800">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-400 shrink-0">
                    Ch. {activeChapterIdx + 1}
                  </span>
                  <span className="text-xs text-slate-400 tabular-nums shrink-0">
                    {countWords(activeChapter.content).toLocaleString()} words ·{' '}
                    {formatReadTimeLabel(countWords(activeChapter.content))}
                  </span>
                </div>

                {/* Desktop Edit | Preview Toggle */}
                <div className="hidden lg:flex items-center gap-1 p-1 rounded-xl bg-[#070b14] border border-slate-800">
                  <button
                    type="button"
                    onClick={() => setChapterPaneMode('edit')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      chapterPaneMode === 'edit'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <PenTool className="w-3.5 h-3.5" />
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => setChapterPaneMode('preview')}
                    className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold flex items-center gap-1.5 transition-all ${
                      chapterPaneMode === 'preview'
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Eye className="w-3.5 h-3.5" />
                    Reader Preview
                  </button>
                </div>
              </div>

              {chapterPaneMode === 'edit' ? (
                <div className="space-y-3">
                  <input
                    type="text"
                    value={activeChapter.chapterTitle}
                    onChange={(e) =>
                      updateChapterField(activeChapterIdx, 'chapterTitle', e.target.value)
                    }
                    placeholder="Chapter title"
                    className="w-full bg-[#070b14] border border-slate-800 rounded-xl px-4 py-3 font-serif-heading text-lg sm:text-xl font-bold text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500"
                  />

                  <div>
                    {renderEditorToolbar(true)}
                    <textarea
                      ref={editorTextareaRef}
                      value={activeChapter.content}
                      onChange={(e) =>
                        updateChapterField(activeChapterIdx, 'content', e.target.value)
                      }
                      rows={18}
                      placeholder={
                        pdfPublishMode === 'pdf-only'
                          ? 'Optional summary note for this PDF E-Reader story…'
                          : 'Chapter text appears here. Place your cursor anywhere and tap "Split Chapter Here" to divide into a new chapter.'
                      }
                      className="w-full bg-[#070b14] border border-slate-800 rounded-b-xl p-4 sm:p-5 text-base sm:text-[17px] leading-[1.82] text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 font-reading"
                    />
                  </div>
                </div>
              ) : (
                <ChapterPreviewPane
                  chapterNumber={activeChapterIdx + 1}
                  chapterTitle={activeChapter.chapterTitle}
                  content={activeChapter.content}
                  readTime={formatReadTimeLabel(countWords(activeChapter.content))}
                />
              )}
            </section>
          </div>

          {/* Desktop Footer Navigation */}
          <div className="hidden lg:flex items-center justify-between pt-2">
            <button
              type="button"
              onClick={() => setCurrentStep(1)}
              className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold border border-slate-700 flex items-center gap-2 min-h-[44px]"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Content
            </button>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => submitStory('draft')}
                disabled={isSavingDraft}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-2 min-h-[44px]"
              >
                {isSavingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                Save Draft
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-500/20 min-h-[44px]"
              >
                <span>Details, Cover &amp; Publish</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ======================================================== */}
      {/* STEP 3: STORY DETAILS, COVER & PUBLISH                    */}
      {/* ======================================================== */}
      {currentStep === 3 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Form Column */}
          <div className="lg:col-span-8 bg-[#0b111e]/95 border border-slate-800 rounded-2xl p-4 sm:p-7 shadow-xl space-y-6">
            <div className="border-b border-slate-800 pb-3">
              <h2 className="font-serif-heading text-xl font-bold text-slate-100">
                Story Details &amp; Publishing
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {chapters.length} chapter{chapters.length === 1 ? '' : 's'} ·{' '}
                {totalWords.toLocaleString()} words · ~{totalReadMinutes} min read
              </p>
            </div>

            {/* Title & Subtitle */}
            <div className="grid grid-cols-1 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Story Title *
                </label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Four Days, Three Things"
                  className="w-full bg-[#070b14] border border-slate-700 rounded-xl px-4 py-3 text-base sm:text-sm text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 min-h-[44px]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Subtitle / Tagline (Optional)
                  </label>
                  <input
                    type="text"
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    placeholder="A short line beneath the title"
                    className="w-full bg-[#070b14] border border-slate-700 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 min-h-[44px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                    Author / Pen Name *
                  </label>
                  <input
                    type="text"
                    value={author}
                    onChange={(e) => setAuthor(e.target.value)}
                    placeholder="Your pen name"
                    className="w-full bg-[#070b14] border border-slate-700 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 min-h-[44px]"
                  />
                </div>
              </div>
            </div>

            {/* Synopsis */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-semibold text-slate-300">
                  Synopsis / Blurb *
                </label>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      const auto = extractSynopsisFromChapters(chapters, 1200);
                      if (auto) {
                        setDescription(auto);
                        addToast('Filled synopsis from your opening lines.', 'info');
                      } else {
                        addToast('Write a bit more in Chapter 1 first.', 'warning');
                      }
                    }}
                    className="text-[11px] font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                  >
                    <Wand2 className="w-3 h-3" /> Use first 2 lines
                  </button>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {description.length}/2000
                  </span>
                </div>
              </div>
              <textarea
                rows={4}
                maxLength={2000}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Hook your readers with a full blurb..."
                className="w-full bg-[#070b14] border border-slate-700 rounded-xl p-3.5 text-base sm:text-xs text-slate-100 placeholder-slate-500 leading-relaxed focus:outline-none focus:border-amber-500"
              />
            </div>

            {/* Story Type, Language, Completion Status */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Story Type
                </label>
                <select
                  value={storyType}
                  onChange={(e) => setStoryType(e.target.value as StoryTypeOption)}
                  className="w-full bg-[#070b14] border border-slate-700 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-500 min-h-[44px]"
                >
                  {STORY_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Language
                </label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full bg-[#070b14] border border-slate-700 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-slate-100 focus:outline-none focus:border-amber-500 min-h-[44px]"
                >
                  {LANGUAGES.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                  Status
                </label>
                <div className="grid grid-cols-2 gap-1 bg-[#070b14] p-1 rounded-xl border border-slate-700 min-h-[44px]">
                  {(['completed', 'ongoing'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setCompletionStatus(st)}
                      className={`rounded-lg text-xs font-semibold capitalize transition-all ${
                        completionStatus === st
                          ? 'bg-amber-500 text-slate-950'
                          : 'text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Genres Multi-select Chips */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-2">
                Genres (Pick up to 2)
              </label>
              <div className="flex flex-wrap gap-2">
                {GENRE_DATA.filter((g) => g.id !== 'More Genres').map((g) => {
                  const selected = selectedGenres.includes(g.id);
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => handleToggleGenre(g.id)}
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all min-h-[38px] ${
                        selected
                          ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                          : 'bg-[#070b14] border-slate-800 text-slate-400 hover:border-slate-700 hover:text-slate-200'
                      }`}
                    >
                      {g.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tags */}
            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">
                Tags (comma separated)
              </label>
              <input
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                placeholder="e.g. bittersweet, rain, train, second chances"
                className="w-full bg-[#070b14] border border-slate-700 rounded-xl px-4 py-2.5 text-base sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 min-h-[44px]"
              />
            </div>

            {/* Cover Image Picker */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                  <ImageIcon className="w-4 h-4 text-amber-400" />
                  Cover Artwork (2:3 vertical works best)
                </label>
                <button
                  type="button"
                  onClick={() => coverFileInputRef.current?.click()}
                  className="text-xs font-semibold text-amber-400 hover:text-amber-300 flex items-center gap-1"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Upload Image
                </button>
                <input
                  ref={coverFileInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleCoverUpload(f);
                    e.target.value = '';
                  }}
                />
              </div>

              {/* PDF Page 1 Cover Suggestion */}
              {pdfFile && (
                <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-amber-950/20 border border-amber-500/30">
                  <span className="text-[11px] text-amber-200 font-medium">
                    Use PDF page as cover:
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="number"
                      min={1}
                      max={rawPdfDoc?.pageCount || 1}
                      value={coverPageSelection}
                      onChange={(e) =>
                        setCoverPageSelection(
                          Math.min(
                            Math.max(1, parseInt(e.target.value) || 1),
                            rawPdfDoc?.pageCount || 1
                          )
                        )
                      }
                      className="w-14 bg-[#070b14] border border-slate-700 rounded-lg px-2 py-1 text-xs text-slate-100 text-center"
                    />
                    <button
                      type="button"
                      disabled={isRenderingCover}
                      onClick={() => handleSelectPdfCoverPage(coverPageSelection)}
                      className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-300 text-[11px] font-semibold flex items-center gap-1"
                    >
                      {isRenderingCover ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        <RefreshCw className="w-3 h-3" />
                      )}
                      Render Page
                    </button>
                  </div>
                </div>
              )}

              {/* Cover Thumbnails Grid */}
              <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                {extractedPdfCover && (
                  <button
                    type="button"
                    onClick={() => {
                      setCoverImage(extractedPdfCover);
                      setCustomCoverUrl('');
                    }}
                    className={`aspect-[2/3] rounded-xl overflow-hidden border-2 relative transition-all ${
                      coverImage === extractedPdfCover && !customCoverUrl
                        ? 'border-amber-400 ring-2 ring-amber-500/30'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <img
                      src={extractedPdfCover}
                      alt="PDF cover"
                      className="w-full h-full object-cover"
                    />
                    <span className="absolute bottom-1 inset-x-1 text-[9px] font-bold bg-black/75 text-amber-300 rounded px-1 py-0.5 text-center">
                      PDF P{coverPageSelection}
                    </span>
                  </button>
                )}
                {PRESET_COVERS.map((preset) => (
                  <button
                    key={preset.url}
                    type="button"
                    onClick={() => {
                      setCoverImage(preset.url);
                      setCustomCoverUrl('');
                    }}
                    className={`aspect-[2/3] rounded-xl overflow-hidden border-2 transition-all ${
                      coverImage === preset.url && !customCoverUrl
                        ? 'border-amber-400 ring-2 ring-amber-500/30'
                        : 'border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <img
                      src={preset.url}
                      alt={preset.label}
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>

              <input
                type="url"
                value={customCoverUrl}
                onChange={(e) => setCustomCoverUrl(e.target.value)}
                placeholder="Or paste a cover image URL (https://...)"
                className="w-full bg-[#070b14] border border-slate-800 rounded-xl px-3.5 py-2.5 text-base sm:text-xs text-slate-100 placeholder-slate-500 focus:outline-none focus:border-amber-500 min-h-[42px]"
              />
            </div>

            {/* Visibility */}
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              <label className="text-xs font-semibold text-slate-200 block">Visibility</label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {(
                  [
                    {
                      id: 'public',
                      label: 'Public',
                      desc: 'Visible in feeds, search & profile.',
                      icon: <Globe className="w-4 h-4 text-amber-400" />,
                    },
                    {
                      id: 'private',
                      label: 'Followers Only',
                      desc: 'Only approved followers can read.',
                      icon: <Lock className="w-4 h-4 text-amber-400" />,
                    },
                    {
                      id: 'unlisted',
                      label: 'Unlisted (Link Only)',
                      desc: 'Hidden from feeds; share by link.',
                      icon: <Link2 className="w-4 h-4 text-amber-400" />,
                    },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setVisibility(opt.id)}
                    className={`p-3 rounded-xl border text-left transition-all ${
                      visibility === opt.id
                        ? 'bg-amber-500/12 border-amber-500 text-slate-100'
                        : 'bg-[#070b14] border-slate-800 text-slate-400 hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold text-xs text-slate-100 mb-0.5">
                      {opt.icon}
                      <span>{opt.label}</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-snug">{opt.desc}</p>
                  </button>
                ))}
              </div>
            </div>

            {/* Options & Guidelines */}
            <div className="space-y-3 pt-2 border-t border-slate-800">
              {pdfFile && (
                <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={allowPdfDownload}
                    onChange={(e) => setAllowPdfDownload(e.target.checked)}
                    className="rounded border-slate-700 bg-slate-900 accent-amber-500 w-4 h-4"
                  />
                  <span>Allow readers to download the original PDF</span>
                </label>
              )}

              <label className="flex items-start gap-2.5 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={acceptedTerms}
                  onChange={(e) => setAcceptedTerms(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-900 accent-amber-500 w-4 h-4 mt-0.5 shrink-0"
                />
                <span className="leading-relaxed">
                  I confirm this is my original work (or I have permission to share it) and agree to
                  StoryNest&apos;s{' '}
                  <button
                    type="button"
                    onClick={() => navigate('guidelines')}
                    className="text-amber-400 hover:text-amber-300 underline font-medium"
                  >
                    Community &amp; Publishing Guidelines
                  </button>
                  .
                </span>
              </label>
            </div>

            {/* Upload Progress Bar during publish */}
            {isPublishing && pdfFile && uploadProgress > 0 && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-[11px] text-amber-300">
                  <span>Uploading PDF manuscript…</span>
                  <span>{uploadProgress}%</span>
                </div>
                <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-amber-500 transition-all duration-300"
                    style={{ width: `${uploadProgress}%` }}
                  />
                </div>
              </div>
            )}

            {/* Desktop Publish Buttons */}
            <div className="hidden lg:flex items-center justify-between pt-3 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setCurrentStep(2)}
                className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-semibold border border-slate-700 flex items-center gap-2 min-h-[44px]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Chapters
              </button>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => submitStory('draft')}
                  disabled={isSavingDraft || isPublishing}
                  className="px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold border border-slate-700 flex items-center gap-2 min-h-[44px]"
                >
                  {isSavingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => submitStory('publish')}
                  disabled={isPublishing || isSavingDraft}
                  className="px-7 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-60 text-slate-950 text-xs font-bold flex items-center gap-2 shadow-lg shadow-amber-500/20 min-h-[44px]"
                >
                  {isPublishing ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Publishing…
                    </>
                  ) : (
                    <>
                      <Sparkles className="w-4 h-4" />
                      Publish Story
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Right Live Card Preview */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-20">
            <div className="bg-[#0b111e]/95 border border-slate-800 rounded-2xl p-5 shadow-xl">
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mb-3">
                Live Library Preview
              </h3>
              <div className="max-w-[260px] mx-auto pointer-events-none">
                <StoryCard story={previewStory} onSelectStory={() => {}} />
              </div>
              <p className="text-[11px] text-slate-400 text-center mt-3">
                {storyType} · {completionStatus === 'completed' ? 'Completed' : 'Ongoing'} · {language}
              </p>
            </div>
          </aside>
        </div>
      )}

      {/* Sticky Mobile Bottom Action Bar */}
      <div className="fixed bottom-0 inset-x-0 z-30 lg:hidden bg-[#070b14]/95 backdrop-blur-md border-t border-slate-800 px-3 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-2 max-w-lg mx-auto">
          {currentStep > 1 ? (
            <button
              type="button"
              onClick={() => setCurrentStep((s) => Math.max(1, s - 1) as StudioStep)}
              className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-slate-200 border border-slate-700 text-xs font-semibold min-h-[44px] flex items-center justify-center"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          ) : null}

          <button
            type="button"
            onClick={() => submitStory('draft')}
            disabled={isSavingDraft || isPublishing}
            className="px-3.5 py-2.5 rounded-xl bg-slate-900 text-slate-200 border border-slate-700 text-xs font-semibold min-h-[44px] flex items-center justify-center gap-1.5"
          >
            {isSavingDraft ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            <span>Draft</span>
          </button>

          {currentStep < 3 ? (
            <button
              type="button"
              onClick={handleNextStep}
              className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs min-h-[44px] flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20"
            >
              <span>{currentStep === 1 ? 'Review Chapters' : 'Details & Publish'}</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => submitStory('publish')}
              disabled={isPublishing || isSavingDraft}
              className="flex-1 py-2.5 px-4 rounded-xl bg-amber-500 disabled:opacity-60 text-slate-950 font-bold text-xs min-h-[44px] flex items-center justify-center gap-1.5 shadow-lg shadow-amber-500/20"
            >
              {isPublishing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Publishing…</span>
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  <span>Publish Story</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Create Series Modal */}
      <CreateSeriesModal
        isOpen={isCreateSeriesModalOpen}
        onClose={() => setIsCreateSeriesModalOpen(false)}
        onCreated={(newSeries) => {
          setSelectedSeriesId(newSeries.id);
          setSeriesPartNumber(1);
          setStoryType('Series Episode');
          setIsCreateSeriesModalOpen(false);
        }}
      />
    </div>
  );
};
