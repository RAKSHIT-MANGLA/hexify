import React, { useState } from 'react';
import { Save, CheckCircle } from 'lucide-react';

const SettingsView = () => {
    const [saved, setSaved] = useState(false);
    const [settings, setSettings] = useState({
        storeName: 'HEXIFY',
        supportEmail: 'support@hexify.com',
        currency: 'USD ($)',
        timezone: 'UTC (GMT+0)',
        orderNotifications: true,
        lowStockAlerts: true,
        maintenanceMode: false,
    });

    const handleSave = (e) => {
        e.preventDefault();
        setSaved(true);
        setTimeout(() => setSaved(false), 2000);
    };

    return (
        <div className="space-y-6 max-w-4xl font-sans">
            <div>
                <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                    Store Settings
                </h2>
                <p className="text-xs text-gray-400 font-mono mt-1">
                    Configure Hexify store identity, currencies, and automated webhooks
                </p>
            </div>

            <form onSubmit={handleSave} className="bg-[#121212] border border-white/10 rounded-2xl p-6 shadow-xl space-y-5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-mono font-bold text-gray-400 uppercase mb-1.5">Store Name</label>
                        <input
                            type="text"
                            value={settings.storeName}
                            onChange={(e) => setSettings({ ...settings, storeName: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#00FFD1] font-mono"
                        />
                    </div>
                    <div>
                        <label className="block text-xs font-mono font-bold text-gray-400 uppercase mb-1.5">Support Email</label>
                        <input
                            type="email"
                            value={settings.supportEmail}
                            onChange={(e) => setSettings({ ...settings, supportEmail: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#00FFD1] font-mono"
                        />
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                        <label className="block text-xs font-mono font-bold text-gray-400 uppercase mb-1.5">Default Currency</label>
                        <select
                            value={settings.currency}
                            onChange={(e) => setSettings({ ...settings, currency: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#00FFD1] cursor-pointer font-mono"
                        >
                            <option>USD ($)</option>
                            <option>INR (₹)</option>
                            <option>EUR (€)</option>
                            <option>GBP (£)</option>
                        </select>
                    </div>
                    <div>
                        <label className="block text-xs font-mono font-bold text-gray-400 uppercase mb-1.5">Console Timezone</label>
                        <select
                            value={settings.timezone}
                            onChange={(e) => setSettings({ ...settings, timezone: e.target.value })}
                            className="w-full bg-[#0A0A0A] border border-white/10 rounded-xl px-3 py-2 text-xs text-white outline-none focus:border-[#00FFD1] cursor-pointer font-mono"
                        >
                            <option>UTC (GMT+0)</option>
                            <option>Asia/Kolkata (GMT+5:30)</option>
                            <option>America/New_York (EST)</option>
                            <option>Europe/London (GMT)</option>
                        </select>
                    </div>
                </div>

                <div className="pt-4 border-t border-white/5 space-y-3 font-mono text-xs">
                    <label className="flex items-center gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={settings.orderNotifications}
                            onChange={(e) => setSettings({ ...settings, orderNotifications: e.target.checked })}
                            className="w-4 h-4 rounded text-[#00FFD1] bg-[#0A0A0A] border-white/20"
                        />
                        <span className="text-gray-300">Dispatch instant admin notification on new order placement</span>
                    </label>

                    <label className="flex items-center gap-3 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={settings.lowStockAlerts}
                            onChange={(e) => setSettings({ ...settings, lowStockAlerts: e.target.checked })}
                            className="w-4 h-4 rounded text-[#00FFD1] bg-[#0A0A0A] border-white/20"
                        />
                        <span className="text-gray-300">Trigger alert when inventory drops below safety threshold</span>
                    </label>
                </div>

                <div className="pt-4 border-t border-white/10 flex items-center justify-between font-mono">
                    {saved ? (
                        <span className="text-xs font-bold text-[#00FFD1] flex items-center gap-1.5">
                            <CheckCircle className="w-4 h-4" /> SETTINGS SAVED
                        </span>
                    ) : <span />}

                    <button
                        type="submit"
                        className="btn-primary flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold"
                    >
                        <Save className="w-4 h-4" />
                        <span>SAVE CHANGES</span>
                    </button>
                </div>
            </form>
        </div>
    );
};

export default SettingsView;
