import React, { useState, useEffect, useCallback, useMemo, createContext, useContext } from 'react';
import { useNavigate } from 'react-router-dom';
import { FunctionsFetchError, FunctionsHttpError, FunctionsRelayError } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { PRODUCTS_DATA } from '../data';
import { USD_TO_INR_RATE, usdToInr, usdToPaise } from '../lib/currency';

const StoreContext = createContext();

const GUEST_CART_KEY = 'hexify_guest_cart';
const PENDING_RP_ORDER_PREFIX = 'hexify_pending_rp_order_';

// eslint-disable-next-line react-refresh/only-export-components
export const useStore = () => useContext(StoreContext);

const readGuestCart = () => {
    try {
        const raw = localStorage.getItem(GUEST_CART_KEY);
        const parsed = raw ? JSON.parse(raw) : [];
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
};

const writeGuestCart = (items) => {
    try {
        if (!items || items.length === 0) {
            localStorage.removeItem(GUEST_CART_KEY);
        } else {
            localStorage.setItem(GUEST_CART_KEY, JSON.stringify(items));
        }
    } catch {
        // Ignore storage quota errors
    }
};

const mergeCarts = (primary, extra) => {
    const map = new Map();
    [...(primary || []), ...(extra || [])].forEach((item) => {
        if (!item?.id) return;
        const key = String(item.id);
        const prev = map.get(key);
        const qty = Math.max(1, Number(item.quantity || 1));
        if (prev) {
            map.set(key, { ...prev, quantity: prev.quantity + qty });
        } else {
            map.set(key, { ...item, quantity: qty });
        }
    });
    return Array.from(map.values());
};

const mapDbOrder = (o) => ({
    id: `HX-${o.id}`,
    dbId: o.id,
    items: Array.isArray(o.items) ? o.items : [],
    subtotal: Number(o.subtotal ?? o.total ?? 0),
    total: Number(o.total || 0),
    discountCode: o.discount_code || '',
    discountAmount: Number(o.discount_amount || 0),
    currency: o.currency || 'INR',
    exchangeRate: Number(o.exchange_rate || USD_TO_INR_RATE),
    amountInr: Number(o.amount_inr || usdToInr(o.total || 0, o.exchange_rate || USD_TO_INR_RATE)),
    amountPaise: Number(o.amount_paise || usdToPaise(o.total || 0, o.exchange_rate || USD_TO_INR_RATE)),
    paymentGateway: o.payment_gateway || 'razorpay',
    razorpayOrderId: o.razorpay_order_id || '',
    razorpayPaymentId: o.razorpay_payment_id || '',
    paymentMethod: o.payment_method || '',
    paymentStatus: o.payment_status || 'pending',
    paidAt: o.paid_at || null,
    status: o.status || 'Processing',
    date: o.created_at,
    customerInfo: {
        name: o.customer_name || '',
        email: o.customer_email || '',
        phone: o.customer_phone || '',
        address: o.customer_address || '',
        structured: o.shipping_address || {},
    },
});

async function extractFunctionError(error, fallbackMessage) {
    if (error instanceof FunctionsHttpError) {
        try {
            const payload = await error.context.json();
            return {
                message: payload?.error || fallbackMessage,
                code: payload?.code || 'FUNCTION_HTTP_ERROR',
                isNetwork: false,
            };
        } catch {
            return { message: fallbackMessage, code: 'FUNCTION_HTTP_ERROR', isNetwork: false };
        }
    }
    if (error instanceof FunctionsFetchError || error instanceof FunctionsRelayError) {
        return {
            message: 'Network interruption while reaching payment server. Please check your connection or verify payment status.',
            code: 'NETWORK_ERROR',
            isNetwork: true,
        };
    }
    return {
        message: error?.message || fallbackMessage,
        code: 'UNKNOWN_ERROR',
        isNetwork: false,
    };
}

export const StoreProvider = ({ children }) => {
    const [cart, setCart] = useState(() => readGuestCart());
    const [wishlist, setWishlist] = useState([]);
    const [orders, setOrders] = useState([]);
    const [paymentSessions, setPaymentSessions] = useState([]);
    const [products, setProducts] = useState(PRODUCTS_DATA);
    const [reviews, setReviews] = useState([]);
    const [appliedDiscount, setAppliedDiscount] = useState(null);
    const [discountError, setDiscountError] = useState('');
    const [user, setUser] = useState(null);
    const [authLoading, setAuthLoading] = useState(true);

    // UI State
    const [isCartOpen, setIsCartOpen] = useState(false);
    const [isWishlistOpen, setIsWishlistOpen] = useState(false);
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);

    const isAdminMode = !!(user && user.role === 'admin');

    const [theme, setTheme] = useState(() => localStorage.getItem('nextron_theme') || 'dark');

    useEffect(() => {
        document.documentElement.setAttribute('data-theme', theme);
        localStorage.setItem('nextron_theme', theme);
    }, [theme]);

    const toggleTheme = () => setTheme(t => t === 'dark' ? 'light' : 'dark');
    const navigate = useNavigate();

    const loadProducts = useCallback(async () => {
        const { data, error } = await supabase
            .from('products')
            .select('*')
            .order('created_at', { ascending: false });
        if (!error && data && data.length > 0) {
            setProducts(data);
        }
    }, []);

    const loadReviews = useCallback(async () => {
        const { data, error } = await supabase
            .from('reviews')
            .select('*')
            .eq('approved', true)
            .order('created_at', { ascending: false });
        if (!error && data) {
            setReviews(data);
        }
    }, []);

    useEffect(() => {
        loadProducts();
        loadReviews();

        const reviewsChannel = supabase
            .channel('public-reviews-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'reviews' }, loadReviews)
            .subscribe();

        const productsChannel = supabase
            .channel('public-products-realtime')
            .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, loadProducts)
            .subscribe();

        return () => {
            supabase.removeChannel(reviewsChannel);
            supabase.removeChannel(productsChannel);
        };
    }, [loadProducts, loadReviews]);

    const fetchUserOrdersAndSessions = useCallback(async (userId) => {
        if (!userId) return;
        const [ordersRes, sessionsRes] = await Promise.all([
            supabase
                .from('orders')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false }),
            supabase
                .from('payment_sessions')
                .select('*')
                .eq('user_id', userId)
                .order('created_at', { ascending: false })
                .limit(20),
        ]);

        if (!ordersRes.error && ordersRes.data) {
            setOrders(ordersRes.data.map(mapDbOrder));
        }
        if (!sessionsRes.error && sessionsRes.data) {
            setPaymentSessions(sessionsRes.data);
        }
    }, []);

    const loadUserProfile = useCallback(async (authUser) => {
        let { data: profile, error: profileErr } = await supabase
            .from('profiles')
            .select('*')
            .eq('id', authUser.id)
            .maybeSingle();

        if (!profile && !profileErr) {
            const fallbackProfile = {
                id: authUser.id,
                name: authUser.user_metadata?.name || authUser.email?.split('@')[0] || 'User',
                email: authUser.email || '',
                role: authUser.email?.toLowerCase() === 'admin@hexify.com' ? 'admin' : 'user',
                status: 'Active',
            };
            const { data: created } = await supabase
                .from('profiles')
                .upsert(fallbackProfile, { onConflict: 'id' })
                .select()
                .maybeSingle();
            profile = created || fallbackProfile;
        } else if (profile && !profile.email && authUser.email) {
            await supabase
                .from('profiles')
                .update({ email: authUser.email })
                .eq('id', authUser.id);
            profile = { ...profile, email: authUser.email };
        }

        const isDefaultAdmin = authUser.email?.toLowerCase() === 'admin@hexify.com';
        const userObj = {
            id: authUser.id,
            email: authUser.email || profile?.email || '',
            name: profile?.name || authUser.user_metadata?.name || authUser.email || 'User',
            role: isDefaultAdmin ? 'admin' : (profile?.role || 'user'),
            status: profile?.status || 'Active',
        };
        setUser(userObj);

        const { data: userData } = await supabase
            .from('user_data')
            .select('cart, wishlist')
            .eq('user_id', authUser.id)
            .maybeSingle();

        const remoteCart = Array.isArray(userData?.cart) ? userData.cart : [];
        const remoteWishlist = Array.isArray(userData?.wishlist) ? userData.wishlist : [];
        const guestCart = readGuestCart();

        const mergedCart = guestCart.length > 0 ? mergeCarts(remoteCart, guestCart) : remoteCart;
        setCart(mergedCart);
        setWishlist(remoteWishlist);

        if (guestCart.length > 0) {
            writeGuestCart([]);
            await supabase
                .from('user_data')
                .upsert({
                    user_id: authUser.id,
                    cart: mergedCart,
                    wishlist: remoteWishlist,
                    updated_at: new Date().toISOString(),
                }, { onConflict: 'user_id' });
        }

        await fetchUserOrdersAndSessions(authUser.id);
    }, [fetchUserOrdersAndSessions]);

    // Subscribe to realtime order / payment session updates for current user
    useEffect(() => {
        if (!user?.id) return;
        const userId = user.id;

        const ordersChannel = supabase
            .channel(`user-orders-${userId}`)
            .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: `user_id=eq.${userId}` }, () => {
                fetchUserOrdersAndSessions(userId);
            })
            .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_sessions', filter: `user_id=eq.${userId}` }, () => {
                fetchUserOrdersAndSessions(userId);
            })
            .subscribe();

        return () => supabase.removeChannel(ordersChannel);
    }, [user?.id, fetchUserOrdersAndSessions]);

    useEffect(() => {
        let mounted = true;

        const initAuth = async () => {
            try {
                const { data: { session } } = await supabase.auth.getSession();
                if (mounted && session?.user) {
                    await loadUserProfile(session.user);
                }
            } finally {
                if (mounted) setAuthLoading(false);
            }
        };
        initAuth();

        const { data: { subscription } } = supabase.auth.onAuthStateChange(
            async (event, session) => {
                if (!mounted) return;
                if (event === 'SIGNED_IN' && session?.user) {
                    await loadUserProfile(session.user);
                } else if (event === 'SIGNED_OUT') {
                    setUser(null);
                    setCart([]);
                    setWishlist([]);
                    setOrders([]);
                    setPaymentSessions([]);
                    setAppliedDiscount(null);
                    setDiscountError('');
                }
            }
        );

        return () => {
            mounted = false;
            subscription.unsubscribe();
        };
    }, [loadUserProfile]);

    const syncUserData = async (newCart, newWishlist) => {
        if (!user?.id) {
            writeGuestCart(newCart);
            return;
        }
        await supabase
            .from('user_data')
            .upsert({
                user_id: user.id,
                cart: newCart,
                wishlist: newWishlist,
                updated_at: new Date().toISOString(),
            }, { onConflict: 'user_id' });
    };

    const addToCart = (product) => {
        if (Number(product?.stock || 0) <= 0) return;
        const existing = cart.find(item => item.id === product.id);
        let newCart;
        if (existing) {
            const nextQty = Math.min(Number(product.stock || 99), existing.quantity + 1);
            newCart = cart.map(item =>
                item.id === product.id ? { ...item, quantity: nextQty } : item
            );
        } else {
            newCart = [...cart, { ...product, quantity: 1 }];
        }
        setCart(newCart);
        setIsCartOpen(true);
        syncUserData(newCart, wishlist);
    };

    const removeFromCart = (productId) => {
        const newCart = cart.filter(item => item.id !== productId);
        setCart(newCart);
        if (newCart.length === 0) {
            setAppliedDiscount(null);
            setDiscountError('');
        }
        syncUserData(newCart, wishlist);
    };

    const updateQuantity = (productId, quantity) => {
        if (quantity <= 0) { removeFromCart(productId); return; }
        const prod = products.find(p => String(p.id) === String(productId));
        const maxStock = prod ? Number(prod.stock || quantity) : quantity;
        const clamped = Math.min(Math.max(1, quantity), Math.max(1, maxStock));
        const newCart = cart.map(item =>
            item.id === productId ? { ...item, quantity: clamped } : item
        );
        setCart(newCart);
        syncUserData(newCart, wishlist);
    };

    const addToWishlist = (product) => {
        if (!wishlist.find(item => item.id === product.id)) {
            const newWishlist = [...wishlist, product];
            setWishlist(newWishlist);
            syncUserData(cart, newWishlist);
        }
    };

    const removeFromWishlist = (productId) => {
        const newWishlist = wishlist.filter(item => item.id !== productId);
        setWishlist(newWishlist);
        syncUserData(cart, newWishlist);
    };

    const cartTotal = cart.reduce((sum, item) => sum + (Number(item.price) * item.quantity), 0);
    const cartCount = cart.reduce((sum, item) => sum + item.quantity, 0);

    const applyDiscountCode = async (rawCode) => {
        const cleanCode = (rawCode || '').trim().toUpperCase();
        setDiscountError('');
        if (!cleanCode) {
            setDiscountError('Please enter a promo code.');
            return { success: false, error: 'Please enter a promo code.' };
        }

        const { data: discount, error } = await supabase
            .from('discounts')
            .select('*')
            .ilike('code', cleanCode)
            .maybeSingle();

        if (error) {
            const msg = 'Unable to verify promo code right now.';
            setDiscountError(msg);
            return { success: false, error: msg };
        }

        if (!discount || discount.status !== 'Active') {
            const msg = 'Invalid or inactive promo code.';
            setDiscountError(msg);
            return { success: false, error: msg };
        }

        if (discount.expires_at && new Date(discount.expires_at) <= new Date()) {
            const msg = `Promo code ${discount.code} has expired.`;
            setDiscountError(msg);
            return { success: false, error: msg };
        }

        if (discount.usage_limit !== null && Number(discount.uses) >= Number(discount.usage_limit)) {
            const msg = `Promo code ${discount.code} has reached its usage limit.`;
            setDiscountError(msg);
            return { success: false, error: msg };
        }

        const minOrder = Number(discount.min_order || 0);
        if (cartTotal < minOrder) {
            const msg = `Minimum order of $${minOrder.toFixed(2)} required for ${discount.code}.`;
            setDiscountError(msg);
            return { success: false, error: msg };
        }

        setAppliedDiscount(discount);
        return { success: true, discount };
    };

    const removeDiscountCode = () => {
        setAppliedDiscount(null);
        setDiscountError('');
    };

    const discountEligible = useMemo(() => {
        if (!appliedDiscount || cart.length === 0) return false;
        return cartTotal >= Number(appliedDiscount.min_order || 0);
    }, [appliedDiscount, cart.length, cartTotal]);

    const discountAmount = useMemo(() => {
        if (!appliedDiscount || !discountEligible) return 0;
        const val = Number(appliedDiscount.discount_value || 0);
        if (appliedDiscount.discount_type === 'Percentage') {
            return Number(Math.min(cartTotal, cartTotal * (val / 100)).toFixed(2));
        }
        if (appliedDiscount.discount_type === 'Flat') {
            return Number(Math.min(cartTotal, val).toFixed(2));
        }
        return 0;
    }, [appliedDiscount, discountEligible, cartTotal]);

    const finalTotal = Number(Math.max(0, cartTotal - discountAmount).toFixed(2));
    const finalTotalInr = usdToInr(finalTotal, USD_TO_INR_RATE);

    const getProductRating = useCallback((productId) => {
        const productReviews = reviews.filter(r => String(r.product_id) === String(productId));
        if (productReviews.length === 0) return { average: 0, count: 0 };
        const sum = productReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
        return {
            average: Number((sum / productReviews.length).toFixed(1)),
            count: productReviews.length,
        };
    }, [reviews]);

    const addReview = async ({ productId, productName, customerName, rating, comment }) => {
        const cleanName = (customerName || user?.name || '').trim();
        const cleanComment = (comment || '').trim();
        const numericRating = Number(rating);

        if (!cleanName || !cleanComment || numericRating < 1 || numericRating > 5) {
            return { success: false, error: 'Please provide your name, a rating (1–5), and a review.' };
        }

        const payload = {
            product_id: Number(productId),
            product_name: productName || '',
            user_id: user?.id || null,
            customer_name: cleanName,
            rating: numericRating,
            comment: cleanComment,
            approved: true,
        };

        const { data, error } = await supabase
            .from('reviews')
            .insert(payload)
            .select()
            .single();

        if (error) {
            return { success: false, error: error.message };
        }

        if (data) {
            setReviews(prev => [data, ...prev.filter(r => r.id !== data.id)]);
        }
        return { success: true, review: data };
    };

    const getFreshAuthHeaders = useCallback(async () => {
        const { data: { session } } = await supabase.auth.getSession();
        let accessToken = session?.access_token;
        const expiresSoon = session?.expires_at && (session.expires_at * 1000 - Date.now() < 30000);
        if (!accessToken || expiresSoon) {
            const { data: refreshed } = await supabase.auth.refreshSession();
            accessToken = refreshed?.session?.access_token;
        }
        return accessToken ? { Authorization: `Bearer ${accessToken}` } : null;
    }, []);

    const currentUserId = user?.id;

    const setPendingRpOrder = useCallback((rzpOrderId) => {
        if (!currentUserId) return;
        const key = `${PENDING_RP_ORDER_PREFIX}${currentUserId}`;
        try {
            if (rzpOrderId) localStorage.setItem(key, rzpOrderId);
            else localStorage.removeItem(key);
        } catch {
            // Ignore
        }
    }, [currentUserId]);

    const getPendingRpOrder = useCallback(() => {
        if (!currentUserId) return '';
        try {
            return localStorage.getItem(`${PENDING_RP_ORDER_PREFIX}${currentUserId}`) || '';
        } catch {
            return '';
        }
    }, [currentUserId]);

    // ── Payment Flow 1: Create Authoritative Backend Payment Order ─
    const createPaymentOrder = async (shippingInfo) => {
        if (cart.length === 0) {
            return { success: false, error: 'Your cart is empty.' };
        }
        if (!user?.id) {
            return { success: false, error: 'Please log in to continue checkout.', code: 'AUTH_REQUIRED' };
        }

        const authHeaders = await getFreshAuthHeaders();
        if (!authHeaders) {
            return { success: false, error: 'Session expired. Please log in again.', code: 'AUTH_REQUIRED' };
        }

        const activeDiscountCode = appliedDiscount && discountEligible ? appliedDiscount.code : '';
        const { data, error } = await supabase.functions.invoke('razorpay-checkout', {
            headers: authHeaders,
            body: {
                action: 'create-order',
                items: cart.map(item => ({ id: item.id, quantity: item.quantity })),
                discountCode: activeDiscountCode,
                shippingInfo,
            },
        });

        if (error) {
            const parsed = await extractFunctionError(error, 'Could not initialize Razorpay payment order.');
            return { success: false, error: parsed.message, code: parsed.code, isNetwork: parsed.isNetwork };
        }

        if (data?.razorpayOrderId) {
            setPendingRpOrder(data.razorpayOrderId);
            await fetchUserOrdersAndSessions(user.id);
        }

        return { success: true, paymentOrder: data };
    };

    // ── Payment Flow 2: Verify Payment Signature on Backend ───────
    const verifyRazorpayPayment = async ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
        const authHeaders = await getFreshAuthHeaders();
        if (!authHeaders) {
            return { success: false, error: 'Session expired. Sign in again to verify payment.', code: 'AUTH_REQUIRED' };
        }

        const { data, error } = await supabase.functions.invoke('razorpay-checkout', {
            headers: authHeaders,
            body: {
                action: 'verify-payment',
                razorpay_order_id,
                razorpay_payment_id,
                razorpay_signature,
            },
        });

        if (error) {
            const parsed = await extractFunctionError(error, 'Payment signature verification failed.');
            if (user?.id) await fetchUserOrdersAndSessions(user.id);
            return { success: false, error: parsed.message, code: parsed.code, isNetwork: parsed.isNetwork };
        }

        setPendingRpOrder('');
        const confirmedOrder = mapDbOrder(data.order);
        setOrders(prev => [confirmedOrder, ...prev.filter(o => o.dbId !== confirmedOrder.dbId)]);
        setCart([]);
        writeGuestCart([]);
        setAppliedDiscount(null);
        setDiscountError('');

        await Promise.all([
            loadProducts(),
            user?.id ? fetchUserOrdersAndSessions(user.id) : Promise.resolve(),
        ]);

        return { success: true, verified: true, alreadyConfirmed: !!data.alreadyConfirmed, order: confirmedOrder };
    };

    // ── Payment Flow 3: Record Failure/Cancel OR Recover Status ───
    const checkOrUpdatePaymentStatus = async ({
        razorpay_order_id,
        statusIntent = 'check',
        errorCode = '',
        errorDescription = '',
        razorpayPaymentId = '',
    }) => {
        const authHeaders = await getFreshAuthHeaders();
        if (!authHeaders) {
            return { success: false, error: 'Please log in to check payment status.', code: 'AUTH_REQUIRED' };
        }

        const { data, error } = await supabase.functions.invoke('razorpay-checkout', {
            headers: authHeaders,
            body: {
                action: 'payment-status',
                razorpay_order_id,
                statusIntent,
                errorCode,
                errorDescription,
                razorpayPaymentId,
            },
        });

        if (error) {
            const parsed = await extractFunctionError(error, 'Could not verify payment status.');
            return { success: false, error: parsed.message, code: parsed.code, isNetwork: parsed.isNetwork };
        }

        if (data?.status === 'paid' && data?.order) {
            setPendingRpOrder('');
            const recoveredOrder = mapDbOrder(data.order);
            setOrders(prev => [recoveredOrder, ...prev.filter(o => o.dbId !== recoveredOrder.dbId)]);
            setCart([]);
            writeGuestCart([]);
            setAppliedDiscount(null);
            setDiscountError('');
            await loadProducts();
            if (user?.id) await fetchUserOrdersAndSessions(user.id);
            return { success: true, status: 'paid', recovered: true, order: recoveredOrder };
        }

        if (data?.status === 'cancelled' || data?.status === 'failed') {
            setPendingRpOrder('');
        }
        if (user?.id) await fetchUserOrdersAndSessions(user.id);

        return {
            success: true,
            status: data?.status || statusIntent,
            errorCode: data?.errorCode || '',
            errorDescription: data?.errorDescription || '',
            session: data?.session || null,
        };
    };

    // ── Auth Helpers ──────────────────────────────────────────────
    const signup = async (email, password, name) => {
        try {
            const { data, error } = await supabase.auth.signUp({
                email: email.trim(),
                password,
                options: { data: { name: name.trim() } }
            });

            if (error) {
                const msg = error.message.toLowerCase();
                if (msg.includes('already registered') || msg.includes('email already')) {
                    return { success: false, error: 'EMAIL_EXISTS' };
                }
                return { success: false, error: error.message };
            }

            if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                return { success: false, error: 'EMAIL_EXISTS' };
            }

            if (data.user && data.session) {
                await loadUserProfile(data.user);
                return { success: true, user: data.user };
            }

            return { success: true, needsEmailConfirmation: true, user: data.user };
        } catch (err) {
            console.error('Signup error:', err);
            return { success: false, error: 'Signup failed. Please try again.' };
        }
    };

    const login = async (email, password) => {
        try {
            const { data, error } = await supabase.auth.signInWithPassword({
                email: email.trim(),
                password,
            });

            if (error) {
                const msg = error.message.toLowerCase();
                if (msg.includes('invalid login') || msg.includes('invalid credentials') || msg.includes('wrong password')) {
                    return { success: false, error: 'WRONG_PASSWORD' };
                }
                if (msg.includes('user not found') || msg.includes('no user found')) {
                    return { success: false, error: 'USER_NOT_FOUND' };
                }
                return { success: false, error: error.message };
            }

            if (data.user) {
                const { data: profile } = await supabase
                    .from('profiles')
                    .select('status, role')
                    .eq('id', data.user.id)
                    .maybeSingle();

                if (profile?.status === 'Blocked') {
                    await supabase.auth.signOut();
                    return { success: false, error: 'ACCOUNT_BLOCKED' };
                }

                await loadUserProfile(data.user);
                const assignedRole = data.user.email?.toLowerCase() === 'admin@hexify.com'
                    ? 'admin'
                    : (profile?.role || 'user');
                return {
                    success: true,
                    user: { ...data.user, role: assignedRole }
                };
            }

            return { success: false, error: 'Login failed.' };
        } catch (err) {
            console.error('Login error:', err);
            return { success: false, error: 'Login failed. Please try again.' };
        }
    };

    const logout = async () => {
        await supabase.auth.signOut();
        setUser(null);
        setCart([]);
        setWishlist([]);
        setOrders([]);
        setPaymentSessions([]);
        setAppliedDiscount(null);
        setDiscountError('');
    };

    const navigateToCategory = (categoryId) => {
        navigate(`/products?category=${categoryId}`);
    };

    if (authLoading) {
        return (
            <div className="min-h-screen flex items-center justify-center bg-[var(--primary)]">
                <div className="w-8 h-8 border-2 border-[var(--accent)] border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <StoreContext.Provider value={{
            cart, wishlist, orders, paymentSessions, products, reviews,
            appliedDiscount, discountError, discountEligible, discountAmount, finalTotal, finalTotalInr,
            applyDiscountCode, removeDiscountCode, setDiscountError,
            getProductRating, addReview, refreshReviews: loadReviews,
            isCartOpen, isWishlistOpen, isCheckoutOpen, isAdminMode, user,
            theme, toggleTheme,
            setProducts, refreshProducts: loadProducts,
            refreshOrders: () => fetchUserOrdersAndSessions(user?.id),
            addToCart, removeFromCart, updateQuantity,
            addToWishlist, removeFromWishlist, setIsCartOpen, setIsWishlistOpen,
            setIsCheckoutOpen, cartTotal, cartCount,
            createPaymentOrder, verifyRazorpayPayment, checkOrUpdatePaymentStatus,
            getPendingRpOrder, setPendingRpOrder,
            login, logout, signup, navigateToCategory
        }}>
            {children}
        </StoreContext.Provider>
    );
};
