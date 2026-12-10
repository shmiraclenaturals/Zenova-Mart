import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Headphones, Phone, Send, ShieldCheck, X } from 'lucide-react';
import { createSupportTicket } from '../services/firestoreService';
import { WHATSAPP_NUMBERS } from '../types';
import { trackLead } from '../utils/analytics';
import {
  checkClientRateLimit,
  createMathChallenge,
  isValidPhoneInput,
  recordClientSubmission,
} from '../utils/antiSpam';
import { buildWhatsAppSupportUrl } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose }) => {
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Order Status / Complaint');
  const [message, setMessage] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [captcha, setCaptcha] = useState(() => createMathChallenge());
  const [captchaInput, setCaptchaInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [ticketCode, setTicketCode] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const openedAtRef = useRef<number>(Date.now());

  useEffect(() => {
    if (isOpen) {
      openedAtRef.current = Date.now();
      setCaptcha(createMathChallenge());
      setCaptchaInput('');
      setHoneypot('');
      setErrorMsg('');
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (honeypot.trim().length > 0) {
      setErrorMsg('Submission rejected by anti-spam verification.');
      return;
    }
    if (Date.now() - openedAtRef.current < 1500) {
      setErrorMsg('Please review your message briefly before submitting.');
      return;
    }
    if (customerName.trim().length < 2 || message.trim().length < 5) {
      setErrorMsg('Please fill in your name and message details.');
      return;
    }
    if (!isValidPhoneInput(phone)) {
      setErrorMsg('Please enter a valid mobile or WhatsApp number.');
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
        customerName,
        phone,
        subject,
        message,
      });
      recordClientSubmission('support_form');
      trackLead('support_modal', subject);
      setTicketCode(code);
      setCustomerName('');
      setPhone('');
      setMessage('');
      setCaptcha(createMathChallenge());
      setCaptchaInput('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to submit ticket.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden my-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Headphones className="w-5 h-5 text-[#FB7701]" />
            <h2 className="text-base font-bold text-neutral-900">
              Zenova Mart Support & Complaints
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              setTicketCode('');
              onClose();
            }}
            aria-label="Close support dialog"
            className="w-9 h-9 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {/* Dual WhatsApp Complaints & Order Helpline */}
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-emerald-950">
                Direct WhatsApp Helpline (Orders, Complaints &amp; Issues)
              </p>
              <p className="text-xs text-emerald-900" dir="rtl">
                اگر کوئی شکایت، آرڈر کی معلومات یا کوئی بھی مسئلہ ہو تو ہمارے واٹس ایپ نمبرز پر رابطہ کریں:
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <a
                href={buildWhatsAppSupportUrl(WHATSAPP_NUMBERS.primary.intl, 'Complaint / Support')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-mono-num">
                  <WhatsAppIcon className="w-3.5 h-3.5" />
                  {WHATSAPP_NUMBERS.primary.display}
                </span>
                <Phone className="w-3.5 h-3.5 opacity-80" />
              </a>

              <a
                href={buildWhatsAppSupportUrl(WHATSAPP_NUMBERS.secondary.intl, 'Complaint / Support')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#111111] hover:bg-neutral-800 text-white text-xs font-bold transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-mono-num">
                  <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                  {WHATSAPP_NUMBERS.secondary.display}
                </span>
                <Phone className="w-3.5 h-3.5 text-[#25D366] opacity-80" />
              </a>

              <a
                href={buildWhatsAppSupportUrl(WHATSAPP_NUMBERS.tertiary.intl, 'Order / Support')}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between px-3 py-2.5 rounded-lg bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold transition-colors"
              >
                <span className="inline-flex items-center gap-1.5 font-mono-num">
                  <WhatsAppIcon className="w-3.5 h-3.5" />
                  {WHATSAPP_NUMBERS.tertiary.display}
                </span>
                <Phone className="w-3.5 h-3.5 opacity-80" />
              </a>
            </div>
          </div>

          {/* Written Complaint Form */}
          {ticketCode ? (
            <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200 text-center space-y-2">
              <CheckCircle2 className="w-9 h-9 text-emerald-600 mx-auto" />
              <p className="text-sm font-bold text-emerald-950">
                Support Ticket #{ticketCode} Submitted
              </p>
              <p className="text-xs text-emerald-800">
                Our team received your complaint in real-time and will contact you shortly.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-3">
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

              <p className="text-xs font-bold text-neutral-900">
                Or Submit a Written Complaint / Inquiry
              </p>

              {errorMsg && (
                <p className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-lg p-2">
                  {errorMsg}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Your Name"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
                />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="Phone / WhatsApp (03XX-...)"
                  className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num focus:outline-none focus:border-[#FB7701]"
                />
              </div>

              <select
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs bg-white focus:outline-none focus:border-[#FB7701]"
              >
                <option value="Order Status / Tracking">Order Status / Tracking</option>
                <option value="Product Complaint / Return">Product Complaint / Return</option>
                <option value="Delivery Delay Issue">Delivery Delay Issue</option>
                <option value="General Inquiry">General Inquiry</option>
              </select>

              <textarea
                rows={3}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Describe your issue or order code (e.g. ZM-XXXXXX)..."
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs focus:outline-none focus:border-[#FB7701]"
              />

              <div className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-neutral-50 border border-neutral-200">
                <label className="text-xs font-semibold text-neutral-800 flex items-center gap-1.5">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
                  <span>Quick check: <strong className="font-mono-num">{captcha.prompt}</strong></span>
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
                className="w-full py-2.5 min-h-[44px] rounded-full bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                {submitting ? 'Submitting...' : 'Submit Complaint to Zenova Support'}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
