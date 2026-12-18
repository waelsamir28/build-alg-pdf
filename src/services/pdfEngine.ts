import { PDFDocument, degrees, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import { PaperSizeId } from '@/types/studio';

// Configure local offline worker (copied to public/pdf.worker.min.mjs)
try {
  pdfjsLib.GlobalWorkerOptions.workerSrc = './pdf.worker.min.mjs';
} catch {
  // Handled silently if initialized elsewhere
}

export const PAPER_SIZES_PT: Record<PaperSizeId, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Letter: [612, 792],
};

export function cloneBytes(bytes: Uint8Array): Uint8Array {
  return new Uint8Array(bytes);
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const value = bytes / Math.pow(1024, i);
  return `${value.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

/**
 * Parses a human page range string such as "1-3, 5, 7-9" into 0-based page indices.
 */
export function parsePageRange(input: string, totalPages: number): number[] {
  const result = new Set<number>();
  const cleaned = input.replace(/[^\d,\-–\s]/g, '').replace(/–/g, '-');
  const tokens = cleaned
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean);

  for (const token of tokens) {
    if (token.includes('-')) {
      const [startRaw, endRaw] = token.split('-').map((n) => parseInt(n.trim(), 10));
      if (Number.isFinite(startRaw) && Number.isFinite(endRaw)) {
        const s = Math.max(1, Math.min(startRaw, endRaw));
        const e = Math.min(totalPages, Math.max(startRaw, endRaw));
        for (let p = s; p <= e; p++) result.add(p - 1);
      }
    } else {
      const p = parseInt(token, 10);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages) result.add(p - 1);
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

/**
 * Loads a pdfjs document safely (always passes a cloned buffer so worker transfer never detaches caller bytes).
 */
export async function loadPdfJsDocument(bytes: Uint8Array) {
  const loadingTask = pdfjsLib.getDocument({
    data: cloneBytes(bytes),
    useSystemFonts: true,
    isEvalSupported: false,
  });
  return loadingTask.promise;
}

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  try {
    const doc = await PDFDocument.load(cloneBytes(bytes), { ignoreEncryption: true });
    return doc.getPageCount();
  } catch {
    const pdfjsDoc = await loadPdfJsDocument(bytes);
    const count = pdfjsDoc.numPages;
    await pdfjsDoc.destroy();
    return count;
  }
}

/**
 * Generates a crisp Arabic-shaped high-resolution Canvas text overlay as PNG bytes.
 * Needed because pdf-lib's built-in Helvetica font cannot shape Arabic RTL glyphs!
 */
async function renderArabicTextOverlayPng(options: {
  text: string;
  fontSize: number;
  color: string;
  opacity: number;
  width: number;
  height: number;
  align?: 'center' | 'right' | 'left';
  rotateDeg?: number;
  isWatermark?: boolean;
}): Promise<Uint8Array> {
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(16, Math.round(options.width * scale));
  canvas.height = Math.max(16, Math.round(options.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('تعذر تهيئة محرك الرسم.');

  ctx.scale(scale, scale);
  ctx.clearRect(0, 0, options.width, options.height);
  ctx.globalAlpha = Math.max(0.05, Math.min(1, options.opacity));
  ctx.fillStyle = options.color;
  ctx.font = `${options.isWatermark ? '800' : '700'} ${options.fontSize}px "Cairo", "Segoe UI", sans-serif`;
  ctx.direction = 'rtl';
  ctx.textBaseline = 'middle';

  if (options.isWatermark) {
    ctx.save();
    ctx.translate(options.width / 2, options.height / 2);
    ctx.rotate(((options.rotateDeg ?? -35) * Math.PI) / 180);
    ctx.textAlign = 'center';
    ctx.fillText(options.text, 0, 0);
    ctx.restore();
  } else {
    ctx.textAlign = options.align ?? 'center';
    const x =
      options.align === 'right'
        ? options.width - 12
        : options.align === 'left'
        ? 12
        : options.width / 2;
    ctx.fillText(options.text, x, options.height / 2);
  }

  const dataUrl = canvas.toDataURL('image/png');
  const base64 = dataUrl.split(',')[1];
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/**
 * Generates a realistic multi-page Executive Arabic/English Sample PDF using Canvas + pdf-lib
 * so users can immediately test the reader, thumbnails, merging, splitting, and booklet printing!
 */
export async function generateSamplePdfBytes(): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setTitle('ALG - PDF STUDIO — مستند تعريفي وتجريبي');
  pdfDoc.setAuthor('ALG - PDF STUDIO');
  pdfDoc.setCreator('ALG - PDF STUDIO Offline Engine');

  const pageMeta = [
    {
      num: 1,
      badge: 'غلاف المستند',
      title: 'ALG - PDF STUDIO',
      subtitle: 'منصة سطح المكتب الاحترافية لقراءة ومعالجة وطباعة ملفات PDF',
      accent: '#0284c7',
      bg: '#0f172a',
      darkCover: true,
      points: [
        'يعمل محلياً بدون إنترنت بنسبة 100% وبسرعة فائقة',
        'محرك عرض صفحات سريع مع شريط مصغرات وتكبير احترافي',
        'أدوات دمج وتقسيم وتحويل الصور وإضافة العلامات المائية',
        'نظام طباعة فوري يدعم البوكليت والوجهين وتخصيص الأزرار السريعة',
      ],
    },
    {
      num: 2,
      badge: 'الفصل الأول',
      title: 'سرعة استثنائية في القراءة والتنقل',
      subtitle: 'مصمم للتعامل مع الملفات الكبيرة (+100 صفحة) بسلاسة تامة',
      accent: '#0ea5e9',
      bg: '#ffffff',
      darkCover: false,
      points: [
        'عرض فوري عالي الدقة (HiDPI) مع دعم كامل لتكبير وتصغير الصفحات',
        'شريط مصغرات جانبي ذكي للوصول المباشر لأي صفحة خلال لحظات',
        'إمكانية تدوير زاوية الرؤية وملاءمة عرض الصفحة أو كامل الصفحة',
        'دعم السحب والإفلات المباشر لفتح المستندات فوراً',
      ],
    },
    {
      num: 3,
      badge: 'الفصل الثاني',
      title: 'منظومة الأدوات الهندسية المتكاملة',
      subtitle: 'كل ما تحتاجه لتجهيز المستندات للطباعة أو الأرشفة الرقمية',
      accent: '#10b981',
      bg: '#ffffff',
      darkCover: false,
      points: [
        'دمج عدة ملفات PDF بسهولة مع إعادة ترتيب الملفات بالسحب والإفلات',
        'تقسيم الملف واستخراج صفحات محددة بنطاق مخصص أو بالنقر المرئي',
        'تحويل صور JPG و PNG إلى PDF بمقاسات قياسية (A4, A3, A5)',
        'تصدير الصفحات كصور عالية الدقة بصيغتي PNG أو JPG مضغوطة في ZIP',
      ],
    },
    {
      num: 4,
      badge: 'الفصل الثالث',
      title: 'تنظيم الصفحات والترقيم والعلامة المائية',
      subtitle: 'تحكم كامل بكل صفحة داخل المستند مع دعم كامل للغة العربية',
      accent: '#6366f1',
      bg: '#ffffff',
      darkCover: false,
      points: [
        'تدوير أي صفحة بشكل مستقل بزاوية 90 درجة يميناً أو يساراً',
        'حذف الصفحات غير المرغوبة وإعادة ترتيب الصفحات بمرونة',
        'ترقيم تلقائي واضح للورقات مع تحديد موقع الرقم وبداية العد',
        'إضافة علامات مائية نصية عربية وإنجليزية لحماية المستندات',
      ],
    },
    {
      num: 5,
      badge: 'الفصل الرابع',
      title: 'نظام الطباعة السريعة والبوكليت (Booklet)',
      subtitle: 'اختصر وقتك في مراكز الطباعة والمكاتب بضغطة زر واحدة',
      accent: '#f59e0b',
      bg: '#ffffff',
      darkCover: false,
      points: [
        'كشف تلقائي لجميع الطابعات المثبتة على نظام ويندوز',
        'أمر جاهز لطباعة البوكليت (ترتيب الملازم تلقائياً للطي والتدبيس)',
        'أزرار سريعة لطباعة الوجهين (Duplex) وكل ورقتين في صفحة',
        'إنشاء أزرار طباعة مخصصة وحفظها دائماً داخل إعداداتك',
      ],
    },
    {
      num: 6,
      badge: 'الفصل الخامس',
      title: 'نظام التسمية والحفظ التلقائي التسلسلي',
      subtitle: 'تنظيم تلقائي لكل ملف ناتج بدون عناء إعادة التسمية',
      accent: '#0284c7',
      bg: '#ffffff',
      darkCover: false,
      points: [
        'يحفظ الملفات الناتجة تلقائياً باسم البرنامج ورقم تسلسلي متزايد',
        'مثال: ALG-PDF-STUDIO_001.pdf ثم ALG-PDF-STUDIO_002.pdf',
        'يحافظ على عداد الترقيم عبر جلسات التشغيل المختلفة',
        'إمكانية فتح الملف الناتج مباشرة داخل القارئ بعد الحفظ',
      ],
    },
    {
      num: 7,
      badge: 'المواصفات الفنية',
      title: 'جاهز للعمل المكتبي والمحمول على Windows 11',
      subtitle: 'خصوصية كاملة لأن جميع العمليات تتم داخل جهازك دون رفع أي ملف',
      accent: '#0891b2',
      bg: '#ffffff',
      darkCover: false,
      points: [
        'الترخيص محمي ومربوط بمعرف الجهاز الفريد (Hardware ID)',
        'فترة تجريبية مجانية كاملة لمدة 10 أيام عند أول تشغيل',
        'يدعم التشغيل المحلي بدون اتصال بالإنترنت بشكل دائم',
        'متوافق مع كافة طابعات الليزر والألوان و A3/A4/A5',
      ],
    },
    {
      num: 8,
      badge: 'الدعم الفني والتواصل',
      title: 'خدمة الدعم الفني والتفعيل المباشر',
      subtitle: 'تواصل معنا مباشرة لتفعيل النسخة الكاملة مدى الحياة',
      accent: '#0284c7',
      bg: '#f8fafc',
      darkCover: false,
      points: [
        'المهندس المسؤول: م / وائل الجمال',
        'رقم الهاتف والواتساب: 01222355769',
        'يمكنك طلب كود التفعيل مباشرة من تبويب تفعيل البرنامج',
        'شكراً لاختياركم ALG - PDF STUDIO كمساعدكم المكتبي الأول',
      ],
    },
  ];

  const [wPt, hPt] = PAPER_SIZES_PT.A4;
  const scale = 2;

  for (const meta of pageMeta) {
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(wPt * scale);
    canvas.height = Math.round(hPt * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.scale(scale, scale);

    // Background
    ctx.fillStyle = meta.bg;
    ctx.fillRect(0, 0, wPt, hPt);

    if (meta.darkCover) {
      const grad = ctx.createLinearGradient(0, 0, wPt, hPt);
      grad.addColorStop(0, '#090d16');
      grad.addColorStop(0.55, '#0f172a');
      grad.addColorStop(1, '#162544');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, wPt, hPt);

      // Decorative accent stripe & rings
      ctx.fillStyle = 'rgba(14,165,233,0.12)';
      ctx.beginPath();
      ctx.arc(80, 120, 170, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = 'rgba(56,189,248,0.1)';
      ctx.beginPath();
      ctx.arc(wPt - 60, hPt - 100, 190, 0, Math.PI * 2);
      ctx.fill();

      // Top bar
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(0, 0, wPt, 10);

      // Icon emblem
      ctx.fillStyle = '#0284c7';
      ctx.beginPath();
      ctx.roundRect(wPt / 2 - 44, 118, 88, 88, 22);
      ctx.fill();
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath();
      ctx.roundRect(wPt / 2 - 22, 136, 44, 52, 6);
      ctx.fill();
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(wPt / 2 - 12, 152, 24, 5);
      ctx.fillRect(wPt / 2 - 12, 164, 18, 5);

      ctx.direction = 'ltr';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 13px "Cairo", sans-serif';
      ctx.fillText('PROFESSIONAL DESKTOP EDITION', wPt / 2, 240);

      ctx.fillStyle = '#ffffff';
      ctx.font = '900 44px "Cairo", sans-serif';
      ctx.fillText(meta.title, wPt / 2, 294);

      ctx.direction = 'rtl';
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '600 19px "Cairo", sans-serif';
      ctx.fillText(meta.subtitle, wPt / 2, 344);

      // Divider
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(wPt / 2 - 70, 376, 140, 4);

      // Feature cards
      let y = 428;
      for (const pt of meta.points) {
        ctx.fillStyle = 'rgba(30,41,59,0.85)';
        ctx.strokeStyle = 'rgba(56,189,248,0.28)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(58, y, wPt - 116, 56, 12);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(wPt - 84, y + 28, 6, 0, Math.PI * 2);
        ctx.fill();

        ctx.textAlign = 'right';
        ctx.fillStyle = '#f1f5f9';
        ctx.font = '700 15px "Cairo", sans-serif';
        ctx.fillText(pt, wPt - 104, y + 34);
        y += 72;
      }

      // Footer
      ctx.textAlign = 'center';
      ctx.fillStyle = '#94a3b8';
      ctx.font = '600 13px "Cairo", sans-serif';
      ctx.fillText('الدعم الفني: م / وائل الجمال  |  01222355769', wPt / 2, hPt - 54);
      ctx.fillStyle = '#64748b';
      ctx.font = '600 12px "Cairo", sans-serif';
      ctx.fillText('صفحة 1 من 8 • مستند تجريبي مدمج لاختبار القراءة والطباعة (Booklet / 2-Up)', wPt / 2, hPt - 30);
    } else {
      // Interior clean architectural page
      ctx.fillStyle = meta.accent;
      ctx.fillRect(0, 0, wPt, 8);

      // Header bar
      ctx.fillStyle = '#f1f5f9';
      ctx.fillRect(42, 34, wPt - 84, 38);
      ctx.direction = 'ltr';
      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '800 13px "Cairo", sans-serif';
      ctx.fillText('ALG - PDF STUDIO', 56, 58);

      ctx.direction = 'rtl';
      ctx.textAlign = 'right';
      ctx.fillStyle = meta.accent;
      ctx.font = '700 13px "Cairo", sans-serif';
      ctx.fillText(meta.badge, wPt - 56, 58);

      // Big number watermark badge
      ctx.fillStyle = 'rgba(15, 23, 42, 0.05)';
      ctx.font = '900 110px "Cairo", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`0${meta.num}`, 48, 178);

      // Title
      ctx.textAlign = 'right';
      ctx.fillStyle = '#0f172a';
      ctx.font = '900 28px "Cairo", sans-serif';
      ctx.fillText(meta.title, wPt - 48, 146);

      ctx.fillStyle = '#475569';
      ctx.font = '600 15px "Cairo", sans-serif';
      ctx.fillText(meta.subtitle, wPt - 48, 180);

      // Accent rule
      ctx.fillStyle = meta.accent;
      ctx.fillRect(wPt - 148, 200, 100, 4);

      // Content block cards
      let y = 240;
      meta.points.forEach((pt, idx) => {
        ctx.fillStyle = '#f8fafc';
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(48, y, wPt - 96, 86, 12);
        ctx.fill();
        ctx.stroke();

        // Number pill
        ctx.fillStyle = meta.accent;
        ctx.beginPath();
        ctx.roundRect(wPt - 98, y + 23, 36, 36, 10);
        ctx.fill();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#ffffff';
        ctx.font = '800 16px "Cairo", sans-serif';
        ctx.fillText(`${idx + 1}`, wPt - 80, y + 47);

        ctx.textAlign = 'right';
        ctx.fillStyle = '#0f172a';
        ctx.font = '700 15.5px "Cairo", sans-serif';
        ctx.fillText(pt, wPt - 114, y + 47);
        y += 108;
      });

      // Summary visual grid box
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.roundRect(48, 694, wPt - 96, 72, 12);
      ctx.fill();
      ctx.textAlign = 'right';
      ctx.fillStyle = '#38bdf8';
      ctx.font = '800 14px "Cairo", sans-serif';
      ctx.fillText('جاهز لاختبار أوامر الطباعة الاحترافية', wPt - 68, 724);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '500 12.5px "Cairo", sans-serif';
      ctx.fillText('جرّب زر "طباعة بوكليت" لترتيب هذه الصفحات الثمانية تلقائياً كملازم جاهزة للطي والتدبيس.', wPt - 68, 748);

      // Footer
      ctx.strokeStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(48, hPt - 48);
      ctx.lineTo(wPt - 48, hPt - 48);
      ctx.stroke();

      ctx.textAlign = 'right';
      ctx.fillStyle = '#64748b';
      ctx.font = '600 11.5px "Cairo", sans-serif';
      ctx.fillText('الدعم الفني: م / وائل الجمال | 01222355769', wPt - 48, hPt - 26);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 11.5px "Cairo", sans-serif';
      ctx.fillText(`صفحة ${meta.num} من 8`, 48, hPt - 26);
    }

    const imgUrl = canvas.toDataURL('image/jpeg', 0.88);
    const imgBytes = await fetch(imgUrl).then((r) => r.arrayBuffer());
    const embedded = await pdfDoc.embedJpg(imgBytes);
    const page = pdfDoc.addPage([wPt, hPt]);
    page.drawImage(embedded, { x: 0, y: 0, width: wPt, height: hPt });
  }

  return await pdfDoc.save();
}

/**
 * Merges multiple PDF buffers in the given order.
 */
export async function mergePdfFiles(filesBytes: Uint8Array[]): Promise<Uint8Array> {
  const merged = await PDFDocument.create();
  merged.setCreator('ALG - PDF STUDIO');

  for (const raw of filesBytes) {
    const src = await PDFDocument.load(cloneBytes(raw), { ignoreEncryption: true });
    const copiedPages = await merged.copyPages(src, src.getPageIndices());
    for (const page of copiedPages) {
      merged.addPage(page);
    }
  }
  return await merged.save();
}

/**
 * Extracts selected 0-based page indices into a single new PDF.
 */
export async function extractPdfPages(
  sourceBytes: Uint8Array,
  pageIndices: number[]
): Promise<Uint8Array> {
  const src = await PDFDocument.load(cloneBytes(sourceBytes), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  out.setCreator('ALG - PDF STUDIO');

  const valid = pageIndices.filter((i) => i >= 0 && i < src.getPageCount());
  const copied = await out.copyPages(src, valid);
  copied.forEach((p) => out.addPage(p));
  return await out.save();
}

/**
 * Splits a PDF into individual single-page PDFs packaged as a ZIP archive.
 */
export async function splitPdfToZip(
  sourceBytes: Uint8Array,
  pageIndices: number[],
  baseName = 'ALG-PDF-STUDIO'
): Promise<Uint8Array> {
  const src = await PDFDocument.load(cloneBytes(sourceBytes), { ignoreEncryption: true });
  const zip = new JSZip();

  for (const idx of pageIndices) {
    if (idx < 0 || idx >= src.getPageCount()) continue;
    const single = await PDFDocument.create();
    const [copied] = await single.copyPages(src, [idx]);
    single.addPage(copied);
    const bytes = await single.save();
    zip.file(`${baseName}_page_${String(idx + 1).padStart(3, '0')}.pdf`, bytes);
  }

  return await zip.generateAsync({ type: 'uint8array' });
}

export interface ImageInputItem {
  name: string;
  dataUrl: string;
  mimeType: string;
}

/**
 * Converts JPG/PNG images into a multi-page PDF with standard page sizes (A4, A3, A5).
 */
export async function imagesToPdf(
  images: ImageInputItem[],
  options: {
    paperSize: PaperSizeId;
    orientation: 'portrait' | 'landscape';
    marginPt: number;
    fitMode: 'contain' | 'cover';
  }
): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  pdfDoc.setCreator('ALG - PDF STUDIO');

  const [baseW, baseH] = PAPER_SIZES_PT[options.paperSize];
  const pageW = options.orientation === 'landscape' ? baseH : baseW;
  const pageH = options.orientation === 'landscape' ? baseW : baseH;
  const margin = Math.max(0, options.marginPt);

  for (const img of images) {
    let embedded;
    if (img.mimeType === 'image/png' || img.dataUrl.startsWith('data:image/png')) {
      embedded = await pdfDoc.embedPng(img.dataUrl);
    } else if (
      img.mimeType === 'image/jpeg' ||
      img.mimeType === 'image/jpg' ||
      img.dataUrl.startsWith('data:image/jpeg')
    ) {
      embedded = await pdfDoc.embedJpg(img.dataUrl);
    } else {
      // Convert any other image type via canvas to PNG
      const pngUrl = await convertImageUrlToPng(img.dataUrl);
      embedded = await pdfDoc.embedPng(pngUrl);
    }

    const page = pdfDoc.addPage([pageW, pageH]);
    const boxW = Math.max(10, pageW - margin * 2);
    const boxH = Math.max(10, pageH - margin * 2);

    const imgRatio = embedded.width / embedded.height;
    const boxRatio = boxW / boxH;

    let drawW: number;
    let drawH: number;
    if (options.fitMode === 'contain') {
      if (imgRatio > boxRatio) {
        drawW = boxW;
        drawH = boxW / imgRatio;
      } else {
        drawH = boxH;
        drawW = boxH * imgRatio;
      }
    } else {
      if (imgRatio > boxRatio) {
        drawH = boxH;
        drawW = boxH * imgRatio;
      } else {
        drawW = boxW;
        drawH = boxW / imgRatio;
      }
    }

    page.drawImage(embedded, {
      x: (pageW - drawW) / 2,
      y: (pageH - drawH) / 2,
      width: drawW,
      height: drawH,
    });
  }

  return await pdfDoc.save();
}

function convertImageUrlToPng(url: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => {
      const c = document.createElement('canvas');
      c.width = image.width;
      c.height = image.height;
      const ctx = c.getContext('2d')!;
      ctx.drawImage(image, 0, 0);
      resolve(c.toDataURL('image/png'));
    };
    image.onerror = () => reject(new Error('تعذر قراءة الصورة.'));
    image.src = url;
  });
}

/**
 * Exports PDF pages to high-resolution PNG/JPG images inside a ZIP bundle.
 */
export async function exportPdfToImagesZip(
  sourceBytes: Uint8Array,
  options: {
    pageIndices: number[];
    dpi: 150 | 220 | 300;
    format: 'png' | 'jpg';
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Uint8Array> {
  const pdfjsDoc = await loadPdfJsDocument(sourceBytes);
  const zip = new JSZip();
  const scale = options.dpi / 72;
  const total = options.pageIndices.length;

  try {
    for (let i = 0; i < total; i++) {
      const pageNum = options.pageIndices[i] + 1;
      const page = await pdfjsDoc.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const ctx = canvas.getContext('2d')!;
      if (options.format === 'jpg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      await page.render({ canvasContext: ctx, viewport, canvas } as Parameters<typeof page.render>[0]).promise;

      const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), mime, options.format === 'jpg' ? 0.92 : undefined)
      );
      const arr = new Uint8Array(await blob.arrayBuffer());
      zip.file(`page_${String(pageNum).padStart(3, '0')}.${options.format}`, arr);
      canvas.width = 0;
      canvas.height = 0;
      options.onProgress?.(i + 1, total);
    }
  } finally {
    await pdfjsDoc.destroy();
  }

  return await zip.generateAsync({ type: 'uint8array' });
}

export interface OrganizePageSpec {
  originalIndex: number; // 0-based
  rotation: number; // additional degrees clockwise: 0, 90, 180, 270
  deleted: boolean;
}

export interface OrganizeWatermarkOptions {
  enabled: boolean;
  text: string;
  opacity: number;
  fontSize: number;
  color: string;
  rotateDeg: number;
}

export interface OrganizeNumberingOptions {
  enabled: boolean;
  startNumber: number;
  position: 'bottom-center' | 'bottom-right' | 'bottom-left';
  format: 'simple' | 'ofTotal';
  color: string;
  fontSize: number;
}

/**
 * Reorders, rotates, deletes pages, and stamps Arabic-safe page numbers & watermarks.
 */
export async function applyOrganizeChanges(
  sourceBytes: Uint8Array,
  pages: OrganizePageSpec[],
  numbering: OrganizeNumberingOptions,
  watermark: OrganizeWatermarkOptions
): Promise<Uint8Array> {
  const src = await PDFDocument.load(cloneBytes(sourceBytes), { ignoreEncryption: true });
  const out = await PDFDocument.create();
  out.setCreator('ALG - PDF STUDIO');

  const active = pages.filter((p) => !p.deleted);
  if (active.length === 0) {
    throw new Error('لا يمكن حفظ مستند فارغ. احتفظ بصفحة واحدة على الأقل.');
  }

  const copiedPages = await out.copyPages(
    src,
    active.map((p) => p.originalIndex)
  );

  // Pre-render watermark overlay once if enabled
  let watermarkPngBytes: Uint8Array | null = null;
  if (watermark.enabled && watermark.text.trim()) {
    watermarkPngBytes = await renderArabicTextOverlayPng({
      text: watermark.text.trim(),
      fontSize: watermark.fontSize,
      color: watermark.color,
      opacity: watermark.opacity,
      width: 595,
      height: 842,
      rotateDeg: watermark.rotateDeg,
      isWatermark: true,
    });
  }
  const watermarkImage = watermarkPngBytes ? await out.embedPng(watermarkPngBytes) : null;

  for (let i = 0; i < copiedPages.length; i++) {
    const page = copiedPages[i];
    const spec = active[i];
    const currentRot = page.getRotation().angle;
    page.setRotation(degrees((currentRot + spec.rotation) % 360));
    out.addPage(page);

    const { width, height } = page.getSize();

    if (watermarkImage) {
      page.drawImage(watermarkImage, {
        x: 0,
        y: 0,
        width,
        height,
      });
    }

    if (numbering.enabled) {
      const displayNum = numbering.startNumber + i;
      const total = numbering.startNumber + copiedPages.length - 1;
      const text =
        numbering.format === 'ofTotal' ? `صفحة ${displayNum} من ${total}` : `${displayNum}`;

      const numPng = await renderArabicTextOverlayPng({
        text,
        fontSize: numbering.fontSize,
        color: numbering.color,
        opacity: 0.92,
        width: 240,
        height: 36,
        align:
          numbering.position === 'bottom-right'
            ? 'right'
            : numbering.position === 'bottom-left'
            ? 'left'
            : 'center',
      });
      const numImg = await out.embedPng(numPng);
      const drawW = 240;
      const drawH = 36;
      const x =
        numbering.position === 'bottom-right'
          ? width - drawW - 18
          : numbering.position === 'bottom-left'
          ? 18
          : (width - drawW) / 2;

      page.drawImage(numImg, { x, y: 12, width: drawW, height: drawH });
    }
  }

  return await out.save();
}

/**
 * Generates an imposed print-ready PDF for:
 * - True saddle-stitch Booklet (order: [N,1], [2,N-1], [N-2,3], [4,N-3]...)
 * - 2 Pages Per Sheet (2-up landscape)
 * - 4 Pages Per Sheet (2x2 grid)
 * - 6 Pages Per Sheet (3x2 grid)
 */
export async function generateImposedPdf(
  sourceBytes: Uint8Array,
  options: {
    mode: 'booklet' | 'nup';
    pagesPerSheet: 1 | 2 | 4 | 6;
    paperSize: PaperSizeId;
    pageIndices?: number[];
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(cloneBytes(sourceBytes), { ignoreEncryption: true });
  const totalSrc = src.getPageCount();
  const selectedIndices =
    options.pageIndices && options.pageIndices.length > 0
      ? options.pageIndices.filter((i) => i >= 0 && i < totalSrc)
      : Array.from({ length: totalSrc }, (_, i) => i);

  if (options.mode === 'nup' && options.pagesPerSheet === 1) {
    return extractPdfPages(sourceBytes, selectedIndices);
  }

  const out = await PDFDocument.create();
  out.setCreator('ALG - PDF STUDIO Imposition Engine');

  const [baseW, baseH] = PAPER_SIZES_PT[options.paperSize];

  if (options.mode === 'booklet') {
    // Landscape sheet holding 2 side-by-side pages for folding
    const sheetW = baseH;
    const sheetH = baseW;
    const halfW = sheetW / 2;
    const pad = 14;

    const paddedCount = Math.ceil(selectedIndices.length / 4) * 4;
    const slots: Array<number | null> = Array.from({ length: paddedCount }, (_, idx) =>
      idx < selectedIndices.length ? selectedIndices[idx] : null
    );

    const embeddedPages = await out.embedPages(
      selectedIndices.map((idx) => src.getPage(idx))
    );
    const indexToEmbedded = new Map<number, (typeof embeddedPages)[number]>();
    selectedIndices.forEach((origIdx, i) => indexToEmbedded.set(origIdx, embeddedPages[i]));

    const sheetsCount = paddedCount / 2;
    for (let s = 0; s < sheetsCount; s++) {
      const sheet = out.addPage([sheetW, sheetH]);
      // Subtle center fold guide line
      sheet.drawLine({
        start: { x: halfW, y: 12 },
        end: { x: halfW, y: sheetH - 12 },
        thickness: 0.5,
        color: rgb(0.78, 0.82, 0.88),
        dashArray: [4, 4],
      });

      const isFront = s % 2 === 0;
      const pairIdx = Math.floor(s / 2);
      const leftSlot = isFront
        ? slots[paddedCount - 1 - pairIdx * 2]
        : slots[pairIdx * 2 + 1];
      const rightSlot = isFront
        ? slots[pairIdx * 2]
        : slots[paddedCount - 2 - pairIdx * 2];

      const drawHalf = (origIdx: number | null, offsetX: number) => {
        if (origIdx === null) return;
        const emb = indexToEmbedded.get(origIdx);
        if (!emb) return;
        const availW = halfW - pad * 2;
        const availH = sheetH - pad * 2;
        const ratio = Math.min(availW / emb.width, availH / emb.height);
        const w = emb.width * ratio;
        const h = emb.height * ratio;
        sheet.drawPage(emb, {
          x: offsetX + (halfW - w) / 2,
          y: (sheetH - h) / 2,
          width: w,
          height: h,
        });
      };

      drawHalf(leftSlot, 0);
      drawHalf(rightSlot, halfW);
    }

    return await out.save();
  }

  // N-up imposition (2, 4, or 6 pages per sheet)
  const cols = options.pagesPerSheet === 2 ? 2 : options.pagesPerSheet === 4 ? 2 : 3;
  const rows = options.pagesPerSheet === 2 ? 1 : 2;
  const isLandscape = options.pagesPerSheet === 2 || options.pagesPerSheet === 6;
  const sheetW = isLandscape ? baseH : baseW;
  const sheetH = isLandscape ? baseW : baseH;
  const gap = 12;
  const cellW = (sheetW - gap * (cols + 1)) / cols;
  const cellH = (sheetH - gap * (rows + 1)) / rows;

  const embeddedPages = await out.embedPages(
    selectedIndices.map((idx) => src.getPage(idx))
  );

  for (let start = 0; start < embeddedPages.length; start += options.pagesPerSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < options.pagesPerSheet; slot++) {
      const emb = embeddedPages[start + slot];
      if (!emb) break;
      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const cellX = gap + col * (cellW + gap);
      const cellY = sheetH - gap - (row + 1) * cellH - row * gap;

      // Subtle hairline border frame for cut/reading clarity
      sheet.drawRectangle({
        x: cellX,
        y: cellY,
        width: cellW,
        height: cellH,
        borderColor: rgb(0.84, 0.87, 0.91),
        borderWidth: 0.6,
      });

      const scale = Math.min((cellW - 8) / emb.width, (cellH - 8) / emb.height);
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;
      sheet.drawPage(emb, {
        x: cellX + (cellW - drawW) / 2,
        y: cellY + (cellH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }

  return await out.save();
}
