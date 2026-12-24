import { useState, type FormEvent } from 'react';
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
} from 'firebase/auth';
import {
  AlertCircle,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  MessageSquareLock,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { DEMO_ASSETS } from '../lib/chatService';
import {
  ensureAccountAndSettings,
  isValidHandle,
  normalizeHandleInput,
} from '../lib/cyberRescueService';
import { CyberRescueLogo } from './Common';
import { SystemPipelineDiagram } from './SystemPipelineDiagram';

type AuthMode = 'login' | 'register';

interface ExtractedErrorInfo {
  code: string;
  operationType?: string;
  path?: string;
}

function extractFirebaseErrorInfo(err: unknown): ExtractedErrorInfo {
  if (!err || typeof err !== 'object') {
    return { code: 'unknown' };
  }
  const directCode = (err as { code?: unknown }).code;
  if (typeof directCode === 'string' && directCode.trim()) {
    return { code: directCode.trim() };
  }

  const rawMsg = err instanceof Error ? err.message : String(err);

  // Parse structured JSON thrown by handleFirestoreError without exposing PII
  if (rawMsg.startsWith('{') && rawMsg.endsWith('}')) {
    try {
      const parsed = JSON.parse(rawMsg) as {
        error?: string;
        operationType?: string;
        path?: string | null;
      };
      const inner = String(parsed.error || '');
      let derivedCode = 'firestore-error';
      if (/permission[-_ ]denied|missing or insufficient permissions/i.test(inner)) {
        derivedCode = 'permission-denied';
      } else if (/unauthenticated/i.test(inner)) {
        derivedCode = 'unauthenticated';
      } else if (/unavailable|offline/i.test(inner)) {
        derivedCode = 'unavailable';
      } else if (/resource-exhausted|quota/i.test(inner)) {
        derivedCode = 'resource-exhausted';
      } else if (/failed-precondition/i.test(inner)) {
        derivedCode = 'failed-precondition';
      } else if (/invalid-argument/i.test(inner)) {
        derivedCode = 'invalid-argument';
      }
      return {
        code: derivedCode,
        operationType: parsed.operationType,
        path: parsed.path || undefined,
      };
    } catch {
      // Fall through to message pattern matching
    }
  }

  if (/OPERATION_NOT_ALLOWED/i.test(rawMsg)) return { code: 'auth/operation-not-allowed' };
  if (/PASSWORD_LOGIN_DISABLED/i.test(rawMsg)) return { code: 'auth/password-login-disabled' };
  if (/EMAIL_EXISTS/i.test(rawMsg)) return { code: 'auth/email-already-in-use' };
  if (/WEAK_PASSWORD/i.test(rawMsg)) return { code: 'auth/weak-password' };
  if (/INVALID_EMAIL/i.test(rawMsg)) return { code: 'auth/invalid-email' };
  if (/ADMIN_ONLY_OPERATION/i.test(rawMsg)) return { code: 'auth/admin-restricted-operation' };
  if (/permission[-_ ]denied|insufficient permissions/i.test(rawMsg)) {
    return { code: 'permission-denied' };
  }

  return { code: 'unknown' };
}

function mapAuthError(info: ExtractedErrorInfo): string {
  const { code, operationType, path } = info;
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return `อีเมลหรือรหัสผ่านไม่ถูกต้อง กรุณาตรวจสอบอีกครั้ง (${code})`;
    case 'auth/email-already-in-use':
      return `อีเมลนี้ถูกใช้งานแล้ว กรุณาเข้าสู่ระบบแทน (${code})`;
    case 'auth/weak-password':
      return `รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร (${code})`;
    case 'auth/invalid-email':
      return `รูปแบบอีเมลไม่ถูกต้อง (${code})`;
    case 'auth/missing-password':
      return `กรุณากรอกรหัสผ่าน (${code})`;
    case 'auth/popup-closed-by-user':
      return 'ยกเลิกการเข้าสู่ระบบด้วย Google';
    case 'auth/popup-blocked':
      return `เบราว์เซอร์บล็อกหน้าต่างเข้าสู่ระบบ Google กรุณาอนุญาต Pop-up (${code})`;
    case 'auth/unauthorized-domain':
      return `โดเมนนี้ยังไม่ได้รับอนุญาตใน Firebase Authentication → Authorized domains (${code})`;
    case 'auth/operation-not-allowed':
    case 'auth/password-login-disabled':
    case 'auth/admin-restricted-operation':
      return `ระบบสมัคร/เข้าสู่ระบบด้วยอีเมลและรหัสผ่านยังไม่ถูกเปิดใช้งานใน Firebase Console (${code}) — กรุณาเปิด Sign-in method: Email/Password หรือกด "เข้าสู่ระบบด้วย Google"`;
    case 'auth/configuration-not-found':
      return `ไม่พบการตั้งค่า Firebase Authentication สำหรับโปรเจกต์นี้ (${code})`;
    case 'auth/invalid-api-key':
      return `Firebase Web API Key ไม่ถูกต้องหรือถูกจำกัดโดเมน (${code})`;
    case 'auth/user-disabled':
      return `บัญชีผู้ใช้นี้ถูกปิดใช้งานชั่วคราว (${code})`;
    case 'auth/network-request-failed':
      return `ไม่สามารถเชื่อมต่อเครือข่ายได้ กรุณาตรวจสอบอินเทอร์เน็ต (${code})`;
    case 'auth/too-many-requests':
      return `มีการลองหลายครั้งเกินไป กรุณารอสักครู่แล้วลองใหม่ (${code})`;
    case 'auth/internal-error':
      return `เกิดข้อผิดพลาดภายใน Firebase Authentication (${code})`;
    case 'permission-denied':
      return `ไม่มีสิทธิ์บันทึก/อ่านข้อมูลผู้ใช้ใน Firestore (${code}${
        operationType ? ` · ${operationType}` : ''
      }${path ? ` · ${path}` : ''})`;
    case 'unauthenticated':
      return `สถานะการยืนยันตัวยังไม่พร้อม กรุณาลองใหม่อีกครั้ง (${code})`;
    case 'unavailable':
      return `ไม่สามารถเชื่อมต่อฐานข้อมูล Firestore ได้ชั่วคราว (${code})`;
    case 'resource-exhausted':
      return `โควตาการเชื่อมต่อ Firebase เต็มชั่วคราว (${code})`;
    case 'failed-precondition':
      return `เงื่อนไขฐานข้อมูลยังไม่พร้อม เช่น Index ที่ต้องสร้าง (${code})`;
    case 'invalid-argument':
      return `ข้อมูลโปรไฟล์ผู้ใช้ไม่ตรงตามเงื่อนไขของระบบ (${code})`;
    default:
      return `ไม่สามารถดำเนินการได้ในขณะนี้ กรุณาลองใหม่อีกครั้ง (${code})`;
  }
}

export function AuthScreen({ onAuthenticated }: { onAuthenticated?: () => void }) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [displayName, setDisplayName] = useState('');
  const [userHandle, setUserHandle] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [heroError, setHeroError] = useState(false);

  const handleGoogleSignIn = async () => {
    setErrorMsg('');
    setGoogleLoading(true);
    try {
      const cred = await signInWithPopup(auth, googleProvider);
      await ensureAccountAndSettings(cred.user);
      onAuthenticated?.();
    } catch (err) {
      const info = extractFirebaseErrorInfo(err);
      console.error('Auth error:', {
        stage: 'google_sign_in',
        code: info.code,
        operationType: info.operationType,
        path: info.path,
      });
      setErrorMsg(mapAuthError(info));
    } finally {
      setGoogleLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const trimmedEmail = email.trim();
    const trimmedName = displayName.trim();
    if (!trimmedEmail || !password) {
      setErrorMsg('กรุณากรอกอีเมลและรหัสผ่านให้ครบถ้วน');
      return;
    }
    if (mode === 'register' && !trimmedName) {
      setErrorMsg('กรุณากรอกชื่อที่แสดงในแชท');
      return;
    }
    if (mode === 'register' && password.length < 6) {
      setErrorMsg('รหัสผ่านต้องมีความยาวอย่างน้อย 6 ตัวอักษร (auth/weak-password)');
      return;
    }

    const cleanHandle = normalizeHandleInput(userHandle);
    if (mode === 'register' && cleanHandle && !isValidHandle(cleanHandle)) {
      setErrorMsg('User ID ต้องยาว 3–32 ตัวอักษร และใช้ได้เฉพาะภาษาอังกฤษ ตัวเลข _ . -');
      return;
    }

    setSubmitting(true);
    let stage: string = mode === 'register' ? 'auth_register' : 'auth_login';
    try {
      if (mode === 'register') {
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        stage = 'auth_update_profile';
        try {
          await updateProfile(cred.user, { displayName: trimmedName.slice(0, 80) });
        } catch (profileErr) {
          console.warn('Auth profile update warning:', {
            stage,
            code: extractFirebaseErrorInfo(profileErr).code,
          });
        }
        stage = 'firestore_bootstrap';
        await ensureAccountAndSettings(cred.user, {
          displayName: trimmedName,
          preferredUserId: cleanHandle || undefined,
        });
      } else {
        const cred = await signInWithEmailAndPassword(auth, trimmedEmail, password);
        stage = 'firestore_bootstrap';
        await ensureAccountAndSettings(cred.user);
      }
      onAuthenticated?.();
    } catch (err) {
      const info = extractFirebaseErrorInfo(err);
      console.error('Auth error:', {
        stage,
        code: info.code,
        operationType: info.operationType,
        path: info.path,
      });
      setErrorMsg(mapAuthError(info));
    } finally {
      setSubmitting(false);
    }
  };

  const isBusy = submitting || googleLoading;

  return (
    <div className="min-h-screen w-full bg-[#f5f5f7] flex flex-col items-center justify-start gap-6 p-4 sm:p-6 lg:p-10 overflow-y-auto">
      <div className="w-full max-w-[1040px] bg-white rounded-3xl border border-[#e6e6ec] shadow-sm overflow-hidden grid grid-cols-1 lg:grid-cols-12">
        {/* Visual Side Panel */}
        <div className="hidden lg:flex lg:col-span-6 flex-col justify-between bg-[#f4f1fe] p-8 relative overflow-hidden border-r border-[#eae6f7]">
          <div className="relative z-10">
            <CyberRescueLogo />
            <h1 className="mt-8 text-[30px] leading-[1.25] font-semibold tracking-tight text-[#1f1f24] text-balance">
              แชทคุยกับคนสำคัญได้อย่างมั่นใจ ด้วย AI Human Firewall
            </h1>
            <p className="mt-3 text-[15px] leading-relaxed text-[#4f4e5c] max-w-md">
              ส่งข้อความแบบ Real-time พร้อมระบบตรวจจับข้อความหลอกลวง การขอ OTP ลิงก์น่าสงสัย และบัญชีเฝ้าระวังทันทีที่ฝั่งผู้รับ
            </p>
          </div>

          <div className="relative z-10 mt-6 rounded-2xl overflow-hidden border border-white/80 bg-white/70 aspect-[4/3]">
            {!heroError ? (
              <img
                src={DEMO_ASSETS.authHero}
                alt="CyberRescue security shield illustration"
                referrerPolicy="no-referrer"
                onError={() => setHeroError(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="h-full w-full flex flex-col items-center justify-center bg-[#ebe5fd] text-[#4c32b8]">
                <ShieldCheck className="h-16 w-16" />
                <span className="mt-3 text-sm font-medium">AI Human Firewall</span>
              </div>
            )}
          </div>

          <div className="relative z-10 mt-6 flex items-center gap-4 text-xs text-[#555365]">
            <span className="inline-flex items-center gap-1.5">
              <MessageSquareLock className="h-3.5 w-3.5 text-[#5b3fd4]" />
              แชท 1-on-1 แบบ Real-time
            </span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#5b3fd4]" />
              แจ้งเตือนเฉพาะฝั่งผู้รับ
            </span>
          </div>
        </div>

        {/* Form Panel */}
        <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-center">
          <div className="lg:hidden mb-6">
            <CyberRescueLogo />
          </div>

          <div>
            <h2 className="text-2xl font-semibold text-[#1f1f24] tracking-tight">
              {mode === 'login' ? 'เข้าสู่ระบบ' : 'สร้างบัญชีใหม่'}
            </h2>
            <p className="mt-1.5 text-sm text-[#5c5c66]">
              {mode === 'login'
                ? 'ยินดีต้อนรับกลับสู่ห้องแชทปลอดภัย CyberRescue'
                : 'สมัครสมาชิกเพื่อเริ่มต้นส่งข้อความและทดสอบระบบป้องกันภัยไซเบอร์'}
            </p>
          </div>

          {/* Primary Google Sign-In */}
          <button
            type="button"
            disabled={isBusy}
            onClick={handleGoogleSignIn}
            className="mt-6 w-full h-11 rounded-xl border border-[#d6d6df] bg-white hover:bg-[#f7f7fa] active:scale-[0.99] transition-all flex items-center justify-center gap-3 text-sm font-medium text-[#1f1f24] disabled:opacity-60"
          >
            {googleLoading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#5b3fd4]" />
            ) : (
              <svg className="h-4.5 w-4.5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.79-.07-1.54-.19-2.27h-11.3v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                />
                <path
                  fill="#34A853"
                  d="M12.255 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96h-3.98v3.09C3.515 21.3 7.565 24 12.255 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.525 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62h-3.98a11.86 11.86 0 000 10.76l3.98-3.09z"
                />
                <path
                  fill="#EA4335"
                  d="M12.255 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C18.205 1.19 15.495 0 12.255 0c-4.69 0-8.74 2.7-10.71 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
                />
              </svg>
            )}
            <span>เข้าสู่ระบบด้วย Google (แนะนำ)</span>
          </button>

          <div className="my-5 flex items-center gap-3 text-xs text-[#737380]">
            <div className="h-px flex-1 bg-[#e6e6ec]" />
            <span>หรือใช้อีเมลและรหัสผ่าน</span>
            <div className="h-px flex-1 bg-[#e6e6ec]" />
          </div>

          {/* Mode Tabs */}
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#f2f2f6] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setErrorMsg('');
              }}
              className={`h-9 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'login'
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#5c5c66] hover:text-[#1f1f24]'
              }`}
            >
              เข้าสู่ระบบ
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setErrorMsg('');
              }}
              className={`h-9 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                mode === 'register'
                  ? 'bg-white text-[#1f1f24] shadow-xs'
                  : 'text-[#5c5c66] hover:text-[#1f1f24]'
              }`}
            >
              สมัครสมาชิก
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-[#44444f] mb-1.5">
                    ชื่อที่แสดงในแชท
                  </label>
                  <div className="relative">
                    <UserIcon className="h-4 w-4 text-[#80808f] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={displayName}
                      onChange={(e) => setDisplayName(e.target.value)}
                      placeholder="เช่น สมชาย ใจดี"
                      maxLength={80}
                      autoComplete="name"
                      className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#d6d6df] bg-white text-sm text-[#1f1f24] placeholder:text-[#9393a1] focus:border-[#5b3fd4] transition-colors"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#44444f] mb-1.5">
                    User ID (ไม่บังคับ — ระบบสร้างให้อัตโนมัติได้)
                  </label>
                  <div className="relative">
                    <span className="text-sm font-medium text-[#80808f] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none">
                      @
                    </span>
                    <input
                      type="text"
                      value={userHandle}
                      onChange={(e) => setUserHandle(e.target.value.replace(/^@+/, ''))}
                      placeholder="somchai_dev"
                      maxLength={32}
                      className="w-full h-11 pl-8 pr-3.5 rounded-xl border border-[#d6d6df] bg-white text-sm text-[#1f1f24] placeholder:text-[#9393a1] focus:border-[#5b3fd4] transition-colors"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-[#44444f] mb-1.5">อีเมล</label>
              <div className="relative">
                <Mail className="h-4 w-4 text-[#80808f] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@example.com"
                  maxLength={160}
                  autoComplete="email"
                  className="w-full h-11 pl-10 pr-3.5 rounded-xl border border-[#d6d6df] bg-white text-sm text-[#1f1f24] placeholder:text-[#9393a1] focus:border-[#5b3fd4] transition-colors"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#44444f] mb-1.5">รหัสผ่าน</label>
              <div className="relative">
                <Lock className="h-4 w-4 text-[#80808f] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="อย่างน้อย 6 ตัวอักษร"
                  minLength={6}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full h-11 pl-10 pr-11 rounded-xl border border-[#d6d6df] bg-white text-sm text-[#1f1f24] placeholder:text-[#9393a1] focus:border-[#5b3fd4] transition-colors"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'}
                  className="h-9 w-9 flex items-center justify-center rounded-lg text-[#6e6e7c] hover:text-[#1f1f24] absolute right-1 top-1/2 -translate-y-1/2"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl border border-[#fecdca] bg-[#fef3f2] p-3 text-xs leading-relaxed text-[#b42318]"
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={isBusy}
              className="w-full h-11 rounded-xl bg-[#5b3fd4] hover:bg-[#4c32b8] active:scale-[0.99] transition-all text-sm font-medium text-white flex items-center justify-center gap-2 disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>{mode === 'login' ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก'}</span>
            </button>
          </form>

          <p className="mt-6 text-xs text-center text-[#70707d] leading-relaxed">
            สำหรับทดสอบแชท 2 บัญชี ให้เปิดหน้าเว็บนี้ในอีก Browser หรือหน้าต่างไม่ระบุตัวตน แล้วเข้าสู่ระบบด้วยบัญชีที่สอง
          </p>
        </div>
      </div>

      {/* End-to-End Deepfake + Intent Trend -> Trust Score Pipeline */}
      <div className="w-full max-w-[1040px]">
        <SystemPipelineDiagram />
      </div>
    </div>
  );
}
