import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import User from './models/User.js';
import Order from './models/Order.js';
import Product from './models/Product.js';
import authMiddleware from './middleware/auth.js';

dotenv.config();

const app = express();
const defaultProducts = [
    { id: 1, name: 'AeroMesh Pro', category: 'headphones', price: 299, image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600', description: 'Premium wireless headphones with spatial audio and ANC', stock: 15, trending: true },
    { id: 2, name: 'SonicWave Elite', category: 'headphones', price: 349, image: 'https://images.unsplash.com/photo-1545127398-14699f92334b?w=600', description: 'Studio-grade over-ear headphones', stock: 12, trending: false },
    { id: 3, name: 'BassMaster Pro', category: 'headphones', price: 279, image: 'https://images.unsplash.com/photo-1484704849700-f032a568e944?w=600', description: 'Deep bass wireless headphones', stock: 20, trending: false },
    { id: 4, name: 'Infinity Buds', category: 'earbuds', price: 149, image: 'https://images.unsplash.com/photo-1572569511254-d8f925fe2cbb?w=600', description: 'True wireless earbuds with active noise cancellation', stock: 25, trending: true },
    { id: 5, name: 'CrystalSound Mini', category: 'earbuds', price: 129, image: 'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=600', description: 'Compact earbuds with premium sound quality', stock: 30, trending: false },
    { id: 6, name: 'SportFit Pro', category: 'earbuds', price: 169, image: 'https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7?w=600', description: 'Waterproof sports earbuds with secure fit', stock: 18, trending: false },
    { id: 7, name: 'UltraBook X1', category: 'laptops', price: 1299, image: 'https://images.unsplash.com/photo-1496181133206-80ce9b88a853?w=600', description: 'Professional ultrabook with 16GB RAM', stock: 8, trending: true },
    { id: 8, name: 'CreatorPro 15', category: 'laptops', price: 1599, image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=600', description: 'High-performance laptop for content creators', stock: 5, trending: false },
    { id: 9, name: 'GamingBook Elite', category: 'laptops', price: 1899, image: 'https://images.unsplash.com/photo-1603302576837-37561b2e2302?w=600', description: 'Gaming laptop with RTX 4070 graphics', stock: 6, trending: false },
    { id: 10, name: 'Sonic Mouse Pro', category: 'mice', price: 89, image: 'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?w=600', description: 'Wireless gaming mouse with 20000 DPI sensor', stock: 30, trending: false },
    { id: 11, name: 'VelocityX RGB', category: 'mice', price: 79, image: 'https://images.unsplash.com/photo-1613141411244-0e4ac09bf7b1?w=600', description: 'RGB gaming mouse with customizable buttons', stock: 25, trending: true },
    { id: 12, name: 'PrecisionPro Elite', category: 'mice', price: 99, image: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?w=600', description: 'Ultra-light wireless gaming mouse', stock: 22, trending: false }
];

const memoryUsers = [];
const memoryOrders = [];
let useMemoryStore = false;

const config = {
    jwtSecret: process.env.JWT_SECRET || 'nextron_super_secret_jwt_key_change_in_production'
};

const findMemoryUserByEmail = (email) => memoryUsers.find((user) => user.email.toLowerCase() === String(email).toLowerCase());
const findMemoryUserById = (id) => memoryUsers.find((user) => String(user.id) === String(id));

const serializeUser = (user) => ({
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role || 'user'
});

// Middleware
app.use(cors());
app.use(express.json());

// Database connection
const connectDB = async () => {
    try {
        await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/hexify');
        console.log('MongoDB connected successfully');
        useMemoryStore = false;

        // Seed default products if DB is empty
        const count = await Product.countDocuments();
        if (count === 0) {
            await Product.insertMany(defaultProducts);
            console.log(`Seeded ${defaultProducts.length} default products into MongoDB`);
        }
    } catch (error) {
        console.warn('MongoDB unavailable, switching to in-memory mode:', error.message);
        useMemoryStore = true;
    }
};

connectDB();

const signToken = (user) => jwt.sign({ user }, config.jwtSecret, { expiresIn: '7d' });

// Routes
app.post('/api/auth/signup', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        if (useMemoryStore) {
            const existedUser = findMemoryUserByEmail(email);
            if (existedUser) {
                return res.status(400).json({ error: 'EMAIL_EXISTS', message: 'User already exists with this email.' });
            }

            const hashedPassword = await bcrypt.hash(password, 10);
            const user = {
                id: `memory-${Date.now()}`,
                name,
                email: email.toLowerCase(),
                password: hashedPassword,
                role: 'user',
                cart: [],
                wishlist: []
            };
            memoryUsers.push(user);

            const payload = { user: serializeUser(user) };
            return res.status(201).json({ token: signToken(payload.user), user: payload.user });
        }

        let user = await User.findOne({ email: email.toLowerCase() });
        if (user) {
            return res.status(400).json({ error: 'EMAIL_EXISTS', message: 'User already exists with this email.' });
        }

        const salt = await bcrypt.genSalt(10);
        const hashedPassword = await bcrypt.hash(password, salt);

        user = new User({
            name,
            email: email.toLowerCase(),
            password: hashedPassword,
        });

        await user.save();

        const payload = {
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role
            }
        };

        const token = signToken(payload.user);
        return res.status(201).json({ token, user: payload.user });
    } catch (error) {
        console.error(error.message);
        res.status(500).send('Server error');
    }
});

app.post('/api/auth/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if ((email === 'admin@hexify.com' || email === 'admin@nextron.com') && password === 'admin') {
            const adminUser = { id: 'admin', name: 'Admin User', email, role: 'admin' };
            const token = signToken(adminUser);
            return res.json({ token, user: adminUser });
        }

        if (useMemoryStore) {
            const user = findMemoryUserByEmail(email);
            if (!user) {
                return res.status(400).json({ error: 'USER_NOT_FOUND', message: 'No account found with this email.' });
            }

            if (user.blocked) {
                return res.status(403).json({ error: 'ACCOUNT_BLOCKED', message: 'Your account has been blocked by an administrator.' });
            }

            const isMatch = await bcrypt.compare(password, user.password);
            if (!isMatch) {
                return res.status(400).json({ error: 'WRONG_PASSWORD', message: 'Incorrect password.' });
            }

            const payload = { user: serializeUser(user) };
            return res.json({ token: signToken(payload.user), user: payload.user });
        }

        const user = await User.findOne({ email: email.toLowerCase() });
        if (!user) {
            return res.status(400).json({ error: 'USER_NOT_FOUND', message: 'No account found with this email.' });
        }

        if (user.blocked) {
            return res.status(403).json({ error: 'ACCOUNT_BLOCKED', message: 'Your account has been blocked by an administrator.' });
        }

        const isMatch = await bcrypt.compare(password, user.password);
        if (!isMatch) {
            return res.status(400).json({ error: 'WRONG_PASSWORD', message: 'Incorrect password.' });
        }

        const payload = {
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role
            }
        };

        return res.json({ token: signToken(payload.user), user: payload.user });
    } catch (error) {
        console.error(error.message);
        res.status(500).send('Server error');
    }
});

// User Data Routes
app.get('/api/user/data', authMiddleware, async (req, res) => {
    try {
        if (req.user.id === 'admin') {
            return res.json({ cart: [], wishlist: [], orders: [] });
        }

        if (useMemoryStore) {
            const user = findMemoryUserById(req.user.id);
            if (!user) return res.status(404).json({ msg: 'User not found' });
            const orders = memoryOrders.filter((order) => String(order.user) === String(user.id));
            return res.json({ cart: user.cart || [], wishlist: user.wishlist || [], orders: orders.sort((a, b) => new Date(b.date) - new Date(a.date)) });
        }

        const user = await User.findById(req.user.id).select('-password');
        if (!user) return res.status(404).json({ msg: 'User not found' });

        const orders = await Order.find({ user: req.user.id }).sort({ date: -1 });

        return res.json({
            cart: user.cart,
            wishlist: user.wishlist,
            orders
        });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

app.put('/api/user/cart', authMiddleware, async (req, res) => {
    try {
        if (req.user.id === 'admin') return res.json({ msg: 'Cart updated (admin skip)' });
        if (useMemoryStore) {
            const user = findMemoryUserById(req.user.id);
            if (!user) return res.status(404).json({ msg: 'User not found' });
            user.cart = req.body.cart || [];
            return res.json({ msg: 'Cart updated' });
        }

        const { cart } = req.body;
        await User.findByIdAndUpdate(req.user.id, { cart });
        return res.json({ msg: 'Cart updated' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

app.put('/api/user/wishlist', authMiddleware, async (req, res) => {
    try {
        if (req.user.id === 'admin') return res.json({ msg: 'Wishlist updated (admin skip)' });
        if (useMemoryStore) {
            const user = findMemoryUserById(req.user.id);
            if (!user) return res.status(404).json({ msg: 'User not found' });
            user.wishlist = req.body.wishlist || [];
            return res.json({ msg: 'Wishlist updated' });
        }

        const { wishlist } = req.body;
        await User.findByIdAndUpdate(req.user.id, { wishlist });
        return res.json({ msg: 'Wishlist updated' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

app.post('/api/user/order', authMiddleware, async (req, res) => {
    try {
        const { items, total, customerInfo, date } = req.body;

        if (useMemoryStore) {
            if (req.user.id === 'admin') {
                const fakeOrder = { ...req.body, id: Date.now(), status: 'Processing' };
                for (const item of fakeOrder.items) {
                    const product = defaultProducts.find((entry) => entry.id === item.id);
                    if (product) product.stock = Math.max(0, product.stock - item.quantity);
                }
                return res.json(fakeOrder);
            }

            const user = findMemoryUserById(req.user.id);
            if (!user) return res.status(404).json({ msg: 'User not found' });

            const newOrder = {
                id: Date.now(),
                user: req.user.id,
                items,
                total,
                customerInfo,
                date,
                status: 'Processing'
            };
            memoryOrders.unshift(newOrder);
            user.cart = [];

            for (const item of items) {
                const product = defaultProducts.find((entry) => entry.id === item.id);
                if (product) product.stock = Math.max(0, product.stock - item.quantity);
            }

            return res.json(newOrder);
        }

        if (req.user.id === 'admin') {
            const fakeOrder = { ...req.body, id: Date.now(), status: 'Processing' };
            for (const item of fakeOrder.items) {
                await Product.findOneAndUpdate(
                    { id: item.id },
                    { $inc: { stock: -item.quantity } }
                );
            }
            return res.json(fakeOrder);
        }

        const newOrder = new Order({
            user: req.user.id,
            items,
            total,
            customerInfo,
            date
        });

        const order = await newOrder.save();

        for (const item of items) {
            await Product.findOneAndUpdate(
                { id: item.id },
                { $inc: { stock: -item.quantity } }
            );
        }

        await User.findByIdAndUpdate(req.user.id, { cart: [] });

        return res.json(order);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// Product Routes
app.get('/api/products', async (req, res) => {
    try {
        if (useMemoryStore) {
            return res.json(defaultProducts);
        }

        const products = await Product.find({});
        return res.json(products);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

app.get('/api/products/trending', async (req, res) => {
    try {
        if (useMemoryStore) {
            return res.json(defaultProducts.filter((product) => product.trending));
        }

        const trendingProducts = await Product.find({ trending: true });
        return res.json(trendingProducts);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// ─── Admin Middleware ─────────────────────────────────────────────────────────
const adminMiddleware = (req, res, next) => {
    if (!req.user || req.user.role !== 'admin') {
        return res.status(403).json({ msg: 'Admin access required' });
    }
    next();
};

// ─── Admin: Stats Route ───────────────────────────────────────────────────────

// GET /api/admin/stats — Dashboard stats with chart data
app.get('/api/admin/stats', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        // Build last-7-days labels
        const days = Array.from({ length: 7 }, (_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - (6 - i));
            return d.toISOString().slice(0, 10);
        });

        if (useMemoryStore) {
            const totalRevenue = memoryOrders.reduce((sum, o) => sum + (o.total || 0), 0);
            const statusCounts = memoryOrders.reduce((acc, o) => {
                acc[o.status] = (acc[o.status] || 0) + 1;
                return acc;
            }, {});
            const dailyRevenue = days.map(day => ({
                date: day,
                revenue: memoryOrders.filter(o => o.date && o.date.slice(0, 10) === day).reduce((s, o) => s + (o.total || 0), 0),
                orders: memoryOrders.filter(o => o.date && o.date.slice(0, 10) === day).length,
            }));
            // Category breakdown from defaultProducts
            const categoryMap = defaultProducts.reduce((acc, p) => { acc[p.category] = (acc[p.category] || 0) + 1; return acc; }, {});
            return res.json({
                totalUsers: memoryUsers.length,
                totalOrders: memoryOrders.length,
                totalProducts: defaultProducts.length,
                totalRevenue,
                statusCounts,
                dailyRevenue,
                categoryBreakdown: categoryMap,
                recentOrders: memoryOrders.slice(0, 5),
                lowStockProducts: defaultProducts.filter(p => p.stock <= 5),
            });
        }

        const [totalUsers, totalOrders, totalProducts, orders, products] = await Promise.all([
            User.countDocuments(),
            Order.countDocuments(),
            Product.countDocuments(),
            Order.find({}).sort({ date: -1 }),
            Product.find({}, { category: 1 }),
        ]);

        const totalRevenue = orders.reduce((sum, o) => sum + (o.total || 0), 0);
        const statusCounts = orders.reduce((acc, o) => {
            acc[o.status] = (acc[o.status] || 0) + 1;
            return acc;
        }, {});
        const dailyRevenue = days.map(day => ({
            date: day,
            revenue: orders.filter(o => o.date && o.date.slice(0, 10) === day).reduce((s, o) => s + (o.total || 0), 0),
            orders: orders.filter(o => o.date && o.date.slice(0, 10) === day).length,
        }));
        const categoryBreakdown = products.reduce((acc, p) => { acc[p.category] = (acc[p.category] || 0) + 1; return acc; }, {});
        const lowStockProducts = await Product.find({ stock: { $lte: 5 } });

        return res.json({
            totalUsers,
            totalOrders,
            totalProducts,
            totalRevenue,
            statusCounts,
            dailyRevenue,
            categoryBreakdown,
            recentOrders: orders.slice(0, 5),
            lowStockProducts,
        });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// ─── Admin: User Routes ───────────────────────────────────────────────────────

// GET /api/admin/users — List all users
app.get('/api/admin/users', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        if (useMemoryStore) {
            return res.json(memoryUsers.map(u => ({ id: u.id, name: u.name, email: u.email, role: u.role, blocked: u.blocked || false, createdAt: new Date().toISOString() })));
        }
        const users = await User.find({}, '-password').sort({ createdAt: -1 });
        return res.json(users);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// PUT /api/admin/users/:id/block — Toggle block status
app.put('/api/admin/users/:id/block', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        if (req.params.id === 'admin') return res.status(400).json({ msg: 'Cannot block admin' });

        if (useMemoryStore) {
            const user = findMemoryUserById(req.params.id);
            if (!user) return res.status(404).json({ msg: 'User not found' });
            user.blocked = !user.blocked;
            return res.json({ blocked: user.blocked });
        }

        const user = await User.findById(req.params.id);
        if (!user) return res.status(404).json({ msg: 'User not found' });
        user.blocked = !user.blocked;
        await user.save();
        return res.json({ blocked: user.blocked });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// DELETE /api/admin/users/:id — Delete a user
app.delete('/api/admin/users/:id', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        if (req.params.id === 'admin') return res.status(400).json({ msg: 'Cannot delete admin' });

        if (useMemoryStore) {
            const idx = memoryUsers.findIndex(u => String(u.id) === String(req.params.id));
            if (idx === -1) return res.status(404).json({ msg: 'User not found' });
            memoryUsers.splice(idx, 1);
            return res.json({ msg: 'User deleted' });
        }

        const deleted = await User.findByIdAndDelete(req.params.id);
        if (!deleted) return res.status(404).json({ msg: 'User not found' });
        return res.json({ msg: 'User deleted' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// ─── Admin: Product Routes ────────────────────────────────────────────────────

// POST /api/admin/products — Add a new product
app.post('/api/admin/products', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { name, category, price, image, description, stock, trending } = req.body;

        if (!name || !category || price === undefined || !image || !description || stock === undefined) {
            return res.status(400).json({ msg: 'All fields are required' });
        }

        if (useMemoryStore) {
            const newId = defaultProducts.length > 0 ? Math.max(...defaultProducts.map(p => p.id)) + 1 : 1;
            const newProduct = { id: newId, name, category, price: Number(price), image, description, stock: Number(stock), trending: !!trending };
            defaultProducts.push(newProduct);
            return res.status(201).json(newProduct);
        }

        const lastProduct = await Product.findOne().sort({ id: -1 });
        const newId = lastProduct ? lastProduct.id + 1 : 1;
        const newProduct = new Product({ id: newId, name, category, price: Number(price), image, description, stock: Number(stock), trending: !!trending });
        await newProduct.save();
        return res.status(201).json(newProduct);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// PUT /api/admin/products/:id — Edit a product
app.put('/api/admin/products/:id', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const productId = Number(req.params.id);
        const { name, category, price, image, description, stock, trending } = req.body;

        if (useMemoryStore) {
            const idx = defaultProducts.findIndex(p => p.id === productId);
            if (idx === -1) return res.status(404).json({ msg: 'Product not found' });
            defaultProducts[idx] = { ...defaultProducts[idx], name, category, price: Number(price), image, description, stock: Number(stock), trending: !!trending };
            return res.json(defaultProducts[idx]);
        }

        const updated = await Product.findOneAndUpdate(
            { id: productId },
            { name, category, price: Number(price), image, description, stock: Number(stock), trending: !!trending },
            { new: true }
        );
        if (!updated) return res.status(404).json({ msg: 'Product not found' });
        return res.json(updated);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// DELETE /api/admin/products/:id — Delete a product
app.delete('/api/admin/products/:id', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const productId = Number(req.params.id);

        if (useMemoryStore) {
            const idx = defaultProducts.findIndex(p => p.id === productId);
            if (idx === -1) return res.status(404).json({ msg: 'Product not found' });
            defaultProducts.splice(idx, 1);
            return res.json({ msg: 'Product deleted' });
        }

        const deleted = await Product.findOneAndDelete({ id: productId });
        if (!deleted) return res.status(404).json({ msg: 'Product not found' });
        return res.json({ msg: 'Product deleted' });
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// ─── Admin: Order Routes ──────────────────────────────────────────────────────

// GET /api/admin/orders — Get ALL orders (admin view)
app.get('/api/admin/orders', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        if (useMemoryStore) {
            return res.json(memoryOrders.sort((a, b) => new Date(b.date) - new Date(a.date)));
        }

        const orders = await Order.find({}).sort({ date: -1 });
        return res.json(orders);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// PUT /api/admin/orders/:id — Update order status
app.put('/api/admin/orders/:id', authMiddleware, adminMiddleware, async (req, res) => {
    try {
        const { status } = req.body;
        const validStatuses = ['Processing', 'Shipped', 'Delivered', 'Cancelled'];
        if (!validStatuses.includes(status)) {
            return res.status(400).json({ msg: 'Invalid status' });
        }

        if (useMemoryStore) {
            const order = memoryOrders.find(o => String(o.id) === String(req.params.id));
            if (!order) return res.status(404).json({ msg: 'Order not found' });
            order.status = status;
            return res.json(order);
        }

        const updated = await Order.findByIdAndUpdate(req.params.id, { status }, { new: true });
        if (!updated) return res.status(404).json({ msg: 'Order not found' });
        return res.json(updated);
    } catch (err) {
        console.error(err.message);
        res.status(500).send('Server Error');
    }
});

// Start server
const PORT = process.env.PORT || 5001;
app.listen(PORT, () => {
    console.log(`Server started on port ${PORT}`);
});
