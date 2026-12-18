import React, { useState, useEffect, useCallback } from 'react';
import { Star, Trash2, Loader2, AlertTriangle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useStore } from '../../../context/StoreContext';

const ReviewsView = () => {
    const { refreshReviews } = useStore();
    const [reviews, setReviews] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [filter, setFilter] = useState('All');

    const fetchReviews = useCallback(async () => {
        setErrorMsg('');
        const { data, error } = await supabase
            .from('reviews')
            .select('*')
            .order('created_at', { ascending: false });

        if (error) {
            setErrorMsg(error.message);
        } else if (data) {
            setReviews(data);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchReviews();

        const channel = supabase
            .channel('admin-reviews-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, fetchReviews)
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [fetchReviews]);

    const toggleApprove = async (id, currentApproved) => {
        setErrorMsg('');
        const nextApproved = !currentApproved;
        const { error } = await supabase
            .from('reviews')
            .update({ approved: nextApproved })
            .eq('id', id);

        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setReviews((prev) =>
            prev.map((r) => (r.id === id ? { ...r, approved: nextApproved } : r))
        );
        await refreshReviews();
    };

    const deleteReview = async (id) => {
        if (!window.confirm('Delete this customer review?')) return;
        setErrorMsg('');
        const { error } = await supabase
            .from('reviews')
            .delete()
            .eq('id', id);

        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setReviews((prev) => prev.filter((r) => r.id !== id));
        await refreshReviews();
    };

    const filtered = reviews.filter((r) => {
        if (filter === 'Approved') return r.approved;
        if (filter === 'Hidden') return !r.approved;
        return true;
    });

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                        Customer Product Reviews
                    </h2>
                    <p className="text-xs text-gray-400 font-mono mt-1">
                        Moderate customer ratings, hardware feedback, and verified storefront reviews
                    </p>
                </div>

                <select
                    value={filter}
                    onChange={(e) => setFilter(e.target.value)}
                    className="bg-[#121212] border border-white/10 text-xs text-gray-300 rounded-xl px-3 py-2 outline-none focus:border-[#00FFD1] cursor-pointer font-mono self-start sm:self-auto"
                >
                    <option value="All">ALL REVIEWS ({reviews.length})</option>
                    <option value="Approved">APPROVED ({reviews.filter(r => r.approved).length})</option>
                    <option value="Hidden">HIDDEN ({reviews.filter(r => !r.approved).length})</option>
                </select>
            </div>

            {errorMsg && (
                <div className="bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] rounded-2xl px-4 py-3 flex items-center gap-2 text-xs font-mono">
                    <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                    <span>{errorMsg}</span>
                </div>
            )}

            {loading ? (
                <div className="flex items-center justify-center py-20 text-gray-500">
                    <Loader2 className="w-6 h-6 animate-spin mr-2" />
                    <span className="font-mono text-xs">Loading reviews...</span>
                </div>
            ) : filtered.length === 0 ? (
                <div className="bg-[#121212] border border-white/10 rounded-2xl p-12 text-center text-gray-500 text-xs font-mono">
                    No customer reviews found.
                </div>
            ) : (
                <div className="space-y-4">
                    {filtered.map((r) => (
                        <div key={r.id} className="bg-[#121212] border border-white/10 rounded-2xl p-5 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                            <div className="space-y-1.5 max-w-2xl font-sans">
                                <div className="flex flex-wrap items-center gap-3">
                                    <span className="font-bold text-white text-sm">{r.customer_name}</span>
                                    <span className="text-xs text-[#00FFD1] font-mono font-bold">• {r.product_name || `Product #${r.product_id}`}</span>
                                    <div className="flex items-center text-amber-400">
                                        {Array.from({ length: 5 }).map((_, i) => (
                                            <Star
                                                key={i}
                                                className={`w-3.5 h-3.5 ${i < r.rating ? 'fill-amber-400' : 'text-gray-700'}`}
                                            />
                                        ))}
                                    </div>
                                </div>
                                <p className="text-xs text-gray-300 leading-relaxed">"{r.comment}"</p>
                                <p className="text-[11px] text-gray-500 font-mono">
                                    {new Date(r.created_at).toLocaleDateString('en-US', {
                                        month: 'short', day: 'numeric', year: 'numeric'
                                    })}
                                </p>
                            </div>

                            <div className="flex items-center gap-2 self-end sm:self-auto font-mono">
                                <button
                                    onClick={() => toggleApprove(r.id, r.approved)}
                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                        r.approved
                                            ? 'bg-[#00FFD1]/10 border-[#00FFD1]/30 text-[#00FFD1]'
                                            : 'bg-amber-500/10 border-amber-500/30 text-amber-400'
                                    }`}
                                >
                                    {r.approved ? 'APPROVED' : 'HIDDEN'}
                                </button>
                                <button
                                    onClick={() => deleteReview(r.id)}
                                    className="p-2 rounded-xl bg-[#181818] border border-white/10 text-gray-400 hover:text-[#FF3366] hover:border-[#FF3366]/30 transition-colors"
                                    title="Delete review"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

export default ReviewsView;
