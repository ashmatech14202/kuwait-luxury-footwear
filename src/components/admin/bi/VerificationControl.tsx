import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { ShieldCheck } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { VERIFICATION_STATUSES, useSaveVerification } from '@/hooks/useBI';

const BADGE: Record<string, string> = {
  not_verified: 'bg-secondary text-muted-foreground border-border',
  call_required: 'bg-amber-100 text-amber-800 border-amber-300',
  confirmed_phone: 'bg-green-100 text-green-700 border-green-300',
  confirmed_whatsapp: 'bg-green-100 text-green-700 border-green-300',
  unreachable: 'bg-red-100 text-red-700 border-red-300',
  manually_reviewed: 'bg-blue-100 text-blue-700 border-blue-300',
};

interface Props { orderId: string; status?: string | null; note?: string | null; updatedBy?: string | null; updatedAt?: string | null }

const VerificationControl = ({ orderId, status, note, updatedBy, updatedAt }: Props) => {
  const current = status || 'not_verified';
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(current);
  const [text, setText] = useState(note || '');
  const save = useSaveVerification();
  useEffect(() => { if (open) { setValue(current); setText(note || ''); } }, [open, current, note]);
  const label = VERIFICATION_STATUSES.find(s => s.key === current)?.label || current;

  const submit = async () => {
    try {
      await save.mutateAsync({ orderId, status: value, note: text.trim() });
      toast.success('Verification saved');
      setOpen(false);
    } catch { toast.error('Failed to save verification'); }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" title={note || 'Customer verification'}
          className={`inline-flex items-center gap-1 px-2 py-1 text-[10px] font-body font-bold rounded-full uppercase border ${BADGE[current] || BADGE.not_verified}`}>
          <ShieldCheck className="w-3 h-3" /> {label}
        </button>
      </PopoverTrigger>
      <PopoverContent className="w-72 space-y-3" align="start">
        <div>
          <Label className="font-body text-xs">Customer verification</Label>
          <Select value={value} onValueChange={setValue}>
            <SelectTrigger aria-label="Verification status"><SelectValue /></SelectTrigger>
            <SelectContent>{VERIFICATION_STATUSES.map(s => <SelectItem key={s.key} value={s.key}>{s.label}</SelectItem>)}</SelectContent>
          </Select>
        </div>
        <div>
          <Label htmlFor={`verify-note-${orderId}`} className="font-body text-xs">Note about the attempt</Label>
          <Textarea id={`verify-note-${orderId}`} rows={2} value={text} onChange={e => setText(e.target.value)} placeholder="e.g. Called twice, no answer" />
        </div>
        {updatedBy && <p className="font-body text-[11px] text-muted-foreground">Last updated by {updatedBy}{updatedAt ? ` · ${new Date(updatedAt).toLocaleString()}` : ''}</p>}
        <Button size="sm" className="w-full" onClick={submit} disabled={save.isPending}>{save.isPending ? 'Saving…' : 'Save'}</Button>
      </PopoverContent>
    </Popover>
  );
};

export default VerificationControl;
