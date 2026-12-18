import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Copy, Check, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';

const DiscountsView = () => {
    const [discounts, setDiscounts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [copiedId, setCopiedId] = useState(null);
    const [showCreate, setShowCreate] = useState(false);
    const [saving, setSaving] = useState(false);
    const [newCoupon, setNewCoupon] = useState({
        code: '',
        discount_type: 'Percentage',
        discount_value: '15',
        min_order: '0',
        usage_limit: '500',
        expires_at: '2026-12-31',
    });

    const fetchDiscounts = useCallback(async () => {
        setErrorMsg('');
        const { data, error } = await supabase
            .from('discounts')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            setErrorMsg(error.message);
        } else if (data) {
            setDiscounts(data);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchDiscounts();

        const channel = supabase
            .channel('discounts-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'discounts' }, fetchDiscounts)
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [fetchDiscounts]);

    const handleCopy = (id, code) => {
        navigator.clipboard?.writeText(code);
        setCopiedId(id);
        setTimeout(() => setCopiedId(null), 1500);
    };

    const handleCreateCoupon = async (e) => {
        e.preventDefault();
        const code = newCoupon.code.trim().toUpperCase();
        if (!code) return;

        setSaving(true);
        setErrorMsg('');

        const numericValue = newCoupon.discount_type === 'Shipping' ? 0 : Math.max(0, Number(newCoupon.discount_value || 0));
        const label =
            newCoupon.discount_type === 'Percentage'
                ? `${numericValue}% OFF`
                : newCoupon.discount_type === 'Flat'
                    ? `$${numericValue} OFF`
                    : 'Free Express Shipping';

        const payload = {
            code,
            discount_type: newCoupon.discount_type,
            discount_value: numericValue,
            label,
            min_order: Math.max(0, Number(newCoupon.min_order || 0)),
            usage_limit: newCoupon.usage_limit ? Math.max(1, Number(newCoupon.usage_limit)) : null,
            expires_at: newCoupon.expires_at ? new Date(`${newCoupon.expires_at}T23:59:59Z`).toISOString() : null,
            status: 'Active',
        };

        const { data, error } = await supabase
            .from('discounts')
            .insert(payload)
            .select()
            .single();

        setSaving(false);

        if (error) {
            setErrorMsg(error.message);
            return;
        }

        if (data) {
            setDiscounts(prev => [data, ...prev]);
        }
        setShowCreate(false);
        setNewCoupon({
            code: '',
            discount_type: 'Percentage',
            discount_value: '15',
            min_order: '0',
            usage_limit: '500',
            expires_at: '2026-12-31',
        });
    };

    const toggleStatus = async (id, currentStatus) => {
        const nextStatus = currentStatus === 'Active' ? 'Inactive' : 'Active';
        const { error } = await supabase
            .from('discounts')
            .update({ status: nextStatus })
            .eq('id', id);

        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setDiscounts(prev => prev.map(d => d.id === id ? { ...d, status: nextStatus } : d));
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this promo code?')) return;
        const { error } = await supabase.from('discounts').delete().eq('id', id);
        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setDiscounts(prev => prev.filter(d => d.id !== id));
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                        Discounts & Promo Codes
                    </h2>
                    <p className="text-xs text-gray-400 font-mono mt-1">
                        Create and manage live Hexify checkout coupon codes and redemption limits
                    </p>
                </div>
                <button
                    onClick={() => setShowCreate(true)}
                    className="btn-primary flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold self-start sm:self-auto"
                >
                    <Plus className="w-4 h-4" />
                    <span>CREATE COUPON</span>
                </button>
            </div>

            {errorMsg && (
                <div className="bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-mono">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {showCreate && (
                <form onSubmit={handleCreateCoupon} className="p-5 bg-[#121212] border border-white/10 rounded-2xl grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs font-mono items-end">
                    <div>
                        <label className="block text-[10px] text-gray-500 uppercase mb-1">Code</label>
                        <input
                            type="text"
                            required
                            placeholder="SUMMER25"
                            value={newCoupon.code}
                            onChange={(e) => setNewCoupon({ ...newCoupon, code: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white uppercase outline-none focus:border-[#00FFD1]"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] text-gray-500 uppercase mb-1">Type</label>
                        <select
                            value={newCoupon.discount_type}
                            onChange={(e) => setNewCoupon({ ...newCoupon, discount_type: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1]"
                        >
                            <option value="Percentage">Percentage (%)</option>
                            <option value="Flat">Flat ($)</option>
                            <option value="Shipping">Free Shipping</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-[10px] text-gray-500 uppercase mb-1">
                            {newCoupon.discount_type === 'Percentage' ? 'Percent Off' : newCoupon.discount_type === 'Flat' ? 'Amount Off ($)' : 'Value'}
                        </label>
                        <input
                            type="number"
                            min="0"
                            step="0.01"
                            disabled={newCoupon.discount_type === 'Shipping'}
                            required={newCoupon.discount_type !== 'Shipping'}
                            value={newCoupon.discount_type === 'Shipping' ? '0' : newCoupon.discount_value}
                            onChange={(e) => setNewCoupon({ ...newCoupon, discount_value: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1] disabled:opacity-50"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] text-gray-500 uppercase mb-1">Min Order ($)</label>
                        <input
                            type="number"
                            min="0"
                            value={newCoupon.min_order}
                            onChange={(e) => setNewCoupon({ ...newCoupon, min_order: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1]"
                        />
                    </div>
                    <div>
                        <label className="block text-[10px] text-gray-500 uppercase mb-1">Expires</label>
                        <input
                            type="date"
                            value={newCoupon.expires_at}
                            onChange={(e) => setNewCoupon({ ...newCoupon, expires_at: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1]"
                        />
                    </div>
                    <div className="flex gap-2">
                        <button type="submit" disabled={saving} className="flex-1 btn-primary px-4 py-2 text-xs font-bold rounded-xl disabled:opacity-60">
                            {saving ? '...' : 'CREATE'}
                        </button>
                        <button type="button" onClick={() => setShowCreate(false)} className="px-3 py-2 bg-[#181818] border border-white/10 text-gray-400 rounded-xl">CANCEL</button>
                    </div>
                </form>
            )}

            {loading ? (
                <div className="flex items-center justify-center py-20 text-gray-500">
                    <Loader2 className="w-6 h-6 animate-spin mr-2" />
                    <span className="font-mono text-xs">Loading promo codes...</span>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 font-mono">
                    {discounts.map((d) => {
                        const isActive = d.status === 'Active';
                        const expLabel = d.expires_at
                            ? new Date(d.expires_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
                            : 'No expiry';

                        return (
                            <div key={d.id} className="bg-[#121212] border border-white/10 rounded-2xl p-5 shadow-xl relative overflow-hidden flex flex-col justify-between hover:border-[#00FFD1]/30 transition-all">
                                <div className="flex items-start justify-between gap-2">
                                    <span className="text-xs font-bold text-[#00FFD1] bg-[#00FFD1]/10 border border-[#00FFD1]/25 px-2.5 py-0.5 rounded-full">
                                        {d.label}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <button
                                            onClick={() => handleCopy(d.id, d.code)}
                                            className="p-1.5 rounded-lg bg-[#0A0A0A] border border-white/10 text-gray-400 hover:text-white transition-colors"
                                            title="Copy code"
                                        >
                                            {copiedId === d.id ? <Check className="w-3.5 h-3.5 text-[#00FFD1]" /> : <Copy className="w-3.5 h-3.5" />}
                                        </button>
                                        <button
                                            onClick={() => handleDelete(d.id)}
                                            className="p-1.5 rounded-lg bg-[#0A0A0A] border border-white/10 text-gray-400 hover:text-[#FF3366] transition-colors"
                                            title="Delete code"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>

                                <div className="my-4">
                                    <p className="font-mono font-black text-lg text-white tracking-widest">{d.code}</p>
                                    <p className="text-[11px] text-gray-500 mt-0.5">
                                        {d.discount_type} Discount {Number(d.min_order) > 0 ? `· Min $${Number(d.min_order)}` : ''}
                                    </p>
                                </div>

                                <div className="space-y-2.5 pt-3 border-t border-white/5 text-xs">
                                    <div className="flex justify-between text-gray-400">
                                        <span>{d.uses}{d.usage_limit ? ` / ${d.usage_limit}` : ''} redeemed</span>
                                        <span className="text-gray-500">{expLabel}</span>
                                    </div>
                                    <button
                                        onClick={() => toggleStatus(d.id, d.status)}
                                        className={`w-full py-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                                            isActive
                                                ? 'bg-[#00FFD1]/10 border-[#00FFD1]/30 text-[#00FFD1] hover:bg-[#00FFD1]/20'
                                                : 'bg-[#FF3366]/10 border-[#FF3366]/30 text-[#FF3366] hover:bg-[#FF3366]/20'
                                        }`}
                                    >
                                        {isActive ? 'ACTIVE · CLICK TO PAUSE' : 'INACTIVE · CLICK TO ENABLE'}
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
};

export default DiscountsView;
