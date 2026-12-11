import { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle, ShieldCheck, Truck, Package, MessageCircle, Tag, X, CreditCard, Banknote, Copy, Check, Upload, ImageIcon } from 'lucide-react';
import { uploadProductImage } from '@/lib/image-upload';
import { useCart } from '@/context/CartContext';
import { useAddOrder, useSettings } from '@/hooks/useDatabase';
import { getStockAvailabilityIssues } from '@/lib/stock';
import { useQueryClient } from '@tanstack/react-query';
import { useCheckoutLeadAutoSave } from '@/hooks/useCheckoutLeads';
import { useFacebookTracking } from '@/hooks/useFacebookTracking';
import { useShippingMethods } from '@/hooks/useShippingMethods';
import { usePaymentMethods } from '@/hooks/usePaymentMethods';
import { useLanguage } from '@/context/LanguageContext';
import { supabase } from '@/integrations/supabase/client';
import Navbar from '@/components/Navbar';
import Footer from '@/components/Footer';
import StepContactInfo from '@/components/checkout/StepContactInfo';
import StepShipping from '@/components/checkout/StepShipping';
import OrderBagAnimation from '@/components/checkout/OrderBagAnimation';
import CrossSellSuggestions from '@/components/checkout/CrossSellSuggestions';
import CartSockSuggestions from '@/components/cart/CartSockSuggestions';
import { PROMO_FORCE_KEY } from '@/components/PromoPopup';
import { toast } from 'sonner';
import { motion } from 'framer-motion';
import { getAttribution, getSourceLabel } from '@/lib/attribution';

const CheckoutPage = () => {
  const { items, cartTotal, clearCart } = useCart();
  const addOrder = useAddOrder();
  const navigate = useNavigate();
  const { fbTrackInitiateCheckout, fbTrackPurchase } = useFacebookTracking();
  const { save: saveCheckoutLead, markCompleted: markLeadCompleted } = useCheckoutLeadAutoSave();
  const { data: shippingMethods = [] } = useShippingMethods(true);
  const { data: paymentMethods = [] } = usePaymentMethods(true);
  const { data: settings } = useSettings();
  const { t, language } = useLanguage();
  const queryClient = useQueryClient();

  const whatsappNumber = ((settings as any)?.whatsapp_number || '').replace(/\D/g, '');

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [orderPlaced, setOrderPlaced] = useState(false);
  const [orderId, setOrderId] = useState('');
  const [orderRowId, setOrderRowId] = useState<string | null>(null);
  const [purchasedIds, setPurchasedIds] = useState<string[]>([]);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [uploadingReceipt, setUploadingReceipt] = useState(false);
  const [preReceiptUrl, setPreReceiptUrl] = useState<string | null>(null);
  const [uploadingPreReceipt, setUploadingPreReceipt] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handlePreReceiptUpload = async (file: File) => {
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { toast.error('Max 8MB'); return; }
    setUploadingPreReceipt(true);
    try {
      const url = await uploadProductImage(file, 'payment-receipts');
      setPreReceiptUrl(url);
      toast.success(language === 'ar' ? 'تم رفع الإيصال' : 'Receipt uploaded');
    } catch {
      toast.error(language === 'ar' ? 'فشل رفع الإيصال' : 'Upload failed');
    } finally {
      setUploadingPreReceipt(false);
    }
  };

  const copyToClipboard = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      toast.success(language === 'ar' ? 'تم النسخ' : 'Copied!');
      setTimeout(() => setCopiedKey(k => (k === key ? null : k)), 1800);
    } catch {
      toast.error('Copy failed');
    }
  };

  const handleReceiptUpload = async (file: File) => {
    if (!file || !orderRowId) return;
    if (file.size > 8 * 1024 * 1024) { toast.error('Max 8MB'); return; }
    setUploadingReceipt(true);
    try {
      const url = await uploadProductImage(file, 'payment-receipts');
      const { error } = await supabase.from('orders').update({ receipt_url: url } as any).eq('id', orderRowId);
      if (error) throw error;
      setReceiptUrl(url);
      toast.success(language === 'ar' ? 'تم رفع الإيصال بنجاح' : 'Receipt uploaded successfully');
    } catch {
      toast.error(language === 'ar' ? 'فشل رفع الإيصال' : 'Upload failed');
    } finally {
      setUploadingReceipt(false);
    }
  };
  const [selectedShippingId, setSelectedShippingId] = useState('');
  const [selectedPaymentId, setSelectedPaymentId] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [form, setForm] = useState({ fullName: '', phone: '', address: '', notes: '' });
  const [couponInput, setCouponInput] = useState('');
  const [couponApplying, setCouponApplying] = useState(false);
  const [appliedCoupon, setAppliedCoupon] = useState<{ code: string; type: string; value: number; id: string } | null>(null);

  useEffect(() => {
    if (shippingMethods.length > 0 && !selectedShippingId) {
      setSelectedShippingId(shippingMethods[0].id);
    }
  }, [shippingMethods]);

  useEffect(() => {
    if (paymentMethods.length > 0 && !selectedPaymentId) {
      setSelectedPaymentId(paymentMethods[0].id);
    }
  }, [paymentMethods]);

  const selectedShipping = shippingMethods.find(s => s.id === selectedShippingId);
  const selectedPayment = paymentMethods.find(p => p.id === selectedPaymentId);
  const shippingCharge = selectedShipping ? Number(selectedShipping.charge) : 0;
  const discount = appliedCoupon
    ? appliedCoupon.type === 'percentage'
      ? +(cartTotal * (appliedCoupon.value / 100)).toFixed(3)
      : Math.min(appliedCoupon.value, cartTotal)
    : 0;
  const total = Math.max(0, cartTotal - discount) + shippingCharge;

  useEffect(() => {
    if (orderPlaced) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [orderPlaced]);

  const applyCoupon = async () => {
    const code = couponInput.trim().toUpperCase();
    if (!code) return;
    setCouponApplying(true);
    try {
      const { data, error } = await supabase
        .from('coupons')
        .select('*')
        .ilike('code', code)
        .eq('is_active', true)
        .maybeSingle();
      if (error) throw error;
      if (!data) { toast.error('Invalid coupon code'); return; }
      if (data.expires_at && new Date(data.expires_at) < new Date()) {
        toast.error('Coupon has expired'); return;
      }
      if (data.max_uses && data.used_count >= data.max_uses) {
        toast.error('Coupon usage limit reached'); return;
      }
      if (data.min_order && cartTotal < Number(data.min_order)) {
        toast.error(`Minimum order ${Number(data.min_order).toFixed(3)} KWD required`); return;
      }
      setAppliedCoupon({ id: data.id, code: data.code, type: data.type, value: Number(data.value) });
      toast.success(`Coupon "${data.code}" applied!`);
    } catch {
      toast.error('Could not apply coupon');
    } finally {
      setCouponApplying(false);
    }
  };


  // Track initiate checkout
  useEffect(() => {
    if (items.length > 0) {
      fbTrackInitiateCheckout({
        content_ids: items.map(i => i.product.id),
        value: cartTotal,
        num_items: items.reduce((s, i) => s + i.quantity, 0),
      });
    }
  }, []);

  // Auto-save lead
  useEffect(() => {
    if (items.length === 0) return;
    saveCheckoutLead({
      name: form.fullName, phone: form.phone, email: '',
      address: form.address, area: '', notes: form.notes,
      cartItems: items.map(item => ({
        productId: item.product.id, productName: item.product.name,
        size: item.size, color: item.color, quantity: item.quantity, price: item.product.price,
      })),
      cartTotal: total,
    });
  }, [form, items.length, selectedShippingId]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm(prev => ({ ...prev, [name]: value }));
    if (errors[name]) setErrors(prev => ({ ...prev, [name]: '' }));
  };

  const validate = () => {
    const newErrors: Record<string, string> = {};
    if (!form.fullName.trim()) newErrors.fullName = t('checkout.name_required');
    if (!form.phone.trim()) newErrors.phone = t('checkout.phone_required');
    else if (form.phone.replace(/\D/g, '').length < 8) newErrors.phone = t('checkout.phone_invalid');
    if (!form.address.trim()) newErrors.address = t('checkout.address_required');
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async () => {
    if (!validate()) {
      toast.error(t('checkout.fill_required') || 'Please fill required fields');
      return;
    }
    if (selectedPayment && !selectedPayment.is_cod && !preReceiptUrl) {
      toast.error(language === 'ar'
        ? 'يرجى رفع لقطة شاشة إيصال الدفع قبل تأكيد الطلب'
        : 'Please upload the payment receipt screenshot before placing the order');
      return;
    }
    setIsSubmitting(true);

    // Stock validation
    try {
      const outOfStock = await getStockAvailabilityIssues(items.map(item => ({
        productId: item.product.id,
        productName: item.product.name,
        size: item.size,
        color: item.color,
        quantity: item.quantity,
      })));
      if (outOfStock.length > 0) {
        toast.error(`Out of stock:\n${outOfStock.join('\n')}`);
        setIsSubmitting(false);
        return;
      }
    } catch {
      toast.error('Could not verify stock. Please try again.');
      setIsSubmitting(false);
      return;
    }

    const orderItems = items.map(item => ({
      productId: item.product.id, productName: item.product.name,
      size: item.size, color: item.color, quantity: item.quantity, price: item.product.price,
    }));
    const shippingAddress = `${form.address}, Kuwait`;
    const orderNumber = `ORD${String(Date.now()).slice(-6)}`;

    try {
      const attribution = getAttribution();
      const sourceLabel = getSourceLabel(attribution) || 'Direct';
      const created = await addOrder.mutateAsync({
        order_number: orderNumber, customer_name: form.fullName,
        customer_email: '', customer_phone: form.phone,
        items: orderItems, total, status: 'pending',
        payment_method: selectedPayment ? (selectedPayment.is_cod ? 'cod' : selectedPayment.name) : 'cod',
        shipping_address: shippingAddress,
        notes: `${form.notes}${selectedShipping ? `\nShipping: ${selectedShipping.name} (${shippingCharge === 0 ? 'Free' : shippingCharge + ' KWD'})` : ''}${selectedPayment ? `\nPayment: ${selectedPayment.name}` : ''}${appliedCoupon ? `\nCoupon: ${appliedCoupon.code} (-${discount.toFixed(3)} KWD)` : ''}${preReceiptUrl ? `\nReceipt: ${preReceiptUrl}` : ''}`,
        source: sourceLabel,
        source_details: attribution ? (attribution as any) : null,
      } as any);
      setOrderRowId((created as any)?.id || null);
      if (preReceiptUrl) setReceiptUrl(preReceiptUrl);

      if (appliedCoupon) {
        (supabase.rpc as any)('increment_coupon_usage', { _id: appliedCoupon.id }).then(() => {});
      }

      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['product-variations'] });

      await markLeadCompleted(form.phone);
      setOrderId(orderNumber);
      fbTrackPurchase({
        content_ids: items.map(i => i.product.id), value: total,
        num_items: items.reduce((s, i) => s + i.quantity, 0), order_id: orderNumber,
        user: { phone: form.phone, fullName: form.fullName },
      });
      setPurchasedIds(items.map(i => i.product.id));
      // If this order had no T-shirt, make the T-shirt promo popup appear (bypasses daily cooldown)
      const boughtTshirt = items.some(i => /t[-\s]?shirt/i.test(i.product?.name || ''));
      if (!boughtTshirt) localStorage.setItem(PROMO_FORCE_KEY, '1');
      clearCart();
      setOrderPlaced(true);
      toast.success(t('checkout.order_success'));
    } catch {
      toast.error(t('checkout.order_failed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (items.length === 0 && !orderPlaced) { navigate('/cart'); return null; }

  if (orderPlaced) {
    return (
      <div className="min-h-screen bg-background">
        <Navbar />
        <div className="pt-32 pb-20 text-center px-4">
          <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 200 }}>
            <CheckCircle className="w-20 h-20 mx-auto mb-6 text-green-500" />
          </motion.div>
          <h1 className="font-heading text-3xl md:text-4xl font-bold mb-4 text-foreground">{t('checkout.order_confirmed')}</h1>

          <OrderBagAnimation />

          <p className="font-body text-muted-foreground mb-2">
            {t('checkout.title')} <span className="font-bold text-primary">{orderId}</span> {t('checkout.order_placed')}
          </p>
          {selectedPayment ? (
            <div className="max-w-md mx-auto mb-8 bg-card border border-border rounded-lg p-4 text-left">
              <p className="font-body text-xs uppercase tracking-wider text-muted-foreground mb-1">Payment Method</p>
              <p className="font-body text-sm font-bold text-foreground">
                {language === 'ar' && selectedPayment.name_ar ? selectedPayment.name_ar : selectedPayment.name}
              </p>
              {(language === 'ar' && selectedPayment.instructions_ar ? selectedPayment.instructions_ar : selectedPayment.instructions) && (
                <p className="font-body text-xs text-muted-foreground mt-1 whitespace-pre-wrap">
                  {language === 'ar' && selectedPayment.instructions_ar ? selectedPayment.instructions_ar : selectedPayment.instructions}
                </p>
              )}
              {!selectedPayment.is_cod && selectedPayment.account_details && (
                <div className="mt-3 p-3 bg-primary/5 border-2 border-primary/30 rounded-md">
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <p className="font-body text-[11px] uppercase tracking-wider text-primary font-bold">
                      {language === 'ar' ? 'أرسل الدفع إلى' : 'Send Payment To'}
                    </p>
                    <button
                      type="button"
                      onClick={() => copyToClipboard(selectedPayment.account_details, 'conf-full')}
                      className="inline-flex items-center gap-1 text-[11px] font-bold uppercase tracking-wider bg-primary text-primary-foreground px-2.5 py-1 rounded hover:bg-primary/90 transition-colors"
                    >
                      {copiedKey === 'conf-full' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {copiedKey === 'conf-full' ? (language === 'ar' ? 'تم' : 'Copied') : (language === 'ar' ? 'نسخ' : 'Copy')}
                    </button>
                  </div>
                  <p className="font-mono text-base font-bold text-foreground whitespace-pre-wrap select-all break-all">{selectedPayment.account_details}</p>
                  {/* Detect number lines and show quick-copy per line */}
                  {selectedPayment.account_details.split(/\r?\n/).map((line: string, i: number) => {
                    const digits = line.replace(/\D/g, '');
                    if (digits.length < 6) return null;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => copyToClipboard(digits, `conf-line-${i}`)}
                        className="mt-2 mr-2 inline-flex items-center gap-1.5 text-xs font-mono bg-background border border-border px-2 py-1 rounded hover:border-primary"
                      >
                        {copiedKey === `conf-line-${i}` ? <Check className="w-3 h-3 text-green-600" /> : <Copy className="w-3 h-3" />}
                        {digits}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Receipt screenshot uploader — required after payment */}
              {!selectedPayment.is_cod && orderRowId && (
                <div className="mt-4 p-4 bg-amber-50 border-2 border-amber-300 rounded-lg">
                  <p className="font-body text-sm font-bold text-amber-900 mb-1 flex items-center gap-1.5">
                    <Upload className="w-4 h-4" />
                    {language === 'ar' ? 'ارفع لقطة إيصال الدفع' : 'Upload Payment Receipt Screenshot'}
                  </p>
                  <p className="font-body text-xs text-amber-800 mb-3">
                    {language === 'ar'
                      ? 'بعد الدفع، الرجاء إرفاق صورة الإيصال لتأكيد طلبك بسرعة.'
                      : 'After sending payment, please attach the receipt screenshot so we can confirm your order quickly.'}
                  </p>
                  {receiptUrl ? (
                    <div className="flex items-center gap-3 bg-white border border-green-300 rounded p-2">
                      <img src={receiptUrl} alt="Receipt" className="w-16 h-16 object-cover rounded border" />
                      <div className="flex-1 text-left">
                        <p className="font-body text-xs font-bold text-green-700 flex items-center gap-1"><Check className="w-3.5 h-3.5" /> {language === 'ar' ? 'تم رفع الإيصال' : 'Receipt uploaded'}</p>
                        <a href={receiptUrl} target="_blank" rel="noreferrer" className="font-body text-[11px] text-primary underline break-all">{language === 'ar' ? 'عرض' : 'View'}</a>
                      </div>
                      <label className="cursor-pointer text-[11px] font-bold uppercase tracking-wider border border-border px-2 py-1 rounded hover:bg-muted">
                        {language === 'ar' ? 'استبدال' : 'Replace'}
                        <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleReceiptUpload(f); }} />
                      </label>
                    </div>
                  ) : (
                    <label className={`flex flex-col items-center justify-center gap-2 border-2 border-dashed border-amber-400 rounded-lg py-6 px-4 cursor-pointer hover:bg-amber-100 transition-colors ${uploadingReceipt ? 'opacity-60 pointer-events-none' : ''}`}>
                      <ImageIcon className="w-8 h-8 text-amber-600" />
                      <span className="font-body text-sm font-bold text-amber-900">
                        {uploadingReceipt ? (language === 'ar' ? 'جارٍ الرفع...' : 'Uploading...') : (language === 'ar' ? 'اضغط لاختيار صورة' : 'Tap to choose screenshot')}
                      </span>
                      <span className="font-body text-[11px] text-amber-700">PNG · JPG · max 8MB</span>
                      <input type="file" accept="image/*" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) handleReceiptUpload(f); }} />
                    </label>
                  )}
                </div>
              )}
            </div>
          ) : (
            <p className="font-body text-muted-foreground mb-8">{t('checkout.payment_cod')}</p>
          )}
          <div className="flex flex-col sm:flex-row gap-4 justify-center">
            <Link to="/shop" className="inline-flex items-center justify-center gap-2 bg-primary text-primary-foreground px-8 py-3 font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all rounded-md">
              {t('checkout.continue_shopping')}
            </Link>
            <Link to="/" className="inline-flex items-center justify-center gap-2 border border-border text-foreground px-8 py-3 font-body text-sm font-bold tracking-wider uppercase hover:bg-muted transition-all rounded-md">
              {t('checkout.go_home')}
            </Link>
          </div>

          <CrossSellSuggestions purchasedProductIds={purchasedIds} />


          {whatsappNumber && (
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
              className="mt-8 max-w-md mx-auto bg-green-50 border border-green-200 rounded-xl p-5 text-center"
            >
              <MessageCircle className="w-8 h-8 mx-auto mb-3 text-green-600" />
              <h3 className="font-heading text-base font-bold text-green-800 mb-2">
                Get Order Updates on WhatsApp
              </h3>
              <p className="font-body text-sm text-green-700 mb-4">
                Save our WhatsApp number to receive instant updates on every order, new collection alerts, and exclusive discounts.
              </p>
              <a
                href={`https://wa.me/${whatsappNumber}?text=${encodeURIComponent('Hello! I just placed an order. Please save my number for updates. 🙏')}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 bg-green-600 text-white px-6 py-2.5 font-body text-sm font-bold tracking-wider uppercase hover:bg-green-700 transition-all rounded-md"
              >
                <MessageCircle className="w-4 h-4" /> Save {whatsappNumber}
              </a>
            </motion.div>
          )}
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Navbar />
      <div className="pt-20 lg:pt-24">
        <div className="container mx-auto px-4 lg:px-8 py-8 max-w-6xl">
          <Link to="/cart" className="inline-flex items-center gap-2 font-body text-sm text-muted-foreground hover:text-primary transition-colors mb-4">
            <ArrowLeft className="w-4 h-4" /> {t('checkout.back_to_cart')}
          </Link>

          <div className="flex items-center justify-between mb-6">
            <h1 className="font-heading text-2xl md:text-3xl font-bold text-foreground">{t('checkout.title')}</h1>
            <div className="flex items-center gap-1.5 text-muted-foreground">
              <ShieldCheck className="w-4 h-4" />
              <span className="font-body text-xs">{t('checkout.secure_checkout')}</span>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6">
            {/* Left: Form */}
            <div className="space-y-6">
              <CartSockSuggestions />

              {/* Contact & Address */}
              <section className="bg-card border border-border rounded-xl p-5 md:p-6 shadow-sm">
                <h2 className="font-heading text-base font-bold uppercase tracking-wider text-foreground mb-4 flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary" />
                  {t('checkout.contact_info') || 'Contact & Delivery Info'}
                </h2>
                <StepContactInfo form={form} errors={errors} onChange={handleChange} />
              </section>

              {/* Shipping */}
              {shippingMethods.length > 0 && (
                <section className="bg-card border border-border rounded-xl p-5 md:p-6 shadow-sm">
                  <h2 className="font-heading text-base font-bold uppercase tracking-wider text-foreground mb-4 flex items-center gap-2">
                    <Truck className="w-4 h-4 text-primary" />
                    {t('checkout.shipping_method') || 'Shipping Method'}
                  </h2>
                  <StepShipping
                    methods={shippingMethods}
                    selectedId={selectedShippingId}
                    onSelect={setSelectedShippingId}
                  />
                </section>
              )}

              {/* Payment Method */}
              {paymentMethods.length > 0 && (
                <section className="bg-card border border-border rounded-xl p-5 md:p-6 shadow-sm">
                  <h2 className="font-heading text-base font-bold uppercase tracking-wider text-foreground mb-4 flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-primary" />
                    {t('checkout.payment_method') || 'Payment Method'}
                  </h2>
                  <div className="space-y-3">
                    {paymentMethods.map(pm => {
                      const isSel = selectedPaymentId === pm.id;
                      const displayName = language === 'ar' && pm.name_ar ? pm.name_ar : pm.name;
                      const displayInstr = language === 'ar' && pm.instructions_ar ? pm.instructions_ar : pm.instructions;
                      return (
                        <label
                          key={pm.id}
                          className={`flex items-start gap-3 p-4 border-2 rounded-lg cursor-pointer transition-all ${
                            isSel ? 'border-primary bg-primary/5 shadow-sm' : 'border-border hover:border-primary/30'
                          }`}
                        >
                          <input type="radio" name="payment" value={pm.id} checked={isSel}
                            onChange={() => setSelectedPaymentId(pm.id)} className="sr-only" />
                          <div className={`w-5 h-5 rounded-full border-2 flex items-center justify-center shrink-0 mt-0.5 transition-colors ${
                            isSel ? 'border-primary' : 'border-muted-foreground'
                          }`}>
                            {isSel && <div className="w-2.5 h-2.5 rounded-full bg-primary" />}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2">
                              {pm.is_cod ? <Banknote className="w-4 h-4 text-primary" /> : <CreditCard className="w-4 h-4 text-primary" />}
                              <p className="font-body text-sm font-bold text-foreground">{displayName}</p>
                            </div>
                            {displayInstr && (
                              <p className="font-body text-xs text-muted-foreground mt-1">{displayInstr}</p>
                            )}
                            {isSel && pm.account_details && !pm.is_cod && (
                              <div className="mt-2 p-2.5 bg-primary/5 border border-primary/30 rounded-md" onClick={e => e.preventDefault()}>
                                <div className="flex items-center justify-between gap-2 mb-1">
                                  <p className="font-body text-[11px] uppercase tracking-wider text-primary font-bold">
                                    {language === 'ar' ? 'تفاصيل الدفع' : 'Payment Details'}
                                  </p>
                                  <button
                                    type="button"
                                    onClick={(e) => { e.preventDefault(); e.stopPropagation(); copyToClipboard(pm.account_details, `pm-${pm.id}`); }}
                                    className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider bg-primary text-primary-foreground px-2 py-0.5 rounded hover:bg-primary/90"
                                  >
                                    {copiedKey === `pm-${pm.id}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                    {copiedKey === `pm-${pm.id}` ? (language === 'ar' ? 'تم' : 'Copied') : (language === 'ar' ? 'نسخ' : 'Copy')}
                                  </button>
                                </div>
                                <p className="font-mono text-sm font-bold text-foreground whitespace-pre-wrap select-all break-all">{pm.account_details}</p>
                              </div>
                            )}
                          </div>
                        </label>
                      );
                    })}
                  </div>

                  {/* Pre-order receipt uploader — required for non-COD */}
                  {selectedPayment && !selectedPayment.is_cod && (
                    <div className="mt-4 p-4 border-2 border-dashed border-primary/40 rounded-lg bg-primary/5">
                      <div className="flex items-start gap-2 mb-2">
                        <Upload className="w-4 h-4 text-primary mt-0.5 shrink-0" />
                        <div>
                          <p className="font-body text-sm font-bold text-foreground">
                            {language === 'ar' ? 'رفع لقطة شاشة إيصال الدفع' : 'Upload Payment Receipt Screenshot'}
                            <span className="text-red-600 ms-1">*</span>
                          </p>
                          <p className="font-body text-[11px] text-muted-foreground mt-0.5">
                            {language === 'ar'
                              ? 'أرسل المبلغ إلى الحساب أعلاه ثم ارفق لقطة الشاشة قبل تأكيد الطلب.'
                              : 'Send the amount to the account above, then attach the receipt screenshot before placing the order.'}
                          </p>
                        </div>
                      </div>
                      {preReceiptUrl ? (
                        <div className="flex items-center gap-3 bg-background border border-border rounded-md p-2">
                          <img src={preReceiptUrl} alt="Receipt" className="w-14 h-14 object-cover rounded border" />
                          <div className="flex-1 min-w-0">
                            <p className="font-body text-xs font-semibold text-green-700 flex items-center gap-1">
                              <Check className="w-3.5 h-3.5" />
                              {language === 'ar' ? 'تم رفع الإيصال' : 'Receipt uploaded'}
                            </p>
                            <a href={preReceiptUrl} target="_blank" rel="noreferrer" className="font-body text-[11px] text-primary underline break-all">
                              {language === 'ar' ? 'عرض' : 'View'}
                            </a>
                          </div>
                          <button
                            type="button"
                            onClick={() => setPreReceiptUrl(null)}
                            className="text-muted-foreground hover:text-foreground p-1"
                            aria-label="Remove"
                          >
                            <X className="w-4 h-4" />
                          </button>
                        </div>
                      ) : (
                        <label className={`flex items-center justify-center gap-2 w-full px-4 py-3 border-2 border-dashed border-primary/60 rounded-md cursor-pointer hover:bg-primary/10 transition-colors ${uploadingPreReceipt ? 'opacity-60 pointer-events-none' : ''}`}>
                          <ImageIcon className="w-4 h-4 text-primary" />
                          <span className="font-body text-xs font-bold uppercase tracking-wider text-primary">
                            {uploadingPreReceipt
                              ? (language === 'ar' ? 'جاري الرفع...' : 'Uploading...')
                              : (language === 'ar' ? 'اختر لقطة شاشة' : 'Choose Screenshot')}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) handlePreReceiptUpload(f);
                              e.target.value = '';
                            }}
                          />
                        </label>
                      )}
                    </div>
                  )}
                </section>
              )}
            </div>


            {/* Right: Summary + Place Order */}
            <aside className="lg:sticky lg:top-24 lg:self-start">
              <div className="bg-card border border-border rounded-xl p-5 md:p-6 shadow-sm space-y-4">
                <h2 className="font-heading text-base font-bold uppercase tracking-wider text-foreground">
                  {t('checkout.order_summary') || 'Order Summary'}
                </h2>

                {/* Items list */}
                <div className="max-h-64 overflow-y-auto space-y-3 pr-1">
                  {items.map((item, idx) => (
                    <div key={`${item.product.id}-${item.size}-${item.color}-${idx}`} className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <img src={item.product.image} alt={item.product.name} className="w-14 h-14 object-cover rounded-md border border-border" />
                        <span className="absolute -top-1.5 -right-1.5 bg-primary text-primary-foreground text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center">
                          {item.quantity}
                        </span>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-body text-sm font-semibold text-foreground truncate">{item.product.name}</p>
                        <p className="font-body text-xs text-muted-foreground truncate">
                          {item.size && `Size ${item.size}`}{item.size && item.color && ' · '}{item.color}
                        </p>
                      </div>
                      <p className="font-body text-sm font-bold text-foreground shrink-0">
                        {(item.product.price * item.quantity).toFixed(3)}
                      </p>
                    </div>
                  ))}
                </div>

                {/* Coupon */}
                <div className="border-t border-border pt-3">
                  {appliedCoupon ? (
                    <div className="flex items-center justify-between bg-green-50 border border-green-200 rounded-md p-2.5">
                      <div className="flex items-center gap-2 min-w-0">
                        <Tag className="w-4 h-4 text-green-600 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-body text-xs font-bold text-green-800 truncate">{appliedCoupon.code}</p>
                          <p className="font-body text-[11px] text-green-700">-{discount.toFixed(3)} KWD</p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => { setAppliedCoupon(null); setCouponInput(''); }}
                        className="text-green-700 hover:text-green-900 p-1"
                        aria-label="Remove coupon"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <div className="relative flex-1">
                        <Tag className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={couponInput}
                          onChange={(e) => setCouponInput(e.target.value)}
                          placeholder="Coupon code"
                          className="w-full pl-9 pr-3 py-2.5 text-sm font-body border border-border rounded-md bg-background focus:outline-none focus:ring-2 focus:ring-primary/30 uppercase"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={applyCoupon}
                        disabled={couponApplying || !couponInput.trim()}
                        className="px-4 py-2.5 bg-foreground text-background font-body text-xs font-bold uppercase tracking-wider rounded-md hover:bg-foreground/90 transition-all disabled:opacity-50"
                      >
                        {couponApplying ? '...' : 'Apply'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="border-t border-border pt-3 space-y-2">
                  <div className="flex items-center justify-between font-body text-sm">
                    <span className="text-muted-foreground">{t('checkout.subtotal') || 'Subtotal'}</span>
                    <span className="text-foreground">{cartTotal.toFixed(3)} KWD</span>
                  </div>
                  {appliedCoupon && (
                    <div className="flex items-center justify-between font-body text-sm">
                      <span className="text-green-700">Discount ({appliedCoupon.code})</span>
                      <span className="text-green-700 font-semibold">-{discount.toFixed(3)} KWD</span>
                    </div>
                  )}
                  <div className="flex items-center justify-between font-body text-sm">
                    <span className="text-muted-foreground">{t('checkout.shipping') || 'Shipping'}</span>
                    <span className="text-foreground">
                      {shippingCharge === 0 ? (t('cart.free') || 'Free') : `${shippingCharge.toFixed(3)} KWD`}
                    </span>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-border">
                    <span className="font-heading text-base font-bold text-foreground">{t('checkout.total') || 'Total'}</span>
                    <span className="font-heading text-lg font-bold text-primary">{total.toFixed(3)} KWD</span>
                  </div>
                </div>


                {/* Selected payment note */}
                {selectedPayment && (
                  <div className="bg-primary/5 border border-primary/20 rounded-md p-3 text-center">
                    <p className="font-body text-xs font-semibold text-foreground">
                      {selectedPayment.is_cod ? '💵' : '💳'} {language === 'ar' && selectedPayment.name_ar ? selectedPayment.name_ar : selectedPayment.name}
                    </p>
                    {(language === 'ar' && selectedPayment.instructions_ar ? selectedPayment.instructions_ar : selectedPayment.instructions) && (
                      <p className="font-body text-[11px] text-muted-foreground mt-0.5">
                        {language === 'ar' && selectedPayment.instructions_ar ? selectedPayment.instructions_ar : selectedPayment.instructions}
                      </p>
                    )}
                  </div>
                )}

                {(() => {
                  const receiptRequired = !!(selectedPayment && !selectedPayment.is_cod);
                  const receiptMissing = receiptRequired && !preReceiptUrl;
                  return (
                    <>
                      <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={isSubmitting || receiptMissing}
                        className="w-full bg-primary text-primary-foreground px-6 py-4 font-body text-sm font-bold tracking-wider uppercase hover:bg-primary/90 transition-all rounded-md disabled:opacity-50 disabled:cursor-not-allowed shadow-md"
                      >
                        {isSubmitting ? (t('checkout.placing') || 'Placing...') : `${t('checkout.place_order') || 'Place Order'} · ${total.toFixed(3)} KWD`}
                      </button>
                      {receiptMissing && (
                        <p className="font-body text-[11px] text-red-600 text-center mt-1 font-semibold">
                          {language === 'ar'
                            ? 'يرجى رفع لقطة شاشة إيصال الدفع لتفعيل زر الطلب'
                            : 'Please upload the payment receipt screenshot to enable the order button'}
                        </p>
                      )}
                    </>
                  );
                })()}

                <p className="font-body text-[11px] text-muted-foreground text-center">
                  <ShieldCheck className="w-3 h-3 inline -mt-0.5 mr-1" />
                  {t('checkout.secure_checkout') || 'Secure checkout'}
                </p>
              </div>
            </aside>
          </div>
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default CheckoutPage;
