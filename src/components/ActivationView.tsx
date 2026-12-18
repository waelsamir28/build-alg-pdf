import React, { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  ShieldCheck,
  Cpu,
  Copy,
  Check,
  MessageCircle,
  KeyRound,
  Clock,
  AlertTriangle,
  Sparkles,
  Lock,
  CheckCircle2,
  X,
} from 'lucide-react';
import { LicenseState } from '@/types/studio';
import {
  APP_LICENSE_NAME,
  SUPPORT_ENGINEER,
  SUPPORT_PHONE_LOCAL,
  buildWhatsAppActivationUrl,
} from '@/services/licenseEngine';
import { desktopBridge } from '@/services/desktopBridge';
import { AlgLogo } from './AlgLogo';

interface ActivationViewProps {
  license: LicenseState;
  onLicenseUpdated: (state: LicenseState) => void;
  onNotify: (type: 'success' | 'info' | 'warning' | 'error', title: string, desc?: string) => void;
}

export const ActivationView: React.FC<ActivationViewProps> = ({
  license,
  onLicenseUpdated,
  onNotify,
}) => {
  const [inputKey, setInputKey] = useState('');
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [showCongratsModal, setShowCongratsModal] = useState(false);

  const handleCopyHwid = async () => {
    try {
      await navigator.clipboard.writeText(license.hardwareId);
      setCopied(true);
      onNotify('info', 'تم نسخ كود الجهاز', license.hardwareId);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onNotify('warning', 'تعذر النسخ التلقائي', 'يرجى تحديد الكود ونسخه يدوياً.');
    }
  };

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    if (!inputKey.trim()) {
      setErrorMsg('يرجى إدخال كود التفعيل المستلم من الدعم الفني.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await desktopBridge.activateLicense(inputKey);
      if (res.ok) {
        onLicenseUpdated(res.state);
        setInputKey('');
        setShowCongratsModal(true);
        // Trigger clean celebratory confetti burst
        try {
          confetti({
            particleCount: 85,
            spread: 75,
            origin: { y: 0.55 },
            colors: ['#38bdf8', '#0284c7', '#10b981', '#facc15', '#ffffff'],
          });
        } catch {
          // ignore if confetti blocked
        }
      } else {
        setErrorMsg(res.error || 'كود التفعيل غير صحيح.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const progressPct =
    license.status === 'activated'
      ? 100
      : Math.max(0, Math.min(100, (license.daysRemaining / license.trialTotalDays) * 100));

  return (
    <div className="max-w-4xl mx-auto p-4 sm:p-6 lg:p-8 space-y-6">
      {/* Status Banner */}
      <div
        className={`rounded-2xl border p-6 shadow-lg flex flex-col sm:flex-row items-start sm:items-center justify-between gap-5 ${
          license.status === 'activated'
            ? 'bg-gradient-to-l from-emerald-950/90 via-slate-900 to-slate-900 border-emerald-500/40 text-white'
            : license.status === 'trial'
            ? 'bg-gradient-to-l from-sky-950/90 via-slate-900 to-slate-900 border-sky-500/40 text-white'
            : 'bg-gradient-to-l from-rose-950/90 via-slate-900 to-slate-900 border-rose-500/40 text-white'
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`w-14 h-14 rounded-2xl flex items-center justify-center shrink-0 border ${
              license.status === 'activated'
                ? 'bg-emerald-500/20 border-emerald-400/40'
                : license.status === 'trial'
                ? 'bg-sky-500/20 border-sky-400/40'
                : 'bg-rose-500/20 border-rose-400/40'
            }`}
          >
            {license.status === 'activated' ? (
              <ShieldCheck className="w-8 h-8 text-emerald-400" />
            ) : license.status === 'trial' ? (
              <Clock className="w-8 h-8 text-sky-400" />
            ) : (
              <AlertTriangle className="w-8 h-8 text-rose-400" />
            )}
          </div>
          <div>
            <h2 className="text-xl font-black mb-1">
              {license.status === 'activated'
                ? 'نسخة مفعلة بالكامل مدى الحياة'
                : license.status === 'trial'
                ? `الفترة التجريبية المجانية (${license.daysRemaining} ${
                    license.daysRemaining === 1 ? 'يوم متبقي' : 'أيام متبقية'
                  })`
                : license.status === 'tampered'
                ? 'تم رصد تلاعب في تاريخ النظام'
                : 'انتهت الفترة التجريبية المجانية'}
            </h2>
            <p className="text-xs sm:text-sm text-slate-300">
              {license.status === 'activated'
                ? `شكراً لاختيارك ${APP_LICENSE_NAME}. تم تفعيل جميع المميزات بشكل دائم لهذا الجهاز.`
                : license.status === 'trial'
                ? `بدأت في ${license.installDate} • تنتهي في ${license.expiryDate}`
                : 'يرجى التواصل مع الدعم الفني للحصول على كود التفعيل الدائم المرتبط بمعرف جهازك.'}
            </p>
          </div>
        </div>

        <div className="w-full sm:w-44 shrink-0">
          <div className="flex justify-between text-[11px] font-bold text-slate-300 mb-1.5">
            <span>حالة الترخيص</span>
            <span className="tabular-nums">
              {license.status === 'activated'
                ? 'مفعّل'
                : `${license.daysRemaining} / ${license.trialTotalDays} يوم`}
            </span>
          </div>
          <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden border border-slate-700">
            <div
              className={`h-full rounded-full transition-all duration-500 ${
                license.status === 'activated'
                  ? 'bg-emerald-400'
                  : license.status === 'trial'
                  ? 'bg-sky-400'
                  : 'bg-rose-500'
              }`}
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Main Activation Form Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Hardware ID & WhatsApp Request */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-sky-500/12 border border-sky-500/30 flex items-center justify-center">
              <Cpu className="w-5 h-5 text-sky-500" />
            </div>
            <div>
              <h3 className="text-base font-black text-slate-900 dark:text-white">
                بيانات الجهاز والبرنامج
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                أرسل كود الجهاز للدعم الفني للحصول على سيريال التفعيل
              </p>
            </div>
          </div>

          {/* Fixed Program Name Field */}
          <div>
            <label className="flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              اسم البرنامج (ثابت)
            </label>
            <input
              type="text"
              readOnly
              dir="ltr"
              value={APP_LICENSE_NAME}
              className="w-full rounded-xl bg-slate-100 dark:bg-slate-900/80 border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-sm font-black text-slate-900 dark:text-sky-300 tracking-wide cursor-not-allowed select-all"
            />
          </div>

          {/* Hardware ID Field */}
          <div>
            <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
              كود الجهاز الفريد (Hardware ID)
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                readOnly
                dir="ltr"
                value={license.hardwareId}
                className="flex-1 rounded-xl bg-slate-50 dark:bg-slate-950 border border-sky-500/40 px-4 py-3 text-sm font-black tracking-wider text-sky-600 dark:text-sky-300 tabular-nums select-all focus:outline-none"
              />
              <button
                type="button"
                onClick={handleCopyHwid}
                className="px-4 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-white text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 border border-slate-700"
              >
                {copied ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'تم النسخ' : 'نسخ'}</span>
              </button>
            </div>
          </div>

          {/* Request via WhatsApp */}
          <div className="pt-2 space-y-2.5">
            <button
              type="button"
              onClick={() => desktopBridge.openExternal(buildWhatsAppActivationUrl(license.hardwareId))}
              className="w-full flex items-center justify-center gap-2.5 py-3.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-sm font-black shadow-lg shadow-emerald-900/25 transition-all cursor-pointer"
            >
              <MessageCircle className="w-5 h-5" />
              <span>طلب الكود واتساب ({SUPPORT_PHONE_LOCAL})</span>
            </button>
            <p className="text-[11px] text-center text-slate-500 dark:text-slate-400">
              يفتح محادثة واتساب جاهزة مع {SUPPORT_ENGINEER} تتضمن اسم البرنامج وكود جهازك تلقائياً.
            </p>
          </div>
        </div>

        {/* Serial Activation Input */}
        <div className="lg:col-span-6 bg-white dark:bg-[#11192c] border border-slate-200 dark:border-slate-800 rounded-2xl p-6 shadow-sm flex flex-col justify-between space-y-5">
          <div className="space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-500/12 border border-emerald-500/30 flex items-center justify-center">
                <KeyRound className="w-5 h-5 text-emerald-500" />
              </div>
              <div>
                <h3 className="text-base font-black text-slate-900 dark:text-white">
                  إدخال كود التفعيل الدائم
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  التحقق يتم محلياً بالكامل بدون إنترنت باستخدام التشفير الرقمي
                </p>
              </div>
            </div>

            {license.status === 'activated' ? (
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/35 p-5 text-center space-y-3 my-4">
                <CheckCircle2 className="w-12 h-12 text-emerald-500 mx-auto" />
                <div className="text-base font-black text-emerald-700 dark:text-emerald-300">
                  برنامجك مفعّل بالكامل مدى الحياة
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  تاريخ التفعيل: {license.activatedAt}
                </p>
                {license.activationKey && (
                  <div
                    dir="ltr"
                    className="inline-block px-4 py-1.5 rounded-lg bg-slate-900 text-emerald-300 text-xs font-extrabold tracking-widest tabular-nums border border-emerald-500/30"
                  >
                    {license.activationKey}
                  </div>
                )}
              </div>
            ) : (
              <form onSubmit={handleActivate} className="space-y-4">
                <div>
                  <label className="block text-xs font-extrabold text-slate-700 dark:text-slate-200 mb-1.5">
                    كود التفعيل (Activation Serial Key)
                  </label>
                  <input
                    type="text"
                    dir="ltr"
                    value={inputKey}
                    onChange={(e) => {
                      setInputKey(e.target.value.toUpperCase());
                      setErrorMsg('');
                    }}
                    placeholder="ALG-XXXX-XXXX-XXXX-XXXX"
                    className="w-full rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 px-4 py-3 text-center text-sm font-black tracking-widest text-slate-900 dark:text-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                {errorMsg && (
                  <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-300 text-xs font-bold">
                    <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-3.5 px-5 rounded-xl bg-gradient-to-l from-sky-500 to-blue-600 hover:from-sky-400 hover:to-blue-500 text-white text-sm font-black shadow-lg shadow-sky-900/25 cursor-pointer disabled:opacity-60 transition-all"
                >
                  <ShieldCheck className="w-5 h-5" />
                  <span>{submitting ? 'جاري التحقق والتفعيل...' : 'تفعيل النسخة الكاملة الآن'}</span>
                </button>
              </form>
            )}
          </div>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
            <span>حماية ضد تعديل تاريخ النظام</span>
            <span className="font-bold text-slate-700 dark:text-slate-300">
              تشفير HMAC-SHA256 / AES-256
            </span>
          </div>
        </div>
      </div>

      {/* Floating Congratulations Activation Modal */}
      <AnimatePresence>
        {showCongratsModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/75 backdrop-blur-md"
          >
            <motion.div
              initial={{ scale: 0.85, y: 24, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 12, opacity: 0 }}
              transition={{ type: 'spring', stiffness: 320, damping: 24 }}
              className="relative max-w-md w-full rounded-3xl overflow-hidden border border-emerald-400/40 shadow-2xl shadow-emerald-950/60"
              style={{
                background: 'linear-gradient(145deg, #090d16 0%, #0f172a 55%, #064e3b 100%)',
              }}
            >
              <button
                type="button"
                onClick={() => setShowCongratsModal(false)}
                className="absolute top-4 left-4 p-2 rounded-full text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="p-8 text-center space-y-5">
                <div className="relative w-20 h-20 mx-auto flex items-center justify-center">
                  <div className="absolute inset-0 rounded-2xl bg-emerald-500/25 blur-xl animate-pulse" />
                  <div className="relative w-20 h-20 rounded-2xl bg-slate-900 border border-emerald-400/50 flex items-center justify-center shadow-lg">
                    <AlgLogo size={48} />
                  </div>
                </div>

                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-extrabold">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تهانينا — تم التفعيل بنجاح</span>
                </div>

                <div className="space-y-2">
                  <h3 className="text-2xl font-black text-white">
                    نسخة مفعلة بالكامل مدى الحياة
                  </h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    تم تفعيل برنامج <strong dir="ltr" className="text-sky-300">{APP_LICENSE_NAME}</strong>{' '}
                    بنجاح على جهازك. استمتع الآن بجميع الأدوات والطباعة الاحترافية بدون أي قيود!
                  </p>
                </div>

                <div className="rounded-xl bg-slate-950/60 border border-emerald-500/25 px-4 py-3 text-xs text-slate-300 flex items-center justify-between">
                  <span>الدعم الفني المباشر:</span>
                  <span className="font-extrabold text-emerald-300">
                    {SUPPORT_ENGINEER} | {SUPPORT_PHONE_LOCAL}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => setShowCongratsModal(false)}
                  className="w-full py-3 rounded-xl bg-gradient-to-l from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-slate-950 text-sm font-black shadow-lg cursor-pointer transition-all"
                >
                  متابعة العمل على البرنامج
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
