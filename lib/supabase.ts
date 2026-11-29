import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export type Contact = {
  id?: string;
  name: string;
  phone: string | null;
  email: string | null;
  city: string | null;
  community: string | null;
  tags: string | null;
  notes: string | null;
  consent: boolean;
};
