import React, { useState, useEffect, useCallback } from 'react';
import { ArrowRight, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../lib/supabase';

const AVATAR_GRADIENTS = [
    'from-[#00FFD1] to-[#00A896]',
    'from-[#FF3366] to-[#E63357]',
    'from-blue-500 to-cyan-500',
    'from-emerald-500 to-teal-500',
    'from-amber-500 to-orange-500',
];

const getInitials = (name = '') =>
    name.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2) || '??';

const StatusBadge = ({ status }) => {
    const config = {
        Delivered: { bg: 'bg-[#00FFD1]/10', text: 'text-[#00FFD1]', border: 'border-[#00FFD1]/30', dot: 'bg-[#00FFD1]' },
        Processing: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/30', dot: 'bg-blue-400' },
        Shipped: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/30', dot: 'bg-amber-400' },
        Cancelled: { bg: 'bg-[#FF3366]/10', text: 'text-[#FF3366]', border: 'border-[#FF3366]/30', dot: 'bg-[#FF3366]' },
    };

    const s = config[status] || { bg: 'bg-gray-500/10', text: 'text-gray-400', border: 'border-gray-500/30', dot: 'bg-gray-400' };

    return (
        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-mono font-bold border ${s.bg} ${s.text} ${s.border}`}>
            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} />
            {(status || 'Unknown').toUpperCase()}
        </span>
    );
};

const RecentOrders = ({ onViewAll, filterText = '' }) => {
    const [orders, setOrders] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');

    const fetchRecent = useCallback(async () => {
        setErrorMsg('');
        const { data, error } = await supabase
            .from('orders')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(5);

        if (error) {
            setErrorMsg(error.message);
            setLoading(false);
            return;
        }

        if (data) {
            setOrders(data.map((o, i) => ({
                id: `#HX-${o.id}`,
                customer: o.customer_name || 'Guest',
                email: o.customer_email || '—',
                avatarBg: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length],
                initials: getInitials(o.customer_name || o.customer_email),
                products: Array.isArray(o.items)
                    ? o.items.map(item => `${item.name} (${item.quantity})`).join(', ')
                    : '',
                amount: `$${Number(o.total || 0).toFixed(2)}`,
                paymentStatus: (o.payment_status || 'pending').toUpperCase(),
                status: o.status,
                date: new Date(o.created_at).toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric', year: 'numeric'
                }),
            })));
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchRecent();

        const channel = supabase
            .channel('recent-orders-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchRecent)
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [fetchRecent]);

    const filteredOrders = orders.filter((order) => {
        if (!filterText) return true;
        const q = filterText.toLowerCase();
        return (
            order.id.toLowerCase().includes(q) ||
            order.customer.toLowerCase().includes(q) ||
            order.email.toLowerCase().includes(q) ||
            order.products.toLowerCase().includes(q) ||
            order.status.toLowerCase().includes(q)
        );
    });

    return (
        <div className="bg-[#121212] border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
            <div className="flex items-center justify-between mb-5">
                <div>
                    <h3 className="text-lg font-black text-white tracking-tight">Recent Orders</h3>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">Latest verified purchases and fulfillments</p>
                </div>
                <button
                    onClick={onViewAll}
                    className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#00FFD1] hover:underline transition-colors group"
                >
                    <span>VIEW ALL</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
            </div>

            {errorMsg && (
                <div className="mb-4 bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-mono">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {loading ? (
                <div className="flex items-center justify-center py-12 text-gray-500">
                    <Loader2 className="w-5 h-5 animate-spin mr-2" />
                    <span className="font-mono text-xs">Loading orders...</span>
                </div>
            ) : (
                <div className="overflow-x-auto -mx-6 px-6">
                    <table className="w-full text-left text-sm">
                        <thead>
                            <tr className="border-b border-white/10 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
                                <th className="pb-3 pr-4">Order ID</th>
                                <th className="pb-3 pr-4">Customer</th>
                                <th className="pb-3 pr-4">Products</th>
                                <th className="pb-3 pr-4">Amount</th>
                                <th className="pb-3 pr-4">Status</th>
                                <th className="pb-3 text-right">Date</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-white/5">
                            {filteredOrders.length === 0 ? (
                                <tr>
                                    <td colSpan={6} className="py-8 text-center text-gray-500 text-xs font-mono">
                                        {orders.length === 0 ? 'No orders yet.' : 'No orders match your search query.'}
                                    </td>
                                </tr>
                            ) : (
                                filteredOrders.map((order) => (
                                    <tr
                                        key={order.id}
                                        className="hover:bg-white/[0.02] transition-colors group cursor-pointer"
                                        onClick={onViewAll}
                                    >
                                        <td className="py-3.5 pr-4 font-mono font-bold text-xs text-[#00FFD1] group-hover:underline">
                                            {order.id}
                                        </td>
                                        <td className="py-3.5 pr-4">
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-full bg-gradient-to-tr ${order.avatarBg} text-black font-black text-xs flex items-center justify-center flex-shrink-0 shadow-sm`}>
                                                    {order.initials}
                                                </div>
                                                <div>
                                                    <p className="font-bold text-white text-xs leading-snug">{order.customer}</p>
                                                    <p className="text-[11px] text-gray-500 font-mono">{order.email}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="py-3.5 pr-4 text-xs text-gray-300 max-w-[160px] truncate">
                                            {order.products || '—'}
                                        </td>
                                        <td className="py-3.5 pr-4 font-mono font-black text-xs text-[#00FFD1]">
                                            <div>{order.amount}</div>
                                            <div className="text-[10px] text-emerald-400 font-normal">{order.paymentStatus}</div>
                                        </td>
                                        <td className="py-3.5 pr-4">
                                            <StatusBadge status={order.status} />
                                        </td>
                                        <td className="py-3.5 text-right text-xs text-gray-500 font-mono whitespace-nowrap">
                                            {order.date}
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
};

export default RecentOrders;
