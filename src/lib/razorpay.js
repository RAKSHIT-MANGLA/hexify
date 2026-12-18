const RAZORPAY_SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js';

let scriptPromise = null;

/**
 * Loads Razorpay's official Checkout script safely in the browser.
 * Resets cached promise on failure so subsequent retries can reload.
 */
export function loadRazorpayCheckout() {
    if (typeof window !== 'undefined' && typeof window.Razorpay === 'function') {
        return Promise.resolve(window.Razorpay);
    }

    if (scriptPromise) {
        return scriptPromise;
    }

    scriptPromise = new Promise((resolve, reject) => {
        const existing = document.querySelector(`script[src="${RAZORPAY_SCRIPT_URL}"]`);
        if (existing) {
            existing.addEventListener('load', () => {
                if (typeof window.Razorpay === 'function') {
                    resolve(window.Razorpay);
                } else {
                    scriptPromise = null;
                    reject(new Error('Razorpay SDK initialized incorrectly.'));
                }
            }, { once: true });
            existing.addEventListener('error', () => {
                scriptPromise = null;
                reject(new Error('Failed to load Razorpay Checkout. Check your internet connection and retry.'));
            }, { once: true });
            return;
        }

        const script = document.createElement('script');
        script.src = RAZORPAY_SCRIPT_URL;
        script.async = true;
        script.onload = () => {
            if (typeof window.Razorpay === 'function') {
                resolve(window.Razorpay);
            } else {
                scriptPromise = null;
                reject(new Error('Razorpay Checkout SDK unavailable.'));
            }
        };
        script.onerror = () => {
            script.remove();
            scriptPromise = null;
            reject(new Error('Unable to load Razorpay Checkout SDK. Please check your connection and try again.'));
        };
        document.body.appendChild(script);
    });

    return scriptPromise;
}
