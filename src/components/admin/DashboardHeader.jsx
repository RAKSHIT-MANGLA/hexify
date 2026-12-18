import React from 'react';

const TIME_RANGES = ['All Time', 'Today', 'This Week', 'This Month', 'This Year'];

const DashboardHeader = ({ timeRange, onTimeRangeChange, userName }) => {
    const displayName = userName ? userName.split(' ')[0] : 'Admin';

    return (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2">
            <div>
                <h2 className="text-2xl sm:text-3xl font-black text-white tracking-tight">
                    Welcome back, {displayName}<span className="text-[#00FFD1]">!</span>
                </h2>
                <p className="text-xs sm:text-sm text-gray-400 mt-1 font-mono">
                    Here's what's happening with <span className="text-[#00FFD1] font-bold">HEXIFY</span> today.
                </p>
            </div>

            {/* Segmented Time Filter */}
            <div className="inline-flex flex-wrap items-center bg-[#141414] p-1 rounded-xl border border-white/10 shadow-inner self-start sm:self-auto font-mono">
                {TIME_RANGES.map((range) => {
                    const isActive = timeRange === range;
                    return (
                        <button
                            key={range}
                            onClick={() => onTimeRangeChange(range)}
                            className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all duration-200 select-none ${
                                isActive
                                    ? 'bg-[#00FFD1] text-black shadow-[0_0_15px_rgba(0,255,209,0.35)]'
                                    : 'text-gray-400 hover:text-white hover:bg-white/5'
                            }`}
                        >
                            {range}
                        </button>
                    );
                })}
            </div>
        </div>
    );
};

export default DashboardHeader;
