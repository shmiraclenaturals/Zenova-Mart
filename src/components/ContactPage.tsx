import React, { useRef, useState } from 'react';
import {
  ArrowLeft,
  BadgePercent,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Copy,
  Headphones,
  MapPin,
  Package,
  Phone,
  RotateCcw,
  Send,
  ShieldCheck,
  Truck,
} from 'lucide-react';
import { createSupportTicket } from '../services/firestoreService';
import { DEFAULT_STORE_CONFIG, StoreConfig, WHATSAPP_NUMBERS } from '../types';
import { trackLead } from '../utils/analytics';
import {
  checkClientRateLimit,
  createMathChallenge,
  isValidPhoneInput,
  recordClientSubmission,
} from '../utils/antiSpam';
import {
  buildWhatsAppSupportUrl,
  formatPkr,
  formatWhatsAppDisplay,
  safeExternalUrl,
  toIntlWhatsApp,
} from '../utils/whatsapp';
import { SocialLinksRow } from './SocialLinksRow';
import { WhatsAppIcon } from './WhatsAppIcon';

interface ContactPageProps {
  initialSection?: 'contact' | 'shipping' | 'returns' | 'about';
  storeConfig?: StoreConfig;
  onBackToStore: () => void;
  onOpenTrackOrders: () => void;
}

const buildHelpFaqs = (storeConfig: StoreConfig) => {
  const deliveryFee = Math.max(0, Math.round(storeConfig.deliveryFeePkr ?? 0));
  const freeShipActive = Boolean(storeConfig.freeShippingEnabled && deliveryFee === 0);
  const threshold = storeConfig.freeShippingEnabled
    ? Math.max(0, Math.round(storeConfig.freeDeliveryThresholdPkr ?? 0))
    : 0;
  const feeSentence = freeShipActive
    ? 'All Zenova Mart orders qualify for Free Standard Shipping across Pakistan.'
    : deliveryFee > 0
    ? `Standard nationwide delivery charges are ${formatPkr(deliveryFee)} per order${
        threshold > 0 ? ` (free on orders of ${formatPkr(threshold)} or more)` : ''
      }.`
    : 'Cash on Delivery (COD) is available nationwide with standard courier delivery charges.';

  return [
    {
      id: 'shipping',
      q: freeShipActive
        ? 'How does Free Shipping & Cash on Delivery (COD) work in Pakistan?'
        : 'How do Cash on Delivery (COD) & Delivery Charges work in Pakistan?',
      a: `${feeSentence} Parcels are delivered via PostEx, Speedaf, and TCS. You pay the exact PKR total in cash at your doorstep upon delivery—no advance card payment is required. Typical delivery takes 2–5 working days nationwide.`,
    },
    {
      id: 'returns',
      q: 'What is Zenova Mart’s 7-Day Free Return & Refund Policy?',
      a: 'If an eligible non-electronic item arrives damaged, defective, or different from what you ordered, you can request a free return or replacement within 7 days of delivery. Contact us on WhatsApp (0336-7887262, 0321-4883442, or 0331-4425942) with your Order Code (#ZM-...) and unboxing photo. Important: Electronics items have no return policy and are non-returnable (الیکٹرانکس آئٹمز کی واپسی نہیں ہے).',
    },
    {
      id: 'price',
      q: 'How does the 30-Day Price Adjustment Guarantee work?',
      a: 'If the price of a Zenova Mart product you purchased drops within 30 days of placing your order, reach out to Customer Care with your Order Code and we will credit or adjust the difference.',
    },
    {
      id: 'whatsapp',
      q: 'Can I place an order or file a complaint directly on WhatsApp?',
      a: 'Yes! You can order any item directly via WhatsApp on 0336-7887262, 0321-4883442, or 0331-4425942. If you have any delivery issue, complaint, or size/color question, message any of our official numbers and our support desk responds promptly.',
    },
    {
      id: 'about',
      q: 'How does Zenova Mart verify product quality and photos?',
      a: 'Every product listed on Zenova Mart carries a locked, immutable catalog image uploaded directly by verified store administrators so product photos stay genuine and consistent across storefront browsing and social sharing.',
    },
  ];
};

export const ContactPage: React.FC<ContactPageProps> = ({
  initialSection = 'contact',
  storeConfig = DEFAULT_STORE_CONFIG,
  onBackToStore,
  onOpenTrackOrders,
}) => {
  const primaryWaRaw = storeConfig.primaryWhatsapp;
  const primaryWaDisplay = formatWhatsAppDisplay(primaryWaRaw);
  const primaryWaIntl = toIntlWhatsApp(primaryWaRaw);
  const secondaryWaRaw = storeConfig.secondaryWhatsapp;
  const secondaryWaDisplay = formatWhatsAppDisplay(secondaryWaRaw);
  const secondaryWaIntl = toIntlWhatsApp(secondaryWaRaw);
  const tertiaryWaRaw = storeConfig.tertiaryWhatsapp || WHATSAPP_NUMBERS.tertiary.raw;
  const tertiaryWaDisplay = formatWhatsAppDisplay(tertiaryWaRaw);
  const tertiaryWaIntl = toIntlWhatsApp(tertiaryWaRaw);
  const helpFaqs = buildHelpFaqs(storeConfig);
  const deliveryFee = Math.max(0, Math.round(storeConfig.deliveryFeePkr ?? 0));
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [orderCodeRef, setOrderCodeRef] = useState('');
  const [subject, setSubject] = useState('Order Status / Tracking');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [captcha, setCaptcha] = useState(() => createMathChallenge());
  const [captchaInput, setCaptchaInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketCode, setTicketCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const mountedAtRef = useRef<number>(Date.now());
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<string>(
    initialSection === 'returns'
      ? 'returns'
      : initialSection === 'about'
      ? 'about'
      : 'shipping'
  );

  const handleCopyNumber = async (raw: string) => {
    try {
      await navigator.clipboard.writeText(raw);
      setCopiedPhone(raw);
      setTimeout(() => setCopiedPhone(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (honeypot.trim().length > 0) {
      setErrorMsg('Submission blocked by anti-spam check.');
      return;
    }
    if (Date.now() - mountedAtRef.current < 1500) {
      setErrorMsg('Please review your message briefly before submitting.');
      return;
    }

    const cleanName = customerName.trim();
    const cleanPhone = phone.trim();
    const cleanMsg = orderCodeRef.trim()
      ? `[Order Ref: ${orderCodeRef.trim().slice(0, 24)}] ${message.trim()}`
      : message.trim();

    if (cleanName.length < 2) {
      setErrorMsg('Please enter your full name (at least 2 characters).');
      return;
    }
    if (!isValidPhoneInput(cleanPhone)) {
      setErrorMsg('Please enter a valid mobile / WhatsApp number.');
      return;
    }
    if (cleanMsg.length < 5) {
      setErrorMsg('Please enter details about your inquiry or complaint.');
      return;
    }
    if (Number(captchaInput.trim()) !== captcha.answer) {
      setErrorMsg('Incorrect verification answer. Please solve the quick math check.');
      setCaptcha(createMathChallenge());
      setCaptchaInput('');
      return;
    }

    const rl = checkClientRateLimit('support_form', 3, 10 * 60_000, 20_000);
    if (!rl.allowed) {
      setErrorMsg(rl.reason || 'Too many requests. Please try again shortly.');
      return;
    }

    setSubmitting(true);
    try {
      const code = await createSupportTicket({
        customerName: cleanName.slice(0, 100),
        phone: cleanPhone.slice(0, 24),
        subject: subject.slice(0, 140),
        message: cleanMsg.slice(0, 1200),
      });
      recordClientSubmission('support_form');
      trackLead('contact_form', subject);
      setTicketCode(code);
      setCustomerName('');
      setPhone('');
      setOrderCodeRef('');
      setMessage('');
      setCaptcha(createMathChallenge());
      setCaptchaInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to send message right now.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="flex-1 bg-[#F6F6F6]">
      {/* Breadcrumb Bar */}
      <div className="bg-white border-b border-neutral-200">
        <div className="max-w-[1440px] mx-auto px-4 py-3 flex items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-2 text-neutral-500">
            <button
              type="button"
              onClick={onBackToStore}
              className="hover:text-[#FB7701] font-medium cursor-pointer"
            >
              Home
            </button>
            <span>/</span>
            <span className="font-semibold text-neutral-900">
              Contact Us & Customer Support Center
            </span>
          </div>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 font-semibold text-neutral-800 hover:text-[#FB7701] cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Storefront
          </button>
        </div>
      </div>

      {/* Temu-style Support Hero Banner */}
      <section className="bg-gradient-to-r from-[#FB7701] via-[#F56500] to-[#EA580C] text-white">
        <div className="max-w-[1440px] mx-auto px-4 py-10 md:py-12 grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          <div className="lg:col-span-7 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-orange-100">
              Zenova Mart Help & Customer Care
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold tracking-tight text-balance">
              Hi, how can we help you today?
            </h1>
            <p className="text-sm text-orange-50 max-w-2xl leading-relaxed">
              Reach our Pakistan Customer Support desk anytime for Cash on Delivery order updates,
              instant WhatsApp ordering, returns, or complaints.
            </p>
            <p className="text-sm font-medium text-white/95" dir="rtl">
              آرڈر کی تصدیق، ڈیلیوری اپ ڈیٹ یا کسی بھی شکایت کے لیے ہمارے دونوں واٹس ایپ نمبرز پر رابطہ کریں یا نیچے فارم پُر کریں۔
            </p>
          </div>

          <div className="lg:col-span-5 grid grid-cols-2 gap-3">
            <button
              type="button"
              onClick={onOpenTrackOrders}
              className="p-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-left transition-colors cursor-pointer"
            >
              <Package className="w-5 h-5 mb-2 text-white" />
              <p className="text-xs font-bold text-white">Track My Order</p>
              <p className="text-[11px] text-orange-100 mt-0.5">View COD order status</p>
            </button>
            <button
              type="button"
              onClick={() => setOpenFaq('returns')}
              className="p-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-left transition-colors cursor-pointer"
            >
              <RotateCcw className="w-5 h-5 mb-2 text-white" />
              <p className="text-xs font-bold text-white">7-Day Returns</p>
              <p className="text-[11px] text-orange-100 mt-0.5">Free return & refund help</p>
            </button>
            <button
              type="button"
              onClick={() => setOpenFaq('shipping')}
              className="p-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-left transition-colors cursor-pointer"
            >
              <Truck className="w-5 h-5 mb-2 text-white" />
              <p className="text-xs font-bold text-white">
                {storeConfig.freeShippingEnabled && deliveryFee === 0
                  ? 'Free Shipping'
                  : 'Cash on Delivery'}
              </p>
              <p className="text-[11px] text-orange-100 mt-0.5 font-mono-num">
                {deliveryFee > 0
                  ? `Delivery ${formatPkr(deliveryFee)} · PostEx / TCS`
                  : 'PostEx · Speedaf · TCS'}
              </p>
            </button>
            <button
              type="button"
              onClick={() => setOpenFaq('price')}
              className="p-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-left transition-colors cursor-pointer"
            >
              <BadgePercent className="w-5 h-5 mb-2 text-white" />
              <p className="text-xs font-bold text-white">Price Adjustment</p>
              <p className="text-[11px] text-orange-100 mt-0.5">30-day price protection</p>
            </button>
          </div>
        </div>
      </section>

      <div className="max-w-[1440px] mx-auto px-4 py-8 space-y-8">
        {/* Official WhatsApp Helplines */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">
                  Primary WhatsApp · Orders & Inquiries
                </span>
                <h2 className="font-mono-num text-xl font-extrabold text-neutral-900">
                  {primaryWaDisplay}
                </h2>
                <p className="text-xs text-neutral-600">
                  Instant WhatsApp order booking, Cash on Delivery confirmation, and parcel updates.
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0">
                <WhatsAppIcon className="w-5 h-5" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={buildWhatsAppSupportUrl(
                  primaryWaIntl,
                  'Order & Customer Support'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[180px] py-2.5 px-4 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Chat on WhatsApp 1
              </a>
              <button
                type="button"
                onClick={() => void handleCopyNumber(primaryWaRaw)}
                className="py-2.5 px-4 rounded-full border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPhone === primaryWaRaw ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy {primaryWaRaw}
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-[#FB7701]">
                  Secondary WhatsApp · Complaints & Returns
                </span>
                <h2 className="font-mono-num text-xl font-extrabold text-neutral-900">
                  {secondaryWaDisplay}
                </h2>
                <p className="text-xs text-neutral-600">
                  Direct helpline for complaints, return pickups, replacements, and urgent help.
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-neutral-100 text-neutral-900 flex items-center justify-center shrink-0">
                <Phone className="w-5 h-5" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={buildWhatsAppSupportUrl(
                  secondaryWaIntl,
                  'Complaint / Return / Help'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[180px] py-2.5 px-4 rounded-full bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4 text-[#25D366]" />
                Chat on WhatsApp 2
              </a>
              <button
                type="button"
                onClick={() => void handleCopyNumber(secondaryWaRaw)}
                className="py-2.5 px-4 rounded-full border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPhone === secondaryWaRaw ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy {secondaryWaRaw}
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col justify-between gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1">
                <span className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                  Express WhatsApp · Direct Orders
                </span>
                <h2 className="font-mono-num text-xl font-extrabold text-neutral-900">
                  {tertiaryWaDisplay}
                </h2>
                <p className="text-xs text-neutral-600">
                  Dedicated fast-track WhatsApp line for placing new Cash on Delivery orders across Pakistan.
                </p>
              </div>
              <div className="w-10 h-10 rounded-full bg-[#25D366]/15 text-[#15803D] flex items-center justify-center shrink-0">
                <WhatsAppIcon className="w-5 h-5" />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <a
                href={buildWhatsAppSupportUrl(
                  tertiaryWaIntl,
                  'Direct Order Booking'
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-w-[180px] py-2.5 px-4 rounded-full bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors"
              >
                <WhatsAppIcon className="w-4 h-4" />
                Chat on WhatsApp 3
              </a>
              <button
                type="button"
                onClick={() => void handleCopyNumber(tertiaryWaRaw)}
                className="py-2.5 px-4 rounded-full border border-neutral-300 hover:border-neutral-900 text-xs font-semibold text-neutral-800 inline-flex items-center gap-1.5 cursor-pointer"
              >
                {copiedPhone === tertiaryWaRaw ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                    Copied
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    Copy {tertiaryWaRaw}
                  </>
                )}
              </button>
            </div>
          </div>
        </section>

        {(safeExternalUrl(storeConfig.facebookUrl) ||
          safeExternalUrl(storeConfig.tiktokUrl) ||
          safeExternalUrl(storeConfig.instagramUrl)) && (
          <section className="bg-white border border-neutral-200 rounded-xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-0.5">
              <h2 className="text-sm font-bold text-neutral-900">
                Follow {storeConfig.brandName} on Social Media
              </h2>
              <p className="text-xs text-neutral-500">
                Stay updated on latest flash deals, unboxing videos, and customer reviews.
              </p>
            </div>
            <SocialLinksRow
              facebookUrl={storeConfig.facebookUrl}
              tiktokUrl={storeConfig.tiktokUrl}
              instagramUrl={storeConfig.instagramUrl}
              variant="light"
            />
          </section>
        )}

        {/* Contact Form + FAQ / Store Assurance Split */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Complaint & Message Form */}
          <div className="lg:col-span-6 bg-white border border-neutral-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center gap-2.5">
              <Headphones className="w-5 h-5 text-[#FB7701]" />
              <div>
                <h2 className="text-base font-bold text-neutral-900">
                  Send a Message or Complaint
                </h2>
                <p className="text-xs text-neutral-500">
                  Goes directly to Zenova Mart’s live Admin Support Desk
                </p>
              </div>
            </div>

            {ticketCode ? (
              <div className="p-6 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2.5">
                <CheckCircle2 className="w-10 h-10 text-emerald-600 mx-auto" />
                <p className="text-sm font-bold text-emerald-950">
                  Ticket #{ticketCode} Received
                </p>
                <p className="text-xs text-emerald-900 leading-relaxed">
                  Thank you! Our team has logged your request and will contact you on WhatsApp /
                  phone shortly.
                </p>
                <button
                  type="button"
                  onClick={() => setTicketCode('')}
                  className="px-4 py-2 rounded-full bg-white border border-emerald-300 text-xs font-bold text-emerald-800 cursor-pointer"
                >
                  Send Another Inquiry
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                <input
                  type="text"
                  name="companyWebsite"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                  tabIndex={-1}
                  autoComplete="off"
                  aria-hidden="true"
                  className="hidden"
                />
                {errorMsg && (
                  <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2.5">
                    {errorMsg}
                  </p>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      value={customerName}
                      onChange={(e) => setCustomerName(e.target.value)}
                      placeholder="e.g. Muhammad Ali"
                      className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Phone / WhatsApp Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs font-mono-num focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Topic *
                    </label>
                    <select
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs bg-white focus:outline-none focus:border-[#FB7701]"
                    >
                      <option value="Order Status / Tracking">Order Status / Tracking</option>
                      <option value="Product Complaint / Return">Product Complaint / Return</option>
                      <option value="Bulk / Wholesale Inquiry">Bulk / Wholesale Inquiry</option>
                      <option value="Delivery Delay Issue">Delivery Delay Issue</option>
                      <option value="General Question">General Question</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-neutral-700 mb-1">
                      Order Code (optional)
                    </label>
                    <input
                      type="text"
                      value={orderCodeRef}
                      onChange={(e) => setOrderCodeRef(e.target.value)}
                      placeholder="e.g. ZM-8K2P1A"
                      className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs font-mono-num focus:outline-none focus:border-[#FB7701]"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-neutral-700 mb-1">
                    Message / Details *
                  </label>
                  <textarea
                    rows={4}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    placeholder="Write your question, complaint, or delivery instruction here..."
                    className="w-full px-3 py-2.5 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                  />
                </div>

                <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-neutral-50 border border-neutral-200">
                  <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-700 shrink-0" />
                    <span>Human verification: <strong className="font-mono-num">{captcha.prompt}</strong></span>
                  </label>
                  <input
                    type="number"
                    inputMode="numeric"
                    required
                    value={captchaInput}
                    onChange={(e) => setCaptchaInput(e.target.value)}
                    placeholder="Answer"
                    className="w-24 px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white text-xs font-mono-num text-center focus:outline-none focus:border-[#FB7701]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 min-h-[44px] rounded-full bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-bold inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  {submitting ? 'Submitting Ticket...' : 'Submit to Customer Support'}
                </button>
              </form>
            )}

            <div className="pt-3 border-t border-neutral-100 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-neutral-600">
              <div className="flex items-start gap-2">
                <Clock className="w-4 h-4 text-[#FB7701] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-neutral-900">Support Hours</p>
                  <p>{storeConfig.supportHours}</p>
                </div>
              </div>
              <div className="flex items-start gap-2">
                <MapPin className="w-4 h-4 text-[#FB7701] shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-neutral-900">Delivery Coverage</p>
                  <p>All Pakistan Cities (COD Nationwide)</p>
                </div>
              </div>
            </div>
          </div>

          {/* Right: FAQ & Policies */}
          <div className="lg:col-span-6 space-y-4">
            <div className="bg-white border border-neutral-200 rounded-xl p-6 space-y-4">
              <div className="flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-emerald-600" />
                <h2 className="text-base font-bold text-neutral-900">
                  Frequently Asked Questions & Policies
                </h2>
              </div>

              <div className="divide-y divide-neutral-200">
                {helpFaqs.map((item) => {
                  const isOpen = openFaq === item.id;
                  return (
                    <div key={item.id} className="py-3 first:pt-1 last:pb-1">
                      <button
                        type="button"
                        onClick={() => setOpenFaq(isOpen ? '' : item.id)}
                        className="w-full flex items-center justify-between gap-3 text-left text-xs font-bold text-neutral-900 hover:text-[#FB7701] cursor-pointer"
                      >
                        <span>{item.q}</span>
                        <ChevronDown
                          className={`w-4 h-4 shrink-0 transition-transform duration-150 ${
                            isOpen ? 'rotate-180 text-[#FB7701]' : 'text-neutral-400'
                          }`}
                        />
                      </button>
                      {isOpen && (
                        <p className="mt-2 text-xs text-neutral-600 leading-relaxed">{item.a}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white border border-neutral-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div className="space-y-1">
                <Truck className="w-4 h-4 text-[#FB7701]" />
                <p className="font-bold text-neutral-900">
                  {storeConfig.freeShippingEnabled && deliveryFee === 0
                    ? 'Free Shipping'
                    : 'COD Delivery'}
                </p>
                <p className="text-neutral-600">
                  {deliveryFee > 0
                    ? `Cash on Delivery nationwide · ${formatPkr(deliveryFee)} standard delivery.`
                    : storeConfig.freeShippingEnabled
                    ? 'Free nationwide COD delivery on all orders.'
                    : 'Cash on Delivery nationwide via PostEx, Speedaf & TCS.'}
                </p>
              </div>
              <div className="space-y-1">
                <RotateCcw className="w-4 h-4 text-emerald-600" />
                <p className="font-bold text-neutral-900">7-Day Returns</p>
                <p className="text-neutral-600">
                  Easy replacement on eligible items. Electronics items are non-returnable.
                </p>
              </div>
              <div className="space-y-1">
                <ShieldCheck className="w-4 h-4 text-neutral-900" />
                <p className="font-bold text-neutral-900">Safe Payment</p>
                <p className="text-neutral-600">Pay cash only when parcel reaches your door.</p>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
};
