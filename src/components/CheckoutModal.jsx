import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
    CheckCircle,
    XCircle,
    Loader2,
    ShieldCheck,
    CreditCard,
    Smartphone,
    Landmark,
    AlertTriangle,
    RefreshCw,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { loadRazorpayCheckout } from '../lib/razorpay';
import { formatInr, formatUsd, usdToInr, USD_TO_INR_RATE } from '../lib/currency';

const INITIAL_FORM = {
    fullName: '',
    email: '',
    phone: '',
    address: '',
    city: '',
    state: '',
    zipCode: '',
    country: 'India',
};

const CheckoutModal = () => {
    const navigate = useNavigate();
    const {
        isCheckoutOpen,
        setIsCheckoutOpen,
        setIsCartOpen,
        user,
        cart,
        cartTotal,
        appliedDiscount,
        discountError,
        discountEligible,
        discountAmount,
        finalTotal,
        finalTotalInr,
        applyDiscountCode,
        removeDiscountCode,
        createPaymentOrder,
        verifyRazorpayPayment,
        checkOrUpdatePaymentStatus,
        getPendingRpOrder,
    } = useStore();

    const [step, setStep] = useState(1);
    const [formData, setFormData] = useState(INITIAL_FORM);
    const [promoInput, setPromoInput] = useState('');
    const [applyingPromo, setApplyingPromo] = useState(false);

    // Phase state machine:
    // 'form' | 'creating_order' | 'gateway_open' | 'verifying' | 'confirmed' | 'failed' | 'cancelled' | 'network_interrupted'
    const [paymentPhase, setPaymentPhase] = useState('form');
    const [statusMessage, setStatusMessage] = useState('');
    const [statusCode, setStatusCode] = useState('');
    const [activeRpOrderId, setActiveRpOrderId] = useState('');
    const [lastVerifyPayload, setLastVerifyPayload] = useState(null);
    const [confirmedOrder, setConfirmedOrder] = useState(null);

    useEffect(() => {
        if (isCheckoutOpen && user) {
            setFormData(prev => ({
                ...prev,
                fullName: prev.fullName || user.name || '',
                email: prev.email || user.email || '',
            }));
        }
    }, [isCheckoutOpen, user]);

    // Detect if a previous Razorpay session from this browser was interrupted mid-flight
    const pendingInterruptedOrderId = isCheckoutOpen ? getPendingRpOrder() : '';

    if (!isCheckoutOpen) return null;

    const resetModalState = () => {
        setPaymentPhase('form');
        setStatusMessage('');
        setStatusCode('');
        setActiveRpOrderId('');
        setLastVerifyPayload(null);
        setConfirmedOrder(null);
        setStep(1);
    };

    const handleClose = () => {
        if (paymentPhase === 'verifying' || paymentPhase === 'creating_order') return;
        setIsCheckoutOpen(false);
        if (paymentPhase === 'confirmed') {
            setIsCartOpen(false);
            setFormData(INITIAL_FORM);
        }
        resetModalState();
    };

    const handleInputChange = (e) => {
        setFormData(prev => ({ ...prev, [e.target.name]: e.target.value }));
    };

    const handleApplyPromo = async () => {
        setApplyingPromo(true);
        const res = await applyDiscountCode(promoInput);
        setApplyingPromo(false);
        if (res.success) setPromoInput('');
    };

    const handleLoginRedirect = () => {
        setIsCheckoutOpen(false);
        setIsCartOpen(false);
        navigate('/login?redirect=/&checkout=1');
    };

    const runBackendVerification = async (verifyArgs) => {
        setPaymentPhase('verifying');
        setStatusMessage('Verifying Razorpay signature and payment capture with server...');
        setStatusCode('');
        setLastVerifyPayload(verifyArgs);

        const res = await verifyRazorpayPayment(verifyArgs);
        if (res.success && res.verified && res.order) {
            setConfirmedOrder(res.order);
            setPaymentPhase('confirmed');
            return;
        }

        if (res.isNetwork) {
            setPaymentPhase('network_interrupted');
            setStatusCode(res.code || 'NETWORK_ERROR');
            setStatusMessage(res.error);
            return;
        }

        setPaymentPhase('failed');
        setStatusCode(res.code || 'VERIFICATION_FAILED');
        setStatusMessage(res.error || 'Payment verification failed on server.');
    };

    const handleRecoverOrCheckStatus = async (orderIdOverride = '') => {
        const targetId = orderIdOverride || activeRpOrderId || pendingInterruptedOrderId;
        if (!targetId) return;

        setPaymentPhase('verifying');
        setStatusMessage('Checking payment status directly with Razorpay servers...');
        const res = await checkOrUpdatePaymentStatus({
            razorpay_order_id: targetId,
            statusIntent: 'check',
        });

        if (res.success && res.status === 'paid' && res.order) {
            setConfirmedOrder(res.order);
            setPaymentPhase('confirmed');
            return;
        }

        if (res.isNetwork) {
            setPaymentPhase('network_interrupted');
            setStatusCode(res.code || 'NETWORK_ERROR');
            setStatusMessage(res.error);
            return;
        }

        if (res.status === 'failed') {
            setPaymentPhase('failed');
            setStatusCode(res.errorCode || 'PAYMENT_FAILED');
            setStatusMessage(res.errorDescription || 'The payment failed at the gateway.');
            return;
        }

        setPaymentPhase('cancelled');
        setStatusCode('PAYMENT_INCOMPLETE');
        setStatusMessage('No completed payment was found for this order. You can retry payment anytime.');
    };

    const handlePayNow = async () => {
        setStatusMessage('');
        setStatusCode('');

        if (cart.length === 0) {
            setPaymentPhase('failed');
            setStatusMessage('Your cart is empty.');
            return;
        }

        setPaymentPhase('creating_order');

        let RazorpayConstructor;
        try {
            RazorpayConstructor = await loadRazorpayCheckout();
        } catch (sdkErr) {
            setPaymentPhase('failed');
            setStatusCode('SDK_LOAD_ERROR');
            setStatusMessage(sdkErr.message || 'Unable to load Razorpay Checkout SDK.');
            return;
        }

        const shippingPayload = {
            fullName: formData.fullName.trim(),
            email: formData.email.trim(),
            phone: formData.phone.trim(),
            address: formData.address.trim(),
            city: formData.city.trim(),
            state: formData.state.trim(),
            zipCode: formData.zipCode.trim(),
            country: formData.country.trim(),
        };

        const createRes = await createPaymentOrder(shippingPayload);
        if (!createRes.success || !createRes.paymentOrder) {
            setPaymentPhase(createRes.isNetwork ? 'network_interrupted' : 'failed');
            setStatusCode(createRes.code || 'ORDER_CREATE_ERROR');
            setStatusMessage(createRes.error || 'Failed to create Razorpay payment order.');
            return;
        }

        const po = createRes.paymentOrder;
        const rzpKey = po.keyId || import.meta.env.VITE_RAZORPAY_KEY_ID || '';
        if (!rzpKey) {
            setPaymentPhase('failed');
            setStatusCode('MISSING_KEY_ID');
            setStatusMessage('Razorpay Key ID is missing. Configure RAZORPAY_KEY_ID in Supabase secrets.');
            return;
        }

        setActiveRpOrderId(po.razorpayOrderId);
        setPaymentPhase('gateway_open');

        let handledOutcome = false;

        const rzp = new RazorpayConstructor({
            key: rzpKey,
            amount: po.amount,
            currency: po.currency || 'INR',
            name: 'HEXIFY',
            description: `Order Receipt ${po.receipt} (${formatUsd(po.totalUsd)})`,
            order_id: po.razorpayOrderId,
            prefill: {
                name: shippingPayload.fullName,
                email: shippingPayload.email,
                contact: shippingPayload.phone,
            },
            notes: {
                receipt: po.receipt,
                usd_total: String(po.totalUsd),
            },
            theme: {
                color: '#00FFD1',
            },
            handler: async (response) => {
                handledOutcome = true;
                await runBackendVerification({
                    razorpay_order_id: response.razorpay_order_id,
                    razorpay_payment_id: response.razorpay_payment_id,
                    razorpay_signature: response.razorpay_signature,
                });
            },
            modal: {
                ondismiss: async () => {
                    if (handledOutcome) return;
                    handledOutcome = true;
                    setPaymentPhase('verifying');
                    setStatusMessage('Checking final payment status with Razorpay...');
                    const statusRes = await checkOrUpdatePaymentStatus({
                        razorpay_order_id: po.razorpayOrderId,
                        statusIntent: 'cancelled',
                    });
                    if (statusRes.success && statusRes.status === 'paid' && statusRes.order) {
                        setConfirmedOrder(statusRes.order);
                        setPaymentPhase('confirmed');
                        return;
                    }
                    setPaymentPhase('cancelled');
                    setStatusCode('CHECKOUT_CANCELLED');
                    setStatusMessage('You closed the payment window before completing payment.');
                },
            },
        });

        rzp.on('payment.failed', async (failureResp) => {
            if (handledOutcome) return;
            handledOutcome = true;
            const errInfo = failureResp?.error || {};
            const failedOrderId = errInfo?.metadata?.order_id || po.razorpayOrderId;
            const failedPayId = errInfo?.metadata?.payment_id || '';
            const errCode = errInfo.code || 'PAYMENT_FAILED';
            const errDesc = errInfo.description || 'Your payment was declined by the bank or gateway.';

            await checkOrUpdatePaymentStatus({
                razorpay_order_id: failedOrderId,
                statusIntent: 'failed',
                errorCode: errCode,
                errorDescription: errDesc,
                razorpayPaymentId: failedPayId,
            });

            setPaymentPhase('failed');
            setStatusCode(errCode);
            setStatusMessage(errDesc);
        });

        rzp.open();
    };

    const handleStepSubmit = async (e) => {
        e.preventDefault();
        setStatusMessage('');
        if (step === 1) {
            setStep(2);
            return;
        }
        await handlePayNow();
    };

    // Unauthenticated guard
    if (!user) {
        return (
            <>
                <div className="fixed inset-0 modal-backdrop z-[60]" onClick={handleClose}></div>
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                    <div className="relative bg-[var(--primary)] border border-[var(--border)] rounded-3xl max-w-md w-full p-8 text-center space-y-5">
                        <ShieldCheck className="w-14 h-14 text-[var(--accent)] mx-auto" />
                        <h2 className="text-2xl font-black">SIGN IN REQUIRED</h2>
                        <p className="text-sm text-gray-400">
                            Please sign in to proceed with verified Razorpay checkout and save this order to your My Orders history.
                        </p>
                        <div className="flex gap-3 pt-2">
                            <button onClick={handleClose} className="flex-1 btn-outline py-3 rounded-full font-mono text-xs">
                                CANCEL
                            </button>
                            <button onClick={handleLoginRedirect} className="flex-1 btn-primary py-3 rounded-full font-mono text-xs font-bold">
                                LOGIN / SIGN UP
                            </button>
                        </div>
                    </div>
                </div>
            </>
        );
    }

    // Confirmed Order Screen
    if (paymentPhase === 'confirmed' && confirmedOrder) {
        return (
            <>
                <div className="fixed inset-0 modal-backdrop z-[60]" onClick={handleClose}></div>
                <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                    <div className="relative bg-[var(--primary)] border-2 border-[var(--accent)] rounded-3xl p-8 max-w-xl w-full max-h-[90vh] overflow-y-auto hide-scrollbar">
                        <div className="text-center mb-6">
                            <CheckCircle className="w-16 h-16 text-[var(--accent)] mx-auto mb-3" />
                            <h2 className="text-3xl font-black">ORDER CONFIRMED!</h2>
                            <p className="text-sm text-gray-400 mt-1">
                                Payment verified cryptographically and saved to your order history.
                            </p>
                        </div>

                        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-5 space-y-3 text-xs font-mono mb-6">
                            <div className="flex justify-between">
                                <span className="text-gray-500">ORDER ID</span>
                                <span className="font-bold text-white">#{confirmedOrder.id}</span>
                            </div>
                            <div className="flex justify-between">
                                <span className="text-gray-500">PAYMENT STATUS</span>
                                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 border border-emerald-500/30 font-bold uppercase">
                                    {confirmedOrder.paymentStatus || 'PAID'}
                                </span>
                            </div>
                            {confirmedOrder.razorpayOrderId && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">RAZORPAY ORDER ID</span>
                                    <span className="text-gray-200">{confirmedOrder.razorpayOrderId}</span>
                                </div>
                            )}
                            {confirmedOrder.razorpayPaymentId && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">PAYMENT ID</span>
                                    <span className="text-[var(--accent)]">{confirmedOrder.razorpayPaymentId}</span>
                                </div>
                            )}
                            {confirmedOrder.paymentMethod && (
                                <div className="flex justify-between">
                                    <span className="text-gray-500">PAYMENT METHOD</span>
                                    <span className="uppercase text-white">{confirmedOrder.paymentMethod}</span>
                                </div>
                            )}
                            <div className="flex justify-between border-t border-[var(--border)] pt-3">
                                <span className="text-gray-400">AMOUNT PAID</span>
                                <span className="font-black text-sm text-[var(--accent)]">
                                    {formatInr(confirmedOrder.amountInr)} ({formatUsd(confirmedOrder.total)})
                                </span>
                            </div>
                        </div>

                        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-4 space-y-2 mb-6">
                            <p className="font-mono text-[11px] text-gray-500 uppercase">Items Purchased</p>
                            {confirmedOrder.items.map((item, idx) => (
                                <div key={item.id ?? idx} className="flex justify-between text-xs">
                                    <span className="text-gray-200">{item.name} × {item.quantity}</span>
                                    <span className="font-mono text-gray-300">
                                        {formatUsd(Number(item.price) * Number(item.quantity))}
                                    </span>
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-col sm:flex-row gap-3">
                            <button
                                onClick={() => {
                                    const dbOrderId = confirmedOrder.dbId;
                                    handleClose();
                                    navigate(dbOrderId ? `/orders/${dbOrderId}` : '/orders');
                                }}
                                className="flex-1 btn-primary py-3.5 rounded-full font-mono text-xs font-bold"
                            >
                                VIEW ORDER IN MY ORDERS
                            </button>
                            <button
                                onClick={handleClose}
                                className="btn-outline px-6 py-3.5 rounded-full font-mono text-xs"
                            >
                                CONTINUE SHOPPING
                            </button>
                        </div>
                    </div>
                </div>
            </>
        );
    }

    return (
        <>
            <div className="fixed inset-0 modal-backdrop z-[60]" onClick={handleClose}></div>
            <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
                <div className="relative bg-[var(--primary)] border border-[var(--border)] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto hide-scrollbar p-6 sm:p-8">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h2 className="text-2xl font-black">SECURE CHECKOUT</h2>
                            <p className="text-xs font-mono text-gray-500 mt-0.5">
                                Verified backend pricing & Razorpay (INR) checkout
                            </p>
                        </div>
                        <button
                            onClick={handleClose}
                            disabled={paymentPhase === 'verifying' || paymentPhase === 'creating_order'}
                            className="w-10 h-10 rounded-full border border-[var(--border)] hover:border-[var(--accent)] transition-colors flex items-center justify-center disabled:opacity-40"
                        >
                            <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                            </svg>
                        </button>
                    </div>

                    {/* Stepper */}
                    <div className="flex items-center justify-between mb-6">
                        {[
                            { num: 1, label: 'Delivery' },
                            { num: 2, label: 'Review & Pay' },
                        ].map((s, idx) => (
                            <React.Fragment key={s.num}>
                                <div className="flex items-center gap-2.5">
                                    <div className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm ${step >= s.num ? 'bg-[var(--accent)] text-[var(--primary)]' : 'bg-[var(--surface)] border border-[var(--border)]'}`}>
                                        {s.num}
                                    </div>
                                    <span className={`font-mono text-xs ${step >= s.num ? 'text-white font-bold' : 'text-gray-500'}`}>
                                        {s.label}
                                    </span>
                                </div>
                                {idx === 0 && <div className={`flex-1 h-1 mx-4 rounded ${step > 1 ? 'bg-[var(--accent)]' : 'bg-[var(--surface)]'}`} />}
                            </React.Fragment>
                        ))}
                    </div>

                    {/* Recoverable Interrupted Session Banner */}
                    {paymentPhase === 'form' && pendingInterruptedOrderId && (
                        <div className="mb-5 p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5 text-xs font-mono text-amber-300">
                                <AlertTriangle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                                <span>
                                    Previous payment attempt <strong className="text-white">{pendingInterruptedOrderId}</strong> did not finish confirmation in browser.
                                </span>
                            </div>
                            <button
                                type="button"
                                onClick={() => handleRecoverOrCheckStatus(pendingInterruptedOrderId)}
                                className="px-3.5 py-2 rounded-xl bg-amber-500 text-black font-mono text-xs font-bold whitespace-nowrap hover:bg-amber-400"
                            >
                                CHECK STATUS
                            </button>
                        </div>
                    )}

                    {/* Processing / Loading Overlay State */}
                    {(paymentPhase === 'creating_order' || paymentPhase === 'gateway_open' || paymentPhase === 'verifying') && (
                        <div className="py-12 text-center space-y-4">
                            <Loader2 className="w-12 h-12 text-[var(--accent)] animate-spin mx-auto" />
                            <h3 className="text-xl font-black">
                                {paymentPhase === 'creating_order'
                                    ? 'PREPARING PAYMENT ORDER...'
                                    : paymentPhase === 'gateway_open'
                                        ? 'RAZORPAY CHECKOUT OPEN'
                                        : 'VERIFYING PAYMENT...'}
                            </h3>
                            <p className="text-sm text-gray-400 max-w-md mx-auto">
                                {statusMessage || 'Calculating authoritative prices on the server and contacting Razorpay.'}
                            </p>
                            {paymentPhase === 'gateway_open' && activeRpOrderId && (
                                <p className="text-xs font-mono text-gray-500">Order Ref: {activeRpOrderId}</p>
                            )}
                        </div>
                    )}

                    {/* Failure / Cancelled / Interrupted Screen */}
                    {(paymentPhase === 'failed' || paymentPhase === 'cancelled' || paymentPhase === 'network_interrupted') && (
                        <div className="py-6 space-y-5">
                            <div className={`p-6 rounded-2xl border text-center space-y-3 ${
                                paymentPhase === 'failed'
                                    ? 'bg-[#FF3366]/10 border-[#FF3366]/40'
                                    : 'bg-amber-500/10 border-amber-500/40'
                            }`}>
                                {paymentPhase === 'failed' ? (
                                    <XCircle className="w-12 h-12 text-[#FF3366] mx-auto" />
                                ) : (
                                    <AlertTriangle className="w-12 h-12 text-amber-400 mx-auto" />
                                )}
                                <h3 className="text-xl font-black">
                                    {paymentPhase === 'failed'
                                        ? 'PAYMENT FAILED'
                                        : paymentPhase === 'network_interrupted'
                                            ? 'CONNECTION INTERRUPTED'
                                            : 'PAYMENT CANCELLED'}
                                </h3>
                                <p className="text-sm text-gray-300">{statusMessage}</p>
                                {statusCode && (
                                    <p className="text-xs font-mono text-gray-400">Error Code: {statusCode}</p>
                                )}
                                <p className="text-xs font-mono text-gray-400">
                                    Your order has NOT been confirmed until payment is verified.
                                </p>
                            </div>

                            <div className="flex flex-wrap gap-3">
                                {paymentPhase === 'network_interrupted' && lastVerifyPayload && (
                                    <button
                                        type="button"
                                        onClick={() => runBackendVerification(lastVerifyPayload)}
                                        className="flex-1 btn-primary py-3.5 rounded-full font-mono text-xs font-bold flex items-center justify-center gap-2"
                                    >
                                        <RefreshCw className="w-4 h-4" /> RETRY VERIFICATION
                                    </button>
                                )}
                                {activeRpOrderId && (
                                    <button
                                        type="button"
                                        onClick={() => handleRecoverOrCheckStatus(activeRpOrderId)}
                                        className="flex-1 btn-outline py-3.5 rounded-full font-mono text-xs font-bold"
                                    >
                                        CHECK RAZORPAY STATUS
                                    </button>
                                )}
                                <button
                                    type="button"
                                    onClick={() => {
                                        setPaymentPhase('form');
                                        setStatusMessage('');
                                    }}
                                    className="flex-1 btn-primary py-3.5 rounded-full font-mono text-xs font-bold"
                                >
                                    RETRY PAYMENT
                                </button>
                            </div>
                        </div>
                    )}

                    {/* Main Checkout Form */}
                    {paymentPhase === 'form' && (
                        <form onSubmit={handleStepSubmit}>
                            {step === 1 && (
                                <div className="space-y-4">
                                    <h3 className="text-lg font-bold">Delivery Details</h3>
                                    <input
                                        type="text"
                                        name="fullName"
                                        placeholder="Full Name"
                                        value={formData.fullName}
                                        onChange={handleInputChange}
                                        className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                        required
                                    />
                                    <div className="grid md:grid-cols-2 gap-4">
                                        <input
                                            type="email"
                                            name="email"
                                            placeholder="Email Address"
                                            value={formData.email}
                                            onChange={handleInputChange}
                                            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                            required
                                        />
                                        <input
                                            type="tel"
                                            name="phone"
                                            placeholder="Phone Number (e.g. +91 9876543210)"
                                            value={formData.phone}
                                            onChange={handleInputChange}
                                            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                            required
                                        />
                                    </div>
                                    <input
                                        type="text"
                                        name="address"
                                        placeholder="Street Address, House / Flat No."
                                        value={formData.address}
                                        onChange={handleInputChange}
                                        className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                        required
                                    />
                                    <div className="grid md:grid-cols-2 gap-4">
                                        <input
                                            type="text"
                                            name="city"
                                            placeholder="City"
                                            value={formData.city}
                                            onChange={handleInputChange}
                                            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                            required
                                        />
                                        <input
                                            type="text"
                                            name="state"
                                            placeholder="State"
                                            value={formData.state}
                                            onChange={handleInputChange}
                                            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                            required
                                        />
                                    </div>
                                    <div className="grid md:grid-cols-2 gap-4">
                                        <input
                                            type="text"
                                            name="zipCode"
                                            placeholder="PIN / ZIP Code"
                                            value={formData.zipCode}
                                            onChange={handleInputChange}
                                            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                            required
                                        />
                                        <input
                                            type="text"
                                            name="country"
                                            placeholder="Country"
                                            value={formData.country}
                                            onChange={handleInputChange}
                                            className="w-full bg-[var(--surface)] border border-[var(--border)] rounded-xl px-4 py-3 text-sm"
                                            required
                                        />
                                    </div>
                                </div>
                            )}

                            {step === 2 && (
                                <div className="space-y-5">
                                    {/* Delivery Recap */}
                                    <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] flex items-start justify-between gap-4">
                                        <div className="text-xs space-y-1">
                                            <p className="font-mono text-gray-500 uppercase">Delivering To</p>
                                            <p className="font-bold text-white text-sm">{formData.fullName} · {formData.phone}</p>
                                            <p className="text-gray-400">
                                                {formData.address}, {formData.city}, {formData.state} {formData.zipCode}, {formData.country}
                                            </p>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setStep(1)}
                                            className="text-xs font-mono text-[var(--accent)] hover:underline"
                                        >
                                            EDIT
                                        </button>
                                    </div>

                                    {/* Order Summary */}
                                    <div className="p-4 rounded-2xl bg-[var(--surface)] border border-[var(--border)] space-y-3">
                                        <h3 className="font-mono text-xs text-gray-400 uppercase">Order Summary</h3>
                                        <div className="space-y-2.5 max-h-44 overflow-y-auto pr-1">
                                            {cart.map(item => (
                                                <div key={item.id} className="flex items-center justify-between text-sm">
                                                    <div className="flex items-center gap-3 min-w-0">
                                                        <img src={item.image} alt={item.name} className="w-10 h-10 rounded-lg object-cover" />
                                                        <div className="min-w-0">
                                                            <p className="font-bold text-xs truncate">{item.name}</p>
                                                            <p className="text-[11px] font-mono text-gray-500">
                                                                {formatUsd(item.price)} ({formatInr(usdToInr(item.price))}) × {item.quantity}
                                                            </p>
                                                        </div>
                                                    </div>
                                                    <div className="text-right font-mono text-xs">
                                                        <p className="text-white font-bold">{formatUsd(item.price * item.quantity)}</p>
                                                        <p className="text-gray-500">{formatInr(usdToInr(item.price * item.quantity))}</p>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>

                                        {/* Discount Code Input */}
                                        <div className="border-t border-[var(--border)] pt-3 space-y-2.5">
                                            <div className="flex items-center justify-between">
                                                <span className="font-mono text-xs text-gray-400">PROMO CODE</span>
                                                {appliedDiscount && (
                                                    <button
                                                        type="button"
                                                        onClick={removeDiscountCode}
                                                        className="text-xs font-mono text-red-400 hover:underline"
                                                    >
                                                        REMOVE ({appliedDiscount.code})
                                                    </button>
                                                )}
                                            </div>
                                            {!appliedDiscount && (
                                                <div className="flex gap-2">
                                                    <input
                                                        type="text"
                                                        value={promoInput}
                                                        onChange={(e) => setPromoInput(e.target.value)}
                                                        placeholder="Enter promo code (e.g. HEX20)"
                                                        className="flex-1 bg-[var(--primary)] border border-[var(--border)] rounded-lg px-3 py-2 text-xs font-mono uppercase outline-none focus:border-[var(--accent)]"
                                                    />
                                                    <button
                                                        type="button"
                                                        onClick={handleApplyPromo}
                                                        disabled={applyingPromo}
                                                        className="px-4 py-2 rounded-lg border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-[var(--primary)] font-mono text-xs font-bold transition-colors disabled:opacity-60"
                                                    >
                                                        {applyingPromo ? '...' : 'APPLY'}
                                                    </button>
                                                </div>
                                            )}
                                            {discountError && <p className="text-xs text-red-400 font-mono">{discountError}</p>}
                                        </div>

                                        {/* Totals Breakdown */}
                                        <div className="border-t border-[var(--border)] pt-3 space-y-1.5 text-xs font-mono">
                                            <div className="flex justify-between text-gray-400">
                                                <span>Subtotal</span>
                                                <span>{formatUsd(cartTotal)}</span>
                                            </div>
                                            {appliedDiscount && discountEligible && discountAmount > 0 && (
                                                <div className="flex justify-between text-[var(--accent)]">
                                                    <span>Discount ({appliedDiscount.code})</span>
                                                    <span>-{formatUsd(discountAmount)}</span>
                                                </div>
                                            )}
                                            <div className="flex justify-between text-gray-400">
                                                <span>Shipping</span>
                                                <span className="text-[var(--accent)]">FREE</span>
                                            </div>
                                            <div className="flex justify-between items-baseline text-base font-black text-white pt-2 border-t border-[var(--border)]">
                                                <div>
                                                    <span>Payable Total</span>
                                                    <p className="text-[11px] font-normal text-gray-500">
                                                        Rate: 1 USD = ₹{USD_TO_INR_RATE}.00 · Verified on server
                                                    </p>
                                                </div>
                                                <div className="text-right">
                                                    <span className="text-[var(--accent)] block">{formatInr(finalTotalInr)}</span>
                                                    <span className="text-xs text-gray-400 font-normal">{formatUsd(finalTotal)} USD</span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {/* Razorpay Methods Banner */}
                                    <div className="p-4 rounded-2xl bg-[var(--accent)]/5 border border-[var(--accent)]/25 space-y-2">
                                        <div className="flex items-center justify-between">
                                            <span className="font-mono text-xs font-bold text-[var(--accent)] flex items-center gap-1.5">
                                                <ShieldCheck className="w-4 h-4" /> SECURED BY RAZORPAY
                                            </span>
                                            <span className="text-[11px] font-mono text-gray-400">256-BIT ENCRYPTED</span>
                                        </div>
                                        <div className="flex flex-wrap gap-3 text-[11px] font-mono text-gray-300 pt-1">
                                            <span className="inline-flex items-center gap-1"><Smartphone className="w-3.5 h-3.5 text-[var(--accent)]" /> UPI / QR</span>
                                            <span className="inline-flex items-center gap-1"><CreditCard className="w-3.5 h-3.5 text-[var(--accent)]" /> Debit & Credit Cards</span>
                                            <span className="inline-flex items-center gap-1"><Landmark className="w-3.5 h-3.5 text-[var(--accent)]" /> Net Banking & Wallets</span>
                                        </div>
                                    </div>
                                </div>
                            )}

                            <div className="flex gap-4 mt-7">
                                {step > 1 && (
                                    <button type="button" onClick={() => setStep(step - 1)} className="flex-1 btn-outline py-4 rounded-full font-mono text-sm">
                                        BACK
                                    </button>
                                )}
                                <button type="submit" disabled={cart.length === 0} className="flex-1 btn-primary py-4 rounded-full font-mono text-sm font-bold disabled:opacity-50">
                                    {step === 1 ? 'CONTINUE TO PAYMENT' : `PAY NOW · ${formatInr(finalTotalInr)}`}
                                </button>
                            </div>
                        </form>
                    )}
                </div>
            </div>
        </>
    );
};

export default CheckoutModal;
