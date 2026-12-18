import React, { useMemo } from 'react';
import { ArrowRight } from 'lucide-react';

const TopSellingProducts = ({ orders = [], products = [], onViewAll, filterText = '' }) => {
    const topProducts = useMemo(() => {
        const salesByName = new Map();

        orders
            .filter((o) => o.status !== 'Cancelled')
            .forEach((o) => {
                if (!Array.isArray(o.items)) return;
                o.items.forEach((item) => {
                    const key = (item.name || '').trim().toLowerCase();
                    if (!key) return;
                    const qty = Number(item.quantity || 1);
                    salesByName.set(key, (salesByName.get(key) || 0) + qty);
                });
            });

        const ranked = [...products]
            .map((p) => ({
                ...p,
                sold: salesByName.get((p.name || '').trim().toLowerCase()) || 0,
            }))
            .sort((a, b) => b.sold - a.sold || a.id - b.id)
            .slice(0, 5)
            .map((p, i) => ({
                rank: i + 1,
                id: p.id,
                name: p.name,
                category: p.category,
                sold: p.sold,
                price: `$${Number(p.price || 0).toFixed(2)}`,
                image: p.image,
            }));

        return ranked;
    }, [orders, products]);

    const filteredProducts = topProducts.filter((prod) => {
        if (!filterText) return true;
        const q = filterText.toLowerCase();
        return prod.name.toLowerCase().includes(q) || prod.category.toLowerCase().includes(q);
    });

    return (
        <div className="bg-[#121212] border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
            <div className="flex items-center justify-between mb-5">
                <div>
                    <h3 className="text-lg font-black text-white tracking-tight">
                        Top Products
                    </h3>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">
                        Ranked by units sold across orders
                    </p>
                </div>
                <button
                    onClick={onViewAll}
                    className="inline-flex items-center gap-1 text-xs font-mono font-bold text-[#00FFD1] hover:underline transition-colors group"
                >
                    <span>VIEW ALL</span>
                    <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
                </button>
            </div>

            <div className="space-y-3">
                {filteredProducts.length === 0 ? (
                    <p className="text-center text-gray-500 text-xs font-mono py-8">
                        {topProducts.length === 0 ? 'No products yet.' : 'No match.'}
                    </p>
                ) : (
                    filteredProducts.map((product) => {
                        const isFirst = product.rank === 1;
                        return (
                            <div
                                key={product.id}
                                className="flex items-center justify-between p-2.5 rounded-xl bg-[#0A0A0A] hover:bg-white/[0.03] border border-white/5 hover:border-[#00FFD1]/30 transition-all duration-200 group cursor-pointer"
                                onClick={onViewAll}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div
                                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-black flex-shrink-0 ${
                                            isFirst
                                                ? 'bg-[#00FFD1] text-black shadow-[0_0_12px_rgba(0,255,209,0.4)]'
                                                : 'bg-[#181818] border border-white/10 text-gray-400'
                                        }`}
                                    >
                                        {product.rank}
                                    </div>

                                    <div className="w-11 h-11 rounded-xl overflow-hidden bg-[#181818] border border-white/10 flex-shrink-0">
                                        <img
                                            src={product.image}
                                            alt={product.name}
                                            className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-300"
                                            loading="lazy"
                                        />
                                    </div>

                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-white truncate group-hover:text-[#00FFD1] transition-colors">
                                            {product.name}
                                        </p>
                                        <p className="text-[11px] text-gray-500 font-mono mt-0.5 capitalize">
                                            {product.category} · {product.sold} sold
                                        </p>
                                    </div>
                                </div>

                                <div className="text-right pl-3 flex-shrink-0 font-mono font-black text-xs text-[#00FFD1]">
                                    {product.price}
                                </div>
                            </div>
                        );
                    })
                )}
            </div>
        </div>
    );
};

export default TopSellingProducts;
