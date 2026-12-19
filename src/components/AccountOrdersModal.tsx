import React, { useEffect, useState } from 'react';
import { signInWithPopup, signOut, User } from 'firebase/auth';
import { LogOut, Package, UserCheck, X } from 'lucide-react';
import { auth, googleProvider } from '../lib/firebase';
import { subscribeMyOrders } from '../services/firestoreService';
import { Order } from '../types';
import {
  ParsedFirebaseAuthError,
  parseFirebaseAuthError,
} from '../utils/firebaseErrors';
import { formatPkr } from '../utils/whatsapp';
import { FirebaseAuthErrorBanner } from './FirebaseAuthErrorBanner';

interface AccountOrdersModalProps {
  isOpen: boolean;
  user: User | null;
  onClose: () => void;
}

export const AccountOrdersModal: React.FC<AccountOrdersModalProps> = ({
  isOpen,
  user,
  onClose,
}) => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersError, setOrdersError] = useState('');
  const [authError, setAuthError] = useState<ParsedFirebaseAuthError | null>(null);

  useEffect(() => {
    if (!isOpen || !user) {
      setOrders([]);
      setOrdersError('');
      return;
    }
    setOrdersError('');
    const unsub = subscribeMyOrders(
      user.uid,
      (list) => {
        setOrders(list);
        setOrdersError('');
      },
      (err) => {
        setOrdersError(err.message || 'Unable to load orders right now.');
      }
    );
    return () => unsub();
  }, [isOpen, user]);

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(parseFirebaseAuthError(err, 'Google Sign-In could not be completed.'));
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white rounded-2xl shadow-2xl border border-neutral-200 overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 sm:py-4 border-b border-neutral-200 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#FB7701]" />
            <h2 className="text-base font-bold text-neutral-900">Orders & Account</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close orders dialog"
            className="w-10 h-10 rounded-full hover:bg-neutral-100 flex items-center justify-center text-neutral-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-5 max-h-[80vh] overflow-y-auto">
          {!user ? (
            <div className="text-center space-y-4 py-4">
              <p className="text-sm font-semibold text-neutral-900">
                Sign in with Google to view your Cash on Delivery orders
              </p>
              <p className="text-xs text-neutral-500">
                Guest orders are also supported anytime via checkout or WhatsApp.
              </p>
              <FirebaseAuthErrorBanner error={authError} />
              <button
                type="button"
                onClick={handleGoogleLogin}
                className="px-6 py-3 min-h-[44px] rounded-full bg-[#111111] hover:bg-[#FB7701] text-white text-xs font-bold transition-colors cursor-pointer"
              >
                Continue with Google
              </button>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-3 p-3.5 rounded-xl bg-neutral-50 border border-neutral-200">
                <div className="min-w-0">
                  <p className="text-sm font-bold text-neutral-900 truncate">
                    {user.displayName || 'Zenova Customer'}
                  </p>
                  <p className="text-xs text-neutral-500 truncate">{user.email}</p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => signOut(auth)}
                    className="inline-flex items-center gap-1 px-3 py-2 min-h-[40px] rounded-lg border border-neutral-300 hover:bg-neutral-100 text-xs font-semibold text-neutral-700 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                <h3 className="text-xs font-bold text-neutral-900">Your Cash on Delivery Orders</h3>
                {ordersError ? (
                  <div className="p-3 rounded-xl border border-amber-200 bg-amber-50 text-xs text-amber-900">
                    {ordersError}
                  </div>
                ) : orders.length === 0 ? (
                  <div className="p-6 text-center border border-dashed border-neutral-200 rounded-xl text-xs text-neutral-500">
                    <Package className="w-7 h-7 mx-auto mb-2 text-neutral-300" />
                    No orders placed under this account yet.
                  </div>
                ) : (
                  orders.map((ord) => (
                    <div
                      key={ord.id}
                      className="p-3.5 rounded-xl border border-neutral-200 space-y-2.5 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-mono-num font-bold text-neutral-900">
                          {ord.orderCode}
                        </span>
                        <span
                          className={`font-semibold ${
                            ord.status === 'Cancelled'
                              ? 'text-red-600'
                              : ord.status === 'Delivered'
                              ? 'text-emerald-700'
                              : 'text-[#FB7701]'
                          }`}
                        >
                          {ord.status}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {ord.items.slice(0, 3).map((it, idx) => {
                          const rawImg = (it.imageUrl || '').trim();
                          const safeImg = rawImg.startsWith('./src/assets/')
                            ? `/${rawImg.slice(2)}`
                            : rawImg.includes('/api/product-image/')
                            ? ''
                            : rawImg;
                          return (
                          <div key={idx} className="flex items-center gap-2">
                            {safeImg ? (
                              <img
                                src={safeImg}
                                alt={it.title}
                                referrerPolicy="no-referrer"
                                draggable={false}
                                className="w-10 h-10 rounded-lg object-cover border border-neutral-200 bg-neutral-50 shrink-0"
                              />
                            ) : (
                              <div className="w-10 h-10 rounded-lg border border-neutral-200 bg-neutral-100 flex items-center justify-center shrink-0">
                                <Package className="w-4 h-4 text-neutral-400" />
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="font-semibold text-neutral-900 truncate">{it.title}</p>
                              <p className="text-[11px] text-neutral-500">
                                {it.color || 'Standard'} · x{it.quantity}
                              </p>
                            </div>
                          </div>
                          );
                        })}
                      </div>
                      <p className="text-neutral-600 text-[11px]">
                        {ord.customerName} · {ord.phone} · {ord.address}, {ord.city}
                      </p>
                      {ord.notes && (
                        <p
                          className={`text-[11px] px-2.5 py-1.5 rounded-lg border ${
                            ord.status === 'Cancelled'
                              ? 'bg-red-50 border-red-200 text-red-700'
                              : 'bg-amber-50 border-amber-200 text-amber-800'
                          }`}
                        >
                          Note: {ord.notes}
                        </p>
                      )}
                      <div className="flex items-center justify-between pt-1 border-t border-neutral-100">
                        <span className="font-mono-num font-bold text-neutral-900">
                          {formatPkr(ord.totalPkr)}
                        </span>
                        <span className="text-[11px] text-neutral-500">Cash on Delivery</span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
