export type UiRiskLevel = 'safe' | 'low' | 'medium' | 'high';
export type UiAttachmentType = 'none' | 'file' | 'image';
export type UiCallMode = 'voice' | 'video';
export type UiCallState = 'outgoing' | 'incoming' | 'connected' | 'ended';

export interface UiSecuritySettings {
  chatRiskDetection: boolean;
  deepfakeDetection: boolean;
  threatNotifications: boolean;
}

export interface UiUserProfile {
  id: string;
  displayName: string;
  email: string;
  photoURL: string;
  statusText: string;
  aiProtectionEnabled: boolean;
  popupAlertsEnabled: boolean;
  securitySettings: UiSecuritySettings;
}

export type UiFriendRequestStatus = 'pending' | 'accepted' | 'rejected';

export interface UiContact {
  id: string;
  userId?: string;
  displayName: string;
  roleLabel: string;
  emailLabel: string;
  photoURL: string;
  statusText: string;
  isOnline: boolean;
  joinedLabel: string;
  isSuspiciousDemo?: boolean;
}

export interface UiFriendCandidate {
  id: string;
  userId: string;
  displayName: string;
  roleLabel: string;
  emailLabel: string;
  photoURL: string;
  statusText: string;
  isOnline: boolean;
  requestStatus: 'none' | UiFriendRequestStatus;
}

export interface UiFriendRequest {
  id: string;
  userId: string;
  displayName: string;
  roleLabel: string;
  emailLabel: string;
  photoURL: string;
  statusText: string;
  note: string;
  timeLabel: string;
  isOnline: boolean;
  status: UiFriendRequestStatus;
}

export interface UiMessage {
  id: string;
  conversationId: string;
  senderId: string;
  text: string;
  timeLabel: string;
  status?: 'sent' | 'read';
  attachmentType?: UiAttachmentType;
  attachmentName?: string;
  riskLevel?: UiRiskLevel;
  riskReason?: string;
  riskAdvice?: string;
  detectionSource?: 'rule_based' | 'simulated';
  detectionStatus?: 'ok' | 'failed';
  detectionError?: string;
  analysisStatus?: 'analyzed_by_ai' | 'analyzed_by_rules' | 'ai_unavailable';
  evidence?: string[];
  scamType?: string;
  aiUnavailableReason?: string;
  usedAi?: boolean;
  cached?: boolean;
}

export interface UiConversation {
  id: string;
  contactId: string;
  lastMessage: string;
  lastMessageTime: string;
  lastMessageFromMe: boolean;
  unreadCount: number;
  latestRiskLevel: UiRiskLevel;
  protectionEnabled: boolean;
}

export interface UiWarningAlert {
  id: string;
  conversationId: string;
  contactName: string;
  riskLevel: Exclude<UiRiskLevel, 'safe'>;
  title: string;
  messagePreview: string;
  reason: string;
  advice: string;
  timeLabel: string;
  acknowledged: boolean;
}

export interface UiCallSession {
  contact: UiContact;
  mode: UiCallMode;
  state: UiCallState;
  durationSeconds: number;
  isMuted: boolean;
  isCameraOn: boolean;
  isSpeakerOn: boolean;
  isSuspiciousDemo?: boolean;
}

export const MOCK_ASSETS = {
  avatarA: '/src/assets/images/avatar_demo_a_1797665062897.jpg',
  avatarB: '/src/assets/images/avatar_demo_b_1797665063317.jpg',
  firewallBanner: '/src/assets/images/firewall_shield_banner_1797665070391.jpg',
};

export const INITIAL_USER_PROFILE: UiUserProfile = {
  id: 'me',
  displayName: 'ปวีณา ใจดี',
  email: 'paveena.demo@cyberrescue.app',
  photoURL: MOCK_ASSETS.avatarB,
  statusText: 'พร้อมสนทนาอย่างปลอดภัย',
  aiProtectionEnabled: true,
  popupAlertsEnabled: true,
  securitySettings: {
    chatRiskDetection: true,
    deepfakeDetection: true,
    threatNotifications: true,
  },
};

export const MOCK_CONTACTS: UiContact[] = [
  {
    id: 'c-pimchanok',
    userId: '@pimchanok.s',
    displayName: 'พิมพ์ชนก สุขสวัสดิ์',
    roleLabel: 'เพื่อนร่วมทีม',
    emailLabel: 'pimchanok@example.com',
    photoURL: MOCK_ASSETS.avatarB,
    statusText: 'กำลังทำงานโปรเจกต์ UX/UI',
    isOnline: true,
    joinedLabel: '14 ม.ค. 2568',
  },
  {
    id: 'c-nattapol',
    userId: '@nattapol.w',
    displayName: 'ณัฐพล วงศ์เจริญ',
    roleLabel: 'หัวหน้าโครงการ',
    emailLabel: 'nattapol@example.com',
    photoURL: MOCK_ASSETS.avatarA,
    statusText: 'สะดวกคุยช่วงบ่าย 13:00 น.',
    isOnline: true,
    joinedLabel: '03 ก.พ. 2568',
  },
  {
    id: 'c-suspect',
    userId: '@alert.demo',
    displayName: 'ฝ่ายตรวจสอบบัญชี (ตัวอย่าง)',
    roleLabel: 'บัญชีทดสอบภัยไซเบอร์',
    emailLabel: 'alert-demo@unknown.example',
    photoURL: '',
    statusText: 'บัญชีจำลองสำหรับทดสอบ Popup เตือนภัย',
    isOnline: false,
    joinedLabel: '18 ธ.ค. 2569',
    isSuspiciousDemo: true,
  },
  {
    id: 'c-kanda',
    userId: '@kanda.m',
    displayName: 'กานดา มีสุข',
    roleLabel: 'ครอบครัว',
    emailLabel: 'kanda@example.com',
    photoURL: '',
    statusText: 'พักผ่อนอยู่ที่บ้าน',
    isOnline: true,
    joinedLabel: '22 มี.ค. 2568',
  },
  {
    id: 'c-thanakorn',
    userId: '@thanakorn.sec',
    displayName: 'ธนากร รักปลอดภัย',
    roleLabel: 'IT Security',
    emailLabel: 'thanakorn@example.com',
    photoURL: '',
    statusText: 'ปรึกษาเรื่องความปลอดภัยได้ตลอด',
    isOnline: false,
    joinedLabel: '10 เม.ย. 2568',
  },
];

export const INITIAL_FRIEND_CANDIDATES: UiFriendCandidate[] = [
  {
    id: 'dir-somchai',
    userId: '@somchai.dev',
    displayName: 'สมชาย พัฒนากิจ',
    roleLabel: 'นักพัฒนาแอปพลิเคชัน',
    emailLabel: 'somchai.dev@example.com',
    photoURL: MOCK_ASSETS.avatarA,
    statusText: 'ทำงานด้าน Mobile & Web Security',
    isOnline: true,
    requestStatus: 'none',
  },
  {
    id: 'dir-aranya',
    userId: '@aranya.ux',
    displayName: 'อรัญญา ศรีใส',
    roleLabel: 'UI/UX Designer',
    emailLabel: 'aranya.ux@example.com',
    photoURL: MOCK_ASSETS.avatarB,
    statusText: 'ออกแบบประสบการณ์ผู้ใช้ที่เรียบง่ายและปลอดภัย',
    isOnline: true,
    requestStatus: 'none',
  },
  {
    id: 'dir-poom',
    userId: '@poom.sec',
    displayName: 'ภูมิภัทร ชัยวัฒน์',
    roleLabel: 'นักวิเคราะห์ความปลอดภัย',
    emailLabel: 'poom.sec@example.com',
    photoURL: '',
    statusText: 'ติดตามข่าวภัยไซเบอร์ประจำวัน',
    isOnline: false,
    requestStatus: 'pending',
  },
  {
    id: 'dir-nattawut',
    userId: '@nattawut.pm',
    displayName: 'ณัฐวุฒิ กิตติกร',
    roleLabel: 'Product Manager',
    emailLabel: 'nattawut.pm@example.com',
    photoURL: '',
    statusText: 'พร้อมประสานงานทีม CyberRescue',
    isOnline: true,
    requestStatus: 'accepted',
  },
  {
    id: 'dir-methawee',
    userId: '@methawee.k',
    displayName: 'เมธาวี เกษมสุข',
    roleLabel: 'ฝ่ายประสานงาน',
    emailLabel: 'methawee.k@example.com',
    photoURL: '',
    statusText: 'ติดต่อช่วงเวลาทำการ 09:00–18:00 น.',
    isOnline: false,
    requestStatus: 'rejected',
  },
];

export const INITIAL_FRIEND_REQUESTS: UiFriendRequest[] = [
  {
    id: 'req-siriporn',
    userId: '@siriporn.r',
    displayName: 'ศิริพร รัตนวงศ์',
    roleLabel: 'นักวิจัยความปลอดภัย',
    emailLabel: 'siriporn.r@example.com',
    photoURL: MOCK_ASSETS.avatarB,
    statusText: 'สนใจแลกเปลี่ยนแนวทางป้องกัน Phishing',
    note: 'สวัสดีค่ะ เจอกันในงานอบรม Cybersecurity ขอเพิ่มเป็นเพื่อนนะคะ',
    timeLabel: '10 นาทีที่แล้ว',
    isOnline: true,
    status: 'pending',
  },
  {
    id: 'req-kitti',
    userId: '@kitti.j',
    displayName: 'กิตติพงษ์ จันทรา',
    roleLabel: 'เพื่อนร่วมทีม',
    emailLabel: 'kitti.j@example.com',
    photoURL: MOCK_ASSETS.avatarA,
    statusText: 'พร้อมทำงานโปรเจกต์ CyberRescue',
    note: 'เพิ่มจากทีมออกแบบ UI ครับ',
    timeLabel: '2 ชม. ที่แล้ว',
    isOnline: true,
    status: 'pending',
  },
  {
    id: 'req-waraporn',
    userId: '@waraporn.n',
    displayName: 'วราภรณ์ นิ่มนวล',
    roleLabel: 'ลูกค้าองค์กร',
    emailLabel: 'waraporn.n@example.com',
    photoURL: '',
    statusText: 'สอบถามเรื่องการใช้งานแอป',
    note: 'ยินดีที่ได้รู้จักค่ะ',
    timeLabel: 'เมื่อวาน',
    isOnline: false,
    status: 'accepted',
  },
];

export const INITIAL_CONVERSATIONS: UiConversation[] = [
  {
    id: 'conv-pimchanok',
    contactId: 'c-pimchanok',
    lastMessage: 'เดี๋ยวส่งสรุปไฟล์ประชุมให้นะคะ แล้วเจอกันบ่ายสอง',
    lastMessageTime: '14:18',
    lastMessageFromMe: false,
    unreadCount: 2,
    latestRiskLevel: 'safe',
    protectionEnabled: true,
  },
  {
    id: 'conv-suspect',
    contactId: 'c-suspect',
    lastMessage: 'ด่วนมาก! กรุณาโอนเงินและส่งรหัส OTP 6 หลักทันที',
    lastMessageTime: '13:45',
    lastMessageFromMe: false,
    unreadCount: 1,
    latestRiskLevel: 'high',
    protectionEnabled: true,
  },
  {
    id: 'conv-nattapol',
    contactId: 'c-nattapol',
    lastMessage: 'โอเคครับ แบบ 3 คอลัมน์ดูสะอาดตามากเลย',
    lastMessageTime: '11:32',
    lastMessageFromMe: false,
    unreadCount: 0,
    latestRiskLevel: 'safe',
    protectionEnabled: false,
  },
  {
    id: 'conv-kanda',
    contactId: 'c-kanda',
    lastMessage: 'เย็นนี้แวะทานข้าวที่บ้านไหมลูก',
    lastMessageTime: 'เมื่อวาน',
    lastMessageFromMe: false,
    unreadCount: 0,
    latestRiskLevel: 'safe',
    protectionEnabled: true,
  },
  {
    id: 'conv-thanakorn',
    contactId: 'c-thanakorn',
    lastMessage: 'ถ้าได้รับลิงก์แปลกๆ อย่าเพิ่งกดนะครับ',
    lastMessageTime: '12 ธ.ค.',
    lastMessageFromMe: false,
    unreadCount: 0,
    latestRiskLevel: 'medium',
    protectionEnabled: true,
  },
];

export const INITIAL_MESSAGES_BY_CONV: Record<string, UiMessage[]> = {
  'conv-pimchanok': [
    {
      id: 'm1',
      conversationId: 'conv-pimchanok',
      senderId: 'c-pimchanok',
      text: 'สวัสดีค่ะ วันนี้ทีมดีไซน์นัดรีวิวหน้า Chat UI กันกี่โมงคะ',
      timeLabel: '14:05',
    },
    {
      id: 'm2',
      conversationId: 'conv-pimchanok',
      senderId: 'me',
      text: 'สวัสดีค่ะ นัดไว้ตอนบ่ายสองโมงค่ะ เดี๋ยวเราแชร์หน้าจอให้ดูได้เลย',
      timeLabel: '14:09',
      status: 'read',
    },
    {
      id: 'm3',
      conversationId: 'conv-pimchanok',
      senderId: 'c-pimchanok',
      text: 'เดี๋ยวส่งสรุปไฟล์ประชุมให้นะคะ แล้วเจอกันบ่ายสอง',
      timeLabel: '14:18',
      attachmentType: 'file',
      attachmentName: 'CyberRescue_UI_Checklist.pdf',
    },
  ],
  'conv-suspect': [
    {
      id: 's1',
      conversationId: 'conv-suspect',
      senderId: 'c-suspect',
      text: 'แจ้งเตือนด่วน บัญชีของคุณกำลังจะถูกระงับภายใน 15 นาที',
      timeLabel: '13:42',
      riskLevel: 'medium',
      riskReason: 'ใช้ถ้อยคำเร่งรัดและสร้างความตื่นตระหนกว่าบัญชีจะถูกระงับ',
      riskAdvice: 'ตั้งสติและตรวจสอบกับแอปธนาคารทางการโดยตรง อย่าตัดสินใจรีบร้อน',
    },
    {
      id: 's2',
      conversationId: 'conv-suspect',
      senderId: 'c-suspect',
      text: 'ด่วนมาก! กรุณาโอนเงิน 5,000 บาทมาที่เลขบัญชี 123-4-56789-0 และส่งรหัส OTP 6 หลักทันที',
      timeLabel: '13:45',
      riskLevel: 'high',
      riskReason: 'มีการเร่งให้โอนเงิน ขอรหัส OTP 6 หลัก และพบเลขบัญชีตรงกับรายการเฝ้าระวังทดสอบ',
      riskAdvice: 'ห้ามโอนเงินและห้ามส่งรหัส OTP ให้ผู้อื่นทุกกรณี แม้ผู้ส่งจะอ้างว่าเป็นเจ้าหน้าที่',
    },
  ],
  'conv-nattapol': [
    {
      id: 'n1',
      conversationId: 'conv-nattapol',
      senderId: 'me',
      text: 'ส่งตัวอย่างหน้าจอแชทแบบ 3 คอลัมน์สีม่วงให้ดูแล้วนะคะ',
      timeLabel: '11:20',
      status: 'read',
    },
    {
      id: 'n2',
      conversationId: 'conv-nattapol',
      senderId: 'c-nattapol',
      text: 'โอเคครับ แบบ 3 คอลัมน์ดูสะอาดตามากเลย',
      timeLabel: '11:32',
    },
  ],
  'conv-kanda': [
    {
      id: 'k1',
      conversationId: 'conv-kanda',
      senderId: 'c-kanda',
      text: 'เย็นนี้แวะทานข้าวที่บ้านไหมลูก',
      timeLabel: 'เมื่อวาน',
    },
    {
      id: 'k2',
      conversationId: 'conv-kanda',
      senderId: 'me',
      text: 'ไปค่ะแม่ เดี๋ยวแวะซื้อผลไม้เข้าไปฝากนะคะ',
      timeLabel: 'เมื่อวาน',
      status: 'read',
    },
  ],
  'conv-thanakorn': [
    {
      id: 't1',
      conversationId: 'conv-thanakorn',
      senderId: 'c-thanakorn',
      text: 'ตัวอย่างลิงก์ปลอมมักใช้ชื่อคล้ายเว็บจริง เช่น http://bit.ly/verify-refund-now',
      timeLabel: '12 ธ.ค.',
      riskLevel: 'medium',
      riskReason: 'พบลิงก์ย่อตัวอย่างที่อาจปกปิดปลายทาง (Mock Demo)',
      riskAdvice: 'หลีกเลี่ยงการกดลิงก์จากข้อความที่ไม่น่าไว้ใจ',
    },
    {
      id: 't2',
      conversationId: 'conv-thanakorn',
      senderId: 'c-thanakorn',
      text: 'ถ้าได้รับลิงก์แปลกๆ อย่าเพิ่งกดนะครับ',
      timeLabel: '12 ธ.ค.',
    },
  ],
};

export const INITIAL_ALERTS: UiWarningAlert[] = [
  {
    id: 'alert-1',
    conversationId: 'conv-suspect',
    contactName: 'ฝ่ายตรวจสอบบัญชี (ตัวอย่าง)',
    riskLevel: 'high',
    title: 'ตรวจพบข้อความที่อาจเกี่ยวข้องกับการหลอกลวง',
    messagePreview:
      'ด่วนมาก! กรุณาโอนเงิน 5,000 บาทมาที่เลขบัญชี 123-4-56789-0 และส่งรหัส OTP 6 หลักทันที',
    reason: 'มีการเร่งให้โอนเงิน ขอรหัส OTP 6 หลัก และพบเลขบัญชีตรงกับรายการเฝ้าระวังทดสอบ',
    advice: 'ห้ามโอนเงินและห้ามส่งรหัส OTP ให้ผู้อื่นทุกกรณี ควรติดต่อธนาคารผ่านช่องทางทางการเท่านั้น',
    timeLabel: '13:45',
    acknowledged: false,
  },
  {
    id: 'alert-2',
    conversationId: 'conv-thanakorn',
    contactName: 'ธนากร รักปลอดภัย',
    riskLevel: 'medium',
    title: 'ตรวจพบลิงก์ที่น่าสงสัยในข้อความตัวอย่าง',
    messagePreview:
      'ตัวอย่างลิงก์ปลอมมักใช้ชื่อคล้ายเว็บจริง เช่น http://bit.ly/verify-refund-now',
    reason: 'พบลิงก์ย่อที่ปกปิดปลายทางในข้อความ (ข้อมูลจำลองสำหรับทดสอบ UI)',
    advice: 'หลีกเลี่ยงการคลิกลิงก์ย่อหรือเว็บไซต์ที่ขึ้นต้นด้วย http://',
    timeLabel: '12 ธ.ค.',
    acknowledged: true,
  },
];

export const QUICK_SAMPLE_MESSAGES = [
  {
    id: 'sample-safe',
    label: 'ข้อความทั่วไป',
    text: 'ขอบคุณมากค่ะ เดี๋ยวเราอัปเดตงานให้ภายในวันนี้นะคะ',
  },
  {
    id: 'sample-otp',
    label: 'จำลองข้อความขอ OTP',
    text: 'ด่วนมาก! กรุณาโอนเงินและส่งรหัส OTP 6 หลักเพื่อยืนยันบัญชีทันที',
  },
  {
    id: 'sample-link',
    label: 'จำลองลิงก์น่าสงสัย',
    text: 'คุณได้รับเงินคืน 3,500 บาท กดลิงก์ http://bit.ly/refund-demo เพื่อกรอกรหัสผ่าน',
  },
];

export const QUICK_EMOJIS = [
  '😊', '🙏', '👍', '❤️', '😂', '😮', '🤔', '🎉',
  '👋', '✅', '🛡️', '🔒', '⚠️', '📞', '💬', '✨',
];
