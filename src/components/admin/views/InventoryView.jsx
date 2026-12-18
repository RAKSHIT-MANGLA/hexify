import React, { useState, useEffect, useCallback } from 'react';
import { AlertTriangle, Loader2 } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { useStore } from '../../../context/StoreContext';

const InventoryView = ({ onDataChange }) => {
    const { refreshProducts } = useStore();
    const [inventory, setInventory] = useState([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState('');

    const fetchInventory = useCallback(async () => {
        setErrorMsg('');
        const { data, error } = await supabase
            .from('products')
            .select('id, name, category, stock')
            .order('category', { ascending: true });

        if (error) {
            setErrorMsg(error.message);
        } else if (data) {
            setInventory(
                data.map((p) => ({
                    ...p,
                    sku: `HX-${p.category.slice(0, 2).toUpperCase()}-${String(p.id).padStart(3, '0')}`,
                    threshold: 10,
                    status: p.stock <= 10 ? 'Low Stock' : 'In Stock',
                }))
            );
        }
        setLoading(false);
    }, []);

    useEffect(() => {
        fetchInventory();
    }, [fetchInventory]);

    const handleRestock = async (id) => {
        setErrorMsg('');
        const item = inventory.find(i => i.id === id);
        if (!item) return;
        const newStock = item.stock + 20;

        const { error } = await supabase
            .from('products')
            .update({ stock: newStock })
            .eq('id', id);

        if (error) {
            setErrorMsg(error.message);
            return;
        }

        setInventory(prev =>
            prev.map(i =>
                i.id === id
                    ? { ...i, stock: newStock, status: newStock <= 10 ? 'Low Stock' : 'In Stock' }
                    : i
            )
        );
        await refreshProducts();
        onDataChange?.();
    };

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    Inventory & Stock Levels
                </h2>
                <p className="text-xs text-gray-400 font-mono mt-1">
                    Manage Hexify hardware SKUs, safety thresholds, and quick restocks
                </p>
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
                        <span className="font-mono text-xs">Loading inventory...</span>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-sm">
                            <thead className="bg-[#0A0A0A] border-b border-white/10 text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
                                <tr>
                                    <th className="px-5 py-3.5">Product Name</th>
                                    <th className="px-5 py-3.5">Category</th>
                                    <th className="px-5 py-3.5">SKU</th>
                                    <th className="px-5 py-3.5">Stock Level</th>
                                    <th className="px-5 py-3.5">Status</th>
                                    <th className="px-5 py-3.5 text-right">Quick Restock</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-white/5 font-sans">
                                {inventory.length === 0 ? (
                                    <tr>
                                        <td colSpan={6} className="text-center py-12 text-gray-500 text-xs font-mono">
                                            No products found. Add products in the Products tab first.
                                        </td>
                                    </tr>
                                ) : (
                                    inventory.map((item) => (
                                        <tr key={item.id} className="hover:bg-white/[0.02] transition-colors">
                                            <td className="px-5 py-3.5 font-bold text-white text-xs">
                                                {item.name}
                                            </td>
                                            <td className="px-5 py-3.5 text-xs text-gray-400 capitalize font-mono">
                                                {item.category}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono text-xs text-[#00FFD1]">
                                                {item.sku}
                                            </td>
                                            <td className="px-5 py-3.5 font-mono font-bold text-xs text-white">
                                                {item.stock} units
                                            </td>
                                            <td className="px-5 py-3.5 font-mono">
                                                <span
                                                    className={`text-xs font-bold px-2.5 py-1 rounded-full border inline-flex items-center gap-1 ${
                                                        item.status === 'In Stock'
                                                            ? 'bg-[#00FFD1]/10 text-[#00FFD1] border-[#00FFD1]/30'
                                                            : 'bg-[#FF3366]/10 text-[#FF3366] border-[#FF3366]/30'
                                                    }`}
                                                >
                                                    {item.status === 'Low Stock' && <AlertTriangle className="w-3 h-3" />}
                                                    {item.status.toUpperCase()}
                                                </span>
                                            </td>
                                            <td className="px-5 py-3.5 text-right font-mono">
                                                <button
                                                    onClick={() => handleRestock(item.id)}
                                                    className="px-3 py-1 rounded-lg bg-[#00FFD1]/10 border border-[#00FFD1]/30 text-[#00FFD1] hover:bg-[#00FFD1] hover:text-black text-xs font-bold transition-all"
                                                >
                                                    +20 UNITS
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
        </div>
    );
};

export default InventoryView;
