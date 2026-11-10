'use client';

import React, { Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck, AlertCircle, ArrowRight, Lock, MapPin, Sparkles } from 'lucide-react';

function LoginContent() {
  const searchParams = useSearchParams();
  const error = searchParams.get('error');
  const unauthorizedEmail = searchParams.get('email');

  return (
    <div className="min-h-screen bg-gradient-to-br from-sky-50 via-slate-50 to-blue-50 flex flex-col justify-center items-center p-4 sm:p-6 font-sans">
      <div className="w-full max-w-md">
        {/* 頂部 Logo 與標題 */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-3xl bg-white shadow-md border border-sky-100 text-3xl mb-4 text-sky-600">
            ✈️
          </div>
          <h1 className="text-2xl sm:text-3xl font-black tracking-tight text-slate-900">
            EuroTrip 2026
          </h1>
          <p className="text-slate-500 text-sm mt-1.5 flex items-center justify-center gap-1.5">
            <MapPin className="w-4 h-4 text-sky-500" />
            歐洲自由行旅程規劃與即時記帳
          </p>
        </div>

        {/* 登入卡片 */}
        <div className="bg-white/95 backdrop-blur-md rounded-3xl p-6 sm:p-8 shadow-xl border border-slate-200/80">
          <div className="flex items-center gap-2 mb-6 pb-4 border-b border-slate-100">
            <div className="p-2 rounded-xl bg-sky-50 text-sky-600">
              <Lock className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-slate-800">私人行程存取驗證</h2>
              <p className="text-xs text-slate-500">僅供受邀之旅伴成員存取</p>
            </div>
          </div>

          {/* 未授權 Email 警示 */}
          {error === 'unauthorized' && (
            <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-900 text-xs sm:text-sm">
              <div className="flex items-start gap-2.5">
                <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="font-bold">⚠️ 存取受限（尚未加入成員白名單）</p>
                  <p className="text-rose-700 text-xs leading-relaxed">
                    您的 Google 帳號{' '}
                    <span className="font-mono font-bold bg-white/70 px-1.5 py-0.5 rounded border border-rose-200 text-rose-900">
                      {unauthorizedEmail || '此帳號'}
                    </span>{' '}
                    不在本次旅行的受邀名單中。請聯繫旅伴將您的 Gmail 加入授權，或切換至已登記的帳號。
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* 其他一般錯誤提示 */}
          {error && error !== 'unauthorized' && (
            <div className="mb-6 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0" />
              <span>
                {error === 'missing_code' || error === 'access_denied'
                  ? '登入已取消或已中斷，請重試。'
                  : `登入失敗：${decodeURIComponent(error)}`}
              </span>
            </div>
          )}

          {/* 說明文字 */}
          <p className="text-slate-600 text-xs leading-relaxed mb-6">
            本系統串接 Google Sheets 雲端資料庫與私人足跡紀錄，請點擊下方按鈕以受邀的 Google 帳號完成身分驗證。
          </p>

          {/* Google 登入按鈕 */}
          <a
            href="/api/auth/login"
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-300 shadow-sm hover:shadow transition-all font-bold text-slate-700 text-sm active:scale-[0.98] group cursor-pointer"
          >
            {/* Google 官方多彩 SVG 圖示 */}
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            <span>{error === 'unauthorized' ? '切換其他 Google 帳號登入' : '使用 Google 帳號登入'}</span>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:translate-x-0.5 transition-transform" />
          </a>

          {/* 隱私與安全性註釋 */}
          <div className="mt-6 pt-5 border-t border-slate-100 flex items-center justify-center gap-1.5 text-[11px] text-slate-600">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
            <span>僅讀取公開基本資料與電子郵件進行白名單比對</span>
          </div>
        </div>

        {/* 底部頁腳 */}
        <p className="text-center text-xs text-slate-600 mt-6 flex items-center justify-center gap-1">
          <Sparkles className="w-3 h-3 text-sky-400" /> EuroTrip Travel Companion 2026
        </p>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-slate-50 text-slate-600 text-sm">
          載入登入介面中...
        </div>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
