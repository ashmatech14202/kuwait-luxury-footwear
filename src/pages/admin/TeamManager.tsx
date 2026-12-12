import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { toast } from 'sonner';
import { Loader2, Trash2, UserPlus, Save, ShieldCheck } from 'lucide-react';
import { callAssignRole } from '@/lib/assign-role';
import { logActivity } from '@/lib/activity-log';
import { supabase } from '@/integrations/supabase/client';
import { PERMISSION_SECTIONS, ALL_PERMISSION_KEYS } from '@/lib/permissions';
import { useQueryClient } from '@tanstack/react-query';

type TeamUser = { id: string; email: string; created_at: string; roles: string[]; permissions?: string[] };
type DriverProfile = { email: string; name: string; phone: string };

const TeamManager = () => {
  const queryClient = useQueryClient();
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [profiles, setProfiles] = useState<Record<string, DriverProfile>>({});
  const [loading, setLoading] = useState(true);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverPhone, setDriverPhone] = useState('');
  const [role, setRole] = useState<'driver' | 'admin' | 'staff'>('staff');
  const [newStaffPerms, setNewStaffPerms] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [edits, setEdits] = useState<Record<string, { name: string; phone: string }>>({});
  const [permEdits, setPermEdits] = useState<Record<string, string[]>>({});
  const [permSaving, setPermSaving] = useState<string | null>(null);

  const loadProfiles = async () => {
    const { data } = await supabase.from('driver_profiles' as any).select('email,name,phone');
    const map: Record<string, DriverProfile> = {};
    (data || []).forEach((r: any) => { map[(r.email || '').toLowerCase()] = { email: r.email, name: r.name || '', phone: r.phone || '' }; });
    setProfiles(map);
  };

  const load = async () => {
    setLoading(true);
    const { data, error } = await callAssignRole({ action: 'list' });
    await loadProfiles();
    if (error) { toast.error(error.message); setLoading(false); return; }
    setUsers(data?.users || []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const toggleNewPerm = (key: string) => {
    setNewStaffPerms(prev => prev.includes(key) ? prev.filter(k => k !== key) : [...prev, key]);
  };

  const togglePermFor = (userId: string, current: string[], key: string) => {
    const next = current.includes(key) ? current.filter(k => k !== key) : [...current, key];
    setPermEdits(prev => ({ ...prev, [userId]: next }));
  };

  const assign = async () => {
    if (!email.trim()) return toast.error('Enter an email');
    const existing = users.find(u => u.email?.toLowerCase() === email.trim().toLowerCase());
    if (!existing && password.trim().length < 6) {
      return toast.error('New user — please set a password (min 6 characters)');
    }
    setBusy(true);
    const { data, error } = await callAssignRole({ action: 'assign', email: email.trim(), password: password.trim() || undefined, role });
    if (error || data?.error) { setBusy(false); return toast.error(error?.message || data?.error || 'Failed'); }

    if (role === 'driver') {
      const lowerEmail = email.trim().toLowerCase();
      const { error: profErr } = await supabase.from('driver_profiles' as any).upsert({
        email: lowerEmail, name: driverName.trim(), phone: driverPhone.trim(),
      } as any, { onConflict: 'email' });
      if (profErr) toast.error('Role saved but driver profile failed: ' + profErr.message);
    }

    if (role === 'staff' && data?.user_id) {
      await callAssignRole({ action: 'set_permissions', user_id: data.user_id, permissions: newStaffPerms });
    }

    setBusy(false);
    queryClient.invalidateQueries({ queryKey: ['active-drivers'] });
    toast.success(`${existing ? 'Assigned' : 'Created'} ${role}: ${email}`);
    logActivity({ action: existing ? 'team.assign_role' : 'team.create_user', entity_type: 'user', entity_id: email.trim(), description: `${existing ? 'Assigned' : 'Created'} ${role}: ${email.trim()}`, details: { role } });
    setEmail(''); setPassword(''); setDriverName(''); setDriverPhone(''); setNewStaffPerms([]);
    load();
  };

  const saveDriverProfile = async (emailKey: string) => {
    const edit = edits[emailKey];
    if (!edit) return;
    const { error } = await supabase.from('driver_profiles' as any).upsert({
      email: emailKey, name: edit.name.trim(), phone: edit.phone.trim(),
    } as any, { onConflict: 'email' });
    if (error) return toast.error(error.message);
    toast.success('Driver info saved');
    queryClient.invalidateQueries({ queryKey: ['active-drivers'] });
    setEdits(prev => { const n = { ...prev }; delete n[emailKey]; return n; });
    loadProfiles();
  };

  const saveStaffPerms = async (userId: string) => {
    const next = permEdits[userId];
    if (!next) return;
    setPermSaving(userId);
    const { data, error } = await callAssignRole({ action: 'set_permissions', user_id: userId, permissions: next });
    setPermSaving(null);
    if (error || data?.error) return toast.error(error?.message || data?.error);
    toast.success('Permissions updated');
    logActivity({ action: 'team.set_permissions', entity_type: 'user', entity_id: userId, description: `Updated staff permissions`, details: { permissions: next } });
    setPermEdits(prev => { const n = { ...prev }; delete n[userId]; return n; });
    load();
  };

  const remove = async (user_id: string, r: string) => {
    if (!confirm(`Remove ${r} role from this user?`)) return;
    const { error, data } = await callAssignRole({ action: 'remove', user_id, role: r });
    if (error || data?.error) return toast.error(error?.message || data?.error);
    toast.success('Role removed');
    queryClient.invalidateQueries({ queryKey: ['active-drivers'] });
    logActivity({ action: 'team.remove_role', entity_type: 'user', entity_id: user_id, description: `Removed role: ${r}`, details: { role: r } });
    load();
  };

  const setAll = (userId: string, on: boolean) => {
    setPermEdits(prev => ({ ...prev, [userId]: on ? [...ALL_PERMISSION_KEYS] : [] }));
  };

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Team & Drivers</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">
          Add staff (with limited access), admins, and delivery drivers.
        </p>
      </div>

      <div className="bg-card border border-border rounded-lg p-6 mb-6">
        <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">Assign Role / Create User</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
          <Input type="email" placeholder="user@example.com" value={email} onChange={e => setEmail(e.target.value)} />
          <Input type="text" placeholder="Password (only for new users, min 6 chars)" value={password} onChange={e => setPassword(e.target.value)} />
        </div>
        {role === 'driver' && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 mb-3">
            <Input type="text" placeholder="Driver name (shown to customers)" value={driverName} onChange={e => setDriverName(e.target.value)} />
            <Input type="tel" placeholder="Driver phone (e.g. 9999XXXX)" value={driverPhone} onChange={e => setDriverPhone(e.target.value)} />
          </div>
        )}
        <div className="flex flex-col md:flex-row gap-3 mb-3">
          <select
            value={role}
            onChange={e => setRole(e.target.value as any)}
            className="px-4 py-2 border border-border bg-background rounded-md font-body text-sm"
          >
            <option value="staff">Staff (limited access)</option>
            <option value="driver">Driver</option>
            <option value="admin">Admin (full access)</option>
          </select>
          <Button onClick={assign} disabled={busy} className="gap-2">
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
            Assign
          </Button>
        </div>

        {role === 'staff' && (
          <div className="mt-4 border-t border-border pt-4">
            <div className="flex items-center justify-between mb-3">
              <p className="font-body text-sm font-semibold text-foreground flex items-center gap-2">
                <ShieldCheck className="w-4 h-4" /> Section access for this staff user
              </p>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setNewStaffPerms([...ALL_PERMISSION_KEYS])}>Select all</Button>
                <Button size="sm" variant="outline" onClick={() => setNewStaffPerms([])}>Clear</Button>
              </div>
            </div>
            <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
              {PERMISSION_SECTIONS.map(s => (
                <label key={s.key} className="flex items-center gap-2 p-2 border border-border rounded-md cursor-pointer hover:bg-muted/40">
                  <Checkbox checked={newStaffPerms.includes(s.key)} onCheckedChange={() => toggleNewPerm(s.key)} />
                  <span className="font-body text-sm">{s.label}</span>
                </label>
              ))}
            </div>
            <p className="text-xs text-muted-foreground mt-2">Staff can always see the Dashboard. They will only see the sections you check above.</p>
          </div>
        )}
      </div>

      <div className="bg-card border border-border rounded-lg p-6">
        <h2 className="font-heading text-lg font-bold uppercase text-foreground mb-4">Team Members</h2>
        {loading ? (
          <p className="text-center py-6 text-muted-foreground"><Loader2 className="w-5 h-5 animate-spin inline mr-2" /> Loading...</p>
        ) : (
          <div className="space-y-3">
            {users.filter(u => u.roles.length > 0).map(u => {
              const isDriver = u.roles.includes('driver');
              const isStaff = u.roles.includes('staff');
              const key = (u.email || '').toLowerCase();
              const profile = profiles[key] || { email: key, name: '', phone: '' };
              const edit = edits[key];
              const currentName = edit?.name ?? profile.name;
              const currentPhone = edit?.phone ?? profile.phone;
              const dirty = !!edit && (edit.name !== profile.name || edit.phone !== profile.phone);
              const currentPerms = permEdits[u.id] ?? (u.permissions || []);
              const permDirty = !!permEdits[u.id];

              return (
                <div key={u.id} className="p-3 border border-border rounded-md">
                  <div className="flex items-start justify-between gap-3 flex-wrap">
                    <div className="min-w-0 flex-1">
                      <p className="font-body font-semibold text-foreground truncate">{u.email}</p>
                      <div className="flex gap-2 mt-1 flex-wrap">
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

                  {isDriver && (
                    <div className="mt-3 grid grid-cols-1 md:grid-cols-[1fr_1fr_auto] gap-2 items-center">
                      <Input placeholder="Driver name" value={currentName}
                        onChange={e => setEdits(prev => ({ ...prev, [key]: { name: e.target.value, phone: currentPhone } }))} />
                      <Input type="tel" placeholder="Driver phone" value={currentPhone}
                        onChange={e => setEdits(prev => ({ ...prev, [key]: { name: currentName, phone: e.target.value } }))} />
                      <Button size="sm" disabled={!dirty} onClick={() => saveDriverProfile(key)} className="gap-1.5">
                        <Save className="w-3.5 h-3.5" /> Save
                      </Button>
                    </div>
                  )}

                  {isStaff && (
                    <div className="mt-3 border-t border-border pt-3">
                      <div className="flex items-center justify-between mb-2">
                        <p className="font-body text-xs font-semibold uppercase tracking-wider text-foreground/70 flex items-center gap-2">
                          <ShieldCheck className="w-3.5 h-3.5" /> Allowed sections
                        </p>
                        <div className="flex gap-2">
                          <Button size="sm" variant="outline" onClick={() => setAll(u.id, true)}>All</Button>
                          <Button size="sm" variant="outline" onClick={() => setAll(u.id, false)}>None</Button>
                          <Button size="sm" disabled={!permDirty || permSaving === u.id} onClick={() => saveStaffPerms(u.id)} className="gap-1.5">
                            {permSaving === u.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />} Save
                          </Button>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-1.5">
                        {PERMISSION_SECTIONS.map(s => (
                          <label key={s.key} className="flex items-center gap-2 p-1.5 rounded cursor-pointer hover:bg-muted/40">
                            <Checkbox checked={currentPerms.includes(s.key)} onCheckedChange={() => togglePermFor(u.id, currentPerms, s.key)} />
                            <span className="font-body text-xs">{s.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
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
