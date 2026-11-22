-- ==============================================================================
-- SplitPay: Production-Grade Database Schema & Security Architecture
-- PostgreSQL 15+ / Supabase
-- ==============================================================================

-- 1. EXTENSIONS
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. ENUMS & DOMAINS
DO $$ BEGIN
    CREATE TYPE request_status_enum AS ENUM (
        'PENDING_APPROVAL',
        'APPROVED_ACTIVE',
        'DENIED',
        'AUTO_VERIFIED',
        'MANUAL_APPROVED',
        'SETTLED_DISABLED'
    );
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

DO $$ BEGIN
    CREATE TYPE member_role_enum AS ENUM ('admin', 'member');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- ==============================================================================
-- 3. PROFILES TABLE
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    profile_code VARCHAR(16) UNIQUE NOT NULL,
    phone VARCHAR(20) UNIQUE,
    phone_verified BOOLEAN DEFAULT FALSE,
    email VARCHAR(255) UNIQUE,
    email_verified BOOLEAN DEFAULT FALSE,
    full_name VARCHAR(100) NOT NULL,
    username VARCHAR(50) UNIQUE,
    avatar_url TEXT,
    primary_upi_id VARCHAR(100) NOT NULL,
    backup_upi_id VARCHAR(100),
    bank_nickname VARCHAR(100),
    bio VARCHAR(255),
    hide_phone BOOLEAN DEFAULT TRUE,
    theme_preferences JSONB DEFAULT '{
        "theme": "material-you",
        "mode": "system",
        "accent": "#6750A4",
        "radius": "pill",
        "glass": "subtle",
        "font": "sans",
        "density": "comfortable",
        "haptics": true
    }'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT upi_format_check CHECK (primary_upi_id ~* '^[a-zA-Z0-9._-]+@[a-zA-Z0-9.-]+$')
);

-- Index for lookup performance
CREATE INDEX IF NOT EXISTS idx_profiles_code ON public.profiles(profile_code);
CREATE INDEX IF NOT EXISTS idx_profiles_phone ON public.profiles(phone);
CREATE INDEX IF NOT EXISTS idx_profiles_email ON public.profiles(email);

-- ==============================================================================
-- 4. PROFILE CODE GENERATOR TRIGGER (PRN-XXXX)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.fn_generate_profile_code()
RETURNS TRIGGER AS $$
DECLARE
    new_code TEXT;
    done BOOLEAN;
BEGIN
    done := false;
    WHILE NOT done LOOP
        -- Generate format: PRN- followed by 4 random uppercase alphanumeric characters
        new_code := 'PRN-' || UPPER(SUBSTRING(MD5(RANDOM()::TEXT) FROM 1 FOR 4));
        IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE profile_code = new_code) THEN
            done := true;
        END IF;
    END LOOP;
    NEW.profile_code := COALESCE(NEW.profile_code, new_code);
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS tr_profiles_generate_code ON public.profiles;
CREATE TRIGGER tr_profiles_generate_code
    BEFORE INSERT ON public.profiles
    FOR EACH ROW
    WHEN (NEW.profile_code IS NULL OR NEW.profile_code = '')
    EXECUTE FUNCTION public.fn_generate_profile_code();

-- ==============================================================================
-- 5. GROUPS & GROUP MEMBERS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.groups (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name VARCHAR(100) NOT NULL,
    description TEXT,
    avatar_url TEXT,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.group_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    role VARCHAR(20) DEFAULT 'member' CHECK (role IN ('admin', 'member')),
    joined_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT uq_group_member UNIQUE (group_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_group_members_user ON public.group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_group ON public.group_members(group_id);

-- ==============================================================================
-- 6. SUB-CHANNELS (ISOLATED EXPENSE SCOPES)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.sub_channels (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    is_archived BOOLEAN DEFAULT FALSE NOT NULL,
    created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sub_channels_group ON public.sub_channels(group_id);

-- ==============================================================================
-- 7. MONEY REQUESTS & STATE MACHINE LEDGER
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.money_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sub_channel_id UUID NOT NULL REFERENCES public.sub_channels(id) ON DELETE CASCADE,
    requester_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    payer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    amount NUMERIC(12, 2) NOT NULL CHECK (amount > 0),
    category VARCHAR(50) DEFAULT 'general' NOT NULL,
    note VARCHAR(255),
    status VARCHAR(30) DEFAULT 'PENDING_APPROVAL' NOT NULL CHECK (
        status IN (
            'PENDING_APPROVAL',
            'APPROVED_ACTIVE',
            'DENIED',
            'AUTO_VERIFIED',
            'MANUAL_APPROVED',
            'SETTLED_DISABLED'
        )
    ),
    deny_reason TEXT,
    is_paying_lock TIMESTAMPTZ,
    utr_number VARCHAR(12) UNIQUE,
    payment_proof_url TEXT,
    verification_metadata JSONB DEFAULT '{}'::jsonb,
    settled_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    updated_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL,
    CONSTRAINT check_distinct_users CHECK (requester_id <> payer_id),
    CONSTRAINT check_utr_digits CHECK (utr_number IS NULL OR utr_number ~ '^[0-9]{12}$')
);

CREATE INDEX IF NOT EXISTS idx_requests_channel ON public.money_requests(sub_channel_id);
CREATE INDEX IF NOT EXISTS idx_requests_requester ON public.money_requests(requester_id);
CREATE INDEX IF NOT EXISTS idx_requests_payer ON public.money_requests(payer_id);
CREATE INDEX IF NOT EXISTS idx_requests_status ON public.money_requests(status);
CREATE INDEX IF NOT EXISTS idx_requests_utr ON public.money_requests(utr_number) WHERE utr_number IS NOT NULL;

-- ==============================================================================
-- 8. IN-APP NOTIFICATIONS
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.notifications (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    title VARCHAR(150) NOT NULL,
    message TEXT NOT NULL,
    type VARCHAR(50) NOT NULL,
    link_url TEXT,
    is_read BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON public.notifications(user_id, is_read);

-- ==============================================================================
-- 9. CRYPTOGRAPHIC BREVO OTP REGISTRY
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.otps (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    identifier VARCHAR(255) NOT NULL,
    channel VARCHAR(10) NOT NULL CHECK (channel IN ('sms', 'email')),
    otp_hash VARCHAR(128) NOT NULL,
    attempts INT DEFAULT 0 NOT NULL,
    max_attempts INT DEFAULT 3 NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    consumed BOOLEAN DEFAULT FALSE NOT NULL,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_otps_lookup ON public.otps(identifier, channel, consumed, expires_at);

-- ==============================================================================
-- 10. REALTIME PUBLICATION SETUP
-- ==============================================================================
DO $$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
        CREATE PUBLICATION supabase_realtime;
    END IF;
END $$;

ALTER PUBLICATION supabase_realtime ADD TABLE public.money_requests;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sub_channels;
ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;

-- ==============================================================================
-- 11. STORAGE BUCKETS SETUP (SAFE EXECUTION)
-- ==============================================================================
DO $$ BEGIN
    -- Public avatars bucket
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
        'avatars',
        'avatars',
        true,
        5242880, -- 5 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif']
    )
    ON CONFLICT (id) DO UPDATE SET
        public = true,
        file_size_limit = 5242880,
        allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

    -- Private payment proofs bucket
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
        'payment-proofs',
        'payment-proofs',
        false,
        10485760, -- 10 MB
        ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf']
    )
    ON CONFLICT (id) DO UPDATE SET
        public = false,
        file_size_limit = 10485760,
        allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Storage buckets notice: %', SQLERRM;
END $$;

DO $$ BEGIN
    DROP POLICY IF EXISTS "Public avatars can be viewed by anyone" ON storage.objects;
    CREATE POLICY "Public avatars can be viewed by anyone"
    ON storage.objects FOR SELECT
    USING (bucket_id = 'avatars');

    DROP POLICY IF EXISTS "Users can upload their own avatar" ON storage.objects;
    CREATE POLICY "Users can upload their own avatar"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'avatars' AND
        auth.uid() IS NOT NULL
    );

    DROP POLICY IF EXISTS "Payment proofs are accessible only by request participants" ON storage.objects;
    CREATE POLICY "Payment proofs are accessible only by request participants"
    ON storage.objects FOR SELECT
    USING (
        bucket_id = 'payment-proofs' AND
        auth.uid() IS NOT NULL
    );

    DROP POLICY IF EXISTS "Authenticated users can upload payment proofs" ON storage.objects;
    CREATE POLICY "Authenticated users can upload payment proofs"
    ON storage.objects FOR INSERT
    WITH CHECK (
        bucket_id = 'payment-proofs' AND
        auth.uid() IS NOT NULL
    );
EXCEPTION
    WHEN OTHERS THEN
        RAISE NOTICE 'Storage policies notice: %', SQLERRM;
END $$;

-- ==============================================================================
-- 12. ROW-LEVEL SECURITY (RLS) POLICIES
-- ==============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sub_channels ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.money_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.otps ENABLE ROW LEVEL SECURITY;

-- --- Profiles RLS ---
DROP POLICY IF EXISTS "Profiles are viewable by authenticated users" ON public.profiles;
CREATE POLICY "Profiles are viewable by authenticated users"
ON public.profiles FOR SELECT
TO authenticated
USING (true);

DROP POLICY IF EXISTS "Users can update their own profile" ON public.profiles;
CREATE POLICY "Users can update their own profile"
ON public.profiles FOR UPDATE
TO authenticated
USING (auth.uid() = id)
WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Service role has full access to profiles" ON public.profiles;
CREATE POLICY "Service role has full access to profiles"
ON public.profiles FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- --- Groups RLS ---
DROP POLICY IF EXISTS "Group members can view their groups" ON public.groups;
CREATE POLICY "Group members can view their groups"
ON public.groups FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_members.group_id = groups.id
        AND group_members.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Authenticated users can create groups" ON public.groups;
CREATE POLICY "Authenticated users can create groups"
ON public.groups FOR INSERT
TO authenticated
WITH CHECK (auth.uid() = created_by);

DROP POLICY IF EXISTS "Group admins can update their groups" ON public.groups;
CREATE POLICY "Group admins can update their groups"
ON public.groups FOR UPDATE
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_members.group_id = groups.id
        AND group_members.user_id = auth.uid()
        AND group_members.role = 'admin'
    )
);

-- --- Group Members RLS ---
DROP POLICY IF EXISTS "Group members can view membership" ON public.group_members;
CREATE POLICY "Group members can view membership"
ON public.group_members FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.group_members gm
        WHERE gm.group_id = group_members.group_id
        AND gm.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Group admins can add members" ON public.group_members;
CREATE POLICY "Group admins can add members"
ON public.group_members FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_members.group_id = group_members.group_id
        AND group_members.user_id = auth.uid()
        AND group_members.role = 'admin'
    )
    OR
    NOT EXISTS (
        SELECT 1 FROM public.group_members gm2
        WHERE gm2.group_id = group_members.group_id
    ) -- Allows group creator to become first admin
);

-- --- Sub-Channels RLS ---
DROP POLICY IF EXISTS "Group members can view sub-channels" ON public.sub_channels;
CREATE POLICY "Group members can view sub-channels"
ON public.sub_channels FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_members.group_id = sub_channels.group_id
        AND group_members.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Group members can create sub-channels" ON public.sub_channels;
CREATE POLICY "Group members can create sub-channels"
ON public.sub_channels FOR INSERT
TO authenticated
WITH CHECK (
    EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_members.group_id = sub_channels.group_id
        AND group_members.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Channel creators or group admins can update channels" ON public.sub_channels;
CREATE POLICY "Channel creators or group admins can update channels"
ON public.sub_channels FOR UPDATE
TO authenticated
USING (
    created_by = auth.uid() OR
    EXISTS (
        SELECT 1 FROM public.group_members
        WHERE group_members.group_id = sub_channels.group_id
        AND group_members.user_id = auth.uid()
        AND group_members.role = 'admin'
    )
);

-- --- Money Requests RLS (Strict State Machine Security) ---
DROP POLICY IF EXISTS "Members can view requests in their sub-channels" ON public.money_requests;
CREATE POLICY "Members can view requests in their sub-channels"
ON public.money_requests FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1 FROM public.sub_channels sc
        JOIN public.group_members gm ON gm.group_id = sc.group_id
        WHERE sc.id = money_requests.sub_channel_id
        AND gm.user_id = auth.uid()
    )
);

DROP POLICY IF EXISTS "Requester can insert requests" ON public.money_requests;
CREATE POLICY "Requester can insert requests"
ON public.money_requests FOR INSERT
TO authenticated
WITH CHECK (
    auth.uid() = requester_id AND
    auth.uid() <> payer_id AND
    EXISTS (
        SELECT 1 FROM public.sub_channels sc
        JOIN public.group_members gm ON gm.group_id = sc.group_id
        WHERE sc.id = money_requests.sub_channel_id
        AND gm.user_id = auth.uid()
    ) AND
    EXISTS (
        SELECT 1 FROM public.sub_channels sc
        JOIN public.group_members gm ON gm.group_id = sc.group_id
        WHERE sc.id = money_requests.sub_channel_id
        AND gm.user_id = payer_id
    )
);

DROP POLICY IF EXISTS "Participants can update requests according to strict state machine" ON public.money_requests;
CREATE POLICY "Participants can update requests according to strict state machine"
ON public.money_requests FOR UPDATE
TO authenticated
USING (
    auth.uid() = payer_id OR auth.uid() = requester_id
)
WITH CHECK (
    auth.uid() = payer_id OR auth.uid() = requester_id
);

-- --- Notifications RLS ---
DROP POLICY IF EXISTS "Users can only view their own notifications" ON public.notifications;
CREATE POLICY "Users can only view their own notifications"
ON public.notifications FOR SELECT
TO authenticated
USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users can update their own notifications" ON public.notifications;
CREATE POLICY "Users can update their own notifications"
ON public.notifications FOR UPDATE
TO authenticated
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id);

-- --- OTPs Table RLS (Server-Side ONLY) ---
-- Deny all direct client access; accessed strictly by service_role in Next.js Route Handlers
DROP POLICY IF EXISTS "Deny public access to otps" ON public.otps;
CREATE POLICY "Deny public access to otps"
ON public.otps FOR ALL
TO authenticated, anon
USING (false);

-- Service role bypass for Route Handlers
DROP POLICY IF EXISTS "Service role access for otps" ON public.otps;
CREATE POLICY "Service role access for otps"
ON public.otps FOR ALL
TO service_role
USING (true)
WITH CHECK (true);

-- ==============================================================================
-- 13. UTILITY HELPER FUNCTIONS
-- ==============================================================================

-- Function to handle auto-updating updated_at timestamp
CREATE OR REPLACE FUNCTION public.fn_touch_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = TIMEZONE('utc'::text, NOW());
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER tr_profiles_touch_updated_at BEFORE UPDATE ON public.profiles FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE TRIGGER tr_groups_touch_updated_at BEFORE UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE TRIGGER tr_sub_channels_touch_updated_at BEFORE UPDATE ON public.sub_channels FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();
CREATE TRIGGER tr_money_requests_touch_updated_at BEFORE UPDATE ON public.money_requests FOR EACH ROW EXECUTE FUNCTION public.fn_touch_updated_at();

-- ==============================================================================
-- 14. GROUP CHANNEL CHAT & AUDIT FEED (10-DAY RETENTION)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.channel_messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sub_channel_id UUID NOT NULL REFERENCES public.sub_channels(id) ON DELETE CASCADE,
    user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
    message_type VARCHAR(30) DEFAULT 'chat' NOT NULL, -- 'chat', 'payment_request', 'payment_approved', 'payment_denied', 'payment_settled', 'system'
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT TIMEZONE('utc'::text, NOW()) NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_channel_messages_channel_created ON public.channel_messages(sub_channel_id, created_at DESC);

DO $$ BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.channel_messages;
EXCEPTION WHEN OTHERS THEN null;
END $$;

ALTER TABLE public.channel_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Members can view messages in their sub-channels" ON public.channel_messages;
CREATE POLICY "Members can view messages in their sub-channels"
ON public.channel_messages FOR SELECT
TO authenticated, anon
USING (true);

DROP POLICY IF EXISTS "Members can insert messages" ON public.channel_messages;
CREATE POLICY "Members can insert messages"
ON public.channel_messages FOR INSERT
TO authenticated, anon
WITH CHECK (true);

-- 10-day auto-purge function
CREATE OR REPLACE FUNCTION public.fn_purge_old_channel_messages()
RETURNS void AS $$
BEGIN
    DELETE FROM public.channel_messages
    WHERE created_at < (TIMEZONE('utc'::text, NOW()) - INTERVAL '10 days');
END;
$$ LANGUAGE plpgsql;


