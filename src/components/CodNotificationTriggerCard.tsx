import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BellRing,
  Check,
  CheckCheck,
  Copy,
  MessageSquareText,
  RefreshCw,
  Send,
  Smartphone,
  X,
} from 'lucide-react';
import {
  buildSimulatedSmsConfirmationText,
  buildSimulatedWhatsAppConfirmationText,
  CodConfirmationNotificationPayload,
  DispatchStage,
  formatClockTime,
  maskDisplayPhone,
  SimulatedChannel,
} from '../utils/orderNotifications';
import { formatWhatsAppDisplay } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface CodNotificationTriggerCardProps {
  payload: CodConfirmationNotificationPayload;
  compact?: boolean;
}

interface ChannelDispatchState {
  stage: DispatchStage;
  timestamp: string;
  triggerCount: number;
}

export const CodNotificationTriggerCard: React.FC<CodNotificationTriggerCardProps> = ({
  payload,
  compact = false,
}) => {
  const [activeTab, setActiveTab] = useState<SimulatedChannel>('sms');
  const [copiedChannel, setCopiedChannel] = useState<SimulatedChannel | null>(null);
  const [showFloatingToast, setShowFloatingToast] = useState(true);
  const [smsState, setSmsState] = useState<ChannelDispatchState>({
    stage: 'queued',
    timestamp: formatClockTime(),
    triggerCount: 1,
  });
  const [waState, setWaState] = useState<ChannelDispatchState>({
    stage: 'queued',
    timestamp: formatClockTime(),
    triggerCount: 1,
  });

  const timersRef = useRef<number[]>([]);

  const clearTimers = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  }, []);

  const triggerChannelSequence = useCallback(
    (channel: SimulatedChannel | 'both', initialDelay = 0) => {
      const runSingle = (target: SimulatedChannel, offset: number) => {
        const setTarget = target === 'sms' ? setSmsState : setWaState;
        setTarget((prev) => ({
          stage: 'queued',
          timestamp: formatClockTime(),
          triggerCount: prev.triggerCount,
        }));

        const t1 = window.setTimeout(() => {
          setTarget((prev) => ({
            ...prev,
            stage: 'sending',
            timestamp: formatClockTime(),
          }));
        }, 180 + offset);

        const t2 = window.setTimeout(() => {
          setTarget((prev) => ({
            ...prev,
            stage: 'delivered',
            timestamp: formatClockTime(),
          }));
        }, 650 + offset);

        timersRef.current.push(t1, t2);
      };

      if (channel === 'both') {
        runSingle('sms', initialDelay);
        runSingle('whatsapp', initialDelay + 280);
      } else {
        runSingle(channel, initialDelay);
      }
    },
    []
  );

  useEffect(() => {
    clearTimers();
    setShowFloatingToast(true);
    setSmsState({ stage: 'queued', timestamp: formatClockTime(), triggerCount: 1 });
    setWaState({ stage: 'queued', timestamp: formatClockTime(), triggerCount: 1 });
    triggerChannelSequence('both', 60);

    const toastTimer = window.setTimeout(() => {
      setShowFloatingToast(false);
    }, 6500);
    timersRef.current.push(toastTimer);

    return () => {
      clearTimers();
    };
  }, [payload.orderCode, payload.phone, clearTimers, triggerChannelSequence]);

  const smsText = useMemo(() => buildSimulatedSmsConfirmationText(payload), [payload]);
  const waText = useMemo(() => buildSimulatedWhatsAppConfirmationText(payload), [payload]);

  const storeName = (payload.storeConfig?.brandName || 'Zenova Mart').trim();
  const senderNumber = formatWhatsAppDisplay(
    payload.storeConfig?.primaryWhatsapp || '03367887262'
  );
  const recipientPhone = maskDisplayPhone(payload.phone);

  const handleResend = (channel: SimulatedChannel) => {
    setActiveTab(channel);
    const setTarget = channel === 'sms' ? setSmsState : setWaState;
    setTarget((prev) => ({
      stage: 'queued',
      timestamp: formatClockTime(),
      triggerCount: prev.triggerCount + 1,
    }));
    triggerChannelSequence(channel, 40);
    setShowFloatingToast(true);
  };

  const handleCopyPreview = async (channel: SimulatedChannel) => {
    const content = channel === 'sms' ? smsText : waText;
    try {
      await navigator.clipboard?.writeText(content);
      setCopiedChannel(channel);
      window.setTimeout(() => setCopiedChannel(null), 1800);
    } catch {
      setCopiedChannel(null);
    }
  };

  const renderStageLabel = (stage: DispatchStage) => {
    if (stage === 'queued') return 'Queued';
    if (stage === 'sending') return 'Sending...';
    return 'Delivered (Simulated)';
  };

  const renderStageColor = (stage: DispatchStage) => {
    if (stage === 'delivered') return 'text-emerald-700';
    if (stage === 'sending') return 'text-[#FB7701]';
    return 'text-neutral-500';
  };

  const activeState = activeTab === 'sms' ? smsState : waState;

  return (
    <>
      {/* Immediate Floating Confirmation Notification Toast */}
      {showFloatingToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-3 right-3 left-3 sm:left-auto sm:w-[360px] z-[70] bg-[#111111] text-white rounded-xl shadow-2xl border border-neutral-800 p-3.5 transition-all"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-[#25D366]/15 text-[#25D366] flex items-center justify-center shrink-0 mt-0.5">
              <BellRing className="w-4 h-4" />
            </div>
            <div className="min-w-0 flex-1 text-left">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-white truncate">
                  Order Alerts Triggered · #{payload.orderCode}
                </p>
                <button
                  type="button"
                  onClick={() => setShowFloatingToast(false)}
                  aria-label="Dismiss notification toast"
                  className="text-neutral-400 hover:text-white cursor-pointer p-0.5 shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <p className="text-[11px] text-neutral-300 mt-0.5 leading-snug">
                Simulated SMS &amp; WhatsApp confirmation sent to{' '}
                <span className="font-mono-num text-white font-semibold">{recipientPhone}</span>.
              </p>
              <div className="mt-1.5 flex items-center gap-2 text-[10.5px] text-neutral-400">
                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                  <CheckCheck className="w-3 h-3" />
                  SMS: {smsState.stage === 'delivered' ? 'Delivered' : 'Sending'}
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 text-[#25D366] font-semibold">
                  <CheckCheck className="w-3 h-3" />
                  WhatsApp: {waState.stage === 'delivered' ? 'Delivered' : 'Sending'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Simulated SMS & WhatsApp Dispatch Panel */}
      <div
        className={`rounded-xl border border-neutral-200 bg-white text-left overflow-hidden ${
          compact ? 'p-3.5 space-y-3' : 'p-4 space-y-3.5'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <Send className="w-3.5 h-3.5 text-[#FB7701] shrink-0" />
              <h4 className="text-xs font-bold text-neutral-900">
                Customer Notification Triggers
              </h4>
            </div>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              Simulated preview · To{' '}
              <span className="font-mono-num font-semibold text-neutral-800">{recipientPhone}</span>
            </p>
          </div>
          <span className="text-[10.5px] font-semibold text-neutral-500 shrink-0">
            Auto-triggered on COD
          </span>
        </div>

        {/* Live Dispatch Status Rows */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => setActiveTab('sms')}
            className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
              activeTab === 'sms'
                ? 'border-[#FB7701] bg-orange-50/50'
                : 'border-neutral-200 bg-neutral-50 hover:bg-neutral-100/70'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                <Smartphone className="w-3.5 h-3.5 text-[#FB7701]" />
                SMS Alert
              </span>
              <span className="font-mono-num text-[10px] text-neutral-500">
                {smsState.timestamp}
              </span>
            </div>
            <p className={`text-[11px] font-semibold mt-1 ${renderStageColor(smsState.stage)}`}>
              {renderStageLabel(smsState.stage)}
              {smsState.triggerCount > 1 ? ` · #${smsState.triggerCount}` : ''}
            </p>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('whatsapp')}
            className={`p-2.5 rounded-lg border text-left transition-colors cursor-pointer ${
              activeTab === 'whatsapp'
                ? 'border-[#25D366] bg-emerald-50/60'
                : 'border-neutral-200 bg-neutral-50 hover:bg-neutral-100/70'
            }`}
          >
            <div className="flex items-center justify-between gap-1.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-neutral-900">
                <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                WhatsApp Alert
              </span>
              <span className="font-mono-num text-[10px] text-neutral-500">
                {waState.timestamp}
              </span>
            </div>
            <p className={`text-[11px] font-semibold mt-1 ${renderStageColor(waState.stage)}`}>
              {renderStageLabel(waState.stage)}
              {waState.triggerCount > 1 ? ` · #${waState.triggerCount}` : ''}
            </p>
          </button>
        </div>

        {/* Message Bubble Preview */}
        {activeTab === 'sms' ? (
          <div className="rounded-lg border border-neutral-200 bg-neutral-50 p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] text-neutral-500">
              <span className="font-semibold text-neutral-700 inline-flex items-center gap-1">
                <MessageSquareText className="w-3 h-3 text-[#FB7701]" />
                From: {storeName.toUpperCase()}
              </span>
              <span className="font-mono-num">{activeState.timestamp}</span>
            </div>
            <p className="text-[11.5px] leading-relaxed text-neutral-800 whitespace-pre-line">
              {smsText}
            </p>
          </div>
        ) : (
          <div className="rounded-lg border border-emerald-200 bg-[#EFEAE2] p-3 space-y-1.5">
            <div className="flex items-center justify-between text-[10.5px] text-neutral-600">
              <span className="font-semibold text-emerald-950 inline-flex items-center gap-1">
                <WhatsAppIcon className="w-3 h-3 text-[#25D366]" />
                {storeName} ({senderNumber})
              </span>
              <span className="font-mono-num">{activeState.timestamp}</span>
            </div>
            <div className="bg-white rounded-lg p-2.5 shadow-xs border border-emerald-100 space-y-1">
              <p className="text-[11.5px] leading-relaxed text-neutral-900 whitespace-pre-line">
                {waText}
              </p>
              <div className="flex items-center justify-end gap-1 text-[10px] text-neutral-500">
                <span className="font-mono-num">{activeState.timestamp}</span>
                <CheckCheck
                  className={`w-3.5 h-3.5 ${
                    waState.stage === 'delivered' ? 'text-sky-500' : 'text-neutral-400'
                  }`}
                />
              </div>
            </div>
          </div>
        )}

        {/* Controls */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <button
            type="button"
            onClick={() => handleResend(activeTab)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-800 cursor-pointer"
          >
            <RefreshCw
              className={`w-3 h-3 ${activeState.stage === 'sending' ? 'animate-spin' : ''}`}
            />
            {activeTab === 'sms' ? 'Re-trigger SMS' : 'Re-trigger WhatsApp'}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyPreview(activeTab)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-neutral-300 bg-white hover:bg-neutral-50 text-[11px] font-semibold text-neutral-800 cursor-pointer"
          >
            {copiedChannel === activeTab ? (
              <>
                <Check className="w-3 h-3 text-emerald-600" />
                Copied!
              </>
            ) : (
              <>
                <Copy className="w-3 h-3" />
                Copy {activeTab === 'sms' ? 'SMS' : 'WhatsApp'} Text
              </>
            )}
          </button>
        </div>
      </div>
    </>
  );
};
