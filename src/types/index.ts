export type PetType = 'tunas' | 'koki' | 'kuning';

export type PlantVariety = 'sorgum' | 'kangkung' | 'sawi' | 'selada' | 'melon' | 'semangka' | 'cabai';
export type FishVariety = 'lele' | 'nila' | 'mas';
export type ChickenVariety = 'petelur';
export type PetVariety = string;

export interface PetState {
  visualState?: string;
  type: PetType;
  variety?: PetVariety;
  name: string;
  species: string;
  stat1Name: string; // e.g. Nutrisi, Pakan, Kenyang
  stat1: number;
  stat2Name: string; // e.g. Air, Air, Kandang
  stat2: number;
  stat3Name: string; // e.g. Senang
  stat3: number;
  speech: string;
  isHungryOrThirsty: boolean;
}

export interface FarmerRank {
  level: number;
  title: string;
  subtitle: string;
  currentCare: number;
  targetCare: number;
  description: string;
}

export interface UserProfile {
  phoneNumber?: string;
  username?: string;
  name: string;
  region: string;
  email: string;
  careFocus: ('tanaman' | 'ikan' | 'ayam')[];
  soundEnabled: boolean;
  reminderEnabled: boolean;
  textSize: 'small' | 'medium' | 'large';
  language: string;
  avatarUrl: string;
  isLoggedIn?: boolean;
  cultivationTimezone?: string;
  cultivationTimezoneConfirmed?: boolean;
  cultivationTimezoneSource?: 'manual'|'device';
}

export interface DiagnosisDetails {
  title: string;
  subtitle: string;
  explanation: string;
  steps: string[];
  tips: string;
  disclaimer: string;
}

export interface ConsultationDisplay { status: boolean; latency: boolean; sources: boolean }

export interface ConsultationMetadata {
  provider?: 'gemini' | 'rag' | 'local';
  guidance?: 'local';
  model?: string;
  imageAnalyzed: boolean;
  fallbackUsed?: boolean;
  fallbackReason?: string;
  refused?: boolean;
  latencyMs?: number;
  weatherContextUsed?: boolean;
  generationMode?: 'aiones_full' | 'hybrid_rag' | 'local_rag' | 'gemini_only' | 'local';
  ragStatus?: 'active' | 'disabled' | 'not_selected';
  fullRag?: { status: string };
  retrieval?: { status: string };
  localRetrieval?: {status:string};
  sources?: string[];
  sourceAttribution?: 'provider_reported' | 'supplied_context' | 'model_referenced_context';
  performance?: { totalMs: number };
}

export interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text: string;
  timestamp: string;
  photoUrl?: string;
  photoName?: string;
  delivery?: 'sending' | 'unsent';
  diagnosis?: DiagnosisDetails;
  providerMetadata?: ConsultationMetadata;
  request?: { client_request_id: string; state: 'pending' | 'failed' | 'completed'; media_id?: string; species?: string; intent: 'identify' | 'condition' | 'cause' | 'grow' | 'care'; external_consent?: boolean; include_weather?: boolean };
}

export interface ChatConversation {
  id: string;
  title: string;
  snippet: string;
  dateCategory: 'hari_ini' | 'kemarin' | 'minggu_ini' | 'lebih_lama';
  dateLabel: string;
  timestamp: string;
  updatedAt?: string;
  messages: ChatMessage[];
  isActive?: boolean;
}

export type ActiveScreen =
  | 'welcome'
  | 'login'
  | 'register'
  | 'forgot_password'
  | 'beranda'
  | 'pet_saya'
  | 'tutorial_budidaya'
  | 'jadwal'
  | 'jurnal'
  | 'chat_ai'
  | 'chat_history'
  | 'pengaturan'
  | 'rank_petani'
  | 'edit_profile';

