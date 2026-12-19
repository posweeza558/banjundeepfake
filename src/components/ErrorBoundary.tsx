import React from 'react';
import { ShieldAlert, RotateCcw } from 'lucide-react';

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<{ children: React.ReactNode }, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด',
    };
  }

  componentDidCatch(error: Error): void {
    console.error('CyberRescue UI Error:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-[#f5f5f7] p-6">
          <div className="w-full max-w-md bg-white rounded-2xl border border-[#e5e5ea] p-6 text-center shadow-sm">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl bg-[#fef3f2] text-[#b42318]">
              <ShieldAlert className="h-6 w-6" />
            </div>
            <h1 className="text-lg font-semibold text-[#1f1f24]">เกิดข้อผิดพลาดในการแสดงผล</h1>
            <p className="mt-2 text-sm text-[#5c5c66] break-words">
              {this.state.message.includes('permission') || this.state.message.includes('PERMISSION')
                ? 'ไม่สามารถเข้าถึงข้อมูลบางส่วนได้ กรุณาตรวจสอบสิทธิ์หรือเข้าสู่ระบบใหม่อีกครั้ง'
                : 'ระบบพบปัญหาชั่วคราว กรุณารีโหลดหน้าจอเพื่อใช้งานต่อ'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#5b3fd4] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#4c32b8] transition-colors"
            >
              <RotateCcw className="h-4 w-4" />
              รีโหลดแอป
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
