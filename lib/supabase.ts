import { demoRole } from "./localDemo";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { DatabaseRows, OperationsWrites } from "./database.types";
import type { RpcContracts } from "./rpc";

type SupabaseDatabase = {
  public: {
    Tables: {
      [Table in keyof DatabaseRows]: {
        Row: DatabaseRows[Table];
        Insert: Table extends keyof OperationsWrites ? OperationsWrites[Table]["Insert"] : never;
        Update: Table extends keyof OperationsWrites ? OperationsWrites[Table]["Update"] : never;
        Relationships: [];
      };
    };
    Views: Record<never, never>;
    Functions: {
      [Name in keyof RpcContracts]: {
        Args: RpcContracts[Name]["Args"];
        Returns: Name extends "review_report" | "set_participation"
          ? RpcContracts[Name]["Returns"][]
          : RpcContracts[Name]["Returns"];
      };
    };
  };
};

export type HeatGridClient = SupabaseClient<SupabaseDatabase>;

let browserClient: HeatGridClient | null | undefined;

export function getSupabaseBrowserClient(): HeatGridClient | null {
  if (typeof window === "undefined" || demoRole()) return null;
  if (browserClient !== undefined) return browserClient;

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();

  if (!url || !key?.startsWith("sb_publishable_")) {
    browserClient = null;
    return browserClient;
  }

  try {
    browserClient = createClient<SupabaseDatabase>(url, key, {
      auth: { detectSessionInUrl: false },
    });
  } catch {
    browserClient = null;
  }

  return browserClient;
}
