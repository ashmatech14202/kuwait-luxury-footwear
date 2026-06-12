import { useSettings, useUpdateSettings } from '@/hooks/useDatabase';
import { useState, useEffect } from 'react';
import { toast } from 'sonner';
import { supabase } from '@/integrations/supabase/client';

type FormState = Record<string, any>;

const Field = ({
  label, field, type = 'text', placeholder = '', form, setForm,
}: {
  label: string; field: string; type?: string; placeholder?: string;
  form: FormState; setForm: React.Dispatch<React.SetStateAction<FormState>>;
}) => (
  <div>
    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">{label}</label>
    <input
      type={type}
      value={form[field] ?? ''}
      onChange={e => setForm(prev => ({ ...prev, [field]: type === 'number' ? +e.target.value : e.target.value }))}
      placeholder={placeholder}
      className="w-full px-4 py-2.5 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary"
    />
  </div>
);

const TextArea = ({
  label, field, rows = 2, form, setForm,
}: {
  label: string; field: string; rows?: number;
  form: FormState; setForm: React.Dispatch<React.SetStateAction<FormState>>;
}) => (
  <div>
    <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">{label}</label>
    <textarea
      value={form[field] ?? ''}
      onChange={e => setForm(prev => ({ ...prev, [field]: e.target.value }))}
      rows={rows}
      className="w-full px-4 py-2.5 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary resize-none"
    />
  </div>
);

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <div className="bg-card border border-border p-6 rounded-lg">
    <h3 className="font-heading text-lg font-bold uppercase tracking-wider mb-4 text-foreground">{title}</h3>
    <div className="space-y-4">{children}</div>
  </div>
);

const SettingsPage = () => {
  const { data: settings, isLoading } = useSettings();
  const updateSettings = useUpdateSettings();
  const s = settings as any;
  const [form, setForm] = useState<FormState>({
    site_name: '', site_description: '', meta_title: '', meta_description: '',
    whatsapp_number: '', instagram_handle: '', free_shipping_threshold: 30, currency: 'KWD',
    language: 'en',
    logo_url: '', favicon_url: '', footer_description: '', footer_copyright: '', footer_tagline: '',
    contact_email: '', contact_phone: '', contact_address: '',
    facebook_url: '', twitter_url: '', youtube_url: '', instagram_url: '',
    badge_authentic: '', badge_free_delivery: '', badge_return_policy: '', badge_cod: '',
    promotion_cost_usd: 0,
    call_button_enabled: false, call_button_number: '',
    whatsapp_cloud_enabled: false,
    whatsapp_use_builtin_webhook: true,
    whatsapp_phone_number_id: '', whatsapp_access_token: '', whatsapp_business_account_id: '',
    whatsapp_verify_token: '', whatsapp_callback_url: '', whatsapp_app_secret: '', whatsapp_default_template: '',
  });

  useEffect(() => {
    if (settings) {
      setForm({
        site_name: s.site_name || '', site_description: s.site_description || '',
        meta_title: s.meta_title || '', meta_description: s.meta_description || '',
        whatsapp_number: s.whatsapp_number || '', instagram_handle: s.instagram_handle || '',
        free_shipping_threshold: Number(s.free_shipping_threshold) || 30, currency: s.currency || 'KWD',
        language: s.language || 'en',
        logo_url: s.logo_url || '/logo.png', favicon_url: s.favicon_url || '/favicon.ico',
        footer_description: s.footer_description || '', footer_copyright: s.footer_copyright || '', footer_tagline: s.footer_tagline || '',
        contact_email: s.contact_email || '', contact_phone: s.contact_phone || '', contact_address: s.contact_address || '',
        facebook_url: s.facebook_url || '', twitter_url: s.twitter_url || '', youtube_url: s.youtube_url || '', instagram_url: s.instagram_url || '',
        badge_authentic: s.badge_authentic || '',
        badge_free_delivery: s.badge_free_delivery || '',
        badge_return_policy: s.badge_return_policy || '',
        badge_cod: s.badge_cod || '',
        promotion_cost_usd: Number(s.promotion_cost_usd) || 0,
        call_button_enabled: !!s.call_button_enabled,
        call_button_number: s.call_button_number || '',
        whatsapp_cloud_enabled: !!s.whatsapp_cloud_enabled,
        whatsapp_use_builtin_webhook: s.whatsapp_use_builtin_webhook !== false,
        whatsapp_phone_number_id: s.whatsapp_phone_number_id || '',
        whatsapp_access_token: s.whatsapp_access_token || '',
        whatsapp_business_account_id: s.whatsapp_business_account_id || '',
        whatsapp_verify_token: s.whatsapp_verify_token || '',
        whatsapp_callback_url: s.whatsapp_callback_url || '',
        whatsapp_app_secret: s.whatsapp_app_secret || '',
        whatsapp_default_template: s.whatsapp_default_template || '',
      });
    }
  }, [settings]);

  const [testing, setTesting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings.mutateAsync(form);
      toast.success('Settings saved');
    } catch { toast.error('Failed to save'); }
  };

  const handleSaveAndTestWhatsApp = async () => {
    setTesting(true);
    try {
      await updateSettings.mutateAsync(form);
      const { data, error } = await supabase.functions.invoke('whatsapp-send', { body: { type: 'test' } });
      if (error) throw error;
      if (!data?.ok) throw new Error(data?.error || 'Test failed');
      const info = data.info || {};
      toast.success(`Connected: ${info.display_phone_number || ''} (${info.verified_name || 'verified'})`);
    } catch (e: any) {
      toast.error('WhatsApp test failed: ' + (e?.message || 'Unknown error'));
    } finally {
      setTesting(false);
    }
  };


  if (isLoading) return <p className="text-center py-10 text-muted-foreground">Loading...</p>;

  return (
    <div>
      <div className="mb-8">
        <h1 className="font-heading text-3xl font-bold uppercase tracking-wider text-foreground">Settings</h1>
        <p className="font-body text-sm text-muted-foreground mt-1">Store configuration, branding & SEO</p>
      </div>
      <form onSubmit={handleSubmit} className="max-w-2xl space-y-8">
        <Section title="Store Identity">
          <Field form={form} setForm={setForm} label="Site Name" field="site_name" />
          <TextArea form={form} setForm={setForm} label="Site Description" field="site_description" />
          <div className="grid grid-cols-2 gap-4">
            <Field form={form} setForm={setForm} label="Logo URL" field="logo_url" placeholder="/logo.png" />
            <Field form={form} setForm={setForm} label="Favicon URL" field="favicon_url" placeholder="/favicon.ico" />
          </div>
          {form.logo_url && (
            <div className="flex items-center gap-4">
              <div className="p-3 bg-secondary rounded-md">
                <img src={form.logo_url} alt="Logo preview" className="h-10 w-auto" />
              </div>
              <span className="font-body text-xs text-muted-foreground">Logo preview</span>
            </div>
          )}
          <div className="grid grid-cols-2 gap-4">
            <Field form={form} setForm={setForm} label="Currency" field="currency" />
            <Field form={form} setForm={setForm} label="Free Shipping Min" field="free_shipping_threshold" type="number" />
          </div>
          <div>
            <Field form={form} setForm={setForm} label="Total Promotion Cost (USD)" field="promotion_cost_usd" type="number" placeholder="0" />
            <p className="font-body text-xs text-muted-foreground mt-1">Total ad/promotion spend in USD. Dashboard will show cost per delivered order.</p>
          </div>
          <div>
            <label className="block font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Website Language</label>
            <select value={form.language} onChange={e => setForm(prev => ({ ...prev, language: e.target.value }))}
              className="w-full px-4 py-2.5 border border-border bg-background rounded-md font-body text-sm text-foreground focus:outline-none focus:border-primary">
              <option value="en">English</option>
              <option value="ar">العربية (Arabic)</option>
            </select>
            <p className="font-body text-xs text-muted-foreground mt-1">This changes the entire frontend language and direction (RTL for Arabic)</p>
          </div>
        </Section>

        <Section title="SEO Settings">
          <Field form={form} setForm={setForm} label="Meta Title" field="meta_title" />
          <p className="font-body text-xs text-muted-foreground -mt-3">{(form.meta_title || '').length}/60 characters</p>
          <TextArea form={form} setForm={setForm} label="Meta Description" field="meta_description" />
          <p className="font-body text-xs text-muted-foreground -mt-3">{(form.meta_description || '').length}/160 characters</p>
        </Section>

        <Section title="Contact Information">
          <div className="grid grid-cols-2 gap-4">
            <Field form={form} setForm={setForm} label="Contact Email" field="contact_email" placeholder="info@example.com" />
            <Field form={form} setForm={setForm} label="Contact Phone" field="contact_phone" placeholder="+965 1234 5678" />
          </div>
          <Field form={form} setForm={setForm} label="Address" field="contact_address" placeholder="Kuwait City, Kuwait" />
          <Field form={form} setForm={setForm} label="WhatsApp Number" field="whatsapp_number" placeholder="+96512345678" />
        </Section>

        <Section title="Call to Order Button (Product Page)">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={!!form.call_button_enabled}
              onChange={e => setForm(prev => ({ ...prev, call_button_enabled: e.target.checked }))} />
            <span className="font-body text-sm text-foreground">Show "Call to Order" button on product pages</span>
          </label>
          <Field form={form} setForm={setForm} label="Call Number" field="call_button_number" placeholder="+96512345678" />
        </Section>

        <Section title="WhatsApp Cloud API">
          <label className={`flex items-center justify-between gap-3 p-3 rounded-md border ${form.whatsapp_cloud_enabled ? 'border-primary bg-primary/5' : 'border-border bg-secondary/40'} cursor-pointer`}>
            <div>
              <span className="font-body text-sm text-foreground font-semibold block">Enable WhatsApp Cloud API</span>
              <span className="font-body text-xs text-muted-foreground">
                When ON, messages send silently via Meta Cloud API and replies appear in <b>Admin → WhatsApp Chat</b>. When OFF, the app falls back to wa.me links.
              </span>
            </div>
            <button type="button" role="switch" aria-checked={!!form.whatsapp_cloud_enabled}
              onClick={() => setForm(prev => ({ ...prev, whatsapp_cloud_enabled: !prev.whatsapp_cloud_enabled }))}
              className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${form.whatsapp_cloud_enabled ? 'bg-primary' : 'bg-muted-foreground/30'}`}>
              <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${form.whatsapp_cloud_enabled ? 'translate-x-5' : 'translate-x-0.5'}`} />
            </button>
          </label>

          {form.whatsapp_cloud_enabled && (
            <label className={`flex items-center justify-between gap-3 p-3 rounded-md border ${form.whatsapp_use_builtin_webhook ? 'border-primary bg-primary/5' : 'border-border bg-secondary/40'} cursor-pointer`}>
              <div>
                <span className="font-body text-sm text-foreground font-semibold block">Use Built-in Webhook Receiver</span>
                <span className="font-body text-xs text-muted-foreground">
                  When ON, Meta sends incoming messages to this app’s Supabase webhook. When OFF, you are using your own external webhook (verified on another app) — incoming messages will <b>not</b> appear here.
                </span>
              </div>
              <button type="button" role="switch" aria-checked={!!form.whatsapp_use_builtin_webhook}
                onClick={() => setForm(prev => ({ ...prev, whatsapp_use_builtin_webhook: !prev.whatsapp_use_builtin_webhook }))}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full transition-colors ${form.whatsapp_use_builtin_webhook ? 'bg-primary' : 'bg-muted-foreground/30'}`}>
                <span className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform mt-0.5 ${form.whatsapp_use_builtin_webhook ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </button>
            </label>
          )}

          <Field form={form} setForm={setForm} label="Phone Number ID" field="whatsapp_phone_number_id" placeholder="e.g. 123456789012345" />
          <Field form={form} setForm={setForm} label="Permanent Access Token" field="whatsapp_access_token" type="password" placeholder="EAAG…" />
          <Field form={form} setForm={setForm} label="WhatsApp Business Account ID (optional)" field="whatsapp_business_account_id" placeholder="WABA ID" />

          {form.whatsapp_cloud_enabled && form.whatsapp_use_builtin_webhook && (
            <>
              <Field form={form} setForm={setForm} label="Webhook Verify Token" field="whatsapp_verify_token" placeholder="Type your own verify token here" />
              <p className="font-body text-xs text-muted-foreground">
                This token is <b>created by you</b> — any random string. You type the <i>same</i> value here and in <b>Meta → WhatsApp → Configuration → Webhook → Verify Token</b>.
              </p>

              <Field form={form} setForm={setForm} label="Callback URL" field="whatsapp_callback_url" placeholder="https://your-project.supabase.co/functions/v1/whatsapp-webhook" />
              <p className="font-body text-xs text-muted-foreground">
                The URL Meta will call for webhooks. Paste this exact value into <b>Meta → WhatsApp → Configuration → Webhook → Callback URL</b>.
              </p>

              <Field form={form} setForm={setForm} label="App Secret (optional, for signature verification)" field="whatsapp_app_secret" type="password" />
            </>
          )}

          {form.whatsapp_cloud_enabled && !form.whatsapp_use_builtin_webhook && (
            <div className="bg-amber-50 border border-amber-200 rounded-md p-3 text-xs space-y-1.5">
              <p className="font-bold text-amber-900">External Webhook Active</p>
              <p className="text-amber-900">
                You have turned off the built-in webhook. Incoming messages are handled by your other app. Only <b>sending</b> messages will work from this admin panel.
              </p>
            </div>
          )}

          <Field form={form} setForm={setForm} label="Default Template Name (for outside 24h window)" field="whatsapp_default_template" placeholder="hello_world" />

          {form.whatsapp_cloud_enabled && form.whatsapp_use_builtin_webhook && (
            <div className="bg-blue-50 border border-blue-200 rounded-md p-3 text-xs space-y-1.5">
              <p className="font-bold text-blue-900">Meta Webhook Configuration (copy from fields above):</p>
              <p className="text-blue-900">
                <b>Callback URL:</b><br />
                <code className="break-all">{form.whatsapp_callback_url || 'https://fyenlfnccohbdiwypazm.supabase.co/functions/v1/whatsapp-webhook'}</code>
              </p>
              <p className="text-blue-900">
                <b>Verify Token:</b> {form.whatsapp_verify_token || '(not set)'}. Subscribe to the <b>messages</b> field.
              </p>
            </div>
          )}

          <button type="button" onClick={handleSaveAndTestWhatsApp} disabled={testing || updateSettings.isPending}
            className="w-full bg-green-600 text-white px-6 py-3 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-green-700 transition-all disabled:opacity-50">
            {testing ? 'Testing…' : 'Save & Test Connection'}
          </button>
          <p className="font-body text-xs text-muted-foreground -mt-2 text-center">
            Saves credentials, then pings Meta Graph API to verify Phone Number ID + Access Token.
          </p>
        </Section>


        <Section title="Social Media Links">
          <div className="grid grid-cols-2 gap-4">
            <Field form={form} setForm={setForm} label="Instagram URL" field="instagram_url" placeholder="https://instagram.com/..." />
            <Field form={form} setForm={setForm} label="Facebook URL" field="facebook_url" placeholder="https://facebook.com/..." />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field form={form} setForm={setForm} label="Twitter URL" field="twitter_url" placeholder="https://twitter.com/..." />
            <Field form={form} setForm={setForm} label="YouTube URL" field="youtube_url" placeholder="https://youtube.com/..." />
          </div>
          <Field form={form} setForm={setForm} label="Instagram Handle (legacy)" field="instagram_handle" />
        </Section>

        <Section title="Product Page Trust Badges">
          <Field form={form} setForm={setForm} label="100% Authentic Text" field="badge_authentic" placeholder="100% Authentic - Verified by SRK Collection" />
          <Field form={form} setForm={setForm} label="Free Delivery Text" field="badge_free_delivery" placeholder="Free delivery across Kuwait on orders over 30 KWD" />
          <Field form={form} setForm={setForm} label="Return Policy Text" field="badge_return_policy" placeholder="30-day easy return policy" />
          <Field form={form} setForm={setForm} label="Cash on Delivery Text" field="badge_cod" placeholder="Cash on Delivery available" />
        </Section>

        <Section title="Footer Settings">
          <TextArea form={form} setForm={setForm} label="Footer Description" field="footer_description" />
          <Field form={form} setForm={setForm} label="Copyright Text" field="footer_copyright" placeholder="© 2026 Store Name. All rights reserved." />
          <Field form={form} setForm={setForm} label="Footer Tagline" field="footer_tagline" placeholder="🇰🇼 Free delivery across Kuwait" />
        </Section>

        <button type="submit" disabled={updateSettings.isPending}
          className="bg-primary text-primary-foreground px-8 py-3 rounded-md font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all disabled:opacity-50">
          {updateSettings.isPending ? 'Saving...' : 'Save Settings'}
        </button>
      </form>
    </div>
  );
};

export default SettingsPage;
