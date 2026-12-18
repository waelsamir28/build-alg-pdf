import {
  LicenseState,
  PrinterDevice,
  PrintJobSettings,
  PrintPreset,
} from '@/types/studio';
import {
  APP_LICENSE_NAME,
  TRIAL_TOTAL_DAYS,
  formatHardwareIdFromRaw,
  signTrialRecord,
  verifyActivationKey,
} from './licenseEngine';

const STORAGE_HWID = 'alg_studio_hwid_v1';
const STORAGE_LICENSE = 'alg_studio_license_v1';
const STORAGE_SEQ = 'alg_studio_seq_counter_v1';
const STORAGE_PRESETS = 'alg_studio_custom_presets_v1';

interface StoredLicenseRecord {
  hardwareId: string;
  installTs: number;
  lastSeenTs: number;
  activationKey?: string;
  activatedAt?: number;
  signature: string;
}

export const BUILT_IN_PRESETS: PrintPreset[] = [
  {
    id: 'preset-booklet',
    label: 'طباعة بوكليت (Booklet)',
    subtitle: 'ترتيب الملازم للطي • وجهين • A4',
    isBuiltIn: true,
    isBooklet: true,
    pagesPerSheet: 2,
    duplex: 'shortEdge',
    colorMode: 'color',
    paperSize: 'A4',
    copies: 1,
    accent: 'indigo',
  },
  {
    id: 'preset-duplex',
    label: 'طباعة وجهين (Duplex)',
    subtitle: 'قلب طويل قياسي • اقتصادي بالورق',
    isBuiltIn: true,
    isBooklet: false,
    pagesPerSheet: 1,
    duplex: 'longEdge',
    colorMode: 'color',
    paperSize: 'A4',
    copies: 1,
    accent: 'emerald',
  },
  {
    id: 'preset-2up',
    label: 'كل ورقتين في صفحة (2 Pages)',
    subtitle: 'صفحتان أفقياً في الورقة الواحدة',
    isBuiltIn: true,
    isBooklet: false,
    pagesPerSheet: 2,
    duplex: 'simplex',
    colorMode: 'color',
    paperSize: 'A4',
    copies: 1,
    accent: 'sky',
  },
];

const DEFAULT_FALLBACK_PRINTERS: PrinterDevice[] = [
  {
    name: 'HP LaserJet Pro M404dn',
    displayName: 'HP LaserJet Pro M404dn (Duplex)',
    description: 'طابعة المكتب الافتراضية • تدعم الوجهين',
    status: 0,
    isDefault: true,
  },
  {
    name: 'Canon imageRUNNER 2625i',
    displayName: 'Canon imageRUNNER 2625i (A3/A4)',
    description: 'طابعة شبكية متعددة المهام • A3 و A4',
    status: 0,
    isDefault: false,
  },
  {
    name: 'Microsoft Print to PDF',
    displayName: 'Microsoft Print to PDF',
    description: 'حفظ مباشر كملف PDF عبر نظام ويندوز',
    status: 0,
    isDefault: false,
  },
  {
    name: 'Epson EcoTank L3250 Series',
    displayName: 'Epson EcoTank L3250 (Color)',
    description: 'طابعة ألوان عالية الدقة',
    status: 0,
    isDefault: false,
  },
];

export const isElectronEnv = (): boolean => Boolean(window.electronAPI?.isElectron);

function getBrowserHardwareId(): string {
  try {
    const existing = localStorage.getItem(STORAGE_HWID);
    if (existing && existing.startsWith('HW-')) return existing;
    const fingerprint = [
      navigator.platform || 'Win32',
      navigator.language || 'ar',
      screen.width + 'x' + screen.height,
      screen.colorDepth,
      navigator.hardwareConcurrency || 4,
      Intl.DateTimeFormat().resolvedOptions().timeZone || 'Africa/Cairo',
      Math.random().toString(36).slice(2, 10),
    ].join('|');
    const hwid = formatHardwareIdFromRaw(fingerprint);
    localStorage.setItem(STORAGE_HWID, hwid);
    return hwid;
  } catch {
    return formatHardwareIdFromRaw('ALG-STUDIO-DEFAULT-WORKSTATION-2026');
  }
}

function formatArabicDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function readBrowserLicenseRecord(hardwareId: string): StoredLicenseRecord {
  const now = Date.now();
  try {
    const raw = localStorage.getItem(STORAGE_LICENSE);
    if (raw) {
      const decoded = JSON.parse(atob(raw)) as StoredLicenseRecord;
      const expectedSig = signTrialRecord({
        hardwareId: decoded.hardwareId,
        installTs: decoded.installTs,
        lastSeenTs: decoded.lastSeenTs,
        activationKey: decoded.activationKey,
        activatedAt: decoded.activatedAt,
      });
      if (
        decoded.hardwareId === hardwareId &&
        decoded.signature === expectedSig
      ) {
        return decoded;
      }
      // Tampered record detected
      return {
        hardwareId,
        installTs: 0,
        lastSeenTs: now,
        signature: 'TAMPERED',
      };
    }
  } catch {
    // Corrupted or first run
  }

  const fresh: StoredLicenseRecord = {
    hardwareId,
    installTs: now,
    lastSeenTs: now,
    signature: signTrialRecord({ hardwareId, installTs: now, lastSeenTs: now }),
  };
  saveBrowserLicenseRecord(fresh);
  return fresh;
}

function saveBrowserLicenseRecord(record: StoredLicenseRecord): void {
  try {
    localStorage.setItem(STORAGE_LICENSE, btoa(JSON.stringify(record)));
  } catch {
    // Ignore storage quota issues
  }
}

function computeLicenseStateFromRecord(record: StoredLicenseRecord): LicenseState {
  const now = Date.now();
  if (record.signature === 'TAMPERED') {
    return {
      status: 'tampered',
      hardwareId: record.hardwareId,
      appName: APP_LICENSE_NAME,
      daysRemaining: 0,
      trialTotalDays: TRIAL_TOTAL_DAYS,
      installDate: 'غير صالح',
      expiryDate: 'منتهية',
    };
  }

  if (
    record.activationKey &&
    verifyActivationKey(record.hardwareId, record.activationKey, APP_LICENSE_NAME)
  ) {
    return {
      status: 'activated',
      hardwareId: record.hardwareId,
      appName: APP_LICENSE_NAME,
      daysRemaining: 9999,
      trialTotalDays: TRIAL_TOTAL_DAYS,
      installDate: formatArabicDate(record.installTs),
      expiryDate: 'مدى الحياة',
      activationKey: record.activationKey,
      activatedAt: record.activatedAt ? formatArabicDate(record.activatedAt) : formatArabicDate(now),
    };
  }

  // Detect clock rollback (> 15 mins backwards)
  if (now < record.lastSeenTs - 15 * 60 * 1000) {
    return {
      status: 'tampered',
      hardwareId: record.hardwareId,
      appName: APP_LICENSE_NAME,
      daysRemaining: 0,
      trialTotalDays: TRIAL_TOTAL_DAYS,
      installDate: formatArabicDate(record.installTs),
      expiryDate: 'تم رصد تعديل في تاريخ النظام',
    };
  }

  if (now > record.lastSeenTs) {
    record.lastSeenTs = now;
    record.signature = signTrialRecord({
      hardwareId: record.hardwareId,
      installTs: record.installTs,
      lastSeenTs: record.lastSeenTs,
      activationKey: record.activationKey,
      activatedAt: record.activatedAt,
    });
    saveBrowserLicenseRecord(record);
  }

  const msPerDay = 24 * 60 * 60 * 1000;
  const expiryTs = record.installTs + TRIAL_TOTAL_DAYS * msPerDay;
  const remainingMs = expiryTs - now;
  const daysRemaining = Math.max(0, Math.ceil(remainingMs / msPerDay));

  return {
    status: daysRemaining > 0 ? 'trial' : 'expired',
    hardwareId: record.hardwareId,
    appName: APP_LICENSE_NAME,
    daysRemaining,
    trialTotalDays: TRIAL_TOTAL_DAYS,
    installDate: formatArabicDate(record.installTs),
    expiryDate: formatArabicDate(expiryTs),
  };
}

export const desktopBridge = {
  async minimize(): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.minimize();
    }
  },

  async maximizeToggle(): Promise<boolean> {
    if (window.electronAPI) {
      return window.electronAPI.maximizeToggle();
    }
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        return true;
      } else {
        await document.exitFullscreen();
        return false;
      }
    } catch {
      return false;
    }
  },

  async close(): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.close();
    }
  },

  async getHardwareId(): Promise<string> {
    if (window.electronAPI) {
      return window.electronAPI.getHardwareId();
    }
    return getBrowserHardwareId();
  },

  async getLicenseState(): Promise<LicenseState> {
    if (window.electronAPI) {
      return window.electronAPI.getLicenseState();
    }
    const hwid = getBrowserHardwareId();
    const record = readBrowserLicenseRecord(hwid);
    return computeLicenseStateFromRecord(record);
  },

  async activateLicense(
    inputKey: string
  ): Promise<{ ok: boolean; error?: string; state: LicenseState }> {
    if (window.electronAPI) {
      return window.electronAPI.activateLicense(inputKey);
    }
    const hwid = getBrowserHardwareId();
    const clean = inputKey.trim().toUpperCase();
    if (!verifyActivationKey(hwid, clean, APP_LICENSE_NAME)) {
      const current = computeLicenseStateFromRecord(readBrowserLicenseRecord(hwid));
      return {
        ok: false,
        error: 'كود التفعيل غير مطابق لكود الجهاز الحالي. تأكد من إدخاله بشكل صحيح أو تواصل مع الدعم الفني.',
        state: current,
      };
    }

    const existing = readBrowserLicenseRecord(hwid);
    const now = Date.now();
    const updated: StoredLicenseRecord = {
      hardwareId: hwid,
      installTs: existing.installTs || now,
      lastSeenTs: now,
      activationKey: clean,
      activatedAt: now,
      signature: signTrialRecord({
        hardwareId: hwid,
        installTs: existing.installTs || now,
        lastSeenTs: now,
        activationKey: clean,
        activatedAt: now,
      }),
    };
    saveBrowserLicenseRecord(updated);
    return { ok: true, state: computeLicenseStateFromRecord(updated) };
  },

  async getPrinters(): Promise<PrinterDevice[]> {
    if (window.electronAPI) {
      try {
        const list = await window.electronAPI.getPrinters();
        if (list && list.length > 0) return list;
      } catch {
        // Fallback below
      }
    }
    return DEFAULT_FALLBACK_PRINTERS;
  },

  async getNextSequentialFilename(extension = 'pdf', suffix = ''): Promise<string> {
    let next = 1;
    if (window.electronAPI) {
      next = await window.electronAPI.getNextSequentialNumber();
    } else {
      try {
        const current = parseInt(localStorage.getItem(STORAGE_SEQ) || '0', 10);
        next = (Number.isFinite(current) && current >= 0 ? current : 0) + 1;
        localStorage.setItem(STORAGE_SEQ, String(next));
      } catch {
        next = Math.floor(Date.now() % 1000);
      }
    }
    const padded = String(next).padStart(3, '0');
    return `ALG-PDF-STUDIO_${padded}${suffix}.${extension}`;
  },

  async saveExportedFile(
    bytes: Uint8Array,
    extension = 'pdf',
    filterName = 'ملف PDF',
    suffix = ''
  ): Promise<{ ok: boolean; fileName: string; canceled?: boolean; path?: string }> {
    const suggestedName = await this.getNextSequentialFilename(extension, suffix);

    if (window.electronAPI) {
      const res = await window.electronAPI.saveFileWithDialog(
        bytes,
        suggestedName,
        extension,
        filterName
      );
      return {
        ok: res.ok,
        fileName: suggestedName,
        canceled: res.canceled,
        path: res.path,
      };
    }

    // Direct browser download fallback
    const mime =
      extension === 'zip'
        ? 'application/zip'
        : extension === 'png'
        ? 'image/png'
        : extension === 'jpg'
        ? 'image/jpeg'
        : 'application/pdf';
    const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = suggestedName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);

    return { ok: true, fileName: suggestedName };
  },

  async printPdfDocument(
    pdfBytes: Uint8Array,
    settings: PrintJobSettings,
    jobTitle: string
  ): Promise<{ ok: boolean; message: string }> {
    if (window.electronAPI) {
      const res = await window.electronAPI.printPdf(pdfBytes, settings, jobTitle);
      if (res.ok) {
        return {
          ok: true,
          message: res.message || `تم إرسال الملف إلى الطابعة "${settings.printerName}" بنجاح.`,
        };
      }
      throw new Error(res.error || 'فشل إرسال أمر الطباعة إلى الطابعة.');
    }

    // In browser preview: open real generated PDF in hidden print iframe or new tab
    const blob = new Blob([pdfBytes as unknown as BlobPart], { type: 'application/pdf' });
    const url = URL.createObjectURL(blob);
    try {
      const iframe = document.createElement('iframe');
      iframe.style.position = 'fixed';
      iframe.style.right = '0';
      iframe.style.bottom = '0';
      iframe.style.width = '0';
      iframe.style.height = '0';
      iframe.style.border = '0';
      iframe.src = url;
      document.body.appendChild(iframe);
      iframe.onload = () => {
        setTimeout(() => {
          try {
            iframe.contentWindow?.focus();
            iframe.contentWindow?.print();
          } catch {
            window.open(url, '_blank');
          }
          setTimeout(() => {
            iframe.remove();
            URL.revokeObjectURL(url);
          }, 15000);
        }, 350);
      };
    } catch {
      window.open(url, '_blank');
    }

    const modeDesc = settings.isBooklet
      ? 'وضع البوكليت (Booklet)'
      : settings.pagesPerSheet > 1
      ? `${settings.pagesPerSheet} صفحات في الورقة`
      : settings.duplex !== 'simplex'
      ? 'وجهين (Duplex)'
      : 'وجه واحد';

    return {
      ok: true,
      message: `تم تجهيز أمر الطباعة (${modeDesc} • ${settings.copies} نسخة) وإرساله إلى "${settings.printerName}".`,
    };
  },

  async openExternal(url: string): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.openExternal(url);
    } else {
      window.open(url, '_blank', 'noopener,noreferrer');
    }
  },

  async loadCustomPresets(): Promise<PrintPreset[]> {
    if (window.electronAPI) {
      const list = await window.electronAPI.getCustomPresets();
      if (Array.isArray(list)) return list;
    }
    try {
      const raw = localStorage.getItem(STORAGE_PRESETS);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // ignore
    }
    return [];
  },

  async saveCustomPresets(presets: PrintPreset[]): Promise<void> {
    if (window.electronAPI) {
      await window.electronAPI.saveCustomPresets(presets);
    }
    try {
      localStorage.setItem(STORAGE_PRESETS, JSON.stringify(presets));
    } catch {
      // ignore
    }
  },
};
