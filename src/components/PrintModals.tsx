import React, { useState, useEffect } from 'react';
import {
  Printer,
  X,
  Plus,
  BookOpen,
  Layers,
  Palette,
  Copy,
  FileText,
  Loader2,
  Check,
} from 'lucide-react';
import {
  ColorMode,
  DuplexMode,
  PaperSizeId,
  PrinterDevice,
  PrintJobSettings,
  PrintPreset,
} from '@/types/studio';

interface BasicPrintModalProps {
  open: boolean;
  onClose: () => void;
  printers: PrinterDevice[];
  defaultPrinter: string;
  currentPage: number;
  totalPages: number;
  docName: string;
  onConfirmPrint: (settings: PrintJobSettings) => Promise<void>;
}

export const BasicPrintModal: React.FC<BasicPrintModalProps> = ({
  open,
  onClose,
  printers,
  defaultPrinter,
  currentPage,
  totalPages,
  docName,
  onConfirmPrint,
}) => {
  const [printerName, setPrinterName] = useState(defaultPrinter);
  const [copies, setCopies] = useState(1);
  const [pageRangeMode, setPageRangeMode] = useState<'all' | 'current' | 'custom'>('all');
  const [customRange, setCustomRange] = useState(`1-${totalPages || 1}`);
  const [duplex, setDuplex] = useState<DuplexMode>('simplex');
  const [colorMode, setColorMode] = useState<ColorMode>('color');
  const [paperSize, setPaperSize] = useState<PaperSizeId>('A4');
  const [pagesPerSheet, setPagesPerSheet] = useState<1 | 2 | 4 | 6>(1);
  const [isBooklet, setIsBooklet] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (open) {
      setPrinterName(defaultPrinter || printers[0]?.name || '');
      setCustomRange(`1-${Math.max(1, totalPages)}`);
    }
  }, [open, defaultPrinter, printers, totalPages]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      await onConfirmPrint({
        printerName: printerName || printers[0]?.name || 'Default Printer',
        copies: Math.max(1, copies),
        pageRangeMode,
        customRange,
        duplex: isBooklet ? 'shortEdge' : duplex,
        colorMode,
        paperSize,
        pagesPerSheet: isBooklet ? 2 : pagesPerSheet,
        isBooklet,
      });
      onClose();
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-2xl rounded-2xl bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-150">
        {/* Modal Header */}
        <div
          className="px-5 py-4 border-b border-slate-700/60 flex items-center justify-between text-white"
          style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' }}
        >
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/20 border border-emerald-400/30 flex items-center justify-center">
              <Printer className="w-5 h-5 text-emerald-300" />
            </div>
            <div>
              <h3 className="text-base font-black">طباعة — الإعدادات الأساسية</h3>
              <p className="text-[11.5px] text-slate-300 truncate max-w-[360px]">
                {docName} • {totalPages} صفحة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {/* Printer Selector */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              الطابعة المستهدفة (اكتشاف تلقائي من نظام ويندوز)
            </label>
            <select
              value={printerName}
              onChange={(e) => setPrinterName(e.target.value)}
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            >
              {printers.map((p) => (
                <option key={p.name} value={p.name}>
                  {p.displayName || p.name} {p.isDefault ? '— (افتراضية)' : ''}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Copies */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                <Copy className="w-3.5 h-3.5 text-sky-500" />
                عدد النسخ
              </label>
              <input
                type="number"
                min={1}
                max={999}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-extrabold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Paper Size */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                <FileText className="w-3.5 h-3.5 text-sky-500" />
                مقاس الورق
              </label>
              <select
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as PaperSizeId)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              >
                <option value="A4">A4 (210 × 297 مم)</option>
                <option value="A3">A3 (297 × 420 مم)</option>
                <option value="A5">A5 (148 × 210 مم)</option>
                <option value="Letter">Letter (216 × 279 مم)</option>
              </select>
            </div>
          </div>

          {/* Page Range */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              نطاق الصفحات
            </label>
            <div className="grid grid-cols-3 gap-2 mb-2">
              {(
                [
                  ['all', `الكل (${totalPages})`],
                  ['current', `الحالية (${currentPage})`],
                  ['custom', 'نطاق مخصص'],
                ] as const
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setPageRangeMode(mode)}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    pageRangeMode === mode
                      ? 'bg-sky-500/15 border-sky-500 text-sky-600 dark:text-sky-300'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {pageRangeMode === 'custom' && (
              <input
                type="text"
                dir="ltr"
                value={customRange}
                onChange={(e) => setCustomRange(e.target.value)}
                placeholder="مثال: 1-3, 5, 7-8"
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
              />
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Duplex */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                <Layers className="w-3.5 h-3.5 text-sky-500" />
                الطباعة على الوجهين
              </label>
              <select
                value={duplex}
                disabled={isBooklet}
                onChange={(e) => setDuplex(e.target.value as DuplexMode)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500 disabled:opacity-50"
              >
                <option value="simplex">وجه واحد (Simplex)</option>
                <option value="longEdge">وجهين — قلب طويل (Long Edge)</option>
                <option value="shortEdge">وجهين — قلب قصير (Short Edge)</option>
              </select>
            </div>

            {/* Color Mode */}
            <div>
              <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                <Palette className="w-3.5 h-3.5 text-sky-500" />
                الألوان
              </label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setColorMode('color')}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    colorMode === 'color'
                      ? 'bg-sky-500/15 border-sky-500 text-sky-600 dark:text-sky-300'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  ملون (Color)
                </button>
                <button
                  type="button"
                  onClick={() => setColorMode('grayscale')}
                  className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    colorMode === 'grayscale'
                      ? 'bg-slate-800 dark:bg-slate-200 border-slate-800 dark:border-slate-200 text-white dark:text-slate-900'
                      : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  أبيض وأسود
                </button>
              </div>
            </div>
          </div>

          {/* Layout: Booklet & Pages per sheet */}
          <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <label className="flex items-center gap-2.5 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={isBooklet}
                onChange={(e) => setIsBooklet(e.target.checked)}
                className="w-4 h-4 accent-indigo-600 rounded"
              />
              <BookOpen className="w-4 h-4 text-indigo-500" />
              <div>
                <div className="text-xs font-extrabold text-slate-800 dark:text-slate-100">
                  تفعيل وضع البوكليت (Booklet)
                </div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400">
                  يرتب الصفحات تلقائياً للطي والتدبيس على الوجهين
                </div>
              </div>
            </label>

            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-600 dark:text-slate-300 whitespace-nowrap">
                عدد الورقات بالصفحة:
              </span>
              <select
                value={pagesPerSheet}
                disabled={isBooklet}
                onChange={(e) => setPagesPerSheet(parseInt(e.target.value, 10) as 1 | 2 | 4 | 6)}
                className="rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 px-2.5 py-1.5 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white disabled:opacity-50"
              >
                <option value={1}>1 صفحة</option>
                <option value={2}>2 صفحتان</option>
                <option value={4}>4 صفحات</option>
                <option value={6}>6 صفحات</option>
              </select>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              disabled={sending}
              className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-l from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-extrabold shadow-lg shadow-emerald-900/25 cursor-pointer disabled:opacity-60"
            >
              {sending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Printer className="w-4 h-4" />
              )}
              <span>{sending ? 'جاري الإرسال للطابعة...' : 'إرسال للطباعة فوراً'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface AddCustomPresetModalProps {
  open: boolean;
  onClose: () => void;
  onSave: (preset: PrintPreset) => void;
}

export const AddCustomPresetModal: React.FC<AddCustomPresetModalProps> = ({
  open,
  onClose,
  onSave,
}) => {
  const [label, setLabel] = useState('');
  const [paperSize, setPaperSize] = useState<PaperSizeId>('A3');
  const [pagesPerSheet, setPagesPerSheet] = useState<1 | 2 | 4 | 6>(4);
  const [duplex, setDuplex] = useState<DuplexMode>('longEdge');
  const [colorMode, setColorMode] = useState<ColorMode>('grayscale');
  const [isBooklet, setIsBooklet] = useState(false);
  const [copies, setCopies] = useState(1);
  const [accent, setAccent] = useState<PrintPreset['accent']>('amber');

  if (!open) return null;

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = label.trim();
    if (!trimmed) return;
    const summaryParts = [
      isBooklet ? 'بوكليت' : `${pagesPerSheet} ورقات/صفحة`,
      paperSize,
      duplex === 'simplex' ? 'وجه واحد' : 'وجهين',
      colorMode === 'color' ? 'ملون' : 'أبيض وأسود',
    ];
    onSave({
      id: `custom-${Date.now()}`,
      label: trimmed,
      subtitle: summaryParts.join(' • '),
      isBuiltIn: false,
      isBooklet,
      pagesPerSheet: isBooklet ? 2 : pagesPerSheet,
      duplex: isBooklet ? 'shortEdge' : duplex,
      colorMode,
      paperSize,
      copies: Math.max(1, copies),
      accent,
    });
    setLabel('');
    onClose();
  };

  const accentOptions: Array<{ id: PrintPreset['accent']; className: string }> = [
    { id: 'sky', className: 'bg-sky-500' },
    { id: 'emerald', className: 'bg-emerald-500' },
    { id: 'indigo', className: 'bg-indigo-500' },
    { id: 'amber', className: 'bg-amber-500' },
    { id: 'rose', className: 'bg-rose-500' },
    { id: 'cyan', className: 'bg-cyan-500' },
  ];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm">
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-700 shadow-2xl overflow-hidden">
        <div
          className="px-5 py-4 border-b border-slate-700/60 flex items-center justify-between text-white"
          style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)' }}
        >
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center">
              <Plus className="w-4 h-4 text-sky-300" />
            </div>
            <div>
              <h3 className="text-sm font-black">إضافة زر طباعة سريع مخصص</h3>
              <p className="text-[11px] text-slate-300">
                يُحفظ تلقائياً في شريط الأوامر السريعة للاستخدام بضغطة واحدة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleCreate} className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              اسم الزر المخصص
            </label>
            <input
              type="text"
              required
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="مثال: 4 ورقات A3 أبيض وأسود"
              className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                مقاس الورق
              </label>
              <select
                value={paperSize}
                onChange={(e) => setPaperSize(e.target.value as PaperSizeId)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="A4">A4</option>
                <option value="A3">A3</option>
                <option value="A5">A5</option>
                <option value="Letter">Letter</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                ورقات في كل صفحة
              </label>
              <select
                value={pagesPerSheet}
                disabled={isBooklet}
                onChange={(e) => setPagesPerSheet(parseInt(e.target.value, 10) as 1 | 2 | 4 | 6)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white disabled:opacity-50"
              >
                <option value={1}>1 صفحة</option>
                <option value={2}>2 صفحتان</option>
                <option value={4}>4 صفحات</option>
                <option value={6}>6 صفحات</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                الوجهين
              </label>
              <select
                value={duplex}
                disabled={isBooklet}
                onChange={(e) => setDuplex(e.target.value as DuplexMode)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white disabled:opacity-50"
              >
                <option value="simplex">وجه واحد</option>
                <option value="longEdge">قلب طويل</option>
                <option value="shortEdge">قلب قصير</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                الألوان
              </label>
              <select
                value={colorMode}
                onChange={(e) => setColorMode(e.target.value as ColorMode)}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-bold text-slate-900 dark:text-white"
              >
                <option value="color">ملون</option>
                <option value="grayscale">أبيض وأسود</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                النسخ
              </label>
              <input
                type="number"
                min={1}
                max={99}
                value={copies}
                onChange={(e) => setCopies(Math.max(1, parseInt(e.target.value || '1', 10)))}
                className="w-full rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 px-2.5 py-2 text-xs font-extrabold tabular-nums text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <label className="flex items-center gap-2 cursor-pointer text-xs font-bold text-slate-700 dark:text-slate-200">
              <input
                type="checkbox"
                checked={isBooklet}
                onChange={(e) => setIsBooklet(e.target.checked)}
                className="w-4 h-4 accent-indigo-600"
              />
              <span>ترتيب كبوكليت (Booklet)</span>
            </label>

            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-bold text-slate-500 ml-1">اللون:</span>
              {accentOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAccent(opt.id)}
                  className={`w-5 h-5 rounded-full ${opt.className} flex items-center justify-center cursor-pointer transition-transform ${
                    accent === opt.id ? 'ring-2 ring-offset-2 ring-offset-white dark:ring-offset-[#11192c] ring-sky-400 scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                >
                  {accent === opt.id && <Check className="w-3 h-3 text-white" />}
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              إلغاء
            </button>
            <button
              type="submit"
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-extrabold cursor-pointer shadow-md"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>حفظ الزر المخصص</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
