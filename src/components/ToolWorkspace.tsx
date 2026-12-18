import React, { useState, useRef, useEffect } from 'react';
import {
  ArrowRight,
  Layers,
  Scissors,
  Image as ImageIcon,
  FileImage,
  Wand2,
  BookOpen,
  UploadCloud,
  Trash2,
  GripVertical,
  ArrowUp,
  ArrowDown,
  RotateCw,
  RotateCcw,
  Loader2,
  CheckCircle2,
  Eye,
  Download,
  Undo2,
  Stamp,
  Hash,
} from 'lucide-react';
import { LoadedPdfDoc, PaperSizeId, ToolId } from '@/types/studio';
import {
  ImageInputItem,
  OrganizePageSpec,
  applyOrganizeChanges,
  cloneBytes,
  exportPdfToImagesZip,
  extractPdfPages,
  formatBytes,
  generateImposedPdf,
  getPdfPageCount,
  imagesToPdf,
  loadPdfJsDocument,
  mergePdfFiles,
  parsePageRange,
  splitPdfToZip,
} from '@/services/pdfEngine';
import { desktopBridge } from '@/services/desktopBridge';

interface ToolWorkspaceProps {
  toolId: ToolId;
  onBack: () => void;
  activeDoc: LoadedPdfDoc | null;
  onOpenResultInReader: (bytes: Uint8Array, name: string) => void;
  onNotify: (
    type: 'success' | 'info' | 'warning' | 'error',
    title: string,
    desc?: string,
    actionLabel?: string,
    onAction?: () => void
  ) => void;
}

interface MergeItem {
  id: string;
  name: string;
  bytes: Uint8Array;
  size: number;
  pageCount: number;
}

const TOOL_META: Record<ToolId, { title: string; desc: string; icon: React.ReactNode }> = {
  merge: {
    title: 'دمج ملفات PDF (Merge)',
    desc: 'اجمع عدة ملفات PDF في مستند واحد مرتب مع دعم إعادة الترتيب بالسحب والإفلات.',
    icon: <Layers className="w-5 h-5 text-sky-400" />,
  },
  split: {
    title: 'تقسيم واستخراج الصفحات (Split & Extract)',
    desc: 'استخرج نطاقاً محدداً من الصفحات في ملف جديد أو قسّم المستند إلى ملفات منفصلة داخل أرشيف ZIP.',
    icon: <Scissors className="w-5 h-5 text-emerald-400" />,
  },
  img2pdf: {
    title: 'تحويل الصور إلى PDF (JPG / PNG)',
    desc: 'حوّل صورك إلى ملف PDF احترافي بمقاسات قياسية (A4, A3, A5) وتحكم بالهوامش والاتجاه.',
    icon: <ImageIcon className="w-5 h-5 text-amber-400" />,
  },
  pdf2img: {
    title: 'تصدير صفحات PDF إلى صور عالية الدقة',
    desc: 'حوّل صفحات أي مستند PDF إلى صور PNG أو JPG فائقة الدقة (حتى 300 DPI) جاهزة للطباعة أو المشاركة.',
    icon: <FileImage className="w-5 h-5 text-rose-400" />,
  },
  organize: {
    title: 'تنظيم وتدوير وحذف الصفحات وترقيمها والعلامة المائية',
    desc: 'عدّل كل صفحة بحرية وأضف ترقيماً تلقائياً وعلامة مائية عربية/إنجليزية واضحة تماماً.',
    icon: <Wand2 className="w-5 h-5 text-indigo-400" />,
  },
  booklet: {
    title: 'تجهيز البوكليت وتجميع الصفحات (Booklet / N-Up)',
    desc: 'رتّب الصفحات تلقائياً للطباعة كبوكليت (ملازم قابلة للطي) أو 2 / 4 / 6 ورقات في صفحة واحدة.',
    icon: <BookOpen className="w-5 h-5 text-cyan-400" />,
  },
};

export const ToolWorkspace: React.FC<ToolWorkspaceProps> = ({
  toolId,
  onBack,
  activeDoc,
  onOpenResultInReader,
  onNotify,
}) => {
  const meta = TOOL_META[toolId];
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [lastResult, setLastResult] = useState<{ bytes: Uint8Array; name: string } | null>(null);

  // Merge state
  const [mergeList, setMergeList] = useState<MergeItem[]>([]);
  const [dragMergeIdx, setDragMergeIdx] = useState<number | null>(null);

  // Single-PDF source state (shared for split, pdf2img, organize, booklet)
  const [srcDoc, setSrcDoc] = useState<MergeItem | null>(
    activeDoc
      ? {
          id: activeDoc.id,
          name: activeDoc.name,
          bytes: activeDoc.bytes,
          size: activeDoc.size,
          pageCount: activeDoc.pageCount,
        }
      : null
  );

  // Split state
  const [splitRange, setSplitRange] = useState('1');
  const [splitMode, setSplitMode] = useState<'extract' | 'zip'>('extract');

  // Images -> PDF state
  const [images, setImages] = useState<Array<ImageInputItem & { id: string }>>([]);
  const [imgPaperSize, setImgPaperSize] = useState<PaperSizeId>('A4');
  const [imgOrientation, setImgOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [imgMargin, setImgMargin] = useState<number>(20);
  const [imgFit, setImgFit] = useState<'contain' | 'cover'>('contain');

  // PDF -> Images state
  const [exportDpi, setExportDpi] = useState<150 | 220 | 300>(220);
  const [exportFormat, setExportFormat] = useState<'png' | 'jpg'>('png');
  const [exportRange, setExportRange] = useState('all');

  // Organize / Rotate / Watermark / Page Numbering state
  const [orgPages, setOrgPages] = useState<OrganizePageSpec[]>([]);
  const [orgThumbs, setOrgThumbs] = useState<Record<number, string>>({});
  const [numEnabled, setNumEnabled] = useState(false);
  const [numStart, setNumStart] = useState(1);
  const [numPos, setNumPos] = useState<'bottom-center' | 'bottom-right' | 'bottom-left'>('bottom-center');
  const [numFormat, setNumFormat] = useState<'simple' | 'ofTotal'>('ofTotal');
  const [numColor, setNumColor] = useState('#0f172a');
  const [numSize, setNumSize] = useState(12);

  const [wmEnabled, setWmEnabled] = useState(false);
  const [wmText, setWmText] = useState('ALG - PDF STUDIO • نسخة أصلية');
  const [wmOpacity, setWmOpacity] = useState(0.18);
  const [wmSize, setWmSize] = useState(38);
  const [wmColor, setWmColor] = useState('#0284c7');
  const [wmAngle, setWmAngle] = useState(-35);

  // Booklet / N-up state
  const [imposeMode, setImposeMode] = useState<'booklet' | 'nup'>('booklet');
  const [imposePerSheet, setImposePerSheet] = useState<2 | 4 | 6>(2);
  const [imposePaper, setImposePaper] = useState<PaperSizeId>('A4');

  // Sync activeDoc into merge/split when switching tools
  useEffect(() => {
    if (srcDoc) {
      setSplitRange(srcDoc.pageCount > 1 ? `1-${Math.min(3, srcDoc.pageCount)}` : '1');
      setOrgPages(
        Array.from({ length: srcDoc.pageCount }, (_, i) => ({
          originalIndex: i,
          rotation: 0,
          deleted: false,
        }))
      );
      if (toolId === 'organize') {
        renderQuickThumbs(srcDoc.bytes, Math.min(srcDoc.pageCount, 36));
      }
    }
  }, [srcDoc?.id, toolId]);

  const renderQuickThumbs = async (bytes: Uint8Array, limit: number) => {
    try {
      const pdfDoc = await loadPdfJsDocument(bytes);
      const thumbs: Record<number, string> = {};
      const count = Math.min(pdfDoc.numPages, limit);
      for (let i = 1; i <= count; i++) {
        const page = await pdfDoc.getPage(i);
        const vp = page.getViewport({ scale: 0.24 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.ceil(vp.width);
        canvas.height = Math.ceil(vp.height);
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas } as Parameters<typeof page.render>[0]).promise;
        thumbs[i - 1] = canvas.toDataURL('image/jpeg', 0.72);
      }
      setOrgThumbs(thumbs);
      await pdfDoc.destroy();
    } catch {
      // Non-fatal fallback
    }
  };

  const handleAddPdfFiles = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter(
      (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
    );
    if (arr.length === 0) {
      onNotify('warning', 'يرجى اختيار ملفات بصيغة PDF فقط');
      return;
    }

    if (toolId === 'merge') {
      const newItems: MergeItem[] = [];
      for (const f of arr) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const count = await getPdfPageCount(bytes);
        newItems.push({
          id: `${Date.now()}-${Math.random()}`,
          name: f.name,
          bytes,
          size: f.size,
          pageCount: count,
        });
      }
      setMergeList((prev) => [...prev, ...newItems]);
      setLastResult(null);
    } else {
      const f = arr[0];
      const bytes = new Uint8Array(await f.arrayBuffer());
      const count = await getPdfPageCount(bytes);
      setSrcDoc({
        id: `${Date.now()}-${Math.random()}`,
        name: f.name,
        bytes,
        size: f.size,
        pageCount: count,
      });
      setLastResult(null);
    }
  };

  const handleAddImages = async (files: FileList | File[]) => {
    const arr = Array.from(files).filter((f) => f.type.startsWith('image/'));
    if (arr.length === 0) {
      onNotify('warning', 'يرجى اختيار صور بصيغة JPG أو PNG');
      return;
    }
    const items: Array<ImageInputItem & { id: string }> = [];
    for (const f of arr) {
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result as string);
        reader.readAsDataURL(f);
      });
      items.push({
        id: `${Date.now()}-${Math.random()}`,
        name: f.name,
        mimeType: f.type,
        dataUrl,
      });
    }
    setImages((prev) => [...prev, ...items]);
    setLastResult(null);
  };

  const moveMergeItem = (index: number, delta: number) => {
    setMergeList((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const handleDropMergeRow = (targetIdx: number) => {
    if (dragMergeIdx === null || dragMergeIdx === targetIdx) {
      setDragMergeIdx(null);
      return;
    }
    setMergeList((prev) => {
      const next = [...prev];
      const [moved] = next.splice(dragMergeIdx, 1);
      next.splice(targetIdx, 0, moved);
      return next;
    });
    setDragMergeIdx(null);
  };

  const handleExecute = async () => {
    setProcessing(true);
    setProgressText('جاري المعالجة محلياً بدون إنترنت...');
    try {
      if (toolId === 'merge') {
        if (mergeList.length < 2) {
          onNotify('warning', 'أضف ملفين على الأقل للدمج');
          return;
        }
        const bytes = await mergePdfFiles(mergeList.map((m) => m.bytes));
        const saved = await desktopBridge.saveExportedFile(bytes, 'pdf', 'ملف PDF');
        if (saved.ok && !saved.canceled) {
          setLastResult({ bytes, name: saved.fileName });
          onNotify(
            'success',
            `تم الدمج والحفظ باسم ${saved.fileName}`,
            `تم دمج ${mergeList.length} ملفات بنجاح.`,
            'فتح في القارئ',
            () => onOpenResultInReader(cloneBytes(bytes), saved.fileName)
          );
        }
      } else if (toolId === 'split') {
        if (!srcDoc) {
          onNotify('warning', 'اختر ملف PDF أولاً');
          return;
        }
        const indices = parsePageRange(splitRange, srcDoc.pageCount);
        if (indices.length === 0) {
          onNotify('warning', 'نطاق الصفحات غير صالح', `أدخل أرقاماً بين 1 و ${srcDoc.pageCount}`);
          return;
        }
        if (splitMode === 'extract') {
          const bytes = await extractPdfPages(srcDoc.bytes, indices);
          const saved = await desktopBridge.saveExportedFile(bytes, 'pdf', 'ملف PDF');
          if (saved.ok && !saved.canceled) {
            setLastResult({ bytes, name: saved.fileName });
            onNotify(
              'success',
              `تم استخراج ${indices.length} صفحة وحفظها باسم ${saved.fileName}`,
              undefined,
              'فتح في القارئ',
              () => onOpenResultInReader(cloneBytes(bytes), saved.fileName)
            );
          }
        } else {
          const zipBytes = await splitPdfToZip(srcDoc.bytes, indices);
          const saved = await desktopBridge.saveExportedFile(zipBytes, 'zip', 'أرشيف ZIP', '_Split');
          if (saved.ok && !saved.canceled) {
            onNotify('success', `تم تقسيم الملف وحفظ الأرشيف ${saved.fileName}`, `${indices.length} ملف PDF منفصل.`);
          }
        }
      } else if (toolId === 'img2pdf') {
        if (images.length === 0) {
          onNotify('warning', 'أضف صورة واحدة على الأقل للتحويل');
          return;
        }
        const bytes = await imagesToPdf(images, {
          paperSize: imgPaperSize,
          orientation: imgOrientation,
          marginPt: imgMargin,
          fitMode: imgFit,
        });
        const saved = await desktopBridge.saveExportedFile(bytes, 'pdf', 'ملف PDF');
        if (saved.ok && !saved.canceled) {
          setLastResult({ bytes, name: saved.fileName });
          onNotify(
            'success',
            `تم التحويل والحفظ باسم ${saved.fileName}`,
            `${images.length} صورة بمقاس ${imgPaperSize}.`,
            'فتح في القارئ',
            () => onOpenResultInReader(cloneBytes(bytes), saved.fileName)
          );
        }
      } else if (toolId === 'pdf2img') {
        if (!srcDoc) {
          onNotify('warning', 'اختر ملف PDF أولاً');
          return;
        }
        const indices =
          exportRange.trim() === '' || exportRange.trim().toLowerCase() === 'all'
            ? Array.from({ length: srcDoc.pageCount }, (_, i) => i)
            : parsePageRange(exportRange, srcDoc.pageCount);
        if (indices.length === 0) {
          onNotify('warning', 'نطاق الصفحات غير صالح');
          return;
        }
        const zipBytes = await exportPdfToImagesZip(srcDoc.bytes, {
          pageIndices: indices,
          dpi: exportDpi,
          format: exportFormat,
          onProgress: (done, total) => setProgressText(`جاري تحويل الصفحة ${done} من ${total}...`),
        });
        const saved = await desktopBridge.saveExportedFile(zipBytes, 'zip', 'أرشيف ZIP', '_Images');
        if (saved.ok && !saved.canceled) {
          onNotify(
            'success',
            `تم تصدير الصور باسم ${saved.fileName}`,
            `${indices.length} صورة بدقة ${exportDpi} DPI (${exportFormat.toUpperCase()}).`
          );
        }
      } else if (toolId === 'organize') {
        if (!srcDoc) {
          onNotify('warning', 'اختر ملف PDF أولاً');
          return;
        }
        const bytes = await applyOrganizeChanges(
          srcDoc.bytes,
          orgPages,
          {
            enabled: numEnabled,
            startNumber: numStart,
            position: numPos,
            format: numFormat,
            color: numColor,
            fontSize: numSize,
          },
          {
            enabled: wmEnabled,
            text: wmText,
            opacity: wmOpacity,
            fontSize: wmSize,
            color: wmColor,
            rotateDeg: wmAngle,
          }
        );
        const saved = await desktopBridge.saveExportedFile(bytes, 'pdf', 'ملف PDF');
        if (saved.ok && !saved.canceled) {
          setLastResult({ bytes, name: saved.fileName });
          onNotify(
            'success',
            `تم تطبيق التعديلات وحفظ ${saved.fileName}`,
            'تم حفظ الصفحات والترقيم والعلامة المائية بنجاح.',
            'فتح في القارئ',
            () => onOpenResultInReader(cloneBytes(bytes), saved.fileName)
          );
        }
      } else if (toolId === 'booklet') {
        if (!srcDoc) {
          onNotify('warning', 'اختر ملف PDF أولاً');
          return;
        }
        const bytes = await generateImposedPdf(srcDoc.bytes, {
          mode: imposeMode,
          pagesPerSheet: imposeMode === 'booklet' ? 2 : imposePerSheet,
          paperSize: imposePaper,
        });
        const suffix = imposeMode === 'booklet' ? '_Booklet' : `_${imposePerSheet}Up`;
        const saved = await desktopBridge.saveExportedFile(bytes, 'pdf', 'ملف PDF', suffix);
        if (saved.ok && !saved.canceled) {
          setLastResult({ bytes, name: saved.fileName });
          onNotify(
            'success',
            `تم التجهيز والحفظ باسم ${saved.fileName}`,
            'الملف جاهز الآن للطباعة المباشرة.',
            'فتح في القارئ',
            () => onOpenResultInReader(cloneBytes(bytes), saved.fileName)
          );
        }
      }
    } catch (err) {
      onNotify(
        'error',
        'حدث خطأ أثناء المعالجة',
        err instanceof Error ? err.message : 'تحقق من سلامة الملف وحاول مجدداً.'
      );
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  return (
    <div className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
      {/* Hidden shared file input */}
      <input
        ref={fileInputRef}
        type="file"
        multiple={toolId === 'merge' || toolId === 'img2pdf'}
        accept={toolId === 'img2pdf' ? 'image/jpeg,image/png,image/webp' : 'application/pdf,.pdf'}
        className="hidden"
        onChange={(e) => {
          if (e.target.files) {
            if (toolId === 'img2pdf') handleAddImages(e.target.files);
            else handleAddPdfFiles(e.target.files);
          }
          e.target.value = '';
        }}
      />

      {/* Tool Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer transition-colors"
          >
            <ArrowRight className="w-4 h-4" />
            <span>العودة للأدوات</span>
          </button>
          <div className="h-8 w-px bg-slate-200 dark:bg-slate-800 hidden sm:block" />
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-700 flex items-center justify-center">
              {meta.icon}
            </div>
            <div>
              <h2 className="text-base font-black text-slate-900 dark:text-white">
                {meta.title}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">{meta.desc}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {lastResult && (
            <button
              type="button"
              onClick={() => onOpenResultInReader(cloneBytes(lastResult.bytes), lastResult.name)}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600/15 border border-emerald-500/40 text-emerald-700 dark:text-emerald-300 text-xs font-bold hover:bg-emerald-600/25 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
              <span>معاينة {lastResult.name}</span>
            </button>
          )}
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          if (e.dataTransfer.files.length) {
            if (toolId === 'img2pdf') handleAddImages(e.dataTransfer.files);
            else handleAddPdfFiles(e.dataTransfer.files);
          }
        }}
        onClick={() => fileInputRef.current?.click()}
        className="rounded-2xl border-2 border-dashed border-sky-500/40 hover:border-sky-400 bg-sky-500/[0.04] dark:bg-sky-500/[0.06] hover:bg-sky-500/[0.08] p-6 text-center cursor-pointer transition-all"
      >
        <UploadCloud className="w-9 h-9 text-sky-500 mx-auto mb-2" />
        <p className="text-sm font-extrabold text-slate-800 dark:text-slate-100">
          {toolId === 'merge'
            ? 'اسحب وأفلت عدة ملفات PDF هنا أو انقر للاختيار'
            : toolId === 'img2pdf'
            ? 'اسحب وأفلت صور JPG / PNG هنا أو انقر للاختيار'
            : srcDoc
            ? `الملف المختار: ${srcDoc.name} (${srcDoc.pageCount} صفحة) — انقر لتغييره`
            : 'اسحب وأفلت ملف PDF هنا أو انقر لاختيار ملف من جهازك'}
        </p>
        <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-1">
          يتم حفظ الملف الناتج تلقائياً بصيغة ALG-PDF-STUDIO_001.pdf بدون أي اتصال بالإنترنت
        </p>
      </div>

      {/* Tool-specific Workspace Body */}
      {toolId === 'merge' && (
        <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white">
              قائمة الملفات المطلوب دمجها ({mergeList.length})
            </h3>
            {mergeList.length > 0 && (
              <span className="text-xs font-bold text-sky-600 dark:text-sky-400 tabular-nums">
                إجمالي الصفحات: {mergeList.reduce((acc, m) => acc + m.pageCount, 0)} صفحة
              </span>
            )}
          </div>

          {mergeList.length === 0 ? (
            <p className="text-xs text-slate-500 py-8 text-center">
              لم تضف أي ملفات بعد. اسحب ملفين PDF أو أكثر لإعادة ترتيبهم بالسحب والإفلات ثم دمجهم.
            </p>
          ) : (
            <div className="space-y-2">
              {mergeList.map((item, idx) => (
                <div
                  key={item.id}
                  draggable
                  onDragStart={() => setDragMergeIdx(idx)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={() => handleDropMergeRow(idx)}
                  className={`flex items-center justify-between gap-3 p-3 rounded-xl border transition-all ${
                    dragMergeIdx === idx
                      ? 'bg-sky-500/15 border-sky-500 opacity-70'
                      : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700/80 hover:border-sky-500/40'
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <GripVertical className="w-4 h-4 text-slate-400 cursor-grab shrink-0" />
                    <span className="w-6 h-6 rounded-lg bg-sky-500/15 text-sky-600 dark:text-sky-300 text-xs font-black flex items-center justify-center tabular-nums shrink-0">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                        {item.name}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {item.pageCount} صفحة • {formatBytes(item.size)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveMergeItem(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveMergeItem(idx, 1)}
                      disabled={idx === mergeList.length - 1}
                      className="p-1.5 rounded-lg hover:bg-slate-200 dark:hover:bg-slate-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMergeList((prev) => prev.filter((x) => x.id !== item.id))}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {toolId === 'split' && srcDoc && (
        <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                نطاق الصفحات المطلوب استخراجها / تقسيمها (1 إلى {srcDoc.pageCount})
              </label>
              <input
                type="text"
                dir="ltr"
                value={splitRange}
                onChange={(e) => setSplitRange(e.target.value)}
                placeholder="مثال: 1-3, 5, 7"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                صيغة التصدير
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSplitMode('extract')}
                  className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    splitMode === 'extract'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ملف PDF واحد
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('zip')}
                  className={`py-2.5 rounded-xl text-xs font-bold border cursor-pointer ${
                    splitMode === 'zip'
                      ? 'bg-emerald-500/15 border-emerald-500 text-emerald-700 dark:text-emerald-300'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ملفات منفصلة (ZIP)
                </button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 pt-2">
            <span className="text-[11px] font-bold text-slate-500 ml-2 self-center">
              اختيار سريع:
            </span>
            <button
              type="button"
              onClick={() => setSplitRange(`1-${srcDoc.pageCount}`)}
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/15 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              الكل (1-{srcDoc.pageCount})
            </button>
            <button
              type="button"
              onClick={() =>
                setSplitRange(
                  Array.from({ length: srcDoc.pageCount }, (_, i) => i + 1)
                    .filter((n) => n % 2 === 1)
                    .join(', ')
                )
              }
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/15 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              الصفحات الفردية
            </button>
            <button
              type="button"
              onClick={() =>
                setSplitRange(
                  Array.from({ length: srcDoc.pageCount }, (_, i) => i + 1)
                    .filter((n) => n % 2 === 0)
                    .join(', ') || '1'
                )
              }
              className="px-2.5 py-1 rounded-lg text-[11px] font-bold bg-slate-100 dark:bg-slate-800 hover:bg-sky-500/15 text-slate-700 dark:text-slate-300 cursor-pointer"
            >
              الصفحات الزوجية
            </button>
          </div>
        </div>
      )}

      {toolId === 'img2pdf' && (
        <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                مقاس الصفحة
              </label>
              <select
                value={imgPaperSize}
                onChange={(e) => setImgPaperSize(e.target.value as PaperSizeId)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="A4">A4 قياسي</option>
                <option value="A3">A3 كبير</option>
                <option value="A5">A5 صغير</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                الاتجاه
              </label>
              <select
                value={imgOrientation}
                onChange={(e) => setImgOrientation(e.target.value as 'portrait' | 'landscape')}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="portrait">عمودي (Portrait)</option>
                <option value="landscape">أفقي (Landscape)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                الهوامش
              </label>
              <select
                value={imgMargin}
                onChange={(e) => setImgMargin(Number(e.target.value))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value={0}>بدون هوامش</option>
                <option value={20}>قياسي (20 pt)</option>
                <option value={42}>واسع (42 pt)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1">
                ملاءمة الصورة
              </label>
              <select
                value={imgFit}
                onChange={(e) => setImgFit(e.target.value as 'contain' | 'cover')}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="contain">احتواء كامل</option>
                <option value="cover">ملء الصفحة</option>
              </select>
            </div>
          </div>

          {images.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 pt-2">
              {images.map((img, i) => (
                <div
                  key={img.id}
                  className="relative group rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-900"
                >
                  <img src={img.dataUrl} alt={img.name} className="w-full h-28 object-cover" />
                  <div className="p-1.5 text-[10px] font-bold truncate text-slate-700 dark:text-slate-300">
                    {i + 1}. {img.name}
                  </div>
                  <button
                    type="button"
                    onClick={() => setImages((prev) => prev.filter((x) => x.id !== img.id))}
                    className="absolute top-1.5 left-1.5 p-1 rounded-md bg-rose-600 text-white opacity-90 hover:opacity-100 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {toolId === 'pdf2img' && srcDoc && (
        <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              دقة التصدير (Resolution)
            </label>
            <select
              value={exportDpi}
              onChange={(e) => setExportDpi(Number(e.target.value) as 150 | 220 | 300)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
            >
              <option value={150}>150 DPI — قياسي سريع</option>
              <option value={220}>220 DPI — جودة عالية</option>
              <option value={300}>300 DPI — دقة طباعة فائقة</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              صيغة الصور
            </label>
            <select
              value={exportFormat}
              onChange={(e) => setExportFormat(e.target.value as 'png' | 'jpg')}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
            >
              <option value="png">PNG (بدون فقد جودة)</option>
              <option value="jpg">JPG (حجم أصغر)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              الصفحات (all للكل أو مثل 1-4)
            </label>
            <input
              type="text"
              dir="ltr"
              value={exportRange}
              onChange={(e) => setExportRange(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
            />
          </div>
        </div>
      )}

      {toolId === 'organize' && srcDoc && (
        <div className="space-y-4">
          {/* Numbering & Watermark Options */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Page Numbering */}
            <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Hash className="w-4 h-4 text-sky-500" />
                  ترقيم الصفحات تلقائياً
                </span>
                <input
                  type="checkbox"
                  checked={numEnabled}
                  onChange={(e) => setNumEnabled(e.target.checked)}
                  className="w-4 h-4 accent-sky-600"
                />
              </label>
              {numEnabled && (
                <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      بداية الترقيم
                    </label>
                    <input
                      type="number"
                      min={1}
                      value={numStart}
                      onChange={(e) => setNumStart(Math.max(1, Number(e.target.value || 1)))}
                      className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      الموضع
                    </label>
                    <select
                      value={numPos}
                      onChange={(e) => setNumPos(e.target.value as typeof numPos)}
                      className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs font-bold"
                    >
                      <option value="bottom-center">أسفل الوسط</option>
                      <option value="bottom-right">أسفل اليمين</option>
                      <option value="bottom-left">أسفل اليسار</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-bold text-slate-500 mb-1">
                      التنسيق
                    </label>
                    <select
                      value={numFormat}
                      onChange={(e) => setNumFormat(e.target.value as typeof numFormat)}
                      className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs font-bold"
                    >
                      <option value="ofTotal">صفحة 1 من N</option>
                      <option value="simple">رقم فقط (1)</option>
                    </select>
                  </div>
                  <div className="flex items-end gap-2">
                    <div className="flex-1">
                      <label className="block text-[11px] font-bold text-slate-500 mb-1">
                        الحجم
                      </label>
                      <input
                        type="number"
                        min={8}
                        max={28}
                        value={numSize}
                        onChange={(e) => setNumSize(Number(e.target.value || 12))}
                        className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2 py-1.5 text-xs font-bold tabular-nums"
                      />
                    </div>
                    <input
                      type="color"
                      value={numColor}
                      onChange={(e) => setNumColor(e.target.value)}
                      className="w-9 h-8 rounded cursor-pointer border-0"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Watermark */}
            <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3">
              <label className="flex items-center justify-between cursor-pointer">
                <span className="flex items-center gap-2 text-sm font-extrabold text-slate-900 dark:text-white">
                  <Stamp className="w-4 h-4 text-indigo-500" />
                  إضافة علامة مائية (دعم كامل للعربية)
                </span>
                <input
                  type="checkbox"
                  checked={wmEnabled}
                  onChange={(e) => setWmEnabled(e.target.checked)}
                  className="w-4 h-4 accent-indigo-600"
                />
              </label>
              {wmEnabled && (
                <div className="space-y-2.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <input
                    type="text"
                    value={wmText}
                    onChange={(e) => setWmText(e.target.value)}
                    placeholder="اكتب نص العلامة المائية هنا..."
                    className="w-full rounded-lg bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold"
                  />
                  <div className="grid grid-cols-4 gap-2 items-center">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500">
                        الشفافية ({Math.round(wmOpacity * 100)}%)
                      </label>
                      <input
                        type="range"
                        min={0.08}
                        max={0.65}
                        step={0.02}
                        value={wmOpacity}
                        onChange={(e) => setWmOpacity(Number(e.target.value))}
                        className="w-full accent-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500">
                        الحجم ({wmSize})
                      </label>
                      <input
                        type="range"
                        min={18}
                        max={72}
                        value={wmSize}
                        onChange={(e) => setWmSize(Number(e.target.value))}
                        className="w-full accent-indigo-500"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-500">
                        الزاوية ({wmAngle}°)
                      </label>
                      <input
                        type="range"
                        min={-60}
                        max={60}
                        value={wmAngle}
                        onChange={(e) => setWmAngle(Number(e.target.value))}
                        className="w-full accent-indigo-500"
                      />
                    </div>
                    <div className="flex justify-end">
                      <input
                        type="color"
                        value={wmColor}
                        onChange={(e) => setWmColor(e.target.value)}
                        className="w-9 h-8 rounded cursor-pointer border-0"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Pages Grid */}
          <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                الصفحات ({orgPages.filter((p) => !p.deleted).length} مفعّلة من {orgPages.length})
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    setOrgPages((prev) => prev.map((p) => ({ ...p, rotation: (p.rotation + 90) % 360 })))
                  }
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-[11px] font-bold hover:bg-sky-500/15 cursor-pointer"
                >
                  تدوير الكل 90°
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3 max-h-[420px] overflow-y-auto p-1">
              {orgPages.map((p, idx) => (
                <div
                  key={`${p.originalIndex}-${idx}`}
                  className={`rounded-xl border p-2 flex flex-col items-center gap-2 transition-all ${
                    p.deleted
                      ? 'bg-rose-500/10 border-rose-500/40 opacity-60'
                      : 'bg-slate-50 dark:bg-slate-900/70 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="w-full h-28 bg-white rounded-md overflow-hidden flex items-center justify-center border border-slate-200">
                    {orgThumbs[p.originalIndex] ? (
                      <img
                        src={orgThumbs[p.originalIndex]}
                        alt={`صفحة ${p.originalIndex + 1}`}
                        style={{ transform: `rotate(${p.rotation}deg)` }}
                        className="max-w-full max-h-full object-contain transition-transform duration-200"
                      />
                    ) : (
                      <span className="text-lg font-black text-slate-400 tabular-nums">
                        {p.originalIndex + 1}
                      </span>
                    )}
                  </div>

                  <span className="text-[11px] font-extrabold tabular-nums text-slate-700 dark:text-slate-300">
                    صفحة {p.originalIndex + 1}
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setOrgPages((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, rotation: (x.rotation + 270) % 360 } : x
                          )
                        )
                      }
                      className="p-1 rounded bg-slate-200/70 dark:bg-slate-800 hover:bg-sky-500/20 cursor-pointer"
                      title="تدوير يسار"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrgPages((prev) =>
                          prev.map((x, i) =>
                            i === idx ? { ...x, rotation: (x.rotation + 90) % 360 } : x
                          )
                        )
                      }
                      className="p-1 rounded bg-slate-200/70 dark:bg-slate-800 hover:bg-sky-500/20 cursor-pointer"
                      title="تدوير يمين"
                    >
                      <RotateCw className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setOrgPages((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, deleted: !x.deleted } : x))
                        )
                      }
                      className={`p-1 rounded cursor-pointer ${
                        p.deleted
                          ? 'bg-emerald-500/20 text-emerald-600'
                          : 'bg-rose-500/15 text-rose-500 hover:bg-rose-500/25'
                      }`}
                      title={p.deleted ? 'استعادة الصفحة' : 'حذف الصفحة'}
                    >
                      {p.deleted ? <Undo2 className="w-3 h-3" /> : <Trash2 className="w-3 h-3" />}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {toolId === 'booklet' && srcDoc && (
        <div className="bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              نوع الترتيب
            </label>
            <select
              value={imposeMode}
              onChange={(e) => setImposeMode(e.target.value as 'booklet' | 'nup')}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
            >
              <option value="booklet">بوكليت للطي والتدبيس (Booklet)</option>
              <option value="nup">تجميع عدة صفحات في ورقة (N-Up)</option>
            </select>
          </div>
          {imposeMode === 'nup' && (
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                عدد الصفحات في الورقة
              </label>
              <select
                value={imposePerSheet}
                onChange={(e) => setImposePerSheet(Number(e.target.value) as 2 | 4 | 6)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
              >
                <option value={2}>2 صفحتان في الورقة</option>
                <option value={4}>4 صفحات في الورقة</option>
                <option value={6}>6 صفحات في الورقة</option>
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              مقاس الورق الناتج
            </label>
            <select
              value={imposePaper}
              onChange={(e) => setImposePaper(e.target.value as PaperSizeId)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white"
            >
              <option value="A4">A4</option>
              <option value="A3">A3</option>
              <option value="A5">A5</option>
              <option value="Letter">Letter</option>
            </select>
          </div>
        </div>
      )}

      {/* Primary Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-sm">
        <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0" />
          <span>
            تتم المعالجة محلياً بسرعة فائقة ويُحفظ الناتج بالتسمية التسلسلية التلقائية{' '}
            <strong dir="ltr" className="text-sky-600 dark:text-sky-400">
              ALG-PDF-STUDIO_XXX
            </strong>
          </span>
        </div>

        <button
          type="button"
          onClick={handleExecute}
          disabled={processing}
          className="flex items-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-sm font-black shadow-lg shadow-sky-900/25 cursor-pointer disabled:opacity-60 transition-all"
        >
          {processing ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>{progressText || 'جاري التنفيذ...'}</span>
            </>
          ) : (
            <>
              <Download className="w-4 h-4" />
              <span>تنفيذ وحفظ الملف تلقائياً</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
