import { useEffect, useState, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { CheckCircle2, Info, AlertTriangle, X, FileUp } from 'lucide-react';
import {
  LicenseState,
  LoadedPdfDoc,
  MainTab,
  PrinterDevice,
  PrintJobSettings,
  PrintPreset,
  ToastMessage,
  ToolId,
} from '@/types/studio';
import {
  APP_LICENSE_NAME,
  TRIAL_TOTAL_DAYS,
} from '@/services/licenseEngine';
import {
  BUILT_IN_PRESETS,
  desktopBridge,
} from '@/services/desktopBridge';
import {
  extractPdfPages,
  generateImposedPdf,
  generateSamplePdfBytes,
  getPdfPageCount,
  parsePageRange,
} from '@/services/pdfEngine';
import {
  CustomTitlebar,
  StudioFooter,
  StudioHeader,
} from '@/components/StudioChrome';
import { ToolsDashboard } from '@/components/ToolsDashboard';
import { ToolWorkspace } from '@/components/ToolWorkspace';
import { PdfReaderView } from '@/components/PdfReaderView';
import { ActivationView } from '@/components/ActivationView';
import {
  AddCustomPresetModal,
  BasicPrintModal,
} from '@/components/PrintModals';

const INITIAL_LICENSE: LicenseState = {
  status: 'trial',
  hardwareId: 'HW-0000-0000-0000-0000',
  appName: APP_LICENSE_NAME,
  daysRemaining: TRIAL_TOTAL_DAYS,
  trialTotalDays: TRIAL_TOTAL_DAYS,
  installDate: '...',
  expiryDate: '...',
};

export function App() {
  const [isDark, setIsDark] = useState(true);
  const [activeTab, setActiveTab] = useState<MainTab>('tools');
  const [activeTool, setActiveTool] = useState<ToolId | null>(null);
  const [isMaximized, setIsMaximized] = useState(false);

  const [license, setLicense] = useState<LicenseState>(INITIAL_LICENSE);
  const [activeDoc, setActiveDoc] = useState<LoadedPdfDoc | null>(null);
  const [printers, setPrinters] = useState<PrinterDevice[]>([]);
  const [selectedPrinter, setSelectedPrinter] = useState('');
  const [customPresets, setCustomPresets] = useState<PrintPreset[]>([]);

  const [basicPrintOpen, setBasicPrintOpen] = useState(false);
  const [basicPrintPage, setBasicPrintPage] = useState(1);
  const [addPresetOpen, setAddPresetOpen] = useState(false);
  const [globalDragOver, setGlobalDragOver] = useState(false);

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const pushToast = useCallback(
    (
      type: ToastMessage['type'],
      title: string,
      description?: string,
      actionLabel?: string,
      onAction?: () => void
    ) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description, actionLabel, onAction }]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 5200);
    },
    []
  );

  // Sync dark mode class on <html>
  useEffect(() => {
    const html = document.documentElement;
    if (isDark) html.classList.add('dark');
    else html.classList.remove('dark');
  }, [isDark]);

  // Initial desktop bootstrap
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [lic, printerList, savedPresets] = await Promise.all([
        desktopBridge.getLicenseState(),
        desktopBridge.getPrinters(),
        desktopBridge.loadCustomPresets(),
      ]);
      if (!mounted) return;
      setLicense(lic);
      setPrinters(printerList);
      const def = printerList.find((p) => p.isDefault) || printerList[0];
      if (def) setSelectedPrinter(def.name);
      setCustomPresets(savedPresets);
    })();

    const unsubMax = window.electronAPI?.onMaximizedChange?.((val) => {
      if (mounted) setIsMaximized(val);
    });

    return () => {
      mounted = false;
      unsubMax?.();
    };
  }, []);

  const allPresets = [...BUILT_IN_PRESETS, ...customPresets];

  const handleLoadPdfFile = useCallback(
    async (file: File) => {
      if (!(file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
        pushToast('warning', 'صيغة غير مدعومة', 'يرجى اختيار ملف بصيغة PDF.');
        return;
      }
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const pageCount = await getPdfPageCount(bytes);
        setActiveDoc({
          id: `${Date.now()}-${Math.random()}`,
          name: file.name,
          bytes,
          size: file.size,
          pageCount,
          loadedAt: Date.now(),
        });
        setActiveTool(null);
        setActiveTab('reader');
        pushToast('success', `تم فتح ${file.name}`, `${pageCount} صفحة جاهزة للقراءة والطباعة.`);
      } catch (err) {
        pushToast(
          'error',
          'تعذر فتح ملف PDF',
          err instanceof Error ? err.message : 'تأكد أن الملف غير تالف.'
        );
      }
    },
    [pushToast]
  );

  const handleLoadSampleDoc = useCallback(async () => {
    try {
      pushToast('info', 'جاري إنشاء مستند تجريبي (8 صفحات)...');
      const bytes = await generateSamplePdfBytes();
      setActiveDoc({
        id: `sample-${Date.now()}`,
        name: 'ALG-PDF-STUDIO-Sample.pdf',
        bytes,
        size: bytes.byteLength,
        pageCount: 8,
        loadedAt: Date.now(),
      });
      setActiveTool(null);
      setActiveTab('reader');
      pushToast('success', 'تم تحميل المستند التجريبي (8 صفحات)', 'يمكنك الآن تجربة القراءة أو البوكليت أو الدمج.');
    } catch (err) {
      pushToast('error', 'فشل تحميل المستند التجريبي', err instanceof Error ? err.message : undefined);
    }
  }, [pushToast]);

  const handleOpenBytesInReader = useCallback(async (bytes: Uint8Array, name: string) => {
    const count = await getPdfPageCount(bytes);
    setActiveDoc({
      id: `res-${Date.now()}`,
      name,
      bytes,
      size: bytes.byteLength,
      pageCount: count,
      loadedAt: Date.now(),
    });
    setActiveTool(null);
    setActiveTab('reader');
  }, []);

  const executePrintJob = useCallback(
    async (settings: PrintJobSettings, currentPage: number) => {
      if (!activeDoc) {
        pushToast('warning', 'افتح ملف PDF أولاً للطباعة');
        return;
      }
      try {
        let printableBytes = activeDoc.bytes;
        // Narrow page range if requested
        if (settings.pageRangeMode === 'current') {
          printableBytes = await extractPdfPages(activeDoc.bytes, [Math.max(0, currentPage - 1)]);
        } else if (settings.pageRangeMode === 'custom') {
          const indices = parsePageRange(settings.customRange, activeDoc.pageCount);
          if (indices.length > 0) {
            printableBytes = await extractPdfPages(activeDoc.bytes, indices);
          }
        }

        // Apply Booklet or N-Up imposition before sending to printer
        if (settings.isBooklet) {
          printableBytes = await generateImposedPdf(printableBytes, {
            mode: 'booklet',
            pagesPerSheet: 2,
            paperSize: settings.paperSize,
          });
        } else if (settings.pagesPerSheet > 1) {
          printableBytes = await generateImposedPdf(printableBytes, {
            mode: 'nup',
            pagesPerSheet: settings.pagesPerSheet,
            paperSize: settings.paperSize,
          });
        }

        const res = await desktopBridge.printPdfDocument(
          printableBytes,
          settings,
          activeDoc.name
        );
        pushToast('success', 'تم إرسال أمر الطباعة بنجاح', res.message);
      } catch (err) {
        pushToast(
          'error',
          'تعذر تنفيذ أمر الطباعة',
          err instanceof Error ? err.message : 'تحقق من اتصال الطابعة.'
        );
      }
    },
    [activeDoc, pushToast]
  );

  const handleQuickPresetClick = useCallback(
    (preset: PrintPreset, currentPage = 1) => {
      if (!activeDoc) {
        pushToast('info', 'افتح ملف PDF لتنفيذ أمر الطباعة السريعة', 'يمكنك تجربة المستند النموذجي (8 صفحات).');
        setActiveTab('reader');
        return;
      }
      const targetPrinter = selectedPrinter || printers[0]?.name || 'Default Printer';
      executePrintJob(
        {
          printerName: targetPrinter,
          copies: preset.copies,
          pageRangeMode: 'all',
          customRange: '',
          duplex: preset.duplex,
          colorMode: preset.colorMode,
          paperSize: preset.paperSize,
          pagesPerSheet: preset.pagesPerSheet,
          isBooklet: Boolean(preset.isBooklet),
        },
        currentPage
      );
    },
    [activeDoc, selectedPrinter, printers, executePrintJob, pushToast]
  );

  const handleSaveCustomPreset = async (preset: PrintPreset) => {
    const updated = [...customPresets, preset];
    setCustomPresets(updated);
    await desktopBridge.saveCustomPresets(updated);
    pushToast('success', `تم إضافة زر الطباعة "${preset.label}"`, 'تم حفظه محلياً في شريط الأوامر السريعة.');
  };

  const handleDeleteCustomPreset = async (id: string) => {
    const updated = customPresets.filter((p) => p.id !== id);
    setCustomPresets(updated);
    await desktopBridge.saveCustomPresets(updated);
    pushToast('info', 'تم حذف زر الطباعة المخصص');
  };

  return (
    <div
      className="h-screen w-screen flex flex-col overflow-hidden bg-slate-100 dark:bg-[#0b1120] text-slate-900 dark:text-slate-100"
      onDragOver={(e) => {
        if (Array.from(e.dataTransfer.types).includes('Files') && activeTool === null) {
          e.preventDefault();
          setGlobalDragOver(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setGlobalDragOver(false);
      }}
      onDrop={(e) => {
        setGlobalDragOver(false);
        if (activeTool !== null) return;
        const file = e.dataTransfer.files?.[0];
        if (file && (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf'))) {
          e.preventDefault();
          handleLoadPdfFile(file);
        }
      }}
    >
      {/* 1. Custom Frameless Windows 11 Titlebar (#090d16) */}
      <CustomTitlebar
        license={license}
        isMaximized={isMaximized}
        onMinimize={() => desktopBridge.minimize()}
        onMaximize={async () => {
          const max = await desktopBridge.maximizeToggle();
          setIsMaximized(max);
        }}
        onClose={() => desktopBridge.close()}
        onOpenActivation={() => {
          setActiveTool(null);
          setActiveTab('activation');
        }}
      />

      {/* 2. Deep Night Blue Gradient Header (#0f172a -> #1e293b) */}
      <StudioHeader
        activeTab={activeTab}
        onChangeTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'tools') setActiveTool(null);
        }}
        isDark={isDark}
        onToggleTheme={() => setIsDark((d) => !d)}
        hasActiveDoc={Boolean(activeDoc)}
        activeDocPages={activeDoc?.pageCount}
      />

      {/* 3. Main Scrollable Workspace */}
      <main className="flex-1 flex flex-col min-h-0 overflow-hidden relative">
        {activeTab === 'tools' && (
          <div className="flex-1 overflow-y-auto">
            {activeTool ? (
              <ToolWorkspace
                toolId={activeTool}
                onBack={() => setActiveTool(null)}
                activeDoc={activeDoc}
                onOpenResultInReader={handleOpenBytesInReader}
                onNotify={pushToast}
              />
            ) : (
              <ToolsDashboard
                activeDoc={activeDoc}
                presets={allPresets}
                onSelectTool={(id) => setActiveTool(id)}
                onOpenReader={() => setActiveTab('reader')}
                onLoadFile={handleLoadPdfFile}
                onLoadSampleDoc={handleLoadSampleDoc}
                onTriggerQuickPrint={(preset) => handleQuickPresetClick(preset, 1)}
                onOpenAddPreset={() => setAddPresetOpen(true)}
              />
            )}
          </div>
        )}

        {activeTab === 'reader' && (
          <PdfReaderView
            doc={activeDoc}
            printers={printers}
            selectedPrinter={selectedPrinter}
            onSelectPrinter={setSelectedPrinter}
            presets={allPresets}
            onDeleteCustomPreset={handleDeleteCustomPreset}
            onOpenBasicPrint={(curPage) => {
              setBasicPrintPage(curPage);
              setBasicPrintOpen(true);
            }}
            onOpenAddPreset={() => setAddPresetOpen(true)}
            onTriggerQuickPrint={handleQuickPresetClick}
            onLoadFile={handleLoadPdfFile}
            onLoadSampleDoc={handleLoadSampleDoc}
            onOpenTool={(toolId) => {
              setActiveTab('tools');
              setActiveTool(toolId);
            }}
            onNotify={pushToast}
            isDark={isDark}
          />
        )}

        {activeTab === 'activation' && (
          <div className="flex-1 overflow-y-auto">
            <ActivationView
              license={license}
              onLicenseUpdated={setLicense}
              onNotify={pushToast}
            />
          </div>
        )}

        {/* Global Drag & Drop Overlay */}
        <AnimatePresence>
          {globalDragOver && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 z-40 bg-sky-950/75 backdrop-blur-sm flex items-center justify-center p-6 pointer-events-none"
            >
              <div className="rounded-3xl border-2 border-dashed border-sky-400 bg-slate-900/90 px-12 py-10 text-center shadow-2xl">
                <FileUp className="w-12 h-12 text-sky-400 mx-auto mb-3 animate-bounce" />
                <p className="text-xl font-black text-white">أفلت ملف PDF هنا للفتح الفوري</p>
                <p className="text-xs text-sky-300 mt-1">ALG - PDF STUDIO — قراءة سريعة 100% بدون إنترنت</p>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      {/* 4. Dark Footer (#0f172a) with Technical Support & Direct WhatsApp */}
      <StudioFooter />

      {/* Modals */}
      <BasicPrintModal
        open={basicPrintOpen}
        onClose={() => setBasicPrintOpen(false)}
        printers={printers}
        defaultPrinter={selectedPrinter}
        currentPage={basicPrintPage}
        totalPages={activeDoc?.pageCount || 1}
        docName={activeDoc?.name || ''}
        onConfirmPrint={(settings) => executePrintJob(settings, basicPrintPage)}
      />

      <AddCustomPresetModal
        open={addPresetOpen}
        onClose={() => setAddPresetOpen(false)}
        onSave={handleSaveCustomPreset}
      />

      {/* Toast Notifications Stack */}
      <div className="fixed bottom-16 left-4 z-50 flex flex-col gap-2 max-w-sm w-full pointer-events-none">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className="pointer-events-auto rounded-xl bg-[#0f172a] text-white border border-slate-700/90 shadow-2xl px-4 py-3 flex items-start gap-3"
            >
              {t.type === 'success' ? (
                <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
              ) : t.type === 'error' ? (
                <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
              ) : t.type === 'warning' ? (
                <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
              ) : (
                <Info className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
              )}

              <div className="flex-1 min-w-0">
                <p className="text-xs font-extrabold text-white">{t.title}</p>
                {t.description && (
                  <p className="text-[11px] text-slate-300 mt-0.5 leading-relaxed">
                    {t.description}
                  </p>
                )}
                {t.actionLabel && t.onAction && (
                  <button
                    type="button"
                    onClick={() => {
                      t.onAction?.();
                      setToasts((prev) => prev.filter((x) => x.id !== t.id));
                    }}
                    className="mt-2 inline-flex px-2.5 py-1 rounded-lg bg-sky-500/20 hover:bg-sky-500/35 text-sky-300 border border-sky-400/30 text-[11px] font-bold cursor-pointer"
                  >
                    {t.actionLabel}
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}

export default App;
