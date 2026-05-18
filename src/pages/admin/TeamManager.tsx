import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from 'sonner';
import { Loader2, Trash2, UserPlus } from 'lucide-react';
import { callAssignRole } from '@/lib/assign-role';
import { logActivity } from '@/lib/activity-log';

type TeamUser = { id: string; email: string; created_at: string; roles: string[] };

const TeamManager = () => {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'driver' | 'admin'>('driver');
  const [busy, setBusy] = useState(false);

  const load = async () => {
    setLoading(true);
    const { data, error } = await callAssignRole({ action: 'list' });
    if (error) { toast.error(error.message); setLoading(false); return; }
    setUsers(data?.users || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const assign = async () => {
    if (!email.trim()) return toast.error('Enter an email');
    // Check if user already exists in the list
    const existing = users.find(u => u.email?.toLowerCase() === email.trim().toLowerCase());
    if (!existing && password.trim().length < 6) {
      return toast.error('New user — please set a password (min 6 characters)');
    }
    setBusy(true);
    const { data, error } = await callAssignRole({ action: 'assign', email: email.trim(), password: password.trim() || undefined, role });
    setBusy(false);
    if (error || data?.error) return toast.error(error?.message || data?.error || 'Failed');
    toast.success(`${existing ? 'Assigned' : 'Created'} ${role}: ${email}`);
    logActivity({ action: existing ? 'team.assign_role' : 'team.create_user', entity_type: 'user', entity_id: email.trim(), description: `${existing ? 'Assigned' : 'Created'} ${role}: ${email.trim()}`, details: { role } });
    setEmail('');
    setPassword('');
    load();
  };

  const remove = async (user_id: string, r: string) => {
    if (!confirm(`Remove ${r} role from this user?`)) return;
    const { error, data } = await callAssignRole({ action: 'remove', user_id, role: r });
    if (error || data?.error) return toast.error(error?.message || data?.error);
    toast.success('Role removed');
    logActivity({ action: 'team.remove_role', entity_type: 'user', entity_id: user_id, description: `Removed role: ${r}`, details: { role: r } });
    load();
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Team & Drivers</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          Add staff and delivery drivers. If the email doesn't have an account yet, set a password to create one.
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg p-6 mb-6">
        <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">Assign Role / Create User</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
          <Input
            type="email"
            placeholder="user@example.com"
            value={email}
            onChange={e => setEmail(e.target.value)}
          />
          <Input
            type="text"
            placeholder="Password (only for new users, min 6 chars)"
            value={password}
            onChange={e => setPassword(e.target.value)}
          />
        </div>
        <div className="flex flex-col md:flex-row gap-3">
          <select
            value={role}
            onChange={e => setRole(e.target.value as 'driver' | 'admin')}
            className="px-4 py-2 border border-border bg-background rounded-md font-body text-sm"
          >
            <option value="driver">Driver</option>
            <option value="admin">Admin</option>
          </select>
          <Button onClick={assign} disabled={busy} className="gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            Assign
          </Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">Team Members</h2>
        {loading ? (
          <p className="text-center py-6 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading...</p>
        ) : (
          <div className="space-y-2">
            {users.filter(u => u.roles.length > 0).map(u => (
              <div key={u.id} className="flex items-center justify-between p-3 border border-border rounded-md">
                <div>
                  <p className="font-body font-semibold text-foreground">{u.email}</p>
                  <div className="flex gap-2 mt-1">
                    {u.roles.map(r => (
                      <span key={r} className="px-2 py-0.5 bg-primary/10 text-primary text-xs rounded-full uppercase font-bold">{r}</span>
                    ))}
                  </div>
                </div>
                <div className="flex gap-2">
                  {u.roles.map(r => (
                    <Button key={r} size="sm" variant="outline" onClick={() => remove(u.id, r)} className="gap-1">
                      <Trash2 className="w-3.5 h-3.5" /> {r}
                    </Button>
                  ))}
                </div>
              </div>
            ))}
            {users.filter(u => u.roles.length > 0).length === 0 && (
              <p className="text-center py-4 text-muted-foreground text-sm">No team members yet.</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default TeamManager;
