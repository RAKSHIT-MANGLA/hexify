import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, useParams, Link } from 'react-router-dom';
import {
    Package,
    ArrowLeft,
    CheckCircle,
    Clock,
    AlertTriangle,
    CreditCard,
    RefreshCw,
    ExternalLink,
    Search,
    MapPin,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { supabase } from '../lib/supabase';
import { formatInr, formatUsd, usdToInr } from '../lib/currency';

const orderStatusBadge = {
    Delivered: 'bg-[#00FFD1]/10 text-[#00FFD1] border-[#00FFD1]/30',
    Processing: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    Shipped: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    Cancelled: 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30',
};

const paymentStatusBadge = {
    paid: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    authorized: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    pending: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    failed: 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30',
    cancelled: 'bg-gray-500/10 text-gray-400 border-gray-500/30',
    refunded: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
};

const MyOrders = () => {
    const {
        user,
        orders,
        paymentSessions,
        refreshOrders,
        checkOrUpdatePaymentStatus,
    } = useStore();
    const { orderId } = useParams();
    const navigate = useNavigate();

    const [statusFilter, setStatusFilter] = useState('All');
    const [searchQuery, setSearchQuery] = useState('');
    const [checkingSessionId, setCheckingSessionId] = useState('');
    const [sessionNotice, setSessionNotice] = useState({ type: '', text: '' });
    const [normalizedItems, setNormalizedItems] = useState([]);

    useEffect(() => {
        if (!user) {
            navigate('/login?redirect=/orders');
        }
    }, [user, navigate]);

    const selectedOrder = useMemo(() => {
        if (!orderId) return null;
        return orders.find(
            o => String(o.dbId) === String(orderId) || String(o.id).toLowerCase() === String(orderId).toLowerCase()
        ) || null;
    }, [orders, orderId]);

    useEffect(() => {
        let active = true;
        const loadNormalizedItems = async () => {
            if (!selectedOrder?.dbId) {
                if (active) setNormalizedItems([]);
                return;
            }
            const { data } = await supabase
                .from('order_items')
                .select('*')
                .eq('order_id', selectedOrder.dbId)
                .order('id', { ascending: true });
            if (active && data) {
                setNormalizedItems(data);
            }
        };
        loadNormalizedItems();
        return () => { active = false; };
    }, [selectedOrder?.dbId]);

    if (!user) return null;

    const handleVerifySession = async (rzpOrderId) => {
        setCheckingSessionId(rzpOrderId);
        setSessionNotice({ type: '', text: '' });
        const res = await checkOrUpdatePaymentStatus({
            razorpay_order_id: rzpOrderId,
            statusIntent: 'check',
        });
        setCheckingSessionId('');

        if (res.success && res.status === 'paid' && res.order) {
            setSessionNotice({
                type: 'success',
                text: `Verified payment! Order #${res.order.id} has been confirmed.`,
            });
        } else if (res.success) {
            setSessionNotice({
                type: 'info',
                text: res.errorDescription || `Payment status from Razorpay: ${res.status}`,
            });
        } else {
            setSessionNotice({
                type: 'error',
                text: res.error || 'Could not reach payment verification endpoint.',
            });
        }
    };

    const unconfirmedAttempts = paymentSessions.filter(s => !s.order_id);

    const filteredOrders = orders.filter((o) => {
        const matchStatus = statusFilter === 'All' || o.status === statusFilter;
        const q = searchQuery.trim().toLowerCase();
        const matchSearch =
            !q ||
            String(o.id).toLowerCase().includes(q) ||
            String(o.razorpayPaymentId || '').toLowerCase().includes(q) ||
            String(o.razorpayOrderId || '').toLowerCase().includes(q) ||
            (o.items || []).some(item => (item.name || '').toLowerCase().includes(q));
        return matchStatus && matchSearch;
    });

    // ── Individual Order Details View ─────────────────────────────
    if (orderId) {
        if (!selectedOrder) {
            return (
                <div className="min-h-screen px-6 py-32">
                    <div className="max-w-3xl mx-auto text-center bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-12 space-y-4">
                        <Package className="w-14 h-14 text-gray-500 mx-auto" />
                        <h1 className="text-2xl font-black">Order Not Found</h1>
                        <p className="text-sm text-gray-400 font-mono">
                            We could not find order #{orderId} in your account history.
                        </p>
                        <Link to="/orders" className="inline-flex items-center gap-2 btn-primary px-6 py-3 rounded-full font-mono text-xs font-bold">
                            <ArrowLeft className="w-4 h-4" /> BACK TO MY ORDERS
                        </Link>
                    </div>
                </div>
            );
        }

        const displayItems = normalizedItems.length > 0
            ? normalizedItems.map(i => ({
                id: i.product_id || i.id,
                name: i.product_name,
                image: i.product_image,
                price: Number(i.unit_price),
                priceInr: Number(i.unit_price_inr),
                quantity: i.quantity,
                lineTotal: Number(i.line_total),
                lineTotalInr: Number(i.line_total_inr),
            }))
            : (selectedOrder.items || []).map(i => ({
                id: i.id,
                name: i.name,
                image: i.image,
                price: Number(i.price || 0),
                priceInr: usdToInr(i.price || 0, selectedOrder.exchangeRate),
                quantity: Number(i.quantity || 1),
                lineTotal: Number(i.price || 0) * Number(i.quantity || 1),
                lineTotalInr: usdToInr(Number(i.price || 0) * Number(i.quantity || 1), selectedOrder.exchangeRate),
            }));

        return (
            <div className="min-h-screen px-6 py-32">
                <div className="max-w-4xl mx-auto space-y-6">
                    <div className="flex items-center justify-between gap-4">
                        <Link
                            to="/orders"
                            className="inline-flex items-center gap-2 text-xs font-mono text-gray-400 hover:text-[var(--accent)] transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4" /> BACK TO MY ORDERS
                        </Link>
                        <button
                            onClick={refreshOrders}
                            className="inline-flex items-center gap-1.5 text-xs font-mono text-gray-400 hover:text-white border border-[var(--border)] px-3 py-1.5 rounded-xl"
                        >
                            <RefreshCw className="w-3.5 h-3.5" /> REFRESH
                        </button>
                    </div>

                    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 sm:p-8 space-y-6">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border)] pb-6">
                            <div>
                                <p className="font-mono text-xs text-gray-500">ORDER RECEIPT</p>
                                <h1 className="text-3xl font-black mt-1">#{selectedOrder.id}</h1>
                                <p className="font-mono text-xs text-gray-400 mt-1">
                                    Placed on {new Date(selectedOrder.date).toLocaleString('en-IN', {
                                        dateStyle: 'medium', timeStyle: 'short',
                                    })}
                                </p>
                            </div>
                            <div className="flex flex-wrap gap-2">
                                <span className={`font-mono text-xs font-bold px-3.5 py-1.5 rounded-full border uppercase ${paymentStatusBadge[selectedOrder.paymentStatus] || paymentStatusBadge.pending}`}>
                                    Payment: {selectedOrder.paymentStatus}
                                </span>
                                <span className={`font-mono text-xs font-bold px-3.5 py-1.5 rounded-full border uppercase ${orderStatusBadge[selectedOrder.status] || 'bg-white/5 text-gray-300 border-white/10'}`}>
                                    Order: {selectedOrder.status}
                                </span>
                            </div>
                        </div>

                        <div className="grid md:grid-cols-2 gap-6">
                            {/* Payment Details */}
                            <div className="p-5 rounded-2xl bg-[var(--primary)] border border-[var(--border)] space-y-3 text-xs font-mono">
                                <p className="text-gray-500 font-bold uppercase flex items-center gap-1.5">
                                    <CreditCard className="w-3.5 h-3.5 text-[var(--accent)]" /> Payment Transaction
                                </p>
                                <div className="space-y-2">
                                    <div className="flex justify-between gap-2">
                                        <span className="text-gray-500">Gateway</span>
                                        <span className="text-white uppercase font-bold">{selectedOrder.paymentGateway}</span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-gray-500">Razorpay Order ID</span>
                                        <span className="text-gray-200 break-all text-right">
                                            {selectedOrder.razorpayOrderId || 'Legacy (Pre-Gateway)'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-gray-500">Payment ID</span>
                                        <span className="text-[var(--accent)] break-all text-right">
                                            {selectedOrder.razorpayPaymentId || '—'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between gap-2">
                                        <span className="text-gray-500">Method</span>
                                        <span className="text-white uppercase">{selectedOrder.paymentMethod || '—'}</span>
                                    </div>
                                    {selectedOrder.paidAt && (
                                        <div className="flex justify-between gap-2">
                                            <span className="text-gray-500">Verified At</span>
                                            <span className="text-gray-300">
                                                {new Date(selectedOrder.paidAt).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                            </span>
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Delivery Details */}
                            <div className="p-5 rounded-2xl bg-[var(--primary)] border border-[var(--border)] space-y-3 text-xs">
                                <p className="font-mono text-gray-500 font-bold uppercase flex items-center gap-1.5">
                                    <MapPin className="w-3.5 h-3.5 text-[var(--accent)]" /> Delivery Address
                                </p>
                                <div className="space-y-1">
                                    <p className="font-bold text-sm text-white">{selectedOrder.customerInfo.name}</p>
                                    <p className="font-mono text-gray-400">{selectedOrder.customerInfo.email}</p>
                                    <p className="font-mono text-gray-400">{selectedOrder.customerInfo.phone}</p>
                                    <p className="text-gray-300 pt-1 leading-relaxed">{selectedOrder.customerInfo.address || '—'}</p>
                                </div>
                            </div>
                        </div>

                        {/* Purchased Items */}
                        <div className="p-5 rounded-2xl bg-[var(--primary)] border border-[var(--border)] space-y-4">
                            <p className="font-mono text-xs text-gray-500 font-bold uppercase">Items Purchased ({displayItems.length})</p>
                            <div className="divide-y divide-[var(--border)]">
                                {displayItems.map((item, idx) => (
                                    <div key={item.id ?? idx} className="py-3 flex items-center justify-between gap-4">
                                        <div className="flex items-center gap-3 min-w-0">
                                            {item.image && (
                                                <img src={item.image} alt={item.name} className="w-12 h-12 rounded-xl object-cover flex-shrink-0 border border-[var(--border)]" />
                                            )}
                                            <div className="min-w-0">
                                                <p className="font-bold text-sm truncate">{item.name}</p>
                                                <p className="text-xs font-mono text-gray-500">
                                                    {formatUsd(item.price)} ({formatInr(item.priceInr)}) × {item.quantity}
                                                </p>
                                            </div>
                                        </div>
                                        <div className="text-right font-mono flex-shrink-0">
                                            <p className="font-bold text-sm text-white">{formatUsd(item.lineTotal)}</p>
                                            <p className="text-xs text-gray-400">{formatInr(item.lineTotalInr)}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>

                            <div className="border-t border-[var(--border)] pt-4 space-y-2 text-xs font-mono">
                                <div className="flex justify-between text-gray-400">
                                    <span>Subtotal</span>
                                    <span>{formatUsd(selectedOrder.subtotal)}</span>
                                </div>
                                {selectedOrder.discountCode && (
                                    <div className="flex justify-between text-emerald-400">
                                        <span>Promo Discount ({selectedOrder.discountCode})</span>
                                        <span>-{formatUsd(selectedOrder.discountAmount)}</span>
                                    </div>
                                )}
                                <div className="flex justify-between text-base font-black text-white pt-2 border-t border-[var(--border)]">
                                    <span>Total Paid ({selectedOrder.currency})</span>
                                    <span className="text-[var(--accent)]">
                                        {formatInr(selectedOrder.amountInr)} ({formatUsd(selectedOrder.total)})
                                    </span>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    // ── Orders List View ──────────────────────────────────────────
    return (
        <div className="min-h-screen px-6 py-32">
            <div className="max-w-5xl mx-auto space-y-8">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                    <div>
                        <p className="font-mono text-xs text-[var(--accent)] uppercase tracking-widest mb-1">
                            ACCOUNT ORDER HISTORY
                        </p>
                        <h1 className="text-4xl md:text-5xl font-black">
                            MY <span className="text-[var(--accent)]">ORDERS</span>
                        </h1>
                        <p className="text-sm text-gray-400 mt-1">
                            Verified orders, Razorpay payment receipts, and live fulfillment status.
                        </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                        <div className="relative">
                            <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Search order or payment ID..."
                                className="bg-[var(--surface)] border border-[var(--border)] rounded-xl pl-9 pr-3 py-2 text-xs font-mono outline-none focus:border-[var(--accent)] w-52"
                            />
                        </div>
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value)}
                            className="bg-[var(--surface)] border border-[var(--border)] rounded-xl px-3 py-2 text-xs font-mono outline-none focus:border-[var(--accent)]"
                        >
                            {['All', 'Processing', 'Shipped', 'Delivered', 'Cancelled'].map(s => (
                                <option key={s} value={s}>{s.toUpperCase()}</option>
                            ))}
                        </select>
                        <button
                            onClick={refreshOrders}
                            className="p-2 rounded-xl bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)] text-gray-300"
                            title="Refresh orders"
                        >
                            <RefreshCw className="w-4 h-4" />
                        </button>
                    </div>
                </div>

                {sessionNotice.text && (
                    <div className={`p-4 rounded-2xl border text-xs font-mono flex items-center gap-2 ${
                        sessionNotice.type === 'success'
                            ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-400'
                            : sessionNotice.type === 'error'
                                ? 'bg-[#FF3366]/10 border-[#FF3366]/30 text-[#FF3366]'
                                : 'bg-amber-500/10 border-amber-500/30 text-amber-300'
                    }`}>
                        {sessionNotice.type === 'success' ? <CheckCircle className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                        <span>{sessionNotice.text}</span>
                    </div>
                )}

                {/* Confirmed Orders List */}
                <div className="space-y-4">
                    {filteredOrders.length === 0 ? (
                        <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-14 text-center space-y-4">
                            <Package className="w-16 h-16 text-gray-600 mx-auto" />
                            <h2 className="text-xl font-bold">
                                {orders.length === 0 ? 'No confirmed orders yet' : 'No orders match your filter'}
                            </h2>
                            <p className="text-sm text-gray-500 font-mono">
                                {orders.length === 0
                                    ? 'Add gear to your cart and complete Razorpay checkout to see your orders here.'
                                    : 'Try clearing your search or status filter.'}
                            </p>
                            {orders.length === 0 && (
                                <button onClick={() => navigate('/products')} className="btn-primary px-8 py-3 rounded-full font-mono text-xs font-bold">
                                    BROWSE PRODUCTS
                                </button>
                            )}
                        </div>
                    ) : (
                        filteredOrders.map(order => (
                            <div
                                key={order.id}
                                className="bg-[var(--surface)] border border-[var(--border)] hover:border-[var(--accent)]/50 rounded-3xl p-6 transition-all space-y-4"
                            >
                                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-[var(--border)]">
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2.5">
                                            <span className="font-mono font-black text-base text-[var(--accent)]">#{order.id}</span>
                                            <span className={`font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${paymentStatusBadge[order.paymentStatus] || paymentStatusBadge.pending}`}>
                                                Payment: {order.paymentStatus}
                                            </span>
                                            <span className={`font-mono text-[11px] font-bold px-2.5 py-0.5 rounded-full border uppercase ${orderStatusBadge[order.status] || 'bg-white/5 text-gray-300 border-white/10'}`}>
                                                {order.status}
                                            </span>
                                        </div>
                                        <p className="text-xs font-mono text-gray-500">
                                            {new Date(order.date).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}
                                            {order.paymentMethod ? ` · Paid via ${order.paymentMethod.toUpperCase()}` : ''}
                                        </p>
                                    </div>

                                    <div className="text-right font-mono">
                                        <p className="text-lg font-black text-white">{formatInr(order.amountInr)}</p>
                                        <p className="text-xs text-gray-400">{formatUsd(order.total)} USD</p>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    {(order.items || []).map((item, idx) => (
                                        <div key={item.id ?? idx} className="flex items-center justify-between text-sm">
                                            <span className="text-gray-300">{item.name} × {item.quantity}</span>
                                            <span className="font-mono text-gray-400">
                                                {formatUsd(Number(item.price || 0) * Number(item.quantity || 1))}
                                            </span>
                                        </div>
                                    ))}
                                </div>

                                <div className="pt-3 border-t border-[var(--border)] flex flex-wrap items-center justify-between gap-3 text-xs font-mono">
                                    <div className="text-gray-500 truncate max-w-md">
                                        {order.razorpayPaymentId
                                            ? `Payment Ref: ${order.razorpayPaymentId}`
                                            : `Gateway: ${order.paymentGateway}`}
                                    </div>
                                    <Link
                                        to={`/orders/${order.dbId}`}
                                        className="inline-flex items-center gap-1.5 text-[var(--accent)] hover:underline font-bold"
                                    >
                                        <span>VIEW DETAILS</span>
                                        <ExternalLink className="w-3.5 h-3.5" />
                                    </Link>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Unconfirmed Payment Sessions (Failed / Cancelled / Pending Verification) */}
                {unconfirmedAttempts.length > 0 && (
                    <div className="bg-[var(--surface)] border border-[var(--border)] rounded-3xl p-6 space-y-4">
                        <div>
                            <h2 className="font-mono text-xs font-bold text-gray-400 uppercase tracking-widest flex items-center gap-2">
                                <Clock className="w-4 h-4 text-amber-400" />
                                Unconfirmed / Failed Payment Attempts
                            </h2>
                            <p className="text-xs text-gray-500 mt-1">
                                Only verified paid transactions create confirmed orders. Check status below if a payment was interrupted.
                            </p>
                        </div>

                        <div className="space-y-3">
                            {unconfirmedAttempts.map(sess => (
                                <div key={sess.id} className="p-4 rounded-2xl bg-[var(--primary)] border border-[var(--border)] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs font-mono">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-2">
                                            <span className="text-white font-bold">{sess.razorpay_order_id}</span>
                                            <span className={`px-2 py-0.5 rounded-full border uppercase text-[10px] font-bold ${paymentStatusBadge[sess.status] || paymentStatusBadge.pending}`}>
                                                {sess.status}
                                            </span>
                                        </div>
                                        <p className="text-gray-400">
                                            {formatInr(sess.amount_inr)} ({formatUsd(sess.total_usd)}) · {new Date(sess.created_at).toLocaleString('en-IN', { dateStyle: 'short', timeStyle: 'short' })}
                                        </p>
                                        {sess.error_description && (
                                            <p className="text-[#FF3366]">{sess.error_description}</p>
                                        )}
                                    </div>
                                    <button
                                        onClick={() => handleVerifySession(sess.razorpay_order_id)}
                                        disabled={checkingSessionId === sess.razorpay_order_id}
                                        className="px-4 py-2 rounded-xl border border-[var(--accent)] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-black font-bold transition-colors disabled:opacity-50 whitespace-nowrap"
                                    >
                                        {checkingSessionId === sess.razorpay_order_id ? 'CHECKING...' : 'VERIFY STATUS'}
                                    </button>
                                </div>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default MyOrders;
