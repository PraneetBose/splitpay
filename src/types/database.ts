export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type RequestStatus =
  | 'PENDING_APPROVAL'
  | 'APPROVED_ACTIVE'
  | 'DENIED'
  | 'AUTO_VERIFIED'
  | 'MANUAL_APPROVED'
  | 'SETTLED_DISABLED';

export type MemberRole = 'admin' | 'member';

export type ThemePreset =
  | 'material-you'
  | 'calculator-core'
  | 'soft-neumorphic'
  | 'futuristic-genz'
  | 'paramagnetic'
  | 'spider-verse'
  | 'dark-knight'
  | 'voxel-craft'
  | 'cred-luxury'
  | 'custom-wallpaper'
  | 'doctor-doom';

export type ColorMode = 'system' | 'light' | 'dark';
export type CornerRadius = 'sharp' | 'balanced' | 'apple' | 'pill';
export type GlassIntensity = 'matte' | 'subtle' | 'ultra';
export type FontStyle = 'sans' | 'mono' | 'geometric' | 'pixel' | 'cyber';
export type SpacingDensity = 'compact' | 'comfortable';

export interface ThemePreferences {
  theme: ThemePreset;
  mode: ColorMode;
  accent: string;
  radius: CornerRadius;
  glass: GlassIntensity;
  font: FontStyle;
  density: SpacingDensity;
  haptics: boolean;
  wallpaper_url?: string;
  upi_qr_url?: string;
}

export interface Profile {
  id: string;
  profile_code: string;
  phone: string | null;
  phone_verified: boolean;
  email: string | null;
  email_verified: boolean;
  full_name: string;
  username: string | null;
  avatar_url: string | null;
  primary_upi_id: string;
  backup_upi_id: string | null;
  bank_nickname: string | null;
  bio: string | null;
  hide_phone: boolean;
  upi_qr_url?: string | null;
  theme_preferences: ThemePreferences;
  created_at: string;
  updated_at: string;
}

export interface Group {
  id: string;
  name: string;
  description: string | null;
  avatar_url: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string;
  role: MemberRole;
  joined_at: string;
  profile?: Profile;
}

export interface SubChannel {
  id: string;
  group_id: string;
  name: string;
  description: string | null;
  is_archived: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface VerificationMetadata {
  extracted_amount?: number;
  extracted_receiver_upi?: string;
  extracted_timestamp?: string;
  extracted_utr?: string;
  ocr_status?: string;
  raw_text?: string;
  matched_amount?: boolean;
  matched_upi?: boolean;
  matched_utr?: boolean;
  confidence_score?: number;
  verified_by?: 'GEMINI_VISION_AI' | 'MANUAL_TAKER_CONFIRM';
}

export interface MoneyRequest {
  id: string;
  sub_channel_id: string;
  requester_id: string;
  payer_id: string;
  amount: number;
  category: string;
  note: string | null;
  status: RequestStatus;
  deny_reason: string | null;
  is_paying_lock: string | null;
  utr_number: string | null;
  payment_proof_url: string | null;
  verification_metadata: VerificationMetadata;
  settled_at: string | null;
  created_at: string;
  updated_at: string;
  requester?: Profile;
  payer?: Profile;
}

export type MessageType =
  | 'chat'
  | 'payment_request'
  | 'payment_approved'
  | 'payment_denied'
  | 'payment_settled'
  | 'system';

export interface ChannelMessage {
  id: string;
  sub_channel_id: string;
  user_id: string | null;
  message_type: MessageType;
  content: string;
  metadata?: {
    request_id?: string;
    amount?: number;
    requester_id?: string;
    requester_name?: string;
    payer_id?: string;
    payer_name?: string;
    note?: string;
    deny_reason?: string;
    status?: string;
    utr_number?: string;
    [key: string]: any;
  };
  created_at: string;
  user?: Profile;
}

export interface NotificationItem {
  id: string;
  user_id: string;
  title: string;
  message: string;
  type:
    | 'REQUEST_RECEIVED'
    | 'REQUEST_APPROVED'
    | 'REQUEST_DENIED'
    | 'PAYMENT_SETTLED'
    | 'MANUAL_CLOSE_REQUESTED'
    | 'CHANNEL_ARCHIVED'
    | 'PAYMENT_REMINDER'
    | 'CHAT_MESSAGE';
  link_url: string | null;
  is_read: boolean;
  created_at: string;
}

export interface OtpRecord {
  id: string;
  identifier: string;
  channel: 'sms' | 'email';
  otp_hash: string;
  attempts: number;
  max_attempts: number;
  expires_at: string;
  consumed: boolean;
  created_at: string;
}

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: Profile;
        Insert: Partial<Profile> & { id: string; full_name: string; primary_upi_id: string };
        Update: Partial<Profile>;
        Relationships: [];
      };
      groups: {
        Row: Group;
        Insert: Partial<Group> & { name: string };
        Update: Partial<Group>;
        Relationships: [];
      };
      group_members: {
        Row: GroupMember;
        Insert: { group_id: string; user_id: string } & Partial<GroupMember>;
        Update: Partial<GroupMember>;
        Relationships: [];
      };
      sub_channels: {
        Row: SubChannel;
        Insert: { group_id: string; name: string } & Partial<SubChannel>;
        Update: Partial<SubChannel>;
        Relationships: [];
      };
      money_requests: {
        Row: MoneyRequest;
        Insert: {
          sub_channel_id: string;
          requester_id: string;
          payer_id: string;
          amount: number;
        } & Partial<MoneyRequest>;
        Update: Partial<MoneyRequest>;
        Relationships: [];
      };
      notifications: {
        Row: NotificationItem;
        Insert: {
          user_id: string;
          title: string;
          message: string;
          type: string;
        } & Partial<NotificationItem>;
        Update: Partial<NotificationItem>;
        Relationships: [];
      };
      otps: {
        Row: OtpRecord;
        Insert: {
          identifier: string;
          channel: 'sms' | 'email';
          otp_hash: string;
          expires_at: string;
        } & Partial<OtpRecord>;
        Update: Partial<OtpRecord>;
        Relationships: [];
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: {
      request_status_enum: RequestStatus;
      member_role_enum: MemberRole;
    };
  };
};
