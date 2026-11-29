import { createClient } from "@supabase/supabase-js";

export const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
);

export type Contact = {
  id?: string;
  name: string;
  address: string | null;
  gender: string | null;
  state: string | null;
  city: string | null;
  pincode: string | null;
  phone: string | null;
  source: string | null;
  email: string | null;
};
