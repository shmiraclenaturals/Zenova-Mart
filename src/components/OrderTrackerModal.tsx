import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Package,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { User } from 'firebase/auth';
import { subscribeMyOrders } from '../services/firestoreService';
import { DEFAULT_STORE_CONFIG, Order, OrderStatus, StoreConfig } from '../types';
import { parseOrderTrackingFromNotes } from '../utils/orderTrackingMeta';
import {
  normalizePhoneForMatch,
  readSavedLocalOrders,
  SavedLocalOrder,
} from '../utils/shopperStorage';
import { formatPkr, toIntlWhatsApp } from '../utils/whatsapp';
import { WhatsAppIcon } from './WhatsAppIcon';

interface OrderTrackerModalProps {
  isOpen: boolean;
  user: User | null;
  storeConfig?: StoreConfig;
  onClose: () => void;
}

const PROGRESS_STEPS: Array<{ status: OrderStatus; label: string }> = [
  { status: 'Pending', label: 'Placed' },
  { status: 'Confirmed', label: 'Confirmed' },
  { status: 'Dispatched', label: 'Dispatched' },
  { status: 'Delivered', label: 'Delivered' },
];

function getStepIndex(status: OrderStatus): number {
  if (status === 'Delivered') return 3;
  if (status === 'Dispatched') return 2;
  if (status === 'Confirmed') return 1;
  return 0;
}

interface UnifiedTrackRecord {
  orderCode: string;
  phone: string;
  customerName: string;
  city: string;
  totalPkr: number;
  status: OrderStatus;
  itemCount: number;
  notes?: string;
  createdAtMs: number;
  source: 'live' | 'device';
}

export const OrderTrackerModal: React.FC<OrderTrackerModalProps> = ({
  isOpen,
  user,
  storeConfig = DEFAULT_STORE_CONFIG,
  onClose,
}) => {
  const [codeInput, setCodeInput] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [localOrders, setLocalOrders] = useState<SavedLocalOrder[]>([]);
  const [liveOrders, setLiveOrders] = useState<Order[]>([]);
  const [matched, setMatched] = useState<UnifiedTrackRecord | null>(null);
  const [searched, setSearched] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setLocalOrders(readSavedLocalOrders());
    setSearched(false);
    setMatched(null);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !user) {
      setLiveOrders([]);
      return;
    }
    const unsub = subscribeMyOrders(user.uid, (rows) => {
      setLiveOrders(rows);
    });
    return () => unsub();
  }, [isOpen, user]);

  if (!isOpen) return null;

  const combinedRecords: UnifiedTrackRecord[] = (() => {
    const byCode = new Map<string, UnifiedTrackRecord>();
    for (const loc of localOrders) {
      byCode.set(loc.orderCode.toUpperCase(), {
        orderCode: loc.orderCode,
        phone: loc.phone,
        customerName: loc.customerName,
        city: loc.city,
        totalPkr: loc.totalPkr,
        status: loc.status,
        itemCount: loc.itemCount,
        notes: loc.notes,
        createdAtMs: loc.createdAtMs,
        source: 'device',
      });
    }
    for (const ord of liveOrders) {
      const createdSec =
        ord.createdAt && typeof ord.createdAt === 'object' && 'seconds' in ord.createdAt
          ? Number((ord.createdAt as { seconds?: number }).seconds) * 1000
          : Date.now();
      byCode.set(ord.orderCode.toUpperCase(), {
        orderCode: ord.orderCode,
        phone: ord.phone,
        customerName: ord.customerName,
        city: ord.city,
        totalPkr: ord.totalPkr,
        status: ord.status,
        itemCount: ord.items.reduce((s, it) => s + it.quantity, 0),
        notes: ord.notes,
        createdAtMs: createdSec,
        source: 'live',
      });
    }
    return Array.from(byCode.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
  })();

  const handleTrack = (e: React.FormEvent) => {
    e.preventDefault();
    setSearched(true);
    const cleanCode = codeInput.trim().toUpperCase();
    const cleanPhone = normalizePhoneForMatch(phoneInput);
    const found = combinedRecords.find((r) => {
      const codeMatch = r.orderCode.toUpperCase() === cleanCode;
      if (!codeMatch) return false;
      if (!cleanPhone) return true;
      return normalizePhoneForMatch(r.phone) === cleanPhone;
    });
    setMatched(found || null);
  };

  const primaryWaIntl = toIntlWhatsApp(storeConfig.primaryWhatsapp);
  const buildWaStatusUrl = (code?: string, phone?: string) => {
    const msg = `Assalam-o-Alaikum Zenova Mart! Please share the live courier status for my order.${
      code ? `\nOrder Code: ${code}` : ''
    }${phone ? `\nPhone: ${phone}` : ''}`;
    return `https://wa.me/${primaryWaIntl}?text=${encodeURIComponent(msg)}`;
  };

  const renderOrderCard = (rec: UnifiedTrackRecord) => {
    const meta = parseOrderTrackingFromNotes(rec.notes);
    const activeIdx = getStepIndex(rec.status);
    const isCancelled = rec.status === 'Cancelled';

    return (
      <div className="p-3.5 rounded-xl border border-neutral-200 bg-neutral-50 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="font-mono-num text-sm font-extrabold text-[#111111]">
              {rec.orderCode}
            </p>
            <p className="text-[11px] text-neutral-600">
              {rec.city} · {rec.itemCount} item{rec.itemCount === 1 ? '' : 's'} ·{' '}
              <span className="font-mono-num font-bold text-[#111111]">
                {formatPkr(rec.totalPkr)}
              </span>
            </p>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
              isCancelled
                ? 'bg-red-100 text-red-700'
                : rec.status === 'Delivered'
                ? 'bg-emerald-100 text-emerald-800'
                : 'bg-orange-100 text-[#C94500]'
            }`}
          >
            {rec.status}
          </span>
        </div>

        {!isCancelled && (
          <div className="grid grid-cols-4 gap-1">
            {PROGRESS_STEPS.map((step, idx) => {
              const done = idx <= activeIdx;
              return (
                <div key={step.status} className="flex flex-col items-center gap-1">
                  <div
                    className={`w-full h-1.5 rounded-full ${
                      done ? 'bg-[#C94500]' : 'bg-neutral-200'
                    }`}
                  />
                  <span
                    className={`text-[9.5px] font-semibold ${
                      done ? 'text-[#111111]' : 'text-neutral-400'
                    }`}
                  >
                    {step.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}

        {(meta.courier || meta.trackingId) && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-white border border-neutral-200 text-xs">
            <div className="flex items-center gap-1.5 text-neutral-700">
              <Truck className="w-3.5 h-3.5 text-[#C94500]" />
              <span className="font-bold">{meta.courier || 'Courier'}:</span>
              <span className="font-mono-num font-extrabold text-[#111111]">
                {meta.trackingId || 'Pending ID'}
              </span>
            </div>
          </div>
        )}

        <div className="flex items-center justify-between gap-2 text-[11px] text-neutral-600">
          <span className="inline-flex items-center gap-1">
            {rec.source === 'live' ? (
              <>
                <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                Live synced status
              </>
            ) : (
              <>
                <Clock className="w-3 h-3 text-neutral-400" />
                Saved on this device
              </>
            )}
          </span>
          <a
            href={buildWaStatusUrl(rec.orderCode, rec.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-emerald-700 hover:underline font-bold"
          >
            <WhatsAppIcon className="w-3 h-3 text-[#25D366]" />
            Live Update
          </a>
        </div>
      </div>
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md max-h-[90vh] bg-white rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Track your order"
      >
        <div className="px-4 py-3.5 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#C94500]" />
            <h2 className="text-sm font-extrabold text-[#111111]">Track My Order</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close order tracker"
            className="w-8 h-8 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <form onSubmit={handleTrack} className="space-y-2.5">
            <div>
              <label className="block text-[11px] font-bold text-neutral-700 mb-1">
                Order Code
              </label>
              <input
                type="text"
                required
                value={codeInput}
                onChange={(e) => setCodeInput(e.target.value)}
                placeholder="e.g. ZM-ABC123"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num uppercase focus:outline-none focus:border-[#FB7701]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-neutral-700 mb-1">
                Phone Number (Optional)
              </label>
              <input
                type="tel"
                value={phoneInput}
                onChange={(e) => setPhoneInput(e.target.value)}
                placeholder="e.g. 0300-1234567"
                className="w-full px-3 py-2 rounded-lg border border-neutral-300 text-xs font-mono-num focus:outline-none focus:border-[#FB7701]"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2.5 rounded-full bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-extrabold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Search className="w-3.5 h-3.5" />
              Find Order
            </button>
          </form>

          {searched && matched && renderOrderCard(matched)}

          {searched && !matched && (
            <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 space-y-2">
              <p className="font-bold">Order not found on this device.</p>
              <p className="text-[11px] leading-relaxed">
                For your privacy, orders placed from another device or browser are verified directly via our official WhatsApp helpline.
              </p>
              <a
                href={buildWaStatusUrl(codeInput.trim().toUpperCase(), phoneInput.trim())}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-bold"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 text-white" />
                Check Live Status on WhatsApp
              </a>
            </div>
          )}

          {!searched && combinedRecords.length > 0 && (
            <div className="space-y-2">
              <p className="text-[11px] font-bold uppercase tracking-wide text-neutral-500">
                Your Recent Orders ({combinedRecords.length})
              </p>
              <div className="space-y-2">
                {combinedRecords.slice(0, 4).map((rec) => (
                  <div key={rec.orderCode}>{renderOrderCard(rec)}</div>
                ))}
              </div>
            </div>
          )}

          {!searched && combinedRecords.length === 0 && (
            <div className="text-center py-4 space-y-2">
              <p className="text-xs text-neutral-600">
                Enter your <strong>ZM-XXXX</strong> order code above, or check instantly on WhatsApp.
              </p>
              <a
                href={buildWaStatusUrl()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
              >
                <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                Ask Support on WhatsApp
              </a>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
