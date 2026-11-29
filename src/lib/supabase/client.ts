import { createBrowserClient } from '@supabase/ssr';

let cachedClient: any = null;

function getActiveSupabaseKey(): string {
  const roleToken = process.env.NEXT_PUBLIC_SUPABASE_ROLE_TOKEN || '';
  if (roleToken) {
    try {
      if (typeof window !== 'undefined' && window.atob) {
        return window.atob(roleToken);
      }
      return Buffer.from(roleToken, 'base64').toString('utf8');
    } catch {}
  }
  return (
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
    process.env.NEXT_PUBLIC_SUPABASE_KEY ||
    'placeholder-anon-key'
  );
}

export function createClient() {
  if (cachedClient) return cachedClient;

  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://placeholder.supabase.co';
  const supabaseKey = getActiveSupabaseKey();

  cachedClient = createBrowserClient<any>(supabaseUrl, supabaseKey);
  return cachedClient;
}
