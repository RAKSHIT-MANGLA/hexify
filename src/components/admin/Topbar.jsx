import React, { useState, useRef, useEffect, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import {
    Search,
    Calendar,
    Bell,
    ChevronDown,
    Menu,
    User,
    Settings,
    Store,
    LogOut,
    Package,
    AlertTriangle,
    X,
} from 'lucide-react';

const formatTimeAgo = (iso) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.max(1, Math.floor(diffMs / 60000));
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
};

const Topbar = ({
    onOpenMobile,
    searchQuery,
    onSearchChange,
    onLogout,
    onViewStore,
    onSelectTab,
    orders = [],
    products = [],
}) => {
    const { user } = useStore();
    const navigate = useNavigate();
    const [showProfileMenu, setShowProfileMenu] = useState(false);
    const [showNotifications, setShowNotifications] = useState(false);
    const [readIds, setReadIds] = useState(() => new Set());
    const profileRef = useRef(null);
    const notifRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (profileRef.current && !profileRef.current.contains(e.target)) {
                setShowProfileMenu(false);
            }
            if (notifRef.current && !notifRef.current.contains(e.target)) {
                setShowNotifications(false);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const notifications = useMemo(() => {
        const orderAlerts = orders.slice(0, 3).map((o) => ({
            id: `order-${o.id}`,
            title: `Order #HX-${o.id} (${o.status})`,
            desc: `${o.customer_name || 'Customer'} — $${Number(o.total || 0).toFixed(2)}`,
            time: formatTimeAgo(o.created_at),
            icon: Package,
            color: 'text-[#00FFD1] bg-[#00FFD1]/15',
            targetTab: 'orders',
        }));

        const lowStockAlerts = products
            .filter((p) => Number(p.stock) <= 10)
            .slice(0, 3)
            .map((p) => ({
                id: `stock-${p.id}`,
                title: 'Low Stock Alert',
                desc: `${p.name} has ${p.stock} units remaining`,
                time: 'Inventory',
                icon: AlertTriangle,
                color: 'text-[#FF3366] bg-[#FF3366]/15',
                targetTab: 'inventory',
            }));

        return [...orderAlerts, ...lowStockAlerts].map((n) => ({
            ...n,
            unread: !readIds.has(n.id),
        }));
    }, [orders, products, readIds]);

    const unreadCount = notifications.filter((n) => n.unread).length;

    const markAllRead = () => {
        setReadIds(new Set(notifications.map((n) => n.id)));
    };

    const todayLabel = new Date().toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });

    const displayName = user?.name || 'Admin';
    const displayEmail = user?.email || 'admin@hexify.com';
    const initials = displayName
        .split(' ')
        .map((w) => w[0])
        .join('')
        .toUpperCase()
        .slice(0, 2) || 'AD';

    return (
        <header className="fixed top-0 right-0 left-0 lg:left-[250px] h-[76px] bg-[#0E0E0E]/95 backdrop-blur-xl border-b border-white/10 z-30 px-5 sm:px-6 flex items-center justify-between transition-all duration-300">
            {/* Left Section: Mobile Menu + Search */}
            <div className="flex items-center gap-3 sm:gap-4 flex-1 max-w-xl">
                <button
                    onClick={onOpenMobile}
                    className="lg:hidden w-10 h-10 rounded-xl bg-[#141414] border border-white/10 flex items-center justify-center text-gray-300 hover:text-white hover:border-[#00FFD1]/40 transition-colors"
                    aria-label="Open sidebar"
                >
                    <Menu className="w-5 h-5" />
                </button>

                <div className="relative w-full max-w-xs sm:max-w-md">
                    <Search className="w-4 h-4 text-gray-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => onSearchChange(e.target.value)}
                        placeholder="Search hexify orders, products, customers..."
                        className="w-full bg-[#0A0A0A] border border-white/10 text-sm text-white placeholder-gray-500 rounded-xl pl-10 pr-9 py-2.5 outline-none focus:border-[#00FFD1] focus:ring-1 focus:ring-[#00FFD1]/50 transition-all font-sans"
                    />
                    {searchQuery && (
                        <button
                            onClick={() => onSearchChange('')}
                            className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-500 hover:text-white"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    )}
                </div>
            </div>

            {/* Right Section: Live Badge, Date, Notifications, Profile */}
            <div className="flex items-center gap-2.5 sm:gap-4">
                <div className="hidden sm:flex items-center gap-2 bg-[#00FFD1]/10 border border-[#00FFD1]/25 px-3 py-1.5 rounded-full select-none">
                    <div className="w-2 h-2 bg-[#00FFD1] rounded-full animate-pulse shadow-[0_0_8px_#00FFD1]" />
                    <span className="text-xs font-mono text-[#00FFD1] font-bold tracking-wider">LIVE</span>
                </div>

                <div className="hidden md:flex items-center gap-2 bg-[#141414] border border-white/10 text-gray-300 text-xs font-mono px-3.5 py-2 rounded-xl select-none">
                    <Calendar className="w-3.5 h-3.5 text-[#00FFD1]" />
                    <span>{todayLabel}</span>
                </div>

                {/* Notifications Button & Dropdown */}
                <div className="relative" ref={notifRef}>
                    <button
                        onClick={() => setShowNotifications((prev) => !prev)}
                        className="relative w-10 h-10 rounded-xl bg-[#141414] border border-white/10 flex items-center justify-center text-gray-300 hover:text-white hover:border-[#00FFD1]/40 transition-colors"
                        aria-label="Notifications"
                    >
                        <Bell className="w-4 h-4" />
                        {unreadCount > 0 && (
                            <span className="absolute top-2.5 right-2.5 w-2 h-2 bg-[#FF3366] rounded-full ring-2 ring-[#0E0E0E] animate-pulse shadow-[0_0_8px_#FF3366]" />
                        )}
                    </button>

                    {showNotifications && (
                        <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-[#141414] border border-white/10 rounded-2xl shadow-2xl p-4 z-50">
                            <div className="flex items-center justify-between pb-3 border-b border-white/10">
                                <div className="flex items-center gap-2">
                                    <h4 className="text-sm font-bold text-white">Console Alerts</h4>
                                    {unreadCount > 0 && (
                                        <span className="text-[10px] bg-[#00FFD1]/20 text-[#00FFD1] font-mono font-bold px-2 py-0.5 rounded-full border border-[#00FFD1]/30">
                                            {unreadCount} NEW
                                        </span>
                                    )}
                                </div>
                                {unreadCount > 0 && (
                                    <button
                                        onClick={markAllRead}
                                        className="text-xs text-[#00FFD1] hover:underline font-mono"
                                    >
                                        Mark read
                                    </button>
                                )}
                            </div>

                            <div className="mt-3 space-y-2 max-h-72 overflow-y-auto">
                                {notifications.length === 0 ? (
                                    <p className="text-center text-xs text-gray-500 font-mono py-6">
                                        No alerts right now.
                                    </p>
                                ) : (
                                    notifications.map((n) => {
                                        const Icon = n.icon;
                                        return (
                                            <button
                                                key={n.id}
                                                onClick={() => {
                                                    setReadIds((prev) => new Set(prev).add(n.id));
                                                    setShowNotifications(false);
                                                    if (onSelectTab && n.targetTab) onSelectTab(n.targetTab);
                                                }}
                                                className={`w-full text-left p-3 rounded-xl border transition-colors flex items-start gap-3 ${
                                                    n.unread
                                                        ? 'bg-[#181818] border-[#00FFD1]/20'
                                                        : 'bg-[#101010] border-transparent'
                                                }`}
                                            >
                                                <div
                                                    className={`w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0 ${n.color}`}
                                                >
                                                    <Icon className="w-4 h-4" />
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-xs font-semibold text-white">{n.title}</p>
                                                    <p className="text-[11px] text-gray-400 truncate mt-0.5">{n.desc}</p>
                                                    <span className="text-[10px] text-gray-500 font-mono mt-1 block">
                                                        {n.time}
                                                    </span>
                                                </div>
                                            </button>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    )}
                </div>

                {/* Profile Section */}
                <div className="relative" ref={profileRef}>
                    <button
                        onClick={() => setShowProfileMenu((prev) => !prev)}
                        className="flex items-center gap-2.5 p-1.5 sm:px-2.5 sm:py-1.5 rounded-xl bg-[#141414] border border-white/10 hover:border-[#00FFD1]/40 transition-colors"
                        aria-label="User profile menu"
                    >
                        <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[#00FFD1] to-[#00A896] text-black font-black flex items-center justify-center text-xs shadow-md shadow-[#00FFD1]/20">
                            {initials}
                        </div>
                        <div className="hidden sm:block text-left">
                            <p className="text-xs font-bold text-white leading-tight capitalize">{displayName}</p>
                            <p className="text-[10px] font-mono text-[#00FFD1] font-bold uppercase tracking-wider leading-tight">
                                ● ADMIN
                            </p>
                        </div>
                        <ChevronDown className="w-3.5 h-3.5 text-gray-400 hidden sm:block" />
                    </button>

                    {showProfileMenu && (
                        <div className="absolute right-0 mt-2 w-56 bg-[#141414] border border-white/10 rounded-2xl shadow-2xl p-2 z-50">
                            <div className="px-3 py-2.5 border-b border-white/10">
                                <p className="text-xs font-bold text-white capitalize">{displayName}</p>
                                <p className="text-[11px] text-[#00FFD1] font-mono truncate">
                                    {displayEmail}
                                </p>
                            </div>

                            <div className="py-1">
                                <button
                                    onClick={() => {
                                        setShowProfileMenu(false);
                                        if (onViewStore) onViewStore();
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                                >
                                    <Store className="w-3.5 h-3.5 text-[#00FFD1]" />
                                    <span>View Hexify Store</span>
                                </button>
                                <button
                                    onClick={() => {
                                        setShowProfileMenu(false);
                                        navigate('/profile');
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                                >
                                    <User className="w-3.5 h-3.5 text-gray-400" />
                                    <span>Admin Profile</span>
                                </button>
                                <button
                                    onClick={() => {
                                        setShowProfileMenu(false);
                                        if (onSelectTab) onSelectTab('settings');
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-gray-300 hover:text-white hover:bg-white/5 transition-colors"
                                >
                                    <Settings className="w-3.5 h-3.5 text-gray-400" />
                                    <span>System Config</span>
                                </button>
                            </div>

                            <div className="pt-1 border-t border-white/10">
                                <button
                                    onClick={() => {
                                        setShowProfileMenu(false);
                                        if (onLogout) onLogout();
                                    }}
                                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#FF3366] hover:bg-[#FF3366]/10 transition-colors"
                                >
                                    <LogOut className="w-3.5 h-3.5 text-[#FF3366]" />
                                    <span>Logout Console</span>
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </header>
    );
};

export default Topbar;
