import { supabasePool } from "../db.js";

export type AssignableUser = { id: string; name: string };

// Everyone a ticket can be assigned to (D-31): agents and admins.
// Falls back to the email when a user never set a name, so the picker can still
// tell them apart. Only staff can call this, so the email isn't exposed to users.
export async function getAssignableUsers() {
  const result = await supabasePool.query<AssignableUser>(
    `
      SELECT id, COALESCE(name, email) AS name
      FROM public.users
      WHERE perm_level IN ('agent', 'admin')
      ORDER BY name
    `,
  );
  return result.rows;
}
