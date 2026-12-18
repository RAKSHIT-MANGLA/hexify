import React, { useState, useEffect, useCallback } from 'react';
import { Search, Plus, Edit2, Trash2, TrendingUp, AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { CATEGORIES } from '../../../data';
import { useStore } from '../../../context/StoreContext';

const ProductsView = ({ externalSearch = '', onDataChange }) => {
    const { refreshProducts } = useStore();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');
    const [search, setSearch] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('all');
    const [showModal, setShowModal] = useState(false);
    const [editTarget, setEditTarget] = useState(null);
    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState({
        name: '', category: 'headphones', price: '', stock: '',
        image: '', description: '', featured: false, trending: false
    });

    const fetchProducts = useCallback(async () => {
        setErrorMsg('');
        const { data, error } = await supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: false });
        if (error) {
            setErrorMsg(error.message);
        } else if (data) {
            setProducts(data);
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchProducts();
    }, [fetchProducts]);

    const activeQuery = (search || externalSearch).trim().toLowerCase();

    const filtered = products.filter((p) => {
        const matchCat = selectedCategory === 'all' || p.category.toLowerCase() === selectedCategory.toLowerCase();
        const matchSearch = !activeQuery || p.name.toLowerCase().includes(activeQuery) || (p.description || '').toLowerCase().includes(activeQuery);
        return matchCat && matchSearch;
    });

    const openAdd = () => {
        setErrorMsg('');
        setEditTarget(null);
        setFormData({ name: '', category: 'headphones', price: '', stock: '', image: '', description: '', featured: false, trending: false });
        setShowModal(true);
    };

    const openEdit = (p) => {
        setErrorMsg('');
        setEditTarget(p);
        setFormData({
            name: p.name,
            category: p.category,
            price: p.price,
            stock: p.stock,
            image: p.image || '',
            description: p.description || '',
            featured: !!p.featured,
            trending: !!p.trending,
        });
        setShowModal(true);
    };

    const handleDelete = async (id) => {
        if (!window.confirm('Delete this product?')) return;
        setErrorMsg('');
        const { error } = await supabase.from('products').delete().eq('id', id);
        if (error) {
            setErrorMsg(error.message);
            return;
        }
        setProducts(prev => prev.filter(p => p.id !== id));
        await refreshProducts();
        onDataChange?.();
    };

    const handleSave = async (e) => {
        e.preventDefault();
        setSaving(true);
        setErrorMsg('');

        const payload = {
            name: formData.name,
            category: formData.category,
            price: Number(formData.price),
            stock: Number(formData.stock),
            image: formData.image || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600',
            description: formData.description,
            featured: formData.featured,
            trending: formData.trending,
        };

        if (editTarget) {
            const { data, error } = await supabase
                .from('products')
                .update(payload)
                .eq('id', editTarget.id)
                .select()
                .single();
            if (error) {
                setErrorMsg(error.message);
                setSaving(false);
                return;
            }
            if (data) {
                setProducts(prev => prev.map(p => p.id === editTarget.id ? data : p));
            }
        } else {
            const { data, error } = await supabase
                .from('products')
                .insert(payload)
                .select()
                .single();
            if (error) {
                setErrorMsg(error.message);
                setSaving(false);
                return;
            }
            if (data) {
                setProducts(prev => [data, ...prev]);
            }
        }

        await refreshProducts();
        onDataChange?.();
        setSaving(false);
        setShowModal(false);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                        Products Catalog
                    </h2>
                    <p className="text-xs text-gray-400 font-mono mt-1">
                        Manage Hexify inventory, tech specs, prices, and listings
                    </p>
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                    <div className="relative">
                        <Search className="w-4 h-4 text-gray-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search products..."
                            className="bg-[#121212] border border-white/10 text-xs text-white placeholder-gray-500 rounded-xl pl-9 pr-3 py-2 outline-none focus:border-[#00FFD1] w-44 sm:w-56 font-mono"
                        />
                    </div>

                    <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="bg-[#121212] border border-white/10 text-xs text-gray-300 rounded-xl px-3 py-2 outline-none focus:border-[#00FFD1] cursor-pointer font-mono uppercase"
                    >
                        <option value="all">ALL CATEGORIES</option>
                        {CATEGORIES.map((c) => (
                            <option key={c.id} value={c.id} className="bg-[#121212]">
                                {c.name.toUpperCase()}
                            </option>
                        ))}
                    </select>

                    <button
                        onClick={openAdd}
                        className="btn-primary flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold"
                    >
                        <Plus className="w-4 h-4" />
                        <span>ADD PRODUCT</span>
                    </button>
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
                        <span className="font-mono text-xs">Loading products...</span>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-[#0A0A0A] border-b border-white/10 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th className="px-5 py-3.5">Product</th>
                                    <th className="px-5 py-3.5">Category</th>
                                    <th className="px-5 py-3.5 font-mono">Price</th>
                                    <th className="px-5 py-3.5">Stock</th>
                                    <th className="px-5 py-3.5">Featured</th>
                                    <th className="px-5 py-3.5 text-right">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 font-sans">
                                {filtered.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="text-center py-12 text-gray-500 text-xs font-mono">
                                            No products match the selected criteria.
                                        </td>
                                    </tr>
                                ) : (
                                    filtered.map((p) => (
                                        <tr key={p.id} className="hover:bg-white/[0.02] transition-colors group">
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-3">
                                                    <img
                                                        src={p.image}
                                                        alt={p.name}
                                                        className="w-10 h-10 rounded-xl object-cover bg-black border border-white/10 flex-shrink-0"
                                                    />
                                                    <div>
                                                        <p className="font-bold text-white text-xs">{p.name}</p>
                                                        <p className="text-[11px] text-gray-500 truncate max-w-xs">{p.description}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <span className="text-xs px-2.5 py-1 rounded-lg bg-[#0A0A0A] border border-white/10 text-gray-300 font-mono capitalize">
                                                    {p.category}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 font-mono font-black text-xs text-[#00FFD1]">
                                                ${p.price}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono">
                                                <span
                                                    className={`text-xs font-bold px-2.5 py-1 rounded-lg border ${
                                                        p.stock <= 10
                                                            ? 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30 flex items-center gap-1 w-max'
                                                            : 'bg-emerald-500/10 text-emerald-400 border-emerald-500/30'
                                                    }`}
                                                >
                                                    {p.stock <= 10 && <AlertTriangle className="w-3 h-3" />}
                                                    {p.stock} units
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 font-mono">
                                                {p.featured || p.trending ? (
                                                    <span className="text-[10px] font-bold text-[#00FFD1] bg-[#00FFD1]/10 border border-[#00FFD1]/25 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                                                        <TrendingUp className="w-3 h-3" /> FEATURED
                                                    </span>
                                                ) : (
                                                    <span className="text-gray-600 text-xs">—</span>
                                                )}
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-mono">
                                                <div className="flex items-center justify-end gap-1.5">
                                                    <button
                                                        onClick={() => openEdit(p)}
                                                        className="p-1.5 rounded-lg bg-[#181818] border border-white/10 text-gray-400 hover:text-white hover:border-[#00FFD1]/40 transition-colors"
                                                        title="Edit"
                                                    >
                                                        <Edit2 className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(p.id)}
                                                        className="p-1.5 rounded-lg bg-[#181818] border border-white/10 text-[#FF3366] hover:bg-[#FF3366]/10 hover:border-[#FF3366]/30 transition-colors"
                                                        title="Delete"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {showModal && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-md z-50 flex items-center justify-center p-4"
                    onClick={(e) => e.target === e.currentTarget && setShowModal(false)}
                >
                    <div className="bg-[#141414] border border-white/10 rounded-2xl max-w-md w-full p-6 shadow-2xl">
                        <div className="flex justify-between items-center pb-4 border-b border-white/10">
                            <h3 className="text-base font-bold text-white">
                                {editTarget ? 'Edit Hexify Product' : 'Add New Hexify Gear'}
                            </h3>
                            <button
                                onClick={() => setShowModal(false)}
                                className="w-8 h-8 rounded-lg bg-[#181818] border border-white/10 text-gray-400 hover:text-white flex items-center justify-center"
                            >
                                &times;
                            </button>
                        </div>

                        <form onSubmit={handleSave} className="py-4 space-y-3.5 text-xs font-mono">
                            <div>
                                <label className="block text-gray-400 font-bold uppercase mb-1">Product Name</label>
                                <input
                                    type="text"
                                    required
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1] font-sans"
                                    placeholder="e.g. AeroMesh Pro"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-gray-400 font-bold uppercase mb-1">Category</label>
                                    <select
                                        value={formData.category}
                                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                        className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1] uppercase"
                                    >
                                        {CATEGORIES.map((c) => (
                                            <option key={c.id} value={c.id}>
                                                {c.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-gray-400 font-bold uppercase mb-1">Price ($)</label>
                                    <input
                                        type="number"
                                        required
                                        value={formData.price}
                                        onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                                        className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1]"
                                        placeholder="299"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-gray-400 font-bold uppercase mb-1">Stock Units</label>
                                    <input
                                        type="number"
                                        required
                                        value={formData.stock}
                                        onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                                        className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1]"
                                        placeholder="25"
                                    />
                                </div>
                                <div className="flex flex-col gap-2 pt-5">
                                    <label className="flex items-center gap-2 cursor-pointer select-none text-gray-300">
                                        <input
                                            type="checkbox"
                                            checked={formData.featured}
                                            onChange={(e) => setFormData({ ...formData, featured: e.target.checked })}
                                            className="w-4 h-4 rounded text-[#00FFD1] bg-[#0A0A0A] border-white/20"
                                        />
                                        <span>Featured</span>
                                    </label>
                                    <label className="flex items-center gap-2 cursor-pointer select-none text-gray-300">
                                        <input
                                            type="checkbox"
                                            checked={formData.trending}
                                            onChange={(e) => setFormData({ ...formData, trending: e.target.checked })}
                                            className="w-4 h-4 rounded text-[#00FFD1] bg-[#0A0A0A] border-white/20"
                                        />
                                        <span>Trending</span>
                                    </label>
                                </div>
                            </div>

                            <div>
                                <label className="block text-gray-400 font-bold uppercase mb-1">Description</label>
                                <textarea
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1] font-sans resize-none"
                                    rows={2}
                                    placeholder="Product tech specs and overview..."
                                />
                            </div>

                            <div>
                                <label className="block text-gray-400 font-bold uppercase mb-1">Image URL</label>
                                <input
                                    type="url"
                                    value={formData.image}
                                    onChange={(e) => setFormData({ ...formData, image: e.target.value })}
                                    className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-white outline-none focus:border-[#00FFD1]"
                                    placeholder="https://images.unsplash.com/..."
                                />
                            </div>

                            <div className="pt-3 border-t border-white/10 flex justify-end gap-2 font-mono">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 rounded-xl bg-[#181818] border border-white/10 text-gray-300 hover:text-white"
                                >
                                    CANCEL
                                </button>
                                <button
                                    type="submit"
                                    disabled={saving}
                                    className="btn-primary px-5 py-2 rounded-xl text-xs font-bold flex items-center gap-2 disabled:opacity-60"
                                >
                                    {saving && <Loader2 className="w-3 h-3 animate-spin" />}
                                    SAVE PRODUCT
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default ProductsView;
