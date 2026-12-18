import React, { useState, useEffect, useCallback } from 'react';
import { Search, Eye, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { formatInr, formatUsd } from '../../../lib/currency';

const STATUS_OPTIONS = ['All', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

const statusStyles = {
    Delivered: 'bg-[#00FFD1]/10 text-[#00FFD1] border-[#00FFD1]/30',
    Processing: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    Shipped: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    Cancelled: 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30',
};

const paymentBadgeStyles = {
    paid: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30',
    authorized: 'bg-blue-500/10 text-blue-400 border-blue-500/30',
    pending: 'bg-amber-500/10 text-amber-400 border-amber-500/30',
    failed: 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30',
    cancelled: 'bg-gray-500/10 text-gray-400 border-gray-500/30',
    refunded: 'bg-purple-500/10 text-purple-400 border-purple-500/30',
};

const OrdersView = ({ externalSearch = '', onDataChange }) => {
    const [ordersList, setOrdersList] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('All');
    const [selectedOrder, setSelectedOrder] = useState(null);

    const fetchOrders = useCallback(async () => {
        setErrorMsg('');
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            setErrorMsg(error.message);
            setLoading(false);
            return;
        }

        if (data) {
            setOrdersList(data.map(o => ({
                ...o,
                displayId: `#HX-${o.id}`,
                customer: o.customer_name || 'Guest',
                email: o.customer_email || '—',
                phone: o.customer_phone || '—',
                address: o.customer_address || '—',
                paymentStatus: o.payment_status || 'pending',
                amountInr: Number(o.amount_inr || 0),
                itemsSummary: Array.isArray(o.items)
                    ? o.items.map(i => `${i.name} (${i.quantity})`).join(', ')
                    : '',
                date: new Date(o.created_at).toLocaleDateString('en-IN', {
                    year: 'numeric', month: 'short', day: 'numeric'
                }),
            })));
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchOrders();

        const channel = supabase
            .channel('orders-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchOrders)
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [fetchOrders]);

    const activeQuery = (search || externalSearch).trim().toLowerCase();

    const filtered = ordersList.filter((o) => {
        const matchesStatus = statusFilter === 'All' || o.status === statusFilter;
        const matchesSearch =
            !activeQuery ||
            (o.displayId || '').toLowerCase().includes(activeQuery) ||
            (o.customer || '').toLowerCase().includes(activeQuery) ||
            (o.email || '').toLowerCase().includes(activeQuery) ||
            (o.razorpay_order_id || '').toLowerCase().includes(activeQuery) ||
            (o.razorpay_payment_id || '').toLowerCase().includes(activeQuery) ||
            (o.itemsSummary || '').toLowerCase().includes(activeQuery);
        return matchesStatus && matchesSearch;
    });

    const updateStatus = async (orderId, newStatus) => {
        setErrorMsg('');
        const { error } = await supabase
            .from('orders')
            .update({ status: newStatus })
            .eq('id', orderId);

        if (error) {
            setErrorMsg(error.message);
            return;
        }

        setOrdersList(prev =>
            prev.map(o => o.id === orderId ? { ...o, status: newStatus } : o)
        );
        if (selectedOrder?.id === orderId) {
            setSelectedOrder(prev => ({ ...prev, status: newStatus }));
        }
        onDataChange?.();
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                        Orders Management
                    </h2>
                    <p className="text-xs text-gray-400 font-mono mt-1">
                        Track Razorpay payments, customer deliveries, and order fulfillment
                    </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                    <div className="relative">
                        <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search orders or payment ID..."
                            className="bg-[#121212] border border-white/10 text-xs text-white placeholder-gray-500 rounded-xl pl-9 pr-3 py-2 outline-none focus:border-[#00FFD1] w-52 sm:w-64 font-mono"
                        />
                    </div>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="bg-[#121212] border border-white/10 text-xs text-gray-300 rounded-xl px-3 py-2 outline-none focus:border-[#00FFD1] cursor-pointer font-mono"
                    >
                        {STATUS_OPTIONS.map((st) => (
                            <option key={st} value={st} className="bg-[#121212]">
                                {st === 'All' ? 'ALL STATUSES' : st.toUpperCase()}
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {errorMsg && (
                <div className="bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-mono">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

            <div className="bg-[#121212] border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                {loading ? (
                    <div className="flex items-center justify-center py-20 text-gray-500">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" />
                        <span className="font-mono text-xs">Loading orders...</span>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-[#0A0A0A] border-b border-white/10 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th className="px-5 py-3.5">Order ID</th>
                                    <th className="px-5 py-3.5">Customer</th>
                                    <th className="px-5 py-3.5">Items</th>
                                    <th className="px-5 py-3.5">Total</th>
                                    <th className="px-5 py-3.5">Payment</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5">Date</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 font-sans">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="text-center py-12 text-gray-500 text-xs font-mono">
                                            No orders found matching the filter criteria.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((o) => (
                                        <tr key={o.id} className="hover:bg-white/[0.02] transition-colors">
                                            <td className="px-5 py-3.5 font-mono font-bold text-xs text-[#00FFD1]">
                                                {o.displayId}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <div>
                                                    <p className="text-xs font-bold text-white">{o.customer}</p>
                                                    <p className="text-[11px] text-gray-500 font-mono">{o.email}</p>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-gray-300 max-w-[180px] truncate">
                                                {o.itemsSummary || '—'}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono">
                                                <p className="font-black text-xs text-[#00FFD1]">{formatUsd(o.total)}</p>
                                                {o.amountInr > 0 && (
                                                    <p className="text-[10px] text-gray-400">{formatInr(o.amountInr)}</p>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono">
                                                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border uppercase ${paymentBadgeStyles[o.paymentStatus] || paymentBadgeStyles.pending}`}>
                                                    {o.paymentStatus}
                                                </span>
                                                {o.payment_method && (
                                                    <p className="text-[10px] text-gray-500 uppercase mt-1">{o.payment_method}</p>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <select
                                                    value={o.status}
                                                    onChange={(e) => updateStatus(o.id, e.target.value)}
                                                    className={`text-xs font-mono font-bold rounded-lg px-2.5 py-1 border outline-none cursor-pointer ${statusStyles[o.status] || 'bg-gray-500/10 text-gray-400 border-gray-500/30'}`}
                                                >
                                                    {['Processing', 'Shipped', 'Delivered', 'Cancelled'].map((s) => (
                                                        <option key={s} value={s} className="bg-[#121212] text-white">
                                                            {s}
                                                        </option>
                                                    ))}
                                                </select>
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-gray-400 font-mono whitespace-nowrap">
                                                {o.date}
                                            </td>
                                            <td className="px-5 py-3.5 text-right">
                                                <button
                                                    onClick={() => setSelectedOrder(o)}
                                                    className="p-1.5 rounded-lg bg-[#181818] border border-white/10 text-gray-400 hover:text-white hover:border-[#00FFD1]/40 transition-colors"
                                                    title="View Details"
                                                >
                                                    <Eye className="w-3.5 h-3.5" />
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {selectedOrder && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={(e) => e.target === e.currentTarget && setSelectedOrder(null)}
                >
                    <div className="bg-[#141414] border border-white/10 rounded-2xl max-w-lg w-full p-6 shadow-2xl max-h-[90vh] overflow-y-auto">
                        <div className="flex justify-between items-center pb-4 border-b border-white/10">
                            <div>
                                <h3 className="text-base font-bold text-white flex items-center gap-2">
                                    <span>Order Details</span>
                                    <span className="font-mono text-[#00FFD1]">{selectedOrder.displayId}</span>
                                </h3>
                                <p className="text-xs text-gray-500 font-mono mt-0.5">
                                    Placed on {selectedOrder.date}
                                </p>
                            </div>
                            <button
                                onClick={() => setSelectedOrder(null)}
                                className="w-8 h-8 rounded-lg bg-[#181818] border border-white/10 text-gray-400 hover:text-white flex items-center justify-center"
                            >
                                &times;
                            </button>
                        </div>

                        <div className="py-4 space-y-4 text-xs font-sans">
                            <div className="grid grid-cols-2 gap-4">
                                <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/5">
                                    <p className="text-gray-500 font-mono font-bold uppercase">Customer</p>
                                    <p className="text-white font-bold text-sm mt-1">{selectedOrder.customer}</p>
                                    <p className="text-gray-400 font-mono mt-0.5">{selectedOrder.email}</p>
                                    <p className="text-gray-400 mt-0.5 font-mono">{selectedOrder.phone}</p>
                                </div>
                                <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/5">
                                    <p className="text-gray-500 font-mono font-bold uppercase">Payment & Total</p>
                                    <p className="text-[#00FFD1] font-black text-base font-mono mt-1">
                                        {formatUsd(selectedOrder.total)} {selectedOrder.amountInr > 0 ? `(${formatInr(selectedOrder.amountInr)})` : ''}
                                    </p>
                                    {selectedOrder.discount_code && (
                                        <p className="text-emerald-400 font-mono text-[11px] mt-1">
                                            Promo {selectedOrder.discount_code}: -{formatUsd(selectedOrder.discount_amount)}
                                        </p>
                                    )}
                                    <p className="text-blue-400 font-mono font-bold mt-1">
                                        Order: {selectedOrder.status} · Pay: {selectedOrder.paymentStatus.toUpperCase()}
                                    </p>
                                </div>
                            </div>

                            <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/5 font-mono space-y-1">
                                <p className="text-gray-500 font-bold uppercase mb-1">Gateway Metadata</p>
                                <p className="text-gray-300">Gateway: <span className="text-white uppercase">{selectedOrder.payment_gateway || 'legacy'}</span></p>
                                <p className="text-gray-300 break-all">Razorpay Order ID: <span className="text-white">{selectedOrder.razorpay_order_id || '—'}</span></p>
                                <p className="text-gray-300 break-all">Razorpay Payment ID: <span className="text-[#00FFD1]">{selectedOrder.razorpay_payment_id || '—'}</span></p>
                                <p className="text-gray-300">Method: <span className="text-white uppercase">{selectedOrder.payment_method || '—'}</span></p>
                            </div>

                            <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/5">
                                <p className="text-gray-500 font-mono font-bold uppercase mb-1">Shipping Address</p>
                                <p className="text-gray-300">{selectedOrder.address || '—'}</p>
                            </div>

                            {Array.isArray(selectedOrder.items) && selectedOrder.items.length > 0 && (
                                <div className="p-3.5 rounded-xl bg-[#0A0A0A] border border-white/5">
                                    <p className="text-gray-500 font-mono font-bold uppercase mb-2">Items</p>
                                    <div className="space-y-1.5">
                                        {selectedOrder.items.map((item, i) => (
                                            <div key={i} className="flex justify-between text-xs text-gray-300">
                                                <span>{item.name} × {item.quantity}</span>
                                                <span className="text-[#00FFD1] font-mono">${(Number(item.price || 0) * Number(item.quantity || 1)).toFixed(2)}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="pt-3 border-t border-white/10 flex justify-end">
                            <button
                                onClick={() => setSelectedOrder(null)}
                                className="btn-primary px-5 py-2 rounded-xl text-xs font-mono font-bold"
                            >
                                CLOSE
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default OrdersView;
