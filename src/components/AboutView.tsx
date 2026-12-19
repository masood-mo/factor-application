import React from 'react';
import {
  Building2,
  Info,
  User,
  Tag,
  Calendar,
  Smartphone,
  Cloud,
  CheckCircle2,
  HelpCircle,
  Phone,
  MapPin,
  Database
} from 'lucide-react';
import { LodgeSettings } from '../types';
import { APP_INFO } from '../constants/appInfo';
import { HelpSectionId } from '../constants/helpContent';

interface AboutViewProps {
  settings: LodgeSettings;
  onOpenHelp: (section?: HelpSectionId) => void;
  onOpenBackupRestore?: () => void;
}

export const AboutView: React.FC<AboutViewProps> = ({
  settings,
  onOpenHelp,
  onOpenBackupRestore
}) => {
  const lodgeName = settings.lodgeName || APP_INFO.owner;

  const specs = [
    { label: 'نسخه برنامه', value: `نسخه ${APP_INFO.version}`, icon: Tag, mono: true },
    { label: 'نویسنده و توسعه‌دهنده', value: APP_INFO.author, icon: User },
    { label: 'مالک', value: lodgeName, icon: Building2 },
    { label: 'آخرین بروزرسانی', value: APP_INFO.releaseDate, icon: Calendar },
    { label: 'پلتفرم اجرا', value: APP_INFO.platform, icon: Smartphone },
    { label: 'ذخیره‌سازی اطلاعات', value: APP_INFO.storage, icon: Cloud }
  ];

  return (
    <div className="max-w-5xl mx-auto py-6 px-4 sm:px-6 space-y-6">
      {/* Page Title */}
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-lg sm:text-xl font-black text-amber-950 flex items-center gap-2">
          <Info className="w-5 h-5 text-amber-800" />
          معرفی برنامه
        </h2>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenHelp('sales_invoice_form')}
            className="flex items-center gap-1.5 bg-amber-800 hover:bg-amber-900 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
          >
            <HelpCircle className="w-4 h-4 text-amber-300" />
            <span>راهنمای برنامه</span>
          </button>
          {onOpenBackupRestore && (
            <button
              type="button"
              onClick={onOpenBackupRestore}
              className="flex items-center gap-1.5 bg-slate-900 hover:bg-slate-800 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Database className="w-4 h-4 text-amber-300" />
              <span className="hidden sm:inline">پشتیبان‌گیری</span>
            </button>
          )}
        </div>
      </div>

      {/* Hero Identity Card */}
      <div className="bg-slate-900 text-white rounded-3xl p-6 sm:p-8 shadow-md overflow-hidden relative">
        <div className="flex flex-col sm:flex-row items-start sm:items-center gap-5">
          {settings.lodgeLogo ? (
            <img
              src={settings.lodgeLogo}
              alt={lodgeName}
              className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover bg-white p-1 border border-amber-400/30 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl bg-amber-800 text-amber-200 flex items-center justify-center shrink-0">
              <Building2 className="w-8 h-8 sm:w-10 sm:h-10" />
            </div>
          )}

          <div className="space-y-2 min-w-0">
            <div className="flex flex-wrap items-center gap-2.5">
              <h3 className="text-lg sm:text-2xl font-black tracking-tight">{APP_INFO.name}</h3>
              <span className="bg-amber-400/20 text-amber-300 border border-amber-400/30 text-xs font-mono font-bold px-2.5 py-0.5 rounded-lg dir-ltr">
                v{APP_INFO.version}
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 leading-relaxed max-w-3xl">
              {APP_INFO.description}
            </p>
          </div>
        </div>
      </div>

      {/* General Specifications Grid */}
      <div className="bg-white rounded-3xl border border-amber-900/15 shadow-xs overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-100 bg-amber-50/40">
          <h3 className="text-sm font-black text-amber-950">مشخصات کلی</h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 divide-y sm:divide-y-0 sm:gap-px bg-slate-100">
          {specs.map((spec) => {
            const Icon = spec.icon;
            return (
              <div key={spec.label} className="bg-white p-4 flex items-start gap-3">
                <div className="w-9 h-9 rounded-xl bg-amber-50 text-amber-800 border border-amber-200/80 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-slate-400">{spec.label}</p>
                  <p className={`text-xs sm:text-sm font-black text-slate-900 mt-0.5 ${spec.mono ? 'font-mono' : ''}`}>
                    {spec.value}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Core Modules List */}
      <div className="bg-white rounded-3xl border border-amber-900/15 shadow-xs p-5 sm:p-6 space-y-4">
        <h3 className="text-sm font-black text-amber-950 pb-2 border-b border-slate-100">
          امکانات اصلی سیستم
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {APP_INFO.features.map((feat, idx) => (
            <div
              key={idx}
              className="flex items-start gap-2.5 bg-slate-50/70 border border-slate-100 rounded-2xl px-3.5 py-2.5 text-xs text-slate-700 leading-relaxed"
            >
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span>{feat}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Lodge Contact Details (if configured) */}
      {(settings.phone || settings.address) && (
        <div className="bg-white rounded-3xl border border-amber-900/15 shadow-xs p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          {settings.phone && (
            <div className="flex items-center gap-2 text-slate-700">
              <Phone className="w-4 h-4 text-amber-800 shrink-0" />
              <span className="font-bold text-slate-500">تماس:</span>
              <span className="font-mono font-bold dir-ltr">{settings.phone}</span>
            </div>
          )}
          {settings.address && (
            <div className="flex items-center gap-2 text-slate-700">
              <MapPin className="w-4 h-4 text-amber-800 shrink-0" />
              <span className="font-bold text-slate-500">نشانی:</span>
              <span className="font-semibold">{settings.address}</span>
            </div>
          )}
        </div>
      )}

      {/* Copyright Note */}
      <p className="text-center text-[11px] text-slate-400">
        تمام حقوق این برنامه متعلق به {lodgeName} ({APP_INFO.author}) است — نسخه {APP_INFO.version}
      </p>
    </div>
  );
};
