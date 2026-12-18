import React, { useState, useEffect, useCallback } from 'react';
import { Search, UserCheck, Trash2, ShieldAlert, CheckCircle, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useStore } from '../../../context/StoreContext';

const AVATAR_GRADIENTS = [
    'from-[#00FFD1] to-[#00A896]',
    'from-[#FF3366] to-[#E63357]',
    'from-blue-500 to-cyan-500',
    'from-emerald-500 to-teal-500',
    'from-amber-500 to-orange-500',
    'from-purple-500 to-pink-500',
    'from-cyan-500 to-blue-500',
];

const getInitials = (name = '') =>
    name.split(' ').filter(Boolean).map(w => w[0]).join('').toUpperCase().slice(0, 2) || '??';

const CustomersView = ({ externalSearch = '', onDataChange }) => {
    const { user } = useStore();
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [search, setSearch] = useState('');
    const [filterStatus, setFilterStatus] = useState('All');

    const fetchCustomers = useCallback(async () => {
        setErrorMsg('');
        const [profilesRes, ordersRes] = await Promise.all([
            supabase.from('profiles').select('*').order('created_at', { ascending: false }),
            supabase.from('orders').select('id, user_id, customer_name, customer_email, total, status, created_at'),
        ]);

        if (profilesRes.error) {
            setErrorMsg(profilesRes.error.message);
            setLoading(false);
            return;
        }
        if (ordersRes.error) {
            setErrorMsg(ordersRes.error.message);
        }

        const profiles = profilesRes.data || [];
        const allOrders = ordersRes.data || [];

        const registeredEmails = new Set(
            profiles.map(p => (p.email || '').trim().toLowerCase()).filter(Boolean)
        );

        const registeredRows = profiles.map((p, i) => {
            const pEmail = (p.email || '').trim().toLowerCase();
            const matchedOrders = allOrders.filter((o) => {
                if (o.user_id && o.user_id === p.id) return true;
                if (!o.user_id && pEmail && (o.customer_email || '').trim().toLowerCase() === pEmail) return true;
                return false;
            });
            const totalSpent = matchedOrders
                .filter(o => o.status !== 'Cancelled')
                .reduce((sum, o) => sum + Number(o.total || 0), 0);

            return {
                ...p,
                isGuest: false,
                orders: matchedOrders.length,
                spent: totalSpent,
                joined: new Date(p.created_at).toLocaleDateString('en-US', {
                    month: 'short', day: 'numeric', year: 'numeric'
                }),
                avatarBg: AVATAR_GRADIENTS[i % AVATAR_GRADIENTS.length],
                initials: getInitials(p.name || p.email),
            };
        });

        // Group guest orders by email (for shoppers without a registered profile)
        const guestMap = new Map();
        allOrders.forEach((o) => {
            if (o.user_id) return;
            const email = (o.customer_email || '').trim().toLowerCase();
            if (!email || registeredEmails.has(email)) return;
            const existing = guestMap.get(email) || {
                id: `guest-${email}`,
                name: o.customer_name || email.split('@')[0],
                email,
                role: 'guest',
                status: 'Guest',
                isGuest: true,
                created_at: o.created_at,
                matchedOrders: [],
            };
            existing.matchedOrders.push(o);
            if (new Date(o.created_at) < new Date(existing.created_at)) {
                existing.created_at = o.created_at;
            }
            guestMap.set(email, existing);
        });

        const guestRows = Array.from(guestMap.values()).map((g, idx) => ({
            ...g,
            orders: g.matchedOrders.length,
            spent: g.matchedOrders
                .filter(o => o.status !== 'Cancelled')
                .reduce((sum, o) => sum + Number(o.total || 0), 0),
            joined: new Date(g.created_at).toLocaleDateString('en-US', {
                month: 'short', day: 'numeric', year: 'numeric'
            }),
            avatarBg: AVATAR_GRADIENTS[(registeredRows.length + idx) % AVATAR_GRADIENTS.length],
            initials: getInitials(g.name || g.email),
        }));

        setCustomers([...registeredRows, ...guestRows]);
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchCustomers();

        const channel = supabase
            .channel('customers-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, fetchCustomers)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchCustomers)
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [fetchCustomers]);

    const activeQuery = (search || externalSearch).trim().toLowerCase();

    const filtered = customers.filter((c) => {
        const matchesStatus = filterStatus === 'All' || c.status === filterStatus;
        const matchesSearch =
            !activeQuery ||
            (c.name || '').toLowerCase().includes(activeQuery) ||
            (c.email || '').toLowerCase().includes(activeQuery) ||
            (c.role || '').toLowerCase().includes(activeQuery);
        return matchesStatus && matchesSearch;
    });

    const toggleStatus = async (id, currentStatus) => {
        const newStatus = currentStatus === 'Active' ? 'Blocked' : 'Active';
        const { error } = await supabase
            .from('profiles')
            .update({ status: newStatus })
            .eq('id', id);
        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setCustomers(prev =>
            prev.map(c => c.id === id ? { ...c, status: newStatus } : c)
        );
        onDataChange?.();
    };

    const deleteCustomer = async (id) => {
        if (!window.confirm('Delete this customer profile? Their order history will be preserved anonymously.')) return;
        const { error } = await supabase
            .from('profiles')
            .delete()
            .eq('id', id);
        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setCustomers(prev => prev.filter(c => c.id !== id));
        onDataChange?.();
    };

    const totalActive = customers.filter(c => c.status === 'Active').length;
    const totalBlocked = customers.filter(c => c.status === 'Blocked').length;

    return (
        <div className="space-y-6">
            {/* Header & Search */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                        Customer Accounts
                    </h2>
                    <p className="text-xs text-gray-400 font-mono mt-1">
                        Registered Hexify accounts, guest buyers, order counts, and lifetime spend
                    </p>
                </div>

                <div className="flex items-center gap-3">
                    <div className="relative">
                        <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search customers..."
                            className="bg-[#121212] border border-white/10 text-xs text-white placeholder-gray-500 rounded-xl pl-9 pr-3 py-2 outline-none focus:border-[#00FFD1] w-44 sm:w-56 font-mono"
                        />
                    </div>
                    <select
                        value={filterStatus}
                        onChange={(e) => setFilterStatus(e.target.value)}
                        className="bg-[#121212] border border-white/10 text-xs text-gray-300 rounded-xl px-3 py-2 outline-none focus:border-[#00FFD1] cursor-pointer font-mono"
                    >
                        <option value="All">ALL STATUS</option>
                        <option value="Active">ACTIVE</option>
                        <option value="Blocked">BLOCKED</option>
                        <option value="Guest">GUEST BUYERS</option>
                    </select>
                </div>
            </div>

            {errorMsg && (
                <div className="bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-mono">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {/* Quick Metrics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 font-mono">
                <div className="bg-[#121212] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Total Shoppers</p>
                        <p className="text-2xl font-black text-white mt-1">{customers.length}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#00FFD1]/10 text-[#00FFD1] border border-[#00FFD1]/25 flex items-center justify-center">
                        <UserCheck className="w-5 h-5" />
                    </div>
                </div>

                <div className="bg-[#121212] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Active Accounts</p>
                        <p className="text-2xl font-black text-emerald-400 mt-1">{totalActive}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-400 border border-emerald-500/25 flex items-center justify-center">
                        <CheckCircle className="w-5 h-5" />
                    </div>
                </div>

                <div className="bg-[#121212] border border-white/10 rounded-2xl p-4 flex items-center justify-between">
                    <div>
                        <p className="text-[11px] font-bold text-gray-500 uppercase tracking-wider">Suspended</p>
                        <p className="text-2xl font-black text-[#FF3366] mt-1">{totalBlocked}</p>
                    </div>
                    <div className="w-10 h-10 rounded-xl bg-[#FF3366]/10 text-[#FF3366] border border-[#FF3366]/25 flex items-center justify-center">
                        <ShieldAlert className="w-5 h-5" />
                    </div>
                </div>
            </div>

            {/* Customers Table */}
            <div className="bg-[#121212] border border-white/10 rounded-2xl overflow-hidden shadow-xl">
                {loading ? (
                    <div className="flex items-center justify-center py-20 text-gray-500">
                        <Loader2 className="w-6 h-6 animate-spin mr-2" />
                        <span className="font-mono text-xs">Loading customers...</span>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-[#0A0A0A] border-b border-white/10 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th className="px-5 py-3.5">Customer</th>
                                    <th className="px-5 py-3.5">Role</th>
                                    <th className="px-5 py-3.5">Orders</th>
                                    <th className="px-5 py-3.5">Total Spent</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5">Joined / First Order</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 font-sans">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="text-center py-12 text-gray-500 text-xs font-mono">
                                            No customer records match your filter.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((c) => {
                                        const isSelf = !c.isGuest && c.id === user?.id;
                                        return (
                                            <tr key={c.id} className="hover:bg-white/[0.02] transition-colors">
                                                <td className="px-5 py-3.5">
                                                    <div className="flex items-center gap-3">
                                                        <div
                                                            className={`w-9 h-9 rounded-full bg-gradient-to-tr ${c.avatarBg} text-black font-black text-xs flex items-center justify-center flex-shrink-0 shadow-sm`}
                                                        >
                                                            {c.initials}
                                                        </div>
                                                        <div>
                                                            <p className="font-bold text-white text-xs">{c.name}</p>
                                                            <p className="text-[11px] text-gray-500 font-mono">{c.email || '—'}</p>
                                                        </div>
                                                    </div>
                                                </td>
                                                <td className="px-5 py-3.5">
                                                    <span className={`text-[10px] font-bold font-mono px-2 py-0.5 rounded-full border ${
                                                        c.role === 'admin'
                                                            ? 'bg-[#00FFD1]/10 text-[#00FFD1] border-[#00FFD1]/30'
                                                            : c.role === 'guest'
                                                                ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                                                : 'bg-white/5 text-gray-400 border-white/10'
                                                    }`}>
                                                        {(c.role || 'user').toUpperCase()}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-xs text-gray-300 font-mono">
                                                    {c.orders} {c.orders === 1 ? 'order' : 'orders'}
                                                </td>
                                                <td className="px-5 py-3.5 font-mono font-black text-xs text-[#00FFD1]">
                                                    ${c.spent.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </td>
                                                <td className="px-5 py-3.5 font-mono">
                                                    <span
                                                        className={`text-xs font-bold px-2.5 py-1 rounded-full border ${
                                                            c.status === 'Active'
                                                                ? 'bg-[#00FFD1]/10 text-[#00FFD1] border-[#00FFD1]/30'
                                                                : c.status === 'Guest'
                                                                    ? 'bg-amber-500/10 text-amber-400 border-amber-500/30'
                                                                    : 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30'
                                                        }`}
                                                    >
                                                        {(c.status || 'Active').toUpperCase()}
                                                    </span>
                                                </td>
                                                <td className="px-5 py-3.5 text-xs text-gray-400 font-mono whitespace-nowrap">
                                                    {c.joined}
                                                </td>
                                                <td className="px-5 py-3.5 text-right font-mono">
                                                    {c.isGuest ? (
                                                        <span className="text-[11px] text-gray-600">Guest checkout</span>
                                                    ) : isSelf ? (
                                                        <span className="text-[11px] text-[#00FFD1]/70">Current session</span>
                                                    ) : (
                                                        <div className="flex items-center justify-end gap-1.5">
                                                            <button
                                                                onClick={() => toggleStatus(c.id, c.status)}
                                                                className={`px-2.5 py-1 rounded-lg text-xs font-bold border transition-colors ${
                                                                    c.status === 'Active'
                                                                        ? 'bg-[#FF3366]/10 border-[#FF3366]/25 text-[#FF3366] hover:bg-[#FF3366]/20'
                                                                        : 'bg-[#00FFD1]/10 border-[#00FFD1]/25 text-[#00FFD1] hover:bg-[#00FFD1]/20'
                                                                }`}
                                                            >
                                                                {c.status === 'Active' ? 'BLOCK' : 'UNBLOCK'}
                                                            </button>
                                                            <button
                                                                onClick={() => deleteCustomer(c.id)}
                                                                className="p-1.5 rounded-lg bg-[#181818] border border-white/10 text-gray-400 hover:text-[#FF3366] hover:border-[#FF3366]/30 transition-colors"
                                                                title="Delete customer"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    )}
                                                </td>
                                            </tr>
                                        );
                                    })
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
};

export default CustomersView;
