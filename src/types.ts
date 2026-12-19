import type { Timestamp } from 'firebase/firestore';

export type RiskLevel = 'safe' | 'low' | 'medium' | 'high';
export type AlertRiskLevel = 'low' | 'medium' | 'high';
export type AlertStatus = 'unread' | 'acknowledged' | 'dismissed';
export type DetectionSource = 'rule_based' | 'simulated';
export type AttachmentType = 'none' | 'file' | 'image';

export type AppView =
  | 'chats'
  | 'contacts'
  | 'call'
  | 'protection'
  | 'history'
  | 'settings';

export interface UserAccount {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string;
  statusText?: string;
  aiProtectionEnabled: boolean;
  popupAlertsEnabled: boolean;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface UserDirectoryEntry {
  uid: string;
  displayName: string;
  searchName: string;
  emailHash: string;
  photoURL: string;
  statusText?: string;
  isOnline: boolean;
  lastSeenAt: Timestamp | null;
  createdAt: Timestamp | null;
}

export interface Conversation {
  conversationId: string;
  participants: string[];
  participantA: string;
  participantB: string;
  lastMessage: string;
  lastMessageSenderId: string;
  lastMessageRiskLevel: RiskLevel;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface ChatMessage {
  messageId: string;
  conversationId: string;
  senderId: string;
  text: string;
  attachmentType: AttachmentType;
  attachmentName: string;
  riskLevel: RiskLevel;
  riskReason: string;
  riskAdvice: string;
  riskCategories: string[];
  detectionSource: DetectionSource;
  createdAt: Timestamp | null;
}

export interface SecurityAlert {
  alertId: string;
  userId: string;
  conversationId: string;
  messageId: string;
  senderId: string;
  senderName: string;
  riskLevel: AlertRiskLevel;
  reason: string;
  advice: string;
  messagePreview: string;
  categories: string[];
  status: AlertStatus;
  detectionSource: DetectionSource;
  createdAt: Timestamp | null;
}

export interface RiskAnalysisResult {
  riskLevel: RiskLevel;
  score: number;
  reason: string;
  advice: string;
  categories: string[];
  matchedSignals: string[];
  detectionSource: DetectionSource;
}

export type CallMode = 'voice' | 'video';
export type CallState = 'idle' | 'outgoing' | 'incoming' | 'connected' | 'ended';

export interface ActiveCallSession {
  contact: Pick<UserDirectoryEntry, 'uid' | 'displayName' | 'photoURL' | 'statusText'>;
  mode: CallMode;
  state: CallState;
  startedAt: number | null;
  durationSeconds: number;
  isMuted: boolean;
  isCameraOn: boolean;
  isSpeakerOn: boolean;
  isSimulatedScamDemo?: boolean;
}
