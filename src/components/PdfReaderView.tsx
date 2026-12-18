import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  FileUp,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  RotateCw,
  PanelRight,
  Printer,
  Plus,
  BookOpen,
  Copy,
  Grid2x2,
  Trash2,
  Maximize2,
  Sparkles,
  FileText,
  SlidersHorizontal,
  Download,
  Loader2,
} from 'lucide-react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import {
  LoadedPdfDoc,
  PrinterDevice,
  PrintPreset,
  ToolId,
} from '@/types/studio';
import {
  loadPdfJsDocument,
  formatBytes,
  generateImposedPdf,
} from '@/services/pdfEngine';
import { desktopBridge } from '@/services/desktopBridge';

interface ThumbnailItemProps {
  pdfDoc: PDFDocumentProxy;
  pageNumber: number;
  isActive: boolean;
  onSelect: (page: number) => void;
}

const LazyThumbnail: React.FC<ThumbnailItemProps> = ({
  pdfDoc,
  pageNumber,
  isActive,
  onSelect,
}) => {
  const containerRef = useRef<HTMLButtonElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [rendered, setRendered] = useState(false);

  useEffect(() => {
    setRendered(false);
  }, [pdfDoc, pageNumber]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || rendered) return;

    let cancelled = false;
    const observer = new IntersectionObserver(
      (entries) => {
        if (!entries[0]?.isIntersecting) return;
        observer.disconnect();
        (async () => {
          try {
            const page = await pdfDoc.getPage(pageNumber);
            if (cancelled) return;
            const viewport = page.getViewport({ scale: 0.24 });
            const canvas = canvasRef.current;
            if (!canvas) return;
            canvas.width = Math.ceil(viewport.width);
            canvas.height = Math.ceil(viewport.height);
            const ctx = canvas.getContext('2d');
            if (!ctx) return;
            ctx.fillStyle = '#ffffff';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise;
            if (!cancelled) setRendered(true);
          } catch {
            // Silently ignore canceled page render
          }
        })();
      },
      { rootMargin: '220px 0px' }
    );
    observer.observe(el);

    return () => {
      cancelled = true;
      observer.disconnect();
    };
  }, [pdfDoc, pageNumber, rendered]);

  return (
    <button
      ref={containerRef}
      type="button"
      onClick={() => onSelect(pageNumber)}
      className={`w-full group flex flex-col items-center gap-1.5 p-2 rounded-xl transition-all cursor-pointer border ${
        isActive
          ? 'bg-sky-500/15 border-sky-500 shadow-sm ring-1 ring-sky-500/40'
          : 'bg-slate-200/40 dark:bg-slate-800/50 border-transparent hover:border-slate-300 dark:hover:border-slate-600'
      }`}
    >
      <div className="w-full min-h-[112px] bg-white rounded-md overflow-hidden shadow-sm flex items-center justify-center border border-slate-200/80 dark:border-slate-700/70">
        <canvas
          ref={canvasRef}
          className={`max-w-full h-auto block transition-opacity duration-200 ${
            rendered ? 'opacity-100' : 'opacity-20'
          }`}
        />
      </div>
      <span
        className={`text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full ${
          isActive
            ? 'bg-sky-500 text-white'
            : 'text-slate-600 dark:text-slate-300 group-hover:text-sky-600 dark:group-hover:text-sky-300'
        }`}
      >
        {pageNumber}
      </span>
    </button>
  );
};

interface PdfReaderViewProps {
  doc: LoadedPdfDoc | null;
  printers: PrinterDevice[];
  selectedPrinter: string;
  onSelectPrinter: (name: string) => void;
  presets: PrintPreset[];
  onDeleteCustomPreset: (id: string) => void;
  onOpenBasicPrint: (currentPage: number) => void;
  onOpenAddPreset: () => void;
  onTriggerQuickPrint: (preset: PrintPreset, currentPage: number) => void;
  onLoadFile: (file: File) => void;
  onLoadSampleDoc: () => void;
  onOpenTool: (tool: ToolId) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, desc?: string) => void;
  isDark: boolean;
}

const ACCENT_STYLES: Record<PrintPreset['accent'], string> = {
  sky: 'bg-sky-500/12 hover:bg-sky-500/22 text-sky-700 dark:text-sky-300 border-sky-500/35',
  emerald: 'bg-emerald-500/12 hover:bg-emerald-500/22 text-emerald-700 dark:text-emerald-300 border-emerald-500/35',
  indigo: 'bg-indigo-500/12 hover:bg-indigo-500/22 text-indigo-700 dark:text-indigo-300 border-indigo-500/35',
  amber: 'bg-amber-500/12 hover:bg-amber-500/22 text-amber-700 dark:text-amber-300 border-amber-500/35',
  rose: 'bg-rose-500/12 hover:bg-rose-500/22 text-rose-700 dark:text-rose-300 border-rose-500/35',
  cyan: 'bg-cyan-500/12 hover:bg-cyan-500/22 text-cyan-700 dark:text-cyan-300 border-cyan-500/35',
};

export const PdfReaderView: React.FC<PdfReaderViewProps> = ({
  doc,
  printers,
  selectedPrinter,
  onSelectPrinter,
  presets,
  onDeleteCustomPreset,
  onOpenBasicPrint,
  onOpenAddPreset,
  onTriggerQuickPrint,
  onLoadFile,
  onLoadSampleDoc,
  onOpenTool,
  onNotify,
  isDark,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const viewerScrollRef = useRef<HTMLDivElement>(null);
  const mainCanvasRef = useRef<HTMLCanvasElement>(null);
  const activeRenderTaskRef = useRef<{ cancel: () => void } | null>(null);

  const [pdfProxy, setPdfProxy] = useState<PDFDocumentProxy | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState('1');
  const [zoom, setZoom] = useState(1.15);
  const [viewRotation, setViewRotation] = useState(0);
  const [showThumbnails, setShowThumbnails] = useState(true);
  const [loadingDoc, setLoadingDoc] = useState(false);
  const [renderingPage, setRenderingPage] = useState(false);
  const [exportingBooklet, setExportingBooklet] = useState(false);

  // Load PDF proxy whenever active doc changes
  useEffect(() => {
    let active = true;
    let instance: PDFDocumentProxy | null = null;

    if (!doc) {
      setPdfProxy(null);
      setPageCount(0);
      setCurrentPage(1);
      setPageInput('1');
      return;
    }

    setLoadingDoc(true);
    (async () => {
      try {
        instance = await loadPdfJsDocument(doc.bytes);
        if (!active) {
          await instance.destroy();
          return;
        }
        setPdfProxy((prev) => {
          prev?.destroy().catch(() => {});
          return instance;
        });
        setPageCount(instance.numPages);
        setCurrentPage(1);
        setPageInput('1');
        setViewRotation(0);
      } catch (err) {
        if (active) {
          onNotify(
            'error',
            'تعذر فتح ملف PDF',
            err instanceof Error ? err.message : 'الملف قد يكون تالفاً أو محمياً بكلمة مرور.'
          );
        }
      } finally {
        if (active) setLoadingDoc(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [doc?.id]);

  // Render active page on high-DPI canvas
  const renderActivePage = useCallback(async () => {
    if (!pdfProxy || !mainCanvasRef.current) return;
    if (activeRenderTaskRef.current) {
      try {
        activeRenderTaskRef.current.cancel();
      } catch {
        // ignore
      }
    }

    setRenderingPage(true);
    try {
      const page = await pdfProxy.getPage(currentPage);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const baseViewport = page.getViewport({ scale: zoom, rotation: viewRotation });
      const canvas = mainCanvasRef.current;
      if (!canvas) return;
      canvas.width = Math.ceil(baseViewport.width * dpr);
      canvas.height = Math.ceil(baseViewport.height * dpr);
      canvas.style.width = `${Math.ceil(baseViewport.width)}px`;
      canvas.style.height = `${Math.ceil(baseViewport.height)}px`;

      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, baseViewport.width, baseViewport.height);

      const renderTask = page.render({ canvasContext: ctx, viewport: baseViewport, canvas } as Parameters<typeof page.render>[0]);
      activeRenderTaskRef.current = renderTask;
      await renderTask.promise;
    } catch (err: unknown) {
      if ((err as { name?: string })?.name !== 'RenderingCancelledException') {
        console.error(err);
      }
    } finally {
      setRenderingPage(false);
    }
  }, [pdfProxy, currentPage, zoom, viewRotation]);

  useEffect(() => {
    renderActivePage();
  }, [renderActivePage]);

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        !doc ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (e.key === 'ArrowLeft') {
        setCurrentPage((p) => Math.min(pageCount, p + 1));
      } else if (e.key === 'ArrowRight') {
        setCurrentPage((p) => Math.max(1, p - 1));
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'p') {
        e.preventDefault();
        onOpenBasicPrint(currentPage);
      } else if (e.key === '+' || e.key === '=') {
        setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)));
      } else if (e.key === '-') {
        setZoom((z) => Math.max(0.45, +(z - 0.15).toFixed(2)));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, pageCount, currentPage, onOpenBasicPrint]);

  const handleFitWidth = async () => {
    if (!pdfProxy || !viewerScrollRef.current) return;
    try {
      const page = await pdfProxy.getPage(currentPage);
      const vp = page.getViewport({ scale: 1, rotation: viewRotation });
      const availableW = Math.max(320, viewerScrollRef.current.clientWidth - 72);
      setZoom(Math.min(2.4, Math.max(0.5, +(availableW / vp.width).toFixed(2))));
    } catch {
      setZoom(1.15);
    }
  };

  const handleJumpPage = () => {
    const num = parseInt(pageInput, 10);
    if (Number.isFinite(num) && num >= 1 && num <= pageCount) {
      setCurrentPage(num);
    } else {
      setPageInput(String(currentPage));
    }
  };

  const handleSaveBookletCopy = async () => {
    if (!doc) return;
    setExportingBooklet(true);
    try {
      const bytes = await generateImposedPdf(doc.bytes, {
        mode: 'booklet',
        pagesPerSheet: 2,
        paperSize: 'A4',
      });
      const saved = await desktopBridge.saveExportedFile(bytes, 'pdf', 'ملف PDF', '_Booklet');
      if (saved.ok && !saved.canceled) {
        onNotify('success', `تم حفظ نسخة البوكليت: ${saved.fileName}`, 'الملف مرتب وجاهز للطي والطباعة على الوجهين.');
      }
    } catch (err) {
      onNotify('error', 'فشل إنشاء ملف البوكليت', err instanceof Error ? err.message : undefined);
    } finally {
      setExportingBooklet(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onLoadFile(file);
          e.target.value = '';
        }}
      />

      {/* Top Reader Action & Printer Bar */}
      <div className="shrink-0 bg-white dark:bg-[#0f172a] border-b border-slate-200 dark:border-slate-800 px-3 lg:px-5 py-2.5 flex flex-col gap-2.5 shadow-sm z-20">
        {/* Row 1: File, Navigation, Zoom, Basic Print */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold transition-all cursor-pointer shadow-sm"
            >
              <FileUp className="w-3.5 h-3.5" />
              <span>فتح ملف PDF</span>
            </button>

            <button
              type="button"
              onClick={() => setShowThumbnails((s) => !s)}
              className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-bold border transition-all cursor-pointer ${
                showThumbnails
                  ? 'bg-slate-900 dark:bg-slate-700 text-white border-slate-700'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title="إظهار / إخفاء شريط المصغرات"
            >
              <PanelRight className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">المصغرات</span>
            </button>

            {doc && (
              <div className="hidden md:flex items-center gap-2 px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-xs max-w-[260px]">
                <FileText className="w-3.5 h-3.5 text-sky-500 shrink-0" />
                <span className="font-bold text-slate-800 dark:text-slate-200 truncate" title={doc.name}>
                  {doc.name}
                </span>
                <span className="text-[10.5px] text-slate-500 dark:text-slate-400 shrink-0 tabular-nums">
                  ({formatBytes(doc.size)})
                </span>
              </div>
            )}
          </div>

          {/* Center Page & Zoom Controls */}
          {doc && pageCount > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {/* Page Navigation */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  disabled={currentPage <= 1}
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                  title="الصفحة السابقة"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <input
                  type="text"
                  value={pageInput}
                  onChange={(e) => setPageInput(e.target.value.replace(/[^\d]/g, ''))}
                  onBlur={handleJumpPage}
                  onKeyDown={(e) => e.key === 'Enter' && handleJumpPage()}
                  className="w-10 text-center text-xs font-extrabold tabular-nums bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-600 rounded px-1 py-0.5 text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                />
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400 px-1 tabular-nums">
                  / {pageCount}
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
                  disabled={currentPage >= pageCount}
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 disabled:opacity-30 cursor-pointer"
                  title="الصفحة التالية"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Zoom Controls */}
              <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1">
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.max(0.45, +(z - 0.15).toFixed(2)))}
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  title="تصغير"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <span className="w-11 text-center text-xs font-extrabold tabular-nums text-slate-800 dark:text-slate-200">
                  {Math.round(zoom * 100)}%
                </span>
                <button
                  type="button"
                  onClick={() => setZoom((z) => Math.min(2.6, +(z + 0.15).toFixed(2)))}
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  title="تكبير"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={handleFitWidth}
                  className="p-1 rounded hover:bg-white dark:hover:bg-slate-700 cursor-pointer"
                  title="ملاءمة عرض الصفحة"
                >
                  <Maximize2 className="w-3.5 h-3.5" />
                </button>
              </div>

              {/* Rotate View */}
              <button
                type="button"
                onClick={() => setViewRotation((r) => (r + 90) % 360)}
                className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
                title="تدوير زاوية العرض 90°"
              >
                <RotateCw className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Right side (left in RTL): Printer Selector + Basic Print Button */}
          <div className="flex items-center gap-2">
            <div className="hidden xl:flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1">
              <Printer className="w-3.5 h-3.5 text-sky-500 shrink-0" />
              <select
                value={selectedPrinter}
                onChange={(e) => onSelectPrinter(e.target.value)}
                className="bg-transparent text-xs font-bold text-slate-800 dark:text-slate-200 focus:outline-none max-w-[200px] cursor-pointer"
                title="الطابعات المثبتة على نظام ويندوز"
              >
                {printers.map((p) => (
                  <option
                    key={p.name}
                    value={p.name}
                    className="bg-white dark:bg-slate-900 text-slate-900 dark:text-white"
                  >
                    {p.displayName || p.name}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => {
                if (!doc) {
                  onNotify('warning', 'افتح ملف PDF أولاً', 'قم بسحب وإفلات ملف PDF أو فتح المستند التجريبي للبدء بالطباعة.');
                  return;
                }
                onOpenBasicPrint(currentPage);
              }}
              className="flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-gradient-to-l from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold transition-all shadow-sm cursor-pointer"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              <span>طباعة (الإعدادات الأساسية)</span>
            </button>
          </div>
        </div>

        {/* Row 2: Quick One-Click Print Presets Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-extrabold text-slate-500 dark:text-slate-400 flex items-center gap-1 ml-1">
              <Printer className="w-3.5 h-3.5 text-sky-500" />
              أوامر الطباعة السريعة:
            </span>

            {presets.map((preset) => (
              <div key={preset.id} className="relative group inline-flex items-center">
                <button
                  type="button"
                  onClick={() => {
                    if (!doc) {
                      onNotify('warning', 'افتح ملف PDF أولاً', 'اختر ملف PDF لتنفيذ أمر الطباعة السريعة.');
                      return;
                    }
                    onTriggerQuickPrint(preset, currentPage);
                  }}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-bold border transition-all cursor-pointer ${ACCENT_STYLES[preset.accent]}`}
                  title={preset.subtitle}
                >
                  {preset.isBooklet ? (
                    <BookOpen className="w-3.5 h-3.5" />
                  ) : preset.pagesPerSheet >= 2 ? (
                    <Grid2x2 className="w-3.5 h-3.5" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{preset.label}</span>
                </button>
                {!preset.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => onDeleteCustomPreset(preset.id)}
                    className="mr-0.5 p-1 rounded-md text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition-colors cursor-pointer"
                    title="حذف زر الطباعة المخصص"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}

            <button
              type="button"
              onClick={onOpenAddPreset}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[11.5px] font-extrabold border border-dashed border-sky-500/60 text-sky-600 dark:text-sky-300 hover:bg-sky-500/10 transition-all cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>إضافة زر طباعة مخصص</span>
            </button>
          </div>

          {doc && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleSaveBookletCopy}
                disabled={exportingBooklet}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 cursor-pointer disabled:opacity-50"
                title="تصدير نسخة مرتبة كبوكليت جاهزة للطباعة لاحقاً"
              >
                {exportingBooklet ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                <span>حفظ كبوكليت PDF</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content Split: Thumbnails Sidebar + PDF Canvas */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Thumbnails Sidebar */}
        {doc && showThumbnails && pdfProxy && (
          <aside className="w-44 sm:w-48 shrink-0 bg-slate-50 dark:bg-[#0d1424] border-l border-slate-200 dark:border-slate-800 flex flex-col min-h-0">
            <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-400">
              <span>مصغرات الصفحات</span>
              <span className="tabular-nums text-sky-600 dark:text-sky-400">{pageCount} صفحة</span>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
              {Array.from({ length: pageCount }, (_, i) => i + 1).map((pageNum) => (
                <LazyThumbnail
                  key={`${doc.id}-${pageNum}`}
                  pdfDoc={pdfProxy}
                  pageNumber={pageNum}
                  isActive={currentPage === pageNum}
                  onSelect={(p) => setCurrentPage(p)}
                />
              ))}
            </div>
          </aside>
        )}

        {/* Active PDF Viewport */}
        <div
          ref={viewerScrollRef}
          className={`flex-1 overflow-auto relative ${
            isDark ? 'studio-grid-dark' : 'studio-grid-light'
          }`}
        >
          {!doc ? (
            <div className="min-h-full flex items-center justify-center p-6">
              <div className="max-w-xl w-full rounded-2xl bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-700/80 shadow-xl p-8 text-center">
                <div className="w-16 h-16 mx-auto mb-5 rounded-2xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center">
                  <FileUp className="w-8 h-8 text-sky-500" />
                </div>
                <h2 className="text-xl font-black text-slate-900 dark:text-white mb-2">
                  افتح مستند PDF للقراءة والطباعة الفورية
                </h2>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-6">
                  اسحب وأفلت أي ملف PDF مباشرة داخل هذه النافذة، أو اختر ملفاً من جهازك. يدعم المحرك
                  الملفات الكبيرة (+100 صفحة) بسرعة فائقة مع شريط مصغرات وأوامر طباعة سريعة.
                </p>

                <div className="flex flex-wrap items-center justify-center gap-3 mb-6">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-sm font-extrabold shadow-lg shadow-sky-900/25 cursor-pointer"
                  >
                    <FileUp className="w-4 h-4" />
                    <span>اختيار ملف PDF من الجهاز</span>
                  </button>

                  <button
                    type="button"
                    onClick={onLoadSampleDoc}
                    className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border border-slate-300 dark:border-slate-600 text-sm font-bold cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-500" />
                    <span>تجربة مستند نموذجي (8 صفحات)</span>
                  </button>
                </div>

                <div className="pt-5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-center gap-2 text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-semibold ml-1">
                    أدوات سريعة:
                  </span>
                  {(
                    [
                      ['merge', 'دمج PDF'],
                      ['split', 'تقسيم واستخراج'],
                      ['img2pdf', 'صور إلى PDF'],
                      ['organize', 'تدوير وترقيم'],
                    ] as Array<[ToolId, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onOpenTool(id)}
                      className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300 text-slate-700 dark:text-slate-300 font-bold border border-slate-200 dark:border-slate-700 cursor-pointer transition-colors"
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : loadingDoc ? (
            <div className="min-h-full flex flex-col items-center justify-center gap-3 p-10">
              <Loader2 className="w-10 h-10 text-sky-500 animate-spin" />
              <p className="text-sm font-bold text-slate-700 dark:text-slate-300">
                جاري تحميل المستند وبناء شريط المصغرات...
              </p>
            </div>
          ) : (
            <div className="min-h-full flex flex-col items-center py-6 px-4">
              <div className="relative rounded-md shadow-2xl shadow-slate-950/35 ring-1 ring-slate-300 dark:ring-slate-700 bg-white overflow-hidden">
                <canvas ref={mainCanvasRef} className="block max-w-full h-auto" />
                {renderingPage && (
                  <div className="absolute top-3 left-3 bg-slate-900/80 text-white px-2.5 py-1 rounded-full text-[11px] font-bold flex items-center gap-1.5 backdrop-blur-sm">
                    <Loader2 className="w-3 h-3 animate-spin text-sky-400" />
                    <span>تحديث العرض...</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
