import { z } from 'zod';
import crypto from 'crypto';

// ==============================================================================
// REGEX CONSTANTS
// ==============================================================================
export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;
export const UTR_NUMBER_REGEX = /^[0-9]{12}$/;
export const INDIAN_PHONE_REGEX = /^(\+91)?[6-9]\d{9}$/;

// ==============================================================================
// HELPER: PHONE NUMBER SANITIZER
// ==============================================================================
export function sanitizeIndianPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length === 10) {
    return `+91${digits}`;
  }
  if (digits.length === 12 && digits.startsWith('91')) {
    return `+${digits}`;
  }
  return phone;
}

// ==============================================================================
// CRYPTO HELPERS (HMAC-SHA256 OTP SECURITY)
// ==============================================================================
export function hashOtp(otp: string, identifier: string, salt?: string): string {
  const activeSalt = salt || process.env.OTP_SECRET_SALT || 'default-splitpay-secure-salt-32chars!';
  return crypto
    .createHmac('sha256', activeSalt)
    .update(`${identifier}:${otp}`)
    .digest('hex');
}

export function generateCryptoOtp(): string {
  // Generate secure 6-digit integer from 100000 to 999999
  const buffer = crypto.randomBytes(4);
  const num = buffer.readUInt32BE(0) % 900000 + 100000;
  return num.toString();
}

// ==============================================================================
// ZOD SCHEMAS
// ==============================================================================

export const sendOtpSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(3, 'Identifier is too short')
    .refine((val) => {
      const isEmail = z.string().email().safeParse(val).success;
      const isPhone = INDIAN_PHONE_REGEX.test(val.replace(/\s+/g, ''));
      return isEmail || isPhone;
    }, 'Must be a valid email or 10-digit Indian mobile number'),
  channel: z.enum(['sms', 'email']),
});

export const verifyOtpSchema = z.object({
  identifier: z.string().trim().min(3),
  otp: z.string().trim().regex(/^\d{6}$/, 'OTP must be exactly 6 digits'),
  channel: z.enum(['sms', 'email']),
});

export const profileUpdateSchema = z.object({
  full_name: z.string().trim().min(2, 'Full name must be at least 2 characters').max(100),
  username: z
    .string()
    .trim()
    .min(3, 'Username must be at least 3 characters')
    .max(30)
    .regex(/^[a-zA-Z0-9_]+$/, 'Username can only contain letters, numbers, and underscores')
    .optional()
    .nullable(),
  primary_upi_id: z
    .string()
    .trim()
    .regex(UPI_ID_REGEX, 'Invalid UPI ID format (e.g. name@okaxis, user@okhdfcbank)'),
  backup_upi_id: z
    .string()
    .trim()
    .regex(UPI_ID_REGEX, 'Invalid Backup UPI ID format')
    .optional()
    .nullable()
    .or(z.literal('')),
  bank_nickname: z.string().trim().max(50).optional().nullable(),
  bio: z.string().trim().max(255).optional().nullable(),
  phone: z
    .string()
    .trim()
    .regex(/^[0-9]{10}$/, 'Must be a valid 10-digit mobile number')
    .optional()
    .nullable()
    .or(z.literal('')),
  hide_phone: z.boolean().default(false),
  avatar_url: z.string().url().optional().nullable().or(z.literal('')),
  theme_preferences: z
    .object({
      theme: z.enum([
        'material-you',
        'calculator-core',
        'soft-neumorphic',
        'futuristic-genz',
        'paramagnetic',
        'spider-verse',
        'dark-knight',
        'voxel-craft',
        'cred-luxury',
        'custom-wallpaper',
        'doctor-doom',
        'apple-frosted', // backwards compatibility fallback
        'midnight-fintech',
        'warm-paper',
      ]),
      mode: z.enum(['system', 'light', 'dark']),
      accent: z.string().regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/),
      radius: z.enum(['sharp', 'balanced', 'apple', 'pill']),
      glass: z.enum(['matte', 'subtle', 'ultra']),
      font: z.enum(['sans', 'mono', 'geometric', 'pixel', 'cyber']),
      density: z.enum(['compact', 'comfortable']),
      haptics: z.boolean(),
      wallpaper_url: z.string().optional().nullable(),
      upi_qr_url: z.string().optional().nullable(),
    })
    .optional(),
});

export const createGroupSchema = z.object({
  name: z.string().trim().min(2, 'Group name must be at least 2 characters').max(100),
  description: z.string().trim().max(255).optional().nullable(),
  avatar_url: z.string().url().optional().nullable().or(z.literal('')),
});

export const addMemberByCodeSchema = z.object({
  group_id: z.string().uuid('Invalid group ID'),
  profile_code: z
    .string()
    .trim()
    .min(4)
    .max(16)
    .transform((val) => val.toUpperCase()),
});

export const createSubChannelSchema = z.object({
  group_id: z.string().uuid('Invalid group ID'),
  name: z
    .string()
    .trim()
    .min(2, 'Channel name must be at least 2 characters')
    .max(100)
    .transform((val) => (val.startsWith('#') ? val.substring(1) : val)),
  description: z.string().trim().max(255).optional().nullable(),
});

export const createMoneyRequestSchema = z.object({
  sub_channel_id: z.string().uuid('Invalid sub-channel ID'),
  payer_id: z.string().uuid('Invalid payer ID'),
  amount: z
    .number({ invalid_type_error: 'Amount must be a number' })
    .positive('Amount must be greater than ₹0')
    .max(1000000, 'Single request limit is ₹10,00,000')
    .transform((val) => Math.round(val * 100) / 100),
  category: z.string().trim().min(1).default('general'),
  note: z.string().trim().max(255).optional().nullable(),
});

export const requestStateTransitionSchema = z.object({
  request_id: z.string().uuid('Invalid request ID'),
  action: z.enum(['APPROVE', 'DENY', 'START_PAY', 'MANUAL_CLOSE_REQUEST', 'CONFIRM_MANUAL_CLOSE']),
  deny_reason: z.string().trim().max(255).optional().nullable(),
});

export const verifyPaymentSchema = z.object({
  request_id: z.string().uuid('Invalid request ID'),
  utr_number: z.string().trim().regex(UTR_NUMBER_REGEX, 'UTR must be exactly 12 digits').optional().nullable(),
  image_base64: z.string().optional().nullable(),
  mime_type: z.string().default('image/jpeg').optional(),
});

export const scanBillSchema = z.object({
  image_base64: z.string().min(10, 'Bill image data is required'),
  mime_type: z.string().default('image/jpeg'),
});

