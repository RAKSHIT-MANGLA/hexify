import React from 'react';
import {
    LayoutDashboard,
    ShoppingCart,
    Package,
    Users,
    FolderTree,
    BarChart3,
    Boxes,
    Percent,
    Star,
    Settings,
    LogOut,
    X,
} from 'lucide-react';

const NAV_ITEMS = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ShoppingCart },
    { id: 'products', label: 'Products', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'categories', label: 'Categories', icon: FolderTree },
    { id: 'analytics', label: 'Analytics', icon: BarChart3 },
    { id: 'inventory', label: 'Inventory', icon: Boxes },
    { id: 'discounts', label: 'Discounts', icon: Percent },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'settings', label: 'Settings', icon: Settings },
];

const Sidebar = ({ activeTab, onTabChange, mobileOpen, onCloseMobile, onLogout }) => {
    return (
        <>
            {/* Mobile Backdrop */}
            {mobileOpen && (
                <div
                    className="fixed inset-0 bg-black/80 backdrop-blur-md z-40 lg:hidden transition-opacity"
                    onClick={onCloseMobile}
                    aria-hidden="true"
                />
            )}

            {/* Sidebar */}
            <aside
                className={`fixed top-0 bottom-0 left-0 w-[250px] bg-[#0E0E0E] border-r border-white/10 z-50 flex flex-col transition-transform duration-300 ease-in-out ${
                    mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
                }`}
            >
                {/* Brand Header */}
                <div className="h-[76px] px-5 flex items-center justify-between border-b border-white/10 bg-[#0A0A0A]">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#00FFD1] to-[#00A896] flex items-center justify-center text-black font-black text-lg shadow-[0_0_20px_rgba(0,255,209,0.3)]">
                            H
                        </div>
                        <div>
                            <h1 className="font-black text-lg text-white tracking-tighter leading-none flex items-center">
                                HEXIFY<span className="text-[#00FFD1] text-xl leading-none">.</span>
                            </h1>
                            <p className="text-[10px] font-mono font-bold text-gray-500 uppercase tracking-widest mt-1 leading-none">
                                Admin Console
                            </p>
                        </div>
                    </div>

                    <button
                        onClick={onCloseMobile}
                        className="lg:hidden w-8 h-8 rounded-lg flex items-center justify-center text-gray-400 hover:text-white hover:bg-white/5 transition-colors"
                        aria-label="Close menu"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Navigation Items */}
                <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto scrollbar-thin scrollbar-thumb-white/10">
                    <p className="text-[10px] font-mono font-bold text-gray-600 uppercase tracking-widest px-3 mb-2.5">
                        Console Menu
                    </p>
                    {NAV_ITEMS.map((item) => {
                        const Icon = item.icon;
                        const isActive = activeTab === item.id;
                        return (
                            <button
                                key={item.id}
                                onClick={() => {
                                    onTabChange(item.id);
                                    if (onCloseMobile) onCloseMobile();
                                }}
                                className={`w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 group ${
                                    isActive
                                        ? 'bg-[#00FFD1]/10 text-[#00FFD1] border border-[#00FFD1]/30 shadow-[0_0_20px_rgba(0,255,209,0.12)] font-semibold'
                                        : 'text-gray-400 hover:text-white hover:bg-white/5 border border-transparent'
                                }`}
                            >
                                <Icon
                                    className={`w-4 h-4 transition-transform duration-200 ${
                                        isActive
                                            ? 'text-[#00FFD1]'
                                            : 'text-gray-400 group-hover:text-white group-hover:scale-110'
                                    }`}
                                />
                                <span className="tracking-wide">{item.label}</span>
                            </button>
                        );
                    })}
                </nav>

                {/* Bottom Logout */}
                <div className="p-3 border-t border-white/10 bg-[#0A0A0A]">
                    <button
                        onClick={onLogout}
                        className="w-full flex items-center gap-3.5 px-3.5 py-2.5 rounded-xl text-sm font-medium text-gray-400 hover:text-[#FF3366] hover:bg-[#FF3366]/10 transition-all duration-200 group"
                    >
                        <LogOut className="w-4 h-4 text-gray-400 group-hover:text-[#FF3366] group-hover:-translate-x-0.5 transition-transform" />
                        <span>Logout Console</span>
                    </button>
                </div>
            </aside>
        </>
    );
};

export default Sidebar;
