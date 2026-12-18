import React, { useMemo } from 'react';
import {
    PieChart,
    Pie,
    Cell,
    ResponsiveContainer,
    Tooltip,
} from 'recharts';

const STATUS_META = [
    { name: 'Delivered', color: '#00FFD1', textColor: 'text-[#00FFD1]' },
    { name: 'Processing', color: '#3B82F6', textColor: 'text-blue-400' },
    { name: 'Shipped', color: '#FBBF24', textColor: 'text-amber-400' },
    { name: 'Cancelled', color: '#FF3366', textColor: 'text-[#FF3366]' },
];

const CustomPieTooltip = ({ active, payload }) => {
    if (active && payload && payload.length) {
        const item = payload[0].payload;
        return (
            <div className="bg-[#0A0A0A] border border-white/10 rounded-xl px-3.5 py-2 shadow-2xl backdrop-blur-xl">
                <div className="flex items-center gap-2 font-mono">
                    <div
                        className="w-2.5 h-2.5 rounded-full"
                        style={{ backgroundColor: item.color }}
                    />
                    <span className="text-xs font-bold text-gray-300">
                        {item.name}:
                    </span>
                    <span className="text-xs font-black text-white">
                        {item.value}% ({item.count})
                    </span>
                </div>
            </div>
        );
    }
    return null;
};

const OrderStatusChart = ({ orders = [], totalOrders = '0' }) => {
    const statusData = useMemo(() => {
        const total = orders.length;
        return STATUS_META.map((meta) => {
            const count = orders.filter((o) => o.status === meta.name).length;
            const value = total > 0 ? Math.round((count / total) * 100) : 0;
            return { ...meta, count, value };
        });
    }, [orders]);

    const chartSlices = statusData.some((s) => s.count > 0)
        ? statusData.filter((s) => s.count > 0)
        : [{ name: 'No Orders', value: 100, count: 0, color: '#27272A' }];

    return (
        <div className="bg-[#121212] border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h3 className="text-lg font-black text-white tracking-tight">
                        Order Status
                    </h3>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">
                        Live lifecycle fulfillment breakdown
                    </p>
                </div>
            </div>

            <div className="relative w-full h-[200px] flex items-center justify-center">
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Tooltip content={<CustomPieTooltip />} />
                        <Pie
                            data={chartSlices}
                            cx="50%"
                            cy="50%"
                            innerRadius={64}
                            outerRadius={88}
                            paddingAngle={chartSlices.length > 1 ? 4 : 0}
                            dataKey="value"
                            stroke="#121212"
                            strokeWidth={3}
                        >
                            {chartSlices.map((entry) => (
                                <Cell
                                    key={entry.name}
                                    fill={entry.color}
                                    className="transition-transform duration-200 hover:opacity-90 cursor-pointer"
                                />
                            ))}
                        </Pie>
                    </PieChart>
                </ResponsiveContainer>

                <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none select-none">
                    <p className="text-2xl font-black font-mono text-white tracking-tight leading-none">
                        {totalOrders}
                    </p>
                    <p className="text-[10px] font-mono font-bold text-gray-500 uppercase tracking-widest mt-1">
                        Total Orders
                    </p>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-4 mt-2 border-t border-white/5 font-mono">
                {statusData.map((status) => (
                    <div
                        key={status.name}
                        className="flex items-center justify-between p-2 rounded-xl bg-[#0A0A0A] border border-white/5"
                    >
                        <div className="flex items-center gap-2">
                            <span
                                className="w-2.5 h-2.5 rounded-full flex-shrink-0"
                                style={{ backgroundColor: status.color }}
                            />
                            <span className="text-xs text-gray-400 font-medium">
                                {status.name}
                            </span>
                        </div>
                        <span className={`text-xs font-bold ${status.textColor}`}>
                            {status.count} ({status.value}%)
                        </span>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default OrderStatusChart;
