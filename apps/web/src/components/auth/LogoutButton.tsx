"use client";

import { useRouter } from "next/navigation";
import { createSupabaseBrowserClient } from "../../lib/supabase/browser";
import { Icon } from "../shared/Icon";

export function LogoutButton({ compact = false }: Readonly<{ compact?: boolean }>) {
  const router = useRouter();

  async function logout() {
    const supabase = createSupabaseBrowserClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button aria-label="Log out" className={compact ? "icon-button" : "button-secondary"} onClick={logout} title="Log out" type="button">
      <Icon name="logout" size={18} />{!compact ? <span>Log out</span> : null}
    </button>
  );
}
