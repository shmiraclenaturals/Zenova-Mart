import React, { useState } from 'react';
import { Printer, X } from 'lucide-react';
import { Order } from '../types';
import { parseOrderTrackingFromNotes } from '../utils/orderTrackingMeta';
import { formatPkr } from '../utils/whatsapp';

interface OrderSlipModalProps {
  order: Order | null;
  storeName?: string;
  supportPhone?: string;
  onClose: () => void;
}

export const OrderSlipModal: React.FC<OrderSlipModalProps> = ({
  order,
  storeName = 'Zenova Mart Pakistan',
  supportPhone = '0336-7887262',
  onClose,
}) => {
  const [format, setFormat] = useState<'thermal' | 'a4'>('thermal');

  if (!order) return null;

  const meta = parseOrderTrackingFromNotes(order.notes);
  const totalQty = order.items.reduce((sum, it) => sum + it.quantity, 0);
  const dateStr = (() => {
    try {
      const ts = order.createdAt as { seconds?: number } | undefined;
      const d = ts?.seconds ? new Date(ts.seconds * 1000) : new Date();
      return d.toLocaleString('en-PK', {
        timeZone: 'Asia/Karachi',
        dateStyle: 'medium',
        timeStyle: 'short',
      });
    } catch {
      return new Date().toLocaleDateString('en-PK');
    }
  })();

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/60 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4 print:bg-white print:p-0 print:static"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[92vh] bg-white rounded-2xl shadow-2xl border border-neutral-200 flex flex-col overflow-hidden print:shadow-none print:border-0 print:max-w-none print:max-h-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Non-print toolbar */}
        <div className="px-4 py-3 border-b border-neutral-200 flex flex-wrap items-center justify-between gap-2 bg-neutral-50 print:hidden">
          <div className="flex items-center gap-2">
            <Printer className="w-4 h-4 text-[#C94500]" />
            <span className="text-xs font-extrabold text-[#111111]">
              COD Shipping Slip · {order.orderCode}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <div className="inline-flex rounded-lg border border-neutral-300 bg-white overflow-hidden text-[11px] font-bold">
              <button
                type="button"
                onClick={() => setFormat('thermal')}
                className={`px-2.5 py-1 cursor-pointer ${
                  format === 'thermal' ? 'bg-[#111111] text-white' : 'text-neutral-700'
                }`}
              >
                Thermal 80mm
              </button>
              <button
                type="button"
                onClick={() => setFormat('a4')}
                className={`px-2.5 py-1 cursor-pointer ${
                  format === 'a4' ? 'bg-[#111111] text-white' : 'text-neutral-700'
                }`}
              >
                A4 Invoice
              </button>
            </div>
            <button
              type="button"
              onClick={handlePrint}
              className="px-3 py-1.5 rounded-lg bg-[#C94500] hover:bg-[#B43C00] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Slip
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shipping slip"
              className="w-8 h-8 rounded-full hover:bg-neutral-200 flex items-center justify-center text-neutral-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable slip preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6 bg-neutral-100 print:bg-white print:p-0 flex justify-center">
          <div
            className={`bg-white border-2 border-[#111111] text-[#111111] p-4 space-y-3 print:border ${
              format === 'thermal' ? 'w-full max-w-[320px] text-[11px]' : 'w-full max-w-[640px] text-xs'
            }`}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-2 pb-2 border-b-2 border-[#111111]">
              <div>
                <p className="font-extrabold text-base tracking-tight leading-none">
                  {storeName}
                </p>
                <p className="text-[10px] text-neutral-600 mt-1">
                  Helpline: {supportPhone} · zenovamart.indevs.in
                </p>
              </div>
              <div className="text-right">
                <p className="font-mono-num font-extrabold text-sm">{order.orderCode}</p>
                <p className="text-[10px] text-neutral-600">{dateStr}</p>
              </div>
            </div>

            {/* COD Amount Box */}
            <div className="p-2.5 border-2 border-dashed border-[#111111] bg-neutral-50 flex items-center justify-between gap-2">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-wide">
                  Cash on Delivery (Collect)
                </p>
                <p className="text-[10px] text-neutral-600">
                  {totalQty} unit{totalQty === 1 ? '' : 's'} · {order.city}
                </p>
              </div>
              <p className="font-mono-num font-extrabold text-lg">
                {formatPkr(order.totalPkr)}
              </p>
            </div>

            {/* Courier / Tracking */}
            {(meta.courier || meta.trackingId) && (
              <div className="px-2.5 py-1.5 bg-neutral-100 border border-neutral-300 flex items-center justify-between text-[11px]">
                <span className="font-bold">Courier: {meta.courier || 'Partner'}</span>
                <span className="font-mono-num font-extrabold">
                  {meta.trackingId ? `TRK: ${meta.trackingId}` : ''}
                </span>
              </div>
            )}

            {/* Ship To */}
            <div className="space-y-1 pb-2 border-b border-neutral-300">
              <p className="text-[10px] font-extrabold uppercase tracking-wide text-neutral-600">
                Deliver To (Receiver)
              </p>
              <p className="font-extrabold text-sm">{order.customerName}</p>
              <p className="font-mono-num font-bold text-xs">{order.phone}</p>
              <p className="leading-snug">
                {order.address}, <strong>{order.city}</strong>
              </p>
              {meta.cleanNotes && (
                <p className="text-[10px] italic text-neutral-700 pt-0.5">
                  Note: {meta.cleanNotes}
                </p>
              )}
            </div>

            {/* Items */}
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-[#111111] text-[10px] uppercase">
                  <th className="py-1 text-left">Item</th>
                  <th className="py-1 text-center w-10">Qty</th>
                  <th className="py-1 text-right w-20">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-200">
                {order.items.map((it, idx) => (
                  <tr key={`${it.productId}-${idx}`}>
                    <td className="py-1.5 pr-2">
                      <span className="font-semibold">{it.title}</span>
                      {it.color && (
                        <span className="block text-[9.5px] text-neutral-600">
                          {it.color}
                        </span>
                      )}
                    </td>
                    <td className="py-1.5 text-center font-mono-num font-bold">
                      {it.quantity}
                    </td>
                    <td className="py-1.5 text-right font-mono-num font-bold whitespace-nowrap">
                      {formatPkr(it.pricePkr * it.quantity)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Totals */}
            <div className="pt-2 border-t-2 border-[#111111] space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono-num font-semibold">
                  {formatPkr(order.subtotalPkr ?? order.totalPkr)}
                </span>
              </div>
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className="font-mono-num font-semibold">
                  {(order.deliveryFeePkr ?? 0) === 0
                    ? 'FREE'
                    : formatPkr(order.deliveryFeePkr ?? 0)}
                </span>
              </div>
              <div className="flex justify-between font-extrabold text-sm pt-1 border-t border-neutral-300">
                <span>Total Payable</span>
                <span className="font-mono-num">{formatPkr(order.totalPkr)}</span>
              </div>
            </div>

            <div className="pt-3 border-t border-dashed border-neutral-400 flex justify-between text-[9.5px] text-neutral-600">
              <span>Status: {order.status}</span>
              <span>Thank you for shopping with us!</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
