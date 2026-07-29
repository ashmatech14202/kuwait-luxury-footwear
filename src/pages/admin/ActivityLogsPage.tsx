import { useEffect, useMemo, useState } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { fetchAllRows } from '@/lib/fetch-all';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Loader2, Activity, Search, Trash2, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { formatDistanceToNow, format } from 'date-fns';

type Log = {
  id: string;
  user_id: string | null;
  user_email: string | null;
  user_role: string | null;
  action: string;
  entity_type: string | null;
  entity_id: string | null;
  description: string | null;
  details: any;
  created_at: string;
};

const PAGE_SIZE = 100;

const ActivityLogsPage = () => {
  const [logs, setLogs] = useState<Log[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [userFilter, setUserFilter] = useState('all');
  const [actionFilter, setActionFilter] = useState('all');

  const load = async () => {
    setLoading(true);
    try {
      const data = await fetchAllRows<Log>((from, to) =>
        supabase.from('activity_logs' as any).select('*').order('created_at', { ascending: false }).range(from, to)
      , { maxRows: 20000 });
      setLogs(data);
    } catch (e: any) {
      toast.error(e?.message || 'Failed to load logs');
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    const channel = supabase
      .channel('activity_logs_live')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'activity_logs' }, (payload) => {
        setLogs(prev => [payload.new as Log, ...prev]);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  const users = useMemo(() => Array.from(new Set(logs.map(l => l.user_email).filter(Boolean))) as string[], [logs]);
  const actions = useMemo(() => Array.from(new Set(logs.map(l => l.action).filter(Boolean))), [logs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter(l => {
      if (userFilter !== 'all' && l.user_email !== userFilter) return false;
      if (actionFilter !== 'all' && l.action !== actionFilter) return false;
      if (q) {
        const hay = [l.user_email, l.action, l.entity_type, l.entity_id, l.description, JSON.stringify(l.details)]
          .filter(Boolean).join(' ').toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [logs, search, userFilter, actionFilter]);

  const clearOld = async () => {
    if (!confirm('Delete activity logs older than 30 days?')) return;
    const cutoff = new Date(Date.now() - 30 * 86400000).toISOString();
    const { error } = await supabase.from('activity_logs' as any).delete().lt('created_at', cutoff);
    if (error) return toast.error(error.message);
    toast.success('Old logs cleared');
    load();
  };

  return (
    <div>
      <div className="mb-6 flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground flex items-center gap-2">
            <Activity className="w-7 h-7" /> Activity Logs
          </h1>
          <p className="font-body text-sm text-muted-foreground mt-1">
            Track every admin and driver action with timestamps. Live updates.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={load} className="gap-2"><RefreshCw className="w-4 h-4" /> Refresh</Button>
          <Button variant="outline" onClick={clearOld} className="gap-2"><Trash2 className="w-4 h-4" /> Clear &gt;30d</Button>
        </div>
      </div>

      <div className="bg-card border border-border rounded-lg p-4 mb-4 grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="Search action, entity, details..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>
        <select value={userFilter} onChange={e => setUserFilter(e.target.value)} className="px-3 py-2 border border-border bg-background rounded-md font-body text-sm">
          <option value="all">All users</option>
          {users.map(u => <option key={u} value={u}>{u}</option>)}
        </select>
        <select value={actionFilter} onChange={e => setActionFilter(e.target.value)} className="px-3 py-2 border border-border bg-background rounded-md font-body text-sm">
          <option value="all">All actions</option>
          {actions.map(a => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>

      <div className="bg-card border border-border rounded-lg overflow-hidden">
        {loading ? (
          <p className="p-8 text-center text-muted-foreground"><Loader2 className="w-5 h-5 inline animate-spin mr-2" /> Loading...</p>
        ) : filtered.length === 0 ? (
          <p className="p-8 text-center text-muted-foreground text-sm">No activity yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="text-left px-4 py-3">When</th>
                  <th className="text-left px-4 py-3">User</th>
                  <th className="text-left px-4 py-3">Role</th>
                  <th className="text-left px-4 py-3">Action</th>
                  <th className="text-left px-4 py-3">Target</th>
                  <th className="text-left px-4 py-3">Details</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(l => (
                  <tr key={l.id} className="border-t border-border hover:bg-muted/30 align-top">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-medium text-foreground">{formatDistanceToNow(new Date(l.created_at), { addSuffix: true })}</div>
                      <div className="text-xs text-muted-foreground">{format(new Date(l.created_at), 'MMM d, HH:mm:ss')}</div>
                    </td>
                    <td className="px-4 py-3">{l.user_email || <span className="text-muted-foreground">—</span>}</td>
                    <td className="px-4 py-3">
                      {l.user_role && (
                        <span className={`px-2 py-0.5 text-xs rounded-full uppercase font-bold ${l.user_role === 'admin' ? 'bg-primary/10 text-primary' : 'bg-amber-100 text-amber-700'}`}>
                          {l.user_role}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs">{l.action}</td>
                    <td className="px-4 py-3 text-xs">
                      {l.entity_type && <div>{l.entity_type}</div>}
                      {l.entity_id && <div className="text-muted-foreground font-mono">{l.entity_id.slice(0, 12)}</div>}
                    </td>
                    <td className="px-4 py-3 text-xs max-w-md">
                      {l.description && <div className="text-foreground">{l.description}</div>}
                      {l.details && Object.keys(l.details).length > 0 && (
                        <pre className="text-xs text-muted-foreground mt-1 whitespace-pre-wrap break-all">{JSON.stringify(l.details, null, 0)}</pre>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="p-3 text-xs text-muted-foreground border-t border-border">
          Showing {filtered.length} of {logs.length} recent entries
        </div>
      </div>
    </div>
  );
};

export default ActivityLogsPage;
