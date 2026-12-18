import React, { useState, useEffect, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import ProductCard from '../components/ProductCard';
import { CATEGORIES } from '../data';

const ProductDetails = () => {
    const { id } = useParams();
    const { products, addToCart, addToWishlist, wishlist, reviews, user, addReview } = useStore();
    const product = products.find(p => String(p.id) === String(id));

    const [rating, setRating] = useState(5);
    const [reviewerName, setReviewerName] = useState(user?.name || '');
    const [comment, setComment] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [reviewFeedback, setReviewFeedback] = useState({ type: '', text: '' });

    useEffect(() => {
        if (user?.name && !reviewerName) {
            setReviewerName(user.name);
        }
    }, [user, reviewerName]);

    const productReviews = useMemo(() => {
        if (!product) return [];
        return reviews.filter(r => String(r.product_id) === String(product.id));
    }, [reviews, product]);

    const avgRating = useMemo(() => {
        if (productReviews.length === 0) return 0;
        const sum = productReviews.reduce((acc, r) => acc + Number(r.rating || 0), 0);
        return Number((sum / productReviews.length).toFixed(1));
    }, [productReviews]);

    if (!product) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <div className="text-center">
                    <h2 className="text-2xl font-bold mb-4">Product Not Found</h2>
                    <Link to="/products" className="btn-primary px-6 py-2 rounded-full">Back to Products</Link>
                </div>
            </div>
        );
    }

    const isInWishlist = wishlist.some(item => String(item.id) === String(product.id));
    const categoryName = CATEGORIES.find(c => c.id === product.category)?.name;
    const relatedProducts = products.filter(p => p.category === product.category && String(p.id) !== String(product.id)).slice(0, 4);

    const handleSubmitReview = async (e) => {
        e.preventDefault();
        setReviewFeedback({ type: '', text: '' });
        setSubmitting(true);
        const res = await addReview({
            productId: product.id,
            productName: product.name,
            customerName: reviewerName,
            rating,
            comment,
        });
        setSubmitting(false);

        if (res.success) {
            setComment('');
            setRating(5);
            setReviewFeedback({ type: 'success', text: 'Your review has been published!' });
        } else {
            setReviewFeedback({ type: 'error', text: res.error || 'Could not submit review.' });
        }
    };

    const isOutOfStock = Number(product.stock || 0) <= 0;

    return (
        <div className="min-h-screen px-6 py-32">
            <div className="max-w-7xl mx-auto">
                <div className="grid md:grid-cols-2 gap-12 mb-20">
                    <div className="aspect-square bg-[var(--surface)] rounded-3xl overflow-hidden relative">
                        <img src={product.image} alt={product.name} className="w-full h-full object-cover" />
                    </div>

                    <div className="flex flex-col justify-center">
                        <div className="mb-6">
                            <span className="text-[var(--accent)] font-mono text-sm uppercase tracking-wider">{categoryName}</span>
                            <h1 className="text-4xl md:text-5xl font-black mt-2 mb-3">{product.name}</h1>

                            {/* Rating Summary Badge */}
                            <a href="#reviews" className="inline-flex items-center gap-2 mb-4 text-sm font-mono text-gray-300 hover:text-[var(--accent)] transition-colors">
                                <div className="flex items-center text-amber-400">
                                    {Array.from({ length: 5 }).map((_, i) => (
                                        <Star
                                            key={i}
                                            className={`w-4 h-4 ${i < Math.round(avgRating) ? 'fill-amber-400' : 'text-gray-600'}`}
                                        />
                                    ))}
                                </div>
                                <span>
                                    {productReviews.length > 0
                                        ? `${avgRating} (${productReviews.length} ${productReviews.length === 1 ? 'review' : 'reviews'})`
                                        : 'No reviews yet — be the first!'}
                                </span>
                            </a>

                            <div className="text-3xl font-bold text-[var(--accent)]">${product.price}</div>
                        </div>

                        <p className="text-gray-400 text-lg mb-8 leading-relaxed">
                            {product.description} Experience the next level of technology with {product.name}.
                            Precision engineered for performance and designed for aesthetics.
                        </p>

                        <div className="space-y-4 mb-8">
                            <div className="flex items-center gap-4 text-sm text-gray-500 font-mono">
                                <svg className="w-5 h-5 text-[var(--accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                                </svg>
                                {isOutOfStock ? 'Currently Out of Stock' : `In Stock (${product.stock} units)`}
                            </div>
                            <div className="flex items-center gap-4 text-sm text-gray-500 font-mono">
                                <svg className="w-5 h-5 text-[var(--accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z" />
                                </svg>
                                Secure Payment via Razorpay (UPI, Cards, Net Banking)
                            </div>
                            <div className="flex items-center gap-4 text-sm text-gray-500 font-mono">
                                <svg className="w-5 h-5 text-[var(--accent)]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
                                </svg>
                                Free Shipping
                            </div>
                        </div>

                        <div className="flex gap-4">
                            <button
                                onClick={() => addToCart(product)}
                                disabled={isOutOfStock}
                                className="flex-1 btn-primary py-4 rounded-full font-bold text-sm tracking-wide disabled:opacity-50 disabled:cursor-not-allowed"
                            >
                                {isOutOfStock ? 'OUT OF STOCK' : 'ADD TO CART'}
                            </button>
                            <button
                                onClick={() => addToWishlist(product)}
                                className={`w-14 flex items-center justify-center rounded-full border ${isInWishlist ? 'border-[var(--accent-2)] bg-[var(--accent-2)]/10 text-[var(--accent-2)]' : 'border-[var(--border)] hover:border-[var(--text)]'} transition-colors`}
                            >
                                <svg className="w-6 h-6" fill={isInWishlist ? "currentColor" : "none"} stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                                </svg>
                            </button>
                        </div>
                    </div>
                </div>

                {/* Customer Reviews Section */}
                <div id="reviews" className="border-t border-[var(--border)] pt-16 mb-20">
                    <div className="mb-10">
                        <h2 className="text-3xl font-black">
                            CUSTOMER <span className="text-[var(--accent)]">REVIEWS</span>
                        </h2>
                        <p className="text-gray-400 font-mono text-xs mt-1">
                            Read verified feedback and share your experience with {product.name}
                        </p>
                    </div>

                    <div className="grid lg:grid-cols-12 gap-8">
                        <div className="lg:col-span-5 space-y-6">
                            <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6">
                                <div className="flex items-center gap-4 mb-5">
                                    <div className="text-4xl font-black text-[var(--accent)] font-mono">
                                        {productReviews.length > 0 ? avgRating.toFixed(1) : '—'}
                                    </div>
                                    <div>
                                        <div className="flex items-center text-amber-400 mb-1">
                                            {Array.from({ length: 5 }).map((_, i) => (
                                                <Star key={i} className={`w-4 h-4 ${i < Math.round(avgRating) ? 'fill-amber-400' : 'text-gray-700'}`} />
                                            ))}
                                        </div>
                                        <p className="text-xs font-mono text-gray-400">
                                            Based on {productReviews.length} {productReviews.length === 1 ? 'review' : 'reviews'}
                                        </p>
                                    </div>
                                </div>

                                <div className="space-y-2">
                                    {[5, 4, 3, 2, 1].map((star) => {
                                        const count = productReviews.filter(r => Number(r.rating) === star).length;
                                        const pct = productReviews.length > 0 ? Math.round((count / productReviews.length) * 100) : 0;
                                        return (
                                            <div key={star} className="flex items-center gap-3 text-xs font-mono">
                                                <span className="w-6 text-gray-400">{star}★</span>
                                                <div className="flex-1 h-2 bg-[var(--primary)] rounded-full overflow-hidden">
                                                    <div className="h-full bg-[var(--accent)] rounded-full" style={{ width: `${pct}%` }} />
                                                </div>
                                                <span className="w-8 text-right text-gray-500">{count}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <form onSubmit={handleSubmitReview} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 space-y-4">
                                <h3 className="text-lg font-bold">Write a Review</h3>

                                {reviewFeedback.text && (
                                    <div className={`px-4 py-2.5 rounded-xl text-xs font-mono border ${
                                        reviewFeedback.type === 'success'
                                            ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                                            : 'bg-red-500/10 border-red-500/40 text-red-400'
                                    }`}>
                                        {reviewFeedback.text}
                                    </div>
                                )}

                                <div>
                                    <label className="block font-mono text-xs text-gray-500 mb-2">YOUR RATING</label>
                                    <div className="flex items-center gap-2">
                                        {[1, 2, 3, 4, 5].map((star) => (
                                            <button
                                                key={star}
                                                type="button"
                                                onClick={() => setRating(star)}
                                                className="p-1 transition-transform hover:scale-110"
                                                aria-label={`Rate ${star} stars`}
                                            >
                                                <Star className={`w-6 h-6 ${star <= rating ? 'fill-amber-400 text-amber-400' : 'text-gray-600'}`} />
                                            </button>
                                        ))}
                                        <span className="ml-2 text-xs font-mono text-gray-400">{rating}/5</span>
                                    </div>
                                </div>

                                <div>
                                    <label className="block font-mono text-xs text-gray-500 mb-2">YOUR NAME</label>
                                    <input
                                        type="text"
                                        required
                                        value={reviewerName}
                                        onChange={(e) => setReviewerName(e.target.value)}
                                        placeholder="Enter your name"
                                        className="w-full bg-[var(--primary)] border border-[var(--border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[var(--accent)]"
                                    />
                                </div>

                                <div>
                                    <label className="block font-mono text-xs text-gray-500 mb-2">YOUR REVIEW</label>
                                    <textarea
                                        required
                                        rows={3}
                                        value={comment}
                                        onChange={(e) => setComment(e.target.value)}
                                        placeholder={`What did you think of ${product.name}?`}
                                        className="w-full bg-[var(--primary)] border border-[var(--border)] rounded-xl px-4 py-2.5 text-sm outline-none focus:border-[var(--accent)] resize-none"
                                    />
                                </div>

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full btn-primary py-3 rounded-full font-mono text-xs font-bold disabled:opacity-60"
                                >
                                    {submitting ? 'POSTING REVIEW...' : 'POST REVIEW'}
                                </button>
                            </form>
                        </div>

                        <div className="lg:col-span-7 space-y-4">
                            {productReviews.length === 0 ? (
                                <div className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-12 text-center">
                                    <p className="text-gray-400 font-mono text-sm">No reviews yet for {product.name}.</p>
                                    <p className="text-gray-500 font-mono text-xs mt-1">Be the first customer to leave a review!</p>
                                </div>
                            ) : (
                                productReviews.map((rev) => {
                                    const initials = (rev.customer_name || 'U')
                                        .split(' ')
                                        .filter(Boolean)
                                        .map(w => w[0])
                                        .join('')
                                        .toUpperCase()
                                        .slice(0, 2);
                                    return (
                                        <div key={rev.id} className="bg-[var(--surface)] border border-[var(--border)] rounded-2xl p-6 space-y-3">
                                            <div className="flex items-start justify-between gap-4">
                                                <div className="flex items-center gap-3">
                                                    <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[var(--accent)] to-[var(--accent-2)] text-black font-black text-xs flex items-center justify-center flex-shrink-0">
                                                        {initials}
                                                    </div>
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="font-bold text-sm">{rev.customer_name}</p>
                                                            {rev.user_id && (
                                                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-[var(--accent)]/10 text-[var(--accent)] border border-[var(--accent)]/30">
                                                                    VERIFIED MEMBER
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs font-mono text-gray-500">
                                                            {new Date(rev.created_at).toLocaleDateString('en-US', {
                                                                month: 'short', day: 'numeric', year: 'numeric'
                                                            })}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="flex items-center text-amber-400">
                                                    {Array.from({ length: 5 }).map((_, i) => (
                                                        <Star key={i} className={`w-4 h-4 ${i < rev.rating ? 'fill-amber-400' : 'text-gray-700'}`} />
                                                    ))}
                                                </div>
                                            </div>
                                            <p className="text-sm text-gray-300 leading-relaxed">"{rev.comment}"</p>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {relatedProducts.length > 0 && (
                    <div className="border-t border-[var(--border)] pt-16">
                        <h2 className="text-3xl font-black mb-8">RELATED <span className="text-[var(--accent)]">PRODUCTS</span></h2>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                            {relatedProducts.map(p => (
                                <ProductCard key={p.id} product={p} />
                            ))}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default ProductDetails;
