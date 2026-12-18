import React, { useState } from 'react';
import { Plus } from 'lucide-react';
import { CATEGORIES } from '../../../data';
import { useStore } from '../../../context/StoreContext';

const CategoriesView = () => {
    const { products } = useStore();
    const [categories, setCategories] = useState(CATEGORIES);
    const [newCatName, setNewCatName] = useState('');
    const [showAdd, setShowAdd] = useState(false);

    const getCategoryCount = (catId) => {
        return products.filter(p => p.category?.toLowerCase() === catId.toLowerCase()).length;
    };

    const handleAdd = (e) => {
        e.preventDefault();
        if (!newCatName.trim()) return;
        const newCat = {
            id: newCatName.toLowerCase().replace(/\s+/g, '-'),
            name: newCatName.trim(),
            description: 'Hexify tech accessory series',
            count: 0,
            gradient: 'from-cyan-500 to-teal-500',
            image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=800&h=600&fit=crop'
        };
        setCategories([...categories, newCat]);
        setNewCatName('');
        setShowAdd(false);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h2 className="text-xl sm:text-2xl font-black text-white tracking-tight">
                        Product Categories
                    </h2>
                    <p className="text-xs text-gray-400 font-mono mt-1">
                        Hexify hardware catalog taxonomy and product counts
                    </p>
                </div>
                <button
                    onClick={() => setShowAdd(true)}
                    className="btn-primary flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-mono font-bold self-start sm:self-auto"
                >
                    <Plus className="w-4 h-4" />
                    <span>NEW CATEGORY</span>
                </button>
            </div>

            {showAdd && (
                <form onSubmit={handleAdd} className="p-4 bg-[#121212] border border-white/10 rounded-2xl flex items-center gap-3 font-mono">
                    <input
                        type="text"
                        required
                        value={newCatName}
                        onChange={(e) => setNewCatName(e.target.value)}
                        placeholder="ENTER CATEGORY NAME..."
                        className="bg-[#0A0A0A] border border-white/10 text-xs text-white rounded-xl px-3 py-2 outline-none focus:border-[#00FFD1] flex-1"
                    />
                    <button type="submit" className="btn-primary px-4 py-2 text-xs font-bold rounded-xl">SAVE</button>
                    <button type="button" onClick={() => setShowAdd(false)} className="px-3 py-2 bg-[#181818] border border-white/10 text-gray-400 hover:text-white text-xs rounded-xl">CANCEL</button>
                </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {categories.map((c) => (
                    <div key={c.id} className="bg-[#121212] border border-white/10 rounded-2xl overflow-hidden shadow-xl hover:border-[#00FFD1]/40 transition-all flex flex-col justify-between group">
                        <div className="h-36 relative overflow-hidden bg-black">
                            <img
                                src={c.image}
                                alt={c.name}
                                className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500 opacity-80"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#121212] via-transparent to-transparent" />
                            <span className="absolute top-3 right-3 font-mono font-black text-xs bg-black/80 backdrop-blur-md text-[#00FFD1] border border-[#00FFD1]/30 px-2.5 py-1 rounded-full">
                                {getCategoryCount(c.id)} PRODUCTS
                            </span>
                        </div>

                        <div className="p-5 flex flex-col justify-between flex-1">
                            <div>
                                <h4 className="font-black text-white text-base tracking-tight">{c.name}</h4>
                                <p className="text-xs text-gray-400 mt-1">{c.description}</p>
                            </div>

                            <div className="pt-4 mt-4 border-t border-white/5 flex items-center justify-between text-xs font-mono">
                                <span className="text-gray-500">TAXONOMY:</span>
                                <span className="font-bold text-[#00FFD1] uppercase">/{c.id}</span>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
};

export default CategoriesView;
