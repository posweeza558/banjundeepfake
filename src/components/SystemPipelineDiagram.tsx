import {
  ArrowDown,
  Cpu,
  Database,
  Eye,
  GitBranch,
  History,
  MessageSquareText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Video,
} from 'lucide-react';

interface SystemPipelineDiagramProps {
  compact?: boolean;
}

const DEEPFAKE_STEPS = [
  {
    step: '01',
    title: 'Silent WebRTC Frame Capture',
    desc: 'แคปเฟรมภาพคู่สนทนาเบื้องหลังขนาด 640px ทุก 650ms ขณะวิดีโอคอลโดยไม่มี UI เกะกะ',
    icon: Video,
  },
  {
    step: '02',
    title: 'YuNet 5-Point Face Tracker + Dual-Crop',
    desc: 'จับกรอบใบหน้า 5 จุด Landmarks (ตา-จมูก-ปาก) และตัดภาพ 2 มุม (Head 0.55 + Portrait 0.90) พร้อม Quality Gate',
    icon: Eye,
  },
  {
    step: '03',
    title: '4-Layer Forensic Fusion (RTX 3050 GPU ONNX)',
    desc: 'รวมคะแนนจาก Spatial AI (SigLIP2 ONNX ~35ms), Temporal Flow/Flicker, Frequency SRM/FFT/Mask Seam และ Scene Physics (CMOS Real-Camera Guard)',
    icon: Cpu,
  },
  {
    step: '04',
    title: 'Multi-Frame Confirmation Gate',
    desc: 'ต้องเสี่ยง ≥ 65 อย่างน้อย 5/8 เฟรม + median ≥ 66 + ต่อเนื่อง ≥ 3.5 วินาที เพื่อตัดสัญญาณหลอกชั่วคราวทิ้ง',
    icon: ShieldAlert,
  },
];

const INTENT_STEPS = [
  {
    step: '01',
    title: 'Forward-Only Cursor (ประหยัดโทเค่น)',
    desc: 'อ่านเดินหน้าเฉพาะข้อความใหม่ที่ยังไม่เคยประมวลผล ไม่ส่งประวัติแชททั้งหน้าซ้ำทุกครั้ง',
    icon: MessageSquareText,
  },
  {
    step: '02',
    title: 'Selective Back-Reference Archive',
    desc: 'ย้อนดึงเฉพาะ 2–3 ข้อความสำคัญจาก JSON Archive เฉพาะเมื่อข้อความใหม่อ้างอิงย้อนหลัง (เช่น "ตามที่บอกเมื่อกี้", "เลขบัญชีด้านบน")',
    icon: History,
  },
  {
    step: '03',
    title: 'Intent & Persuasion Trend (Scam Guard + Gemini)',
    desc: 'วิเคราะห์เป้าหมาย (scam_script), Stage 0–5, 8 Tactics, Victim Signals, แนวโน้ม (rising/stable/falling) และบริบทความสัมพันธ์ (พ่อแม่/ครอบครัว/เพื่อนสนิท)',
    icon: TrendingUp,
  },
  {
    step: '04',
    title: 'Multi-Factor Severity (Level 0–3) + JSON Log',
    desc: 'คำเดียวอย่าง "โอนเงิน" = Level 0 (ไม่หัก) ต้องหลายองค์ประกอบถึงหักตามระดับ (-6 / -16 / -28~32) และบันทึกเป็น JSON Log ต่อผู้ใช้',
    icon: Database,
  },
];

export function SystemPipelineDiagram({ compact = false }: SystemPipelineDiagramProps) {
  return (
    <section
      aria-label="สถาปัตยกรรม Pipeline การตรวจจับ Deepfake แนวโน้มบทสนทนา และคะแนนความน่าเชื่อถือ"
      className={`rounded-3xl bg-white border border-[#e7e7ef] ${
        compact ? 'p-4 sm:p-5' : 'p-5 sm:p-6'
      } space-y-5`}
    >
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ececf3]">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#5b3fd4]">
            <GitBranch className="h-3.5 w-3.5" />
            <span>End-to-End Architecture Pipeline</span>
          </div>
          <h2 className="mt-1 text-base sm:text-lg font-bold text-[#1f1f24] tracking-tight">
            Pipeline การตรวจจับ Deepfake + วิเคราะห์แนวโน้มเจตนา → คะแนนความน่าเชื่อถือ
          </h2>
          <p className="mt-0.5 text-xs text-[#666675]">
            ผสานการตรวจสอบวิดีโอคอลเบื้องหลัง (Sentinel 4-Layer GPU) เข้ากับการอ่านแชทแบบเดินหน้าเก็บ JSON Log เพื่อประเมิน Trust Score (0–100) อย่างแม่นยำและประหยัดโทเค่น
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 shrink-0">
          <span className="px-2.5 py-1 rounded-full bg-[#f4f1fe] text-[#4c32b8] text-[10.5px] font-semibold">
            Sentinel GPU ONNX
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#ecfdf5] text-[#047857] text-[10.5px] font-semibold">
            Incremental JSON Log
          </span>
          <span className="px-2.5 py-1 rounded-full bg-[#fffbeb] text-[#b45309] text-[10.5px] font-semibold">
            Auto-Pause & Login Reset
          </span>
        </div>
      </div>

      {/* Dual Parallel Pipelines */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Branch A: Video-Call Deepfake Pipeline */}
        <div className="rounded-2xl border border-[#f2d6dd] bg-linear-to-b from-[#fff7f9] to-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-xl bg-[#ffe4e6] text-[#be123c] flex items-center justify-center shrink-0">
                <Video className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-[#881337]">
                  Pipeline A · ตรวจจับ Deepfake วิดีโอคอล (Sentinel)
                </div>
                <div className="text-[10.5px] text-[#9f1239]/80">
                  Real-time 4-Layer Forensics + Multi-Frame Confirmation Gate
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#ffe4e6] text-[#be123c] text-[10px] font-bold shrink-0">
              −25 / สาย
            </span>
          </div>

          <div className="space-y-2">
            {DEEPFAKE_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.step}>
                  <div className="rounded-xl bg-white border border-[#f5dfe4] p-2.5 flex items-start gap-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                    <span className="h-7 w-7 rounded-lg bg-[#fff1f2] text-[#be123c] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold text-[#be123c]">
                          {item.step}
                        </span>
                        <span className="text-xs font-semibold text-[#1f1f24]">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#5c5c69] leading-snug">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  {idx < DEEPFAKE_STEPS.length - 1 && (
                    <div className="flex justify-center py-0.5 text-[#fda4af]">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#fff1f2] border border-[#fecdd3] px-3 py-2 text-[11px] text-[#9f1239] font-medium">
            ผลลัพธ์: เด้ง Popup เคล็ดลับยืนยันตัวตนเล็กๆ มุมล่างขวา + หักคะแนนความน่าเชื่อถือ <strong>-25 คะแนน (สูงสุด 1 ครั้งต่อเซสชัน)</strong>
          </div>
        </div>

        {/* Branch B: Conversation Intent & Trend Pipeline */}
        <div className="rounded-2xl border border-[#ddd6fe] bg-linear-to-b from-[#f6f3ff] to-white p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="h-7 w-7 rounded-xl bg-[#ede9fe] text-[#5b3fd4] flex items-center justify-center shrink-0">
                <TrendingUp className="h-4 w-4" />
              </span>
              <div>
                <div className="text-xs font-bold text-[#3b2199]">
                  Pipeline B · วิเคราะห์เป้าหมาย & แนวโน้มบทสนทนา
                </div>
                <div className="text-[10.5px] text-[#5b3fd4]/80">
                  Incremental Cursor + Back-Ref + Relationship Trust
                </div>
              </div>
            </div>
            <span className="px-2 py-0.5 rounded-full bg-[#ede9fe] text-[#4c32b8] text-[10px] font-bold shrink-0">
              +15 ถึง −32
            </span>
          </div>

          <div className="space-y-2">
            {INTENT_STEPS.map((item, idx) => {
              const Icon = item.icon;
              return (
                <div key={item.step}>
                  <div className="rounded-xl bg-white border border-[#e6e0fb] p-2.5 flex items-start gap-2.5 shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
                    <span className="h-7 w-7 rounded-lg bg-[#f4f1fe] text-[#5b3fd4] flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="h-3.5 w-3.5" />
                    </span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-[10px] font-mono font-bold text-[#5b3fd4]">
                          {item.step}
                        </span>
                        <span className="text-xs font-semibold text-[#1f1f24]">
                          {item.title}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-[#5c5c69] leading-snug">
                        {item.desc}
                      </p>
                    </div>
                  </div>
                  {idx < INTENT_STEPS.length - 1 && (
                    <div className="flex justify-center py-0.5 text-[#c4b5fd]">
                      <ArrowDown className="h-3.5 w-3.5" />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="rounded-xl bg-[#f4f1fe] border border-[#ddd6fe] px-3 py-2 text-[11px] text-[#4c32b8] font-medium">
            ผลลัพธ์: เก็บ Log เป็น JSON ต่อผู้ใช้ + ปรับน้ำหนักตามความรุนแรง (<strong>0 / −6 / −16 / −32</strong>) หรือบวกเพิ่ม (<strong>+2 ถึง +15</strong>) เมื่อเป็นครอบครัว/เพื่อนสนิท
          </div>
        </div>
      </div>

      {/* Converging Arrow */}
      <div className="flex items-center justify-center gap-3 text-[#7c7c8c]">
        <div className="h-px flex-1 bg-linear-to-r from-transparent via-[#dcdce6] to-[#c4b5fd]" />
        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#f4f1fe] text-[#4c32b8] text-[11px] font-bold">
          <ArrowDown className="h-3.5 w-3.5" />
          <span>Trust Score Fusion & Adaptive Monitoring</span>
        </span>
        <div className="h-px flex-1 bg-linear-to-l from-transparent via-[#dcdce6] to-[#fda4af]" />
      </div>

      {/* Final Output: Dynamic Trust Score + Auto-Pause Loop */}
      <div className="rounded-2xl border border-[#d6f5e3] bg-linear-to-r from-[#f3fdf7] via-white to-[#f6f3ff] p-4 space-y-3">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-[#12b76a] text-white flex items-center justify-center shrink-0">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-[#1f1f24]">
                คะแนนความน่าเชื่อถือรายบุคคล (Dynamic Trust Score · 0–100)
              </h3>
              <p className="text-xs font-mono text-[#3f3f4e] mt-0.5">
                Trust Score = Base 85 + Relationship Bonus (0..+15) − Deepfake Call (−25/สาย) − Multi-Factor Intent (0..−32)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5 text-[10.5px] font-semibold shrink-0">
            <span className="px-2.5 py-1 rounded-full bg-[#ecfdf3] text-[#067647] border border-[#abefc6]">
              80–100 น่าเชื่อถือดี
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#fffbeb] text-[#b45309] border border-[#fde68a]">
              60–79 เฝ้าระวัง
            </span>
            <span className="px-2.5 py-1 rounded-full bg-[#fef2f2] text-[#b42318] border border-[#fecaca]">
              0–59 เสี่ยงสูง
            </span>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 pt-1">
          <div className="rounded-xl bg-white/90 border border-[#d1fadf] p-3 flex items-start gap-2.5">
            <Sparkles className="h-4 w-4 text-[#059669] shrink-0 mt-0.5" />
            <div className="text-[11.5px] text-[#3a3a45] leading-snug">
              <strong className="text-[#065f46]">Auto-Pause เมื่อมั่นใจแล้ว:</strong> เมื่อตรวจพบความสัมพันธ์ใกล้ชิด (เช่น พ่อแม่/ครอบครัว ≥ 80% + คุยปลอดภัยต่อเนื่อง) ระบบจะ<strong>พักการตรวจอัตโนมัติ</strong>เพื่อไม่กวนใจและประหยัดโทเค่น/GPU
            </div>
          </div>
          <div className="rounded-xl bg-white/90 border border-[#e6e0fb] p-3 flex items-start gap-2.5">
            <RefreshCw className="h-4 w-4 text-[#5b3fd4] shrink-0 mt-0.5" />
            <div className="text-[11.5px] text-[#3a3a45] leading-snug">
              <strong className="text-[#4c32b8]">Auto-Reset เมื่อล็อกอินใหม่:</strong> หากมีการเข้าสู่ระบบรอบใหม่ (`lastSignInTime` เปลี่ยน) ระบบจะ<strong>ยกเลิกการพักและกลับมาตรวจสอบใหม่</strong>อัตโนมัติเพื่อป้องกันบัญชีถูกสวมรอย
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
