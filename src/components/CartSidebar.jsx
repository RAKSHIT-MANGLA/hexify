import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { formatInr, formatUsd, usdToInr, USD_TO_INR_RATE } from '../lib/currency';

const CartSidebar = () => {
    const navigate = useNavigate();
    const {
        cart, isCartOpen, setIsCartOpen, updateQuantity, removeFromCart,
        cartTotal, setIsCheckoutOpen, user,
        appliedDiscount, discountError, discountEligible, discountAmount, finalTotal, finalTotalInr,
        applyDiscountCode, removeDiscountCode
    } = useStore();
    const [promoInput, setPromoInput] = useState('');
    const [applying, setApplying] = useState(false);

    if (!isCartOpen) return null;

    const handleApplyPromo = async (e) => {
        e.preventDefault();
        setApplying(true);
        const res = await applyDiscountCode(promoInput);
        setApplying(false);
        if (res.success) {
            setPromoInput('');
        }
    };

    const handleProceedCheckout = () => {
        if (!user) {
            setIsCartOpen(false);
            navigate('/login?redirect=/&checkout=1');
            return;
        }
        setIsCheckoutOpen(true);
    };

    return (
        <>
            <div className="fixed inset-0 modal-backdrop z-50" onClick={() => setIsCartOpen(false)}></div>
            <div className="fixed top-0 right-0 w-full md:w-[500px] h-full bg-[var(--primary)] border-l border-[var(--border)] z-50 overflow-y-auto hide-scrollbar">
                <div className="p-6">
                    <div className="flex items-center justify-between mb-8">
                        <h2 className="text-2xl font-bold">CART <span className="text-[var(--accent)]">({cart.length})</span></h2>
                        <button onClick={() => setIsCartOpen(false)} className="w-10 h-10 rounded-full border border-[var(--border)] hover:border-[var(--accent)] transition-colors flex items-center justify-center">
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    {cart.length === 0 ? (
                        <div className="text-center py-20">
                            <svg className="w-24 h-24 mx-auto mb-4 text-gray-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z" />
                            </svg>
                            <p className="text-gray-500 font-mono">Your cart is empty</p>
                        </div>
                    ) : (
                        <>
                            <div className="space-y-6 mb-6">
                                {cart.map(item => (
                                    <div key={item.id} className="flex gap-4 p-4 bg-[var(--surface)] rounded-xl border border-[var(--border)]">
                                        <img src={item.image} alt={item.name} className="w-24 h-24 object-cover rounded-lg" />
                                        <div className="flex-1">
                                            <h3 className="font-bold mb-1">{item.name}</h3>
                                            <p className="text-xs text-gray-400 font-mono mb-2">
                                                {formatUsd(item.price)} ({formatInr(usdToInr(item.price))}) each
                                            </p>
                                            <div className="flex items-center gap-2">
                                                <button onClick={() => updateQuantity(item.id, item.quantity - 1)} className="w-8 h-8 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] flex items-center justify-center">-</button>
                                                <span className="w-12 text-center font-mono">{item.quantity}</span>
                                                <button onClick={() => updateQuantity(item.id, item.quantity + 1)} className="w-8 h-8 rounded-lg border border-[var(--border)] hover:border-[var(--accent)] flex items-center justify-center">+</button>
                                            </div>
                                        </div>
                                        <div className="flex flex-col items-end justify-between">
                                            <button onClick={() => removeFromCart(item.id)} className="text-gray-500 hover:text-[var(--accent-2)]">
                                                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                                                </svg>
                                            </button>
                                            <div className="text-right">
                                                <div className="font-bold text-[var(--accent)]">{formatUsd(item.price * item.quantity)}</div>
                                                <div className="text-[11px] font-mono text-gray-500">{formatInr(usdToInr(item.price * item.quantity))}</div>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            {/* Promo / Discount Code */}
                            <div className="border-t border-[var(--border)] pt-5 mb-5">
                                <label className="block font-mono text-xs text-gray-500 mb-2">PROMO / DISCOUNT CODE</label>
                                {appliedDiscount ? (
                                    <div className="flex items-center justify-between p-3 rounded-xl bg-[var(--accent)]/10 border border-[var(--accent)]/40">
                                        <div>
                                            <span className="font-mono font-bold text-xs text-[var(--accent)]">{appliedDiscount.code}</span>
                                            <span className="text-xs text-gray-300 ml-2">({appliedDiscount.label})</span>
                                            {!discountEligible && (
                                                <p className="text-[11px] text-amber-400 font-mono mt-1">
                                                    Add ${(Number(appliedDiscount.min_order) - cartTotal).toFixed(2)} more to activate
                                                </p>
                                            )}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={removeDiscountCode}
                                            className="text-xs font-mono text-red-400 hover:underline"
                                        >
                                            REMOVE
                                        </button>
                                    </div>
                                ) : (
                                    <form onSubmit={handleApplyPromo} className="flex gap-2">
                                        <input
                                            type="text"
                                            value={promoInput}
                                            onChange={(e) => setPromoInput(e.target.value)}
                                            placeholder="Enter code (e.g. HEX20)"
                                            className="flex-1 bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3.5 py-2.5 text-xs font-mono uppercase outline-none focus:border-[var(--accent)]"
                                        />
                                        <button
                                            type="submit"
                                            disabled={applying}
                                            className="px-4 py-2.5 rounded-xl border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--primary)] font-mono text-xs font-bold transition-colors disabled:opacity-60"
                                        >
                                            {applying ? '...' : 'APPLY'}
                                        </button>
                                    </form>
                                )}
                                {discountError && (
                                    <p className="text-xs text-red-400 font-mono mt-2">{discountError}</p>
                                )}
                            </div>

                            <div className="border-t border-[var(--border)] pt-6 space-y-4">
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-500">Subtotal</span>
                                    <span className="font-mono">{formatUsd(cartTotal)}</span>
                                </div>
                                {appliedDiscount && discountEligible && discountAmount > 0 && (
                                    <div className="flex justify-between text-sm">
                                        <span className="text-[var(--accent)]">Discount ({appliedDiscount.code})</span>
                                        <span className="font-mono text-[var(--accent)]">-{formatUsd(discountAmount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between text-sm">
                                    <span className="text-gray-500">Shipping</span>
                                    <span className="font-mono text-[var(--accent)]">
                                        {appliedDiscount?.discount_type === 'Shipping' && discountEligible ? 'FREE EXPRESS' : 'FREE'}
                                    </span>
                                </div>
                                <div className="flex justify-between items-baseline text-xl font-bold border-t border-[var(--border)] pt-4">
                                    <div>
                                        <span>Total</span>
                                        <p className="text-[11px] font-mono text-gray-500 font-normal">
                                            Charged in INR (1 USD = ₹{USD_TO_INR_RATE})
                                        </p>
                                    </div>
                                    <div className="text-right">
                                        <div className="text-[var(--accent)]">{formatUsd(finalTotal)}</div>
                                        <div className="text-sm font-mono text-gray-300">{formatInr(finalTotalInr)}</div>
                                    </div>
                                </div>
                                <button onClick={handleProceedCheckout} className="w-full btn-primary py-4 rounded-full font-bold font-mono text-sm">
                                    {user ? 'PROCEED TO CHECKOUT' : 'LOGIN TO CHECKOUT'}
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </div>
        </>
    );
};

export default CartSidebar;
