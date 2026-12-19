import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Send,
  ShieldAlert,
  Smile,
  X,
} from 'lucide-react';
import {
  QUICK_EMOJIS,
  QUICK_SAMPLE_MESSAGES,
  type UiAttachmentType,
} from '../data/mockData';

interface RestoreDraftPayload {
  text: string;
  attachmentType?: UiAttachmentType;
  attachmentName?: string;
  nonce: number;
}

interface MessageInputProps {
  onSend: (payload: {
    text: string;
    attachmentType?: UiAttachmentType;
    attachmentName?: string;
  }) => void;
  onOpenSampleWarning: () => void;
  isChecking?: boolean;
  restoreDraft?: RestoreDraftPayload | null;
}

export function MessageInput({
  onSend,
  onOpenSampleWarning,
  isChecking = false,
  restoreDraft = null,
}: MessageInputProps) {
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [samplesOpen, setSamplesOpen] = useState(false);
  const [pendingAttachment, setPendingAttachment] = useState<{
    type: UiAttachmentType;
    name: string;
  } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!restoreDraft) return;
    setDraft(restoreDraft.text);
    if (
      restoreDraft.attachmentType &&
      restoreDraft.attachmentType !== 'none' &&
      restoreDraft.attachmentName
    ) {
      setPendingAttachment({
        type: restoreDraft.attachmentType,
        name: restoreDraft.attachmentName,
      });
    }
  }, [restoreDraft]);

  const handleFileChange = (e: ChangeEvent<HTMLInputElement>, forcedType?: UiAttachmentType) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPendingAttachment({
      type: forcedType || (file.type.startsWith('image/') ? 'image' : 'file'),
      name: file.name,
    });
    e.target.value = '';
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isChecking) return;
    const clean = draft.trim();
    if (!clean && !pendingAttachment) return;
    onSend({
      text: clean,
      attachmentType: pendingAttachment?.type || 'none',
      attachmentName: pendingAttachment?.name || '',
    });
    setDraft('');
    setPendingAttachment(null);
    setEmojiOpen(false);
    setSamplesOpen(false);
  };

  const canSend = Boolean(draft.trim() || pendingAttachment) && !isChecking;

  return (
    <div className="bg-white border-t border-[#ededf2] shrink-0 relative">
      {/* Sample Warning Quick Panel */}
      {samplesOpen && (
        <div className="mx-4 mt-3 mb-1 rounded-2xl bg-[#fafafc] border border-[#eaeaf2] p-3 animate-cr-fade-in">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-xs font-semibold text-[#1f1f24]">
              ข้อความตัวอย่างสำหรับตรวจดูรูปแบบการแสดงผล
            </span>
            <button
              type="button"
              onClick={() => setSamplesOpen(false)}
              aria-label="ปิดรายการข้อความตัวอย่าง"
              className="h-6 w-6 rounded-full flex items-center justify-center text-[#6b6b78] hover:bg-[#efeff5]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
            {QUICK_SAMPLE_MESSAGES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setDraft(item.text);
                  setSamplesOpen(false);
                }}
                className="rounded-xl border border-[#ececf2] bg-white hover:bg-[#f4f1fe] hover:border-[#d9cefb] px-3 py-2 text-left transition-colors"
              >
                <div className="text-xs font-medium text-[#1f1f24]">{item.label}</div>
                <div className="text-[11px] text-[#757584] truncate mt-0.5">{item.text}</div>
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              setSamplesOpen(false);
              onOpenSampleWarning();
            }}
            className="mt-2.5 text-xs font-medium text-[#5b3fd4] hover:underline"
          >
            ดูตัวอย่างหน้าต่างแจ้งเตือนความเสี่ยง
          </button>
        </div>
      )}

      {/* Pending File Attachment Preview */}
      {pendingAttachment && (
        <div className="mx-4 mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-[#f4f4f8] px-3 py-2">
          <div className="flex items-center gap-2 text-xs text-[#3a3a45] min-w-0">
            {pendingAttachment.type === 'image' ? (
              <ImageIcon className="h-4 w-4 text-[#5b3fd4] shrink-0" />
            ) : (
              <FileText className="h-4 w-4 text-[#5b3fd4] shrink-0" />
            )}
            <span className="truncate">{pendingAttachment.name}</span>
          </div>
          <button
            type="button"
            onClick={() => setPendingAttachment(null)}
            aria-label="ลบไฟล์แนบ"
            className="h-6 w-6 rounded-full flex items-center justify-center text-[#6b6b78] hover:bg-[#e4e4ec]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Emoji Popover */}
      {emojiOpen && (
        <div className="absolute bottom-[70px] right-4 z-20 rounded-2xl bg-white border border-[#eaeaf2] p-2.5 shadow-lg grid grid-cols-8 gap-1 animate-cr-fade-in">
          {QUICK_EMOJIS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              onClick={() => setDraft((prev) => `${prev}${emoji}`)}
              className="h-9 w-9 rounded-xl text-lg flex items-center justify-center hover:bg-[#f4f1fe] transition-colors"
            >
              {emoji}
            </button>
          ))}
        </div>
      )}

      {/* Main Composer Row (LINE / Messenger tactile feel) */}
      <form onSubmit={handleSubmit} className="px-3 sm:px-5 py-3 flex items-center gap-1.5 sm:gap-2">
        <input
          ref={fileInputRef}
          type="file"
          onChange={(e) => handleFileChange(e)}
          className="hidden"
          aria-hidden="true"
        />
        <input
          ref={imageInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => handleFileChange(e, 'image')}
          className="hidden"
          aria-hidden="true"
        />

        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          title="แนบไฟล์"
          aria-label="แนบไฟล์"
          className="h-9 w-9 rounded-full flex items-center justify-center text-[#757584] hover:text-[#5b3fd4] hover:bg-[#f4f1fe] transition-colors shrink-0"
        >
          <Paperclip className="h-4.5 w-4.5" />
        </button>

        <button
          type="button"
          onClick={() => imageInputRef.current?.click()}
          title="แนบรูปภาพ"
          aria-label="แนบรูปภาพ"
          className="hidden sm:flex h-9 w-9 rounded-full items-center justify-center text-[#757584] hover:text-[#5b3fd4] hover:bg-[#f4f1fe] transition-colors shrink-0"
        >
          <ImageIcon className="h-4.5 w-4.5" />
        </button>

        <div className="flex-1 min-w-0 flex items-center rounded-full bg-[#f4f4f8] focus-within:bg-white focus-within:ring-1 focus-within:ring-[#5b3fd4]/50 pl-4 pr-1.5 h-10 transition-colors">
          <input
            type="text"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="พิมพ์ข้อความ..."
            className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#1f1f24] placeholder:text-[#9696a4] focus:outline-none"
          />

          <button
            type="button"
            onClick={() => {
              setEmojiOpen((v) => !v);
              setSamplesOpen(false);
            }}
            title="เลือกอีโมจิ"
            aria-label="เลือกอีโมจิ"
            className={`h-8 w-8 rounded-full flex items-center justify-center transition-colors shrink-0 ${
              emojiOpen
                ? 'bg-[#ebe5fd] text-[#5b3fd4]'
                : 'text-[#80808e] hover:text-[#5b3fd4]'
            }`}
          >
            <Smile className="h-4.5 w-4.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => {
            setSamplesOpen((v) => !v);
            setEmojiOpen(false);
          }}
          title="ตัวอย่างการแจ้งเตือนความปลอดภัย"
          aria-label="ตัวอย่างการแจ้งเตือนความปลอดภัย"
          className={`h-9 w-9 rounded-full flex items-center justify-center transition-colors shrink-0 ${
            samplesOpen
              ? 'bg-[#f4f1fe] text-[#5b3fd4]'
              : 'text-[#757584] hover:text-[#5b3fd4] hover:bg-[#f4f1fe]'
          }`}
        >
          <ShieldAlert className="h-4.5 w-4.5" />
        </button>

        <button
          type="submit"
          disabled={!canSend}
          aria-label={isChecking ? 'กำลังตรวจสอบข้อความก่อนส่ง' : 'ส่งข้อความ'}
          title={isChecking ? 'กำลังตรวจสอบความปลอดภัยก่อนส่ง...' : 'ส่งข้อความ'}
          className={`h-9 w-9 rounded-full flex items-center justify-center transition-all shrink-0 ${
            canSend
              ? 'bg-[#5b3fd4] text-white hover:bg-[#4c32b8] shadow-xs'
              : isChecking
                ? 'bg-[#f4f1fe] text-[#5b3fd4]'
                : 'bg-[#ededf2] text-[#a5a5b3]'
          }`}
        >
          {isChecking ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </button>
      </form>
    </div>
  );
}
