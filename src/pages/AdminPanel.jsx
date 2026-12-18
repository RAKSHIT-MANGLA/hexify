import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { supabase } from '../lib/supabase';
import {
    ShoppingCart,
    DollarSign,
    Users,
    Package,
    AlertTriangle,
    RefreshCw,
} from 'lucide-react';

// Admin Components
import Sidebar from '../components/admin/Sidebar';
import Topbar from '../components/admin/Topbar';
import DashboardHeader from '../components/admin/DashboardHeader';
import StatCard from '../components/admin/StatCard';
import SalesOverview from '../components/admin/SalesOverview';
import OrderStatusChart from '../components/admin/OrderStatusChart';
import RecentOrders from '../components/admin/RecentOrders';
import TopSellingProducts from '../components/admin/TopSellingProducts';

// Sub Views
import OrdersView from '../components/admin/views/OrdersView';
import ProductsView from '../components/admin/views/ProductsView';
import CustomersView from '../components/admin/views/CustomersView';
import CategoriesView from '../components/admin/views/CategoriesView';
import AnalyticsView from '../components/admin/views/AnalyticsView';
import InventoryView from '../components/admin/views/InventoryView';
import DiscountsView from '../components/admin/views/DiscountsView';
import ReviewsView from '../components/admin/views/ReviewsView';
import SettingsView from '../components/admin/views/SettingsView';

const getRangeBounds = (timeRange) => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    switch (timeRange) {
        case 'Today': {
            const prevStart = new Date(startOfToday);
            prevStart.setDate(prevStart.getDate() - 1);
            return { currentStart: startOfToday, prevStart, prevEnd: startOfToday };
        }
        case 'This Week': {
            const currentStart = new Date(startOfToday);
            currentStart.setDate(currentStart.getDate() - currentStart.getDay());
            const prevStart = new Date(currentStart);
            prevStart.setDate(prevStart.getDate() - 7);
            return { currentStart, prevStart, prevEnd: currentStart };
        }
        case 'This Month': {
            const currentStart = new Date(now.getFullYear(), now.getMonth(), 1);
            const prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            return { currentStart, prevStart, prevEnd: currentStart };
        }
        case 'This Year': {
            const currentStart = new Date(now.getFullYear(), 0, 1);
            const prevStart = new Date(now.getFullYear() - 1, 0, 1);
            return { currentStart, prevStart, prevEnd: currentStart };
        }
        default:
            return { currentStart: null, prevStart: null, prevEnd: null };
    }
};

const formatGrowth = (current, previous, currentStart) => {
    if (!currentStart) return current > 0 ? '+100%' : '+0%';
    if (previous === 0) return current > 0 ? '+100%' : '+0%';
    const pct = Math.round(((current - previous) / previous) * 100);
    return `${pct >= 0 ? '+' : ''}${pct}%`;
};

const buildSparkline = (items, valueSelector) => {
    if (!items || items.length === 0) return [0, 0, 0, 0, 0, 0];
    const sorted = [...items].sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
    let running = 0;
    const points = sorted.map((item) => {
        running += valueSelector(item);
        return running;
    });
    if (points.length === 1) return [0, points[0], points[0], points[0]];
    return points.slice(-10);
};

const AdminPanel = () => {
    const { user, logout } = useStore();
    const navigate = useNavigate();

    const [activeTab, setActiveTab] = useState('dashboard');
    const [mobileOpen, setMobileOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [timeRange, setTimeRange] = useState('All Time');

    const [orders, setOrders] = useState([]);
    const [profiles, setProfiles] = useState([]);
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dbError, setDbError] = useState('');

    // Protect route
    useEffect(() => {
        if (!user || user.role !== 'admin') {
            navigate('/login');
        }
    }, [user, navigate]);

    const fetchDashboardData = useCallback(async () => {
        if (!user || user.role !== 'admin') return;
        setDbError('');

        const [ordersRes, profilesRes, productsRes] = await Promise.all([
            supabase.from('orders').select('*').order('created_at', { ascending: false }),
            supabase.from('profiles').select('*').order('created_at', { ascending: false }),
            supabase.from('products').select('*').order('created_at', { ascending: false }),
        ]);

        const errors = [ordersRes.error, profilesRes.error, productsRes.error].filter(Boolean);
        if (errors.length > 0) {
            setDbError(errors.map(e => e.message).join(' | '));
        }

        if (ordersRes.data) setOrders(ordersRes.data);
        if (profilesRes.data) setProfiles(profilesRes.data);
        if (productsRes.data) setProducts(productsRes.data);
        setLoading(false);
    }, [user]);

    useEffect(() => {
        if (!user || user.role !== 'admin') return;
        fetchDashboardData();

        const channel = supabase
            .channel('admin-dashboard-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, fetchDashboardData)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, fetchDashboardData)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, fetchDashboardData)
            .subscribe();

        return () => supabase.removeChannel(channel);
    }, [user, fetchDashboardData]);

    // Derive combined customer list (registered profiles + unique guest order buyers)
    const allCustomers = useMemo(() => {
        const registeredEmails = new Set(
            profiles.map(p => (p.email || '').trim().toLowerCase()).filter(Boolean)
        );
        const guestMap = new Map();

        orders.forEach((o) => {
            if (o.user_id) return;
            const email = (o.customer_email || '').trim().toLowerCase();
            if (!email || registeredEmails.has(email)) return;
            const existing = guestMap.get(email);
            if (!existing || new Date(o.created_at) < new Date(existing.created_at)) {
                guestMap.set(email, {
                    id: `guest-${email}`,
                    name: o.customer_name || email.split('@')[0],
                    email,
                    role: 'guest',
                    status: 'Guest',
                    created_at: o.created_at,
                });
            }
        });

        return [...profiles, ...Array.from(guestMap.values())];
    }, [profiles, orders]);

    const stats = useMemo(() => {
        const { currentStart, prevStart, prevEnd } = getRangeBounds(timeRange);

        const inCurrent = (row) => !currentStart || new Date(row.created_at) >= currentStart;
        const inPrev = (row) => prevStart && prevEnd && new Date(row.created_at) >= prevStart && new Date(row.created_at) < prevEnd;

        const curOrders = orders.filter(inCurrent);
        const prevOrders = orders.filter(inPrev);

        const curActiveOrders = curOrders.filter(o => o.status !== 'Cancelled');
        const prevActiveOrders = prevOrders.filter(o => o.status !== 'Cancelled');

        const curRevenue = curActiveOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);
        const prevRevenue = prevActiveOrders.reduce((sum, o) => sum + Number(o.total || 0), 0);

        const curCustomers = allCustomers.filter(inCurrent);
        const prevCustomers = allCustomers.filter(inPrev);

        const curProducts = products.filter(inCurrent);
        const prevProducts = products.filter(inPrev);

        return {
            orders: loading ? '—' : curOrders.length.toLocaleString(),
            revenue: loading ? '—' : `$${curRevenue.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
            customers: loading ? '—' : curCustomers.length.toLocaleString(),
            products: loading ? '—' : curProducts.length.toLocaleString(),
            ordersGrowth: formatGrowth(curOrders.length, prevOrders.length, currentStart),
            revenueGrowth: formatGrowth(curRevenue, prevRevenue, currentStart),
            customersGrowth: formatGrowth(curCustomers.length, prevCustomers.length, currentStart),
            productsGrowth: formatGrowth(curProducts.length, prevProducts.length, currentStart),
            ordersSpark: buildSparkline(curOrders, () => 1),
            revenueSpark: buildSparkline(curActiveOrders, (o) => Number(o.total || 0)),
            customersSpark: buildSparkline(curCustomers, () => 1),
            productsSpark: buildSparkline(curProducts, () => 1),
        };
    }, [orders, allCustomers, products, timeRange, loading]);

    if (!user || user.role !== 'admin') {
        return null;
    }

    const handleLogout = async () => {
        await logout();
        navigate('/login');
    };

    const handleViewStore = () => {
        navigate('/');
    };

    return (
        <div className="min-h-screen bg-[#0A0A0A] text-slate-100 font-['Archivo',sans-serif] antialiased flex flex-col selection:bg-[#00FFD1] selection:text-black">
            {/* Left Fixed Sidebar */}
            <Sidebar
                activeTab={activeTab}
                onTabChange={setActiveTab}
                mobileOpen={mobileOpen}
                onCloseMobile={() => setMobileOpen(false)}
                onLogout={handleLogout}
            />

            {/* Top Fixed Header */}
            <Topbar
                onOpenMobile={() => setMobileOpen(true)}
                searchQuery={searchQuery}
                onSearchChange={setSearchQuery}
                onLogout={handleLogout}
                onViewStore={handleViewStore}
                onSelectTab={setActiveTab}
                orders={orders}
                products={products}
            />

            {/* Main Content Area */}
            <main className="flex-1 lg:ml-[250px] pt-[76px] transition-all duration-300">
                <div className="p-4 sm:p-6 lg:p-7 max-w-[1600px] mx-auto space-y-6">
                    {dbError && (
                        <div className="bg-[#FF3366]/10 border border-[#FF3366]/30 text-[#FF3366] rounded-2xl px-4 py-3 flex items-center justify-between gap-3 text-xs font-mono">
                            <div className="flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 flex-shrink-0" />
                                <span>Database error: {dbError}</span>
                            </div>
                            <button
                                onClick={fetchDashboardData}
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#FF3366]/20 hover:bg-[#FF3366]/30 transition-colors"
                            >
                                <RefreshCw className="w-3 h-3" />
                                <span>RETRY</span>
                            </button>
                        </div>
                    )}

                    {activeTab === 'dashboard' && (
                        <>
                            {/* Heading & Segmented Time Filter */}
                            <DashboardHeader
                                timeRange={timeRange}
                                onTimeRangeChange={setTimeRange}
                                userName={user?.name}
                            />

                            {/* Four KPI Summary Cards */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                                <StatCard
                                    icon={ShoppingCart}
                                    title="Total Orders"
                                    value={stats.orders}
                                    growth={stats.ordersGrowth}
                                    sparklineData={stats.ordersSpark}
                                    colorTheme="accent"
                                />
                                <StatCard
                                    icon={DollarSign}
                                    title="Total Revenue"
                                    value={stats.revenue}
                                    growth={stats.revenueGrowth}
                                    sparklineData={stats.revenueSpark}
                                    colorTheme="green"
                                />
                                <StatCard
                                    icon={Users}
                                    title="Total Customers"
                                    value={stats.customers}
                                    growth={stats.customersGrowth}
                                    sparklineData={stats.customersSpark}
                                    colorTheme="blue"
                                />
                                <StatCard
                                    icon={Package}
                                    title="Total Products"
                                    value={stats.products}
                                    growth={stats.productsGrowth}
                                    sparklineData={stats.productsSpark}
                                    colorTheme="pink"
                                />
                            </div>

                            {/* Row 1: Sales Overview & Order Status */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                <div className="lg:col-span-8">
                                    <SalesOverview orders={orders} />
                                </div>
                                <div className="lg:col-span-4">
                                    <OrderStatusChart orders={orders} totalOrders={stats.orders} />
                                </div>
                            </div>

                            {/* Row 2: Recent Orders & Top Selling Products */}
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                                <div className="lg:col-span-8">
                                    <RecentOrders
                                        onViewAll={() => setActiveTab('orders')}
                                        filterText={searchQuery}
                                    />
                                </div>
                                <div className="lg:col-span-4">
                                    <TopSellingProducts
                                        orders={orders}
                                        products={products}
                                        onViewAll={() => setActiveTab('products')}
                                        filterText={searchQuery}
                                    />
                                </div>
                            </div>
                        </>
                    )}

                    {/* Sub Views for Sidebar Navigation */}
                    {activeTab === 'orders' && <OrdersView externalSearch={searchQuery} onDataChange={fetchDashboardData} />}
                    {activeTab === 'products' && <ProductsView externalSearch={searchQuery} onDataChange={fetchDashboardData} />}
                    {activeTab === 'customers' && <CustomersView externalSearch={searchQuery} onDataChange={fetchDashboardData} />}
                    {activeTab === 'categories' && <CategoriesView />}
                    {activeTab === 'analytics' && <AnalyticsView orders={orders} profiles={profiles} products={products} />}
                    {activeTab === 'inventory' && <InventoryView onDataChange={fetchDashboardData} />}
                    {activeTab === 'discounts' && <DiscountsView />}
                    {activeTab === 'reviews' && <ReviewsView />}
                    {activeTab === 'settings' && <SettingsView />}
                </div>
            </main>
        </div>
    );
};

export default AdminPanel;
