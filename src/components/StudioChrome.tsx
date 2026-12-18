import React from 'react';
import {
  LayoutGrid,
  BookOpen,
  ShieldCheck,
  Sun,
  Moon,
  Minus,
  Square,
  Copy,
  X,
  Clock,
  AlertTriangle,
  MessageCircle,
  HardDrive,
} from 'lucide-react';
import { AlgLogo } from './AlgLogo';
import { LicenseState, MainTab } from '@/types/studio';
import {
  APP_LICENSE_NAME,
  SUPPORT_ENGINEER,
  SUPPORT_PHONE_LOCAL,
  buildWhatsAppSupportUrl,
} from '@/services/licenseEngine';
import { desktopBridge } from '@/services/desktopBridge';

interface TitlebarProps {
  license: LicenseState;
  isMaximized: boolean;
  onMinimize: () => void;
  onMaximize: () => void;
  onClose: () => void;
  onOpenActivation: () => void;
}

export const CustomTitlebar: React.FC<TitlebarProps> = ({
  license,
  isMaximized,
  onMinimize,
  onMaximize,
  onClose,
  onOpenActivation,
}) => {
  return (
    <div className="drag-region h-9 w-full bg-[#090d16] border-b border-slate-800/80 flex items-center justify-between px-3 shrink-0 select-none z-40">
      {/* Right side in RTL: Logo + Name + License Status */}
      <div className="flex items-center gap-3 min-w-0">
        <div className="flex items-center gap-2">
          <AlgLogo size={20} />
          <span
            dir="ltr"
            className="text-[12.5px] font-extrabold tracking-wide text-slate-100 whitespace-nowrap"
          >
            {APP_LICENSE_NAME}
          </span>
        </div>

        <span className="hidden sm:inline-block h-3.5 w-px bg-slate-700/80" />

        {/* License Status Pill */}
        <button
          type="button"
          onClick={onOpenActivation}
          className={`no-drag flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-bold transition-all cursor-pointer border ${
            license.status === 'activated'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35 hover:bg-emerald-500/25'
              : license.status === 'trial'
              ? 'bg-sky-500/15 text-sky-300 border-sky-500/35 hover:bg-sky-500/25'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/40 hover:bg-rose-500/25'
          }`}
          title="إدارة ترخيص وتفعيل البرنامج"
        >
          {license.status === 'activated' ? (
            <>
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
              <span>نسخة مفعلة بالكامل</span>
            </>
          ) : license.status === 'trial' ? (
            <>
              <Clock className="w-3.5 h-3.5 text-sky-400" />
              <span className="tabular-nums">
                فترة تجريبية: {license.daysRemaining}{' '}
                {license.daysRemaining === 1
                  ? 'يوم متبقي'
                  : license.daysRemaining <= 10
                  ? 'أيام متبقية'
                  : 'يوماً متبقياً'}
              </span>
            </>
          ) : (
            <>
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>
                {license.status === 'tampered'
                  ? 'تنبيه في تاريخ النظام'
                  : 'انتهت الفترة التجريبية — فعّل الآن'}
              </span>
            </>
          )}
        </button>
      </div>

      {/* Left side in RTL: Native Windows 11 Caption Buttons */}
      <div className="no-drag flex items-center h-full -ml-3" dir="ltr">
        <button
          type="button"
          onClick={onMinimize}
          className="h-full w-11 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          title="تصغير"
          aria-label="تصغير"
        >
          <Minus className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onMaximize}
          className="h-full w-11 flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800/80 transition-colors cursor-pointer"
          title={isMaximized ? 'استعادة' : 'تكبير'}
          aria-label={isMaximized ? 'استعادة' : 'تكبير'}
        >
          {isMaximized ? (
            <Copy className="w-3 h-3 rotate-180" />
          ) : (
            <Square className="w-3 h-3" />
          )}
        </button>
        <button
          type="button"
          onClick={onClose}
          className="h-full w-12 flex items-center justify-center text-slate-400 hover:text-white hover:bg-[#e81123] transition-colors cursor-pointer"
          title="إغلاق"
          aria-label="إغلاق"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

interface HeaderProps {
  activeTab: MainTab;
  onChangeTab: (tab: MainTab) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  hasActiveDoc: boolean;
  activeDocPages?: number;
}

export const StudioHeader: React.FC<HeaderProps> = ({
  activeTab,
  onChangeTab,
  isDark,
  onToggleTheme,
  hasActiveDoc,
  activeDocPages,
}) => {
  const navItems: Array<{ id: MainTab; label: string; icon: React.ReactNode; badge?: string }> = [
    {
      id: 'tools',
      label: 'لوحة الأدوات',
      icon: <LayoutGrid className="w-4 h-4" />,
    },
    {
      id: 'reader',
      label: 'القارئ والطباعة',
      icon: <BookOpen className="w-4 h-4" />,
      badge: hasActiveDoc && activeDocPages ? `${activeDocPages} ص` : undefined,
    },
    {
      id: 'activation',
      label: 'تفعيل البرنامج',
      icon: <ShieldCheck className="w-4 h-4" />,
    },
  ];

  return (
    <header
      className="w-full shrink-0 border-b border-slate-700/60 shadow-lg z-30"
      style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #16233b 52%, #1e293b 100%)',
      }}
    >
      <div className="max-w-[1600px] mx-auto px-4 lg:px-6 h-16 flex items-center justify-between gap-4">
        {/* Brand Identity */}
        <div
          onClick={() => onChangeTab('tools')}
          className="flex items-center gap-3 cursor-pointer shrink-0 group"
        >
          <div className="w-10 h-10 rounded-xl bg-slate-900/90 border border-sky-400/25 shadow-inner flex items-center justify-center group-hover:border-sky-400/50 transition-colors">
            <AlgLogo size={28} />
          </div>
          <div className="leading-tight">
            <div className="flex items-center gap-2">
              <h1
                dir="ltr"
                className="text-base sm:text-[17px] font-black tracking-wide text-white"
              >
                {APP_LICENSE_NAME}
              </h1>
              <span className="hidden md:inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-sky-500/20 border border-sky-400/30 text-[10px] font-bold text-sky-300">
                <HardDrive className="w-2.5 h-2.5" />
                OFFLINE 100%
              </span>
            </div>
            <p className="text-[11px] font-medium text-slate-300/90 hidden sm:block">
              استوديو قراءة ومعالجة وطباعة ملفات PDF الاحترافي لنظام ويندوز
            </p>
          </div>
        </div>

        {/* Navigation Tabs */}
        <nav className="flex items-center gap-1.5 bg-slate-950/45 p-1 rounded-xl border border-slate-700/60 overflow-x-auto">
          {navItems.map((item) => {
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                className={`relative flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-lg text-xs sm:text-[13px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-gradient-to-l from-sky-500 to-blue-600 text-white shadow-md shadow-sky-900/40'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
                }`}
              >
                {item.icon}
                <span>{item.label}</span>
                {item.badge && (
                  <span
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-extrabold tabular-nums ${
                      isActive
                        ? 'bg-white/20 text-white'
                        : 'bg-sky-500/20 text-sky-300'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* Theme Switcher */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/70 hover:bg-slate-800 border border-slate-700/80 text-slate-200 text-xs font-bold transition-all cursor-pointer"
            title={isDark ? 'التبديل للوضع النهاري' : 'التبديل للوضع الليلي'}
          >
            {isDark ? (
              <>
                <Sun className="w-4 h-4 text-amber-400" />
                <span className="hidden lg:inline">الوضع النهاري</span>
              </>
            ) : (
              <>
                <Moon className="w-4 h-4 text-sky-400" />
                <span className="hidden lg:inline">الوضع الليلي</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
};

export const StudioFooter: React.FC = () => {
  return (
    <footer className="w-full shrink-0 bg-[#0f172a] border-t border-slate-800/90 px-4 lg:px-6 py-2.5 z-30">
      <div className="max-w-[1600px] mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2.5 text-slate-300">
          <AlgLogo size={18} />
          <span dir="ltr" className="font-extrabold text-white tracking-wide">
            {APP_LICENSE_NAME}
          </span>
          <span className="text-slate-600">•</span>
          <span className="text-slate-400 font-medium">
            الإصدار المكتبي الاحترافي 1.0 • معالجة محلية بدون إنترنت
          </span>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <span className="text-slate-200 font-bold tracking-normal">
            الدعم الفني: {SUPPORT_ENGINEER} |{' '}
            <span dir="ltr" className="inline-block tabular-nums text-sky-300">
              {SUPPORT_PHONE_LOCAL}
            </span>
          </span>

          <button
            type="button"
            onClick={() => desktopBridge.openExternal(buildWhatsAppSupportUrl())}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-[11.5px] transition-all shadow-sm cursor-pointer"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>تواصل واتساب</span>
          </button>
        </div>
      </div>
    </footer>
  );
};
