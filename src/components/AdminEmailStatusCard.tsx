import React, { useEffect, useState } from 'react';
import { CheckCircle2, Mail, RefreshCw, Send, AlertTriangle } from 'lucide-react';
import { auth } from '../lib/firebase';

interface EmailStatusResponse {
  configured: boolean;
  provider: 'sendgrid' | 'nodemailer' | null;
  missingVars: string[];
  webhookConfigured: boolean;
}

export const AdminEmailStatusCard: React.FC = () => {
  const [status, setStatus] = useState<EmailStatusResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [testing, setTesting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const loadStatus = async () => {
    setLoading(true);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) return;
      const res = await fetch('/api/admin/email-status', {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        setStatus((await res.json()) as EmailStatusResponse);
      }
    } catch {
      setStatus(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadStatus();
  }, []);

  const handleSendTest = async () => {
    setTesting(true);
    setFeedback(null);
    try {
      const token = await auth.currentUser?.getIdToken();
      if (!token) {
        setFeedback({ ok: false, msg: 'Please sign in again to send a test email.' });
        return;
      }
      const res = await fetch('/api/admin/email-test', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = (await res.json().catch(() => ({}))) as {
        delivered?: boolean;
        provider?: string;
        reason?: string;
      };
      if (res.ok && data.delivered) {
        setFeedback({
          ok: true,
          msg: `Test email sent via ${data.provider || 'configured provider'}! Check your inbox.`,
        });
      } else {
        setFeedback({
          ok: false,
          msg: data.reason || 'Could not send test email. Check your email secrets.',
        });
      }
    } catch {
      setFeedback({ ok: false, msg: 'Network error while reaching email API.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div className="mb-4 p-3.5 rounded-xl border border-neutral-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="flex items-start gap-2.5 min-w-0">
        <div
          className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
            status?.configured
              ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
              : 'bg-amber-50 border border-amber-200 text-amber-700'
          }`}
        >
          {status?.configured ? (
            <CheckCircle2 className="w-4 h-4" />
          ) : (
            <Mail className="w-4 h-4" />
          )}
        </div>
        <div className="min-w-0 space-y-0.5">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-xs font-extrabold text-[#111111]">
              Order Email Alerts
            </p>
            {status ? (
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                  status.configured
                    ? 'bg-emerald-100 text-emerald-800'
                    : 'bg-amber-100 text-amber-900'
                }`}
              >
                {status.configured
                  ? `Active · ${status.provider === 'sendgrid' ? 'SendGrid' : 'Nodemailer'}`
                  : 'Setup Needed'}
              </span>
            ) : (
              <span className="text-[10px] text-neutral-500">
                {loading ? 'Checking...' : 'API unavailable on static preview'}
              </span>
            )}
            {status?.webhookConfigured && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-50 text-blue-800 border border-blue-200">
                Webhook Ready
              </span>
            )}
          </div>
          {status && !status.configured && status.missingVars.length > 0 && (
            <p className="text-[11px] text-amber-800 flex items-center gap-1 flex-wrap">
              <AlertTriangle className="w-3 h-3 shrink-0" />
              Missing secrets: {status.missingVars.join(', ')}
            </p>
          )}
          {feedback && (
            <p
              className={`text-[11px] font-semibold ${
                feedback.ok ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {feedback.msg}
            </p>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => void loadStatus()}
          disabled={loading}
          title="Refresh email status"
          className="px-2.5 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-neutral-700 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh
        </button>
        <button
          type="button"
          onClick={() => void handleSendTest()}
          disabled={testing || !status?.configured}
          className="px-3 py-1.5 rounded-lg bg-[#C94500] hover:bg-[#B43C00] disabled:bg-neutral-200 text-white disabled:text-neutral-500 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer disabled:cursor-not-allowed"
        >
          <Send className="w-3.5 h-3.5" />
          {testing ? 'Sending...' : 'Send Test Email'}
        </button>
      </div>
    </div>
  );
};
