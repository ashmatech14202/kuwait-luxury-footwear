import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useBIThresholds, useReasonCategories, useSaveBIThresholds, useSaveReasonCategory, type ReasonCategory } from '@/hooks/useBI';
import { DEFAULT_THRESHOLDS, THRESHOLD_FIELDS, type BIThresholds } from '@/lib/bi/thresholds';
import { ErrorState, LoadingState, PageHeader, Panel } from '@/components/admin/bi/shared';

const GROUPS = [['customer', 'Customer-related'], ['product', 'Product-related'], ['delivery', 'Delivery-related'], ['other', 'Other']] as const;

const BISettingsPage = () => {
  const { data: saved, isLoading, error } = useBIThresholds();
  const save = useSaveBIThresholds();
  const [form, setForm] = useState<BIThresholds>(DEFAULT_THRESHOLDS);
  useEffect(() => { if (saved) setForm(saved); }, [saved]);

  const { data: reasons = [], isLoading: loadingReasons, error: reasonsError } = useReasonCategories();
  const saveReason = useSaveReasonCategory();
  const [newLabel, setNewLabel] = useState('');
  const [newGroup, setNewGroup] = useState<ReasonCategory['reason_group']>('customer');

  const submit = async () => {
    if (!(form.pauseSuccessRate < form.goodSuccessRate && form.goodSuccessRate < form.scaleSuccessRate)) {
      toast.error('Keep the success limits in order: Consider Pausing < Good Performer < Scale Sales');
      return;
    }
    try { await save.mutateAsync(form); toast.success('Limits saved'); } catch (e: any) { toast.error(e?.message || 'Could not save'); }
  };
  const updateReason = async (reason: ReasonCategory, patch: Partial<ReasonCategory>) => {
    try { await saveReason.mutateAsync({ ...reason, ...patch }); } catch (e: any) { toast.error(e?.message || 'Could not save'); }
  };
  const addReason = async () => {
    const label = newLabel.trim();
    if (!label) return;
    const key = label.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || `reason_${Date.now()}`;
    if (reasons.some(r => r.key === key)) { toast.error('That reason already exists'); return; }
    try {
      await saveReason.mutateAsync({ key, label, reason_group: newGroup, is_active: true, sort_order: Math.max(0, ...reasons.map(r => r.sort_order)) + 10, isNew: true });
      setNewLabel('');
      toast.success('Reason added');
    } catch (e: any) { toast.error(e?.message || 'Could not add'); }
  };

  return (
    <div>
      <PageHeader title="BI Settings" subtitle="The limits behind recommendations and warnings, and the list of return/cancellation reasons." />
      {isLoading ? <LoadingState /> : error ? <ErrorState error={error} /> : (
        <Panel title="Limits" hint="Changing a limit only changes labels and warnings — it never changes an order or a product." className="mb-4">
          {(['Products', 'Customers', 'Duplicate orders', 'Stock'] as const).map(group => (
            <div key={group} className="mb-5">
              <h3 className="font-heading text-sm font-bold uppercase tracking-wider text-muted-foreground mb-2">{group}</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {THRESHOLD_FIELDS.filter(f => f.group === group).map(f => (
                  <div key={f.key}>
                    <Label htmlFor={`t-${f.key}`} className="font-body text-xs">{f.label}</Label>
                    <Input id={`t-${f.key}`} type="number" min={0} value={form[f.key]}
                      onChange={e => setForm(prev => ({ ...prev, [f.key]: Math.max(0, Number(e.target.value) || 0) }))} />
                    <p className="font-body text-[11px] text-muted-foreground mt-1">{f.help}</p>
                  </div>
                ))}
              </div>
            </div>
          ))}
          <div className="flex gap-2">
            <Button onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save limits'}</Button>
            <Button variant="outline" onClick={() => setForm(DEFAULT_THRESHOLDS)}>Reset to defaults</Button>
          </div>
        </Panel>
      )}

      <Panel title="Return & cancellation reasons" hint="Switch a reason off to hide it from the list; old records keep it.">
        {loadingReasons ? <LoadingState /> : reasonsError ? <ErrorState error={reasonsError} /> : (
          <>
            <ul className="divide-y divide-border mb-4">
              {reasons.map(r => (
                <li key={r.key} className="py-2 flex flex-wrap items-center gap-3">
                  <span className={`font-body text-sm flex-1 min-w-[160px] ${r.is_active ? 'text-foreground' : 'text-muted-foreground line-through'}`}>{r.label}</span>
                  <Select value={r.reason_group} onValueChange={v => updateReason(r, { reason_group: v as ReasonCategory['reason_group'] })}>
                    <SelectTrigger className="w-44 h-8 text-xs" aria-label={`Type for ${r.label}`}><SelectValue /></SelectTrigger>
                    <SelectContent>{GROUPS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
                  </Select>
                  <Switch checked={r.is_active} disabled={r.key === 'other'} onCheckedChange={c => updateReason(r, { is_active: c })} aria-label={`${r.label} active`} />
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-end gap-2">
              <div className="flex-1 min-w-[200px]">
                <Label htmlFor="new-reason" className="font-body text-xs">Add a reason</Label>
                <Input id="new-reason" value={newLabel} onChange={e => setNewLabel(e.target.value)} placeholder="e.g. Customer travelling" maxLength={60} />
              </div>
              <Select value={newGroup} onValueChange={v => setNewGroup(v as ReasonCategory['reason_group'])}>
                <SelectTrigger className="w-44" aria-label="Type for the new reason"><SelectValue /></SelectTrigger>
                <SelectContent>{GROUPS.map(([k, l]) => <SelectItem key={k} value={k}>{l}</SelectItem>)}</SelectContent>
              </Select>
              <Button onClick={addReason} disabled={!newLabel.trim() || saveReason.isPending}>Add</Button>
            </div>
          </>
        )}
      </Panel>
    </div>
  );
};

export default BISettingsPage;
