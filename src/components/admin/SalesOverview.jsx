import React, { useState, useMemo } from 'react';
import {
    AreaChart,
    Area,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
} from 'recharts';
import { ChevronDown, TrendingUp } from 'lucide-react';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const CustomTooltip = ({ active, payload, label }) => {
    if (active && payload && payload.length) {
        const item = payload[0].payload;
        return (
            <div className="bg-[#0A0A0A] border border-[#00FFD1]/40 rounded-xl px-4 py-3 shadow-[0_0_25px_rgba(0,255,209,0.2)] backdrop-blur-xl">
                <p className="text-xs font-mono text-gray-400 uppercase tracking-wider">
                    {label} {item.yearLabel || ''}
                </p>
                <div className="flex items-center gap-2.5 mt-1">
                    <div className="w-2.5 h-2.5 rounded-full bg-[#00FFD1] shadow-[0_0_8px_#00FFD1]" />
                    <span className="text-sm font-black text-white font-mono">
                        ${Number(payload[0].value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </span>
                </div>
            </div>
        );
    }
    return null;
};

const CustomizedDot = (props) => {
    const { cx, cy, payload } = props;
    if (cx == null || cy == null) return null;
    if (payload.isPeak) {
        return (
            <g key={payload.month}>
                <circle cx={cx} cy={cy} r="9" fill="#00FFD1" fillOpacity="0.25" className="animate-ping" />
                <circle cx={cx} cy={cy} r="6" fill="#0A0A0A" stroke="#00FFD1" strokeWidth="2.5" />
                <circle cx={cx} cy={cy} r="3" fill="#00FFD1" />
            </g>
        );
    }
    return (
        <circle
            key={payload.month}
            cx={cx}
            cy={cy}
            r="3.5"
            fill="#0A0A0A"
            stroke="#00FFD1"
            strokeWidth="2"
        />
    );
};

const SalesOverview = ({ orders = [] }) => {
    const [viewMode, setViewMode] = useState('Monthly');

    const { data, totalRevenue, maxVal } = useMemo(() => {
        const activeOrders = orders.filter((o) => o.status !== 'Cancelled');
        const currentYear = new Date().getFullYear();

        if (viewMode === 'Monthly') {
            const sums = Array(12).fill(0);
            activeOrders.forEach((o) => {
                const d = new Date(o.created_at);
                if (d.getFullYear() === currentYear) {
                    sums[d.getMonth()] += Number(o.total || 0);
                }
            });
            const peak = Math.max(...sums);
            const rows = MONTHS.map((m, idx) => ({
                month: m,
                revenue: Number(sums[idx].toFixed(2)),
                yearLabel: currentYear,
                isPeak: peak > 0 && sums[idx] === peak,
            }));
            return {
                data: rows,
                totalRevenue: sums.reduce((a, b) => a + b, 0),
                maxVal: Math.max(1000, Math.ceil(peak * 1.25)),
            };
        }

        // Weekly: last 7 days ending today
        const days = [];
        for (let i = 6; i >= 0; i--) {
            const d = new Date();
            d.setHours(0, 0, 0, 0);
            d.setDate(d.getDate() - i);
            days.push({
                key: d.toDateString(),
                label: d.toLocaleDateString('en-US', { weekday: 'short' }),
                yearLabel: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
                revenue: 0,
            });
        }

        activeOrders.forEach((o) => {
            const d = new Date(o.created_at);
            d.setHours(0, 0, 0, 0);
            const match = days.find((day) => day.key === d.toDateString());
            if (match) match.revenue += Number(o.total || 0);
        });

        const peak = Math.max(...days.map((d) => d.revenue));
        const rows = days.map((d) => ({
            month: d.label,
            revenue: Number(d.revenue.toFixed(2)),
            yearLabel: d.yearLabel,
            isPeak: peak > 0 && d.revenue === peak,
        }));

        return {
            data: rows,
            totalRevenue: days.reduce((a, b) => a + b.revenue, 0),
            maxVal: Math.max(1000, Math.ceil(peak * 1.25)),
        };
    }, [orders, viewMode]);

    const yAxisFormatter = (val) => {
        if (val === 0) return '$0';
        if (val >= 1000) return `$${(val / 1000).toFixed(val % 1000 === 0 ? 0 : 1)}K`;
        return `$${val}`;
    };

    return (
        <div className="bg-[#121212] border border-white/10 rounded-2xl p-6 shadow-xl flex flex-col justify-between">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
                <div>
                    <div className="flex items-center gap-2">
                        <h3 className="text-lg font-black text-white tracking-tight">
                            Sales Overview
                        </h3>
                        <span className="text-[11px] font-mono font-bold text-[#00FFD1] bg-[#00FFD1]/10 border border-[#00FFD1]/25 px-2 py-0.5 rounded-full flex items-center gap-1">
                            <TrendingUp className="w-3 h-3" /> ${totalRevenue.toLocaleString('en-US', { maximumFractionDigits: 0 })}
                        </span>
                    </div>
                    <p className="text-xs text-gray-500 font-mono mt-0.5">
                        Live Hexify gross sales revenue (excluding cancelled orders)
                    </p>
                </div>

                <div className="relative inline-block self-start sm:self-auto font-mono">
                    <select
                        value={viewMode}
                        onChange={(e) => setViewMode(e.target.value)}
                        className="appearance-none bg-[#0A0A0A] border border-white/10 text-gray-200 text-xs font-bold rounded-xl pl-3.5 pr-8 py-2 outline-none focus:border-[#00FFD1] transition-colors cursor-pointer"
                    >
                        <option value="Monthly" className="bg-[#121212]">MONTHLY</option>
                        <option value="Weekly" className="bg-[#121212]">LAST 7 DAYS</option>
                    </select>
                    <ChevronDown className="w-3.5 h-3.5 text-gray-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
            </div>

            <div className="w-full h-[280px] sm:h-[300px]">
                <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                        data={data}
                        margin={{ top: 10, right: 10, left: -10, bottom: 0 }}
                    >
                        <defs>
                            <linearGradient id="cyberTealGradient" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#00FFD1" stopOpacity="0.4" />
                                <stop offset="60%" stopColor="#00FFD1" stopOpacity="0.08" />
                                <stop offset="100%" stopColor="#00FFD1" stopOpacity="0.0" />
                            </linearGradient>
                        </defs>

                        <CartesianGrid
                            stroke="rgba(255, 255, 255, 0.05)"
                            strokeDasharray="4 4"
                            vertical={false}
                        />

                        <XAxis
                            dataKey="month"
                            stroke="#6B7280"
                            fontSize={11}
                            fontFamily="'Space Mono', monospace"
                            tickLine={false}
                            axisLine={{ stroke: 'rgba(255, 255, 255, 0.1)' }}
                            dy={10}
                        />

                        <YAxis
                            stroke="#6B7280"
                            fontSize={11}
                            fontFamily="'Space Mono', monospace"
                            tickLine={false}
                            axisLine={false}
                            tickFormatter={yAxisFormatter}
                            domain={[0, maxVal]}
                        />

                        <Tooltip content={<CustomTooltip />} />

                        <Area
                            type="monotone"
                            dataKey="revenue"
                            stroke="#00FFD1"
                            strokeWidth={3}
                            fillOpacity={1}
                            fill="url(#cyberTealGradient)"
                            dot={<CustomizedDot />}
                            activeDot={{ r: 6, fill: '#00FFD1', stroke: '#0A0A0A', strokeWidth: 3 }}
                        />
                    </AreaChart>
                </ResponsiveContainer>
            </div>
        </div>
    );
};

export default SalesOverview;
