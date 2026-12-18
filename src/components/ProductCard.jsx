import React, { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const ProductCard = ({ product }) => {
    const { addToCart, addToWishlist, wishlist, getProductRating } = useStore();
    const isInWishlist = wishlist.some(item => item.id === product.id);
    const { average, count } = getProductRating(product.id);
    const cardRef = useRef(null);

    useEffect(() => {
        let ctx = gsap.context(() => {
            if (cardRef.current) {
                gsap.fromTo(cardRef.current,
                    { opacity: 0, y: 30 },
                    {
                        opacity: 1,
                        y: 0,
                        duration: 0.6,
                        scrollTrigger: {
                            trigger: cardRef.current,
                            start: 'top 85%',
                            toggleActions: 'play none none reverse'
                        }
                    }
                );
            }
        });
        return () => ctx.revert();
    }, []);

    const isOutOfStock = Number(product.stock || 0) <= 0;

    return (
        <div ref={cardRef} className="product-card bg-[var(--surface)] border border-[var(--border)] rounded-2xl overflow-hidden">
            <div className="aspect-square bg-[var(--primary)] relative overflow-hidden group">
                <Link to={`/product/${product.id}`}>
                    <img src={product.image} alt={product.name} className="product-image w-full h-full object-cover cursor-pointer" />
                </Link>
                <button
                    onClick={() => addToWishlist(product)}
                    className="absolute top-4 right-4 w-10 h-10 rounded-full bg-[var(--primary)] border border-[var(--border)] flex items-center justify-center hover:border-[var(--accent-2)] transition-colors"
                >
                    <svg className={`w-5 h-5 ${isInWishlist ? 'fill-[var(--accent-2)] stroke-[var(--accent-2)]' : 'stroke-[var(--text)]'}`} fill="none" viewBox="0 0 24 24">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
                    </svg>
                </button>
                {isOutOfStock ? (
                    <div className="absolute top-4 left-4 bg-red-500 text-white px-3 py-1 rounded-full text-xs font-bold">
                        OUT OF STOCK
                    </div>
                ) : product.stock < 10 && (
                    <div className="absolute top-4 left-4 bg-[var(--accent-2)] text-[var(--primary)] px-3 py-1 rounded-full text-xs font-bold">
                        LOW STOCK
                    </div>
                )}
            </div>
            <div className="p-6">
                <div className="flex items-center justify-between gap-2 mb-2">
                    <Link to={`/product/${product.id}`} className="text-xl font-bold hover:text-[var(--accent)] transition-colors truncate">
                        {product.name}
                    </Link>
                    {count > 0 && (
                        <Link to={`/product/${product.id}#reviews`} className="inline-flex items-center gap-1 text-xs font-mono text-amber-400 flex-shrink-0">
                            <Star className="w-3.5 h-3.5 fill-amber-400" />
                            <span>{average}</span>
                            <span className="text-gray-500">({count})</span>
                        </Link>
                    )}
                </div>
                <p className="text-sm text-gray-400 mb-4">{product.description}</p>
                <div className="flex items-center justify-between">
                    <div className="text-2xl font-bold text-[var(--accent)]">${product.price}</div>
                    <button
                        onClick={() => addToCart(product)}
                        disabled={isOutOfStock}
                        className="btn-primary px-6 py-3 rounded-full font-mono text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        {isOutOfStock ? 'SOLD OUT' : 'ADD TO CART'}
                    </button>
                </div>
                <div className="mt-4 flex items-center justify-between text-xs font-mono text-gray-500">
                    <span>{product.stock} units available</span>
                    <Link to={`/product/${product.id}#reviews`} className="text-[var(--accent)] hover:underline">
                        {count > 0 ? 'Read reviews' : 'Write a review'}
                    </Link>
                </div>
            </div>
        </div>
    );
};

export default ProductCard;
