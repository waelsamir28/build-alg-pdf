import React, { useRef } from 'react';
import {
  Layers,
  Scissors,
  Image as ImageIcon,
  FileImage,
  Wand2,
  BookOpen,
  FileUp,
  Sparkles,
  Printer,
  Copy,
  Grid2x2,
  Plus,
  HardDrive,
  ShieldCheck,
  Zap,
  ArrowLeft,
} from 'lucide-react';
import { LoadedPdfDoc, PrintPreset, ToolId } from '@/types/studio';
import { formatBytes } from '@/services/pdfEngine';

interface ToolsDashboardProps {
  activeDoc: LoadedPdfDoc | null;
  presets: PrintPreset[];
  onSelectTool: (tool: ToolId) => void;
  onOpenReader: () => void;
  onLoadFile: (file: File) => void;
  onLoadSampleDoc: () => void;
  onTriggerQuickPrint: (preset: PrintPreset) => void;
  onOpenAddPreset: () => void;
}

const TOOL_CARDS: Array<{
  id: ToolId;
  title: string;
  subtitle: string;
  badge: string;
  icon: React.ReactNode;
  iconBg: string;
  hoverBorder: string;
}> = [
  {
    id: 'merge',
    title: 'دمج ملفات PDF',
    subtitle: 'اجمع عدة ملفات مع إعادة ترتيب الصفحات والملفات بالسحب والإفلات في ملف واحد.',
    badge: 'Merge',
    icon: <Layers className="w-6 h-6 text-sky-400" />,
    iconBg: 'bg-sky-500/15 border-sky-500/30',
    hoverBorder: 'hover:border-sky-500/60',
  },
  {
    id: 'split',
    title: 'تقسيم واستخراج الصفحات',
    subtitle: 'استخرج صفحات محددة أو نطاقات مخصصة أو قسّم المستند إلى ملفات منفصلة (ZIP).',
    badge: 'Split',
    icon: <Scissors className="w-6 h-6 text-emerald-400" />,
    iconBg: 'bg-emerald-500/15 border-emerald-500/30',
    hoverBorder: 'hover:border-emerald-500/60',
  },
  {
    id: 'img2pdf',
    title: 'تحويل الصور إلى PDF',
    subtitle: 'حوّل صور JPG و PNG إلى PDF بمقاسات قياسية (A4, A3, A5) مع ضبط الهوامش والاتجاه.',
    badge: 'JPG/PNG',
    icon: <ImageIcon className="w-6 h-6 text-amber-400" />,
    iconBg: 'bg-amber-500/15 border-amber-500/30',
    hoverBorder: 'hover:border-amber-500/60',
  },
  {
    id: 'pdf2img',
    title: 'تصدير PDF إلى صور عالية الدقة',
    subtitle: 'حوّل صفحات الملف إلى صور PNG أو JPG فائقة الوضوح حتى دقة 300 DPI للطباعة.',
    badge: '300 DPI',
    icon: <FileImage className="w-6 h-6 text-rose-400" />,
    iconBg: 'bg-rose-500/15 border-rose-500/30',
    hoverBorder: 'hover:border-rose-500/60',
  },
  {
    id: 'organize',
    title: 'تدوير وحذف وترقيم وعلامة مائية',
    subtitle: 'دوّر الصفحات أو احذفها، وأضف ترقيماً تلقائياً وعلامة مائية عربية/إنجليزية واضحة.',
    badge: 'Edit',
    icon: <Wand2 className="w-6 h-6 text-indigo-400" />,
    iconBg: 'bg-indigo-500/15 border-indigo-500/30',
    hoverBorder: 'hover:border-indigo-500/60',
  },
  {
    id: 'booklet',
    title: 'تجهيز البوكليت وتجميع الورقات',
    subtitle: 'رتّب الصفحات كملازم بوكليت جاهزة للطي والتدبيس أو 2 / 4 / 6 صفحات في ورقة.',
    badge: 'Booklet',
    icon: <BookOpen className="w-6 h-6 text-cyan-400" />,
    iconBg: 'bg-cyan-500/15 border-cyan-500/30',
    hoverBorder: 'hover:border-cyan-500/60',
  },
];

export const ToolsDashboard: React.FC<ToolsDashboardProps> = ({
  activeDoc,
  presets,
  onSelectTool,
  onOpenReader,
  onLoadFile,
  onLoadSampleDoc,
  onTriggerQuickPrint,
  onOpenAddPreset,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="max-w-[1440px] mx-auto p-4 sm:p-6 space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onLoadFile(f);
          e.target.value = '';
        }}
      />

      {/* Sleek Studio Command Strip */}
      <div
        className="rounded-2xl border border-slate-700/70 p-5 sm:p-6 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-5"
        style={{
          background:
            'radial-gradient(circle at 12% 20%, rgba(14,165,233,0.18), transparent 45%), linear-gradient(135deg, #0b1222 0%, #111c33 55%, #172542 100%)',
        }}
      >
        <div className="space-y-2 max-w-2xl">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-sky-500/20 border border-sky-400/35 text-sky-300">
              <Zap className="w-3 h-3" />
              معالجة فائقة السرعة
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/30 text-emerald-300">
              <HardDrive className="w-3 h-3" />
              يعمل بدون إنترنت 100%
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-slate-800/80 border border-slate-600/60 text-slate-300">
              <ShieldCheck className="w-3 h-3 text-sky-400" />
              خصوصية كاملة داخل جهازك
            </span>
          </div>
          <h2 className="text-xl sm:text-2xl font-black tracking-tight">
            لوحة الأدوات الاحترافية لمعالجة وطباعة ملفات PDF
          </h2>
          <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
            {activeDoc
              ? `المستند النشط حالياً: ${activeDoc.name} (${activeDoc.pageCount} صفحة • ${formatBytes(
                  activeDoc.size
                )}) — جاهز للعرض أو التعديل أو الطباعة الفورية.`
              : 'اسحب وأفلت أي ملف PDF في أي مكان داخل البرنامج للبدء فوراً، أو اختر الأداة المطلوبة من الأسفل.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {activeDoc ? (
            <button
              type="button"
              onClick={onOpenReader}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs sm:text-sm font-black shadow-lg shadow-sky-900/40 cursor-pointer"
            >
              <BookOpen className="w-4 h-4" />
              <span>فتح المستند في القارئ</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-xs sm:text-sm font-black shadow-lg shadow-sky-900/40 cursor-pointer"
            >
              <FileUp className="w-4 h-4" />
              <span>فتح ملف PDF</span>
            </button>
          )}

          <button
            type="button"
            onClick={onLoadSampleDoc}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-slate-100 text-xs sm:text-sm font-bold cursor-pointer transition-colors"
          >
            <Sparkles className="w-4 h-4 text-amber-300" />
            <span>مستند تجريبي (8 صفحات)</span>
          </button>
        </div>
      </div>

      {/* Main 6 Tools Grid + Fast Reader Card */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {TOOL_CARDS.map((tool) => (
          <button
            key={tool.id}
            type="button"
            onClick={() => onSelectTool(tool.id)}
            className={`group text-right rounded-2xl bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 ${tool.hoverBorder} p-5 shadow-sm hover:shadow-xl hover:-translate-y-0.5 transition-all cursor-pointer flex flex-col justify-between gap-4`}
          >
            <div className="space-y-3.5">
              <div className="flex items-start justify-between gap-3">
                <div
                  className={`w-12 h-12 rounded-xl border flex items-center justify-center ${tool.iconBg} group-hover:scale-105 transition-transform`}
                >
                  {tool.icon}
                </div>
                <span
                  dir="ltr"
                  className="px-2.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[10.5px] font-extrabold text-slate-600 dark:text-slate-300"
                >
                  {tool.badge}
                </span>
              </div>

              <div>
                <h3 className="text-[15.5px] font-black text-slate-900 dark:text-white mb-1.5 group-hover:text-sky-600 dark:group-hover:text-sky-300 transition-colors">
                  {tool.title}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                  {tool.subtitle}
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between pt-3 border-t border-slate-100 dark:border-slate-800/80 text-xs font-bold text-sky-600 dark:text-sky-400">
              <span>فتح الأداة</span>
              <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
            </div>
          </button>
        ))}
      </div>

      {/* Quick Print Presets Summary Strip */}
      <div className="rounded-2xl bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
              <Printer className="w-4.5 h-4.5 text-emerald-500" />
            </div>
            <div>
              <h3 className="text-sm font-black text-slate-900 dark:text-white">
                أوامر الطباعة السريعة بضغطة واحدة
              </h3>
              <p className="text-[11.5px] text-slate-500 dark:text-slate-400">
                اختر أمراً جاهزاً للطباعة الفورية أو أضف زر طباعة مخصص بإعداداتك المفضلة
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onOpenAddPreset}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-dashed border-sky-500/60 text-sky-600 dark:text-sky-300 hover:bg-sky-500/10 text-xs font-extrabold cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>إضافة زر طباعة مخصص</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => onTriggerQuickPrint(preset)}
              className="text-right rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700/80 hover:border-sky-500/50 p-3.5 transition-all cursor-pointer group flex items-center gap-3"
            >
              <div className="w-9 h-9 rounded-lg bg-slate-200/70 dark:bg-slate-800 flex items-center justify-center shrink-0 group-hover:bg-sky-500/15">
                {preset.isBooklet ? (
                  <BookOpen className="w-4 h-4 text-indigo-500" />
                ) : preset.pagesPerSheet >= 2 ? (
                  <Grid2x2 className="w-4 h-4 text-sky-500" />
                ) : (
                  <Copy className="w-4 h-4 text-emerald-500" />
                )}
              </div>
              <div className="min-w-0">
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                  {preset.label}
                </div>
                <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                  {preset.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
