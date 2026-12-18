export const USD_TO_INR_RATE = 85;

export const formatUsd = (amount) =>
    `$${Number(amount || 0).toLocaleString('en-US', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;

export const usdToInr = (usdAmount, rate = USD_TO_INR_RATE) =>
    Number((Number(usdAmount || 0) * Number(rate || USD_TO_INR_RATE)).toFixed(2));

export const usdToPaise = (usdAmount, rate = USD_TO_INR_RATE) =>
    Math.round(usdToInr(usdAmount, rate) * 100);

export const formatInr = (inrAmount) =>
    `₹${Number(inrAmount || 0).toLocaleString('en-IN', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
    })}`;
