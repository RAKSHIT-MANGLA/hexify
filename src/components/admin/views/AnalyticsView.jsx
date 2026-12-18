import React, { useMemo } from 'react';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';

const AnalyticsView = ({ orders = [], profiles = [], products = [] }) => {
    const metrics = useMemo(() => {
        const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
        const deliveredOrders = orders.filter((o) => o.status === 'Delivered');

        const grossRevenue = activeOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
        const avgOrderValue = activeOrders.length > 0 ? grossRevenue / activeOrders.length : 0;
        const deliveryRate = orders.length > 0 ? (deliveredOrders.length / orders.length) * 100 : 0;

        // Count orders per buyer identity (user_id or normalized email)
        const buyerCounts = new Map();
        orders.forEach((o) => {
            const key = o.user_id || (o.customer_email || '').trim().toLowerCase();
            if (!key) return;
            buyerCounts.set(key, (buyerCounts.get(key) || 0) + 1);
        });
        const totalBuyers = buyerCounts.size;
        const repeatBuyers = Array.from(buyerCounts.values()).filter((c) => c > 1).length;
        const repeatRate = totalBuyers > 0 ? (repeatBuyers / totalBuyers) * 100 : 0;

        const lowStockCount = products.filter((p) => Number(p.stock) <= 10).length;

        // Category revenue breakdown
        const productCategoryByName = new Map(
            products.map((p) => [(p.name || '').trim().toLowerCase(), p.category || 'other'])
        );
        const revByCat = new Map();
        activeOrders.forEach((o) => {
            if (!Array.isArray(o.items)) return;
            o.items.forEach((item) => {
                const cat = productCategoryByName.get((item.name || '').trim().toLowerCase()) || 'other';
                const lineTotal = Number(item.price || 0) * Number(item.quantity || 1);
                revByCat.set(cat, (revByCat.get(cat) || 0) + lineTotal);
            });
        });

        const categoryData = Array.from(revByCat.entries())
            .map(([category, revenue]) => ({
                category: category.toUpperCase(),
                revenue: Number(revenue.toFixed(2)),
            }))
            .sort((a, b) => b.revenue - a.revenue);

        return {
            grossRevenue,
            avgOrderValue,
            repeatRate,
            deliveryRate,
            registeredUsers: profiles.length,
            totalBuyers,
            lowStockCount,
            categoryData,
        };
    }, [orders, profiles, products]);

    return (
        <div className="space-y-6">
            <div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    Store Analytics & Insights
                </h2>
                <p className="text-xs text-gray-400 font-mono mt-1">
                    Live revenue metrics, repeat buyer stats, and category sales performance
                </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 font-mono">
                <div className="bg-[#121212] border border-white/10 rounded-2xl p-5">
                    <p className="text-[11px] text-gray-500 uppercase font-bold tracking-wider">Gross Revenue</p>
                    <p className="text-2xl font-black text-[#00FFD1] mt-1">
                        ${metrics.grossRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <span className="text-xs text-gray-400 mt-2 inline-block">
                        {orders.filter(o => o.status !== 'Cancelled').length} active orders
                    </span>
                </div>
                <div className="bg-[#121212] border border-white/10 rounded-2xl p-5">
                    <p className="text-[11px] text-gray-500 uppercase font-bold tracking-wider">Avg Order Value</p>
                    <p className="text-2xl font-black text-white mt-1">
                        ${metrics.avgOrderValue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </p>
                    <span className="text-xs text-[#00FFD1] font-bold mt-2 inline-block">
                        Across {metrics.totalBuyers} unique buyers
                    </span>
                </div>
                <div className="bg-[#121212] border border-white/10 rounded-2xl p-5">
                    <p className="text-[11px] text-gray-500 uppercase font-bold tracking-wider">Repeat Shopper Rate</p>
                    <p className="text-2xl font-black text-white mt-1">{metrics.repeatRate.toFixed(1)}%</p>
                    <span className="text-xs text-emerald-400 font-bold mt-2 inline-block">
                        {metrics.registeredUsers} registered accounts
                    </span>
                </div>
                <div className="bg-[#121212] border border-white/10 rounded-2xl p-5">
                    <p className="text-[11px] text-gray-500 uppercase font-bold tracking-wider">Delivered Rate</p>
                    <p className="text-2xl font-black text-[#00FFD1] mt-1">{metrics.deliveryRate.toFixed(1)}%</p>
                    <span className="text-xs text-[#FF3366] font-bold mt-2 inline-block">
                        {metrics.lowStockCount} low-stock SKUs
                    </span>
                </div>
            </div>

            <div className="bg-[#121212] border border-white/10 rounded-2xl p-6">
                <h3 className="text-base font-black text-white mb-1">Revenue by Product Category</h3>
                <p className="text-xs text-gray-500 font-mono mb-6">Aggregated from live Supabase orders & product catalog</p>
                {metrics.categoryData.length === 0 ? (
                    <div className="h-64 flex items-center justify-center text-gray-500 font-mono text-xs">
                        No order revenue data yet.
                    </div>
                ) : (
                    <div className="h-64 w-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={metrics.categoryData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                                <CartesianGrid stroke="rgba(255, 255, 255, 0.05)" strokeDasharray="3 3" vertical={false} />
                                <XAxis dataKey="category" stroke="#6B7280" fontSize={11} fontFamily="'Space Mono', monospace" tickLine={false} />
                                <YAxis
                                    stroke="#6B7280"
                                    fontSize={11}
                                    fontFamily="'Space Mono', monospace"
                                    tickLine={false}
                                    axisLine={false}
                                    tickFormatter={(v) => `$${v}`}
                                />
                                <Tooltip
                                    formatter={(val) => [`$${Number(val).toFixed(2)}`, 'Revenue']}
                                    contentStyle={{ backgroundColor: '#0A0A0A', borderColor: 'rgba(255, 255, 255, 0.1)', borderRadius: '12px', fontFamily: "'Space Mono', monospace" }}
                                    itemStyle={{ color: '#00FFD1' }}
                                />
                                <Bar dataKey="revenue" fill="#00FFD1" radius={[8, 8, 0, 0]} />
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AnalyticsView;
