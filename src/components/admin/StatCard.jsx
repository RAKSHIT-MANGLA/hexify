import React from 'react';
import { ArrowUpRight } from 'lucide-react';

const Sparkline = ({ data, color, gradientId }) => {
    if (!data || data.length < 2) return null;
    const width = 100;
    const height = 40;
    const padding = 2;

    const min = Math.min(...data);
    const max = Math.max(...data);
    const range = max - min || 1;

    const points = data.map((val, idx) => {
        const x = padding + (idx / (data.length - 1)) * (width - padding * 2);
        const y = height - padding - ((val - min) / range) * (height - padding * 2);
        return [x, y];
    });

    const pathD = points.reduce((acc, [x, y], i) => {
        if (i === 0) return `M ${x} ${y}`;
        const [prevX, prevY] = points[i - 1];
        const cpX = (prevX + x) / 2;
        return `${acc} C ${cpX} ${prevY}, ${cpX} ${y}, ${x} ${y}`;
    }, '');

    const areaD = `${pathD} L ${points[points.length - 1][0]} ${height} L ${points[0][0]} ${height} Z`;

    return (
        <svg
            viewBox={`0 0 ${width} ${height}`}
            className="w-24 h-10 overflow-visible"
            aria-hidden="true"
        >
            <defs>
                <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={color} stopOpacity="0.4" />
                    <stop offset="100%" stopColor={color} stopOpacity="0.0" />
                </linearGradient>
                <filter id={`glow-${gradientId}`} x="-20%" y="-20%" width="140%" height="140%">
                    <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor={color} floodOpacity="0.5" />
                </filter>
            </defs>

            {/* Gradient Area Fill */}
            <path d={areaD} fill={`url(#${gradientId})`} />

            {/* Glowing Smooth Line */}
            <path
                d={pathD}
                fill="none"
                stroke={color}
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                filter={`url(#glow-${gradientId})`}
            />

            {/* End Point Glow */}
            <circle
                cx={points[points.length - 1][0]}
                cy={points[points.length - 1][1]}
                r="3"
                fill={color}
                className="animate-pulse"
            />
        </svg>
    );
};

const StatCard = ({ icon: Icon, title, value, growth, sparklineData, colorTheme }) => {
    const themes = {
        accent: {
            iconBg: 'bg-[#00FFD1]/10',
            iconText: 'text-[#00FFD1]',
            iconBorder: 'border-[#00FFD1]/25',
            sparkColor: '#00FFD1',
            glow: 'hover:border-[#00FFD1]/40',
        },
        green: {
            iconBg: 'bg-emerald-500/10',
            iconText: 'text-emerald-400',
            iconBorder: 'border-emerald-500/25',
            sparkColor: '#10B981',
            glow: 'hover:border-emerald-500/40',
        },
        blue: {
            iconBg: 'bg-blue-500/10',
            iconText: 'text-blue-400',
            iconBorder: 'border-blue-500/25',
            sparkColor: '#3B82F6',
            glow: 'hover:border-blue-500/40',
        },
        pink: {
            iconBg: 'bg-[#FF3366]/10',
            iconText: 'text-[#FF3366]',
            iconBorder: 'border-[#FF3366]/25',
            sparkColor: '#FF3366',
            glow: 'hover:border-[#FF3366]/40',
        },
    };

    const t = themes[colorTheme] || themes.accent;
    const gradientId = `spark-${title.replace(/\s+/g, '-').toLowerCase()}`;

    return (
        <div
            className={`bg-[#121212] border border-white/10 rounded-2xl p-5 shadow-xl ${t.glow} transition-all duration-300 flex flex-col justify-between`}
        >
            {/* Top row: Icon on left, Sparkline on right */}
            <div className="flex items-start justify-between gap-3 mb-3">
                <div
                    className={`w-10 h-10 rounded-xl ${t.iconBg} ${t.iconText} border ${t.iconBorder} flex items-center justify-center flex-shrink-0 shadow-sm`}
                >
                    {React.createElement(Icon, { className: 'w-5 h-5' })}
                </div>
                <div className="flex-shrink-0">
                    <Sparkline data={sparklineData} color={t.sparkColor} gradientId={gradientId} />
                </div>
            </div>

            {/* Middle: Label above large bold value */}
            <div>
                <p className="text-[11px] font-mono font-bold uppercase tracking-wider text-gray-500">
                    {title}
                </p>
                <p className="text-2xl sm:text-3xl font-black font-mono text-white mt-1 tracking-tight">
                    {value}
                </p>
            </div>

            {/* Bottom: Growth percentage */}
            <div className="flex items-center gap-1.5 mt-3 pt-3 border-t border-white/5 text-xs font-mono">
                <span className="inline-flex items-center text-[#00FFD1] font-bold">
                    <ArrowUpRight className="w-3.5 h-3.5 mr-0.5" />
                    {growth}
                </span>
                <span className="text-gray-500 text-[11px]">vs previous cycle</span>
            </div>
        </div>
    );
};

export default StatCard;
