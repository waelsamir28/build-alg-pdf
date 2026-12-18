export type MainTab = 'tools' | 'reader' | 'activation';

export type ToolId =
  | 'merge'
  | 'split'
  | 'img2pdf'
  | 'pdf2img'
  | 'organize'
  | 'booklet';

export interface LoadedPdfDoc {
  id: string;
  name: string;
  bytes: Uint8Array;
  size: number;
  pageCount: number;
  loadedAt: number;
}

export type LicenseStatus = 'trial' | 'activated' | 'expired' | 'tampered';

export interface LicenseState {
  status: LicenseStatus;
  hardwareId: string;
  appName: string;
  daysRemaining: number;
  trialTotalDays: number;
  installDate: string;
  expiryDate: string;
  activationKey?: string;
  activatedAt?: string;
}

export interface PrinterDevice {
  name: string;
  displayName: string;
  description?: string;
  status?: number;
  isDefault?: boolean;
}

export type DuplexMode = 'simplex' | 'longEdge' | 'shortEdge';
export type ColorMode = 'color' | 'grayscale';
export type PaperSizeId = 'A4' | 'A3' | 'A5' | 'Letter';

export interface PrintPreset {
  id: string;
  label: string;
  subtitle: string;
  isBuiltIn?: boolean;
  isBooklet?: boolean;
  pagesPerSheet: 1 | 2 | 4 | 6;
  duplex: DuplexMode;
  colorMode: ColorMode;
  paperSize: PaperSizeId;
  copies: number;
  accent: 'sky' | 'emerald' | 'indigo' | 'amber' | 'rose' | 'cyan';
}

export interface PrintJobSettings {
  printerName: string;
  copies: number;
  pageRangeMode: 'all' | 'current' | 'custom';
  customRange: string;
  duplex: DuplexMode;
  colorMode: ColorMode;
  paperSize: PaperSizeId;
  pagesPerSheet: 1 | 2 | 4 | 6;
  isBooklet: boolean;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'info' | 'warning' | 'error';
  title: string;
  description?: string;
  actionLabel?: string;
  onAction?: () => void;
}

export interface ElectronAPI {
  isElectron: boolean;
  minimize: () => Promise<void>;
  maximizeToggle: () => Promise<boolean>;
  close: () => Promise<void>;
  isMaximized: () => Promise<boolean>;
  onMaximizedChange: (cb: (val: boolean) => void) => () => void;
  getHardwareId: () => Promise<string>;
  getLicenseState: () => Promise<LicenseState>;
  activateLicense: (key: string) => Promise<{ ok: boolean; error?: string; state: LicenseState }>;
  getPrinters: () => Promise<PrinterDevice[]>;
  printPdf: (
    pdfBytes: Uint8Array,
    settings: PrintJobSettings,
    jobTitle: string
  ) => Promise<{ ok: boolean; message?: string; error?: string }>;
  saveFileWithDialog: (
    bytes: Uint8Array,
    suggestedName: string,
    extension: string,
    filterName: string
  ) => Promise<{ ok: boolean; path?: string; canceled?: boolean; error?: string }>;
  getNextSequentialNumber: () => Promise<number>;
  openExternal: (url: string) => Promise<void>;
  getCustomPresets: () => Promise<PrintPreset[] | null>;
  saveCustomPresets: (presets: PrintPreset[]) => Promise<void>;
}

declare global {
  interface Window {
    electronAPI?: ElectronAPI;
  }
}
