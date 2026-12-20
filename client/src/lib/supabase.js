// Optional Supabase Client Configuration
// Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in client/.env when connecting
// to a hosted Supabase project. Otherwise, BLANKET RUN runs seamlessly against its
// built-in ACID Express + SQLite + SSE real-time backend.

export const supabaseConfig = {
  url: import.meta.env.VITE_SUPABASE_URL || '',
  anonKey: import.meta.env.VITE_SUPABASE_ANON_KEY || '',
  get enabled() {
    return Boolean(this.url && this.anonKey);
  }
};
